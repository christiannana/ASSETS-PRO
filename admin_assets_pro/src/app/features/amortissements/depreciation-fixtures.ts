import { Me } from '../../core/api/models/auth';
import {
  CalculationResult,
  DepreciationPage,
  DepreciationRow,
} from '../../core/api/models/depreciation';

/** Données de test de la phase Amortissements (jamais importé par le code de l'application). */
export function profile(permissions: string[]): Me {
  return {
    id: 'u1',
    matricule: null,
    nom: 'Nana',
    prenom: 'Christian',
    email: 'c@example.test',
    telephone: null,
    serviceId: null,
    actif: true,
    doitChangerMdp: false,
    derniereConnexion: null,
    roles: [],
    permissions,
    sitesAccessibles: { tous: true, sites: [] },
  };
}

export function rowFixture(overrides: Partial<DepreciationRow> = {}): DepreciationRow {
  return {
    id: 'a1',
    bien: { id: 'b1', codeBien: 'INF-0001', designation: 'Portable Dell', devise: 'XAF' },
    categorie: { id: 'c1', libelle: 'Informatique' },
    site: { id: 's1', nom: 'Douala' },
    centreCout: { id: 'cc1', code: 'CC01' },
    exercice: 2026,
    dateDebutPeriode: '2026-01-01',
    dateFinPeriode: '2026-12-31',
    baseAmortissable: 850000,
    dotation: 283333.33,
    cumulAmortissements: 283333.33,
    valeurNetteComptable: 566666.67,
    mode: 'LINEAIRE',
    verrouille: false,
    calculeLe: '2026-11-01T08:00:00Z',
    calculePar: { id: 'u1', nom: 'Nana', prenom: 'Christian' },
    ...overrides,
  };
}

export function pageFixture(rows: DepreciationRow[] = [rowFixture()]): DepreciationPage {
  return {
    data: rows,
    meta: { total: 42, page: 1, limit: 20, totalPages: 3 },
    totaux: {
      exercice: 2026,
      nombre: 42,
      totalDotation: 11900000,
      totalCumul: 15400000,
      totalVnc: 31000000,
      parCategorie: [
        {
          id: 'c1',
          code: 'INFO',
          libelle: 'Informatique',
          nombre: 30,
          totalDotation: 9000000,
          totalCumul: 12000000,
          totalVnc: 20000000,
        },
        {
          id: 'c2',
          code: 'MOB',
          libelle: 'Mobilier',
          nombre: 12,
          totalDotation: 2900000,
          totalCumul: 3400000,
          totalVnc: 11000000,
        },
      ],
      parCentreCout: [
        {
          id: 'cc1',
          code: 'CC01',
          libelle: 'Administration',
          nombre: 40,
          totalDotation: 11000000,
          totalCumul: 14000000,
          totalVnc: 29000000,
        },
        {
          id: null,
          code: null,
          libelle: 'Sans centre de coûts',
          nombre: 2,
          totalDotation: 900000,
          totalCumul: 1400000,
          totalVnc: 2000000,
        },
      ],
    },
  };
}

export function resultFixture(overrides: Partial<CalculationResult> = {}): CalculationResult {
  return {
    exercice: 2026,
    simulation: true,
    calcules: 40,
    inchanges: 0,
    verrouilles: 0,
    supprimes: 0,
    nombreIgnores: 2,
    ignores: [
      { bienId: 'x1', codeBien: 'MOB-0009', code: 'NON_AMORTISSABLE' },
      { bienId: 'x2', codeBien: 'INF-0044', code: 'DONNEES_INCOMPLETES' },
    ],
    ignoresTronque: false,
    totalDotation: 11900000,
    totalCumul: 15400000,
    totalVnc: 31000000,
    lignes: [
      {
        bienId: 'b1',
        codeBien: 'INF-0001',
        action: 'CREE',
        dotation: 283333.33,
        cumulAmortissements: 283333.33,
        valeurNetteComptable: 566666.67,
        mode: 'LINEAIRE',
      },
    ],
    tronque: false,
    ...overrides,
  };
}
