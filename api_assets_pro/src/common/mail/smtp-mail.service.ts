import { createTransport, Transporter } from 'nodemailer';
import { AppConfiguration } from '../../config/configuration';
import { MailMessage, MailService } from './mail.service';

export class SmtpMailService extends MailService {
  private readonly transporter: Transporter;

  constructor(private readonly config: AppConfiguration['mail']) {
    super();
    this.transporter = createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: config.user
        ? { user: config.user, pass: config.password ?? '' }
        : undefined,
    });
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  }
}
