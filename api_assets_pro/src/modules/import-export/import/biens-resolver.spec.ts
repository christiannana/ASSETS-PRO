import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { AssetCondition, AssetStatus } from '../../assets/enums/asset.enums';
import {
  CategoryRef,
  ImportReferences,
  placeKey,
  resolveBiensRows,
  serialKey,
} from './biens-resolver';
import { ParsedAssetRow } from './biens-row-parser';

function row(
  ligne: number,
  extra: Partial<ParsedAssetRow> = {},
): ParsedAssetRow {
  return {
    ligne,
    designation: `Bien ${ligne}`,
    codeBien: `BIEN-${ligne}`,
    categorie: 'INFO',
    site: 'SIEGE',
    zone: 'ETAGE-1',
    emplacement: 'BUREAU-12',
    dateAcquisition: '2025-03-15',
    valeurAcquisition: '1000.00',
    etat: AssetCondition.BON,
    statut: AssetStatus.EN_STOCK,
    devise: null,
    valeurResiduelle: '0.00',
    service: null,
    centreCout: null,
    fournisseur: null,
    marque: null,
    modele: null,
    numeroSerie: null,
    numeroFacture: null,
    numeroBonCommande: null,
    dateMiseEnService: null,
    garantieFin: null,
    modeAmortissement: null,
    dureeAmortissementMois: null,
    tauxAmortissement: null,
    coefficientDegressif: null,
    description: null,
    urlPhoto: null,
    ...extra,
  };
}

const INFO: CategoryRef = {
  id: 'cat-info',
  prefixe: 'INF',
  amortissable: true,
  mode: DepreciationMethod.LINEAIRE,
  duree: 36,
  taux: '33.3333',
};
const MOBILIER: CategoryRef = {
  id: 'cat-mob',
  prefixe: 'MOB',
  amortissable: false,
  mode: DepreciationMethod.NON_AMORTISSABLE,
  duree: null,
  taux: null,
};

function references(extra: Partial<ImportReferences> = {}): ImportReferences {
  return {
    categories: new Map([
      ['info', INFO],
      ['mobilier', MOBILIER],
    ]),
    places: new Map([
      [
        placeKey('SIEGE', 'ETAGE-1', 'BUREAU-12'),
        { id: 'place-1', siteCode: 'SIEGE' },
      ],
    ]),
    services: new Map([['dsi', 'service-dsi']]),
    centresCout: new Map([['cc-100', 'cc-1']]),
    fournisseurs: new Map([['four-001', 'four-1']]),
    existingSerials: new Set(),
    existingCodes: new Set(),
    defaultCurrency: 'XAF',
    ...extra,
  };
}

