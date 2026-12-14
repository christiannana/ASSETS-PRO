import { AssetCondition } from './assets';

/**
 * Ligne de `GET /inventaires` et de `GET /biens/:id/inventaires`.
 * `constateLe` est un instant ISO. L'emplacement n'est qu'un identifiant : son libellé
 * se retrouve par `GET /emplacements/:id`.
 */
export interface InventoryEntry {
  id: string;
  bienId: string;
  codeBien: string;
  designation: string;
  etatConstate: AssetCondition;
  emplacementConstateId: string;
  commentaire: string | null;
  photoDocumentId: string | null;
  urlPhoto: string | null;
  constateLe: string;
  utilisateurId: string;
  utilisateurNom: string | null;
  utilisateurPrenom: string | null;
}

/** « Prénom Nom », ou un libellé de repli si l'API n'a pas renvoyé l'identité. */
export function inventoryAuthor(
  row: Pick<InventoryEntry, 'utilisateurPrenom' | 'utilisateurNom'>,
): string {
  return `${row.utilisateurPrenom ?? ''} ${row.utilisateurNom ?? ''}`.trim() || 'Utilisateur inconnu';
}
