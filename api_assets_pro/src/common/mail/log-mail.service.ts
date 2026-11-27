import { Logger } from '@nestjs/common';
import { MailMessage, MailService } from './mail.service';

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) {
    return '***';
  }
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * Development / test driver: writes the e-mail to the logs instead of sending it.
 * In production the body (which may carry a reset link) is never logged.
 */
export class LogMailService extends MailService {
  private readonly logger = new Logger(LogMailService.name);

  constructor(private readonly includeContent: boolean) {
    super();
  }

  send(message: MailMessage): Promise<void> {
    if (this.includeContent) {
      this.logger.log({
        msg: 'E-mail non envoyé (MAIL_DRIVER=log)',
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
    } else {
      this.logger.warn({
        msg: "E-mail non envoyé (MAIL_DRIVER=log) : configurez MAIL_DRIVER=smtp pour l'envoi réel",
        to: maskEmail(message.to),
        subject: message.subject,
      });
    }
    return Promise.resolve();
  }
}
