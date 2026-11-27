import { MailMessage } from '../../../common/mail/mail.service';

export interface PasswordResetRecipient {
  email: string;
  prenom: string;
  nom: string;
}

export function buildResetLink(baseUrl: string, token: string): string {
  const url = new URL(baseUrl);
  url.searchParams.set('token', token);
  return url.toString();
}

/** French e-mail carrying the single-use reset link (or the raw token without front-end URL). */
export function buildPasswordResetMail(
  recipient: PasswordResetRecipient,
  token: string,
  ttlMinutes: number,
  resetPasswordUrl?: string,
): MailMessage {
  const instructions = resetPasswordUrl
    ? `Pour choisir un nouveau mot de passe, ouvrez le lien suivant (valable ${ttlMinutes} minutes, utilisable une seule fois) :\n${buildResetLink(resetPasswordUrl, token)}`
    : `Pour choisir un nouveau mot de passe, saisissez le code suivant dans l'application (valable ${ttlMinutes} minutes, utilisable une seule fois) :\n${token}`;
  return {
    to: recipient.email,
    subject: 'ASSET PRO - Réinitialisation de votre mot de passe',
    text: [
      `Bonjour ${recipient.prenom} ${recipient.nom},`,
      '',
      'Une demande de réinitialisation du mot de passe de votre compte ASSET PRO a été effectuée.',
      instructions,
      '',
      "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe actuel reste inchangé.",
    ].join('\n'),
  };
}
