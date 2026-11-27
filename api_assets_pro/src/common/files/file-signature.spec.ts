import { detectFileType } from './file-signature';

describe('detectFileType', () => {
  it('reconnaît les signatures et refuse un type annoncé à tort', () => {
    expect(detectFileType(Buffer.from('%PDF-1.4'))).toBe('pdf');
    expect(detectFileType(Buffer.from([0xff, 0xd8, 0xff, 0x00]))).toBe('jpg');
    expect(
      detectFileType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a])),
    ).toBe('png');
    expect(detectFileType(Buffer.from('pas un pdf'))).toBeNull();
  });

  it('distingue un docx d’un xlsx par les entrées du zip', () => {
    expect(detectFileType(zipWith(['word/document.xml']))).toBe('docx');
    expect(detectFileType(zipWith(['xl/workbook.xml']))).toBe('xlsx');
    expect(detectFileType(zipWith(['word/a.xml', 'xl/b.xml']))).toBeNull();
  });
});

function zipWith(names: string[]): Buffer {
  const parts = names.map((name) => {
    const fileName = Buffer.from(name);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(fileName.length, 26);
    return Buffer.concat([header, fileName]);
  });
  return Buffer.concat(parts);
}
