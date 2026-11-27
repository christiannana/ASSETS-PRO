import { TransferStatus } from '../../core/api/models/transfers';

export type TransferAction =
  'modifier' | 'soumettre' | 'valider' | 'rejeter' | 'annuler' | 'executer' | 'supprimer';

export interface ActionContext {
  statut: TransferStatus;
  demandeurId: string | null;
  /** Identifiant de l'utilisateur connecté. */
  userId: string | null;
  /** Permission complète : `transferts:update`. */
  has: (permission: string) => boolean;
}

const PERMISSION: Record<TransferAction, string> = {
  modifier: 'transferts:update',
  soumettre: 'transferts:soumettre',
  valider: 'transferts:valider',
  rejeter: 'transferts:rejeter',
  annuler: 'transferts:annuler',
  executer: 'transferts:executer',
  supprimer: 'transferts:delete',
};

/** Actions possibles selon le statut (circuit du plan, phase 7), sans tenir compte des droits. */
const BY_STATUS: Record<TransferStatus, TransferAction[]> = {
  BROUILLON: ['modifier', 'soumettre', 'annuler', 'supprimer'],
  SOUMIS: ['valider', 'rejeter', 'annuler'],
  VALIDE: ['executer', 'annuler'],
  REJETE: [],
  ANNULE: [],
  EXECUTE: [],
};

/**
 * Barre d'actions de la fiche : le statut décide de ce qui est possible, la permission de ce qui est
 * offert. Valider et rejeter sont masqués à celui qui a fait la demande : l'API répondrait 403
 * (`AUTO_VALIDATION_INTERDITE`).
 */
export function availableActions(context: ActionContext): TransferAction[] {
  const isRequester = context.userId !== null && context.userId === context.demandeurId;
  return BY_STATUS[context.statut].filter((action) => {
    if (!context.has(PERMISSION[action])) {
      return false;
    }
    return !(isRequester && (action === 'valider' || action === 'rejeter'));
  });
}

/** Le brouillon seul se modifie ; un transfert soumis ou validé est figé jusqu'à son issue. */
export function isEditable(statut: TransferStatus): boolean {
  return statut === 'BROUILLON';
}
