/** Modes d'import (`POST /import-export/biens/importer`). */
export type ImportMode = 'SIMULATION' | 'EXECUTION';

/** Statuts d'un job d'import. */
export type ImportStatus = 'EN_COURS' | 'TERMINE' | 'ECHEC' | 'PARTIEL';

/** Une erreur de ligne rapportée par l'API (`rapportErreurs`). */
export interface ImportRowError {
  /** 0 = erreur sur le fichier entier (pas une ligne). */
  ligne: number;
  colonne: string;
  message: string;
}

/** Vue d'un job (`POST …/importer` et `GET /import-export/jobs/:id`). */
export interface ImportJob {
  id: string;
  type: 'BIENS';
  nomFichier: string;
  statut: ImportStatus;
  mode: ImportMode;
  totalLignes: number;
  lignesOk: number;
  lignesErreur: number;
  rapportErreurs: ImportRowError[];
  rapportTronque: boolean;
  lancePar: string;
  creeLe: string;
  termineLe: string | null;
}
