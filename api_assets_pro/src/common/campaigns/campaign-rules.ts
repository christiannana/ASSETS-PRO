import {
  AssetCondition,
  AssetStatus,
} from '../../modules/assets/enums/asset.enums';
import {
  CampaignRole,
  CampaignStatus,
  InventoryLineStatus,
} from '../../modules/inventory-campaigns/enums/inventory.enums';
import { isIsoDate } from '../assets/asset-rules';

export type CampaignAction = 'demarrer' | 'cloturer' | 'annuler';

interface Transition {
  from: readonly CampaignStatus[];
  to: CampaignStatus;
  verb: string;
}

/** Section 7.3: PLANIFIEE → EN_COURS → CLOTUREE, cancellation before the closing. */
const TRANSITIONS: Record<CampaignAction, Transition> = {
  demarrer: {
    from: [CampaignStatus.PLANIFIEE],
    to: CampaignStatus.EN_COURS,
    verb: 'démarrer',
  },
  cloturer: {
    from: [CampaignStatus.EN_COURS],
    to: CampaignStatus.CLOTUREE,
    verb: 'clôturer',
  },
  annuler: {
    from: [CampaignStatus.PLANIFIEE, CampaignStatus.EN_COURS],
    to: CampaignStatus.ANNULEE,
    verb: 'annuler',
  },
};

export function targetStatus(action: CampaignAction): CampaignStatus {
  return TRANSITIONS[action].to;
}

export function canTransition(
  current: CampaignStatus,
  action: CampaignAction,
): boolean {
  return TRANSITIONS[action].from.includes(current);
}

/** French message when `action` is not allowed from `current`; null when it is. */
export function transitionError(
  current: CampaignStatus,
  action: CampaignAction,
): string | null {
  if (canTransition(current, action)) {
    return null;
  }
  const { from, verb } = TRANSITIONS[action];
  return `Impossible de ${verb} une campagne au statut ${current}. Statut requis : ${from.join(' ou ')}.`;
}

/** Only a campaign that never ran, or that was cancelled, may be deleted. */
export function isDeletableStatus(status: CampaignStatus): boolean {
  return (
    status === CampaignStatus.PLANIFIEE || status === CampaignStatus.ANNULEE
  );
}

/** Fields of the header that stay editable while the campaign runs. */
export const IN_PROGRESS_EDITABLE_FIELDS = [
  'description',
  'dateFin',
  'responsableId',
] as const;

/**
 * French message when a header edit is refused for this status; null when allowed.
 * `fields` are the names the client wants to change.
 */
export function headerEditError(
  status: CampaignStatus,
  fields: readonly string[],
): string | null {
  if (status === CampaignStatus.PLANIFIEE) {
    return null;
  }
  if (status === CampaignStatus.EN_COURS) {
    const refused = fields.filter(
      (field) =>
        !(IN_PROGRESS_EDITABLE_FIELDS as readonly string[]).includes(field),
    );
    return refused.length === 0
      ? null
      : `Une campagne en cours n’accepte que la modification de : ${IN_PROGRESS_EDITABLE_FIELDS.join(', ')}. Refusé : ${refused.join(', ')}.`;
  }
  return `Une campagne au statut ${status} ne peut plus être modifiée.`;
}

export function canReplaceScopes(status: CampaignStatus): boolean {
  return status === CampaignStatus.PLANIFIEE;
}

export function canReplaceAgents(status: CampaignStatus): boolean {
  return (
    status === CampaignStatus.PLANIFIEE || status === CampaignStatus.EN_COURS
  );
}

export function canScan(status: CampaignStatus): boolean {
  return status === CampaignStatus.EN_COURS;
}

/** Gaps are treated while the campaign runs and after its closing. */
export function canTreatGaps(status: CampaignStatus): boolean {
  return (
    status === CampaignStatus.EN_COURS || status === CampaignStatus.CLOTUREE
  );
}

export function canAttachDocument(status: CampaignStatus): boolean {
  return status !== CampaignStatus.ANNULEE;
}

