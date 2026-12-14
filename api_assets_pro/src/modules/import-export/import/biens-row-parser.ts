import Decimal from 'decimal.js';
import {
  ASSET_CODE_MESSAGE,
  ASSET_CODE_PATTERN,
  normalizeAssetCode,
} from '../../../common/assets/codes';
import {
  creationStatusAllowed,
  isIsoDate,
  todayUtc,
} from '../../../common/assets/asset-rules';
import { MoneyError, parseMoney } from '../../../common/assets/money';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { AssetCondition, AssetStatus } from '../../assets/enums/asset.enums';
import { RawCell } from '../xlsx/cell-values';
import { BIENS_COLUMNS, BiensColumn } from './biens-columns';

export interface RowError {
  ligne: number;
  colonne: string;
  message: string;
}

/** A row whose syntax is valid: references are still codes, not yet resolved. */
export interface ParsedAssetRow {
  ligne: number;
  designation: string;
  categorie: string;
  site: string;
  zone: string;
  emplacement: string;
  dateAcquisition: string;
  valeurAcquisition: string;
  etat: AssetCondition;
  statut: AssetStatus;
  devise: string | null;
  valeurResiduelle: string;
  service: string | null;
  centreCout: string | null;
  fournisseur: string | null;
  marque: string | null;
  modele: string | null;
  numeroSerie: string | null;
  codeBien: string;
  numeroFacture: string | null;
  numeroBonCommande: string | null;
  dateMiseEnService: string | null;
  garantieFin: string | null;
  modeAmortissement: DepreciationMethod | null;
  dureeAmortissementMois: number | null;
  tauxAmortissement: string | null;
  coefficientDegressif: string | null;
  description: string | null;
  urlPhoto: string | null;
}

export type CellsByColumn = Readonly<Record<string, RawCell | undefined>>;

const MAX_AMOUNT = new Decimal('9999999999999.99');
const MAX_DURATION_MONTHS = 1200;
const DAY_MONTH_YEAR = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const MONEY_TEXT = /^\d+(\.\d{1,2})?$/;
const DECIMAL_TEXT = /^\d+(\.\d+)?$/;
const INTEGER_TEXT = /^\d+$/;

function columnOf(key: string): BiensColumn {
  const column = BIENS_COLUMNS.find((candidate) => candidate.key === key);
  if (!column) {
    throw new Error(`Colonne inconnue : ${key}`);
  }
  return column;
}

/** Strips accents/case and uses `_` so that « En service » matches EN_SERVICE. */
function enumToken(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim()
    .replace(/[\s-]+/g, '_');
}

class RowReader {
  readonly errors: RowError[] = [];

  constructor(
    private readonly ligne: number,
    private readonly cells: CellsByColumn,
  ) {}

  fail(colonne: string, message: string): void {
    this.errors.push({ ligne: this.ligne, colonne, message });
  }

  private cell(key: string): RawCell {
    return this.cells[key] ?? { kind: 'empty' };
  }

  /** Returns the cell, or null when it is empty (an error is added if it is required). */
  private present(key: string): RawCell | null {
    const cell = this.cell(key);
    if (cell.kind === 'error') {
      this.fail(key, `Cellule illisible : ${cell.message}.`);
      return null;
    }
    if (cell.kind === 'empty') {
      if (columnOf(key).required) {
        this.fail(key, 'Champ obligatoire.');
      }
      return null;
    }
    return cell;
  }

  text(key: string): string | null {
    const cell = this.present(key);
    if (!cell) {
      return null;
    }
    let value: string;
    if (cell.kind === 'text') {
      value = cell.value;
    } else if (cell.kind === 'number') {
      value = String(cell.value);
    } else {
      this.fail(key, 'Un texte est attendu.');
      return null;
    }
    const column = columnOf(key);
    if (column.kind !== 'longText') {
      value = value.replace(/\s*[\r\n\t]+\s*/g, ' ');
    }
    const maxLength = column.maxLength;
    if (maxLength !== undefined && value.length > maxLength) {
      this.fail(key, `Au plus ${maxLength} caractères sont acceptés.`);
      return null;
    }
    return value;
  }

