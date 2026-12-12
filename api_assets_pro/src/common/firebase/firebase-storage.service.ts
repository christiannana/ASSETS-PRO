import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { AppConfiguration } from '../../config/configuration';
import { firebaseDownloadUrl } from './firebase-download-url';

export interface StoredObject {
  path: string;
  url: string;
}

/** Firebase Admin uploads. The bucket stays private; the download token is the secret. */
@Injectable()
export class FirebaseStorageService {
  private ready = false;

  constructor(private readonly config: ConfigService<AppConfiguration, true>) {}

  configured(): boolean {
    const firebase = this.config.get('firebase', { infer: true });
    return firebase.bucket.length > 0 && firebase.serviceAccountPath.length > 0;
  }

  async save(
    objectPath: string,
    buffer: Buffer,
    contentType: string,
  ): Promise<StoredObject> {
    const token = randomUUID();
    const bucket = this.bucket();
    await bucket.file(objectPath).save(buffer, {
      resumable: false,
      metadata: {
        contentType,
        cacheControl: 'private, max-age=86400',
        metadata: { firebaseStorageDownloadTokens: token },
      },
    });
    return {
      path: objectPath,
      url: firebaseDownloadUrl(bucket.name, objectPath, token),
    };
  }

  read(objectPath: string): Readable {
    return this.bucket().file(objectPath).createReadStream();
  }

  async remove(objectPath: string): Promise<void> {
    if (!this.configured() || objectPath.length === 0) {
      return;
    }
    await this.bucket().file(objectPath).delete({ ignoreNotFound: true });
  }

  private bucket() {
    const firebase = this.config.get('firebase', { infer: true });
    if (!this.configured()) {
      throw new ServiceUnavailableException(
        'Le stockage des fichiers n’est pas configuré. Renseignez FIREBASE_STORAGE_BUCKET et FIREBASE_SERVICE_ACCOUNT_PATH.',
      );
    }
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
