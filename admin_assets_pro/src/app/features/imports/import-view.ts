import { ImportJob, ImportMode } from '../../core/api/models/import-job';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Identifiant de job acceptable pour `GET /import-export/jobs/:id`. */
export function isJobId(value: string): boolean {
  return UUID.test(value.trim());
}

/** Corps multipart de `POST /import-export/biens/importer`. */
export function importFormData(
  file: File,
  mode: ImportMode,
  partiel: boolean,
  genererCodesBarres: boolean,
): FormData {
  const body = new FormData();
  body.append('fichier', file, file.name);
  body.append('mode', mode);
  body.append('partiel', partiel ? 'true' : 'false');
  body.append('genererCodesBarres', genererCodesBarres ? 'true' : 'false');
  return body;
}

/**
 * Titre du bandeau de résultat. Une simulation n'écrit jamais de biens ; un échec d'exécution
 * non plus (transaction annulée).
 */
export function resultTitle(job: ImportJob): string {
  if (job.mode === 'SIMULATION') {
    return 'Simulation : aucun bien n’a été créé';
  }
  if (job.statut === 'ECHEC') {
    return 'Échec : aucun bien n’a été créé';
  }
  if (job.statut === 'PARTIEL') {
    return 'Import partiel : seules les lignes valides ont été créées';
  }
  if (job.statut === 'EN_COURS') {
    return 'Import en cours';
  }
  return 'Import terminé : les biens ont été créés';
}

/** Extrait `details.jobId` d'une erreur HTTP 422 (fichier illisible, etc.). */
export function jobIdFromError(error: unknown): string | null {
  if (!isRecord(error) || !('error' in error)) {
    return null;
  }
  const body = (error as { error: unknown }).error;
  if (!isRecord(body) || !isRecord(body['details'])) {
    return null;
  }
  const jobId = body['details']['jobId'];
  return typeof jobId === 'string' && isJobId(jobId) ? jobId : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
