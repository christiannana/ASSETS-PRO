import { CampaignStatus, LineStatus } from '../../core/api/models/inventories';

/** Statuts qui sont des écarts : seuls ceux-là se valident et s'appliquent. */
export const GAP_STATUSES: readonly LineStatus[] = [
  'NON_TROUVE',
  'DEPLACE',
  'SURPLUS',
  'ETAT_DIFFERENT',
];

export type CampaignAction = 'modifier' | 'demarrer' | 'cloturer' | 'annuler' | 'supprimer';

const ACTION_ORDER: readonly CampaignAction[] = [
  'modifier',
  'demarrer',
  'cloturer',
  'annuler',
  'supprimer',
];

/** Ce que l'API accepte à chaque statut (circuit PLANIFIEE → EN_COURS → CLOTUREE, annulation avant la clôture). */
const RULES: Record<CampaignAction, { statuses: readonly CampaignStatus[]; permission: string }> = {
  modifier: { statuses: ['PLANIFIEE', 'EN_COURS'], permission: 'campagnes-inventaire:update' },
  demarrer: { statuses: ['PLANIFIEE'], permission: 'campagnes-inventaire:demarrer' },
  cloturer: { statuses: ['EN_COURS'], permission: 'campagnes-inventaire:cloturer' },
  // L'API rattache l'annulation à la permission « update ».
  annuler: { statuses: ['PLANIFIEE', 'EN_COURS'], permission: 'campagnes-inventaire:update' },
  supprimer: { statuses: ['PLANIFIEE', 'ANNULEE'], permission: 'campagnes-inventaire:delete' },
};

export function availableActions(input: {
  statut: CampaignStatus;
  has: (permission: string) => boolean;
}): CampaignAction[] {
  return ACTION_ORDER.filter(
    (action) =>
      RULES[action].statuses.includes(input.statut) && input.has(RULES[action].permission),
  );
}

/** Les scans ne sont acceptés que pendant la campagne. */
export function canScan(statut: CampaignStatus): boolean {
  return statut === 'EN_COURS';
}

/** Les écarts se traitent pendant la campagne et après sa clôture. */
export function canTreatGaps(statut: CampaignStatus): boolean {
  return statut === 'EN_COURS' || statut === 'CLOTUREE';
}

/** Le périmètre ne change que tant que la campagne n'a pas démarré. */
export function canEditScopes(statut: CampaignStatus): boolean {
  return statut === 'PLANIFIEE';
}

export function canEditAgents(statut: CampaignStatus): boolean {
  return statut === 'PLANIFIEE' || statut === 'EN_COURS';
}

/** Libellé et dates ne changent plus une fois la campagne démarrée (la fin, elle, peut être repoussée). */
export function canEditIdentity(statut: CampaignStatus): boolean {
  return statut === 'PLANIFIEE';
}

export function isEditable(statut: CampaignStatus): boolean {
  return statut === 'PLANIFIEE' || statut === 'EN_COURS';
}

/** Un document ne s'ajoute plus à une campagne annulée. */
export function canAttachDocument(statut: CampaignStatus): boolean {
  return statut !== 'ANNULEE';
}

/** Les pièces d'une campagne clôturée ou annulée sont figées. */
export function canDetachDocument(statut: CampaignStatus): boolean {
  return statut !== 'CLOTUREE' && statut !== 'ANNULEE';
}

export function isGap(statut: LineStatus): boolean {
  return GAP_STATUSES.includes(statut);
}

interface GapFacts {
  statutLigne: LineStatus;
  ecartValide: boolean;
  ecartAppliqueLe: string | null;
}

/** Un écart non appliqué et pas encore validé. */
export function canValidateLine(line: GapFacts): boolean {
  return isGap(line.statutLigne) && !line.ecartValide && line.ecartAppliqueLe === null;
}

/** Un écart validé qui n'a pas encore été appliqué : seul celui-là entre dans « Appliquer ». */
export function canApplyLine(line: GapFacts): boolean {
  return isGap(line.statutLigne) && line.ecartValide && line.ecartAppliqueLe === null;
}
