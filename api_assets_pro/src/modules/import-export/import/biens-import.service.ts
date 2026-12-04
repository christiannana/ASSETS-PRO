import {
  HttpException,
  Injectable,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import {
  assetSequenceKey,
  formatAssetCode,
} from '../../../common/assets/codes';
import { uuidV7 } from '../../../common/ids/uuid-v7';
import { unprocessable } from '../../../common/referentials/http';
import { reserveSequenceRange } from '../../../common/sequences/next-sequence';
import {
  AssetSnapshotSource,
  assetSnapshot,
} from '../../assets/asset-snapshot';
import { Asset } from '../../assets/entities/asset.entity';
import { SiteScope } from '../../auth/authorization/site-scope.service';
import { SiteScopeService } from '../../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import { AuditService, AuditWrite } from '../../audit/audit.service';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { Barcode } from '../../barcodes/entities/barcode.entity';
import { BarcodeType } from '../../barcodes/enums/barcode-type.enum';
import { SettingsService } from '../../settings/settings.service';
import { SETTING_KEYS } from '../../settings/setting-keys';
import { ImportMode, ImportStatus } from '../enums/import.enums';
import { MAX_IMPORT_BYTES } from './biens-columns';
import { ImportFileError, readBiensFile } from './biens-file-reader';
import { loadImportReferences } from './biens-references';
import { ResolvedAssetRow, resolveBiensRows } from './biens-resolver';
import { ParsedAssetRow, RowError, parseBiensRow } from './biens-row-parser';
import {
  ImportJobsService,
  ImportJobView,
  JobResult,
  buildErrorReport,
  safeFileName,
} from './import-jobs.service';

/** Serializes the imports so that two files cannot reserve codes or serials concurrently. */
const IMPORT_LOCK = 'asset-pro:import-export:biens';
const INSERT_BATCH = 500;
const MIB = 1024 * 1024;

export interface UploadedFile {
  originalname: string;
  buffer: Buffer;
}

export interface ImportOptions {
  mode: string | undefined;
  partiel: string | undefined;
  genererCodesBarres: string | undefined;
}

interface Evaluation {
  total: number;
  resolved: ResolvedAssetRow[];
  errors: RowError[];
}

function parseFlag(
  value: string | undefined,
  name: string,
  fallback: boolean,
): boolean {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'oui'].includes(normalized)) {
    return true;
  }
  if (['false', '0', 'non'].includes(normalized)) {
    return false;
  }
  throw unprocessable(`Le champ « ${name} » doit valoir true ou false.`);
}

function parseMode(value: string | undefined): ImportMode {
  const mode = (value ?? '').trim().toUpperCase();
  if ((Object.values(ImportMode) as string[]).includes(mode)) {
    return mode as ImportMode;
  }
  throw unprocessable('Le mode doit valoir SIMULATION ou EXECUTION.');
}

function erroneousRows(errors: readonly RowError[]): number {
  return new Set(errors.map((error) => error.ligne)).size;
}

@Injectable()
export class BiensImportService {
  private readonly logger = new Logger(BiensImportService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly scopes: SiteScopeService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly jobs: ImportJobsService,
  ) {}

  async import(
    file: UploadedFile | undefined,
    options: ImportOptions,
    actor: AuthenticatedUser,
  ): Promise<ImportJobView> {
    const mode = parseMode(options.mode);
    const partiel = parseFlag(options.partiel, 'partiel', false);
    const withBarcodes = parseFlag(
      options.genererCodesBarres,
      'genererCodesBarres',
      true,
    );
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw unprocessable(
        'Le fichier Excel (champ « fichier ») est obligatoire.',
      );
    }
    if (file.buffer.length > MAX_IMPORT_BYTES) {
      throw new PayloadTooLargeException('Le fichier ne doit pas dépasser 5 Mo.');
    }
    const maxMo = await this.settings.getPositiveNumber(
      SETTING_KEYS.TAILLE_MAX_UPLOAD_MO,
      20,
    );
    if (file.buffer.length > maxMo * MIB) {
      throw new PayloadTooLargeException(
        `Le fichier dépasse la taille maximale de ${maxMo} Mo.`,
      );
    }
    const scope = await this.scopes.getScope(actor.userId);
    const jobId = await this.jobs.start({
      nomFichier: safeFileName(file.originalname),
      mode,
      userId: actor.userId,
    });

