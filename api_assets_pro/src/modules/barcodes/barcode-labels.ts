import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import bwipjs from 'bwip-js';
import { unprocessable } from '../../common/referentials/http';
import { BarcodeType } from './enums/barcode-type.enum';

/** Une étiquette à imprimer, dans l'ordre demandé par l'utilisateur. */
export interface BarcodeLabel {
  valeur: string;
  type: BarcodeType;
  actif: boolean;
  codeBien: string;
  designation: string;
}

/** Planche A4 : 2 colonnes × 5 rangées, étiquette d'environ 93 × 53 mm. */
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN_X = 28;
const MARGIN_Y = 32;
const GAP_X = 16;
const GAP_Y = 16;
const COLUMNS = 2;
const ROWS = 5;
const LABEL_WIDTH = (PAGE_WIDTH - MARGIN_X * 2 - GAP_X) / COLUMNS;
const LABEL_HEIGHT = (PAGE_HEIGHT - MARGIN_Y * 2 - GAP_Y * (ROWS - 1)) / ROWS;
const PER_PAGE = COLUMNS * ROWS;

const INK = rgb(0.09, 0.12, 0.16);
const MUTED = rgb(0.35, 0.42, 0.49);
const LINE = rgb(0.78, 0.83, 0.88);
const RULE = rgb(0.86, 0.9, 0.93);
const ACCENT = rgb(0.06, 0.42, 0.74);
const DANGER = rgb(0.77, 0.19, 0.29);
const DANGER_WASH = rgb(0.99, 0.93, 0.94);
const CROP = rgb(0.62, 0.68, 0.74);

/** Construit le PDF des étiquettes. L'ordre des lignes est celui du tableau `labels`. */
export async function renderBarcodeLabels(labels: BarcodeLabel[]): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Étiquettes codes-barres');
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  if (labels.length === 0) {
    return Buffer.from(await pdf.save());
  }
  let page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  for (let index = 0; index < labels.length; index += 1) {
    const slot = index % PER_PAGE;
    if (slot === 0 && index > 0) {
      page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    }
    const column = slot % COLUMNS;
    const row = Math.floor(slot / COLUMNS);
    const x = MARGIN_X + column * (LABEL_WIDTH + GAP_X);
    const y = PAGE_HEIGHT - MARGIN_Y - (row + 1) * LABEL_HEIGHT - row * GAP_Y;
    cropMarks(page, x, y, LABEL_WIDTH, LABEL_HEIGHT);
    await drawLabel(pdf, page, labels[index], x, y, regular, bold);
  }

  return Buffer.from(await pdf.save());
}

function cropMarks(page: PDFPage, x: number, y: number, width: number, height: number): void {
  const length = 5;
  const gap = 2;
  const corners = [
    { x: x - gap, y: y + height + gap, hx: -1, hy: 1 },
    { x: x + width + gap, y: y + height + gap, hx: 1, hy: 1 },
    { x: x - gap, y: y - gap, hx: -1, hy: -1 },
    { x: x + width + gap, y: y - gap, hx: 1, hy: -1 },
  ];
  for (const corner of corners) {
    page.drawLine({
      start: { x: corner.x, y: corner.y },
      end: { x: corner.x + corner.hx * length, y: corner.y },
      thickness: 0.4,
      color: CROP,
    });
    page.drawLine({
      start: { x: corner.x, y: corner.y },
      end: { x: corner.x, y: corner.y + corner.hy * length },
      thickness: 0.4,
      color: CROP,
    });
  }
}

async function drawLabel(
  pdf: PDFDocument,
  page: PDFPage,
  label: BarcodeLabel,
  x: number,
  y: number,
  regular: PDFFont,
  bold: PDFFont,
): Promise<void> {
  const accent = label.actif ? ACCENT : DANGER;
  page.drawRectangle({
    x,
    y,
    width: LABEL_WIDTH,
    height: LABEL_HEIGHT,
    borderColor: LINE,
    borderWidth: 0.8,
    color: rgb(1, 1, 1),
  });
  page.drawRectangle({
    x: x + 0.8,
    y: y + 0.8,
    width: 4,
    height: LABEL_HEIGHT - 1.6,
    color: accent,
  });

  if (label.type === BarcodeType.QR) {
    await drawQr(pdf, page, label, x, y, regular, bold);
    return;
  }
  await drawLinear(pdf, page, label, x, y, regular, bold);
}

