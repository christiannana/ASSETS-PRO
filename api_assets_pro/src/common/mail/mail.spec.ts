import { Logger } from '@nestjs/common';
import {
  buildPasswordResetMail,
  buildResetLink,
} from '../../modules/auth/mail/password-reset.mail';
import { LogMailService, maskEmail } from './log-mail.service';

const recipient = {
  email: 'jean.dupont@exemple.cm',
  prenom: 'Jean',
  nom: 'Dupont',
};

describe('password reset e-mail', () => {
  it('builds a link carrying the token as a query parameter', () => {
    expect(buildResetLink('http://localhost:4200/reinit', 'abc_-1')).toBe(
      'http://localhost:4200/reinit?token=abc_-1',
    );
    expect(buildResetLink('https://app.cm/reinit?lang=fr', 'x')).toBe(
      'https://app.cm/reinit?lang=fr&token=x',
    );
  });

  it('writes a French message with the link and its validity', () => {
    const mail = buildPasswordResetMail(
      recipient,
      'tok',
      60,
      'https://app.cm/reinit',
    );
    expect(mail.to).toBe(recipient.email);
    expect(mail.subject).toContain('Réinitialisation');
    expect(mail.text).toContain('Bonjour Jean Dupont');
    expect(mail.text).toContain('https://app.cm/reinit?token=tok');
    expect(mail.text).toContain('valable 60 minutes');
  });

  it('falls back to the raw token without front-end URL', () => {
    const mail = buildPasswordResetMail(recipient, 'tok', 60);
    expect(mail.text).toContain('saisissez le code suivant');
    expect(mail.text).toContain('\ntok');
  });
});

describe('LogMailService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('logs the full message outside production', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    await new LogMailService(true).send({
      to: recipient.email,
      subject: 'Sujet',
      text: 'contenu avec lien',
    });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({
        to: recipient.email,
        text: 'contenu avec lien',
      }),
    );
  });

  it('never logs the content nor the full address in production', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    await new LogMailService(false).send({
      to: recipient.email,
      subject: 'Sujet',
      text: 'lien secret',
    });
    const logged = JSON.stringify(warn.mock.calls);
    expect(logged).not.toContain('lien secret');
    expect(logged).not.toContain(recipient.email);
    expect(logged).toContain('j***@exemple.cm');
  });

  it('masks e-mail addresses', () => {
    expect(maskEmail('jean@exemple.cm')).toBe('j***@exemple.cm');
    expect(maskEmail('invalide')).toBe('***');
  });
});
