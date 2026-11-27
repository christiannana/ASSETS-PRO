import {
  TransferStatus,
  TransferType,
} from '../../modules/transfers/enums/transfer.enums';

export type TransferAction =
  'soumettre' | 'valider' | 'rejeter' | 'annuler' | 'executer';

interface Transition {
  from: readonly TransferStatus[];
  to: TransferStatus;
  verb: string;
}

/**
 * Circuit of section 7.3:
 * BROUILLON → SOUMIS → VALIDE | REJETE, VALIDE → EXECUTE, cancellation before execution.
 */
const TRANSITIONS: Record<TransferAction, Transition> = {
  soumettre: {
    from: [TransferStatus.BROUILLON],
    to: TransferStatus.SOUMIS,
    verb: 'soumettre',
  },
  valider: {
    from: [TransferStatus.SOUMIS],
    to: TransferStatus.VALIDE,
    verb: 'valider',
  },
  rejeter: {
    from: [TransferStatus.SOUMIS],
    to: TransferStatus.REJETE,
    verb: 'rejeter',
  },
  annuler: {
    from: [
      TransferStatus.BROUILLON,
      TransferStatus.SOUMIS,
      TransferStatus.VALIDE,
    ],
    to: TransferStatus.ANNULE,
    verb: 'annuler',
  },
  executer: {
    from: [TransferStatus.VALIDE],
    to: TransferStatus.EXECUTE,
    verb: 'exécuter',
  },
};

/** A transfer in one of these statuses reserves its assets. */
export const ACTIVE_TRANSFER_STATUSES: readonly TransferStatus[] = [
  TransferStatus.SOUMIS,
  TransferStatus.VALIDE,
];

export function targetStatus(action: TransferAction): TransferStatus {
  return TRANSITIONS[action].to;
}

export function canTransition(
  current: TransferStatus,
  action: TransferAction,
): boolean {
  return TRANSITIONS[action].from.includes(current);
}

/** French message when `action` is not allowed from `current`; null when it is. */
export function transitionError(
  current: TransferStatus,
  action: TransferAction,
): string | null {
  if (canTransition(current, action)) {
    return null;
  }
  const { from, verb } = TRANSITIONS[action];
  return `Impossible de ${verb} un transfert au statut ${current}. Statut requis : ${from.join(' ou ')}.`;
}

/** Drafts and closed-without-effect transfers may be deleted; active and executed ones never. */
export function isDeletableStatus(status: TransferStatus): boolean {
  return (
    status === TransferStatus.BROUILLON ||
    status === TransferStatus.REJETE ||
    status === TransferStatus.ANNULE
  );
}

export function canAttachDocument(status: TransferStatus): boolean {
  return status !== TransferStatus.ANNULE;
}

/** Supporting documents are frozen once the transfer is executed or cancelled. */
export function canDetachDocument(status: TransferStatus): boolean {
  return status !== TransferStatus.EXECUTE && status !== TransferStatus.ANNULE;
}

export interface TransferDestination {
  emplacementId: string | null;
  serviceId: string | null;
  responsableId: string | null;
}

/** Where an asset is held: the three columns a transfer may change. */
export interface AssetHolding {
  emplacementId: string | null;
  serviceId: string | null;
  responsableId: string | null;
}

export type HoldingField = keyof AssetHolding;

export const HOLDING_FIELDS: readonly HoldingField[] = [
  'emplacementId',
  'serviceId',
  'responsableId',
];

/**
 * Mandatory destination per type. A RETOUR clears the holder, so it cannot name one.
 * (The `ENTREPOT` type of the place is checked against the database by the service.)
 */
export function destinationError(
  type: TransferType,
  destination: TransferDestination,
): string | null {
  switch (type) {
    case TransferType.TRANSFERT:
      return destination.emplacementId
        ? null
        : 'Un transfert exige un emplacement de destination.';
    case TransferType.AFFECTATION:
      return destination.responsableId
        ? null
        : 'Une affectation exige un responsable de destination.';
    case TransferType.RETOUR:
      if (!destination.emplacementId) {
        return 'Un retour exige un emplacement de destination (entrepôt).';
      }
      if (destination.responsableId) {
        return 'Un retour ne peut pas désigner de responsable de destination : le bien n’a plus de détenteur.';
      }
      return null;
  }
}

/**
 * Holding after the transfer. A destination left empty means « unchanged »,
 * except that a RETOUR always clears the holder.
 */
export function applyTransfer(
  type: TransferType,
  destination: TransferDestination,
  current: AssetHolding,
): AssetHolding {
  return {
    emplacementId: destination.emplacementId ?? current.emplacementId,
    serviceId: destination.serviceId ?? current.serviceId,
    responsableId:
      type === TransferType.RETOUR
        ? null
        : (destination.responsableId ?? current.responsableId),
  };
}

/** Fields whose value differs between two holdings. */
export function changedHoldingFields(
  before: AssetHolding,
  after: AssetHolding,
): HoldingField[] {
  return HOLDING_FIELDS.filter((field) => before[field] !== after[field]);
}

/** True when the transfer would change at least one asset. */
export function transferHasEffect(
  type: TransferType,
  destination: TransferDestination,
  holdings: readonly AssetHolding[],
): boolean {
  return holdings.some(
    (holding) =>
      changedHoldingFields(holding, applyTransfer(type, destination, holding))
        .length > 0,
  );
}

/** Fields of the live asset that no longer match the request-time snapshot. */
export function holdingDrift(
  snapshot: AssetHolding,
  current: AssetHolding,
): HoldingField[] {
  return changedHoldingFields(snapshot, current);
}

/** Header source service: the common service of every asset, otherwise null. */
export function commonValue(values: readonly (string | null)[]): string | null {
  if (values.length === 0) {
    return null;
  }
  const [first] = values;
  return first !== null && values.every((value) => value === first)
    ? first
    : null;
}

/**
 * Parameters of the single UPDATE that executes a transfer:
 * `COALESCE(param, column)` keeps the column when the destination is empty.
 */
export interface ExecutionParameters {
  emplacementId: string | null;
  serviceId: string | null;
  responsableId: string | null;
  clearResponsable: boolean;
}

export function executionParameters(
  type: TransferType,
  destination: TransferDestination,
): ExecutionParameters {
  const clear = type === TransferType.RETOUR;
  return {
    emplacementId: destination.emplacementId,
    serviceId: destination.serviceId,
    responsableId: clear ? null : destination.responsableId,
    clearResponsable: clear,
  };
}
