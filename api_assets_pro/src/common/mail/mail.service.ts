export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Outgoing e-mail abstraction; the implementation is chosen by `MAIL_DRIVER`. */
export abstract class MailService {
  abstract send(message: MailMessage): Promise<void>;
}