    let parsed: { rows: ParsedAssetRow[]; errors: RowError[]; total: number };
    try {
      parsed = await this.parse(file.buffer);
    } catch (error) {
      if (error instanceof ImportFileError) {
        await this.jobs.fail(
          jobId,
          error.message,
          error.code === 'COLONNES_MANQUANTES' ||
            error.code === 'COLONNES_INCONNUES' ||
            error.code === 'COLONNES_EN_DOUBLE'
            ? 'en-tête'
            : 'fichier',
        );
        throw unprocessable(error.message, { code: error.code, jobId });
      }
      await this.crash(jobId, error);
      throw error;
    }

    try {
      if (mode === ImportMode.SIMULATION) {
        const evaluation = await this.evaluate(
          this.dataSource.manager,
          parsed,
          scope,
        );
        await this.jobs.finish(
          this.dataSource.manager,
          jobId,
          this.simulationResult(evaluation),
        );
      } else {
        await this.execute(jobId, parsed, scope, partiel, withBarcodes, actor);
      }
    } catch (error) {
      await this.crash(jobId, error);
      throw error;
    }
    return this.jobs.view(this.dataSource.manager, jobId);
  }

  private async parse(buffer: Buffer): Promise<{
    rows: ParsedAssetRow[];
    errors: RowError[];
    total: number;
  }> {
    const read = await readBiensFile(buffer);
    const rows: ParsedAssetRow[] = [];
    const errors: RowError[] = [];
    for (const item of read) {
      const result = parseBiensRow(item.ligne, item.cells);
      if (result.row) {
        rows.push(result.row);
      } else {
        errors.push(...result.errors);
      }
    }
    return { rows, errors, total: read.length };
  }

  private async defaultCurrency(): Promise<string> {
    const value = (
      (await this.settings.get<string>(SETTING_KEYS.DEVISE_DEFAUT)) ?? 'XAF'
    )
      .trim()
      .toUpperCase();
    return /^[A-Z]{3}$/.test(value) ? value : 'XAF';
  }

  private async evaluate(
    manager: EntityManager,
    parsed: { rows: ParsedAssetRow[]; errors: RowError[]; total: number },
    scope: SiteScope,
  ): Promise<Evaluation> {
    const references = await loadImportReferences(
      manager,
      parsed.rows,
      scope,
      await this.defaultCurrency(),
    );
    const { resolved, errors } = resolveBiensRows(parsed.rows, references);
    return {
      total: parsed.total,
      resolved,
      errors: [...parsed.errors, ...errors],
    };
  }

  /** A simulation reports what a partial execution would do and writes nothing else. */
  private simulationResult(evaluation: Evaluation): JobResult {
    const lignesErreur = erroneousRows(evaluation.errors);
    const lignesOk = evaluation.resolved.length;
    return {
      statut:
        lignesErreur === 0
          ? ImportStatus.TERMINE
          : lignesOk === 0
            ? ImportStatus.ECHEC
            : ImportStatus.PARTIEL,
      totalLignes: evaluation.total,
      lignesOk,
      lignesErreur,
      rapportErreurs: buildErrorReport(evaluation.errors),
    };
  }

  private async execute(
    jobId: string,
    parsed: { rows: ParsedAssetRow[]; errors: RowError[]; total: number },
    scope: SiteScope,
    partiel: boolean,
    withBarcodes: boolean,
    actor: AuthenticatedUser,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        IMPORT_LOCK,
      ]);
      const evaluation = await this.evaluate(manager, parsed, scope);
      const lignesErreur = erroneousRows(evaluation.errors);
      const rapportErreurs = buildErrorReport(evaluation.errors);
      if (lignesErreur > 0 && !partiel) {
        await this.jobs.finish(manager, jobId, {
          statut: ImportStatus.ECHEC,
          totalLignes: evaluation.total,
          lignesOk: 0,
          lignesErreur,
          rapportErreurs,
        });
        return;
      }
      if (evaluation.resolved.length > 0) {
        await this.insertAssets(
          manager,
          jobId,
          evaluation.resolved,
          withBarcodes,
          actor,
        );
      }
      await this.jobs.finish(manager, jobId, {
        statut:
          lignesErreur === 0
            ? ImportStatus.TERMINE
            : evaluation.resolved.length === 0
              ? ImportStatus.ECHEC
              : ImportStatus.PARTIEL,
        totalLignes: evaluation.total,
        lignesOk: evaluation.resolved.length,
        lignesErreur,
        rapportErreurs,
      });
    });
  }

  private async insertAssets(
    manager: EntityManager,
    jobId: string,
    resolved: readonly ResolvedAssetRow[],
    withBarcodes: boolean,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const codes = await this.reserveCodes(manager, resolved);
    const created = resolved.map((item) =>
      this.toAsset(item, codes.get(item) as string, actor.userId),
    );
    for (let start = 0; start < created.length; start += INSERT_BATCH) {
      const batch = created.slice(start, start + INSERT_BATCH);
      await manager.insert(Asset, batch as never);
      if (withBarcodes) {
        await manager.insert(
          Barcode,
          batch.map((asset) => ({
            bienId: asset.id,
            valeur: asset.codeBien,
            type: BarcodeType.CODE128,
            actif: true,
            genereLe: new Date(),
            createdBy: actor.userId,
            updatedBy: actor.userId,
          })),
        );
      }
      const entries: AuditWrite[] = batch.map((asset) => ({
        bienId: asset.id,
        action: AuditAction.IMPORT,
        before: null,
        after: {
          ...assetSnapshot(asset),
          ...(withBarcodes ? { codeBarreActif: asset.codeBien } : {}),
        },
        referenceExterne: jobId,
      }));
      await this.audit.recordMany(manager, entries);
    }
  }

  /**
   * One range per sequence key, reserved in sorted key order (two bulk operations can then
   * never wait for each other), assigned in file order.
   */
  private async reserveCodes(
    manager: EntityManager,
    resolved: readonly ResolvedAssetRow[],
  ): Promise<Map<ResolvedAssetRow, string>> {
    const groups = new Map<string, ResolvedAssetRow[]>();
    for (const item of resolved) {
      const key = assetSequenceKey(item.prefixe, item.siteCode, item.year);
      const group = groups.get(key);
      if (group) {
        group.push(item);
      } else {
        groups.set(key, [item]);
      }
    }
    const codes = new Map<ResolvedAssetRow, string>();
    for (const key of [...groups.keys()].sort()) {
      const group = groups.get(key) as ResolvedAssetRow[];
      const first = await reserveSequenceRange(manager, key, group.length);
      group.forEach((item, index) => {
        codes.set(
          item,
          formatAssetCode(
            item.prefixe,
            item.siteCode,
            item.year,
            first + index,
          ),
        );
      });
    }
    return codes;
  }

  private toAsset(
    item: ResolvedAssetRow,
    codeBien: string,
    userId: string,
  ): AssetSnapshotSource &
    Pick<Asset, 'id' | 'numeroFacture' | 'numeroBonCommande' | 'urlPhoto'> & {
      createdBy: string;
      updatedBy: string;
    } {
    const row = item.row;
    return {
      id: uuidV7(),
      codeBien,
      designation: row.designation,
      description: row.description,
      categorieId: item.categorieId,
      emplacementId: item.emplacementId,
      serviceId: item.serviceId,
      centreCoutId: item.centreCoutId,
      responsableId: null,
      bienParentId: null,
      etat: row.etat,
      statut: row.statut,
      marque: row.marque,
      modele: row.modele,
      numeroSerie: row.numeroSerie,
      fournisseurId: item.fournisseurId,
      numeroFacture: row.numeroFacture,
      numeroBonCommande: row.numeroBonCommande,
      dateAcquisition: row.dateAcquisition,
      dateMiseEnService: row.dateMiseEnService,
      valeurAcquisition: row.valeurAcquisition,
      valeurResiduelle: row.valeurResiduelle,
      devise: item.devise,
      modeAmortissement: item.depreciation.mode,
      dureeAmortissementMois: item.depreciation.duree,
      tauxAmortissement: item.depreciation.taux,
      coefficientDegressif: item.depreciation.coefficient,
      garantieFin: row.garantieFin,
      urlPhoto: row.urlPhoto,
      dateSortie: null,
      motifSortie: null,
      valeurCession: null,
      attributsSpecifiques: {},
      createdBy: userId,
      updatedBy: userId,
    };
  }

  /** Records the failure of an unexpected error on the job; the error is rethrown by the caller. */
  private async crash(jobId: string, error: unknown): Promise<void> {
    const conflictRace =
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string } | undefined)?.code === '23505';
    const message = conflictRace
      ? 'Import annulé : un conflit d’unicité est survenu (donnée créée en parallèle). Aucune ligne n’a été importée, relancez l’import.'
      : error instanceof HttpException
        ? 'Import interrompu. Aucune ligne n’a été importée.'
        : 'Erreur interne pendant l’import. Aucune ligne n’a été importée.';
    try {
      await this.jobs.fail(jobId, message);
    } catch (failure) {
      this.logger.error(
        `Impossible de clôturer l’import ${jobId} : ${String(failure)}`,
      );
    }
  }
}
