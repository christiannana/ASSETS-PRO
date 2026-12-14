import { RawCell } from '../xlsx/cell-values';
import { normalizeHeader } from './biens-columns';
import { CellsByColumn, parseBiensRow } from './biens-row-parser';

const text = (value: string): RawCell => ({ kind: 'text', value });
const num = (value: number): RawCell => ({ kind: 'number', value });
const day = (value: string): RawCell => ({ kind: 'date', value });

const TODAY = '2026-06-15';

function valid(extra: CellsByColumn = {}): CellsByColumn {
  return {
    designation: text('Ordinateur portable'),
    code_bien: text('khb-bat-0001'),
    categorie: text('INFO'),
    site: text('SIEGE'),
    zone: text('ETAGE-1'),
    emplacement: text('BUREAU-12'),
    date_acquisition: day('2025-03-15'),
    valeur_acquisition: num(850000),
    ...extra,
  };
}

describe('parseBiensRow', () => {
  it('accepte une ligne minimale et applique les valeurs par défaut', () => {
    const { row, errors } = parseBiensRow(2, valid(), TODAY);
    expect(errors).toEqual([]);
    expect(row).toMatchObject({
      ligne: 2,
      designation: 'Ordinateur portable',
      codeBien: 'KHB-BAT-0001',
      dateAcquisition: '2025-03-15',
      valeurAcquisition: '850000.00',
      valeurResiduelle: '0.00',
      etat: 'BON',
      statut: 'EN_STOCK',
      devise: null,
      modeAmortissement: null,
      tauxAmortissement: null,
    });
  });

  it('signale chaque champ obligatoire manquant avec sa colonne', () => {
    const { row, errors } = parseBiensRow(5, {}, TODAY);
    expect(row).toBeNull();
    expect(errors.map((error) => error.colonne)).toEqual([
      'designation',
      'code_bien',
      'categorie',
      'site',
      'zone',
      'emplacement',
      'date_acquisition',
      'valeur_acquisition',
    ]);
    expect(errors.every((error) => error.ligne === 5)).toBe(true);
    expect(errors[0].message).toBe('Champ obligatoire.');
  });

  it('accepte les listes de valeurs sans tenir compte de la casse ni des accents', () => {
    const { row, errors } = parseBiensRow(
      2,
      valid({
        etat: text('neuf'),
        statut: text('En service'),
        mode_amortissement: text('Linéaire'),
      }),
      TODAY,
    );
    expect(errors).toEqual([]);
    expect(row).toMatchObject({
      etat: 'NEUF',
      statut: 'EN_SERVICE',
      modeAmortissement: 'LINEAIRE',
    });
  });

  it('refuse un état, un statut terminal ou un mode inconnus', () => {
    const { errors } = parseBiensRow(
      2,
      valid({
        etat: text('CASSE'),
        statut: text('CEDE'),
        mode_amortissement: text('PROGRESSIF'),
      }),
      TODAY,
    );
    expect(errors.map((error) => error.colonne)).toEqual([
      'etat',
      'statut',
      'mode_amortissement',
    ]);
    expect(errors[1].message).toBe(
      'À la création, le statut doit être EN_STOCK ou EN_SERVICE.',
    );
  });

  it('lit les dates en AAAA-MM-JJ, JJ/MM/AAAA ou cellule date, et refuse le reste', () => {
    const iso = parseBiensRow(
      2,
      valid({ date_acquisition: text('2025-01-31') }),
      TODAY,
    );
    const french = parseBiensRow(
      2,
      valid({ date_acquisition: text('5/3/2025') }),
      TODAY,
    );
    expect(iso.row?.dateAcquisition).toBe('2025-01-31');
    expect(french.row?.dateAcquisition).toBe('2025-03-05');
    for (const bad of [text('31/02/2025'), text('hier'), num(45000)]) {
      const result = parseBiensRow(2, valid({ date_acquisition: bad }), TODAY);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].colonne).toBe('date_acquisition');
    }
  });

  it('applique les règles de dates du bien', () => {
    const { errors } = parseBiensRow(
      2,
      valid({
        date_acquisition: day('2026-07-01'),
        date_mise_en_service: day('2026-06-01'),
        garantie_fin: day('2026-06-02'),
      }),
      TODAY,
    );
    expect(errors.map((error) => [error.colonne, error.message])).toEqual([
      [
        'date_acquisition',
        'La date d’acquisition ne peut pas être dans le futur.',
      ],
      [
        'date_mise_en_service',
        'La mise en service ne peut pas précéder l’acquisition.',
      ],
      [
        'garantie_fin',
        'La fin de garantie ne peut pas précéder l’acquisition.',
      ],
    ]);
  });

  it('lit les montants (nombre ou texte avec virgule) en exactitude décimale', () => {
    const cases: [RawCell, string][] = [
      [num(10.5), '10.50'],
      [text('1 250,75'), '1250.75'],
      [text('1\u00A0250.5'), '1250.50'],
      [text('9999999999999.99'), '9999999999999.99'],
      [num(0), '0.00'],
    ];
    for (const [cell, expected] of cases) {
      const { row, errors } = parseBiensRow(
        2,
        valid({ valeur_acquisition: cell }),
        TODAY,
      );
      expect(errors).toEqual([]);
      expect(row?.valeurAcquisition).toBe(expected);
    }
  });

  it('refuse un montant négatif, à trois décimales, trop grand ou illisible', () => {
    for (const bad of [
      num(-1),
      num(10.555),
      text('12,345'),
      text('-5'),
      text('abc'),
      text('10000000000000'),
      { kind: 'boolean', value: true } as RawCell,
      { kind: 'error', message: 'cellule en erreur (#N/A)' } as RawCell,
    ]) {
      const { errors } = parseBiensRow(
        2,
        valid({ valeur_acquisition: bad }),
        TODAY,
      );
      expect(errors).toHaveLength(1);
      expect(errors[0].colonne).toBe('valeur_acquisition');
    }
  });

  it('refuse une valeur résiduelle supérieure à la valeur d’acquisition', () => {
    const { errors } = parseBiensRow(
      2,
      valid({ valeur_residuelle: num(900000) }),
      TODAY,
    );
    expect(errors).toEqual([
      {
        ligne: 2,
        colonne: 'valeur_residuelle',
        message:
          'La valeur résiduelle ne peut pas dépasser la valeur d’acquisition.',
      },
    ]);
  });

  it('valide l’amortissement : durée, taux, coefficient', () => {
    const ok = parseBiensRow(
      2,
      valid({
        duree_amortissement_mois: num(36),
        taux_amortissement: text('33,3333'),
        coefficient_degressif: num(1.75),
      }),
      TODAY,
    );
    expect(ok.errors).toEqual([]);
    expect(ok.row).toMatchObject({
      dureeAmortissementMois: 36,
      tauxAmortissement: '33.3333',
      coefficientDegressif: '1.75',
    });
    const bad = parseBiensRow(
      2,
      valid({
        duree_amortissement_mois: num(0),
        taux_amortissement: num(101),
        coefficient_degressif: num(0),
      }),
      TODAY,
    );
    expect(bad.errors.map((error) => error.colonne)).toEqual([
      'duree_amortissement_mois',
      'taux_amortissement',
      'coefficient_degressif',
    ]);
    expect(
      parseBiensRow(2, valid({ duree_amortissement_mois: num(12.5) }), TODAY)
        .errors,
    ).toHaveLength(1);
    expect(
      parseBiensRow(2, valid({ duree_amortissement_mois: num(1201) }), TODAY)
        .errors,
    ).toHaveLength(1);
  });

  it('contrôle la devise et les longueurs maximales', () => {
    expect(
      parseBiensRow(2, valid({ devise: text('eur') }), TODAY).row?.devise,
    ).toBe('EUR');
    expect(
      parseBiensRow(2, valid({ devise: text('EURO') }), TODAY).errors[0]
        .colonne,
    ).toBe('devise');
    const long = parseBiensRow(
      2,
      valid({
        designation: text('x'.repeat(256)),
        marque: text('m'.repeat(101)),
      }),
      TODAY,
    );
    expect(long.errors.map((error) => error.colonne)).toEqual([
      'designation',
      'marque',
    ]);
  });

  it('accepte un code numérique comme texte et replie les retours à la ligne', () => {
    const { row, errors } = parseBiensRow(
      2,
      valid({
        numero_serie: num(123456),
        designation: text('Ligne 1\nLigne 2'),
      }),
      TODAY,
    );
    expect(errors).toEqual([]);
    expect(row?.numeroSerie).toBe('123456');
    expect(row?.designation).toBe('Ligne 1 Ligne 2');
  });

  it('cumule toutes les erreurs d’une même ligne', () => {
    const { errors } = parseBiensRow(
      9,
      valid({
        designation: undefined,
        valeur_acquisition: num(-5),
        etat: text('?'),
      }),
      TODAY,
    );
    expect(errors.map((error) => error.colonne)).toEqual([
      'designation',
      'valeur_acquisition',
      'etat',
    ]);
  });
});

describe('normalizeHeader', () => {
  it('ignore la casse, les accents, les séparateurs et l’astérisque final', () => {
    expect(normalizeHeader('  Date Acquisition *')).toBe('date_acquisition');
    expect(normalizeHeader('numéro-série')).toBe('numero_serie');
    expect(normalizeHeader('DESIGNATION')).toBe('designation');
  });
});
