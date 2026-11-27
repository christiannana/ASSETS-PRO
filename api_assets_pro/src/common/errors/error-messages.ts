import { HttpStatus } from '@nestjs/common';

/** Short French label exposed in the `error` field of every error response. */
const STATUS_LABELS: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'Requête invalide',
  [HttpStatus.UNAUTHORIZED]: 'Non authentifié',
  [HttpStatus.FORBIDDEN]: 'Accès refusé',
  [HttpStatus.NOT_FOUND]: 'Ressource introuvable',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'Méthode non autorisée',
  [HttpStatus.NOT_ACCEPTABLE]: 'Format non acceptable',
  [HttpStatus.REQUEST_TIMEOUT]: 'Délai dépassé',
  [HttpStatus.CONFLICT]: 'Conflit',
  [HttpStatus.GONE]: 'Ressource supprimée',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'Contenu trop volumineux',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: 'Type de contenu non supporté',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'Données non traitables',
  [HttpStatus.TOO_MANY_REQUESTS]: 'Trop de requêtes',
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Erreur interne du serveur',
  [HttpStatus.NOT_IMPLEMENTED]: 'Non implémenté',
  [HttpStatus.BAD_GATEWAY]: 'Passerelle invalide',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'Service indisponible',
  [HttpStatus.GATEWAY_TIMEOUT]: 'Délai de passerelle dépassé',
};

/** Default French message used when an exception carries no meaningful (French) message. */
const DEFAULT_MESSAGES: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'La requête est invalide.',
  [HttpStatus.UNAUTHORIZED]: 'Authentification requise.',
  [HttpStatus.FORBIDDEN]:
    "Vous n'avez pas les droits nécessaires pour effectuer cette action.",
  [HttpStatus.NOT_FOUND]: 'La ressource demandée est introuvable.',
  [HttpStatus.METHOD_NOT_ALLOWED]:
    "Cette méthode HTTP n'est pas autorisée sur cette ressource.",
  [HttpStatus.CONFLICT]:
    "La requête est en conflit avec l'état actuel de la ressource.",
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'Le contenu envoyé est trop volumineux.',
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]:
    "Le type de contenu envoyé n'est pas supporté.",
  [HttpStatus.UNPROCESSABLE_ENTITY]:
    'Les données envoyées ne peuvent pas être traitées.',
  [HttpStatus.TOO_MANY_REQUESTS]:
    'Trop de requêtes : veuillez réessayer plus tard.',
  [HttpStatus.INTERNAL_SERVER_ERROR]:
    'Une erreur interne est survenue. Veuillez réessayer plus tard.',
  [HttpStatus.SERVICE_UNAVAILABLE]:
    'Le service est temporairement indisponible.',
};

/** English default messages produced by NestJS / libraries, replaced by their French equivalent. */
const ENGLISH_DEFAULT_MESSAGES = new Set([
  'Bad Request',
  'Unauthorized',
  'Forbidden',
  'Forbidden resource',
  'Not Found',
  'Method Not Allowed',
  'Not Acceptable',
  'Request Timeout',
  'Conflict',
  'Gone',
  'Payload Too Large',
  'Unsupported Media Type',
  'Unprocessable Entity',
  'Too Many Requests',
  'ThrottlerException: Too Many Requests',
  'Internal Server Error',
  'Not Implemented',
  'Bad Gateway',
  'Service Unavailable',
  'Service Unavailable Exception',
  'Gateway Timeout',
  'Http Exception',
]);

export function statusLabel(statusCode: number): string {
  return (
    STATUS_LABELS[statusCode] ??
    (statusCode >= 500
      ? STATUS_LABELS[HttpStatus.INTERNAL_SERVER_ERROR]
      : 'Erreur')
  );
}

export function defaultMessage(statusCode: number): string {
  return (
    DEFAULT_MESSAGES[statusCode] ??
    (statusCode >= 500
      ? DEFAULT_MESSAGES[HttpStatus.INTERNAL_SERVER_ERROR]
      : 'La requête ne peut pas être traitée.')
  );
}

export function isEnglishDefaultMessage(message: string): boolean {
  return ENGLISH_DEFAULT_MESSAGES.has(message);
}

export const VALIDATION_FAILED_MESSAGE = 'Les données envoyées sont invalides.';
