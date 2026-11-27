import { campaignFixture as campaign } from './campaign-fixtures';
import {
  agentPayload,
  agentsChanged,
  agentsFromCampaign,
  createPayload,
  emptyCampaignModel,
  headerPatch,
  modelFromCampaign,
  scopePayload,
  scopesChanged,
  scopesFromCampaign,
} from './campaign-form-model';

describe('modèle du formulaire de campagne', () => {
  it('lit les dates sans décalage de fuseau', () => {
    const model = modelFromCampaign(campaign());
    expect(model.dateDebut?.getFullYear()).toBe(2026);
    expect(model.dateDebut?.getMonth()).toBe(10);
    expect(model.dateDebut?.getDate()).toBe(2);
    expect(model.responsableId).toBe('u1');
  });

  it('décrit le périmètre et les agents pour l’affichage', () => {
    expect(scopesFromCampaign(campaign())).toEqual([
      { siteId: 's1', localisationId: 'l1', zoneId: '', label: 'Siège › Bâtiment A' },
    ]);
    expect(agentsFromCampaign(campaign())).toEqual([
      {
        userId: 'u2',
        roleCampagne: 'AGENT',
        zoneId: 'z1',
        userLabel: 'Moussa Diallo',
        zoneLabel: 'Z1 — Étage 1',
      },
    ]);
  });

  it('ne met pas de champ vide dans le périmètre ni chez les agents', () => {
    expect(scopePayload(scopesFromCampaign(campaign()))).toEqual([
      { siteId: 's1', localisationId: 'l1' },
    ]);
    expect(agentPayload([{ ...agentsFromCampaign(campaign())[0], zoneId: '' }])).toEqual([
      { userId: 'u2', roleCampagne: 'AGENT' },
    ]);
  });
});

describe('création', () => {
  it('envoie dates en AAAA-MM-JJ, périmètres et agents ensemble', () => {
    const model = {
      ...emptyCampaignModel('u1'),
      libelle: '  Inventaire  ',
      description: '  ',
      dateDebut: new Date(2026, 10, 2),
      dateFin: new Date(2026, 10, 30),
    };
    const payload = createPayload(
      model,
      scopesFromCampaign(campaign()),
      agentsFromCampaign(campaign()),
    );
    expect(payload).toEqual({
      libelle: 'Inventaire',
      dateDebut: '2026-11-02',
      dateFin: '2026-11-30',
      responsableId: 'u1',
      perimetres: [{ siteId: 's1', localisationId: 'l1' }],
      agents: [{ userId: 'u2', roleCampagne: 'AGENT', zoneId: 'z1' }],
    });
  });

  it('omet périmètres et agents quand il n’y en a pas', () => {
    const model = {
      ...emptyCampaignModel('u1'),
      libelle: 'Inventaire',
      dateDebut: new Date(2026, 10, 2),
      dateFin: new Date(2026, 10, 30),
    };
    const payload = createPayload(model, [], []);
    expect('perimetres' in payload).toBe(false);
    expect('agents' in payload).toBe(false);
    expect('description' in payload).toBe(false);
  });
});

describe('modification de l’en-tête', () => {
  it('ne renvoie rien quand rien n’a changé', () => {
    const original = campaign();
    expect(headerPatch(original, modelFromCampaign(original))).toBeNull();
  });

  it('n’envoie que les champs modifiés avec la version', () => {
    const original = campaign();
    const model = {
      ...modelFromCampaign(original),
      dateFin: new Date(2026, 11, 15),
      description: '',
    };
    expect(headerPatch(original, model)).toEqual({
      version: 3,
      description: null,
      dateFin: '2026-12-15',
    });
  });

  it('change le responsable', () => {
    const original = campaign();
    const model = { ...modelFromCampaign(original), responsableId: 'u9' };
    expect(headerPatch(original, model)).toEqual({ version: 3, responsableId: 'u9' });
  });
});

describe('détection des changements', () => {
  it('ignore l’ordre des périmètres', () => {
    const one = { siteId: 's1', localisationId: '', zoneId: '', label: 'A' };
    const two = { siteId: 's2', localisationId: '', zoneId: '', label: 'B' };
    expect(scopesChanged([one, two], [two, one])).toBe(false);
    expect(scopesChanged([one], [one, two])).toBe(true);
    expect(scopesChanged([one], [{ ...one, zoneId: 'z9' }])).toBe(true);
  });

  it('voit un changement de rôle ou de zone chez un agent', () => {
    const [agent] = agentsFromCampaign(campaign());
    expect(agentsChanged([agent], [{ ...agent }])).toBe(false);
    expect(agentsChanged([agent], [{ ...agent, roleCampagne: 'SUPERVISEUR' }])).toBe(true);
    expect(agentsChanged([agent], [{ ...agent, zoneId: '' }])).toBe(true);
    expect(agentsChanged([agent], [])).toBe(true);
  });
});
