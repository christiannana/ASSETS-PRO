import { Me } from '../../core/api/models/auth';
import { ImportJob } from '../../core/api/models/import-job';

export function profile(permissions: string[]): Me {
  return {
    id: 'u-test',
    matricule: null,
    nom: 'Test',
    prenom: 'User',
    email: 'test@x.test',
    telephone: null,
    serviceId: null,
    actif: true,
    doitChangerMdp: false,
    derniereConnexion: null,
    roles: [{ id: 'r', code: 'TEST', libelle: 'Test' }],
    permissions,
    sitesAccessibles: { tous: true, sites: [] },
  };
}

export function jobFixture(overrides: Partial<ImportJob> = {}): ImportJob {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    type: 'BIENS',
    nomFichier: 'biens.xlsx',
    statut: 'ECHEC',
    mode: 'SIMULATION',
    totalLignes: 2,
    lignesOk: 0,
    lignesErreur: 1,
    rapportErreurs: [
      { ligne: 2, colonne: 'designation', message: 'La désignation est obligatoire.' },
    ],
    rapportTronque: false,
    lancePar: 'u-test',
    creeLe: '2026-03-01T10:00:00.000Z',
    termineLe: '2026-03-01T10:00:01.000Z',
    ...overrides,
  };
}
