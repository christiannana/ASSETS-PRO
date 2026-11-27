import { DataSource, EntityManager, ObjectLiteral } from 'typeorm';
import { DepreciationMethod } from '../../common/enums/depreciation-method.enum';
import { AssetCategory } from '../../modules/asset-categories/entities/asset-category.entity';
import { AssetFamily } from '../../modules/asset-families/entities/asset-family.entity';
import { AssetNature } from '../../modules/asset-families/enums/asset-nature.enum';
import { CostCenter } from '../../modules/cost-centers/entities/cost-center.entity';
import { DepartmentCostCenter } from '../../modules/departments/entities/department-cost-center.entity';
import { Department } from '../../modules/departments/entities/department.entity';
import { Location } from '../../modules/locations/entities/location.entity';
import { LocationType } from '../../modules/locations/enums/location-type.enum';
import { Place } from '../../modules/places/entities/place.entity';
import { PlaceType } from '../../modules/places/enums/place-type.enum';
import { AssetStatus } from '../../modules/assets/enums/asset.enums';
import { Site } from '../../modules/sites/entities/site.entity';
import { Supplier } from '../../modules/suppliers/entities/supplier.entity';
import { Zone } from '../../modules/zones/entities/zone.entity';

export class DemoSeedError extends Error {}

export interface DemoSeedOptions {
  nodeEnv?: string;
  allowProduction?: boolean;
}

const DEMO_LOCK = `SELECT pg_advisory_xact_lock(hashtext('asset-pro:seed-demo'))`;

/** Refuses the demonstration data when the process is running in production. */
export function assertDemoSeedAllowed(
  nodeEnv: string | undefined,
  allowProduction: boolean,
): void {
  if (nodeEnv === 'production' && !allowProduction) {
    throw new DemoSeedError(
      'Le jeu de démonstration est refusé lorsque NODE_ENV=production. Relancez la commande avec --allow-production pour l’exécuter explicitement.',
    );
  }
}

/**
 * Idempotent demonstration referentials. Existing rows (matched by code) are
 * left untouched, including values edited after the first run.
 */
