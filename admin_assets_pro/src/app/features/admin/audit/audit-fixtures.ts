import { Me } from '../../../core/api/models/auth';
import { AuditEntry } from '../../../core/api/models/audit';
import { Page } from '../../../core/api/models/page';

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

export function entryFixture(overrides: Partial<AuditEntry> = {}): AuditEntry {
  return {
    id: 'j1',
    bienId: 'b1',
    action: 'MODIFICATION',
    anciennesValeurs: { statut: 'EN_STOCK' },
    nouvellesValeurs: { statut: 'EN_SERVICE' },
    champsModifies: ['statut'],
    referenceExterne: null,
    createdAt: '2026-01-20T10:30:00.000Z',
    utilisateur: { id: 'u2', nom: 'Mballa', prenom: 'Awa' },
    ...overrides,
  };
}

export function pageFixture(rows: AuditEntry[] = [entryFixture()]): Page<AuditEntry> {
  return {
    data: rows,
    meta: { total: rows.length, page: 1, limit: 20, totalPages: 1 },
  };
}
