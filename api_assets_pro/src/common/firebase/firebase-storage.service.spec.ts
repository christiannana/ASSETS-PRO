import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfiguration } from '../../config/configuration';
import { FirebaseStorageService } from './firebase-storage.service';

function serviceFor(
  firebase: AppConfiguration['firebase'],
): FirebaseStorageService {
  const config = {
    get: () => firebase,
  } as unknown as ConfigService<AppConfiguration, true>;
  return new FirebaseStorageService(config);
}

describe('FirebaseStorageService', () => {
  it('refuse l’envoi quand Firebase n’est pas configuré', async () => {
    const service = serviceFor({ bucket: '', serviceAccountPath: '' });

    await expect(
      service.save('biens/a/documents/b.pdf', Buffer.from('%PDF'), 'application/pdf'),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