/** Supporting documents are frozen once the campaign is closed or cancelled. */
export function canDetachDocument(status: CampaignStatus): boolean {
  return (
    status !== CampaignStatus.CLOTUREE && status !== CampaignStatus.ANNULEE
  );
}

/** `dateFin` must not precede `dateDebut`; both must be real calendar dates. */
export function campaignDateError(
  dateDebut: string,
  dateFin: string,
): string | null {
  if (!isIsoDate(dateDebut)) {
    return 'La date de début doit avoir le format AAAA-MM-JJ.';
  }
  if (!isIsoDate(dateFin)) {
    return 'La date de fin doit avoir le format AAAA-MM-JJ.';
  }
  return dateFin < dateDebut
    ? 'La date de fin ne peut pas précéder la date de début.'
    : null;
}

// ------------------------------------------------------------ line status

/** Statuses an operational asset must have to be counted at the start. */
export const INVENTORIED_ASSET_STATUSES: readonly AssetStatus[] = [
  AssetStatus.EN_STOCK,
  AssetStatus.EN_SERVICE,
  AssetStatus.EN_MAINTENANCE,
];

export interface LineStatusInput {
  /** False when the scanned code matches no asset the user may see. */
  known: boolean;
  /** Where the asset is registered now. */
  currentPlaceId: string | null;
  constatedPlaceId: string;
  currentCondition: AssetCondition | null;
  constatedCondition: AssetCondition | null;
}

/**
 * Status of a scanned line, in priority order: unknown code, other place, other
 * condition, found. The place is compared with the asset's CURRENT place, so that
 * a transfer executed during the campaign does not raise a false « DEPLACE ».
 */
export function computeLineStatus(input: LineStatusInput): InventoryLineStatus {
  if (!input.known) {
    return InventoryLineStatus.SURPLUS;
  }
  if (input.constatedPlaceId !== input.currentPlaceId) {
    return InventoryLineStatus.DEPLACE;
  }
  if (
    input.constatedCondition !== null &&
    input.currentCondition !== null &&
    input.constatedCondition !== input.currentCondition
  ) {
    return InventoryLineStatus.ETAT_DIFFERENT;
  }
  return InventoryLineStatus.TROUVE;
}

// -------------------------------------------------------------- gaps

export const GAP_STATUSES: readonly InventoryLineStatus[] = [
  InventoryLineStatus.NON_TROUVE,
  InventoryLineStatus.DEPLACE,
  InventoryLineStatus.SURPLUS,
  InventoryLineStatus.ETAT_DIFFERENT,
];

export function isGapStatus(status: InventoryLineStatus): boolean {
  return GAP_STATUSES.includes(status);
}

export interface GapAsset {
  emplacementId: string | null;
  etat: AssetCondition;
}

export interface GapLine {
  statutLigne: InventoryLineStatus;
  emplacementConstateId: string | null;
  etatConstate: AssetCondition | null;
}

/** What applying a gap changes on the asset; `null` means « unchanged ». */
export interface GapChanges {
  emplacementId: string | null;
  etat: AssetCondition | null;
}

/**
 * Changes of a validated gap against the asset as it is NOW. A missing asset (not
 * found, surplus) is never modified by an inventory.
 */
export function gapChanges(line: GapLine, asset: GapAsset): GapChanges {
  const none: GapChanges = { emplacementId: null, etat: null };
  const etat =
    line.etatConstate !== null && line.etatConstate !== asset.etat
      ? line.etatConstate
      : null;
  switch (line.statutLigne) {
    case InventoryLineStatus.DEPLACE:
      return {
        emplacementId:
          line.emplacementConstateId !== null &&
          line.emplacementConstateId !== asset.emplacementId
            ? line.emplacementConstateId
            : null,
        etat,
      };
    case InventoryLineStatus.ETAT_DIFFERENT:
      return { emplacementId: null, etat };
    default:
      return none;
  }
}

export function gapHasEffect(changes: GapChanges): boolean {
  return changes.emplacementId !== null || changes.etat !== null;
}