async function drawLinear(
  pdf: PDFDocument,
  page: PDFPage,
  label: BarcodeLabel,
  x: number,
  y: number,
  regular: PDFFont,
  bold: PDFFont,
): Promise<void> {
  const pad = 10;
  const left = x + 14;
  const right = x + LABEL_WIDTH - pad;
  const inner = right - left;
  const badgeWidth = label.actif ? 0 : badge(page, bold, right, y + LABEL_HEIGHT - pad - 11);
  const titleWidth = inner - (badgeWidth > 0 ? badgeWidth + 8 : 0);
  const titleLines = linesOf(bold, label.designation || label.codeBien, 11, titleWidth, 2);

  let cursor = y + LABEL_HEIGHT - pad - 11;
  for (const [index, line] of titleLines.entries()) {
    const width = index === 0 ? titleWidth : inner;
    page.drawText(index === 0 ? line : fit(bold, line, 11, width), {
      x: left,
      y: cursor,
      size: 11,
      font: bold,
      color: INK,
    });
    cursor -= 13.5;
  }

  if (label.valeur !== label.codeBien) {
    page.drawText(fit(regular, label.codeBien, 8, inner), {
      x: left,
      y: cursor,
      size: 8,
      font: regular,
      color: MUTED,
    });
    cursor -= 11;
  }

  cursor -= 3;
  page.drawLine({
    start: { x: left, y: cursor },
    end: { x: right, y: cursor },
    thickness: 0.5,
    color: RULE,
  });

  const footerHeight = 16;
  page.drawRectangle({
    x: x + 5.2,
    y: y + 0.8,
    width: LABEL_WIDTH - 6,
    height: footerHeight,
    color: rgb(0.965, 0.973, 0.98),
  });
  drawCentered(page, symbolName(label.type), regular, 6.5, left + inner / 2, y + 5.5, MUTED);

  const hriSize = 8.5;
  const hri = fit(bold, label.valeur, hriSize, inner);
  const image = await barcodeImage(pdf, label);
  const areaTop = cursor - 6;
  const areaBottom = y + footerHeight + 6;
  const maxHeight = Math.max(18, areaTop - areaBottom - hriSize - 4);
  const ratio = image.width / image.height;
  let width = inner;
  let height = width / ratio;
  if (height > maxHeight) {
    height = maxHeight;
    width = height * ratio;
  }
  const imageY = areaTop - height;
  page.drawImage(image, {
    x: left + (inner - width) / 2,
    y: imageY,
    width,
    height,
  });
  drawCentered(page, hri, bold, hriSize, left + inner / 2, imageY - hriSize - 3, INK);
}

async function drawQr(
  pdf: PDFDocument,
  page: PDFPage,
  label: BarcodeLabel,
  x: number,
  y: number,
  regular: PDFFont,
  bold: PDFFont,
): Promise<void> {
  const pad = 10;
  const left = x + 14;
  const qrSize = Math.min(LABEL_HEIGHT - pad * 2, 108);
  const qrX = x + LABEL_WIDTH - pad - qrSize;
  const textWidth = qrX - left - 10;
  const image = await barcodeImage(pdf, label);
  page.drawImage(image, {
    x: qrX,
    y: y + (LABEL_HEIGHT - qrSize) / 2,
    width: qrSize,
    height: qrSize,
  });

  let cursor = y + LABEL_HEIGHT - pad - 11;
  for (const line of linesOf(bold, label.designation || label.codeBien, 11, textWidth, 3)) {
    page.drawText(line, { x: left, y: cursor, size: 11, font: bold, color: INK });
    cursor -= 13.5;
  }
  cursor -= 2;
  page.drawText(fit(regular, label.codeBien, 8, textWidth), {
    x: left,
    y: cursor,
    size: 8,
    font: regular,
    color: MUTED,
  });
  cursor -= 12;
  if (label.valeur !== label.codeBien) {
    page.drawText(fit(bold, label.valeur, 8, textWidth), {
      x: left,
      y: cursor,
      size: 8,
      font: bold,
      color: INK,
    });
  }
  page.drawText(symbolName(label.type), {
    x: left,
    y: y + 8,
    size: 6.5,
    font: regular,
    color: MUTED,
  });
  if (!label.actif) {
    const symbolWidth = regular.widthOfTextAtSize(symbolName(label.type), 6.5);
    page.drawText('DÉSACTIVÉ', {
      x: left + symbolWidth + 8,
      y: y + 8,
      size: 6.5,
      font: bold,
      color: DANGER,
    });
  }
}

