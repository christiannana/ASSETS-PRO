import { Readable } from 'node:stream';
import { StreamableFile } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { FirebaseStorageService } from '../../common/firebase/firebase-storage.service';
import { StorageService } from '../../common/storage/local-storage.service';
import {
  DOCUMENT_LINKS,
  DocumentsService,
} from './documents.service';
import { DocumentType } from './enums/document-type.enum';

const pdf = Buffer.from('%PDF-1.4 facture');

function streamBuffer(file: StreamableFile): Promise<Buffer> {
  const stream = file.getStream();
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

describe('DocumentsService', () => {
  const saved: { path: string; buffer: Buffer; type: string }[] = [];
  const localWrites: string[] = [];

  const firebase = {
    save: jest.fn(async (path: string, buffer: Buffer, type: string) => {
      saved.push({ path, buffer, type });
      return { path, url: `https://example.test/${encodeURIComponent(path)}` };
    }),
    read: jest.fn((path: string) => {
      const found = saved.find((item) => item.path === path);
      return Readable.from(found ? found.buffer : Buffer.alloc(0));
    }),
    remove: jest.fn(async () => undefined),
  };
  const storage = {
    write: jest.fn(async (name: string) => {
      localWrites.push(name);
    }),
    read: jest.fn(),
    remove: jest.fn(async () => undefined),
  };

  function service(rows: { id: string; nomStockage: string }[] = []) {
    saved.length = 0;
    localWrites.length = 0;
    firebase.save.mockClear();
    storage.write.mockClear();
    const manager = {
      query: jest.fn(async (sql: string) => {
        if (sql.includes('INNER JOIN')) {
          return [];
        }
        if (sql.includes('nom_stockage')) {
          return rows;
        }
        return [];
      }),
      insert: jest.fn(async (_entity: unknown, values: { nomStockage: string; chemin: string }) => {
        rows.push({ id: 'doc-1', nomStockage: values.nomStockage });
        return { identifiers: [{ id: 'doc-1' }] };
      }),
      findOneByOrFail: jest.fn(async () => ({
        id: 'doc-1',
        nomOriginal: 'facture.pdf',
        nomStockage: rows[0]?.nomStockage ?? '',
        chemin: 'https://example.test/file',
        mimeType: 'application/pdf',
        tailleOctets: pdf.length,
        typeDocument: DocumentType.FACTURE,
      })),
    };
    return {
      manager: manager as unknown as EntityManager,
      documents: new DocumentsService(
        storage as unknown as StorageService,
        firebase as unknown as FirebaseStorageService,
      ),
    };
  }

  it('envoie le document d’un bien dans Firebase', async () => {
    const { documents, manager } = service();

    const attached = await documents.attach(manager, {
      link: DOCUMENT_LINKS.bien,
      ownerId: 'bien-1',
      ownerLabel: 'ce bien',
      file: { originalName: 'facture.pdf', buffer: pdf },
      typeDocument: DocumentType.FACTURE,
      description: null,
      userId: 'user-1',
      maxBytes: 1024,
    });

    expect(storage.write).not.toHaveBeenCalled();
    expect(firebase.save).toHaveBeenCalledTimes(1);
    expect(saved[0]?.path).toMatch(
      /^biens\/bien-1\/documents\/.+\.pdf$/,
    );
    expect(saved[0]?.type).toBe('application/pdf');
    expect(attached.createdObjectPath).toBe(saved[0]?.path);
    expect(attached.document.nomStockage.startsWith('biens/')).toBe(true);
  });

  it('relit le document d’un bien depuis Firebase', async () => {
    const { documents } = service();
    saved.push({
      path: 'biens/bien-1/documents/fichier.pdf',
      buffer: pdf,
      type: 'application/pdf',
    });

    const body = await streamBuffer(
      documents.open({
        nomOriginal: 'facture.pdf',
        nomStockage: 'biens/bien-1/documents/fichier.pdf',
        mimeType: 'application/pdf',
      } as never),
    );

    expect(body.equals(pdf)).toBe(true);
    expect(storage.read).not.toHaveBeenCalled();
  });

  it('laisse un document de transfert sur le disque local', async () => {
    const { documents, manager } = service();

    const attached = await documents.attach(manager, {
      link: DOCUMENT_LINKS.transfert,
      ownerId: 'transfert-1',
      ownerLabel: 'ce transfert',
      file: { originalName: 'bon.pdf', buffer: pdf },
      typeDocument: DocumentType.BON_LIVRAISON,
      description: null,
      userId: 'user-1',
      maxBytes: 1024,
    });

    expect(firebase.save).not.toHaveBeenCalled();
    expect(localWrites[0]).toMatch(/\.pdf$/);
    expect(localWrites[0]).not.toContain('/');
    expect(attached.createdObjectPath).toBeNull();
  });
});
