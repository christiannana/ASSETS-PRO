import { promises as fs } from 'node:fs';
import { createReadStream } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppConfiguration } from '../../config/configuration';

export abstract class StorageService {
  abstract write(storageName: string, contents: Buffer): Promise<void>;
  abstract read(storageName: string): Readable;
  abstract remove(storageName: string): Promise<void>;
}

@Injectable()
export class LocalStorageService
  extends StorageService
  implements OnModuleInit
{
  private readonly root: string;

  constructor(config: ConfigService<AppConfiguration, true>) {
    super();
    this.root = resolve(config.get('storage.localPath', { infer: true }));
  }

  async onModuleInit(): Promise<void> {
    await fs.mkdir(this.root, { recursive: true });
    const probe = join(this.root, '.ecriture');
    try {
      await fs.writeFile(probe, 'ok');
      await fs.unlink(probe);
    } catch {
      throw new Error(
        "Le stockage des documents n'est pas accessible en écriture.",
      );
    }
  }

  async write(storageName: string, contents: Buffer): Promise<void> {
    const target = this.safePath(storageName);
    const temporary = `${target}.tmp`;
    await fs.mkdir(dirname(target), { recursive: true });
    await fs.writeFile(temporary, contents);
    await fs.rename(temporary, target);
  }

  read(storageName: string): Readable {
    return createReadStream(this.safePath(storageName));
  }

  async remove(storageName: string): Promise<void> {
    await fs.unlink(this.safePath(storageName)).catch(() => undefined);
  }

  private safePath(storageName: string): string {
    if (
      storageName.includes('..') ||
      storageName.includes('/') ||
      storageName.includes('\\')
    ) {
      throw new Error('Nom de stockage invalide.');
    }
    return join(this.root, storageName);
  }
}