  date(key: string): string | null {
    const cell = this.present(key);
    if (!cell) {
      return null;
    }
    let value: string | null = null;
    if (cell.kind === 'date') {
      value = cell.value;
    } else if (cell.kind === 'text') {
      const match = DAY_MONTH_YEAR.exec(cell.value);
      value = match
        ? `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`
        : cell.value;
    }
    if (value === null || !isIsoDate(value)) {
      this.fail(
        key,
        'La date doit avoir le format AAAA-MM-JJ ou JJ/MM/AAAA (ou être une cellule de type date).',
      );
      return null;
    }
    return value;
  }

  money(key: string): string | null {
    const cell = this.present(key);
    if (!cell) {
      return null;
    }
    try {
      if (cell.kind === 'number') {
        return parseMoney(cell.value, key);
      }
      if (cell.kind === 'text') {
        const normalized = cell.value
          .replace(/[\s\u00A0\u202F]/g, '')
          .replace(',', '.');
        if (!MONEY_TEXT.test(normalized)) {
          this.fail(
            key,
            'Le montant doit être un nombre positif avec au plus deux décimales.',
          );
          return null;
        }
        const amount = new Decimal(normalized);
        if (amount.greaterThan(MAX_AMOUNT)) {
          throw new MoneyError(
            'Le montant doit être compris entre 0 et 9 999 999 999 999,99.',
          );
        }
        return amount.toFixed(2);
      }
    } catch (error) {
      if (error instanceof MoneyError) {
        this.fail(key, error.message.replace(`« ${key} » `, ''));
        return null;
      }
      throw error;
    }
    this.fail(key, 'Le montant doit être un nombre.');
    return null;
  }

  integer(key: string, min: number, max: number): number | null {
    const cell = this.present(key);
    if (!cell) {
      return null;
    }
    let value: number | null = null;
    if (cell.kind === 'number' && Number.isInteger(cell.value)) {
      value = cell.value;
    } else if (cell.kind === 'text' && INTEGER_TEXT.test(cell.value)) {
      value = Number(cell.value);
    }
    if (value === null || value < min || value > max) {
      this.fail(key, `Un entier compris entre ${min} et ${max} est attendu.`);
      return null;
    }
    return value;
  }

  decimal(key: string): Decimal | null {
    const cell = this.present(key);
    if (!cell) {
      return null;
    }
    if (cell.kind === 'number' && cell.value >= 0) {
      return new Decimal(cell.value);
    }
    if (cell.kind === 'text') {
      const normalized = cell.value.replace(/\s/g, '').replace(',', '.');
      if (DECIMAL_TEXT.test(normalized)) {
        return new Decimal(normalized);
      }
    }
    this.fail(key, 'Un nombre positif ou nul est attendu.');
    return null;
  }

  enumeration<T extends string>(
    key: string,
    values: readonly T[],
    fallback: T | null,
  ): T | null {
    const cell = this.present(key);
    if (!cell) {
      return fallback;
    }
    if (cell.kind === 'text') {
      const token = enumToken(cell.value);
      const found = values.find((value) => value === token);
      if (found) {
        return found;
      }
    }
    this.fail(key, `Valeur attendue : ${values.join(', ')}.`);
    return fallback;
  }
}

function readAssetCode(reader: RowReader): string | null {
  const value = reader.text('code_bien');
  if (value === null) {
    return null;
  }
  const code = normalizeAssetCode(value);
  if (code === '') {
    reader.fail('code_bien', 'Champ obligatoire.');
    return null;
  }
  if (!ASSET_CODE_PATTERN.test(code)) {
    reader.fail('code_bien', ASSET_CODE_MESSAGE);
    return null;
  }
  return code;
}

/**
 * Validates the syntax of one row (required fields, types, ranges, lists of values,
 * consistency between the dates and the amounts). Pure: no database access. Returns every
 * error found on the row; the parsed row is null when there is at least one.
 */
