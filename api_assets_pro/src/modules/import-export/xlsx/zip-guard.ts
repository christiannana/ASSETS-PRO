import { Readable } from 'node:stream';
import { createInflateRaw } from 'node:zlib';

const MIB = 1024 * 1024;

export class ZipGuardError extends Error {}

export interface ZipLimits {
  /** Maximum number of entries of the archive. */
  maxEntries: number;
  /** Maximum uncompressed size of one entry. */
  maxEntryBytes: number;
  /** Maximum uncompressed size of the whole archive. */
  maxTotalBytes: number;
}

export const DEFAULT_ZIP_LIMITS: ZipLimits = {
  maxEntries: 100,
  maxEntryBytes: 64 * MIB,
  maxTotalBytes: 128 * MIB,
};

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const END_MIN_SIZE = 22;
const END_MAX_COMMENT = 0xffff;
const REQUIRED_ENTRIES = ['[Content_Types].xml', 'xl/workbook.xml'];

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

function corrupted(): ZipGuardError {
  return new ZipGuardError('L’archive du fichier est corrompue.');
}

function findEnd(buffer: Buffer): number {
  const lowest = Math.max(0, buffer.length - END_MIN_SIZE - END_MAX_COMMENT);
  for (let offset = buffer.length - END_MIN_SIZE; offset >= lowest; offset--) {
    if (buffer.readUInt32LE(offset) === END_SIGNATURE) {
      return offset;
    }
  }
  throw corrupted();
}

function readCentralDirectory(buffer: Buffer, limits: ZipLimits): ZipEntry[] {
  const end = findEnd(buffer);
  const count = buffer.readUInt16LE(end + 10);
  const size = buffer.readUInt32LE(end + 12);
  const offset = buffer.readUInt32LE(end + 16);
  if (count === 0xffff || size === 0xffffffff || offset === 0xffffffff) {
    throw new ZipGuardError('Les archives ZIP64 ne sont pas prises en charge.');
  }
  if (count === 0 || count > limits.maxEntries) {
    throw new ZipGuardError(
      'Le fichier contient un nombre d’éléments internes inattendu.',
    );
  }
  if (offset + size > end) {
    throw corrupted();
  }
  const entries: ZipEntry[] = [];
  let cursor = offset;
  for (let index = 0; index < count; index++) {
    if (
      cursor + 46 > buffer.length ||
      buffer.readUInt32LE(cursor) !== CENTRAL_SIGNATURE
    ) {
      throw corrupted();
    }
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const uncompressedSize = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const next = cursor + 46 + nameLength + extraLength + commentLength;
    if (next > end) {
      throw corrupted();
    }
    if ((flags & 0x1) !== 0) {
      throw new ZipGuardError('Les archives chiffrées ne sont pas acceptées.');
    }
    if (method !== 0 && method !== 8) {
      throw new ZipGuardError('Méthode de compression non prise en charge.');
    }
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      throw new ZipGuardError(
        'Les archives ZIP64 ne sont pas prises en charge.',
      );
    }
    const name = buffer
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString('utf8');
    if (name.startsWith('/') || name.includes('..') || name.includes('\\')) {
      throw new ZipGuardError(
        'Le fichier contient un chemin interne invalide.',
      );
    }
    entries.push({
      name,
      method,
      compressedSize,
      uncompressedSize,
      localOffset,
    });
    cursor = next;
  }
  return entries;
}

function entryData(buffer: Buffer, entry: ZipEntry): Buffer {
  const header = entry.localOffset;
  if (
    header + 30 > buffer.length ||
    buffer.readUInt32LE(header) !== LOCAL_SIGNATURE
  ) {
    throw corrupted();
  }
  const start =
    header +
    30 +
    buffer.readUInt16LE(header + 26) +
    buffer.readUInt16LE(header + 28);
  const stop = start + entry.compressedSize;
  if (stop > buffer.length) {
    throw corrupted();
  }
  return buffer.subarray(start, stop);
}

/** Inflates without storing the output, aborting as soon as `budget` bytes are exceeded. */
function inflatedSize(data: Buffer, budget: number): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    const inflate = createInflateRaw();
    let total = 0;
    inflate.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > budget) {
        inflate.destroy();
        reject(
          new ZipGuardError(
            'Le contenu décompressé du fichier dépasse la taille autorisée.',
          ),
        );
      }
    });
    inflate.on('end', () => resolve(total));
    inflate.on('error', () => reject(corrupted()));
    inflate.end(data);
  });
}

/** Entries of an archive already accepted by `assertSafeXlsxArchive`. */
export function readZipDirectory(
  buffer: Buffer,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
): ZipEntry[] {
  return readCentralDirectory(buffer, limits);
}

/** Content of an entry (inflated on the fly). The archive must have been checked first. */
export function openZipEntry(buffer: Buffer, entry: ZipEntry): Readable {
  const data = entryData(buffer, entry);
  if (entry.method === 0) {
    return Readable.from([data]);
  }
  const inflate = createInflateRaw();
  inflate.end(data);
  return inflate;
}

/**
 * Inspects a `.xlsx` archive (a ZIP) before it is parsed: refuses what is not a regular
 * workbook archive and defuses « zip bombs » by really inflating every entry against a size
 * budget (the sizes declared in the headers are not trusted). Returns the entry names.
 */
export async function assertSafeXlsxArchive(
  buffer: Buffer,
  limits: ZipLimits = DEFAULT_ZIP_LIMITS,
): Promise<string[]> {
  if (
    buffer.length < END_MIN_SIZE ||
    buffer.readUInt32LE(0) !== LOCAL_SIGNATURE
  ) {
    throw new ZipGuardError(
      'Le fichier n’est pas un classeur Excel (.xlsx) valide.',
    );
  }
  const entries = readCentralDirectory(buffer, limits);
  const names = new Set(entries.map((entry) => entry.name));
  for (const required of REQUIRED_ENTRIES) {
    if (!names.has(required)) {
      throw new ZipGuardError(
        'Le fichier n’est pas un classeur Excel (.xlsx) valide.',
      );
    }
  }
  let remaining = limits.maxTotalBytes;
  for (const entry of entries) {
    if (
      entry.uncompressedSize > limits.maxEntryBytes ||
      entry.uncompressedSize > remaining
    ) {
      throw new ZipGuardError(
        'Le contenu décompressé du fichier dépasse la taille autorisée.',
      );
    }
    const data = entryData(buffer, entry);
    const budget = Math.min(limits.maxEntryBytes, remaining);
    const actual =
      entry.method === 0 ? data.length : await inflatedSize(data, budget);
    if (actual > budget || actual !== entry.uncompressedSize) {
      throw actual > budget
        ? new ZipGuardError(
            'Le contenu décompressé du fichier dépasse la taille autorisée.',
          )
        : corrupted();
    }
    remaining -= actual;
  }
  return entries.map((entry) => entry.name);
}
