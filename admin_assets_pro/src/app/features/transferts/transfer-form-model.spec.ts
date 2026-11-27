import { AssetPlace } from '../../core/api/models/assets';
import { Transfer } from '../../core/api/models/transfers';
import {
  allowsResponsible,
  createPayload,
  emptyTransferModel,
  FormLine,
  linesChanged,
  linesFromTransfer,
  modelFromTransfer,
  requiresPlace,
  requiresResponsible,
  updatePayload,
} from './transfer-form-model';

const ref = (id: string) => ({ id, code: id.toUpperCase(), nom: `Nom ${id}` });
const place: AssetPlace = {
  site: ref('s1'),
  localisation: ref('l1'),
  zone: ref('z1'),
  emplacement: ref('e1'),
};

const transfer: Transfer = {
  id: 't1',
  reference: 'TRF-2026-00001',
  type: 'TRANSFERT',
  statut: 'BROUILLON',
  motif: 'Réorganisation',
  nombreBiens: 2,
  serviceSource: null,
  serviceDestination: ref('sv1'),
  emplacementDestination: place,
  demandeur: { id: 'u1', nom: 'A', prenom: 'B' },
  valideur: null,
  dateDemande: '2026-03-01T08:00:00.000Z',
  dateValidation: null,
  dateExecution: null,
  version: 4,
  commentaireValidation: null,
  responsableDestination: null,
  createdAt: '2026-03-01T08:00:00.000Z',
  updatedAt: '2026-03-01T08:00:00.000Z',
  lignes: [
    {
      id: 'l1',
      bien: { id: 'b1', codeBien: 'BIEN-1', designation: 'Écran', statut: 'EN_SERVICE' },
      emplacementSource: place,
      serviceSource: null,
      responsableSource: null,
      etatAuDepart: 'BON',
      observation: null,
    },
    {
      id: 'l2',
      bien: { id: 'b2', codeBien: 'BIEN-2', designation: 'Clavier', statut: 'EN_STOCK' },
      emplacementSource: null,
      serviceSource: null,
      responsableSource: null,
      etatAuDepart: null,
      observation: 'Fragile',
    },
  ],
  documents: [],
};

describe('transfer-form-model', () => {
  it('règle ce que chaque type exige', () => {
    expect(requiresPlace('TRANSFERT')).toBe(true);
    expect(requiresPlace('RETOUR')).toBe(true);
    expect(requiresPlace('AFFECTATION')).toBe(false);
    expect(requiresResponsible('AFFECTATION')).toBe(true);
    expect(requiresResponsible('TRANSFERT')).toBe(false);
    expect(allowsResponsible('RETOUR')).toBe(false);
    expect(allowsResponsible('AFFECTATION')).toBe(true);
  });

  it('relit le brouillon dans le formulaire, niveaux du lieu compris', () => {
    const model = modelFromTransfer(transfer);
    expect(model).toMatchObject({
      type: 'TRANSFERT',
      motif: 'Réorganisation',
      siteId: 's1',
      localisationId: 'l1',
      zoneId: 'z1',
      emplacementId: 'e1',
      serviceId: 'sv1',
      responsableId: '',
    });
    expect(linesFromTransfer(transfer).map((line) => [line.bienId, line.observation])).toEqual([
      ['b1', ''],
      ['b2', 'Fragile'],
    ]);
  });

  it('omet les destinations vides à la création', () => {
    const lines: FormLine[] = [
      {
        bienId: 'b1',
        codeBien: 'BIEN-1',
        designation: 'Écran',
        statut: 'EN_SERVICE',
        lieu: '',
        observation: '  ',
      },
      {
        bienId: 'b2',
        codeBien: 'BIEN-2',
        designation: 'Clavier',
        statut: 'EN_STOCK',
        lieu: '',
        observation: ' Fragile ',
      },
    ];
    const payload = createPayload(
      { ...emptyTransferModel(), motif: ' Déménagement ', emplacementId: 'e1' },
      lines,
    );
    expect(payload).toEqual({
      type: 'TRANSFERT',
      motif: 'Déménagement',
      emplacementDestinationId: 'e1',
      lignes: [{ bienId: 'b1' }, { bienId: 'b2', observation: 'Fragile' }],
    });
  });

  it('n’envoie jamais de responsable pour un retour', () => {
    const payload = createPayload(
      {
        ...emptyTransferModel(),
        type: 'RETOUR',
        motif: 'x',
        emplacementId: 'e9',
        responsableId: 'u9',
      },
      [],
    );
    expect(payload).not.toHaveProperty('responsableDestinationId');
  });

  it('envoie toujours la version et les trois destinations à la modification, null pour vider', () => {
    const model = { ...modelFromTransfer(transfer), serviceId: '' };
    const payload = updatePayload(transfer, model, linesFromTransfer(transfer));
    expect(payload).toEqual({
      version: 4,
      type: 'TRANSFERT',
      motif: 'Réorganisation',
      emplacementDestinationId: 'e1',
      serviceDestinationId: null,
      responsableDestinationId: null,
    });
  });

  it('n’envoie les biens que s’ils ont changé', () => {
    const lines = linesFromTransfer(transfer);
    expect(linesChanged(transfer, lines)).toBe(false);
    expect(linesChanged(transfer, lines.slice(0, 1))).toBe(true);
    expect(linesChanged(transfer, [lines[0], { ...lines[1], observation: 'Autre' }])).toBe(true);
    expect(linesChanged(transfer, [lines[0], { ...lines[1], bienId: 'b3' }])).toBe(true);
    const payload = updatePayload(transfer, modelFromTransfer(transfer), lines.slice(0, 1));
    expect(payload.lignes).toEqual([{ bienId: 'b1' }]);
  });
});
