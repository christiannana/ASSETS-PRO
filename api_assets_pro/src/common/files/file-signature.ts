export type RecognizedFile = 'pdf' | 'jpg' | 'png' | 'docx' | 'xlsx';

const MIME: Record<RecognizedFile, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

export function mimeOf(kind: RecognizedFile): string {
  return MIME[kind];
}

/** Identifies a file from its bytes, including the OOXML entry inside a zip. */
export function detectFileType(buffer: Buffer): RecognizedFile | null {
  if (
    buffer.length >= 4 &&
    buffer.subarray(0, 4).toString('ascii') === '%PDF'
  ) {
    return 'pdf';
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'jpg';
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b) {
    const names = zipEntryNames(buffer);
    const word = names.some((name) => name.startsWith('word/'));
    const sheet = names.some((name) => name.startsWith('xl/'));
    if (word && !sheet) {
      return 'docx';
    }
    if (sheet && !word) {
      return 'xlsx';
    }
  }
  return null;
}

function zipEntryNames(buffer: Buffer): string[] {
  const names: string[] = [];
  let offset = 0;
  while (offset + 30 <= buffer.length && names.length < 80) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      break;
    }
    const compressed = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const start = offset + 30;
    names.push(buffer.toString('utf8', start, start + nameLength));
    offset = start + nameLength + extraLength + compressed;
  }
  return names;
}
