import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfiguration } from '../../config/configuration';
import { LogMailService } from './log-mail.service';
import { MailService } from './mail.service';
import { SmtpMailService } from './smtp-mail.service';

@Module({
  providers: [
    {
      provide: MailService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfiguration, true>) => {
        const mail = config.get('mail', { infer: true });
        if (mail.driver === 'smtp') {
          return new SmtpMailService(mail);
        }
        return new LogMailService(
          config.get('app.nodeEnv', { infer: true }) !== 'production',
        );
      },
    },
  ],
  exports: [MailService],
})
export class MailModule {}