export function parseBiensRow(
  ligne: number,
  cells: CellsByColumn,
  today: string = todayUtc(),
): { row: ParsedAssetRow | null; errors: RowError[] } {
  const reader = new RowReader(ligne, cells);
  const designation = reader.text('designation');
  const codeBien = readAssetCode(reader);
  const categorie = reader.text('categorie');
  const site = reader.text('site');
  const zone = reader.text('zone');
  const emplacement = reader.text('emplacement');
  const dateAcquisition = reader.date('date_acquisition');
  const valeurAcquisition = reader.money('valeur_acquisition');
  const etat = reader.enumeration<AssetCondition>(
    'etat',
    Object.values(AssetCondition),
    AssetCondition.BON,
  );
  const statut = reader.enumeration<AssetStatus>(
    'statut',
    Object.values(AssetStatus),
    AssetStatus.EN_STOCK,
  );
  if (statut && !creationStatusAllowed(statut)) {
    reader.fail(
      'statut',
      'À la création, le statut doit être EN_STOCK ou EN_SERVICE.',
    );
  }
  const deviseText = reader.text('devise');
  let devise: string | null = null;
  if (deviseText !== null) {
    devise = deviseText.toUpperCase();
    if (!/^[A-Z]{3}$/.test(devise)) {
      reader.fail('devise', 'La devise doit comporter 3 lettres.');
      devise = null;
    }
  }
  const valeurResiduelle = reader.money('valeur_residuelle');
  const service = reader.text('service');
  const centreCout = reader.text('centre_cout');
  const fournisseur = reader.text('fournisseur');
  const marque = reader.text('marque');
  const modele = reader.text('modele');
  const numeroSerie = reader.text('numero_serie');
  const numeroFacture = reader.text('numero_facture');
  const numeroBonCommande = reader.text('numero_bon_commande');
  const dateMiseEnService = reader.date('date_mise_en_service');
  const garantieFin = reader.date('garantie_fin');
  const modeAmortissement = reader.enumeration<DepreciationMethod>(
    'mode_amortissement',
    Object.values(DepreciationMethod),
    null,
  );
  const dureeAmortissementMois = reader.integer(
    'duree_amortissement_mois',
    1,
    MAX_DURATION_MONTHS,
  );
  const taux = reader.decimal('taux_amortissement');
  if (taux && taux.greaterThan(100)) {
    reader.fail(
      'taux_amortissement',
      'Le taux doit être compris entre 0 et 100.',
    );
  }
  const coefficient = reader.decimal('coefficient_degressif');
  if (coefficient && (coefficient.lte(0) || coefficient.gte(100))) {
    reader.fail(
      'coefficient_degressif',
      'Le coefficient doit être supérieur à 0 et inférieur à 100.',
    );
  }
  const description = reader.text('description');
  const urlPhoto = reader.text('url_photo');
  if (urlPhoto && !/^https?:\/\/\S+$/i.test(urlPhoto)) {
    reader.fail('url_photo', 'L’URL de la photo doit commencer par http:// ou https://.');
  }

  if (dateAcquisition) {
    if (dateAcquisition > today) {
      reader.fail(
        'date_acquisition',
        'La date d’acquisition ne peut pas être dans le futur.',
      );
    }
    if (dateMiseEnService && dateMiseEnService < dateAcquisition) {
      reader.fail(
        'date_mise_en_service',
        'La mise en service ne peut pas précéder l’acquisition.',
      );
    }
    if (garantieFin && garantieFin < dateAcquisition) {
      reader.fail(
        'garantie_fin',
        'La fin de garantie ne peut pas précéder l’acquisition.',
      );
    }
  }
  if (
    valeurAcquisition &&
    valeurResiduelle &&
    new Decimal(valeurResiduelle).greaterThan(valeurAcquisition)
  ) {
    reader.fail(
      'valeur_residuelle',
      'La valeur résiduelle ne peut pas dépasser la valeur d’acquisition.',
    );
  }

  if (
    reader.errors.length > 0 ||
    designation === null ||
    codeBien === null ||
    categorie === null ||
    site === null ||
    zone === null ||
    emplacement === null ||
    dateAcquisition === null ||
    valeurAcquisition === null ||
    etat === null ||
    statut === null
  ) {
    return { row: null, errors: reader.errors };
  }
  return {
    row: {
      ligne,
      designation,
      codeBien,
      categorie,
      site,
      zone,
      emplacement,
      dateAcquisition,
      valeurAcquisition,
      etat,
      statut,
      devise,
      valeurResiduelle: valeurResiduelle ?? '0.00',
      service,
      centreCout,
      fournisseur,
      marque,
      modele,
      numeroSerie,
      numeroFacture,
      numeroBonCommande,
      dateMiseEnService,
      garantieFin,
      modeAmortissement,
      dureeAmortissementMois,
      tauxAmortissement: taux ? taux.toFixed(4) : null,
      coefficientDegressif: coefficient ? coefficient.toFixed(2) : null,
      description,
      urlPhoto,
    },
    errors: [],
  };
}
