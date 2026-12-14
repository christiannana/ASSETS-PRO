import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { FirebasePhotoService } from '../../common/firebase/firebase-photo.service';
import { DepreciationMethod } from '../../common/enums/depreciation-method.enum';
import {
  assetDateError,
  creationStatusAllowed,
  isTerminalStatus,
  patchStatusAllowed,
  resolveDepreciation,
} from '../../common/assets/asset-rules';
import { validateSpecificAttributes } from '../../common/assets/attributes';
import { parentChainContains } from '../../common/assets/parent-cycle';
import {
  compareMoney,
  MoneyError,
  moneyToNumber,
  parseMoney,
} from '../../common/assets/money';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/referentials/http';
import { SiteScope } from '../auth/authorization/site-scope.service';
import { SiteScopeService } from '../auth/authorization/site-scope.service';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user';
import { AssetNature } from '../asset-families/enums/asset-nature.enum';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/enums/audit-action.enum';
import { BarcodesService } from '../barcodes/barcodes.service';
import {
  DOCUMENT_LINKS,
  DocumentsService,
} from '../documents/documents.service';
import { BarcodeType } from '../barcodes/enums/barcode-type.enum';
import { DocumentType } from '../documents/enums/document-type.enum';
import { SettingsService } from '../settings/settings.service';
import { SETTING_KEYS } from '../settings/setting-keys';
import { AssetCondition, AssetStatus } from './enums/asset.enums';
import { Asset } from './entities/asset.entity';
import { assetSnapshot } from './asset-snapshot';
import { ASSET_LIST_FROM, assetScopeSql, pushAssetFilters } from './assets-sql';
import {
  AssetsQueryDto,
  CreateAssetDto,
  ExitAssetDto,
  GenerateBarcodeBatchDto,
  HistoryQueryDto,
  UpdateAssetDto,
} from './dto/asset.dto';

const FROM = ASSET_LIST_FROM;

