import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import {
  Injectable,
  Logger,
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
  private readonly logger = new Logger(FirebasePhotoService.name);
  private ready = false;

  constructor(
    private readonly config: ConfigService<AppConfiguration, true>,
    private readonly settings: SettingsService,
  ) {}

  configured(): boolean {
    const firebase = this.config.get('firebase', { infer: true });
    return firebase.bucket.length > 0 && firebase.serviceAccountPath.length > 0;
  }

  async upload(
    bienId: string,
    buffer: Buffer,
    publicOrigin?: string,
  ): Promise<StoredPhoto> {
    const kind = await this.prepare(buffer);
    const remote = this.saveRemote(bienId, buffer, kind);
    let timedOut = false;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        reject(new Error('délai Firebase dépassé'));
      }, 8_000);
    });
    // A Firebase failure that arrives after the timeout must not stop the process.
    remote.catch((error: unknown) => {
      if (!timedOut) return;
      const detail =
        error instanceof Error ? error.message.split('\n')[0] : 'erreur inconnue';
      this.logger.warn(`Envoi Firebase abandonné (${detail}).`);
    });
    try {
      return await Promise.race([remote, timeout]);
    } catch (error) {
      if (isHttpError(error)) {
        throw error;
      }
      const detail =
        error instanceof Error ? error.message.split('\n')[0] : 'erreur inconnue';
      this.logger.warn(
        `Envoi Firebase impossible (${detail}). La photo est conservée sur ce serveur.`,
      );
      return this.saveLocal(buffer, kind, publicOrigin);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async remove(objectPath: string): Promise<void> {
    if (objectPath.startsWith('local:')) {
      const name = objectPath.slice('local:'.length);
      await unlink(join(photoDirectory(), name)).catch(() => undefined);
      return;
    }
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

  private async saveRemote(
    bienId: string,
    buffer: Buffer,
    kind: 'jpg' | 'png',
  ): Promise<StoredPhoto> {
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

  private async saveLocal(
    buffer: Buffer,
    kind: 'jpg' | 'png',
    publicOrigin?: string,
  ): Promise<StoredPhoto> {
    const extension = kind === 'jpg' ? 'jpg' : 'png';
    const name = `${randomUUID()}.${extension}`;
    const directory = photoDirectory();
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, name), buffer);
    const origin = (publicOrigin ?? '').replace(/\/$/, '');
    return {
      path: `local:${name}`,
      url:
        origin.length > 0
          ? `${origin}/api/v1/photos/${name}`
          : `/api/v1/photos/${name}`,
    };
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

const PHOTO_NAME =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png)$/i;

export function photoDirectory(): string {
  return resolve(process.cwd(), 'storage', 'photos');
}

export function localPhotoFile(name: string): string {
  if (!PHOTO_NAME.test(name)) {
    throw new Error('Nom de photo invalide.');
  }
  return join(photoDirectory(), name);
}

function isHttpError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'getStatus' in error &&
    typeof (error as { getStatus: unknown }).getStatus === 'function'
  );
}
