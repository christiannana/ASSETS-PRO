import { createHash } from 'node:crypto';
import {
  Injectable,
  PayloadTooLargeException,
  StreamableFile,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { uuidV7 } from '../../common/ids/uuid-v7';
import {
  detectFileType,
  mimeOf,
  RecognizedFile,
} from '../../common/files/file-signature';
import { FirebaseStorageService } from '../../common/firebase/firebase-storage.service';
import { StorageService } from '../../common/storage/local-storage.service';
import { conflict } from '../../common/referentials/http';
import { Document } from './entities/document.entity';
import { DocumentType } from './enums/document-type.enum';

const EXTENSION: Record<RecognizedFile, string> = {
  pdf: 'pdf',
  jpg: 'jpg',
  png: 'png',
  docx: 'docx',
  xlsx: 'xlsx',
};

export interface StoredFile {
  originalName: string;
  buffer: Buffer;
}

/**
 * A join table between `documents` and an owner (asset, transfer, campaign).
 * Identifiers are fixed constants, never user input: they are interpolated into SQL.
 */
export interface DocumentLink {
  table: 'biens_documents' | 'transferts_documents';
  ownerColumn: 'bien_id' | 'transfert_id';
}

export const DOCUMENT_LINKS = {
  bien: { table: 'biens_documents', ownerColumn: 'bien_id' },
  transfert: { table: 'transferts_documents', ownerColumn: 'transfert_id' },
} as const satisfies Record<string, DocumentLink>;

export interface AttachDocumentInput {
  link: DocumentLink;
  ownerId: string;
  /** Used in the duplicate message: « ce bien », « ce transfert »… */
  ownerLabel: string;
  file: StoredFile;
  typeDocument: DocumentType;
  description: string | null;
  userId: string;
  maxBytes: number;
}

export interface DetachDocumentInput {
  link: DocumentLink;
  ownerId: string;
  documentId: string;
}

export interface AttachedDocument {
  document: Document;
  /** Object created in Firebase for this call. Null when an existing file is reused. */
  createdObjectPath: string | null;
}

/**
 * Stores, de-duplicates and links documents. It knows nothing about its owners:
 * the calling module checks visibility and writes its own audit trail.
 */
@Injectable()
export class DocumentsService {
  constructor(
    private readonly storage: StorageService,
    private readonly firebase: FirebaseStorageService,
  ) {}

  /** Validates the file, stores it (once per SHA-256) and links it to the owner. */
  async attach(
    manager: EntityManager,
    input: AttachDocumentInput,
  ): Promise<AttachedDocument> {
    const { link, ownerId, file, typeDocument, description, userId } = input;
    const originalName = filenameFromMultipart(file.originalName);
    const stored = { ...file, originalName };
    if (stored.buffer.length > input.maxBytes) {
      throw new PayloadTooLargeException(
        `Le fichier dépasse la taille maximale de ${Math.round(input.maxBytes / (1024 * 1024))} Mo.`,
      );
    }
    const kind = detectFileType(stored.buffer);
    if (!kind) {
      throw new UnsupportedMediaTypeException(
        'Le fichier ne correspond pas à un type accepté (pdf, jpg, png, docx, xlsx).',
      );
    }
    const hash = createHash('sha256').update(stored.buffer).digest('hex');
    const [already] = await manager.query<{ id: string }[]>(
      `SELECT d.id
       FROM documents d
       INNER JOIN ${link.table} l ON l.document_id = d.id
       WHERE l.${link.ownerColumn} = $1 AND d.hash_sha256 = $2 AND d.deleted_at IS NULL`,
      [ownerId, hash],
    );
    if (already) {
      throw conflict(
        'DOCUMENT_DEJA_JOINT',
        `Ce document est déjà joint à ${input.ownerLabel}.`,
      );
    }
    const remote = link.table === 'biens_documents';
    const [shared] = await manager.query<{ id: string; nomStockage: string }[]>(
      `SELECT id, nom_stockage AS "nomStockage" FROM documents
       WHERE hash_sha256 = $1 AND deleted_at IS NULL
       LIMIT 1`,
      [hash],
    );
    const reusable =
      shared && (!remote || isRemoteDocument(shared.nomStockage))
        ? shared
        : undefined;
    let createdObjectPath: string | null = null;
    const documentId = reusable
      ? reusable.id
      : await this.storeNew(
          manager,
          stored,
          kind,
          hash,
          typeDocument,
          description,
          userId,
          remote ? ownerId : null,
        ).then((storedFile) => {
          createdObjectPath = storedFile.createdObjectPath;
          return storedFile.id;
        });
    try {
      await manager.query(
        `INSERT INTO ${link.table} (${link.ownerColumn}, document_id) VALUES ($1, $2)`,
        [ownerId, documentId],
      );
    } catch (error) {
      await this.discardUploaded(createdObjectPath);
      throw error;
    }
    return {
      document: await manager.findOneByOrFail(Document, { id: documentId }),
      createdObjectPath,
    };
  }

  /**
   * Removes the link; a document left without any link (asset or transfer)
   * is soft-deleted. Its file stays in storage so that it can be restored.
   * Returns false when the owner had no such document.
   */
  async detach(
    manager: EntityManager,
    input: DetachDocumentInput,
  ): Promise<boolean> {
    const { link, ownerId, documentId } = input;
    // TypeORM answers a DELETE as `[rows, rowCount]`, unlike a SELECT or an INSERT.
    const [, removedCount] = await manager.query<
      [{ document_id: string }[], number]
    >(
      `DELETE FROM ${link.table}
       WHERE ${link.ownerColumn} = $1 AND document_id = $2
       RETURNING document_id`,
      [ownerId, documentId],
    );
    if (removedCount === 0) {
      return false;
    }
    const [left] = await manager.query<{ n: number }[]>(
      `SELECT (
         (SELECT count(*) FROM biens_documents WHERE document_id = $1) +
         (SELECT count(*) FROM transferts_documents WHERE document_id = $1)
       )::int AS n`,
      [documentId],
    );
    if (left?.n === 0) {
      await manager.query(
        `UPDATE documents SET deleted_at = now(), updated_at = now() WHERE id = $1`,
        [documentId],
      );
    }
    return true;
  }

  /** Drops a Firebase object left behind when the database transaction rolls back. */
  async discardUploaded(objectPath: string | null): Promise<void> {
    if (!objectPath) {
      return;
    }
    try {
      await this.firebase.remove(objectPath);
    } catch {
      // The original failure stays visible. The object can be removed later.
    }
  }

  open(document: Document): StreamableFile {
    const ascii = document.nomOriginal.replace(/[^\x20-\x7E]/g, '_');
    const encoded = encodeURIComponent(document.nomOriginal);
    const stream = isRemoteDocument(document.nomStockage)
      ? this.firebase.read(document.nomStockage)
      : this.storage.read(document.nomStockage);
    return new StreamableFile(stream, {
      type: document.mimeType,
      disposition: `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
    });
  }

  private async storeNew(
    manager: EntityManager,
    file: StoredFile,
    kind: RecognizedFile,
    hash: string,
    typeDocument: DocumentType,
    description: string | null,
    userId: string,
    assetId: string | null,
  ): Promise<{ id: string; createdObjectPath: string | null }> {
    if (assetId) {
      const objectPath = `biens/${assetId}/documents/${uuidV7()}.${EXTENSION[kind]}`;
      const uploaded = await this.firebase.save(
        objectPath,
        file.buffer,
        mimeOf(kind),
      );
      try {
        const inserted = await manager.insert(Document, {
          nomOriginal: file.originalName.slice(0, 255),
          nomStockage: uploaded.path,
          chemin: uploaded.url,
          mimeType: mimeOf(kind),
          tailleOctets: file.buffer.length,
          hashSha256: hash,
          typeDocument,
          description,
          uploadedBy: userId,
        });
        return {
          id: (inserted.identifiers[0] as { id: string }).id,
          createdObjectPath: uploaded.path,
        };
      } catch (error) {
        await this.discardUploaded(uploaded.path);
        throw error;
      }
    }
    const nomStockage = `${uuidV7()}.${EXTENSION[kind]}`;
    await this.storage.write(nomStockage, file.buffer);
    try {
      const inserted = await manager.insert(Document, {
        nomOriginal: file.originalName.slice(0, 255),
        nomStockage,
        chemin: nomStockage,
        mimeType: mimeOf(kind),
        tailleOctets: file.buffer.length,
        hashSha256: hash,
        typeDocument,
        description,
        uploadedBy: userId,
      });
      return {
        id: (inserted.identifiers[0] as { id: string }).id,
        createdObjectPath: null,
      };
    } catch (error) {
      await this.storage.remove(nomStockage);
      throw error;
    }
  }
}

function isRemoteDocument(storageName: string): boolean {
  return storageName.startsWith('biens/');
}

/** Multer reads the multipart filename as Latin-1; recover the UTF-8 name. */
function filenameFromMultipart(name: string): string {
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return decoded.includes('\uFFFD') ? name : decoded;
}
