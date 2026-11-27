import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { notFound } from '../../../common/referentials/http';
import { SiteScopeService } from '../../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../../auth/interfaces/authenticated-user';
import { ImportJob } from '../entities/import-job.entity';
import { ImportMode, ImportStatus, ImportType } from '../enums/import.enums';
import { MAX_REPORTED_ERROR_ROWS } from './biens-columns';
import { RowError } from './biens-row-parser';

export interface ImportJobView {
  id: string;
  type: ImportType;
  nomFichier: string;
  statut: ImportStatus;
  mode: ImportMode;
  totalLignes: number;
  lignesOk: number;
  lignesErreur: number;
  /** Line 0 = an error about the whole file (not about a row). */
  rapportErreurs: RowError[];
  rapportTronque: boolean;
  lancePar: string;
  creeLe: Date;
  termineLe: Date | null;
}

export interface JobResult {
  statut: ImportStatus;
  totalLignes: number;
  lignesOk: number;
  lignesErreur: number;
  rapportErreurs: RowError[];
}

const MAX_FILE_NAME = 255;

/** Keeps only the base name, without control characters, and bounded. */
export function safeFileName(original: string | undefined): string {
  const base = (original ?? '').split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  return (cleaned === '' ? 'import.xlsx' : cleaned).slice(0, MAX_FILE_NAME);
}

/** Keeps the errors of the first `MAX_REPORTED_ERROR_ROWS` erroneous rows. */
export function buildErrorReport(errors: readonly RowError[]): RowError[] {
  const sorted = [...errors].sort((left, right) => left.ligne - right.ligne);
  const kept: RowError[] = [];
  const lines = new Set<number>();
  for (const error of sorted) {
    if (!lines.has(error.ligne)) {
      if (lines.size >= MAX_REPORTED_ERROR_ROWS) {
        break;
      }
      lines.add(error.ligne);
    }
    kept.push(error);
  }
  return kept;
}

@Injectable()
export class ImportJobsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
  ) {}

  /** Creates the job in its own transaction so that it survives a failed import. */
  async start(input: {
    nomFichier: string;
    mode: ImportMode;
    userId: string;
  }): Promise<string> {
    const inserted = await this.dataSource.manager.insert(ImportJob, {
      type: ImportType.BIENS,
      nomFichier: input.nomFichier,
      statut: ImportStatus.EN_COURS,
      mode: input.mode,
      lancePar: input.userId,
      createdBy: input.userId,
      updatedBy: input.userId,
    });
    return (inserted.identifiers[0] as { id: string }).id;
  }

  async finish(
    manager: EntityManager,
    id: string,
    result: JobResult,
  ): Promise<void> {
    await manager.update(
      ImportJob,
      { id },
      {
        statut: result.statut,
        totalLignes: result.totalLignes,
        lignesOk: result.lignesOk,
        lignesErreur: result.lignesErreur,
        rapportErreurs: result.rapportErreurs,
        termineLe: new Date(),
      },
    );
  }

  /** Marks a job failed outside of any import transaction. */
  async fail(
    id: string,
    message: string,
    colonne = 'fichier',
    totalLignes = 0,
  ): Promise<void> {
    await this.finish(this.dataSource.manager, id, {
      statut: ImportStatus.ECHEC,
      totalLignes,
      lignesOk: 0,
      lignesErreur: 0,
      rapportErreurs: [{ ligne: 0, colonne, message }],
    });
  }

  /** The launcher sees its jobs; an unrestricted administrator sees all of them. */
  async findOne(id: string, actor: AuthenticatedUser): Promise<ImportJobView> {
    const job = await this.dataSource.manager.findOneBy(ImportJob, { id });
    if (!job) {
      throw notFound('Import introuvable.');
    }
    if (job.lancePar !== actor.userId) {
      const scope = await this.scope.getScope(actor.userId);
      if (!scope.tous) {
        throw notFound('Import introuvable.');
      }
    }
    return this.toView(job);
  }

  async view(manager: EntityManager, id: string): Promise<ImportJobView> {
    return this.toView(await manager.findOneByOrFail(ImportJob, { id }));
  }

  private toView(job: ImportJob): ImportJobView {
    return {
      id: job.id,
      type: job.type,
      nomFichier: job.nomFichier,
      statut: job.statut,
      mode: job.mode,
      totalLignes: job.totalLignes,
      lignesOk: job.lignesOk,
      lignesErreur: job.lignesErreur,
      rapportErreurs: job.rapportErreurs as RowError[],
      rapportTronque: job.lignesErreur > MAX_REPORTED_ERROR_ROWS,
      lancePar: job.lancePar,
      creeLe: job.createdAt,
      termineLe: job.termineLe,
    };
  }
}