/** Statuses whose application never touches an asset. */
export function isEffectlessGap(status: InventoryLineStatus): boolean {
  return (
    status === InventoryLineStatus.NON_TROUVE ||
    status === InventoryLineStatus.SURPLUS
  );
}

// ---------------------------------------------------------- progress

/** Percentage rounded to two decimals; 0 when there is nothing to inventory. */
export function coverageRate(total: number, treated: number): number {
  if (total <= 0) {
    return 0;
  }
  return Math.round((treated / total) * 10_000) / 100;
}

// ------------------------------------------------- scopes and agents

export interface ScopeInput {
  siteId: string;
  localisationId?: string | null;
  zoneId?: string | null;
}

export function scopeKey(entry: ScopeInput): string {
  return [entry.siteId, entry.localisationId ?? '', entry.zoneId ?? ''].join(
    '|',
  );
}

/** Shape rules of a perimeter list (existence is checked against the database). */
export function scopeShapeError(entries: readonly ScopeInput[]): string | null {
  if (entries.length === 0) {
    return 'Le périmètre doit comporter au moins un élément.';
  }
  for (const entry of entries) {
    if (entry.zoneId && !entry.localisationId) {
      return 'Une zone dans un périmètre exige aussi sa localisation.';
    }
  }
  const keys = entries.map(scopeKey);
  return new Set(keys).size === keys.length
    ? null
    : 'Le périmètre contient deux fois le même élément.';
}

export interface ScopeFacts {
  /** Site the named location belongs to. */
  localisationSiteId: string | null;
  /** Location the named zone belongs to. */
  zoneLocalisationId: string | null;
}

/** Location inside the site, zone inside the location. */
export function scopeHierarchyError(
  entry: ScopeInput,
  facts: ScopeFacts,
): string | null {
  if (entry.localisationId && facts.localisationSiteId !== entry.siteId) {
    return 'La localisation n’appartient pas au site du périmètre.';
  }
  if (entry.zoneId && facts.zoneLocalisationId !== entry.localisationId) {
    return 'La zone n’appartient pas à la localisation du périmètre.';
  }
  return null;
}

export interface AgentInput {
  userId: string;
  zoneId?: string | null;
  roleCampagne: CampaignRole;
}

/** The same (user, zone) pair twice is refused; a user may cover several zones. */
export function agentShapeError(entries: readonly AgentInput[]): string | null {
  const keys = entries.map((entry) => `${entry.userId}|${entry.zoneId ?? ''}`);
  return new Set(keys).size === keys.length
    ? null
    : 'Un agent ne peut pas être affecté deux fois à la même zone.';
}

export interface AgentAssignment {
  zoneId: string | null;
  roleCampagne: CampaignRole;
}

export type ScanAccess =
  | { allowed: true }
  | { allowed: false; code: 'AGENT_NON_AFFECTE' | 'ZONE_NON_AFFECTEE' };

/**
 * May this user scan in a place of zone `placeZoneId`?
 * - campaign managers (`unrestricted`) always may;
 * - anybody else must be assigned to the campaign;
 * - a supervisor, or an agent assigned to the whole campaign (no zone), is not
 *   limited by zone; the others only scan inside their assigned zones.
 */
export function scanAccess(
  assignments: readonly AgentAssignment[],
  placeZoneId: string | null,
  unrestricted: boolean,
): ScanAccess {
  if (unrestricted) {
    return { allowed: true };
  }
  if (assignments.length === 0) {
    return { allowed: false, code: 'AGENT_NON_AFFECTE' };
  }
  const wholeCampaign = assignments.some(
    (assignment) =>
      assignment.roleCampagne === CampaignRole.SUPERVISEUR ||
      assignment.zoneId === null,
  );
  if (wholeCampaign) {
    return { allowed: true };
  }
  const inZone =
    placeZoneId !== null &&
    assignments.some((assignment) => assignment.zoneId === placeZoneId);
  return inZone
    ? { allowed: true }
    : { allowed: false, code: 'ZONE_NON_AFFECTEE' };
}
