import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import {
  Injectable,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { AppConfiguration } from '../../config/configuration';
import { detectFileType, mimeOf } from '../files/file-signature';
import { SETTING_KEYS } from '../../modules/settings/setting-keys';
import { SettingsService } from '../../modules/settings/settings.service';
import { firebaseDownloadUrl } from './firebase-download-url';

export interface StoredPhoto {
  url: string;
  path: string;
}

@Injectable()
export class FirebasePhotoService {
  private ready = false;

  constructor(
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly settings: SettingsService,
  ) {}

  configured(): boolean {
    const firebase = this.config.get('firebase', { infer: true });
    return firebase.bucket.length > 0 && firebase.serviceAccountPath.length > 0;
  }

  async upload(bienId: string, buffer: Buffer): Promise<StoredPhoto> {
    const kind = await this.prepare(buffer);
    const token = randomUUID();
    const extension = kind === 'jpg' ? 'jpg' : 'png';
    const objectPath = `biens/${bienId}/${randomUUID()}.${extension}`;
    const bucket = this.bucket();
    await bucket.file(objectPath).save(buffer, {
      resumable: false,
      metadata: {
        contentType: mimeOf(kind),
        cacheControl: 'private, max-age=86400',
        metadata: { firebaseStorageDownloadTokens: token },
      },
    });
    return {
      path: objectPath,
      url: firebaseDownloadUrl(bucket.name, objectPath, token),
    };
  }

  async remove(objectPath: string): Promise<void> {
    if (!this.configured() || objectPath.length === 0) {
      return;
    }
    await this.bucket().file(objectPath).delete({ ignoreNotFound: true });
  }

  private async prepare(buffer: Buffer): Promise<'jpg' | 'png'> {
    this.ensureConfigured();
    const kind = detectFileType(buffer);
    if (kind !== 'jpg' && kind !== 'png') {
      throw new UnsupportedMediaTypeException(
        'La photo doit être une image JPEG ou PNG.',
      );
    }
    const maxMo = await this.settings.getPositiveNumber(
      SETTING_KEYS.TAILLE_MAX_UPLOAD_MO,
      20,
    );
    if (buffer.length > maxMo * 1024 * 1024) {
      throw new PayloadTooLargeException(
        `Le fichier dépasse la taille maximale de ${maxMo} Mo.`,
      );
    }
    return kind;
  }

  private ensureConfigured(): void {
    if (this.configured()) {
      return;
    }
    throw new ServiceUnavailableException(
      'Le stockage des photos n’est pas configuré. Renseignez FIREBASE_STORAGE_BUCKET et FIREBASE_SERVICE_ACCOUNT_PATH.',
    );
  }

  private bucket() {
    const firebase = this.config.get('firebase', { infer: true });
    const accountPath = isAbsolute(firebase.serviceAccountPath)
      ? firebase.serviceAccountPath
      : resolve(process.cwd(), firebase.serviceAccountPath);
    if (!existsSync(accountPath)) {
      throw new ServiceUnavailableException(
        'Le fichier du compte de service Firebase est introuvable.',
      );
    }
    if (!this.ready) {
      if (getApps().length === 0) {
        initializeApp({
          credential: cert(accountPath),
          storageBucket: firebase.bucket,
        });
      }
      this.ready = true;
    }
    return getStorage().bucket(firebase.bucket);
  }
}
