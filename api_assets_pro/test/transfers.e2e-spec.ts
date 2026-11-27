import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { Logger } from '@nestjs/common';
import request from 'supertest';
import {
  API,
  bearer,
  createTestApp,
  generatePassword,
  loginWithPasswordChanged,
  resetAndSeed,
  roleIdByCode,
  TestApp,
  uniqueEmail,
} from './utils/security-fixtures';

interface Graph {
  siteId: string;
  placeIds: string[];
  depotId: string;
  categoryId: string;
  prefix: string;
}

interface Session {
  token: string;
  id: string;
}

interface TransferBody {
  id: string;
  reference: string;
  type: string;
  statut: string;
  version: number;
  commentaireValidation: string | null;
  serviceSource: { id: string } | null;
  lignes: { bien: { id: string; codeBien: string } }[];
  documents: { id: string }[];
}

interface AssetBody {
  id: string;
  version: number;
  codeBien: string;
  emplacementId: string;
  serviceId: string | null;
  responsableId: string | null;
  statut: string;
}

describe('Transferts — circuit, exécution atomique, périmètre et pièces (e2e)', () => {
  let harness: TestApp;
  let adminToken: string;
  let manager: Session;
  let requester: Session;
  let approver: Session;
  let auditor: Session;
  let agent: Session;
  let outsider: Session;
  let graph: Graph;
  let other: Graph;
  let serviceOne: string;
  let serviceTwo: string;
  let serial = 0;

  beforeAll(async () => {
    harness = await createTestApp();
    const admin = await resetAndSeed(harness.dataSource);
    const session = await loginWithPasswordChanged(
      harness.app,
      admin.email,
      admin.password,
    );
    adminToken = session.tokens.accessToken;
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    graph = await scaffold(suffix);
    other = await scaffold(`${suffix}B`.slice(0, 6));
    manager = await userSession('GESTIONNAIRE_PATRIMOINE', [graph.siteId]);
    requester = await userSession('RESPONSABLE_SERVICE', [graph.siteId]);
    approver = await userSession('RESPONSABLE_SERVICE', [graph.siteId]);
    auditor = await userSession('AUDITEUR', [graph.siteId]);
    agent = await userSession('AGENT_INVENTAIRE', [graph.siteId]);
    outsider = await userSession('RESPONSABLE_SERVICE', [other.siteId]);
    serviceOne = await createService(`SA${suffix}`);
    serviceTwo = await createService(`SB${suffix}`);
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it('exécute un transfert de bout en bout et journalise chaque bien', async () => {
    const assets = await Promise.all([
      createAsset(),
      createAsset(),
      createAsset(),
    ]);
    const created = await createTransfer(requester.token, {
      type: 'TRANSFERT',
      motif: 'Réorganisation du plateau',
      emplacementDestinationId: graph.placeIds[1],
      serviceDestinationId: serviceTwo,
      lignes: assets.map((asset) => ({ bienId: asset.id })),
    });
    expect(created.reference).toMatch(/^TRF-\d{4}-\d{5}$/);
    expect(created.statut).toBe('BROUILLON');
    expect(created.lignes).toHaveLength(3);
    expect(created.serviceSource?.id).toBe(serviceOne);
    expect(created.id[14]).toBe('7');

    const edited = await http(requester.token)
      .patch(`${API}/transferts/${created.id}`)
      .send({ version: created.version, motif: 'Réorganisation validée' })
      .expect(200);
    const editedVersion = (edited.body as TransferBody).version;
    expect(editedVersion).toBe(created.version + 1);
    const stale = await http(requester.token)
      .patch(`${API}/transferts/${created.id}`)
      .send({ version: created.version, motif: 'Périmé' })
      .expect(409);
    expect(stale.body.details.code).toBe('CONFLIT_VERSION');

    const submitted = await action(
      requester.token,
      created.id,
      'soumettre',
      editedVersion,
      201,
    );
    expect(submitted.statut).toBe('SOUMIS');

    const selfValidation = await http(requester.token)
      .post(`${API}/transferts/${created.id}/valider`)
      .send({ version: submitted.version })
      .expect(403);
    expect(selfValidation.body.details.code).toBe('AUTO_VALIDATION_INTERDITE');
    await http(requester.token)
      .post(`${API}/transferts/${created.id}/rejeter`)
      .send({ version: submitted.version, motif: 'Moi-même' })
      .expect(403);

    const validated = await action(
      approver.token,
      created.id,
      'valider',
      submitted.version,
      201,
      { commentaire: 'Accord' },
    );
    expect(validated.statut).toBe('VALIDE');
    await http(approver.token)
      .post(`${API}/transferts/${created.id}/executer`)
      .send({ version: validated.version })
      .expect(403);

    const executed = await action(
      manager.token,
      created.id,
      'executer',
      validated.version,
      201,
    );
    expect(executed.statut).toBe('EXECUTE');

    for (const asset of assets) {
      const moved = await getAsset(asset.id);
      expect(moved.emplacementId).toBe(graph.placeIds[1]);
      expect(moved.serviceId).toBe(serviceTwo);
      expect(moved.responsableId).toBe(manager.id);
      expect(moved.version).toBe(asset.version + 1);
      const history = await http(adminToken)
        .get(`${API}/biens/${asset.id}/historique`)
        .expect(200);
      const entries = (
        history.body.data as {
          action: string;
          champsModifies: string[];
          referenceExterne: string;
          transfert: { id: string; reference: string } | null;
          libelles: { emplacementId?: { nouvelles?: string } };
        }[]
      ).filter((line) => line.action === 'TRANSFERT');
      expect(entries).toHaveLength(1);
      expect(entries[0].referenceExterne).toBe(created.id);
      expect(entries[0].transfert).toEqual({
        id: created.id,
        reference: created.reference,
      });
      expect([...entries[0].champsModifies].sort()).toEqual([
        'emplacementId',
        'serviceId',
      ]);
      expect(entries[0].libelles.emplacementId?.nouvelles).toBe(
        'Emplacement 2',
      );
    }

    const removal = await http(manager.token)
      .delete(`${API}/transferts/${created.id}`)
      .expect(409);
    expect(removal.body.details.code).toBe('TRANSITION_INVALIDE');
    const again = await http(manager.token)
      .post(`${API}/transferts/${created.id}/executer`)
      .send({ version: executed.version })
      .expect(409);
    expect(again.body.details.code).toBe('TRANSITION_INVALIDE');
  });

  it('refuse les transitions invalides et vérifie la version à chaque action', async () => {
    const asset = await createAsset();
    const draft = await createTransfer(requester.token, simpleMove([asset]));
    for (const verb of ['valider', 'executer']) {
      const response = await http(manager.token)
        .post(`${API}/transferts/${draft.id}/${verb}`)
        .send({ version: draft.version })
        .expect(409);
      expect(response.body.details.code).toBe('TRANSITION_INVALIDE');
    }
    const staleSubmit = await http(requester.token)
      .post(`${API}/transferts/${draft.id}/soumettre`)
      .send({ version: draft.version + 3 })
      .expect(409);
    expect(staleSubmit.body.details.code).toBe('CONFLIT_VERSION');
    await http(requester.token)
      .post(`${API}/transferts/${draft.id}/soumettre`)
      .send({})
      .expect(400);

    const submitted = await action(
      requester.token,
      draft.id,
      'soumettre',
      draft.version,
      201,
    );
    const twice = await http(requester.token)
      .post(`${API}/transferts/${draft.id}/soumettre`)
      .send({ version: submitted.version })
      .expect(409);
    expect(twice.body.details.code).toBe('TRANSITION_INVALIDE');
    const edit = await http(requester.token)
      .patch(`${API}/transferts/${draft.id}`)
      .send({ version: submitted.version, motif: 'Trop tard' })
      .expect(409);
    expect(edit.body.details.code).toBe('TRANSITION_INVALIDE');

    const blocked = await http(requester.token)
      .post(`${API}/transferts`)
      .send(simpleMove([asset]))
      .expect(409);
    expect(blocked.body.details.code).toBe('BIEN_DANS_TRANSFERT_ACTIF');
    expect(blocked.body.details.transfertReference).toBe(draft.reference);

    const cancelled = await action(
      requester.token,
      draft.id,
      'annuler',
      submitted.version,
      201,
      { motif: 'Plus nécessaire' },
    );
    expect(cancelled.statut).toBe('ANNULE');
    expect(cancelled.commentaireValidation).toContain('Plus nécessaire');
    await http(requester.token)
      .post(`${API}/transferts/${draft.id}/annuler`)
      .send({ version: cancelled.version })
      .expect(409);
  });

  it('rejette avec un motif obligatoire, puis libère les biens', async () => {
    const asset = await createAsset();
    const draft = await createTransfer(requester.token, simpleMove([asset]));
    const submitted = await action(
      requester.token,
      draft.id,
      'soumettre',
      draft.version,
      201,
    );
    await http(approver.token)
      .post(`${API}/transferts/${draft.id}/rejeter`)
      .send({ version: submitted.version })
      .expect(400);
    const rejected = await action(
      approver.token,
      draft.id,
      'rejeter',
      submitted.version,
      201,
      { motif: 'Budget indisponible' },
    );
    expect(rejected.statut).toBe('REJETE');
    expect(rejected.commentaireValidation).toBe('Budget indisponible');

    const next = await createTransfer(requester.token, simpleMove([asset]));
    expect(next.statut).toBe('BROUILLON');

    await http(requester.token)
      .delete(`${API}/transferts/${draft.id}`)
      .expect(403);
    await http(manager.token)
      .delete(`${API}/transferts/${draft.id}`)
      .expect(204);
    await http(manager.token).get(`${API}/transferts/${draft.id}`).expect(404);
    await http(requester.token)
      .post(`${API}/transferts/${draft.id}/restore`)
      .expect(403);
    const restored = await http(manager.token)
      .post(`${API}/transferts/${draft.id}/restore`)
      .expect(201);
    expect(restored.body.statut).toBe('REJETE');
    const already = await http(manager.token)
      .post(`${API}/transferts/${draft.id}/restore`)
      .expect(409);
    expect(already.body.details.code).toBe('DEJA_ACTIF');
  });

  it('applique les règles propres à chaque type de transfert', async () => {
    const asset = await createAsset();
    const send = (body: Record<string, unknown>) =>
      http(requester.token)
        .post(`${API}/transferts`)
        .send({ motif: 'Règle', lignes: [{ bienId: asset.id }], ...body });

    await send({ type: 'TRANSFERT' }).expect(422);
    await send({ type: 'AFFECTATION' }).expect(422);
    await send({ type: 'RETOUR' }).expect(422);
    const noEntrepot = await send({
      type: 'RETOUR',
      emplacementDestinationId: graph.placeIds[1],
    }).expect(422);
    expect(noEntrepot.body.details.code).toBe('RETOUR_HORS_ENTREPOT');
    await send({
      type: 'RETOUR',
      emplacementDestinationId: graph.depotId,
      responsableDestinationId: approver.id,
    }).expect(422);
    const noEffect = await send({
      type: 'TRANSFERT',
      emplacementDestinationId: graph.placeIds[0],
    }).expect(422);
    expect(noEffect.body.details.code).toBe('TRANSFERT_SANS_EFFET');
    await http(requester.token)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Doublon',
        emplacementDestinationId: graph.placeIds[1],
        lignes: [{ bienId: asset.id }, { bienId: asset.id }],
      })
      .expect(422);
    await http(requester.token)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Vide',
        emplacementDestinationId: graph.placeIds[1],
        lignes: [],
      })
      .expect(400);
    await http(requester.token)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Inconnu',
        emplacementDestinationId: graph.placeIds[1],
        lignes: [{ bienId: randomUUID() }],
      })
      .expect(404);

    const assignment = await createTransfer(requester.token, {
      type: 'AFFECTATION',
      motif: 'Nouvel usager',
      responsableDestinationId: approver.id,
      lignes: [{ bienId: asset.id }],
    });
    await runToExecution(assignment, requester, approver, manager);
    const assigned = await getAsset(asset.id);
    expect(assigned.responsableId).toBe(approver.id);
    expect(assigned.emplacementId).toBe(graph.placeIds[0]);
    expect(assigned.serviceId).toBe(serviceOne);

    const giveBack = await createTransfer(requester.token, {
      type: 'RETOUR',
      motif: 'Fin de mission',
      emplacementDestinationId: graph.depotId,
      lignes: [{ bienId: asset.id }],
    });
    await runToExecution(giveBack, requester, approver, manager);
    const returned = await getAsset(asset.id);
    expect(returned.emplacementId).toBe(graph.depotId);
    expect(returned.responsableId).toBeNull();
    expect(returned.serviceId).toBe(serviceOne);
  });

  it('refuse l’exécution d’un bien modifié ou sorti depuis la demande', async () => {
    const drifted = await createAsset();
    const exited = await createAsset();
    const first = await createTransfer(requester.token, simpleMove([drifted]));
    const second = await createTransfer(requester.token, simpleMove([exited]));
    const readyFirst = await validate(first);
    const readySecond = await validate(second);

    await harness.dataSource.query(
      `UPDATE biens_immos SET emplacement_id = $2 WHERE id = $1`,
      [drifted.id, graph.depotId],
    );
    const drift = await http(manager.token)
      .post(`${API}/transferts/${first.id}/executer`)
      .send({ version: readyFirst.version })
      .expect(409);
    expect(drift.body.details.code).toBe('BIEN_MODIFIE_DEPUIS_LA_DEMANDE');
    expect(drift.body.details.champs).toContain('emplacementId');
    expect((await getAsset(drifted.id)).emplacementId).toBe(graph.depotId);

    await harness.dataSource.query(
      `UPDATE biens_immos SET statut = 'VOLE' WHERE id = $1`,
      [exited.id],
    );
    const terminal = await http(manager.token)
      .post(`${API}/transferts/${second.id}/executer`)
      .send({ version: readySecond.version })
      .expect(409);
    expect(terminal.body.details.code).toBe('BIEN_SORTI');
    await harness.dataSource.query(
      `UPDATE biens_immos SET statut = 'EN_STOCK' WHERE id = $1`,
      [exited.id],
    );
    const stillThere = await http(adminToken)
      .get(`${API}/transferts/${second.id}`)
      .expect(200);
    expect(stillThere.body.statut).toBe('VALIDE');
  });

  it('ne laisse passer qu’une seule soumission concurrente pour un même bien', async () => {
    const asset = await createAsset();
    const drafts = await Promise.all(
      Array.from({ length: 4 }, () =>
        createTransfer(requester.token, simpleMove([asset])),
      ),
    );
    const responses = await Promise.all(
      drafts.map((draft) =>
        http(requester.token)
          .post(`${API}/transferts/${draft.id}/soumettre`)
          .send({ version: draft.version }),
      ),
    );
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409]);
    for (const response of responses.filter((item) => item.status === 409)) {
      expect(response.body.details.code).toBe('BIEN_DANS_TRANSFERT_ACTIF');
    }
  });

  it('exécute tout ou rien : un échec d’audit annule le déplacement', async () => {
    const first = await createAsset();
    const second = await createAsset();
    const transfer = await createTransfer(
      requester.token,
      simpleMove([first, second]),
    );
    const ready = await validate(transfer);
    await harness.dataSource.query(`
      CREATE OR REPLACE FUNCTION asset_pro_test_block_transfer_audit()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.action = 'TRANSFERT' AND NEW.bien_id = '${second.id}' THEN
          RAISE EXCEPTION 'audit force';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await harness.dataSource.query(`
      DROP TRIGGER IF EXISTS asset_pro_test_block_transfer_audit ON journal_audit_biens;
      CREATE TRIGGER asset_pro_test_block_transfer_audit
      BEFORE INSERT ON journal_audit_biens
      FOR EACH ROW EXECUTE FUNCTION asset_pro_test_block_transfer_audit();
    `);
    try {
      await http(manager.token)
        .post(`${API}/transferts/${transfer.id}/executer`)
        .send({ version: ready.version })
        .expect(500);
      for (const asset of [first, second]) {
        const untouched = await getAsset(asset.id);
        expect(untouched.emplacementId).toBe(graph.placeIds[0]);
        expect(untouched.version).toBe(asset.version);
      }
      const [row] = await harness.dataSource.query<{ statut: string }[]>(
        `SELECT statut FROM transferts_biens WHERE id = $1`,
        [transfer.id],
      );
      expect(row?.statut).toBe('VALIDE');
      const [journal] = await harness.dataSource.query<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM journal_audit_biens
         WHERE action = 'TRANSFERT' AND reference_externe = $1`,
        [transfer.id],
      );
      expect(journal?.n).toBe(0);
    } finally {
      await harness.dataSource.query(
        `DROP TRIGGER IF EXISTS asset_pro_test_block_transfer_audit ON journal_audit_biens`,
      );
      await harness.dataSource.query(
        `DROP FUNCTION IF EXISTS asset_pro_test_block_transfer_audit()`,
      );
    }
    await action(manager.token, transfer.id, 'executer', ready.version, 201);
    expect((await getAsset(second.id)).emplacementId).toBe(graph.placeIds[1]);
  });

  it('signale sans bloquer un bien dans le périmètre d’une campagne en cours', async () => {
    const asset = await createAsset();
    const transfer = await createTransfer(requester.token, simpleMove([asset]));
    const ready = await validate(transfer);
    const code = `CAMP-${randomBytes(3).toString('hex').toUpperCase()}`;
    const [campaign] = await harness.dataSource.query<{ id: string }[]>(
      `INSERT INTO campagnes_inventaire (code, libelle, date_debut, date_fin, statut, responsable_id)
       VALUES ($1, 'Campagne de test', current_date, current_date + 7, 'EN_COURS', $2)
       RETURNING id`,
      [code, manager.id],
    );
    await harness.dataSource.query(
      `INSERT INTO campagnes_perimetres (campagne_id, site_id) VALUES ($1, $2)`,
      [campaign?.id, graph.siteId],
    );
    const warn = jest.spyOn(Logger.prototype, 'warn');
    try {
      await action(manager.token, transfer.id, 'executer', ready.version, 201);
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          campagne: code,
          transfert: transfer.reference,
          bienId: asset.id,
        }),
      );
    } finally {
      warn.mockRestore();
      await harness.dataSource.query(
        `DELETE FROM campagnes_perimetres WHERE campagne_id = $1`,
        [campaign?.id],
      );
      await harness.dataSource.query(
        `DELETE FROM campagnes_inventaire WHERE id = $1`,
        [campaign?.id],
      );
    }
  });

  it('cloisonne par périmètre et par rôle', async () => {
    const asset = await createAsset();
    const transfer = await createTransfer(requester.token, simpleMove([asset]));

    await http(outsider.token)
      .get(`${API}/transferts/${transfer.id}`)
      .expect(404);
    const hidden = await http(outsider.token)
      .get(`${API}/transferts`)
      .query({ search: transfer.reference })
      .expect(200);
    expect(hidden.body.data).toHaveLength(0);
    await http(outsider.token)
      .patch(`${API}/transferts/${transfer.id}`)
      .send({ version: transfer.version, motif: 'Intrus' })
      .expect(404);
    await http(outsider.token)
      .post(`${API}/transferts/${transfer.id}/soumettre`)
      .send({ version: transfer.version })
      .expect(404);
    await http(outsider.token)
      .post(`${API}/transferts`)
      .send(simpleMove([asset]))
      .expect(404);
    await http(requester.token)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Hors périmètre',
        emplacementDestinationId: other.placeIds[0],
        lignes: [{ bienId: asset.id }],
      })
      .expect(404);

    const crossSite = await http(adminToken)
      .post(`${API}/transferts`)
      .send({
        type: 'TRANSFERT',
        motif: 'Vers un autre site',
        emplacementDestinationId: other.placeIds[0],
        lignes: [{ bienId: asset.id }],
      })
      .expect(201);
    await http(outsider.token)
      .get(`${API}/transferts/${crossSite.body.id}`)
      .expect(200);
    await http(requester.token)
      .get(`${API}/transferts/${crossSite.body.id}`)
      .expect(200);
    await http(outsider.token)
      .post(`${API}/transferts/${crossSite.body.id}/soumettre`)
      .send({ version: crossSite.body.version })
      .expect(404);

    await http(auditor.token)
      .get(`${API}/transferts/${transfer.id}`)
      .expect(200);
    await http(auditor.token)
      .post(`${API}/transferts`)
      .send(simpleMove([asset]))
      .expect(403);
    await http(auditor.token)
      .post(`${API}/transferts/${transfer.id}/soumettre`)
      .send({ version: transfer.version })
      .expect(403);
    await http(agent.token).get(`${API}/transferts`).expect(403);
    await http(agent.token).get(`${API}/transferts/${transfer.id}`).expect(403);
    await http(requester.token)
      .get(`${API}/transferts/${randomUUID()}`)
      .expect(404);
    await http(requester.token)
      .get(`${API}/transferts/pas-un-uuid`)
      .expect(400);
  });

  it('gère les pièces jointes sans régression sur celles des biens', async () => {
    const asset = await createAsset();
    const transfer = await createTransfer(requester.token, simpleMove([asset]));
    const file = Buffer.from(`%PDF-1.4\nbon ${randomBytes(4).toString('hex')}`);
    const upload = (token: string, id: string) =>
      http(token)
        .post(`${API}/transferts/${id}/documents`)
        .field('typeDocument', 'AUTRE')
        .attach('fichier', file, {
          filename: 'bon.pdf',
          contentType: 'application/pdf',
        });

    await upload(auditor.token, transfer.id).expect(403);
    await upload(outsider.token, transfer.id).expect(404);
    const uploaded = await upload(requester.token, transfer.id).expect(201);
    const duplicate = await upload(requester.token, transfer.id).expect(409);
    expect(duplicate.body.details.code).toBe('DOCUMENT_DEJA_JOINT');
    expect(duplicate.body.message).toContain('ce transfert');

    const listed = await http(auditor.token)
      .get(`${API}/transferts/${transfer.id}/documents`)
      .expect(200);
    expect(listed.body.data).toHaveLength(1);
    const detail = await http(auditor.token)
      .get(`${API}/transferts/${transfer.id}`)
      .expect(200);
    expect(detail.body.documents).toHaveLength(1);

    const downloaded = await binary(
      `${API}/documents/${uploaded.body.id}/download`,
      manager.token,
    );
    expect(Buffer.from(downloaded.body as Buffer).equals(file)).toBe(true);
    await binary(
      `${API}/documents/${uploaded.body.id}/download`,
      auditor.token,
    );
    await http(outsider.token)
      .get(`${API}/documents/${uploaded.body.id}/download`)
      .expect(404);
    await http(agent.token)
      .get(`${API}/documents/${uploaded.body.id}/download`)
      .expect(404);

    const before = await auditCount(asset.id);
    const shared = await http(adminToken)
      .post(`${API}/biens/${asset.id}/documents`)
      .field('typeDocument', 'AUTRE')
      .attach('fichier', file, {
        filename: 'bon.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    expect(shared.body.id).toBe(uploaded.body.id);
    expect(await auditCount(asset.id)).toBe(before + 1);

    await http(requester.token)
      .delete(`${API}/transferts/${transfer.id}/documents/${uploaded.body.id}`)
      .expect(403);
    await http(manager.token)
      .delete(`${API}/transferts/${transfer.id}/documents/${uploaded.body.id}`)
      .expect(204);
    expect(await auditCount(asset.id)).toBe(before + 1);
    const [still] = await harness.dataSource.query<
      { deleted_at: Date | null }[]
    >(`SELECT deleted_at FROM documents WHERE id = $1`, [uploaded.body.id]);
    expect(still?.deleted_at).toBeNull();
    await http(manager.token)
      .delete(`${API}/transferts/${transfer.id}/documents/${uploaded.body.id}`)
      .expect(404);
    await binary(
      `${API}/documents/${uploaded.body.id}/download`,
      manager.token,
    );
    await http(adminToken)
      .delete(`${API}/biens/${asset.id}/documents/${uploaded.body.id}`)
      .expect(204);
    expect(await auditCount(asset.id)).toBe(before + 2);
    await http(adminToken)
      .delete(`${API}/biens/${asset.id}/documents/${uploaded.body.id}`)
      .expect(404);
    expect(await auditCount(asset.id)).toBe(before + 2);

    const fresh = Buffer.from(
      `%PDF-1.4\nautre ${randomBytes(4).toString('hex')}`,
    );
    const second = await http(requester.token)
      .post(`${API}/transferts/${transfer.id}/documents`)
      .field('typeDocument', 'AUTRE')
      .attach('fichier', fresh, {
        filename: 'autre.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const ready = await validate(transfer);
    const executed = await action(
      manager.token,
      transfer.id,
      'executer',
      ready.version,
      201,
    );
    await http(manager.token)
      .delete(`${API}/transferts/${transfer.id}/documents/${second.body.id}`)
      .expect(409);
    await upload(manager.token, transfer.id).expect(201);
    expect(executed.statut).toBe('EXECUTE');

    const cancelledTransfer = await createTransfer(
      requester.token,
      simpleMove([await createAsset()]),
    );
    await action(
      requester.token,
      cancelledTransfer.id,
      'annuler',
      cancelledTransfer.version,
      201,
    );
    const frozen = await upload(requester.token, cancelledTransfer.id).expect(
      409,
    );
    expect(frozen.body.details.code).toBe('TRANSITION_INVALIDE');
  });

  it('filtre, trie et pagine la liste avec un nombre de requêtes constant', async () => {
    const asset = await createAsset();
    const mine = await createTransfer(requester.token, simpleMove([asset]));
    const submitted = await action(
      requester.token,
      mine.id,
      'soumettre',
      mine.version,
      201,
    );
    const affectation = await createTransfer(requester.token, {
      type: 'AFFECTATION',
      motif: 'Filtre affectation',
      responsableDestinationId: approver.id,
      serviceDestinationId: serviceTwo,
      lignes: [{ bienId: (await createAsset()).id }],
    });

    const list = (query: Record<string, unknown>) =>
      http(adminToken).get(`${API}/transferts`).query(query).expect(200);
    const ids = async (query: Record<string, unknown>) =>
      ((await list(query)).body.data as { id: string }[]).map((row) => row.id);

    expect(await ids({ statut: 'SOUMIS', bienId: asset.id })).toEqual([
      mine.id,
    ]);
    expect(
      await ids({ statut: ['SOUMIS', 'BROUILLON'], bienId: asset.id }),
    ).toEqual([mine.id]);
    expect(
      await ids({ statut: 'SOUMIS,BROUILLON', search: 'affectation' }),
    ).toEqual([affectation.id]);
    expect(
      await ids({ type: 'AFFECTATION', serviceDestinationId: serviceTwo }),
    ).toContain(affectation.id);
    expect(
      await ids({ serviceSourceId: serviceOne, bienId: asset.id }),
    ).toEqual([mine.id]);
    expect(await ids({ serviceId: serviceOne, bienId: asset.id })).toEqual([
      mine.id,
    ]);
    expect(await ids({ demandeurId: requester.id, bienId: asset.id })).toEqual([
      mine.id,
    ]);
    expect(await ids({ demandeurId: approver.id })).toEqual([]);
    expect(await ids({ siteId: graph.siteId, bienId: asset.id })).toEqual([
      mine.id,
    ]);
    expect(await ids({ siteId: other.siteId, bienId: asset.id })).toEqual([]);
    expect(await ids({ search: submitted.reference })).toEqual([mine.id]);
    expect(await ids({ du: '2999-01-01' })).toEqual([]);
    const day = 24 * 60 * 60 * 1000;
    const yesterday = new Date(Date.now() - day).toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + day).toISOString().slice(0, 10);
    expect(
      await ids({ du: yesterday, au: tomorrow, bienId: asset.id }),
    ).toEqual([mine.id]);
    await http(adminToken)
      .get(`${API}/transferts`)
      .query({ statut: 'INCONNU' })
      .expect(400);

    const ascending = (
      (await list({ sort: 'reference:asc', limit: 100 })).body.data as {
        reference: string;
      }[]
    ).map((row) => row.reference);
    expect(ascending).toEqual([...ascending].sort());
    const page = await list({ limit: 1, page: 2 });
    expect(page.body.data).toHaveLength(1);
    expect(page.body.meta.limit).toBe(1);
    expect(page.body.meta.total).toBeGreaterThanOrEqual(3);

    await list({});
    const before = await counted(() => list({}));
    await createTransfer(requester.token, simpleMove([await createAsset()]));
    const after = await counted(() => list({}));
    expect(
      before.filter((sql) => sql.includes('transferts-liste')),
    ).toHaveLength(1);
    expect(
      after.filter((sql) => sql.includes('transferts-liste')),
    ).toHaveLength(1);
    expect(after.length).toBe(before.length);
  });

  it('ne divulgue ni chemin ni secret dans les erreurs', async () => {
    const response = await http(requester.token)
      .get(`${API}/transferts/${randomUUID()}`)
      .expect(404);
    const text = JSON.stringify(response.body);
    expect(text).not.toMatch(/storage|node_modules|password|motDePasse|\\\\/i);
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

  async function scaffold(suffix: string): Promise<Graph> {
    const prefix = `T${suffix}`.slice(0, 10);
    const site = await http(adminToken)
      .post(`${API}/sites`)
      .send({ code: `S${suffix}`.slice(0, 15), nom: 'Phase 5' })
      .expect(201);
    const location = await http(adminToken)
      .post(`${API}/localisations`)
      .send({
        code: `L${suffix}`.slice(0, 15),
        nom: 'Lieu',
        siteId: site.body.id,
      })
      .expect(201);
    const zone = await http(adminToken)
      .post(`${API}/zones`)
      .send({
        code: `Z${suffix}`.slice(0, 15),
        nom: 'Zone',
        localisationId: location.body.id,
      })
      .expect(201);
    const makePlace = async (code: string, nom: string, type?: string) => {
      const place = await http(adminToken)
        .post(`${API}/emplacements`)
        .send({
          code: `${code}${suffix}`.slice(0, 15),
          nom,
          zoneId: zone.body.id,
          ...(type ? { type } : {}),
        })
        .expect(201);
      return place.body.id as string;
    };
    const placeIds = [
      await makePlace('E1', 'Emplacement 1'),
      await makePlace('E2', 'Emplacement 2'),
    ];
    const depotId = await makePlace('DP', 'Dépôt', 'ENTREPOT');
    const family = await http(adminToken)
      .post(`${API}/familles-biens`)
      .send({
        code: `F${suffix}`.slice(0, 15),
        libelle: 'Famille',
        nature: 'AUTRE',
      })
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
    return {
      siteId: site.body.id as string,
      placeIds,
      depotId,
      categoryId: category.body.id as string,
      prefix,
    };
  }

  async function createService(code: string): Promise<string> {
    const response = await http(adminToken)
      .post(`${API}/services`)
      .send({ code: code.slice(0, 15), nom: `Service ${code}` })
      .expect(201);
    return response.body.id as string;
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

  /** An asset at place 1, in service one and held by the manager. */
  async function createAsset(): Promise<AssetBody> {
    serial += 1;
    const response = await http(adminToken)
      .post(`${API}/biens`)
      .send({
        designation: `Bien transfert ${serial}`,
        categorieId: graph.categoryId,
        emplacementId: graph.placeIds[0],
        serviceId: serviceOne,
        responsableId: manager.id,
        dateAcquisition: '2026-01-15',
        valeurAcquisition: 1000,
        marque: 'ACME',
        numeroSerie: `TRF-${graph.prefix}-${serial}-${randomBytes(2).toString('hex')}`,
        genererCodeBarre: false,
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

  function simpleMove(assets: { id: string }[]) {
    return {
      type: 'TRANSFERT',
      motif: 'Déplacement simple',
      emplacementDestinationId: graph.placeIds[1],
      lignes: assets.map((asset) => ({ bienId: asset.id })),
    };
  }

  async function createTransfer(
    token: string,
    body: Record<string, unknown>,
  ): Promise<TransferBody> {
    const response = await http(token)
      .post(`${API}/transferts`)
      .send(body)
      .expect(201);
    return response.body as TransferBody;
  }

  async function action(
    token: string,
    id: string,
    verb: string,
    version: number,
    expected: number,
    extra: Record<string, unknown> = {},
  ): Promise<TransferBody> {
    const response = await http(token)
      .post(`${API}/transferts/${id}/${verb}`)
      .send({ version, ...extra })
      .expect(expected);
    return response.body as TransferBody;
  }

  /** Submits as the requester and validates as the approver. */
  async function validate(transfer: TransferBody): Promise<TransferBody> {
    const submitted = await action(
      requester.token,
      transfer.id,
      'soumettre',
      transfer.version,
      201,
    );
    return action(
      approver.token,
      transfer.id,
      'valider',
      submitted.version,
      201,
    );
  }

  async function runToExecution(
    transfer: TransferBody,
    from: Session,
    validator: Session,
    executor: Session,
  ): Promise<TransferBody> {
    const submitted = await action(
      from.token,
      transfer.id,
      'soumettre',
      transfer.version,
      201,
    );
    const validated = await action(
      validator.token,
      transfer.id,
      'valider',
      submitted.version,
      201,
    );
    return action(
      executor.token,
      transfer.id,
      'executer',
      validated.version,
      201,
    );
  }

  async function auditCount(assetId: string): Promise<number> {
    const [row] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM journal_audit_biens WHERE bien_id = $1`,
      [assetId],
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

  async function counted(run: () => Promise<unknown>): Promise<string[]> {
    const sql: string[] = [];
    const original = harness.dataSource.query.bind(harness.dataSource);
    const spy = jest
      .spyOn(harness.dataSource, 'query')
      .mockImplementation(async (...args: unknown[]) => {
        sql.push(String(args[0]));
        return original(...(args as [string, unknown[]?]));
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
