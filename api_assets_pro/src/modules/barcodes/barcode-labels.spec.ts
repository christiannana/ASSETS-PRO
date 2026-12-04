import { BarcodeType } from './enums/barcode-type.enum';
import { renderBarcodeLabels } from './barcode-labels';

describe('renderBarcodeLabels', () => {
  it('produit un PDF A4 contenant les étiquettes demandées', async () => {
    const pdf = await renderBarcodeLabels([
      {
        valeur: 'SITE-2026-00001',
        type: BarcodeType.CODE128,
        actif: true,
        codeBien: 'SITE-2026-00001',
        designation: 'Fauteuil de bureau',
      },
      {
        valeur: 'SITE-2026-00002-R2',
        type: BarcodeType.QR,
        actif: false,
        codeBien: 'SITE-2026-00002',
        designation: 'Écran 27 pouces',
      },
    ]);

    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
  });
});