@Injectable()
export class AssetsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly scope: SiteScopeService,
    private readonly settings: SettingsService,
    private readonly barcodes: BarcodesService,
    private readonly documents: DocumentsService,
    private readonly audit: AuditService,
    private readonly photos: FirebasePhotoService,
  ) {}

  async create(dto: CreateAssetDto, actor: AuthenticatedUser, photo?: Buffer) {
    const scope = await this.scope.getScope(actor.userId);
    const devise = (
      dto.devise ??
      (await this.settings.get<string>(SETTING_KEYS.DEVISE_DEFAUT)) ??
      'XAF'
    )
      .trim()
      .toUpperCase();
    const uploaded: { path: string | null } = { path: null };
    let id: string;
    try {
      id = await this.dataSource.transaction(async (manager) => {
        await this.requirePlace(manager, dto.emplacementId, scope);
        const category = await this.requireCategory(manager, dto.categorieId);
        const statut = dto.statut ?? AssetStatus.EN_STOCK;
        if (!creationStatusAllowed(statut)) {
          throw unprocessable(
            'À la création, le statut doit être EN_STOCK ou EN_SERVICE.',
          );
        }
        this.assertDates({
          dateAcquisition: dto.dateAcquisition,
          dateMiseEnService: dto.dateMiseEnService,
          garantieFin: dto.garantieFin,
        });
        const valeurAcquisition = this.money(
          dto.valeurAcquisition,
          'valeurAcquisition',
        );
        const valeurResiduelle = this.money(
          dto.valeurResiduelle ?? 0,
          'valeurResiduelle',
        );
        if (compareMoney(valeurResiduelle, valeurAcquisition) > 0) {
          throw unprocessable(
            'La valeur résiduelle ne peut pas dépasser la valeur d’acquisition.',
          );
        }
        const attributes = this.attributes(
          category.nature,
          dto.attributsSpecifiques,
        );
        await this.assertLinks(manager, dto, null);
        await this.assertSerial(
          manager,
          dto.marque ?? null,
          dto.numeroSerie ?? null,
          null,
        );
        const codeBien = dto.codeBien;
        await this.assertCodeAvailable(manager, codeBien);
        const depreciation = resolveDepreciation(category, {
          mode: dto.modeAmortissement,
          duree: dto.dureeAmortissementMois,
          taux: this.rate(dto.tauxAmortissement),
          coefficient:
            dto.coefficientDegressif === undefined ||
            dto.coefficientDegressif === null
              ? null
              : dto.coefficientDegressif.toFixed(2),
        });
        if (!/^[A-Z]{3}$/.test(devise)) {
          throw unprocessable('La devise doit comporter 3 lettres.');
        }
        const inserted = await manager.insert(Asset, {
          codeBien,
          designation: dto.designation,
          description: dto.description ?? null,
          urlPhoto: dto.urlPhoto ?? null,
          categorieId: dto.categorieId,
          emplacementId: dto.emplacementId,
          serviceId: dto.serviceId ?? null,
          centreCoutId: dto.centreCoutId ?? null,
          responsableId: dto.responsableId ?? null,
          bienParentId: dto.bienParentId ?? null,
          etat: dto.etat ?? AssetCondition.BON,
          statut,
          marque: dto.marque ?? null,
          modele: dto.modele ?? null,
          numeroSerie: dto.numeroSerie ?? null,
          fournisseurId: dto.fournisseurId ?? null,
          numeroFacture: dto.numeroFacture ?? null,
          numeroBonCommande: dto.numeroBonCommande ?? null,
          dateAcquisition: dto.dateAcquisition,
          dateMiseEnService: dto.dateMiseEnService ?? null,
          valeurAcquisition,
          devise,
          valeurResiduelle,
          modeAmortissement: depreciation.mode,
          dureeAmortissementMois: depreciation.duree,
          tauxAmortissement: depreciation.taux,
          coefficientDegressif: depreciation.coefficient,
          garantieFin: dto.garantieFin ?? null,
          attributsSpecifiques: attributes as never,
          createdBy: actor.userId,
          updatedBy: actor.userId,
        });
        const id = (inserted.identifiers[0] as { id: string }).id;
        if (photo) {
          const stored = await this.photos.upload(id, photo);
          uploaded.path = stored.path;
          await manager.update(Asset, { id }, { urlPhoto: stored.url });
        }
        const asset = await manager.findOneByOrFail(Asset, { id });
        if (dto.genererCodeBarre !== false) {
          await this.barcodes.issueInTransaction(manager, {
            bienId: id,
            codeBien,
            type: BarcodeType.CODE128,
          });
        }
        await this.audit.record(manager, {
          bienId: id,
          action: AuditAction.CREATION,
          before: null,
          after: this.snapshot(asset),
        });
        return id;
      });
    } catch (error) {
      await this.discardUploaded(uploaded.path);
      throw error;
    }
    return this.findOne(id, actor);
  }

  private async discardUploaded(objectPath: string | null): Promise<void> {
    if (!objectPath) {
      return;
    }
    try {
      await this.photos.remove(objectPath);
    } catch {
      // The original failure stays visible. The object can be removed later.
    }
  }

  async findAll(query: AssetsQueryDto, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [];
    const where = ['b.deleted_at IS NULL'];
    const scopeClause = this.scopeSql(scope, params);
    this.pushFilters(where, params, query);
    const sqlWhere = `${where.join(' AND ')} ${scopeClause}`;
    const sortColumn: Record<string, string> = {
      codeBien: 'b.code_bien',
      designation: 'b.designation',
      dateAcquisition: 'b.date_acquisition',
      valeurAcquisition: 'b.valeur_acquisition',
      statut: 'b.statut',
      createdAt: 'b.created_at',
    };
    const [field, direction] = (query.sort ?? 'codeBien:asc').split(':');
    const column = sortColumn[field];
    if (!column) {
      throw unprocessable('Ce tri n’est pas autorisé.');
    }
    const dir = direction === 'desc' ? 'DESC' : 'ASC';
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;
    params.push(limit, (page - 1) * limit);
    const rows = await this.dataSource.query<Record<string, unknown>[]>(
      `/* biens-liste */
       SELECT b.id, b.code_bien AS "codeBien", b.designation, b.statut, b.etat,
              b.valeur_acquisition AS "valeurAcquisition", b.devise,
              b.date_acquisition AS "dateAcquisition", b.version,
              b.url_photo AS "urlPhoto",
              b.created_at AS "createdAt",
              cr.id AS "createurId", cr.prenom AS "createurPrenom", cr.nom AS "createurNom",
              c.id AS "categorieId", c.libelle AS "categorieLibelle",
              f.id AS "familleId", f.libelle AS "familleLibelle", f.nature,
              s.id AS "siteId", s.code AS "siteCode", s.nom AS "siteNom",
              z.id AS "zoneId", z.code AS "zoneCode", z.nom AS "zoneNom",
              e.id AS "emplacementId", e.code AS "emplacementCode", e.nom AS "emplacementNom",
              sv.id AS "serviceId", sv.code AS "serviceCode", sv.nom AS "serviceNom",
              cb.valeur AS "codeBarre", cb.type AS "codeBarreType"
       ${FROM}
       LEFT JOIN users cr ON cr.id = b.created_by
       WHERE ${sqlWhere}
       ORDER BY ${column} ${dir}
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const countParams = params.slice(0, -2);
    const [count] = await this.dataSource.query<{ total: number }[]>(
      `/* biens-compte */ SELECT count(*)::int AS total ${FROM}
       WHERE ${sqlWhere}`,
      countParams,
    );
    return {
      data: rows.map(toListItem),
      meta: {
        total: count?.total ?? 0,
        page,
        limit,
        totalPages: count?.total ? Math.ceil(count.total / limit) : 0,
      },
    };
  }

  async findOne(id: string, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const [row] = await this.dataSource.query<Record<string, unknown>[]>(
      `SELECT b.*, c.libelle AS "categorieLibelle", f.libelle AS "familleLibelle",
              f.nature, s.code AS "siteCode",
              cb.valeur AS "codeBarre", cb.type AS "codeBarreType"
       ${FROM}
       WHERE b.id = $1 AND b.deleted_at IS NULL ${this.scopeSql(scope, params)}`,
      params,
    );
    if (!row) {
      throw notFound('Bien introuvable.');
    }
    return this.toDetail(row);
  }

  async update(id: string, dto: UpdateAssetDto, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const current = await this.locked(manager, id, dto.version, actor);
      if (isTerminalStatus(current.statut)) {
        throw conflict(
          'BIEN_SORTI',
          'Un bien sorti ne peut plus être modifié.',
        );
      }
      if (
        (dto.emplacementId !== undefined &&
          dto.emplacementId !== current.emplacementId) ||
        (dto.serviceId !== undefined && dto.serviceId !== current.serviceId) ||
        (dto.responsableId !== undefined &&
          dto.responsableId !== current.responsableId)
      ) {
        await this.assertNoActiveTransfer(manager, id);
      }
      await this.assertNotLockedByDepreciation(manager, id, dto);
      const before = this.snapshot(current);
      const next = { ...current };
      if (dto.designation !== undefined) next.designation = dto.designation;
      if (dto.categorieId !== undefined) {
        await this.requireCategory(manager, dto.categorieId);
        next.categorieId = dto.categorieId;
      }
      if (dto.description !== undefined) next.description = dto.description;
      if (dto.urlPhoto !== undefined) next.urlPhoto = dto.urlPhoto;
      if (dto.etat !== undefined) next.etat = dto.etat;
      if (dto.statut !== undefined) {
        if (!patchStatusAllowed(current.statut, dto.statut)) {
          throw unprocessable(
            'Ce changement de statut n’est pas autorisé. Utilisez la sortie pour un statut terminal.',
          );
        }
        next.statut = dto.statut;
      }
      if (dto.emplacementId !== undefined)
        next.emplacementId = dto.emplacementId;
      if (dto.serviceId !== undefined) next.serviceId = dto.serviceId;
      if (dto.centreCoutId !== undefined) next.centreCoutId = dto.centreCoutId;
      if (dto.responsableId !== undefined)
        next.responsableId = dto.responsableId;
      if (dto.bienParentId !== undefined) next.bienParentId = dto.bienParentId;
      if (dto.marque !== undefined) next.marque = dto.marque;
      if (dto.modele !== undefined) next.modele = dto.modele;
      if (dto.numeroSerie !== undefined) next.numeroSerie = dto.numeroSerie;
      if (dto.fournisseurId !== undefined)
        next.fournisseurId = dto.fournisseurId;
      if (dto.numeroFacture !== undefined)
        next.numeroFacture = dto.numeroFacture;
      if (dto.numeroBonCommande !== undefined) {
        next.numeroBonCommande = dto.numeroBonCommande;
      }
      if (dto.dateAcquisition !== undefined)
        next.dateAcquisition = dto.dateAcquisition;
      if (dto.dateMiseEnService !== undefined) {
        next.dateMiseEnService = dto.dateMiseEnService;
      }
      if (dto.garantieFin !== undefined) next.garantieFin = dto.garantieFin;
      if (dto.valeurAcquisition !== undefined) {
        next.valeurAcquisition = this.money(
          dto.valeurAcquisition,
          'valeurAcquisition',
        );
      }
      if (dto.valeurResiduelle !== undefined) {
        next.valeurResiduelle = this.money(
          dto.valeurResiduelle,
          'valeurResiduelle',
        );
      }
      if (dto.modeAmortissement !== undefined) {
        next.modeAmortissement = dto.modeAmortissement;
      }
      if (dto.dureeAmortissementMois !== undefined) {
        next.dureeAmortissementMois = dto.dureeAmortissementMois;
      }
      if (dto.tauxAmortissement !== undefined) {
        next.tauxAmortissement =
          dto.tauxAmortissement === null
            ? null
            : dto.tauxAmortissement.toFixed(4);
      }
      if (dto.coefficientDegressif !== undefined) {
        next.coefficientDegressif =
          dto.coefficientDegressif === null
            ? null
            : dto.coefficientDegressif.toFixed(2);
      }
      if (dto.devise !== undefined)
        next.devise = dto.devise.trim().toUpperCase();
      if (dto.attributsSpecifiques !== undefined) {
        const category = await this.requireCategory(manager, next.categorieId);
        next.attributsSpecifiques = this.attributes(
          category.nature,
          dto.attributsSpecifiques,
        );
      }
      this.assertDates(next);
      if (compareMoney(next.valeurResiduelle, next.valeurAcquisition) > 0) {
        throw unprocessable(
          'La valeur résiduelle ne peut pas dépasser la valeur d’acquisition.',
        );
      }
      await this.assertSerial(manager, next.marque, next.numeroSerie, id);
      if (next.bienParentId) {
        await this.assertParent(manager, id, next.bienParentId);
      }
      const saved = await this.saveVersion(
        manager,
        next,
        dto.version,
        actor.userId,
      );
      await this.audit.record(manager, {
        bienId: id,
        action: AuditAction.MODIFICATION,
        before,
        after: this.snapshot(saved),
      });
    });
    return this.findOne(id, actor);
  }

  async replacePhoto(
    id: string,
    buffer: Buffer,
    actor: AuthenticatedUser,
    publicOrigin?: string,
  ) {
    const stored = await this.photos.upload(id, buffer, publicOrigin);
    try {
      await this.dataSource.transaction(async (manager) => {
        const current = await this.visibleEntity(manager, id, actor);
        if (isTerminalStatus(current.statut)) {
          throw conflict(
            'BIEN_SORTI',
            'Un bien sorti ne peut plus être modifié.',
          );
        }
        const before = this.snapshot(current);
        await manager.query(
          `UPDATE biens_immos
           SET url_photo = $2, version = version + 1, updated_at = now(), updated_by = $3
           WHERE id = $1 AND deleted_at IS NULL`,
          [id, stored.url, actor.userId],
        );
        const saved = await manager.findOneByOrFail(Asset, { id });
        await this.audit.record(manager, {
          bienId: id,
          action: AuditAction.MODIFICATION,
          before,
          after: this.snapshot(saved),
        });
      });
    } catch (error) {
      await this.discardUploaded(stored.path);
      throw error;
    }
    return this.findOne(id, actor);
  }

  async exitAsset(id: string, dto: ExitAssetDto, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const current = await this.locked(manager, id, dto.version, actor);
      if (isTerminalStatus(current.statut)) {
        throw conflict('BIEN_SORTI', 'Ce bien est déjà sorti.');
      }
      await this.assertNoActiveTransfer(manager, id);
      if (dto.statut !== AssetStatus.CEDE && dto.valeurCession !== undefined) {
        throw unprocessable(
          'La valeur de cession n’est admise que pour une cession.',
        );
      }
      const dateError = assetDateError({
        dateAcquisition: current.dateAcquisition,
        dateSortie: dto.dateSortie,
      });
      if (dateError) {
        throw unprocessable(dateError);
      }
      const before = this.snapshot(current);
      current.statut = dto.statut;
      current.dateSortie = dto.dateSortie;
      current.motifSortie = dto.motifSortie;
      current.valeurCession =
        dto.valeurCession === undefined
          ? null
          : this.money(dto.valeurCession, 'valeurCession');
      const saved = await this.saveVersion(
        manager,
        current,
        dto.version,
        actor.userId,
      );
      await this.audit.record(manager, {
        bienId: id,
        action: AuditAction.SORTIE,
        before,
        after: this.snapshot(saved),
      });
    });
    return this.findOne(id, actor);
  }

  async cancelExit(id: string, version: number, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const current = await this.locked(manager, id, version, actor);
      if (!isTerminalStatus(current.statut)) {
        throw conflict('BIEN_SORTI', 'Ce bien n’est pas sorti.');
      }
      const before = this.snapshot(current);
      current.statut = AssetStatus.EN_STOCK;
      current.dateSortie = null;
      current.motifSortie = null;
      current.valeurCession = null;
      const saved = await this.saveVersion(
        manager,
        current,
        version,
        actor.userId,
      );
      await this.audit.record(manager, {
        bienId: id,
        action: AuditAction.MODIFICATION,
        before,
        after: this.snapshot(saved),
        referenceExterne: 'ANNULATION_SORTIE',
      });
    });
    return this.findOne(id, actor);
  }

  async remove(id: string, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const current = await this.visibleEntity(manager, id, actor);
      const [usage] = await manager.query<Record<string, number>[]>(
        `SELECT
           (SELECT count(*)::int FROM codes_barres WHERE bien_id = $1 AND deleted_at IS NULL) AS codes_barres,
           (SELECT count(*)::int FROM biens_immos WHERE bien_parent_id = $1 AND deleted_at IS NULL) AS enfants,
           (SELECT count(*)::int FROM transferts_biens_lignes WHERE bien_id = $1) AS transferts,
           (SELECT count(*)::int FROM inventaires WHERE bien_id = $1) AS inventaires,
           (SELECT count(*)::int FROM amortissements_biens WHERE bien_id = $1 AND deleted_at IS NULL) AS amortissements,
           (SELECT count(*)::int FROM biens_documents bd
              INNER JOIN documents d ON d.id = bd.document_id AND d.deleted_at IS NULL
              WHERE bd.bien_id = $1) AS documents`,
        [id],
      );
      if (Number(usage?.codes_barres) > 0) {
        throw conflict(
          'CODE_BARRE_EXISTANT',
          'Ce bien a déjà un code-barres : passez par la sortie pour le retirer du patrimoine.',
          {
            dependances: [
              { table: 'codes_barres', nombre: Number(usage?.codes_barres) },
            ],
          },
        );
      }
      const reasons: Record<string, string> = {
        enfants: 'un bien rattaché',
        transferts: 'un transfert',
        inventaires: 'un inventaire',
        amortissements: 'un amortissement',
        documents: 'un document',
      };
      const dependances = Object.entries(reasons)
        .filter(([key]) => Number(usage?.[key]) > 0)
        .map(([table]) => ({ table, nombre: Number(usage?.[table]) }));
      if (dependances.length > 0) {
        throw conflict(
          'RESSOURCE_UTILISEE',
          `Impossible de supprimer ce bien : il a ${dependances.map((item) => reasons[item.table]).join(', ')}.`,
          { dependances },
        );
      }
      const before = this.snapshot(current);
      await manager.update(
        Asset,
        { id },
        { deletedAt: new Date(), updatedBy: actor.userId },
      );
      await this.audit.record(manager, {
        bienId: id,
        action: AuditAction.SUPPRESSION,
        before,
        after: null,
      });
    });
  }

  async scan(valeur: string, actor: AuthenticatedUser) {
    const scope = await this.scope.getScope(actor.userId);
    return this.barcodes.findByBarcodeValue(
      this.dataSource.manager,
      valeur,
      scope,
    );
  }

  async issueBarcode(
    id: string,
    dto: { type?: BarcodeType; remplacer?: boolean; valeur?: string },
    actor: AuthenticatedUser,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const asset = await this.visibleEntity(manager, id, actor);
      if (isTerminalStatus(asset.statut)) {
        throw conflict(
          'BIEN_SORTI',
          'Un bien sorti ne peut plus recevoir de code-barres.',
        );
      }
      const barcode = await this.barcodes.issueInTransaction(manager, {
        bienId: id,
        codeBien: asset.codeBien,
        type: dto.type ?? BarcodeType.CODE128,
        valeur: dto.valeur,
        remplacer: dto.remplacer,
      });
      return {
        id: barcode.id,
        valeur: barcode.valeur,
        type: barcode.type,
        actif: barcode.actif,
      };
    });
  }

  async attachDocument(
    id: string,
    file: { originalname: string; buffer: Buffer } | undefined,
    typeDocument: string,
    description: string | null,
    actor: AuthenticatedUser,
  ) {
    if (!file) {
      throw unprocessable('Le fichier est obligatoire.');
    }
    if (!Object.values(DocumentType).includes(typeDocument as DocumentType)) {
      throw unprocessable('Le type de document est invalide.');
    }
    const maxMo = await this.settings.getPositiveNumber(
      SETTING_KEYS.TAILLE_MAX_UPLOAD_MO,
      20,
    );
    const uploaded: { path: string | null } = { path: null };
    try {
      return await this.dataSource.transaction(async (manager) => {
        await this.visibleEntity(manager, id, actor);
        const attached = await this.documents.attach(manager, {
          link: DOCUMENT_LINKS.bien,
          ownerId: id,
          ownerLabel: 'ce bien',
          file: { originalName: file.originalname, buffer: file.buffer },
          typeDocument: typeDocument as DocumentType,
          description,
          userId: actor.userId,
          maxBytes: maxMo * 1024 * 1024,
        });
        uploaded.path = attached.createdObjectPath;
        const document = attached.document;
        await this.audit.record(manager, {
          bienId: id,
          action: AuditAction.AJOUT_DOCUMENT,
          before: null,
          after: {
            documentId: document.id,
            nomOriginal: document.nomOriginal,
            typeDocument: document.typeDocument,
          },
        });
        return {
          id: document.id,
          nomOriginal: document.nomOriginal,
          typeDocument: document.typeDocument,
          tailleOctets: document.tailleOctets,
        };
      });
    } catch (error) {
      await this.documents.discardUploaded(uploaded.path);
      throw error;
    }
  }

  async restore(id: string, actor: AuthenticatedUser) {
    await this.dataSource.transaction(async (manager) => {
      const scope = await this.scope.getScope(actor.userId);
      const params: unknown[] = [id];
      const [row] = await manager.query<{ deletedAt: Date | null }[]>(
        `SELECT b.deleted_at AS "deletedAt"
         ${FROM}
         WHERE b.id = $1 ${this.scopeSql(scope, params)}`,
        params,
      );
      if (!row) {
        throw notFound('Bien introuvable.');
      }
      if (!row.deletedAt) {
        throw conflict('DEJA_ACTIF', 'Ce bien n’est pas supprimé.');
      }
      const asset = await manager.findOneOrFail(Asset, {
        where: { id },
        withDeleted: true,
      });
      const [category] = await manager.query<{ id: string }[]>(
        `SELECT id FROM categorie_biens WHERE id = $1 AND deleted_at IS NULL`,
        [asset.categorieId],
      );
      if (!category) {
        throw conflict(
          'CATEGORIE_SUPPRIMEE',
          'La catégorie de ce bien a été supprimée.',
        );
      }
      if (!asset.emplacementId) {
        throw conflict(
          'EMPLACEMENT_SUPPRIME',
          'L’emplacement de ce bien a été supprimé.',
        );
      }
      const [place] = await manager.query<{ id: string }[]>(
        `SELECT id FROM emplacements WHERE id = $1 AND deleted_at IS NULL`,
        [asset.emplacementId],
      );
      if (!place) {
        throw conflict(
          'EMPLACEMENT_SUPPRIME',
          'L’emplacement de ce bien a été supprimé.',
        );
      }
      await this.assertSerial(manager, asset.marque, asset.numeroSerie, id);
      const before = this.snapshot(asset);
      await manager.query(
        `UPDATE biens_immos
         SET deleted_at = NULL, updated_by = $2, updated_at = now()
         WHERE id = $1`,
        [id, actor.userId],
      );
      const restored = await manager.findOneByOrFail(Asset, { id });
      await this.audit.record(manager, {
        bienId: id,
        action: AuditAction.RESTAURATION,
        before,
        after: this.snapshot(restored),
      });
    });
    return this.findOne(id, actor);
  }

  async listDocuments(id: string, actor: AuthenticatedUser) {
    await this.findOne(id, actor);
    const rows = await this.dataSource.query<Record<string, unknown>[]>(
      `SELECT d.id, d.nom_original AS "nomOriginal", d.type_document AS "typeDocument",
              d.taille_octets AS "tailleOctets", d.description, d.mime_type AS "mimeType",
              d.created_at AS "createdAt"
       FROM documents d
       INNER JOIN biens_documents bd ON bd.document_id = d.id
       WHERE bd.bien_id = $1 AND d.deleted_at IS NULL
       ORDER BY d.created_at`,
      [id],
    );
    return { data: rows };
  }

  async detachDocument(
    id: string,
    documentId: string,
    actor: AuthenticatedUser,
  ) {
    await this.dataSource.transaction(async (manager) => {
      await this.visibleEntity(manager, id, actor);
      const removed = await this.documents.detach(manager, {
        link: DOCUMENT_LINKS.bien,
        ownerId: id,
        documentId,
      });
      if (!removed) {
        throw notFound('Document introuvable.');
      }
      await this.audit.record(manager, {
        bienId: id,
        action: AuditAction.RETRAIT_DOCUMENT,
        before: { documentId },
        after: null,
      });
    });
  }

  async generateBatch(dto: GenerateBarcodeBatchDto, actor: AuthenticatedUser) {
    if (dto.type === BarcodeType.EAN13) {
      throw unprocessable(
        'Un lot ne peut pas émettre de code EAN-13 : la valeur doit être fournie bien par bien.',
      );
    }
    if (dto.bienIds && dto.bienIds.length > 1000) {
      throw unprocessable('Le lot est limité à 1000 biens.');
    }
    const scope = await this.scope.getScope(actor.userId);
    return this.dataSource.transaction(async (manager) => {
      const params: unknown[] = [];
      const where = ['b.deleted_at IS NULL'];
      const scopeClause = this.scopeSql(scope, params);
      if (dto.filtres) {
        this.pushFilters(where, params, dto.filtres);
      }
      if (dto.bienIds?.length) {
        params.push(dto.bienIds);
        where.push(`b.id = ANY($${params.length}::uuid[])`);
      }
      const capped = dto.limite != null && !dto.bienIds?.length;
      if (capped) {
        where.push('cb.id IS NULL');
        where.push(`b.statut NOT IN ('CEDE', 'MIS_AU_REBUT', 'PERDU', 'VOLE')`);
      }
      params.push(capped ? dto.limite : 1001);
      const rows = await manager.query<
        { id: string; codeBien: string; aCode: boolean | string }[]
      >(
        `SELECT b.id, b.code_bien AS "codeBien", (cb.id IS NOT NULL) AS "aCode"
         ${FROM}
         WHERE ${where.join(' AND ')} ${scopeClause}
         ORDER BY b.code_bien
         LIMIT $${params.length}`,
        params,
      );
      if (!capped && rows.length > 1000) {
        throw unprocessable('Le lot est limité à 1000 biens.');
      }
      const found = new Set(rows.map((row) => row.id));
      const erreurs: { bienId: string; message: string }[] = [];
      for (const bienId of dto.bienIds ?? []) {
        if (!found.has(bienId)) {
          erreurs.push({ bienId, message: 'Bien introuvable.' });
        }
      }
      let generes = 0;
      let ignores = 0;
      for (const row of rows) {
        if (row.aCode === true || row.aCode === 't' || row.aCode === 'true') {
          ignores += 1;
          continue;
        }
        await this.barcodes.issueInTransaction(manager, {
          bienId: row.id,
          codeBien: row.codeBien,
          type: dto.type ?? BarcodeType.CODE128,
        });
        generes += 1;
      }
      return { generes, ignores, erreurs };
    });
  }

  async history(id: string, query: HistoryQueryDto, actor: AuthenticatedUser) {
    await this.findOne(id, actor);
    const params: unknown[] = [id];
    const where = ['j.bien_id = $1'];
    if (query.action) {
      params.push(query.action);
      where.push(`j.action = $${params.length}`);
    }
    if (query.du) {
      params.push(query.du);
      where.push(`j.created_at >= $${params.length}::date`);
    }
    if (query.au) {
      params.push(query.au);
      where.push(`j.created_at < ($${params.length}::date + interval '1 day')`);
    }
    const sqlWhere = where.join(' AND ');
    const [count] = await this.dataSource.query<{ total: number }[]>(
      `SELECT count(*)::int AS total FROM journal_audit_biens j WHERE ${sqlWhere}`,
      params,
    );
    const limit = Math.min(query.limit ?? 20, 100);
    const page = query.page ?? 1;
    const pageParams = [...params, limit, (page - 1) * limit];
    const rows = await this.dataSource.query<HistoryRow[]>(
      `SELECT j.id, j.action, j.anciennes_valeurs AS "anciennesValeurs",
              j.nouvelles_valeurs AS "nouvellesValeurs",
              j.champs_modifies AS "champsModifies",
              j.reference_externe AS "referenceExterne",
              j.created_at AS "createdAt",
              u.id AS "userId", u.nom, u.prenom
       FROM journal_audit_biens j
       LEFT JOIN users u ON u.id = j.user_id
       WHERE ${sqlWhere}
       ORDER BY j.created_at ASC
       LIMIT $${pageParams.length - 1} OFFSET $${pageParams.length}`,
      pageParams,
    );
    const labels = await this.resolveForeignLabels(rows);
    const transfers = await this.resolveTransferReferences(rows);
    const total = count?.total ?? 0;
    return {
      data: rows.map((row) => toHistoryLine(row, labels, transfers)),
      meta: {
        total,
        page,
        limit,
        totalPages: total ? Math.ceil(total / limit) : 0,
      },
    };
  }

  async statistics(
    actor: AuthenticatedUser,
    siteId?: string,
    categorieId?: string,
  ) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [];
    let extra = this.scopeSql(scope, params);
    if (siteId) {
      params.push(siteId);
      extra += ` AND s.id = $${params.length}`;
    }
    if (categorieId) {
      params.push(categorieId);
      extra += ` AND b.categorie_id = $${params.length}`;
    }
    const [row] = await this.dataSource.query<Record<string, unknown>[]>(
      `/* biens-statistiques */
       WITH perimetre AS (
         SELECT b.id, b.statut, b.devise, b.valeur_acquisition,
                f.id AS famille_id, f.libelle AS famille_libelle,
                s.id AS site_id, s.code AS site_code, s.nom AS site_nom,
                d.valeur_nette_comptable
         ${FROM}
         LEFT JOIN LATERAL (
           SELECT valeur_nette_comptable
           FROM amortissements_biens
           WHERE bien_id = b.id AND deleted_at IS NULL
           ORDER BY exercice DESC
           LIMIT 1
         ) d ON true
         WHERE b.deleted_at IS NULL ${extra}
       )
       SELECT
         (SELECT count(*)::int FROM perimetre) AS total,
         (SELECT count(*)::int FROM perimetre WHERE valeur_nette_comptable IS NULL) AS sans,
         (SELECT coalesce(json_agg(x), '[]') FROM (
            SELECT statut, count(*)::int AS nombre FROM perimetre GROUP BY statut
          ) x) AS "parStatut",
         (SELECT coalesce(json_agg(x), '[]') FROM (
            SELECT famille_id AS id, famille_libelle AS libelle, count(*)::int AS nombre
            FROM perimetre GROUP BY famille_id, famille_libelle
          ) x) AS "parFamille",
         (SELECT coalesce(json_agg(x), '[]') FROM (
            SELECT site_id AS id, site_code AS code, site_nom AS nom, count(*)::int AS nombre
            FROM perimetre GROUP BY site_id, site_code, site_nom
          ) x) AS "parSite",
         (SELECT coalesce(json_agg(x), '[]') FROM (
            SELECT devise,
                   sum(valeur_acquisition)::text AS "valeurAcquisition",
                   sum(coalesce(valeur_nette_comptable, valeur_acquisition))::text AS vnc
            FROM perimetre GROUP BY devise
          ) x) AS valeurs`,
      params,
    );
    return {
      total: row?.total ?? 0,
      biensSansCalculAmortissement: row?.sans ?? 0,
      parStatut: row?.parStatut ?? [],
      parFamille: row?.parFamille ?? [],
      parSite: row?.parSite ?? [],
      valeurs: (
        (row?.valeurs as {
          devise: string;
          valeurAcquisition: string;
          vnc: string;
        }[]) ?? []
      ).map((item) => ({
        devise: item.devise,
        valeurAcquisition: moneyToNumber(item.valeurAcquisition),
        vnc: moneyToNumber(item.vnc),
      })),
    };
  }

  private async requirePlace(
    manager: EntityManager,
    emplacementId: string,
    scope: SiteScope,
  ) {
    const [place] = await manager.query<{ siteId: string }[]>(
      `SELECT s.id AS "siteId"
       FROM emplacements e
       INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
       INNER JOIN sites s ON s.id = z.site_id AND s.deleted_at IS NULL
       WHERE e.id = $1 AND e.deleted_at IS NULL`,
      [emplacementId],
    );
    if (!place || (!scope.tous && !scope.siteIds.includes(place.siteId))) {
      throw notFound('Emplacement introuvable.');
    }
    return place;
  }

  private async requireCategory(manager: EntityManager, categorieId: string) {
    const [category] = await manager.query<
      {
        nature: AssetNature;
        amortissable: boolean;
        mode: DepreciationMethod;
        duree: number | null;
        taux: string | null;
      }[]
    >(
      `SELECT f.nature, c.amortissable,
              c.mode_amortissement_defaut AS mode,
              c.duree_amortissement_defaut_mois AS duree,
              c.taux_defaut AS taux
       FROM categorie_biens c
       INNER JOIN famille_biens f ON f.id = c.famille_id AND f.deleted_at IS NULL
       WHERE c.id = $1 AND c.deleted_at IS NULL`,
      [categorieId],
    );
    if (!category) {
      throw unprocessable('La catégorie est introuvable.');
    }
    return category;
  }

  private async assertCodeAvailable(
    manager: EntityManager,
    codeBien: string,
  ): Promise<void> {
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT id FROM biens_immos
       WHERE deleted_at IS NULL AND lower(code_bien) = lower($1)
       LIMIT 1`,
      [codeBien],
    );
    if (row) {
      throw conflict(
        'CODE_BIEN_DEJA_UTILISE',
        'Ce code de bien est déjà utilisé.',
      );
    }
  }

  private async assertSerial(
    manager: EntityManager,
    marque: string | null,
    numeroSerie: string | null,
    ignoreId: string | null,
  ) {
    if (!numeroSerie) {
      return;
    }
    const [row] = await manager.query<{ codeBien: string }[]>(
      `SELECT code_bien AS "codeBien" FROM biens_immos
       WHERE deleted_at IS NULL AND numero_serie IS NOT NULL
         AND lower(numero_serie) = lower($1)
         AND lower(coalesce(marque, '')) = lower(coalesce($2, ''))
         AND ($3::uuid IS NULL OR id <> $3)
       LIMIT 1`,
      [numeroSerie, marque, ignoreId],
    );
    if (row) {
      throw conflict(
        'NUMERO_SERIE_DEJA_UTILISE',
        'Ce numéro de série est déjà utilisé.',
        { codeBien: row.codeBien },
      );
    }
  }

  private async assertParent(
    manager: EntityManager,
    id: string,
    parentId: string,
  ) {
    const [parent] = await manager.query<
      { statut: AssetStatus; deletedAt: Date | null }[]
    >(
      `SELECT statut, deleted_at AS "deletedAt"
       FROM biens_immos WHERE id = $1`,
      [parentId],
    );
    if (!parent || parent.deletedAt) {
      throw conflict(
        'CYCLE_BIEN',
        'Ce rattachement pointe vers un bien introuvable.',
      );
    }
    if (isTerminalStatus(parent.statut)) {
      throw unprocessable('Le bien parent est dans un statut terminal.');
    }
    const ancestors = await manager.query<{ id: string }[]>(
      `WITH RECURSIVE ascendants AS (
         SELECT id, bien_parent_id FROM biens_immos
         WHERE id = $1 AND deleted_at IS NULL
         UNION ALL
         SELECT b.id, b.bien_parent_id FROM biens_immos b
         INNER JOIN ascendants a ON b.id = a.bien_parent_id
         WHERE b.deleted_at IS NULL
       )
       SELECT id FROM ascendants`,
      [parentId],
    );
    if (
      parentChainContains(
        ancestors.map((row) => row.id),
        id,
      )
    ) {
      throw conflict('CYCLE_BIEN', 'Ce rattachement créerait un cycle.');
    }
  }

  private async assertNoActiveTransfer(manager: EntityManager, id: string) {
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT t.id FROM transferts_biens_lignes l
       INNER JOIN transferts_biens t ON t.id = l.transfert_id AND t.deleted_at IS NULL
       WHERE l.bien_id = $1 AND t.statut IN ('SOUMIS', 'VALIDE')
       LIMIT 1`,
      [id],
    );
    if (row) {
      throw conflict(
        'BIEN_DANS_TRANSFERT_ACTIF',
        'Ce bien figure dans un transfert en cours.',
      );
    }
  }

  private async assertNotLockedByDepreciation(
    manager: EntityManager,
    id: string,
    dto: UpdateAssetDto,
  ) {
    const locked = [
      'valeurAcquisition',
      'valeurResiduelle',
      'dateMiseEnService',
      'modeAmortissement',
      'dureeAmortissementMois',
      'tauxAmortissement',
      'coefficientDegressif',
    ].some((field) => dto[field as keyof UpdateAssetDto] !== undefined);
    if (!locked) {
      return;
    }
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT id FROM amortissements_biens
       WHERE bien_id = $1 AND deleted_at IS NULL LIMIT 1`,
      [id],
    );
    if (row) {
      throw conflict(
        'AMORTISSEMENT_EXISTANT',
        'Les données d’amortissement ne peuvent plus être modifiées.',
      );
    }
  }

  private async assertLinks(
    manager: EntityManager,
    dto: {
      serviceId?: string | null;
      centreCoutId?: string | null;
      fournisseurId?: string | null;
      responsableId?: string | null;
      bienParentId?: string | null;
    },
    selfId: string | null,
  ) {
    if (dto.serviceId) {
      await this.exists(
        manager,
        'services',
        dto.serviceId,
        'Le service est introuvable.',
      );
    }
    if (dto.centreCoutId) {
      await this.exists(
        manager,
        'centres_couts',
        dto.centreCoutId,
        'Le centre de coûts est introuvable.',
      );
    }
    if (dto.fournisseurId) {
      await this.exists(
        manager,
        'fournisseurs',
        dto.fournisseurId,
        'Le fournisseur est introuvable.',
      );
    }
    if (dto.responsableId) {
      const [user] = await manager.query<{ id: string }[]>(
        `SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL AND actif = true`,
        [dto.responsableId],
      );
      if (!user) {
        throw unprocessable('Le responsable doit être un utilisateur actif.');
      }
    }
    if (dto.bienParentId && selfId) {
      await this.assertParent(manager, selfId, dto.bienParentId);
    } else if (dto.bienParentId) {
      const [parent] = await manager.query<{ statut: AssetStatus }[]>(
        `SELECT statut FROM biens_immos WHERE id = $1 AND deleted_at IS NULL`,
        [dto.bienParentId],
      );
      if (!parent) {
        throw unprocessable('Le bien parent est introuvable.');
      }
      if (isTerminalStatus(parent.statut)) {
        throw unprocessable('Le bien parent est dans un statut terminal.');
      }
    }
  }

  private async exists(
    manager: EntityManager,
    table: string,
    id: string,
    message: string,
  ) {
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT id FROM ${table} WHERE id = $1 AND deleted_at IS NULL`,
      [id],
    );
    if (!row) {
      throw unprocessable(message);
    }
  }

  private async locked(
    manager: EntityManager,
    id: string,
    version: number,
    actor: AuthenticatedUser,
  ) {
    const asset = await this.visibleEntity(manager, id, actor);
    if (asset.version !== version) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
    return asset;
  }

  private async visibleEntity(
    manager: EntityManager,
    id: string,
    actor: AuthenticatedUser,
  ) {
    const scope = await this.scope.getScope(actor.userId);
    const params: unknown[] = [id];
    const [row] = await manager.query<{ id: string }[]>(
      `SELECT b.id ${FROM} WHERE b.id = $1 AND b.deleted_at IS NULL ${this.scopeSql(scope, params)}`,
      params,
    );
    if (!row) {
      throw notFound('Bien introuvable.');
    }
    return manager.findOneByOrFail(Asset, { id });
  }

  private async saveVersion(
    manager: EntityManager,
    asset: Asset,
    version: number,
    userId: string,
  ) {
    const result = await manager.update(
      Asset,
      { id: asset.id, version },
      {
        designation: asset.designation,
        description: asset.description,
        urlPhoto: asset.urlPhoto,
        categorieId: asset.categorieId,
        emplacementId: asset.emplacementId,
        serviceId: asset.serviceId,
        centreCoutId: asset.centreCoutId,
        responsableId: asset.responsableId,
        bienParentId: asset.bienParentId,
        etat: asset.etat,
        statut: asset.statut,
        marque: asset.marque,
        modele: asset.modele,
        numeroSerie: asset.numeroSerie,
        fournisseurId: asset.fournisseurId,
        numeroFacture: asset.numeroFacture,
        numeroBonCommande: asset.numeroBonCommande,
        dateAcquisition: asset.dateAcquisition,
        dateMiseEnService: asset.dateMiseEnService,
        valeurAcquisition: asset.valeurAcquisition,
        devise: asset.devise,
        valeurResiduelle: asset.valeurResiduelle,
        modeAmortissement: asset.modeAmortissement,
        dureeAmortissementMois: asset.dureeAmortissementMois,
        tauxAmortissement: asset.tauxAmortissement,
        coefficientDegressif: asset.coefficientDegressif,
        garantieFin: asset.garantieFin,
        dateSortie: asset.dateSortie,
        motifSortie: asset.motifSortie,
        valeurCession: asset.valeurCession,
        attributsSpecifiques: asset.attributsSpecifiques as never,
        version: version + 1,
        updatedBy: userId,
      },
    );
    if (!result.affected) {
      throw conflict(
        'CONFLIT_VERSION',
        'La ressource a été modifiée entre-temps. Rechargez-la puis réessayez.',
      );
    }
    return manager.findOneByOrFail(Asset, { id: asset.id });
  }

  private scopeSql(scope: SiteScope, params: unknown[]): string {
    return assetScopeSql(scope, params);
  }

  private pushFilters(
    where: string[],
    params: unknown[],
    query: AssetsQueryDto,
  ) {
    pushAssetFilters(where, params, query);
  }

  private assertDates(asset: {
    dateAcquisition: string;
    dateMiseEnService?: string | null;
    garantieFin?: string | null;
    dateSortie?: string | null;
  }) {
    const message = assetDateError(asset);
    if (message) {
      throw unprocessable(message);
    }
  }

  private rate(value: number | null | undefined): string | null | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (value === null) {
      return null;
    }
    if (value < 0 || value > 100) {
      throw unprocessable('Le taux doit être compris entre 0 et 100.');
    }
    return value.toFixed(4);
  }

  private money(value: number, label: string): string {
    try {
      return parseMoney(value, label);
    } catch (error) {
      if (error instanceof MoneyError) {
        throw unprocessable(error.message);
      }
      throw error;
    }
  }

  private attributes(nature: AssetNature, value: unknown) {
    const result = validateSpecificAttributes(nature, value ?? {});
    if (!result.ok) {
      throw unprocessable(result.message);
    }
    return result.value;
  }

  private snapshot(asset: Asset): Record<string, unknown> {
    return assetSnapshot(asset);
  }

  private toDetail(row: Record<string, unknown>) {
    return {
      id: row.id,
      version: row.version,
      codeBien: row.code_bien,
      designation: row.designation,
      description: row.description,
      urlPhoto: row.url_photo,
      categorieId: row.categorie_id,
      emplacementId: row.emplacement_id,
      serviceId: row.service_id,
      centreCoutId: row.centre_cout_id,
      responsableId: row.responsable_id,
      bienParentId: row.bien_parent_id,
      etat: row.etat,
      statut: row.statut,
      marque: row.marque,
      modele: row.modele,
      numeroSerie: row.numero_serie,
      fournisseurId: row.fournisseur_id,
      dateAcquisition: row.date_acquisition,
      dateMiseEnService: row.date_mise_en_service,
      valeurAcquisition: moneyToNumber(scalarText(row.valeur_acquisition)),
      valeurResiduelle: moneyToNumber(scalarText(row.valeur_residuelle)),
      devise: row.devise,
      modeAmortissement: row.mode_amortissement,
      dureeAmortissementMois: row.duree_amortissement_mois,
      tauxAmortissement: row.taux_amortissement,
      coefficientDegressif: row.coefficient_degressif,
      garantieFin: row.garantie_fin,
      dateSortie: row.date_sortie,
      motifSortie: row.motif_sortie,
      valeurCession:
        row.valeur_cession == null
          ? null
          : moneyToNumber(scalarText(row.valeur_cession)),
      attributsSpecifiques: row.attributs_specifiques,
      categorie: { id: row.categorie_id, libelle: row.categorieLibelle },
      famille: { libelle: row.familleLibelle, nature: row.nature },
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      codeBarreActif: row.codeBarre
        ? { valeur: row.codeBarre, type: row.codeBarreType }
        : null,
    };
  }

  private async resolveForeignLabels(
    rows: HistoryRow[],
  ): Promise<HistoryLabels> {
    const ids = new Map<string, Set<string>>();
    for (const row of rows) {
      for (const field of Object.keys(FOREIGN_LABELS)) {
        for (const source of [row.anciennesValeurs, row.nouvellesValeurs]) {
          const value = source?.[field];
          if (typeof value === 'string' && UUID_TEXT.test(value)) {
            const bucket = ids.get(field) ?? new Set<string>();
            bucket.add(value);
            ids.set(field, bucket);
          }
        }
      }
    }
    const labels: HistoryLabels = {};
    for (const [field, values] of ids) {
      const found = await this.dataSource.query<
        { id: string; label: string }[]
      >(FOREIGN_LABELS[field], [[...values]]);
      labels[field] = new Map(found.map((item) => [item.id, item.label]));
    }
    return labels;
  }

  /**
   * For TRANSFERT entries, `referenceExterne` is the transfer id: one query resolves
   * the readable reference of every transfer on the page.
   */
  private async resolveTransferReferences(
    rows: HistoryRow[],
  ): Promise<Map<string, string>> {
    const ids = new Set<string>();
    for (const row of rows) {
      if (
        row.action === String(AuditAction.TRANSFERT) &&
        row.referenceExterne &&
        UUID_TEXT.test(row.referenceExterne)
      ) {
        ids.add(row.referenceExterne);
      }
    }
    if (ids.size === 0) {
      return new Map();
    }
    const found = await this.dataSource.query<
      { id: string; reference: string }[]
    >(
      `SELECT id::text, reference FROM transferts_biens WHERE id = ANY($1::uuid[])`,
      [[...ids]],
    );
    return new Map(found.map((item) => [item.id, item.reference]));
  }
}

const FOREIGN_LABELS: Record<string, string> = {
  categorieId: `SELECT id::text, libelle AS label FROM categorie_biens WHERE id = ANY($1::uuid[])`,
  emplacementId: `SELECT id::text, nom AS label FROM emplacements WHERE id = ANY($1::uuid[])`,
  serviceId: `SELECT id::text, nom AS label FROM services WHERE id = ANY($1::uuid[])`,
  centreCoutId: `SELECT id::text, libelle AS label FROM centres_couts WHERE id = ANY($1::uuid[])`,
  responsableId: `SELECT id::text, trim(both ' ' FROM nom || ' ' || prenom) AS label FROM users WHERE id = ANY($1::uuid[])`,
  bienParentId: `SELECT id::text, code_bien AS label FROM biens_immos WHERE id = ANY($1::uuid[])`,
  fournisseurId: `SELECT id::text, raison_sociale AS label FROM fournisseurs WHERE id = ANY($1::uuid[])`,
};

const UUID_TEXT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface HistoryRow {
  id: string;
  action: string;
  anciennesValeurs: Record<string, unknown> | null;
  nouvellesValeurs: Record<string, unknown> | null;
  champsModifies: string[] | null;
  referenceExterne: string | null;
  createdAt: Date;
  userId: string | null;
  nom: string | null;
  prenom: string | null;
}

interface HistoryLabels {
  [field: string]: Map<string, string>;
}

function scalarText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  return '0';
}

function toListItem(row: Record<string, unknown>) {
  return {
    id: row.id,
    codeBien: row.codeBien,
    designation: row.designation,
    categorie: { id: row.categorieId, libelle: row.categorieLibelle },
    famille: {
      id: row.familleId,
      libelle: row.familleLibelle,
      nature: row.nature,
    },
    emplacement: {
      site: { id: row.siteId, code: row.siteCode, nom: row.siteNom },
      zone: { id: row.zoneId, code: row.zoneCode, nom: row.zoneNom },
      emplacement: {
        id: row.emplacementId,
        code: row.emplacementCode,
        nom: row.emplacementNom,
      },
    },
    service: row.serviceId
      ? { id: row.serviceId, code: row.serviceCode, nom: row.serviceNom }
      : null,
    createur: row.createurId
      ? { id: row.createurId, prenom: row.createurPrenom, nom: row.createurNom }
      : null,
    statut: row.statut,
    etat: row.etat,
    valeurAcquisition: moneyToNumber(scalarText(row.valeurAcquisition)),
    devise: row.devise,
    dateAcquisition: row.dateAcquisition,
    version: row.version,
    urlPhoto: row.urlPhoto,
    createdAt: row.createdAt,
    codeBarreActif: row.codeBarre
      ? { valeur: row.codeBarre, type: row.codeBarreType }
      : null,
  };
}

function toHistoryLine(
  row: HistoryRow,
  labels: HistoryLabels,
  transfers: Map<string, string>,
) {
  const transferReference =
    row.action === String(AuditAction.TRANSFERT) && row.referenceExterne
      ? transfers.get(row.referenceExterne)
      : undefined;
  const libelles: Record<
    string,
    { anciennes?: string | null; nouvelles?: string | null }
  > = {};
  for (const field of Object.keys(FOREIGN_LABELS)) {
    const before = row.anciennesValeurs?.[field];
    const after = row.nouvellesValeurs?.[field];
    const beforeId = typeof before === 'string' ? before : undefined;
    const afterId = typeof after === 'string' ? after : undefined;
    if (!beforeId && !afterId) {
      continue;
    }
    const known = labels[field];
    libelles[field] = {
      ...(beforeId ? { anciennes: known?.get(beforeId) ?? null } : {}),
      ...(afterId ? { nouvelles: known?.get(afterId) ?? null } : {}),
    };
  }
  return {
    id: row.id,
    action: row.action,
    anciennesValeurs: row.anciennesValeurs,
    nouvellesValeurs: row.nouvellesValeurs,
    champsModifies: row.champsModifies,
    referenceExterne: row.referenceExterne,
    transfert:
      transferReference && row.referenceExterne
        ? { id: row.referenceExterne, reference: transferReference }
        : null,
    campagne: null,
    createdAt: row.createdAt,
    utilisateur: row.userId
      ? { id: row.userId, nom: row.nom, prenom: row.prenom }
      : null,
    libelles,
  };
}
