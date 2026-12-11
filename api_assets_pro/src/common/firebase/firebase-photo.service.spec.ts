import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsService } from '../../modules/settings/settings.service';
import { AppConfiguration } from '../../config/configuration';
import { FirebasePhotoService } from './firebase-photo.service';

function serviceFor(
  firebase: AppConfiguration['firebase'],
): FirebasePhotoService {
  const config = {
    get: () => firebase,
  } as unknown as ConfigService<AppConfiguration, true>;
  const settings = {
    getPositiveNumber: () => Promise.resolve(20),
  } as unknown as SettingsService;
  return new FirebasePhotoService(config, settings);
}

describe('FirebasePhotoService', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0x00]);

  it('refuse l’envoi quand Firebase n’est pas configuré', async () => {
    const service = serviceFor({ bucket: '', serviceAccountPath: '' });

    await expect(service.upload('bien', jpeg)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('signale un compte de service introuvable sans lire de clé', async () => {
    const service = serviceFor({
      bucket: 'asset-pro.appspot.com',
      serviceAccountPath: './secrets/absent-service-account.json',
    });

    await expect(service.upload('bien', jpeg)).rejects.toThrow(
      'Le fichier du compte de service Firebase est introuvable.',
    );
  });
});