function badge(page: PDFPage, font: PDFFont, right: number, bottom: number): number {
  const text = 'DÉSACTIVÉ';
  const size = 6;
  const width = font.widthOfTextAtSize(text, size) + 8;
  page.drawRectangle({
    x: right - width,
    y: bottom,
    width,
    height: 11,
    color: DANGER_WASH,
    borderColor: DANGER,
    borderWidth: 0.4,
  });
  page.drawText(text, {
    x: right - width + 4,
    y: bottom + 3,
    size,
    font,
    color: DANGER,
  });
  return width;
}

function drawCentered(
  page: PDFPage,
  text: string,
  font: PDFFont,
  size: number,
  centerX: number,
  y: number,
  color: ReturnType<typeof rgb>,
): void {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: centerX - width / 2, y, size, font, color });
}

async function barcodeImage(pdf: PDFDocument, label: BarcodeLabel): Promise<PDFImage> {
  const bcid =
    label.type === BarcodeType.QR ? 'qrcode' : label.type === BarcodeType.EAN13 ? 'ean13' : 'code128';
  const options =
    bcid === 'qrcode'
      ? { bcid, text: label.valeur, scale: 6, includetext: false as const, paddingwidth: 2, paddingheight: 2 }
      : {
          bcid,
          text: label.valeur,
          scale: 3,
          height: 16,
          includetext: false as const,
          paddingwidth: 8,
          paddingheight: 2,
        };
  let png: Buffer;
  try {
    png = await bwipjs.toBuffer(options);
  } catch {
    throw unprocessable(`Le code « ${label.valeur} » ne peut pas être dessiné.`);
  }
  return pdf.embedPng(png);
}

function symbolName(type: BarcodeType): string {
  if (type === BarcodeType.QR) {
    return 'QR CODE';
  }
  if (type === BarcodeType.EAN13) {
    return 'EAN-13';
  }
  return 'CODE 128';
}

function linesOf(font: PDFFont, value: string, size: number, maxWidth: number, maxLines: number): string[] {
  const words = winAnsi(value).replace(/\s+/g, ' ').trim().split(' ').filter((word) => word.length > 0);
  if (words.length === 0) {
    return [];
  }
  const lines: string[] = [];
  let current = '';
  let overflow = false;
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      current = '';
      if (lines.length === maxLines) {
        overflow = true;
        break;
      }
    }
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word;
    } else {
      lines.push(fit(font, word, size, maxWidth));
      if (lines.length === maxLines) {
        overflow = true;
        current = '';
        break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  } else if (current) {
    overflow = true;
  }
  if (overflow && lines.length > 0) {
    const last = lines.length - 1;
    lines[last] = fit(font, `${lines[last].replace(/\.\.\.$/, '')}...`, size, maxWidth);
  }
  return lines;
}

/** Coupe le texte pour qu'il tienne dans la largeur, en restant dans WinAnsi (Helvetica). */
function fit(font: PDFFont, value: string, size: number, maxWidth: number): string {
  const text = winAnsi(value).replace(/\s+/g, ' ').trim();
  if (font.widthOfTextAtSize(text, size) <= maxWidth) {
    return text;
  }
  const ellipsis = '...';
  let end = text.length;
  while (end > 0 && font.widthOfTextAtSize(`${text.slice(0, end)}${ellipsis}`, size) > maxWidth) {
    end -= 1;
  }
  return `${text.slice(0, Math.max(end, 0))}${ellipsis}`;
}

function winAnsi(value: string): string {
  let result = '';
  for (const char of value.normalize('NFC')) {
    const code = char.codePointAt(0) ?? 0;
    const latin1 = (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff);
    result += latin1 ? char : '?';
  }
  return result;
}
