/** Entrée de `GET /audit/biens`. Le code du bien n'est pas renvoyé : seulement son identifiant. */
export interface AuditEntry {
  id: string;
  bienId: string;
  action: string;
  anciennesValeurs: Record<string, unknown> | null;
  nouvellesValeurs: Record<string, unknown> | null;
  champsModifies: string[] | null;
  referenceExterne: string | null;
  createdAt: string;
  utilisateur: { id: string; nom: string; prenom: string } | null;
}
