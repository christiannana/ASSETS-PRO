import * as ExcelJS from 'exceljs';
import { deflateRawSync } from 'node:zlib';
import {
  assertSafeXlsxArchive,
  DEFAULT_ZIP_LIMITS,
  ZipGuardError,
} from './zip-guard';

interface TestEntry {
  name: string;
  /** Stored bytes. */
  data: Buffer;
  method: 0 | 8;
  /** Size written in the headers (a bomb lies about it). */
  declaredSize: number;
}

function deflated(name: string, content: Buffer, declared?: number): TestEntry {
  return {
    name,
    data: deflateRawSync(content),
    method: 8,
    declaredSize: declared ?? content.length,
  };
}

/** Minimal ZIP writer (no CRC check on the reader side). */
function buildZip(entries: TestEntry[]): Buffer {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(entry.method, 8);
    local.writeUInt32LE(entry.data.length, 18);
    local.writeUInt32LE(entry.declaredSize, 22);
    local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, entry.data);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(20, 6);
    header.writeUInt16LE(entry.method, 10);
    header.writeUInt32LE(entry.data.length, 20);
    header.writeUInt32LE(entry.declaredSize, 24);
    header.writeUInt16LE(name.length, 28);
    header.writeUInt32LE(offset, 42);
    central.push(header, name);
    offset += local.length + name.length + entry.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, directory, end]);
}

const SMALL = {
  maxEntries: 20,
  maxEntryBytes: 1024 * 1024,
  maxTotalBytes: 2 * 1024 * 1024,
};
const MIB = 1024 * 1024;

function workbookEntries(): TestEntry[] {
  return [
    deflated('[Content_Types].xml', Buffer.from('<Types/>')),
    deflated('xl/workbook.xml', Buffer.from('<workbook/>')),
  ];
}

describe('assertSafeXlsxArchive', () => {
  it('accepte un vrai classeur Excel', async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet('Biens').addRow(['a', 'b']);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const names = await assertSafeXlsxArchive(buffer, DEFAULT_ZIP_LIMITS);
    expect(names).toEqual(
      expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml']),
    );
  });

  it('refuse ce qui n’est pas une archive ZIP', async () => {
    await expect(
      assertSafeXlsxArchive(Buffer.from('ceci n’est pas un classeur Excel !!')),
    ).rejects.toThrow(ZipGuardError);
    await expect(assertSafeXlsxArchive(Buffer.alloc(0))).rejects.toThrow(
      ZipGuardError,
    );
  });

  it('refuse un ZIP qui n’est pas un classeur (éléments obligatoires absents)', async () => {
    const zip = buildZip([deflated('readme.txt', Buffer.from('bonjour'))]);
    await expect(assertSafeXlsxArchive(zip, SMALL)).rejects.toThrow(
      /classeur Excel/,
    );
  });

  it('refuse une archive tronquée', async () => {
    const zip = buildZip(workbookEntries());
    await expect(
      assertSafeXlsxArchive(zip.subarray(0, zip.length - 30), SMALL),
    ).rejects.toThrow(ZipGuardError);
  });

  it('refuse une archive dont la taille décompressée déclarée est excessive', async () => {
    const zip = buildZip([
      ...workbookEntries(),
      deflated('xl/worksheets/sheet1.xml', Buffer.alloc(5 * MIB)),
    ]);
    await expect(assertSafeXlsxArchive(zip, SMALL)).rejects.toThrow(
      /taille autorisée/,
    );
  });

  it('refuse une « bombe » qui ment sur sa taille décompressée', async () => {
    const zip = buildZip([
      ...workbookEntries(),
      deflated('xl/worksheets/sheet1.xml', Buffer.alloc(8 * MIB), 10),
    ]);
    await expect(assertSafeXlsxArchive(zip, SMALL)).rejects.toThrow(
      /taille autorisée/,
    );
  });

  it('refuse une archive dont le cumul décompressé dépasse le budget', async () => {
    const zip = buildZip([
      ...workbookEntries(),
      deflated('xl/a.xml', Buffer.alloc(900 * 1024)),
      deflated('xl/b.xml', Buffer.alloc(900 * 1024)),
      deflated('xl/c.xml', Buffer.alloc(900 * 1024)),
    ]);
    await expect(assertSafeXlsxArchive(zip, SMALL)).rejects.toThrow(
      /taille autorisée/,
    );
  });

  it('refuse trop d’éléments internes et les chemins suspects', async () => {
    const many = buildZip([
      ...workbookEntries(),
      ...Array.from({ length: 30 }, (_, index) =>
        deflated(`xl/part${index}.xml`, Buffer.from('<a/>')),
      ),
    ]);
    await expect(assertSafeXlsxArchive(many, SMALL)).rejects.toThrow(
      /éléments internes/,
    );
    const traversal = buildZip([
      ...workbookEntries(),
      deflated('../evil.xml', Buffer.from('<a/>')),
    ]);
    await expect(assertSafeXlsxArchive(traversal, SMALL)).rejects.toThrow(
      /chemin interne/,
    );
  });

  it('refuse une méthode de compression inconnue ou un contenu corrompu', async () => {
    const corrupted: TestEntry = {
      name: 'xl/worksheets/sheet1.xml',
      data: Buffer.from('ceci n’est pas du deflate valide'),
      method: 8,
      declaredSize: 100,
    };
    await expect(
      assertSafeXlsxArchive(buildZip([...workbookEntries(), corrupted]), SMALL),
    ).rejects.toThrow(/corrompue/);
  });
});
