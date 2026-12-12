import { Readable } from 'node:stream';
import { StoredObject } from '../../src/common/firebase/firebase-storage.service';

/** Keeps e2e document bytes in memory so the suite does not call Firebase. */
export class MemoryFirebaseStorage {
  private readonly files = new Map<string, Buffer>();

  save(
    objectPath: string,
    buffer: Buffer,
    _contentType: string,
  ): Promise<StoredObject> {
    this.files.set(objectPath, Buffer.from(buffer));
    return Promise.resolve({
      path: objectPath,
      url: `https://firebasestorage.googleapis.com/v0/b/test/o/${encodeURIComponent(objectPath)}?alt=media&token=test`,
    });
  }

  read(objectPath: string): Readable {
    const body = this.files.get(objectPath);
    if (!body) {
      throw new Error(`Objet Firebase absent : ${objectPath}`);
    }
    return Readable.from(body);
  }

  remove(objectPath: string): Promise<void> {
    this.files.delete(objectPath);
    return Promise.resolve();
  }
}
