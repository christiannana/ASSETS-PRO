import {
  DepreciationChoice,
  resolveDepreciation,
} from '../../../common/assets/asset-rules';
import { DepreciationMethod } from '../../../common/enums/depreciation-method.enum';
import { ParsedAssetRow, RowError } from './biens-row-parser';

export interface CategoryRef {
  id: string;
  prefixe: string;
  amortissable: boolean;
  mode: DepreciationMethod;
  duree: number | null;
  taux: string | null;
}

export interface PlaceRef {
  id: string;
  siteCode: string;
}

/** Everything the rows refer to, loaded once for the whole file (keys are lowercased). */
export interface ImportReferences {
  categories: ReadonlyMap<string, CategoryRef>;
  places: ReadonlyMap<string, PlaceRef>;
  services: ReadonlyMap<string, string>;
  centresCout: ReadonlyMap<string, string>;
  fournisseurs: ReadonlyMap<string, string>;
  /** Lowercased codes already used by a live asset. */
  existingCodes: ReadonlySet<string>;
  /** Keys (`serialKey`) of the serial numbers already used by a live asset. */
  existingSerials: ReadonlySet<string>;
  defaultCurrency: string;
}

export interface ResolvedAssetRow {
  row: ParsedAssetRow;
  categorieId: string;
  emplacementId: string;
  serviceId: string | null;
  centreCoutId: string | null;
  fournisseurId: string | null;
  devise: string;
  depreciation: DepreciationChoice;
}

const SEPARATOR = '\u0001';

export function placeKey(site: string, zone: string, emplacement: string): string {
  return [site, zone, emplacement]
    .map((part) => part.toLowerCase())
    .join(SEPARATOR);
}

export function serialKey(marque: string | null, numeroSerie: string): string {
  return `${(marque ?? '').toLowerCase()}${SEPARATOR}${numeroSerie.toLowerCase()}`;
}

/**
 * Resolves the codes of the rows against the references and applies the business rules of
 * the asset creation (category defaults, depreciation, duplicates of serial numbers, in the
 * database and inside the file). Pure. Rows are handled in file order.
 */
export function resolveBiensRows(
  rows: readonly ParsedAssetRow[],
  references: ImportReferences,
): { resolved: ResolvedAssetRow[]; errors: RowError[] } {
  const resolved: ResolvedAssetRow[] = [];
  const errors: RowError[] = [];
  const serialsInFile = new Map<string, number>();
  const codesInFile = new Map<string, number>();
  for (const row of rows) {
    const rowErrors: RowError[] = [];
    const fail = (colonne: string, message: string) =>
      rowErrors.push({ ligne: row.ligne, colonne, message });

    const category = references.categories.get(row.categorie.toLowerCase());
    if (!category) {
      fail('categorie', `Catégorie introuvable (code « ${row.categorie} »).`);
    }
    const place = references.places.get(
      placeKey(row.site, row.zone, row.emplacement),
    );
    if (!place) {
      fail(
        'emplacement',
        'Emplacement introuvable : vérifiez la combinaison des codes site, zone et emplacement.',
      );
    }
    const serviceId = lookup(
      references.services,
      row.service,
      'service',
      'Service',
      fail,
    );
    const centreCoutId = lookup(
      references.centresCout,
      row.centreCout,
      'centre_cout',
      'Centre de coûts',
      fail,
    );
    const fournisseurId = lookup(
      references.fournisseurs,
      row.fournisseur,
      'fournisseur',
      'Fournisseur',
      fail,
    );
    const code = row.codeBien.toLowerCase();
    if (references.existingCodes.has(code)) {
      fail('code_bien', 'Ce code est déjà utilisé par un bien existant.');
    }
    const firstCode = codesInFile.get(code);
    if (firstCode !== undefined) {
      fail(
        'code_bien',
        `Ce code est déjà présent à la ligne ${firstCode} du fichier.`,
      );
    }
    let serial: string | null = null;
    if (row.numeroSerie !== null) {
      serial = serialKey(row.marque, row.numeroSerie);
      if (references.existingSerials.has(serial)) {
        fail(
          'numero_serie',
          'Ce numéro de série est déjà utilisé par un bien existant (même marque).',
        );
      }
      const firstLine = serialsInFile.get(serial);
      if (firstLine !== undefined) {
        fail(
          'numero_serie',
          `Ce numéro de série (même marque) est déjà présent à la ligne ${firstLine} du fichier.`,
        );
      }
    }
    if (rowErrors.length > 0 || !category || !place) {
      errors.push(...rowErrors);
      continue;
    }
    if (serial !== null) {
      serialsInFile.set(serial, row.ligne);
    }
    codesInFile.set(code, row.ligne);
    resolved.push({
      row,
      categorieId: category.id,
      emplacementId: place.id,
      serviceId,
      centreCoutId,
      fournisseurId,
      devise: row.devise ?? references.defaultCurrency,
      depreciation: resolveDepreciation(category, {
        mode: row.modeAmortissement ?? undefined,
        duree: row.dureeAmortissementMois ?? undefined,
        taux: row.tauxAmortissement ?? undefined,
        coefficient: row.coefficientDegressif,
      }),
    });
  }
  return { resolved, errors };
}

function lookup(
  map: ReadonlyMap<string, string>,
  code: string | null,
  column: string,
  label: string,
  fail: (colonne: string, message: string) => void,
): string | null {
  if (code === null) {
    return null;
  }
  const id = map.get(code.toLowerCase());
  if (!id) {
    fail(column, `${label} introuvable (code « ${code} »).`);
    return null;
  }
  return id;
}