describe('resolveBiensRows', () => {
  it('résout les codes (sans tenir compte de la casse) et copie les défauts de la catégorie', () => {
    const { resolved, errors } = resolveBiensRows(
      [
        row(2, {
          categorie: 'info',
          site: 'siege',
          emplacement: 'bureau-12',
          service: 'DSI',
          centreCout: 'CC-100',
          fournisseur: 'Four-001',
        }),
      ],
      references(),
    );
    expect(errors).toEqual([]);
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toMatchObject({
      categorieId: 'cat-info',
      emplacementId: 'place-1',
      serviceId: 'service-dsi',
      centreCoutId: 'cc-1',
      fournisseurId: 'four-1',
      devise: 'XAF',
      depreciation: {
        mode: 'LINEAIRE',
        duree: 36,
        taux: '33.3333',
        coefficient: null,
      },
    });
  });

  it('respecte l’amortissement saisi et force NON_AMORTISSABLE pour une catégorie non amortissable', () => {
    const { resolved } = resolveBiensRows(
      [
        row(2, {
          modeAmortissement: DepreciationMethod.DEGRESSIF,
          dureeAmortissementMois: 60,
          tauxAmortissement: '20.0000',
          coefficientDegressif: '1.75',
          devise: 'EUR',
        }),
        row(3, {
          categorie: 'MOBILIER',
          modeAmortissement: DepreciationMethod.LINEAIRE,
        }),
      ],
      references(),
    );
    expect(resolved[0].depreciation).toEqual({
      mode: 'DEGRESSIF',
      duree: 60,
      taux: '20.0000',
      coefficient: '1.75',
    });
    expect(resolved[0].devise).toBe('EUR');
    expect(resolved[1].depreciation.mode).toBe('NON_AMORTISSABLE');
  });

  it('signale chaque référence inconnue avec sa colonne, sans arrêter les autres lignes', () => {
    const { resolved, errors } = resolveBiensRows(
      [
        row(2, {
          categorie: 'XXX',
          service: 'RH',
          centreCout: 'CC-9',
          fournisseur: 'F-9',
        }),
        row(3),
      ],
      references(),
    );
    expect(resolved.map((item) => item.row.ligne)).toEqual([3]);
    expect(errors.map((error) => [error.ligne, error.colonne])).toEqual([
      [2, 'categorie'],
      [2, 'service'],
      [2, 'centre_cout'],
      [2, 'fournisseur'],
    ]);
    expect(errors[0].message).toBe('Catégorie introuvable (code « XXX »).');
  });

  it('refuse un emplacement inconnu ou hors du périmètre (même message)', () => {
    const { resolved, errors } = resolveBiensRows(
      [row(2, { emplacement: 'AUTRE' }), row(3, { site: 'AUTRE-SITE' })],
      references(),
    );
    expect(resolved).toEqual([]);
    expect(errors.map((error) => [error.ligne, error.colonne])).toEqual([
      [2, 'emplacement'],
      [3, 'emplacement'],
    ]);
  });

  it('détecte un numéro de série déjà utilisé en base (même marque, sans casse)', () => {
    const { resolved, errors } = resolveBiensRows(
      [
        row(2, { marque: 'Dell', numeroSerie: 'sn-1' }),
        row(3, { marque: 'HP', numeroSerie: 'SN-1' }),
        row(4, { marque: null, numeroSerie: 'SN-9' }),
      ],
      references({
        existingSerials: new Set([serialKey('dell', 'SN-1')]),
      }),
    );
    expect(resolved.map((item) => item.row.ligne)).toEqual([3, 4]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ ligne: 2, colonne: 'numero_serie' });
  });

  it('détecte les doublons dans le fichier : la première ligne valide gagne', () => {
    const { resolved, errors } = resolveBiensRows(
      [
        row(2, { marque: 'Dell', numeroSerie: 'SN-1' }),
        row(3, { marque: 'DELL', numeroSerie: 'sn-1' }),
        row(4, { marque: 'Dell', numeroSerie: 'SN-2' }),
        row(5, { marque: null, numeroSerie: 'SN-1' }),
      ],
      references(),
    );
    expect(resolved.map((item) => item.row.ligne)).toEqual([2, 4, 5]);
    expect(errors).toHaveLength(1);
    expect(errors[0].ligne).toBe(3);
    expect(errors[0].message).toContain('ligne 2');
  });

  it('un doublon n’est pas compté sur une ligne déjà en erreur par ailleurs', () => {
    const { resolved, errors } = resolveBiensRows(
      [
        row(2, { categorie: 'XXX', marque: 'Dell', numeroSerie: 'SN-1' }),
        row(3, { marque: 'Dell', numeroSerie: 'SN-1' }),
      ],
      references(),
    );
    expect(resolved.map((item) => item.row.ligne)).toEqual([3]);
    expect(errors.map((error) => error.ligne)).toEqual([2]);
  });

  it('refuse un code déjà utilisé ou répété dans le fichier, sans tenir compte de la casse', () => {
    const { resolved, errors } = resolveBiensRows(
      [
        row(2, { codeBien: 'KHB-BAT-0001' }),
        row(3, { codeBien: 'khb-bat-0001' }),
        row(4, { codeBien: 'KHB-BAT-0002' }),
      ],
      references({ existingCodes: new Set(['khb-bat-0002']) }),
    );
    expect(resolved.map((item) => item.row.ligne)).toEqual([2]);
    expect(errors.map((error) => error.ligne).sort()).toEqual([3, 4]);
    expect(errors.every((error) => error.colonne === 'code_bien')).toBe(true);
    expect(errors.find((error) => error.ligne === 3)?.message).toContain(
      'ligne 2',
    );
  });
});
