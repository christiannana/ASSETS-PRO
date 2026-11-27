import { randomBytes } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { Logger } from '@nestjs/common';
import request from 'supertest';
import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { AuditService } from '../src/modules/audit/audit.service';
import { CampaignsService } from '../src/modules/inventory-campaigns/campaigns.service';
import {
  API,
  bearer,
  createTestApp,
  expectNoSecrets,
  generatePassword,
  insertSite,
  loginWithPasswordChanged,
  resetAndSeed,
  roleIdByCode,
  TestApp,
  uniqueEmail,
} from './utils/security-fixtures';

interface Area {
  zoneId: string;
  placeIds: string[];
}

interface Session {
  token: string;
  id: string;
}

interface AssetBody {
  id: string;
  version: number;
  codeBien: string;
  emplacementId: string;
  etat: string;
}

interface CampaignBody {
  id: string;
  code: string;
  statut: string;
  version: number;
  description: string | null;
  lignesGenerees?: number;
  perimetres: unknown[];
  agents: { user: { id: string }; roleCampagne: string }[];
  documents: { id: string }[];
  avancement: {
    total: number;
    traitees: number;
    tauxCouverture: number;
    surplus: number;
    parStatut: Record<string, number>;
  };
}

interface ScanBody {
  ligne: {
    id: string;
    statutLigne: string;
    codeScanne: string;
    photoDocumentId: string | null;
  };
  bien: { codeBien: string } | null;
  avertissements: string[];
}

interface LineBody {
  id: string;
  statutLigne: string;
  bien: { id: string; codeBien: string } | null;
  codeScanne: string | null;
  ecartValide: boolean;
  ecartAppliqueLe: string | null;
  photoDocumentId: string | null;
  emplacementTheorique: { emplacement: { id: string } } | null;
  emplacementConstate: { emplacement: { id: string } } | null;
}

const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);

