/** Machine-readable codes returned in `details.code` of authentication / authorization errors. */
export const AUTH_ERROR_CODES = {
  AUTHENTIFICATION_REQUISE: 'AUTHENTIFICATION_REQUISE',
  JETON_INVALIDE: 'JETON_INVALIDE',
  SESSION_INVALIDE: 'SESSION_INVALIDE',
  IDENTIFIANTS_INVALIDES: 'IDENTIFIANTS_INVALIDES',
  CHANGEMENT_MOT_DE_PASSE_REQUIS: 'CHANGEMENT_MOT_DE_PASSE_REQUIS',
  PERMISSION_REFUSEE: 'PERMISSION_REFUSEE',
} as const;

export const AUTH_MESSAGES = {
  INVALID_CREDENTIALS:
    'Identifiants invalides ou compte temporairement verrouillé.',
  AUTHENTICATION_REQUIRED: 'Authentification requise.',
  INVALID_ACCESS_TOKEN: "Jeton d'accès invalide ou expiré.",
  INVALID_SESSION: 'Session invalide ou expirée : veuillez vous reconnecter.',
  PASSWORD_CHANGE_REQUIRED:
    'Vous devez changer votre mot de passe avant de poursuivre.',
  PERMISSION_DENIED:
    "Vous n'avez pas les droits nécessaires pour effectuer cette action.",
  FORGOT_PASSWORD_ACCEPTED:
    "Si un compte actif correspond à cette adresse, un e-mail de réinitialisation vient d'être envoyé.",
  INVALID_RESET_TOKEN: 'Le lien de réinitialisation est invalide ou a expiré.',
  PASSWORD_RESET_DONE:
    'Votre mot de passe a été réinitialisé : vous pouvez vous connecter.',
  PASSWORD_CHANGED: 'Votre mot de passe a été modifié.',
  WRONG_CURRENT_PASSWORD: "L'ancien mot de passe est incorrect.",
  SAME_PASSWORD: "Le nouveau mot de passe doit être différent de l'ancien.",
} as const;

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const DEFAULT_LOCK_DURATION_MINUTES = 15;

export const JWT_ISSUER = 'asset-pro-api';
export const JWT_AUDIENCE = 'asset-pro';
