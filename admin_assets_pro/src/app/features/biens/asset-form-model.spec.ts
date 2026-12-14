import { Asset } from '../../core/api/models/assets';
import { createPayload, emptyAssetModel, isEmptyUpdate, modelFromAsset, updatePayload } from './asset-form-model';

const asset = (patch: Partial<Asset> = {}): Asset => ({
  id: 'b1',
  version: 3,
  codeBien: 'INF-SIEGE-2026-0001',
  designation: 'Portable',
  description: null,
  urlPhoto: null,
  categorieId: 'c1',
  emplacementId: 'e1',
  serviceId: null,
  centreCoutId: null,
  responsableId: null,
  bienParentId: null,
  etat: 'BON',
  statut: 'EN_STOCK',
  marque: 'Dell',
  modele: null,
  numeroSerie: null,
  fournisseurId: null,
  dateAcquisition: '2026-01-15',
  dateMiseEnService: null,
  valeurAcquisition: 850000,
  valeurResiduelle: 0,
  devise: 'XAF',
  modeAmortissement: 'LINEAIRE',
  dureeAmortissementMois: 36,
  tauxAmortissement: '33.3300',
  coefficientDegressif: null,
  garantieFin: null,
  dateSortie: null,
  motifSortie: null,
  valeurCession: null,
  attributsSpecifiques: null,
  categorie: { id: 'c1', libelle: 'Informatique' },
  famille: { libelle: 'Matériel', nature: 'MATERIEL_INFORMATIQUE' },
  createdAt: '2026-01-15T08:00:00Z',
  updatedAt: '2026-01-15T08:00:00Z',
  codeBarreActif: null,
  ...patch,
});

describe('createPayload', () => {
  it('n’envoie que ce qui est renseigné et laisse la catégorie fournir l’amortissement', () => {
    const payload = createPayload({
      ...emptyAssetModel(),
      designation: '  Portable  ',
      codeBien: ' inf-1 ',
      categorieId: 'c1',
      emplacementId: 'e1',
      dateAcquisition: new Date(2026, 0, 15),
      valeurAcquisition: '850 000,50',
    });
    expect(payload).toEqual({
      codeBien: 'INF-1',
      designation: 'Portable',
      categorieId: 'c1',
      emplacementId: 'e1',
      dateAcquisition: '2026-01-15',
      valeurAcquisition: 850000.5,
      etat: 'BON',
      statut: 'EN_STOCK',
    });
  });

  it('envoie l’amortissement saisi, la devise en majuscules et les liens choisis', () => {
    const payload = createPayload({
      ...emptyAssetModel(),
      designation: 'Camion',
      codeBien: 'cam-2',
      categorieId: 'c2',
      emplacementId: 'e2',
      dateAcquisition: new Date(2026, 5, 1),
      valeurAcquisition: '1000',
      devise: 'eur',
      serviceId: 's1',
      modeAmortissement: 'DEGRESSIF',
      dureeAmortissementMois: '60',
      tauxAmortissement: '20',
      coefficientDegressif: '1,75',
      numeroFacture: ' F-12 ',
    });
    expect(payload['codeBien']).toBe('CAM-2');
    expect(payload['devise']).toBe('EUR');
    expect(payload['serviceId']).toBe('s1');
    expect(payload['modeAmortissement']).toBe('DEGRESSIF');
    expect(payload['dureeAmortissementMois']).toBe(60);
    expect(payload['tauxAmortissement']).toBe(20);
    expect(payload['coefficientDegressif']).toBe(1.75);
    expect(payload['numeroFacture']).toBe('F-12');
  });
});

describe('modelFromAsset', () => {
  it('remet la date en date locale sans décalage et le taux sans zéros inutiles', () => {
    const model = modelFromAsset(asset());
    expect(model.dateAcquisition?.getFullYear()).toBe(2026);
    expect(model.dateAcquisition?.getMonth()).toBe(0);
    expect(model.dateAcquisition?.getDate()).toBe(15);
    expect(model.tauxAmortissement).toBe('33,33');
    expect(model.valeurAcquisition).toBe('850000');
  });
});

describe('updatePayload', () => {
  it('ne contient que la version quand rien n’a changé', () => {
    const original = asset();
    const payload = updatePayload(original, modelFromAsset(original), false);
    expect(payload).toEqual({ version: 3 });
    expect(isEmptyUpdate(payload)).toBe(true);
  });

  it('n’envoie que les champs modifiés, avec la version', () => {
    const original = asset();
    const model = { ...modelFromAsset(original), designation: 'Portable 15"', etat: 'USAGE' as const, serviceId: 's1' };
    expect(updatePayload(original, model, false)).toEqual({
      version: 3,
      designation: 'Portable 15"',
      etat: 'USAGE',
      serviceId: 's1',
    });
  });

  it('vide un lien en envoyant null', () => {
    const original = asset({ serviceId: 's1' });
    const model = { ...modelFromAsset(original), serviceId: '' };
    expect(updatePayload(original, model, false)).toEqual({ version: 3, serviceId: null });
  });

  it('envoie les champs d’amortissement changés tant qu’ils ne sont pas verrouillés', () => {
    const original = asset();
    const model = { ...modelFromAsset(original), valeurAcquisition: '900000', dureeAmortissementMois: '48' };
    expect(updatePayload(original, model, false)).toEqual({
      version: 3,
      valeurAcquisition: 900000,
      dureeAmortissementMois: 48,
    });
  });

  it('n’envoie jamais l’amortissement une fois verrouillé, même modifié', () => {
    const original = asset();
    const model = { ...modelFromAsset(original), valeurAcquisition: '900000', designation: 'Autre' };
    expect(updatePayload(original, model, true)).toEqual({ version: 3, designation: 'Autre' });
  });

  it('signale un nouvel emplacement et une date corrigée', () => {
    const original = asset();
    const model = { ...modelFromAsset(original), emplacementId: 'e9', dateAcquisition: new Date(2026, 1, 3) };
    expect(updatePayload(original, model, false)).toEqual({
      version: 3,
      emplacementId: 'e9',
      dateAcquisition: '2026-02-03',
    });
  });

  it('n’envoie les numéros absents du détail que lorsqu’on les renseigne', () => {
    const original = asset();
    const model = { ...modelFromAsset(original), numeroFacture: 'F-1' };
    expect(updatePayload(original, model, false)).toEqual({ version: 3, numeroFacture: 'F-1' });
  });
});