export async function runDemoSeed(
  dataSource: DataSource,
  options: DemoSeedOptions = {},
): Promise<{ insertions: number }> {
  assertDemoSeedAllowed(options.nodeEnv, options.allowProduction === true);
  return dataSource.transaction(async (manager) => {
    await manager.query(DEMO_LOCK);
    let insertions = 0;

    const dla = await ensure(manager, Site, { code: 'DLA01' }, () => {
      insertions += 1;
      return {
        code: 'DLA01',
        nom: 'Site de Douala',
        ville: 'Douala',
        pays: 'Cameroun',
        actif: true,
      };
    });
    const yde = await ensure(manager, Site, { code: 'YDE01' }, () => {
      insertions += 1;
      return {
        code: 'YDE01',
        nom: 'Site de Yaoundé',
        ville: 'Yaoundé',
        pays: 'Cameroun',
        actif: true,
      };
    });

    for (const siteId of [dla, yde]) {
      const batiment = await ensure(
        manager,
        Location,
        { code: 'BAT01', siteId },
        () => {
          insertions += 1;
          return {
            code: 'BAT01',
            nom: 'Bâtiment principal',
            type: LocationType.BATIMENT,
            siteId,
          };
        },
      );
      const etage = await ensure(
        manager,
        Location,
        { code: 'ETG01', siteId },
        () => {
          insertions += 1;
          return {
            code: 'ETG01',
            nom: 'Étage 1',
            type: LocationType.ETAGE,
            siteId,
          };
        },
      );
      const accueil = await ensure(
        manager,
        Zone,
        { code: 'ZN01', localisationId: batiment },
        () => {
          insertions += 1;
          return { code: 'ZN01', nom: 'Accueil', localisationId: batiment };
        },
      );
      const bureaux = await ensure(
        manager,
        Zone,
        { code: 'ZN02', localisationId: etage },
        () => {
          insertions += 1;
          return { code: 'ZN02', nom: 'Bureaux', localisationId: etage };
        },
      );
      await ensure(manager, Place, { code: 'SAL01', zoneId: accueil }, () => {
        insertions += 1;
        return {
          code: 'SAL01',
          nom: 'Salle de réunion',
          type: PlaceType.SALLE,
          zoneId: accueil,
          capacite: 12,
        };
      });
      await ensure(manager, Place, { code: 'BUR01', zoneId: bureaux }, () => {
        insertions += 1;
        return {
          code: 'BUR01',
          nom: 'Bureau 1',
          type: PlaceType.BUREAU,
          zoneId: bureaux,
          capacite: 4,
        };
      });
    }

    const direction = await ensure(manager, Department, { code: 'DIR' }, () => {
      insertions += 1;
      return { code: 'DIR', nom: 'Direction générale', actif: true };
    });
    await ensure(manager, Department, { code: 'DAF' }, () => {
      insertions += 1;
      return {
        code: 'DAF',
        nom: 'Direction administrative et financière',
        parentId: direction,
        actif: true,
      };
    });
    const dsi = await ensure(manager, Department, { code: 'DSI' }, () => {
      insertions += 1;
      return {
        code: 'DSI',
        nom: 'Direction des systèmes d’information',
        actif: true,
      };
    });
    await ensure(manager, Department, { code: 'LOG' }, () => {
      insertions += 1;
      return { code: 'LOG', nom: 'Logistique', actif: true };
    });

    const adminCenter = await ensure(
      manager,
      CostCenter,
      { code: 'CCADM' },
      () => {
        insertions += 1;
        return { code: 'CCADM', libelle: 'Administration', actif: true };
      },
    );
    const itCenter = await ensure(
      manager,
      CostCenter,
      { code: 'CCINF' },
      () => {
        insertions += 1;
        return { code: 'CCINF', libelle: 'Informatique', actif: true };
      },
    );
    insertions += await ensureLink(manager, direction, adminCenter, true);
    insertions += await ensureLink(manager, dsi, itCenter, true);

    await ensure(manager, Supplier, { code: 'DELL' }, () => {
      insertions += 1;
      return {
        code: 'DELL',
        raisonSociale: 'Dell Technologies',
        email: 'contact@dell.example',
        telephone: '+237699001122',
        actif: true,
      };
    });
    await ensure(manager, Supplier, { code: 'HP' }, () => {
      insertions += 1;
      return {
        code: 'HP',
        raisonSociale: 'HP Inc.',
        email: 'contact@hp.example',
        telephone: '+237699003344',
        actif: true,
      };
    });

    const families: {
      code: string;
      libelle: string;
      nature: AssetNature;
      category: {
        code: string;
        libelle: string;
        prefixeCode: string;
        amortissable: boolean;
        mode: DepreciationMethod;
        duree: number | null;
        taux: string | null;
      };
    }[] = [
      {
        code: 'INFO',
        libelle: 'Matériel informatique',
        nature: AssetNature.MATERIEL_INFORMATIQUE,
        category: {
          code: 'INF',
          libelle: 'Ordinateurs',
          prefixeCode: 'INF',
          amortissable: true,
          mode: DepreciationMethod.LINEAIRE,
          duree: 36,
          taux: '33.3333',
        },
      },
      {
        code: 'MOBI',
        libelle: 'Mobilier',
        nature: AssetNature.MOBILIER_EQUIPEMENT,
        category: {
          code: 'MOB',
          libelle: 'Mobilier de bureau',
          prefixeCode: 'MOB',
          amortissable: true,
          mode: DepreciationMethod.LINEAIRE,
          duree: 60,
          taux: '20.0000',
        },
      },
      {
        code: 'VEHI',
        libelle: 'Véhicules',
        nature: AssetNature.VEHICULE,
        category: {
          code: 'VEH',
          libelle: 'Véhicules de service',
          prefixeCode: 'VEH',
          amortissable: true,
          mode: DepreciationMethod.LINEAIRE,
          duree: 60,
          taux: '20.0000',
        },
      },
      {
        code: 'IMME',
        libelle: 'Immobilier',
        nature: AssetNature.IMMOBILIER,
        category: {
          code: 'IMM',
          libelle: 'Bâtiments',
          prefixeCode: 'IMM',
          amortissable: false,
          mode: DepreciationMethod.NON_AMORTISSABLE,
          duree: null,
          taux: null,
        },
      },
    ];

    for (const family of families) {
      const familleId = await ensure(
        manager,
        AssetFamily,
        { code: family.code },
        () => {
          insertions += 1;
          return {
            code: family.code,
            libelle: family.libelle,
            nature: family.nature,
          };
        },
      );
      await ensure(
        manager,
        AssetCategory,
        { code: family.category.code },
        () => {
          insertions += 1;
          return {
            code: family.category.code,
            libelle: family.category.libelle,
            familleId,
            prefixeCode: family.category.prefixeCode,
            amortissable: family.category.amortissable,
            modeAmortissementDefaut: family.category.mode,
            dureeAmortissementDefautMois: family.category.duree,
            tauxDefaut: family.category.taux,
          };
        },
      );
    }

    insertions += await seedDemoAssets(manager);

    return { insertions };
  });
}

