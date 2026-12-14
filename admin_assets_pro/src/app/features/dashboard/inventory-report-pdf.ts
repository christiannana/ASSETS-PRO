export interface InventoryReportData {
  scope: string;
  generatedAt: Date;
  total: number;
  header: string[];
  lines: string[][];
  conditions: { label: string; nombre: number }[];
}

const NAVY: [number, number, number] = [6, 36, 63];
const STEEL: [number, number, number] = [45, 90, 130];
const INK: [number, number, number] = [22, 32, 43];
const MUTED: [number, number, number] = [92, 107, 122];

async function logoDataUrl(): Promise<string | null> {
  try {
    const response = await fetch('/brand/logo.png');
    if (!response.ok) {
      return null;
    }
    const blob = await response.blob();
    if (!blob.type.startsWith('image/')) {
      return null;
    }
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Rapport PDF A4 paysage : bandeau, synthèse par état, tableau paginé. Chargé à la demande. */
export async function buildInventoryReportPdf(data: InventoryReportData): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }, logo] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    logoDataUrl(),
  ]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const margin = 12;
  const when = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' }).format(
    data.generatedAt,
  );

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, width, 28, 'F');
  doc.setFillColor(...STEEL);
  doc.rect(0, 28, width, 1.2, 'F');
  let textX = margin;
  if (logo) {
    doc.addImage(logo, 'PNG', margin, 4, 20, 20);
    textX = margin + 26;
  }
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Rapport des inventaires', textX, 14);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(200, 215, 230);
  doc.text(`ASSETS PRO · ${data.scope}`, textX, 21);
  doc.text(`Édité le ${when}`, width - margin, 14, { align: 'right' });

  // Cartes de synthèse
  const cards = [{ label: 'Relevés', nombre: data.lines.length }, ...data.conditions];
  const gap = 4;
  const cardWidth = (width - margin * 2 - gap * (cards.length - 1)) / cards.length;
  cards.forEach((card, index) => {
    const x = margin + index * (cardWidth + gap);
    doc.setFillColor(238, 242, 246);
    doc.roundedRect(x, 36, cardWidth, 16, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...NAVY);
    doc.text(String(card.nombre), x + 4, 45);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(card.label, x + 4, 50);
  });
  if (data.total > data.lines.length) {
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(
      `Extrait des ${data.lines.length} relevés les plus récents sur ${data.total}.`,
      margin,
      57,
    );
  }

  autoTable(doc, {
    head: [data.header],
    body: data.lines,
    startY: 60,
    margin: { left: margin, right: margin, bottom: 14 },
    theme: 'striped',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, textColor: INK, overflow: 'linebreak' },
    headStyles: { fillColor: STEEL, textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [244, 247, 251] },
    columnStyles: {
      0: { cellWidth: 30 },
      1: { cellWidth: 28, fontStyle: 'bold' },
      3: { cellWidth: 26 },
    },
  });

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    doc.setDrawColor(213, 222, 232);
    doc.line(margin, height - 10, width - margin, height - 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text('ASSETS PRO · Rapport des inventaires · Confidentiel', margin, height - 5.5);
    doc.text(`Page ${page} / ${pages}`, width - margin, height - 5.5, { align: 'right' });
  }
  return doc.output('blob');
}
