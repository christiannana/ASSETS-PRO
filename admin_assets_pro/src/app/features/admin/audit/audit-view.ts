import { QueryValue } from '../../../core/api/http-params';
import { AuditEntry } from '../../../core/api/models/audit';

export interface AuditFilters {
  bienId: string;
  userId: string;
  action: string;
  /** `AAAA-MM-JJ`, ou chaîne vide. */
  du: string;
  au: string;
}

/** Paramètres acceptés par `GET /audit/biens`. `search` et `sort` sont ignorés par l'API. */
export function auditQuery(
  filters: AuditFilters,
  page: number,
  limit: number,
): Record<string, QueryValue> {
  const query: Record<string, QueryValue> = { page, limit };
  if (filters.bienId) {
    query['bienId'] = filters.bienId;
  }
  if (filters.userId) {
    query['userId'] = filters.userId;
  }
  if (filters.action) {
    query['action'] = filters.action;
  }
  if (filters.du) {
    query['du'] = filters.du;
  }
  if (filters.au) {
    query['au'] = filters.au;
  }
  return query;
}

const FIELD_LABELS: Record<string, string> = {
  designation: 'Désignation',
  statut: 'Statut',
  etat: 'État',
  serviceId: 'Service',
  emplacementId: 'Emplacement',
  valeurAcquisition: 'Valeur d’acquisition',
};

function formatValue(value: unknown): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'Oui' : 'Non';
  }
  return JSON.stringify(value);
}

/** Résumé lisible d'une entrée, sans les libellés résolus de l'historique d'un bien. */
export function describeAudit(entry: AuditEntry): string[] {
  if (entry.action === 'CREATION') {
    return ['Bien créé.'];
  }
  const fields = entry.champsModifies ?? Object.keys(entry.nouvellesValeurs ?? {});
  if (fields.length === 0) {
    return entry.referenceExterne ? [`Référence ${entry.referenceExterne}`] : [];
  }
  return fields.map((field) => {
    const before = formatValue(entry.anciennesValeurs?.[field]);
    const after = formatValue(entry.nouvellesValeurs?.[field]);
    return `${FIELD_LABELS[field] ?? field} : ${before} → ${after}`;
  });
}

export function authorName(entry: AuditEntry): string {
  const user = entry.utilisateur;
  if (!user) {
    return 'Système';
  }
  return `${user.prenom} ${user.nom}`.trim() || 'Utilisateur inconnu';
}