async function ensure<Entity extends ObjectLiteral>(
  manager: EntityManager,
  entity: { new (): Entity },
  where: Record<string, unknown>,
  build: () => ObjectLiteral,
): Promise<string> {
  const existing = await manager.findOne(entity, {
    where: where as never,
  });
  if (existing && typeof existing.id === 'string') {
    return existing.id;
  }
  const result = await manager.insert(entity, build() as never);
  return (result.identifiers[0] as { id: string }).id;
}

async function ensureLink(
  manager: EntityManager,
  serviceId: string,
  centreCoutId: string,
  principal: boolean,
): Promise<number> {
  const existing = await manager.findOne(DepartmentCostCenter, {
    where: { serviceId, centreCoutId },
  });
  if (existing) {
    return 0;
  }
  await manager.insert(DepartmentCostCenter, {
    serviceId,
    centreCoutId,
    principal,
  });
  return 1;
}

interface DemoAsset {
  serial: string;
  category: string;
  site: string;
  place: string;
  designation: string;
  marque: string | null;
  valeur: string;
  statut: AssetStatus;
  attributes: Record<string, unknown>;
}

const DEMO_ASSETS: readonly DemoAsset[] = [
  {
    serial: 'DEMO-0001',
    category: 'INF',
    site: 'DLA01',
    place: 'BUR01',
    designation: 'Portable de direction',
    marque: 'Dell',
    valeur: '850000.00',
    statut: AssetStatus.EN_SERVICE,
    attributes: {},
  },
  {
    serial: 'DEMO-0002',
    category: 'INF',
    site: 'DLA01',
    place: 'SAL01',
    designation: 'Écran de salle de réunion',
    marque: 'Dell',
    valeur: '180000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {},
  },
  {
    serial: 'DEMO-0003',
    category: 'INF',
    site: 'YDE01',
    place: 'BUR01',
    designation: 'Station de travail',
    marque: 'HP',
    valeur: '920000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {},
  },
  {
    serial: 'DEMO-0004',
    category: 'MOB',
    site: 'DLA01',
    place: 'BUR01',
    designation: 'Bureau de direction',
    marque: 'Demo',
    valeur: '250000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {},
  },
  {
    serial: 'DEMO-0005',
    category: 'MOB',
    site: 'DLA01',
    place: 'SAL01',
    designation: 'Table de réunion',
    marque: 'Demo',
    valeur: '400000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {},
  },
  {
    serial: 'DEMO-0006',
    category: 'MOB',
    site: 'YDE01',
    place: 'BUR01',
    designation: 'Armoire d’archives',
    marque: 'Demo',
    valeur: '175000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {},
  },
  {
    serial: 'DEMO-0007',
    category: 'VEH',
    site: 'DLA01',
    place: 'BUR01',
    designation: 'Berline de service',
    marque: 'Demo',
    valeur: '15000000.00',
    statut: AssetStatus.EN_SERVICE,
    attributes: { immatriculation: 'LT 1001 AA', kilometrage: 12000 },
  },
  {
    serial: 'DEMO-0008',
    category: 'VEH',
    site: 'YDE01',
    place: 'SAL01',
    designation: 'Pick-up logistique',
    marque: 'Demo',
    valeur: '18000000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: { immatriculation: 'CE 2002 BB', kilometrage: 34000 },
  },
  {
    serial: 'DEMO-0009',
    category: 'VEH',
    site: 'YDE01',
    place: 'BUR01',
    designation: 'Moto de liaison',
    marque: 'Demo',
    valeur: '1500000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: { immatriculation: 'LT 3003 MC', kilometrage: 8000 },
  },
  {
    serial: 'DEMO-0010',
    category: 'IMM',
    site: 'DLA01',
    place: 'SAL01',
    designation: 'Bâtiment principal de Douala',
    marque: null,
    valeur: '250000000.00',
    statut: AssetStatus.EN_SERVICE,
    attributes: {
      superficieM2: 420,
      titreFoncier: 'TF-DLA-001',
      adresse: 'Douala',
    },
  },
  {
    serial: 'DEMO-0011',
    category: 'IMM',
    site: 'YDE01',
    place: 'SAL01',
    designation: 'Bâtiment annexe de Yaoundé',
    marque: null,
    valeur: '180000000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {
      superficieM2: 260,
      titreFoncier: 'TF-YDE-001',
      adresse: 'Yaoundé',
    },
  },
  {
    serial: 'DEMO-0012',
    category: 'INF',
    site: 'YDE01',
    place: 'SAL01',
    designation: 'Onduleur de salle serveurs',
    marque: 'HP',
    valeur: '320000.00',
    statut: AssetStatus.EN_STOCK,
    attributes: {},
  },
];