describe('Campagnes d’inventaire — circuit, scans, écarts, périmètre et pièces (e2e)', () => {
  let harness: TestApp;
  let adminToken: string;
  let manager: Session;
  let agentA: Session;
  let agentB: Session;
  let supervisor: Session;
  let stranger: Session;
  let responsable: Session;
  let requester: Session;
  let auditor: Session;
  let closer: Session;
  let outsider: Session;
  let roamer: Session;
  let siteId: string;
  let locationId: string;
  let categoryId: string;
  let otherSiteId: string;
  let otherLocationId: string;
  let otherAsset: AssetBody;
  let serial = 0;
  let areaCount = 0;
  const suffix = randomBytes(2).toString('hex').toUpperCase();

  beforeAll(async () => {
    harness = await createTestApp();
    const admin = await resetAndSeed(harness.dataSource);
    const session = await loginWithPasswordChanged(
      harness.app,
      admin.email,
      admin.password,
    );
    adminToken = session.tokens.accessToken;

    siteId = await insertSite(harness.dataSource, `C6${suffix}`);
    otherSiteId = await insertSite(harness.dataSource, `C7${suffix}`);
    locationId = await createLocation(siteId, `LA${suffix}`);
    otherLocationId = await createLocation(otherSiteId, `LB${suffix}`);
    categoryId = await createCategory();

    manager = await userSession('GESTIONNAIRE_PATRIMOINE', [siteId]);
    agentA = await userSession('AGENT_INVENTAIRE', [siteId]);
    agentB = await userSession('AGENT_INVENTAIRE', [siteId]);
    supervisor = await userSession('AGENT_INVENTAIRE', [siteId]);
    stranger = await userSession('AGENT_INVENTAIRE', [siteId]);
    responsable = await userSession('RESPONSABLE_SERVICE', [siteId]);
    requester = await userSession('RESPONSABLE_SERVICE', [siteId]);
    auditor = await userSession('AUDITEUR', [siteId]);
    outsider = await userSession('GESTIONNAIRE_PATRIMOINE', [otherSiteId]);
    roamer = await userSession('AGENT_INVENTAIRE', [otherSiteId]);

    // A role that may close a campaign but not force its closing.
    await harness.dataSource.query(
      `INSERT INTO roles (code, libelle) VALUES ('CLOTUREUR_C6', 'Clôtureur')`,
    );
    await harness.dataSource.query(
      `INSERT INTO roles_permissions (role_id, permission_id)
       SELECT r.id, p.id FROM roles r, permissions p
       WHERE r.code = 'CLOTUREUR_C6'
         AND p.code IN ('campagnes-inventaire:read', 'campagnes-inventaire:cloturer')`,
    );
    closer = await userSession('CLOTUREUR_C6', [siteId]);

    const otherArea = await newArea(otherLocationId);
    otherAsset = await createAsset(otherArea, 0);
  });

  afterAll(async () => {
    await harness.app.close();
  });

  // ------------------------------------------------------------ full cycle

  it('mène une campagne de la création à l’application des écarts', async () => {
    const area = await newArea();
    const [a1, a2, a3, a4] = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const created = await createCampaign({
      perimetres: [perimeter(area)],
      agents: [
        { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'AGENT' },
      ],
    });
    expect(created.code).toMatch(/^INV-\d{4}-\d{3,}$/);
    expect(created.id[14]).toBe('7');
    expect(created.statut).toBe('PLANIFIEE');
    expect(created.version).toBe(1);
    expect(created.agents).toHaveLength(1);
    expect(created.avancement.total).toBe(0);

    await http(agentA.token)
      .post(`${API}/campagnes-inventaire/${created.id}/demarrer`)
      .send({ version: created.version })
      .expect(403);
    const started = await act(manager.token, created, 'demarrer');
    expect(started.statut).toBe('EN_COURS');
    expect(started.lignesGenerees).toBe(4);
    expect(started.avancement).toMatchObject({ total: 4, traitees: 0 });

    const place0 = area.placeIds[0];
    const place1 = area.placeIds[1];
    const found = await scan(agentA.token, created.id, {
      codeBarre: a1.codeBien,
      emplacementConstateId: place0,
      etatConstate: 'BON',
    });
    expect(found.ligne.statutLigne).toBe('TROUVE');
    expect(found.bien?.codeBien).toBe(a1.codeBien);
    expect(found.avertissements).toEqual([]);
    const moved = await scan(agentA.token, created.id, {
      codeBarre: a2.codeBien,
      emplacementConstateId: place1,
    });
    expect(moved.ligne.statutLigne).toBe('DEPLACE');
    const worn = await scan(agentA.token, created.id, {
      codeBarre: a3.codeBien,
      emplacementConstateId: place0,
      etatConstate: 'USAGE',
    });
    expect(worn.ligne.statutLigne).toBe('ETAT_DIFFERENT');
    const surplus = await scan(agentA.token, created.id, {
      codeBarre: `INCONNU-${randomBytes(3).toString('hex')}`,
      emplacementConstateId: place0,
    });
    expect(surplus.ligne.statutLigne).toBe('SURPLUS');
    expect(surplus.bien).toBeNull();

    const progress = await http(auditor.token)
      .get(`${API}/campagnes-inventaire/${created.id}/avancement`)
      .expect(200);
    expect(progress.body).toMatchObject({
      total: 4,
      traitees: 3,
      tauxCouverture: 75,
      surplus: 1,
    });
    expect(progress.body.parAgent[0].scans).toBe(4);
    expect(progress.body.parZone[0].total).toBe(4);
    const pending = await lines(auditor.token, created.id, {
      statut: 'A_VERIFIER',
    });
    expect(pending.map((line) => line.bien?.id)).toEqual([a4.id]);

    const refused = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${created.id}/cloturer`)
      .send({ version: started.version })
      .expect(409);
    expect(refused.body.details).toMatchObject({
      code: 'LIGNES_A_VERIFIER',
      nombre: 1,
    });
    const notForced = await http(closer.token)
      .post(`${API}/campagnes-inventaire/${created.id}/cloturer`)
      .send({ version: started.version, forcer: true })
      .expect(403);
    expect(notForced.body.details.code).toBe('FORCER_CLOTURE_INTERDIT');
    const closed = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${created.id}/cloturer`)
      .send({ version: started.version, forcer: true })
      .expect(201);
    expect(closed.body.statut).toBe('CLOTUREE');
    expect(closed.body.dateCloture).not.toBeNull();
    expect(closed.body.cloturePar.id).toBe(manager.id);
    expect(closed.body.avancement.parStatut.NON_TROUVE).toBe(1);

    const afterClose = await http(agentA.token)
      .post(`${API}/campagnes-inventaire/${created.id}/scans`)
      .send({ codeBarre: a4.codeBien, emplacementConstateId: place0 })
      .expect(409);
    expect(afterClose.body.details.code).toBe('TRANSITION_INVALIDE');

    const gaps = await http(auditor.token)
      .get(`${API}/campagnes-inventaire/${created.id}/ecarts`)
      .expect(200);
    expect(gaps.body.data).toHaveLength(4);
    expect(gaps.body.resume).toMatchObject({
      total: 4,
      valides: 0,
      appliques: 0,
      parType: { NON_TROUVE: 1, DEPLACE: 1, SURPLUS: 1, ETAT_DIFFERENT: 1 },
    });

    const all = await lines(auditor.token, created.id, {});
    const lineOf = (asset: AssetBody) =>
      all.find((line) => line.bien?.id === asset.id) as LineBody;
    const gapIds = (gaps.body.data as LineBody[]).map((line) => line.id);
    const validateUrl = (lineId: string) =>
      `${API}/campagnes-inventaire/${created.id}/ecarts/${lineId}/valider`;
    const notAGap = await http(manager.token)
      .post(validateUrl(lineOf(a1).id))
      .send({})
      .expect(422);
    expect(notAGap.body.details.code).toBe('PAS_UN_ECART');
    await http(agentA.token).post(validateUrl(gapIds[0])).send({}).expect(403);
    await http(auditor.token).post(validateUrl(gapIds[0])).send({}).expect(403);

    const unvalidated = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${created.id}/ecarts/appliquer`)
      .send({ ligneIds: [lineOf(a2).id] })
      .expect(422);
    expect(unvalidated.body.details.code).toBe('ECART_NON_VALIDE');
    expect((await getAsset(a2.id)).emplacementId).toBe(place0);

    for (const lineId of gapIds) {
      const validated = await http(manager.token)
        .post(validateUrl(lineId))
        .send({ commentaire: 'Contrôlé' })
        .expect(200);
      expect(validated.body.ecartValide).toBe(true);
      await http(manager.token).post(validateUrl(lineId)).send({}).expect(200);
    }
    const stillValid = await lines(auditor.token, created.id, {
      ecartValide: true,
    });
    expect(stillValid).toHaveLength(4);

    const auditBefore = await Promise.all(
      [a1, a2, a3, a4].map((asset) => auditCount(asset.id)),
    );
    await http(auditor.token)
      .post(`${API}/campagnes-inventaire/${created.id}/ecarts/appliquer`)
      .send({})
      .expect(403);
    const applied = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${created.id}/ecarts/appliquer`)
      .send({})
      .expect(200);
    expect(applied.body).toEqual({ appliquees: 2, sansEffet: 2, ignorees: [] });

    const movedAsset = await getAsset(a2.id);
    expect(movedAsset.emplacementId).toBe(place1);
    expect(movedAsset.version).toBe(a2.version + 1);
    const wornAsset = await getAsset(a3.id);
    expect(wornAsset.etat).toBe('USAGE');
    expect(wornAsset.version).toBe(a3.version + 1);
    expect((await getAsset(a1.id)).version).toBe(a1.version);
    expect((await getAsset(a4.id)).version).toBe(a4.version);
    expect(await auditCount(a2.id)).toBe(auditBefore[1] + 1);
    expect(await auditCount(a3.id)).toBe(auditBefore[2] + 1);
    expect(await auditCount(a1.id)).toBe(auditBefore[0]);
    expect(await auditCount(a4.id)).toBe(auditBefore[3]);

    const history = await http(adminToken)
      .get(`${API}/biens/${a2.id}/historique`)
      .expect(200);
    const entry = (
      history.body.data as {
        action: string;
        champsModifies: string[];
        referenceExterne: string;
        campagne: { id: string; code: string } | null;
      }[]
    ).find((line) => line.action === 'INVENTAIRE');
    expect(entry?.champsModifies).toEqual(['emplacementId']);
    expect(entry?.referenceExterne).toBe(created.id);
    expect(entry?.campagne).toEqual({ id: created.id, code: created.code });
    const trail = await http(adminToken)
      .get(`${API}/audit/biens`)
      .query({ action: 'INVENTAIRE', bienId: a3.id })
      .expect(200);
    expect(trail.body.data).toHaveLength(1);

    const again = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${created.id}/ecarts/appliquer`)
      .send({})
      .expect(200);
    expect(again.body).toEqual({ appliquees: 0, sansEffet: 0, ignorees: [] });
    const twice = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${created.id}/ecarts/appliquer`)
      .send({ ligneIds: [lineOf(a2).id] })
      .expect(200);
    expect(twice.body.ignorees).toEqual([
      {
        ligneId: lineOf(a2).id,
        codeBien: a2.codeBien,
        code: 'ECART_DEJA_APPLIQUE',
      },
    ]);
    expect(await auditCount(a2.id)).toBe(auditBefore[1] + 1);
    const revalidate = await http(manager.token)
      .post(validateUrl(lineOf(a2).id))
      .send({})
      .expect(409);
    expect(revalidate.body.details.code).toBe('ECART_DEJA_APPLIQUE');

    const final = await http(auditor.token)
      .get(`${API}/campagnes-inventaire/${created.id}`)
      .expect(200);
    expectNoSecrets(final.body);
    expect(JSON.stringify(final.body)).not.toMatch(
      /storage|nomStockage|chemin|hash/i,
    );
  });

  // ------------------------------------------------------------- creation

  it('valide la création, les périmètres et les agents', async () => {
    const area = await newArea();
    const empty = await newArea();
    const base = {
      libelle: 'Inventaire de contrôle',
      dateDebut: '2026-12-01',
      dateFin: '2026-12-31',
      responsableId: manager.id,
    };
    const create = (token: string, body: Record<string, unknown>) =>
      http(token).post(`${API}/campagnes-inventaire`).send(body);

    await create(agentA.token, base).expect(403);
    await create(auditor.token, base).expect(403);
    await create(manager.token, { ...base, dateFin: '2026-11-30' }).expect(422);
    await create(manager.token, { ...base, dateDebut: '01/12/2026' }).expect(
      400,
    );
    await create(manager.token, { ...base, libelle: '' }).expect(400);
    await create(manager.token, { ...base, perimetres: [] }).expect(400);

    const ghost = await userSession('AGENT_INVENTAIRE', [siteId]);
    await harness.dataSource.query(
      `UPDATE users SET actif = false WHERE id = $1`,
      [ghost.id],
    );
    await create(manager.token, { ...base, responsableId: ghost.id }).expect(
      422,
    );
    await create(manager.token, {
      ...base,
      perimetres: [{ siteId, zoneId: area.zoneId }],
    }).expect(422);
    await create(manager.token, {
      ...base,
      perimetres: [perimeter(area), perimeter(area)],
    }).expect(422);
    await create(manager.token, {
      ...base,
      perimetres: [
        { siteId, localisationId: otherLocationId, zoneId: area.zoneId },
      ],
    }).expect(422);
    await create(manager.token, {
      ...base,
      perimetres: [{ siteId: otherSiteId }],
    }).expect(404);
    const before = await campaignCount();

    const withoutRight = await create(manager.token, {
      ...base,
      perimetres: [perimeter(area)],
      agents: [{ userId: responsable.id, roleCampagne: 'AGENT' }],
    }).expect(422);
    expect(withoutRight.body.details.code).toBe('AGENT_SANS_DROIT_DE_SCAN');
    const outside = await create(manager.token, {
      ...base,
      perimetres: [perimeter(area)],
      agents: [
        { userId: agentA.id, zoneId: empty.zoneId, roleCampagne: 'AGENT' },
      ],
    }).expect(422);
    expect(outside.body.details.code).toBe('ZONE_HORS_PERIMETRE');
    await create(manager.token, {
      ...base,
      perimetres: [perimeter(area)],
      agents: [
        { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'AGENT' },
        { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'SUPERVISEUR' },
      ],
    }).expect(422);
    expect(await campaignCount()).toBe(before);

    const first = await create(manager.token, base).expect(201);
    const second = await create(manager.token, base).expect(201);
    const sequence = (code: string) => Number(code.split('-')[2]);
    expect(sequence(second.body.code as string)).toBe(
      sequence(first.body.code as string) + 1,
    );
    expect(first.body.perimetres).toEqual([]);

    const campaign = first.body as CampaignBody;
    const url = `${API}/campagnes-inventaire/${campaign.id}`;
    await http(manager.token)
      .post(`${url}/demarrer`)
      .send({ version: campaign.version })
      .expect(422)
      .expect((res) =>
        expect(res.body.details.code).toBe('PERIMETRE_MANQUANT'),
      );
    await http(manager.token).put(`${url}/perimetres`).send({}).expect(400);
    await http(manager.token)
      .put(`${url}/perimetres`)
      .send({ perimetres: [{ siteId: otherSiteId }] })
      .expect(404);
    await http(agentA.token)
      .put(`${url}/perimetres`)
      .send({ perimetres: [perimeter(area)] })
      .expect(403);
    const scoped = await http(manager.token)
      .put(`${url}/perimetres`)
      .send({ perimetres: [perimeter(area)] })
      .expect(200);
    expect(scoped.body.perimetres).toHaveLength(1);
    expect(scoped.body.version).toBe(campaign.version + 1);
    const agents = await http(manager.token)
      .put(`${url}/agents`)
      .send({
        agents: [
          { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'AGENT' },
          { userId: supervisor.id, roleCampagne: 'SUPERVISEUR' },
        ],
      })
      .expect(200);
    expect(agents.body.agents).toHaveLength(2);
    const noZoneLeft = await http(manager.token)
      .put(`${url}/perimetres`)
      .send({
        perimetres: [
          {
            siteId,
            localisationId: locationId,
            zoneId: empty.zoneId,
          },
        ],
      })
      .expect(422);
    expect(noZoneLeft.body.details.code).toBe('ZONE_HORS_PERIMETRE');
    const cleared = await http(manager.token)
      .put(`${url}/agents`)
      .send({ agents: [] })
      .expect(200);
    expect(cleared.body.agents).toEqual([]);
  });

  it('refuse de démarrer un périmètre sans bien et exclut les biens sortis', async () => {
    const emptyArea = await newArea();
    const noAsset = await createCampaign({
      perimetres: [perimeter(emptyArea)],
    });
    const refused = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${noAsset.id}/demarrer`)
      .send({ version: noAsset.version })
      .expect(422);
    expect(refused.body.details.code).toBe('PERIMETRE_VIDE');
    const unchanged = await getCampaign(manager.token, noAsset.id);
    expect(unchanged.statut).toBe('PLANIFIEE');
    expect(unchanged.version).toBe(noAsset.version);

    const area = await newArea();
    const kept = await createAsset(area, 0);
    const gone = await createAsset(area, 1);
    await exitAsset(gone);
    const campaign = await createCampaign({ perimetres: [perimeter(area)] });
    const started = await act(manager.token, campaign, 'demarrer');
    expect(started.lignesGenerees).toBe(1);
    const all = await lines(manager.token, campaign.id, {});
    expect(all.map((line) => line.bien?.id)).toEqual([kept.id]);
    expect(all[0].emplacementTheorique?.emplacement.id).toBe(area.placeIds[0]);

    const twice = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/demarrer`)
      .send({ version: started.version })
      .expect(409);
    expect(twice.body.details.code).toBe('TRANSITION_INVALIDE');
  });

  it('démarre une seule fois sous concurrence, sans ligne en double', async () => {
    const area = await newArea();
    await Promise.all([createAsset(area, 0), createAsset(area, 1)]);
    const campaign = await createCampaign({ perimetres: [perimeter(area)] });
    const results = await Promise.all(
      [0, 1].map(() =>
        http(manager.token)
          .post(`${API}/campagnes-inventaire/${campaign.id}/demarrer`)
          .send({ version: campaign.version }),
      ),
    );
    expect(results.map((res) => res.status).sort()).toEqual([201, 409]);
    const [row] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM campagnes_inventaire_lignes WHERE campagne_id = $1`,
      [campaign.id],
    );
    expect(row.n).toBe(2);
  });

  // ------------------------------------------------------ versions, states

  it('exige la version, refuse les transitions invalides et gère annulation, suppression, restauration', async () => {
    const area = await newArea();
    await createAsset(area, 0);
    const campaign = await createCampaign({ perimetres: [perimeter(area)] });
    const url = `${API}/campagnes-inventaire/${campaign.id}`;

    await http(manager.token)
      .patch(url)
      .send({ libelle: 'Sans version' })
      .expect(400);
    const stale = await http(manager.token)
      .patch(url)
      .send({ version: campaign.version + 4, libelle: 'Périmé' })
      .expect(409);
    expect(stale.body.details.code).toBe('CONFLIT_VERSION');
    await http(manager.token)
      .patch(url)
      .send({ version: campaign.version, dateDebut: '2027-01-01' })
      .expect(422);
    const edited = await http(manager.token)
      .patch(url)
      .send({ version: campaign.version, libelle: 'Inventaire annuel' })
      .expect(200);
    expect(edited.body.libelle).toBe('Inventaire annuel');
    expect(edited.body.version).toBe(campaign.version + 1);
    await http(manager.token).post(`${url}/demarrer`).send({}).expect(400);
    const staleStart = await http(manager.token)
      .post(`${url}/demarrer`)
      .send({ version: campaign.version })
      .expect(409);
    expect(staleStart.body.details.code).toBe('CONFLIT_VERSION');
    const notRunning = await http(manager.token)
      .post(`${url}/cloturer`)
      .send({ version: edited.body.version })
      .expect(409);
    expect(notRunning.body.details.code).toBe('TRANSITION_INVALIDE');

    const running = await act(
      manager.token,
      edited.body as CampaignBody,
      'demarrer',
    );
    const header = await http(manager.token)
      .patch(url)
      .send({ version: running.version, libelle: 'Trop tard' })
      .expect(409);
    expect(header.body.details.code).toBe('TRANSITION_INVALIDE');
    const allowed = await http(manager.token)
      .patch(url)
      .send({ version: running.version, description: 'Précision' })
      .expect(200);
    expect(allowed.body.description).toBe('Précision');
    await http(manager.token)
      .put(`${url}/perimetres`)
      .send({ perimetres: [perimeter(area)] })
      .expect(409);
    const reinforcement = await http(manager.token)
      .put(`${url}/agents`)
      .send({ agents: [{ userId: agentB.id, roleCampagne: 'AGENT' }] })
      .expect(200);
    expect(reinforcement.body.agents).toHaveLength(1);
    const removeRunning = await http(manager.token).delete(url).expect(409);
    expect(removeRunning.body.details.code).toBe('TRANSITION_INVALIDE');

    const cancelled = await http(manager.token)
      .post(`${url}/annuler`)
      .send({ version: reinforcement.body.version, motif: 'Reporté' })
      .expect(201);
    expect(cancelled.body.statut).toBe('ANNULEE');
    expect(cancelled.body.description).toContain('Reporté');
    expect(cancelled.body.description).toContain('Précision');
    await http(manager.token)
      .post(`${url}/annuler`)
      .send({ version: cancelled.body.version })
      .expect(409);
    await http(manager.token)
      .post(`${url}/demarrer`)
      .send({ version: cancelled.body.version })
      .expect(409);

    await http(agentA.token).delete(url).expect(403);
    await http(manager.token).delete(url).expect(204);
    await http(manager.token).get(url).expect(404);
    await http(manager.token)
      .post(`${url}/scans`)
      .send({ codeBarre: 'X', emplacementConstateId: area.placeIds[0] })
      .expect(404);
    await http(agentA.token).post(`${url}/restore`).expect(403);
    const restored = await http(manager.token)
      .post(`${url}/restore`)
      .expect(201);
    expect(restored.body.statut).toBe('ANNULEE');
    const already = await http(manager.token)
      .post(`${url}/restore`)
      .expect(409);
    expect(already.body.details.code).toBe('DEJA_ACTIF');

    const planned = await createCampaign({ perimetres: [perimeter(area)] });
    const cancelPlanned = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${planned.id}/annuler`)
      .send({ version: planned.version })
      .expect(201);
    expect(cancelPlanned.body.statut).toBe('ANNULEE');
    await http(manager.token)
      .delete(`${API}/campagnes-inventaire/${planned.id}`)
      .expect(204);
    await http(manager.token)
      .delete(`${API}/campagnes-inventaire/${planned.id}`)
      .expect(404);
  });

  it('refuse l’annulation et la suppression d’une campagne clôturée', async () => {
    const area = await newArea();
    const asset = await createAsset(area, 0);
    const campaign = await createCampaign({ perimetres: [perimeter(area)] });
    const running = await act(manager.token, campaign, 'demarrer');
    await scan(manager.token, campaign.id, {
      codeBarre: asset.codeBien,
      emplacementConstateId: area.placeIds[0],
    });
    const closed = await act(manager.token, running, 'cloturer');
    expect(closed.statut).toBe('CLOTUREE');
    const url = `${API}/campagnes-inventaire/${campaign.id}`;
    const cancel = await http(manager.token)
      .post(`${url}/annuler`)
      .send({ version: closed.version })
      .expect(409);
    expect(cancel.body.details.code).toBe('TRANSITION_INVALIDE');
    await http(manager.token).delete(url).expect(409);
    await http(manager.token)
      .patch(url)
      .send({ version: closed.version, description: 'Après coup' })
      .expect(409);
    await http(manager.token)
      .put(`${url}/agents`)
      .send({ agents: [] })
      .expect(409);
    const again = await http(manager.token)
      .post(`${url}/cloturer`)
      .send({ version: closed.version })
      .expect(409);
    expect(again.body.details.code).toBe('TRANSITION_INVALIDE');
  });

  // ---------------------------------------------------------------- scans

  it('rend les scans idempotents, y compris sous concurrence', async () => {
    const area = await newArea();
    const asset = await createAsset(area, 0);
    const campaign = await startedCampaign(area, [
      { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'AGENT' },
    ]);
    const body = {
      codeBarre: asset.codeBien,
      emplacementConstateId: area.placeIds[0],
    };
    const first = await scan(agentA.token, campaign.id, body);
    const second = await scan(agentA.token, campaign.id, body);
    expect(second.ligne.id).toBe(first.ligne.id);
    const moved = await scan(agentA.token, campaign.id, {
      ...body,
      emplacementConstateId: area.placeIds[1],
    });
    expect(moved.ligne.id).toBe(first.ligne.id);
    expect(moved.ligne.statutLigne).toBe('DEPLACE');

    const unknown = `INCONNU-${randomBytes(3).toString('hex')}`;
    const responses = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        http(agentA.token)
          .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
          .send(
            index % 2 === 0
              ? body
              : {
                  codeBarre: unknown,
                  emplacementConstateId: body.emplacementConstateId,
                },
          ),
      ),
    );
    expect(responses.map((res) => res.status)).toEqual([
      201, 201, 201, 201, 201, 201,
    ]);
    const [counts] = await harness.dataSource.query<
      { connues: number; surplus: number }[]
    >(
      `SELECT count(*) FILTER (WHERE bien_id IS NOT NULL)::int AS connues,
              count(*) FILTER (WHERE bien_id IS NULL)::int AS surplus
       FROM campagnes_inventaire_lignes WHERE campagne_id = $1`,
      [campaign.id],
    );
    expect(counts).toEqual({ connues: 1, surplus: 1 });
    const finalLine = (await lines(manager.token, campaign.id, {})).find(
      (line) => line.bien,
    );
    expect(finalLine?.statutLigne).toBe('TROUVE');
  });

  it('ne valide plus un scan qui change : le résultat d’un nouveau scan annule la validation', async () => {
    const area = await newArea();
    const asset = await createAsset(area, 0);
    const campaign = await startedCampaign(area, []);
    const first = await scan(manager.token, campaign.id, {
      codeBarre: asset.codeBien,
      emplacementConstateId: area.placeIds[1],
    });
    await http(manager.token)
      .post(
        `${API}/campagnes-inventaire/${campaign.id}/ecarts/${first.ligne.id}/valider`,
      )
      .send({})
      .expect(200);
    const same = await scan(manager.token, campaign.id, {
      codeBarre: asset.codeBien,
      emplacementConstateId: area.placeIds[1],
    });
    expect(same.ligne.id).toBe(first.ligne.id);
    expect((await lines(manager.token, campaign.id, {}))[0].ecartValide).toBe(
      true,
    );
    await scan(manager.token, campaign.id, {
      codeBarre: asset.codeBien,
      emplacementConstateId: area.placeIds[0],
    });
    const [line] = await lines(manager.token, campaign.id, {});
    expect(line.statutLigne).toBe('TROUVE');
    expect(line.ecartValide).toBe(false);
  });

  it('traite les codes inconnus, hors périmètre, sortis ou désactivés', async () => {
    const area = await newArea();
    const exited = await createAsset(area, 0);
    const disabled = await createAsset(area, 0);
    const campaign = await startedCampaign(area, []);
    const place = area.placeIds[0];

    const outOfScope = await scan(manager.token, campaign.id, {
      codeBarre: otherAsset.codeBien,
      emplacementConstateId: place,
    });
    expect(outOfScope.ligne.statutLigne).toBe('SURPLUS');
    expect(outOfScope.bien).toBeNull();
    expect(outOfScope.ligne.codeScanne).toBe(otherAsset.codeBien);

    await harness.dataSource.query(
      `UPDATE codes_barres SET actif = false, desactive_le = now() WHERE bien_id = $1`,
      [disabled.id],
    );
    const old = await scan(manager.token, campaign.id, {
      codeBarre: disabled.codeBien,
      emplacementConstateId: place,
    });
    expect(old.ligne.statutLigne).toBe('TROUVE');
    expect(old.avertissements).toEqual(['CODE_BARRE_DESACTIVE']);

    await exitAsset(exited);
    const gone = await scan(manager.token, campaign.id, {
      codeBarre: exited.codeBien,
      emplacementConstateId: place,
    });
    expect(gone.avertissements).toEqual(expect.arrayContaining(['BIEN_SORTI']));

    const wrongPlace = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
      .send({
        codeBarre: disabled.codeBien,
        emplacementConstateId: randomUuid(),
      })
      .expect(404);
    expect(JSON.stringify(wrongPlace.body)).not.toMatch(
      /storage|node_modules/i,
    );
    await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
      .send({ codeBarre: disabled.codeBien })
      .expect(400);
    await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
      .send({
        codeBarre: disabled.codeBien,
        emplacementConstateId: place,
        etatConstate: 'CASSE',
      })
      .expect(400);
  });

  it('compare au lieu actuel du bien : un transfert pendant la campagne ne crée pas de faux déplacement', async () => {
    const area = await newArea();
    const moved = await createAsset(area, 0);
    const untouched = await createAsset(area, 0);
    const campaign = await startedCampaign(area, []);

    const warn = jest.spyOn(Logger.prototype, 'warn');
    await transferTo(moved, area.placeIds[1]);
    expect(
      warn.mock.calls.some((call) =>
        JSON.stringify(call).includes('campagne d’inventaire'),
      ),
    ).toBe(true);
    warn.mockRestore();

    const found = await scan(manager.token, campaign.id, {
      codeBarre: moved.codeBien,
      emplacementConstateId: area.placeIds[1],
    });
    expect(found.ligne.statutLigne).toBe('TROUVE');
    const stale = await scan(manager.token, campaign.id, {
      codeBarre: untouched.codeBien,
      emplacementConstateId: area.placeIds[1],
    });
    expect(stale.ligne.statutLigne).toBe('DEPLACE');
    const theoretical = (await lines(manager.token, campaign.id, {})).find(
      (line) => line.bien?.id === moved.id,
    );
    expect(theoretical?.emplacementTheorique?.emplacement.id).toBe(
      area.placeIds[0],
    );
    const wrong = await scan(manager.token, campaign.id, {
      codeBarre: moved.codeBien,
      emplacementConstateId: area.placeIds[0],
    });
    expect(wrong.ligne.statutLigne).toBe('DEPLACE');
  });

  it('conserve la photo d’un scan comme document de la campagne', async () => {
    const area = await newArea();
    const asset = await createAsset(area, 0);
    const campaign = await startedCampaign(area, [
      { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'AGENT' },
    ]);
    const photo = Buffer.concat([JPEG_HEADER, randomBytes(24)]);
    const send = (token: string, file: Buffer, name: string) =>
      http(token)
        .post(`${API}/campagnes-inventaire/${campaign.id}/scans`)
        .field('codeBarre', asset.codeBien)
        .field('emplacementConstateId', area.placeIds[0])
        .attach('photo', file, { filename: name, contentType: 'image/jpeg' });

    await send(agentA.token, Buffer.from('pas une image'), 'faux.jpg').expect(
      415,
    );
    const accepted = await send(agentA.token, photo, 'preuve.jpg').expect(201);
    const documentId = accepted.body.ligne.photoDocumentId as string;
    expect(documentId).toBeTruthy();
    expect(JSON.stringify(accepted.body)).not.toMatch(/storage|chemin|hash/i);
    const again = await send(agentA.token, photo, 'preuve-bis.jpg').expect(201);
    expect(again.body.ligne.photoDocumentId).toBe(documentId);
    const [row] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM campagnes_documents WHERE campagne_id = $1`,
      [campaign.id],
    );
    expect(row.n).toBe(1);

    const downloaded = await binary(
      `${API}/documents/${documentId}/download`,
      agentA.token,
    );
    expect(Buffer.from(downloaded.body as Buffer).equals(photo)).toBe(true);
    await binary(`${API}/documents/${documentId}/download`, auditor.token);
    await http(outsider.token)
      .get(`${API}/documents/${documentId}/download`)
      .expect(404);
    const used = await http(manager.token)
      .delete(
        `${API}/campagnes-inventaire/${campaign.id}/documents/${documentId}`,
      )
      .expect(409);
    expect(used.body.details.code).toBe('DOCUMENT_UTILISE');
  });

  it('applique les droits et les zones des agents', async () => {
    const zoneA = await newArea();
    const zoneB = await newArea();
    const inA = await createAsset(zoneA, 0);
    const inB = await createAsset(zoneB, 0);
    const created = await createCampaign({
      perimetres: [perimeter(zoneA), perimeter(zoneB)],
      agents: [
        { userId: agentA.id, zoneId: zoneA.zoneId, roleCampagne: 'AGENT' },
        { userId: agentB.id, zoneId: zoneB.zoneId, roleCampagne: 'AGENT' },
        { userId: supervisor.id, roleCampagne: 'SUPERVISEUR' },
      ],
    });
    const url = `${API}/campagnes-inventaire/${created.id}`;
    const body = (asset: AssetBody, area: Area) => ({
      codeBarre: asset.codeBien,
      emplacementConstateId: area.placeIds[0],
    });
    const before = await http(agentA.token)
      .post(`${url}/scans`)
      .send(body(inA, zoneA))
      .expect(409);
    expect(before.body.details.code).toBe('TRANSITION_INVALIDE');
    const running = await act(manager.token, created, 'demarrer');

    await http(agentA.token).get(url).expect(200);
    await http(agentA.token)
      .post(`${url}/cloturer`)
      .send({ version: running.version })
      .expect(403);
    await http(agentA.token)
      .post(`${url}/ecarts/appliquer`)
      .send({})
      .expect(403);
    await http(agentA.token)
      .post(`${url}/ecarts/${randomUuid()}/valider`)
      .send({})
      .expect(403);

    const unassigned = await http(stranger.token)
      .post(`${url}/scans`)
      .send(body(inA, zoneA))
      .expect(403);
    expect(unassigned.body.details.code).toBe('AGENT_NON_AFFECTE');
    const wrongZone = await http(agentA.token)
      .post(`${url}/scans`)
      .send(body(inB, zoneB))
      .expect(403);
    expect(wrongZone.body.details.code).toBe('ZONE_NON_AFFECTEE');
    await scan(agentB.token, created.id, body(inB, zoneB));
    await scan(agentA.token, created.id, body(inA, zoneA));
    await scan(supervisor.token, created.id, body(inA, zoneA));
    await scan(supervisor.token, created.id, body(inB, zoneB));
    await scan(manager.token, created.id, body(inB, zoneB));

    for (const reader of [responsable, auditor]) {
      await http(reader.token).get(url).expect(200);
      await http(reader.token)
        .post(`${url}/scans`)
        .send(body(inA, zoneA))
        .expect(403);
    }
    const batch = await http(agentA.token)
      .post(`${url}/scans/lot`)
      .send({ scans: [body(inA, zoneA), body(inB, zoneB)] })
      .expect(201);
    expect(batch.body.resultats[0].ok).toBe(true);
    expect(batch.body.resultats[1]).toMatchObject({
      ok: false,
      erreur: { code: 'ZONE_NON_AFFECTEE' },
    });
    const batchStranger = await http(stranger.token)
      .post(`${url}/scans/lot`)
      .send({ scans: [body(inA, zoneA)] })
      .expect(403);
    expect(batchStranger.body.details.code).toBe('AGENT_NON_AFFECTE');

    // The latest scan of a line names its author: the manager rescanned `inB`.
    const byManager = await lines(manager.token, created.id, {
      agentId: manager.id,
    });
    expect(byManager.map((line) => line.bien?.id)).toEqual([inB.id]);
    const byAgent = await lines(manager.token, created.id, {
      agentId: agentA.id,
    });
    expect(byAgent.map((line) => line.bien?.id)).toEqual([inA.id]);
    const byZone = await lines(manager.token, created.id, {
      zoneId: zoneA.zoneId,
    });
    expect(byZone.map((line) => line.bien?.id)).toEqual([inA.id]);
  });

  it('traite un lot de 200 scans avec un nombre de requêtes constant', async () => {
    const area = await newArea();
    const known = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const campaign = await startedCampaign(area, [
      { userId: agentA.id, zoneId: area.zoneId, roleCampagne: 'AGENT' },
    ]);
    const url = `${API}/campagnes-inventaire/${campaign.id}/scans/lot`;
    const place = area.placeIds[0];
    const unknown = (n: number) =>
      Array.from({ length: n }, () => ({
        codeBarre: `LOT-${randomBytes(6).toString('hex')}`,
        emplacementConstateId: place,
      }));

    let small: request.Response | undefined;
    const smallQueries = await countQueries(async () => {
      small = await http(agentA.token)
        .post(url)
        .send({
          scans: [
            { codeBarre: known[0].codeBien, emplacementConstateId: place },
            ...unknown(2),
          ],
        })
        .expect(201);
    });
    expect(small?.body.acceptes).toBe(3);

    const mixed = [
      { codeBarre: known[1].codeBien, emplacementConstateId: place },
      { codeBarre: known[2].codeBien, emplacementConstateId: place },
      { codeBarre: known[2].codeBien, emplacementConstateId: area.placeIds[1] },
      { codeBarre: 'INVALIDE', emplacementConstateId: randomUuid() },
      ...unknown(196),
    ];
    expect(mixed).toHaveLength(200);
    let large: request.Response | undefined;
    const largeQueries = await countQueries(async () => {
      large = await http(agentA.token)
        .post(url)
        .send({ scans: mixed })
        .expect(201);
    });
    expect(largeQueries.length).toBe(smallQueries.length);
    expect(large?.body.acceptes).toBe(199);
    expect(large?.body.refuses).toBe(1);
    expect(large?.body.resultats[3]).toMatchObject({
      index: 3,
      ok: false,
      erreur: { code: 'EMPLACEMENT_INTROUVABLE' },
    });
    expect(large?.body.resultats[1].avertissements).toContain(
      'REMPLACE_PAR_UN_SCAN_PLUS_RECENT',
    );
    expect(large?.body.resultats[2].ligne.statutLigne).toBe('DEPLACE');
    expect(large?.body.resultats[1].ligne.id).toBe(
      large?.body.resultats[2].ligne.id,
    );

    const progress = await http(manager.token)
      .get(`${API}/campagnes-inventaire/${campaign.id}/avancement`)
      .expect(200);
    expect(progress.body).toMatchObject({
      total: 3,
      traitees: 3,
      surplus: 198,
    });

    const tooMany = await http(agentA.token)
      .post(url)
      .send({ scans: [...mixed, ...unknown(1)] })
      .expect(422);
    expect(tooMany.body.details.code).toBe('LOT_TROP_VOLUMINEUX');
    await http(agentA.token).post(url).send({ scans: [] }).expect(400);
  });

  // ------------------------------------------------------- gap application

  it('ignore les biens transférés ou sortis sans bloquer les autres écarts', async () => {
    const area = await newArea();
    const [free, locked, exited, again] = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const campaign = await startedCampaign(area, []);
    const moved = area.placeIds[1];
    for (const asset of [free, locked, exited, again]) {
      await scan(manager.token, campaign.id, {
        codeBarre: asset.codeBien,
        emplacementConstateId: moved,
      });
    }
    await validateAll(campaign.id);

    await submitTransfer(locked, area.placeIds[1]);
    await exitAsset(exited);
    const lineIds = (await lines(manager.token, campaign.id, {})).map(
      (line) => line.id,
    );
    expect(lineIds).toHaveLength(4);

    const result = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/ecarts/appliquer`)
      .send({})
      .expect(200);
    expect(result.body.appliquees).toBe(2);
    expect(result.body.sansEffet).toBe(0);
    expect(
      (result.body.ignorees as { code: string; codeBien: string }[])
        .map((item) => [item.codeBien, item.code])
        .sort(),
    ).toEqual(
      [
        [locked.codeBien, 'BIEN_DANS_TRANSFERT_ACTIF'],
        [exited.codeBien, 'BIEN_SORTI'],
      ].sort(),
    );
    expect((await getAsset(free.id)).emplacementId).toBe(moved);
    expect((await getAsset(again.id)).emplacementId).toBe(moved);
    expect((await getAsset(locked.id)).emplacementId).toBe(area.placeIds[0]);
    const remaining = await lines(manager.token, campaign.id, {});
    expect(
      remaining.filter((line) => line.ecartAppliqueLe === null),
    ).toHaveLength(2);
  });

  it('applique tout ou rien : un échec d’audit annule biens, journal et lignes', async () => {
    const area = await newArea();
    const assets = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const campaign = await startedCampaign(area, []);
    for (const asset of assets) {
      await scan(manager.token, campaign.id, {
        codeBarre: asset.codeBien,
        emplacementConstateId: area.placeIds[1],
      });
    }
    await validateAll(campaign.id);
    const auditBefore = await Promise.all(assets.map((a) => auditCount(a.id)));

    const audit = harness.app.get(AuditService);
    const original = audit.record.bind(audit);
    let calls = 0;
    const spy = jest
      .spyOn(audit, 'record')
      .mockImplementation((manager, input) => {
        calls += 1;
        if (calls === assets.length) {
          return Promise.reject(new Error('échec simulé du journal'));
        }
        return original(manager, input);
      });
    try {
      await http(manager.token)
        .post(`${API}/campagnes-inventaire/${campaign.id}/ecarts/appliquer`)
        .send({})
        .expect(500);
    } finally {
      spy.mockRestore();
    }
    expect(calls).toBe(assets.length);
    for (const [index, asset] of assets.entries()) {
      const current = await getAsset(asset.id);
      expect(current.emplacementId).toBe(area.placeIds[0]);
      expect(current.version).toBe(asset.version);
      expect(await auditCount(asset.id)).toBe(auditBefore[index]);
    }
    const untouched = await lines(manager.token, campaign.id, {});
    expect(untouched.every((line) => line.ecartAppliqueLe === null)).toBe(true);

    const retry = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/ecarts/appliquer`)
      .send({})
      .expect(200);
    expect(retry.body.appliquees).toBe(3);
  });

  it('applique les écarts une seule fois sous concurrence', async () => {
    const area = await newArea();
    const assets = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const campaign = await startedCampaign(area, []);
    for (const asset of assets) {
      await scan(manager.token, campaign.id, {
        codeBarre: asset.codeBien,
        emplacementConstateId: area.placeIds[1],
      });
    }
    await validateAll(campaign.id);
    const url = `${API}/campagnes-inventaire/${campaign.id}/ecarts/appliquer`;
    const results = await Promise.all(
      [0, 1].map(() => http(manager.token).post(url).send({})),
    );
    expect(results.map((res) => res.status)).toEqual([200, 200]);
    const applied = results.reduce(
      (sum, res) => sum + (res.body.appliquees as number),
      0,
    );
    expect(applied).toBe(2);
    for (const asset of assets) {
      expect((await getAsset(asset.id)).version).toBe(asset.version + 1);
    }
  });

  it('clôture tout ou rien et laisse valider et appliquer après coup', async () => {
    const area = await newArea();
    const [a, b] = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const campaign = await startedCampaign(area, []);
    await scan(manager.token, campaign.id, {
      codeBarre: a.codeBien,
      emplacementConstateId: area.placeIds[1],
    });
    const running = await getCampaign(manager.token, campaign.id);
    const url = `${API}/campagnes-inventaire/${campaign.id}`;

    const spy = jest
      .spyOn(
        CampaignsService.prototype as unknown as {
          saveHeader: () => Promise<void>;
        },
        'saveHeader',
      )
      .mockRejectedValueOnce(new Error('échec simulé'));
    try {
      await http(manager.token)
        .post(`${url}/cloturer`)
        .send({ version: running.version, forcer: true })
        .expect(500);
    } finally {
      spy.mockRestore();
    }
    const intact = await getCampaign(manager.token, campaign.id);
    expect(intact.statut).toBe('EN_COURS');
    expect(intact.version).toBe(running.version);
    expect(intact.avancement.parStatut.A_VERIFIER).toBe(1);
    expect(intact.avancement.parStatut.NON_TROUVE).toBe(0);

    const closed = await http(manager.token)
      .post(`${url}/cloturer`)
      .send({ version: running.version, forcer: true })
      .expect(201);
    expect(closed.body.statut).toBe('CLOTUREE');
    expect(closed.body.avancement.parStatut.NON_TROUVE).toBe(1);
    await validateAll(campaign.id);
    const result = await http(manager.token)
      .post(`${url}/ecarts/appliquer`)
      .send({})
      .expect(200);
    expect(result.body).toEqual({ appliquees: 1, sansEffet: 1, ignorees: [] });
    expect((await getAsset(a.id)).emplacementId).toBe(area.placeIds[1]);
    expect((await getAsset(b.id)).emplacementId).toBe(area.placeIds[0]);
  });

  // ------------------------------------------------------------ scope, lists

  it('limite la visibilité au périmètre, aux agents affectés et aux administrateurs', async () => {
    const area = await newArea();
    await createAsset(area, 0);
    const campaign = await createCampaign({
      perimetres: [perimeter(area)],
      agents: [{ userId: roamer.id, roleCampagne: 'AGENT' }],
    });
    const url = `${API}/campagnes-inventaire/${campaign.id}`;
    await http(outsider.token).get(url).expect(404);
    await http(outsider.token).get(`${url}/lignes`).expect(404);
    await http(outsider.token).get(`${url}/avancement`).expect(404);
    await http(outsider.token).get(`${url}/ecarts`).expect(404);
    await http(outsider.token)
      .patch(url)
      .send({ version: 1, description: 'x' })
      .expect(404);
    await http(outsider.token)
      .post(`${url}/demarrer`)
      .send({ version: 1 })
      .expect(404);
    await http(outsider.token).delete(url).expect(404);
    const hidden = await http(outsider.token)
      .get(`${API}/campagnes-inventaire`)
      .query({ search: campaign.code })
      .expect(200);
    expect(hidden.body.data).toEqual([]);

    await http(roamer.token).get(url).expect(200);
    const visible = await http(roamer.token)
      .get(`${API}/campagnes-inventaire`)
      .query({ search: campaign.code })
      .expect(200);
    expect(
      (visible.body.data as { id: string }[]).map((item) => item.id),
    ).toEqual([campaign.id]);
    await http(adminToken).get(url).expect(200);
    await http(auditor.token).get(url).expect(200);
    const mine = await http(manager.token)
      .get(`${API}/campagnes-inventaire`)
      .query({ search: campaign.code })
      .expect(200);
    expect(mine.body.meta.total).toBe(1);
  });

  it('filtre, trie et pagine la liste avec un nombre de requêtes constant', async () => {
    const area = await newArea();
    await createAsset(area, 0);
    const planned = await createCampaign({ perimetres: [perimeter(area)] });
    const other = await createCampaign({
      perimetres: [perimeter(area)],
      libelle: 'Campagne filtrée',
    });
    const running = await act(manager.token, other, 'demarrer');
    const list = (query: Record<string, unknown>) =>
      http(auditor.token)
        .get(`${API}/campagnes-inventaire`)
        .query(query)
        .expect(200);

    const byStatus = await list({ statut: 'EN_COURS', search: other.code });
    expect(byStatus.body.data).toHaveLength(1);
    expect(byStatus.body.data[0]).toMatchObject({
      id: other.id,
      nombreLignes: 1,
      nombreTraitees: 0,
      tauxCouverture: 0,
    });
    const both = await list({ statut: 'EN_COURS,PLANIFIEE', siteId });
    const ids = (both.body.data as { id: string }[]).map((item) => item.id);
    expect(ids).toEqual(expect.arrayContaining([planned.id, other.id]));
    const asc = await list({ sort: 'code:asc', limit: 100 });
    const codes = (asc.body.data as { code: string }[]).map(
      (item) => item.code,
    );
    expect([...codes].sort()).toEqual(codes);
    const page = await list({ limit: 1, page: 2, sort: 'code:asc' });
    expect(page.body.data).toHaveLength(1);
    expect(page.body.meta).toMatchObject({ page: 2, limit: 1 });
    const filtered = await list({
      responsableId: manager.id,
      du: '2026-12-01',
      au: '2026-12-01',
    });
    expect(filtered.body.meta.total).toBeGreaterThanOrEqual(2);
    await http(auditor.token)
      .get(`${API}/campagnes-inventaire`)
      .query({ sort: 'inconnu:asc' })
      .expect(422);
    await http(auditor.token)
      .get(`${API}/campagnes-inventaire`)
      .query({ statut: 'INCONNU' })
      .expect(400);

    const small = await countQueries(() => list({ limit: 1 }));
    const large = await countQueries(() => list({ limit: 100 }));
    const reads = (sql: string[]) =>
      sql.filter((statement) => statement.includes('/* campagnes-'));
    expect(reads(small)).toHaveLength(2);
    expect(reads(large)).toHaveLength(2);
    expect(running.statut).toBe('EN_COURS');
  });

  it('liste lignes, écarts et avancement avec filtres et résumé', async () => {
    const area = await newArea();
    const [x, y, z] = await Promise.all([
      createAsset(area, 0),
      createAsset(area, 0),
      createAsset(area, 0),
    ]);
    const campaign = await startedCampaign(area, []);
    await scan(manager.token, campaign.id, {
      codeBarre: x.codeBien,
      emplacementConstateId: area.placeIds[0],
    });
    await scan(manager.token, campaign.id, {
      codeBarre: y.codeBien,
      emplacementConstateId: area.placeIds[1],
    });
    const url = `${API}/campagnes-inventaire/${campaign.id}`;
    const all = await lines(auditor.token, campaign.id, {
      sort: 'codeBien:asc',
    });
    expect(all).toHaveLength(3);
    expect(all.map((line) => line.bien?.codeBien)).toEqual(
      [x, y, z].map((asset) => asset.codeBien).sort(),
    );
    const gaps = await http(auditor.token).get(`${url}/ecarts`).expect(200);
    expect(gaps.body.data).toHaveLength(1);
    expect(gaps.body.resume.parType.DEPLACE).toBe(1);
    const search = await lines(auditor.token, campaign.id, {
      search: z.codeBien,
    });
    expect(search).toHaveLength(1);
    expect(search[0].statutLigne).toBe('A_VERIFIER');
    const none = await lines(auditor.token, campaign.id, {
      statut: 'TROUVE,DEPLACE',
      ecartValide: true,
    });
    expect(none).toEqual([]);
    await http(auditor.token)
      .get(`${url}/lignes`)
      .query({ sort: 'inconnu:asc' })
      .expect(422);
    await http(auditor.token)
      .get(`${url}/lignes`)
      .query({ ecartValide: 'peut-etre' })
      .expect(400);

    const small = await countQueries(() =>
      http(auditor.token).get(`${url}/lignes`).query({ limit: 1 }).expect(200),
    );
    const large = await countQueries(() =>
      http(auditor.token)
        .get(`${url}/lignes`)
        .query({ limit: 100 })
        .expect(200),
    );
    expect(small.length).toBe(large.length);
  });

  // ----------------------------------------------------------- documents

  it('gère les pièces jointes de la campagne', async () => {
    const area = await newArea();
    await createAsset(area, 0);
    const campaign = await createCampaign({ perimetres: [perimeter(area)] });
    const url = `${API}/campagnes-inventaire/${campaign.id}`;
    const file = Buffer.from(`%PDF-1.4\nPV ${randomBytes(4).toString('hex')}`);
    const upload = (token: string) =>
      http(token)
        .post(`${url}/documents`)
        .field('typeDocument', 'PV_RECEPTION')
        .attach('fichier', file, {
          filename: 'pv.pdf',
          contentType: 'application/pdf',
        });

    await upload(auditor.token).expect(403);
    await upload(outsider.token).expect(404);
    await http(manager.token)
      .post(`${url}/documents`)
      .field('typeDocument', 'PV_RECEPTION')
      .expect(422);
    await http(manager.token)
      .post(`${url}/documents`)
      .field('typeDocument', 'PV_RECEPTION')
      .attach('fichier', Buffer.from('MZ pas un document'), 'virus.exe')
      .expect(415);
    const uploaded = await upload(manager.token).expect(201);
    const duplicate = await upload(manager.token).expect(409);
    expect(duplicate.body.details.code).toBe('DOCUMENT_DEJA_JOINT');
    expect(duplicate.body.message).toContain('cette campagne');

    const listed = await http(auditor.token)
      .get(`${url}/documents`)
      .expect(200);
    expect(listed.body.data).toHaveLength(1);
    expect(JSON.stringify(listed.body)).not.toMatch(/storage|chemin|hash/i);
    const detail = await getCampaign(auditor.token, campaign.id);
    expect(detail.documents).toHaveLength(1);
    const downloaded = await binary(
      `${API}/documents/${uploaded.body.id}/download`,
      auditor.token,
    );
    expect(Buffer.from(downloaded.body as Buffer).equals(file)).toBe(true);
    await http(outsider.token)
      .get(`${API}/documents/${uploaded.body.id}/download`)
      .expect(404);

    await http(auditor.token)
      .delete(`${url}/documents/${uploaded.body.id}`)
      .expect(403);
    await http(manager.token)
      .delete(`${url}/documents/${uploaded.body.id}`)
      .expect(204);
    await http(manager.token)
      .delete(`${url}/documents/${uploaded.body.id}`)
      .expect(404);

    const reattached = await upload(manager.token).expect(201);
    const running = await act(manager.token, campaign, 'demarrer');
    // A running campaign still lets its pieces be withdrawn.
    await http(manager.token)
      .delete(`${url}/documents/${reattached.body.id}`)
      .expect(204);
    const fresh = Buffer.from(
      `%PDF-1.4\nfinal ${randomBytes(4).toString('hex')}`,
    );
    const second = await http(manager.token)
      .post(`${url}/documents`)
      .field('typeDocument', 'AUTRE')
      .attach('fichier', fresh, {
        filename: 'final.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    await act(manager.token, running, 'cloturer', { forcer: true });
    const closed = await http(manager.token)
      .delete(`${url}/documents/${second.body.id}`)
      .expect(409);
    expect(closed.body.details.code).toBe('TRANSITION_INVALIDE');
    await upload(manager.token).expect(201);

    const cancelled = await createCampaign({ perimetres: [perimeter(area)] });
    await http(manager.token)
      .post(`${API}/campagnes-inventaire/${cancelled.id}/annuler`)
      .send({ version: cancelled.version })
      .expect(201);
    const refused = await http(manager.token)
      .post(`${API}/campagnes-inventaire/${cancelled.id}/documents`)
      .field('typeDocument', 'AUTRE')
      .attach('fichier', file, {
        filename: 'pv.pdf',
        contentType: 'application/pdf',
      })
      .expect(409);
    expect(refused.body.details.code).toBe('TRANSITION_INVALIDE');
  });

  // ----------------------------------------------------------------- helpers

  function http(token: string) {
    const server = harness.app.getHttpServer();
    return {
      get: (url: string) =>
        request(server)
          .get(url)
          .set(...bearer({ accessToken: token })),
      post: (url: string) =>
        request(server)
          .post(url)
          .set(...bearer({ accessToken: token })),
      put: (url: string) =>
        request(server)
          .put(url)
          .set(...bearer({ accessToken: token })),
      patch: (url: string) =>
        request(server)
          .patch(url)
          .set(...bearer({ accessToken: token })),
      delete: (url: string) =>
        request(server)
          .delete(url)
          .set(...bearer({ accessToken: token })),
    };
  }

  function randomUuid(): string {
    return `00000000-0000-4000-8000-${randomBytes(6).toString('hex')}`;
  }

  async function createLocation(site: string, code: string): Promise<string> {
    const response = await http(adminToken)
      .post(`${API}/localisations`)
      .send({ code: code.slice(0, 15), nom: 'Lieu', siteId: site })
      .expect(201);
    return response.body.id as string;
  }

  async function createCategory(): Promise<string> {
    const prefix = `K${suffix}`;
    const family = await http(adminToken)
      .post(`${API}/familles-biens`)
      .send({ code: `F${suffix}`, libelle: 'Famille', nature: 'AUTRE' })
      .expect(201);
    const category = await http(adminToken)
      .post(`${API}/categories-biens`)
      .send({
        code: prefix,
        libelle: `Catégorie ${suffix}`,
        familleId: family.body.id,
        prefixeCode: prefix,
        dureeAmortissementDefautMois: 36,
        tauxDefaut: 20,
      })
      .expect(201);
    return category.body.id as string;
  }

  /** A fresh zone with two places: each test inventories its own zone. */
  async function newArea(location: string = locationId): Promise<Area> {
    areaCount += 1;
    const tag = `${areaCount}${suffix}`;
    const zone = await http(adminToken)
      .post(`${API}/zones`)
      .send({
        code: `Z${tag}`.slice(0, 15),
        nom: `Zone ${tag}`,
        localisationId: location,
      })
      .expect(201);
    const placeIds: string[] = [];
    for (const rank of ['A', 'B']) {
      const place = await http(adminToken)
        .post(`${API}/emplacements`)
        .send({
          code: `P${rank}${tag}`.slice(0, 15),
          nom: `Emplacement ${rank}${tag}`,
          zoneId: zone.body.id,
        })
        .expect(201);
      placeIds.push(place.body.id as string);
    }
    return { zoneId: zone.body.id as string, placeIds };
  }

  function perimeter(area: Area, site: string = siteId) {
    return {
      siteId: site,
      localisationId: site === siteId ? locationId : otherLocationId,
      zoneId: area.zoneId,
    };
  }

  async function userSession(
    roleCode: string,
    siteIds: string[],
  ): Promise<Session> {
    const password = generatePassword();
    const email = uniqueEmail(roleCode.toLowerCase());
    const roleId = await roleIdByCode(harness.dataSource, roleCode);
    const created = await http(adminToken)
      .post(`${API}/users`)
      .send({
        nom: 'Test',
        prenom: roleCode,
        email,
        motDePasse: password,
        roleIds: [roleId],
        siteIds,
      })
      .expect(201);
    const session = await loginWithPasswordChanged(
      harness.app,
      email,
      password,
    );
    return { token: session.tokens.accessToken, id: created.body.id as string };
  }

  async function createAsset(
    area: Area,
    placeIndex: number,
  ): Promise<AssetBody> {
    serial += 1;
    const response = await http(adminToken)
      .post(`${API}/biens`)
      .send({
        designation: `Bien inventaire ${serial}`,
        categorieId: categoryId,
        emplacementId: area.placeIds[placeIndex],
        dateAcquisition: '2026-01-15',
        valeurAcquisition: 1000,
        marque: 'ACME',
        etat: 'BON',
        numeroSerie: `INV-${suffix}-${serial}-${randomBytes(2).toString('hex')}`,
        genererCodeBarre: true,
      })
      .expect(201);
    return response.body as AssetBody;
  }

  async function getAsset(id: string): Promise<AssetBody> {
    const response = await http(adminToken)
      .get(`${API}/biens/${id}`)
      .expect(200);
    return response.body as AssetBody;
  }

  async function exitAsset(asset: AssetBody): Promise<void> {
    const current = await getAsset(asset.id);
    await http(adminToken)
      .post(`${API}/biens/${asset.id}/sortie`)
      .send({
        statut: 'MIS_AU_REBUT',
        dateSortie: '2026-03-01',
        motifSortie: 'Obsolète',
        version: current.version,
      })
      .expect((res) => expect(res.status).toBeLessThan(300));
  }

  async function createCampaign(
    overrides: Record<string, unknown> = {},
  ): Promise<CampaignBody> {
    const response = await http(manager.token)
      .post(`${API}/campagnes-inventaire`)
      .send({
        libelle: 'Inventaire de test',
        dateDebut: '2026-12-01',
        dateFin: '2026-12-31',
        responsableId: manager.id,
        ...overrides,
      })
      .expect(201);
    return response.body as CampaignBody;
  }

  async function getCampaign(token: string, id: string): Promise<CampaignBody> {
    const response = await http(token)
      .get(`${API}/campagnes-inventaire/${id}`)
      .expect(200);
    return response.body as CampaignBody;
  }

  async function startedCampaign(
    area: Area,
    agents: Record<string, unknown>[],
  ): Promise<CampaignBody> {
    const created = await createCampaign({
      perimetres: [perimeter(area)],
      agents,
    });
    return act(manager.token, created, 'demarrer');
  }

  async function act(
    token: string,
    campaign: Pick<CampaignBody, 'id' | 'version'>,
    verb: string,
    extra: Record<string, unknown> = {},
  ): Promise<CampaignBody> {
    const response = await http(token)
      .post(`${API}/campagnes-inventaire/${campaign.id}/${verb}`)
      .send({ version: campaign.version, ...extra })
      .expect(201);
    return response.body as CampaignBody;
  }

  async function scan(
    token: string,
    campaignId: string,
    body: Record<string, unknown>,
  ) {
    const response = await http(token)
      .post(`${API}/campagnes-inventaire/${campaignId}/scans`)
      .send(body)
      .expect(201);
    return response.body as ScanBody;
  }

  async function lines(
    token: string,
    campaignId: string,
    query: Record<string, unknown>,
  ): Promise<LineBody[]> {
    const response = await http(token)
      .get(`${API}/campagnes-inventaire/${campaignId}/lignes`)
      .query({ limit: 100, ...query })
      .expect(200);
    return response.body.data as LineBody[];
  }

  /** Validates every gap of the campaign as the manager. */
  async function validateAll(campaignId: string): Promise<void> {
    const gaps = await http(manager.token)
      .get(`${API}/campagnes-inventaire/${campaignId}/ecarts`)
      .query({ limit: 100 })
      .expect(200);
    for (const line of gaps.body.data as { id: string }[]) {
      await http(manager.token)
        .post(
          `${API}/campagnes-inventaire/${campaignId}/ecarts/${line.id}/valider`,
        )
        .send({})
        .expect(200);
    }
  }

  async function submitTransfer(
    asset: AssetBody,
    destination: string,
  ): Promise<{ id: string; version: number }> {
    const created = await http(requester.token)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Déplacement pendant l’inventaire',
        emplacementDestinationId: destination,
        lignes: [{ bienId: asset.id }],
      })
      .expect(201);
    const submitted = await http(requester.token)
      .post(`${API}/transferts/${created.body.id}/soumettre`)
      .send({ version: created.body.version })
      .expect(201);
    return { id: submitted.body.id, version: submitted.body.version };
  }

  async function transferTo(asset: AssetBody, destination: string) {
    const submitted = await submitTransfer(asset, destination);
    const validated = await http(responsable.token)
      .post(`${API}/transferts/${submitted.id}/valider`)
      .send({ version: submitted.version })
      .expect(201);
    await http(manager.token)
      .post(`${API}/transferts/${submitted.id}/executer`)
      .send({ version: validated.body.version })
      .expect(201);
  }

  async function auditCount(assetId: string): Promise<number> {
    const [row] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM journal_audit_biens WHERE bien_id = $1`,
      [assetId],
    );
    return row?.n ?? 0;
  }

  async function campaignCount(): Promise<number> {
    const [row] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM campagnes_inventaire`,
    );
    return row?.n ?? 0;
  }

  async function binary(url: string, token: string) {
    return request(harness.app.getHttpServer())
      .get(url)
      .set(...bearer({ accessToken: token }))
      .buffer(true)
      .parse(readBuffer as never)
      .expect(200);
  }

  /** Every statement sent to PostgreSQL, whether inside a transaction or not. */
  async function countQueries(
    run: () => PromiseLike<unknown>,
  ): Promise<string[]> {
    const sql: string[] = [];
    const original = PostgresQueryRunner.prototype.query;
    const spy = jest
      .spyOn(PostgresQueryRunner.prototype, 'query')
      .mockImplementation(function (
        this: PostgresQueryRunner,
        ...args: Parameters<typeof original>
      ) {
        sql.push(String(args[0]));
        return original.apply(this, args);
      });
    try {
      await run();
      return sql;
    } finally {
      spy.mockRestore();
    }
  }
});

function readBuffer(
  res: IncomingMessage,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer | string) => chunks.push(Buffer.from(chunk)));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}