async function seedDemoAssets(manager: EntityManager): Promise<number> {
  const categories = await manager.query<
    {
      id: string;
      code: string;
      amortissable: boolean;
      mode: DepreciationMethod;
      duree: number | null;
      taux: string | null;
    }[]
  >(
    `SELECT id, code, amortissable,
            mode_amortissement_defaut AS mode,
            duree_amortissement_defaut_mois AS duree,
            taux_defaut AS taux
     FROM categorie_biens
     WHERE deleted_at IS NULL AND code IN ('INF', 'MOB', 'VEH', 'IMM')`,
  );
  const categoryByCode = new Map(categories.map((row) => [row.code, row]));
  let insertions = 0;
  for (const [index, sample] of DEMO_ASSETS.entries()) {
    const category = categoryByCode.get(sample.category);
    const placeId = await demoPlaceId(manager, sample.site, sample.place);
    if (!category || !placeId) {
      throw new DemoSeedError(
        `Référentiel de démonstration incomplet pour ${sample.serial}.`,
      );
    }
    const [existing] = await manager.query<{ id: string; codeBien: string }[]>(
      `SELECT id, code_bien AS "codeBien"
       FROM biens_immos
       WHERE numero_serie = $1 AND deleted_at IS NULL`,
      [sample.serial],
    );
    const sequence = String(index + 1).padStart(5, '0');
    const codeBien = `${sample.category}-${sample.site}-2020-${sequence}`;
    let assetId = existing?.id;
    if (!existing) {
      const inserted = await manager.query<{ id: string }[]>(
        `INSERT INTO biens_immos (
           code_bien, designation, categorie_id, emplacement_id, etat, statut,
           marque, numero_serie, date_acquisition, valeur_acquisition, devise,
           valeur_residuelle, mode_amortissement, duree_amortissement_mois,
           taux_amortissement, attributs_specifiques, created_at, updated_at, version
         ) VALUES (
           $1, $2, $3, $4, 'BON', $5,
           $6, $7, '2020-06-15', $8, 'XAF',
           0, $9, $10,
           $11, $12::jsonb, now(), now(), 1
         )
         RETURNING id`,
        [
          codeBien,
          sample.designation,
          category.id,
          placeId,
          sample.statut,
          sample.marque,
          sample.serial,
          sample.valeur,
          category.amortissable
            ? category.mode
            : DepreciationMethod.NON_AMORTISSABLE,
          category.amortissable ? category.duree : null,
          category.amortissable ? category.taux : null,
          JSON.stringify(sample.attributes),
        ],
      );
      assetId = inserted[0]?.id;
      insertions += 1;
    }
    if (!assetId) {
      throw new DemoSeedError(
        `Bien de démonstration introuvable : ${sample.serial}.`,
      );
    }
    const [barcode] = await manager.query<{ id: string }[]>(
      `SELECT id FROM codes_barres
       WHERE bien_id = $1 AND actif = true AND deleted_at IS NULL`,
      [assetId],
    );
    if (!barcode) {
      await manager.query(
        `INSERT INTO codes_barres (
           bien_id, valeur, type, actif, genere_le, created_at, updated_at
         ) VALUES ($1, $2, 'CODE128', true, now(), now(), now())`,
        [assetId, existing?.codeBien ?? codeBien],
      );
      insertions += 1;
    }
  }
  return insertions;
}

async function demoPlaceId(
  manager: EntityManager,
  siteCode: string,
  placeCode: string,
): Promise<string | undefined> {
  const [row] = await manager.query<{ id: string }[]>(
    `SELECT e.id
     FROM emplacements e
     INNER JOIN zones z ON z.id = e.zone_id AND z.deleted_at IS NULL
     INNER JOIN localisations l ON l.id = z.localisation_id AND l.deleted_at IS NULL
     INNER JOIN sites s ON s.id = l.site_id AND s.deleted_at IS NULL
     WHERE s.code = $1 AND e.code = $2 AND e.deleted_at IS NULL
     LIMIT 1`,
    [siteCode, placeCode],
  );
  return row?.id;
}
