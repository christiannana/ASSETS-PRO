import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import request from 'supertest';
import { StorageService } from '../src/common/storage/local-storage.service';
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
  placeId: string;
  categoryId: string;
  categoryLabel: string;
  prefix: string;
  siteCode: string;
}

describe('Biens — règles, codes-barres, documents et audit (e2e)', () => {
  let harness: TestApp;
  let adminToken: string;
  let agentToken: string;
  let auditeurToken: string;
  let gestionnaireToken: string;
  let limitedToken: string;
  let graph: Graph;
  let other: Graph;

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
    agentToken = await userToken('AGENT_INVENTAIRE', [graph.siteId]);
    auditeurToken = await userToken('AUDITEUR', [graph.siteId]);
    gestionnaireToken = await userToken('GESTIONNAIRE_PATRIMOINE', [
      graph.siteId,
    ]);
    limitedToken = await userToken('AUDITEUR', [other.siteId]);
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it('enregistre le code saisi, y compris pour 20 créations simultanées', async () => {
    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, index) =>
        createAsset({
          designation: `Concurrent ${index}`,
          codeBien: `CONC-${graph.prefix}-${index}`,
          numeroSerie: `CONC-${graph.prefix}-${index}`,
          marque: 'ACME',
        }),
      ),
    );
    expect(responses.map((body) => body.codeBien).sort()).toEqual(
      Array.from(
        { length: 20 },
        (_, index) => `CONC-${graph.prefix}-${index}`,
      ).sort(),
    );
  });

  it('refuse un numéro de série déjà utilisé et un verrou périmé', async () => {
    const first = await createAsset({
      designation: 'Série',
      numeroSerie: 'abc-99',
      marque: 'ACME',
    });
    const duplicate = await http(adminToken)
      .post(`${API}/biens`)
      .send(
        assetBody({
          numeroSerie: 'ABC-99',
          marque: 'acme',
          designation: 'Doublon',
        }),
      )
      .expect(409);
    expect(duplicate.body.details.code).toBe('NUMERO_SERIE_DEJA_UTILISE');
    expect(duplicate.body.details.codeBien).toBe(first.codeBien);

    const sameCode = await http(adminToken)
      .post(`${API}/biens`)
      .send(
        assetBody({
          codeBien: first.codeBien.toLowerCase(),
          numeroSerie: `AUTRE-${graph.prefix}`,
          marque: 'AUTRE',
          designation: 'Même code',
        }),
      )
      .expect(409);
    expect(sameCode.body.details.code).toBe('CODE_BIEN_DEJA_UTILISE');

    const stale = await http(adminToken)
      .patch(`${API}/biens/${first.id}`)
      .send({ version: first.version + 5, designation: 'Trop tard' })
      .expect(409);
    expect(stale.body.details.code).toBe('CONFLIT_VERSION');
  });

  it('sort, annule, refuse la suppression utile et restaure', async () => {
    const parent = await createAsset({
      designation: 'Parent',
      numeroSerie: `PAR-${graph.prefix}`,
    });
    const child = await createAsset({
      designation: 'Enfant',
      numeroSerie: `ENF-${graph.prefix}`,
      bienParentId: parent.id,
    });
    const blocked = await http(adminToken)
      .delete(`${API}/biens/${parent.id}`)
      .expect(409);
    expect(blocked.body.details.code).toBe('RESSOURCE_UTILISEE');
    expect(blocked.body.details.dependances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: 'biens_immos' }),
      ]),
    );

    const cycle = await http(adminToken)
      .patch(`${API}/biens/${parent.id}`)
      .send({ version: parent.version, bienParentId: child.id })
      .expect(409);
    expect(cycle.body.details.code).toBe('CYCLE_BIEN');

    const exited = await http(adminToken)
      .post(`${API}/biens/${child.id}/sortie`)
      .send({
        statut: 'VOLE',
        dateSortie: '2026-03-01',
        motifSortie: 'Disparition',
        version: child.version,
      })
      .expect(201);
    expect(exited.body.statut).toBe('VOLE');
    await http(gestionnaireToken)
      .post(`${API}/biens/${child.id}/annuler-sortie`)
      .send({ version: exited.body.version })
      .expect(403);
    const cancelled = await http(adminToken)
      .post(`${API}/biens/${child.id}/annuler-sortie`)
      .send({ version: exited.body.version })
      .expect(201);
    expect(cancelled.body.statut).toBe('EN_STOCK');
    const history = await http(adminToken)
      .get(`${API}/biens/${child.id}/historique`)
      .expect(200);
    expect(history.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'MODIFICATION',
          referenceExterne: 'ANNULATION_SORTIE',
        }),
      ]),
    );

    const alone = await createAsset({
      designation: 'Seul',
      numeroSerie: `SEUL-${graph.prefix}`,
      genererCodeBarre: false,
    });
    await http(adminToken).delete(`${API}/biens/${alone.id}`).expect(204);
    const restored = await http(adminToken)
      .post(`${API}/biens/${alone.id}/restore`)
      .expect(201);
    expect(restored.body.designation).toBe('Seul');

    await harness.dataSource.query(
      `UPDATE categorie_biens SET deleted_at = now() WHERE id = $1`,
      [graph.categoryId],
    );
    try {
      await http(adminToken)
        .delete(`${API}/biens/${restored.body.id}`)
        .expect(204);
      const categoryGone = await http(adminToken)
        .post(`${API}/biens/${restored.body.id}/restore`)
        .expect(409);
      expect(categoryGone.body.details.code).toBe('CATEGORIE_SUPPRIMEE');
    } finally {
      await harness.dataSource.query(
        `UPDATE categorie_biens SET deleted_at = NULL WHERE id = $1`,
        [graph.categoryId],
      );
    }
    await http(adminToken)
      .post(`${API}/biens/${restored.body.id}/restore`)
      .expect(201);
  });

  it('génère, remplace et traite un lot sans réutiliser une valeur', async () => {
    const plain = await createAsset({
      designation: 'Sans code',
      numeroSerie: `LOT1-${graph.prefix}`,
      genererCodeBarre: false,
    });
    const second = await createAsset({
      designation: 'Sans code 2',
      numeroSerie: `LOT2-${graph.prefix}`,
      genererCodeBarre: false,
    });
    const batch = await http(adminToken)
      .post(`${API}/codes-barres/generer-lot`)
      .send({ bienIds: [plain.id, second.id, randomUUID()] })
      .expect(201);
    expect(batch.body.generes).toBe(2);
    expect(batch.body.ignores).toBe(0);
    expect(batch.body.erreurs).toHaveLength(1);
    const again = await http(adminToken)
      .post(`${API}/codes-barres/generer-lot`)
      .send({ bienIds: [plain.id, second.id] })
      .expect(201);
    expect(again.body).toMatchObject({ generes: 0, ignores: 2 });

    const tooMany = await http(adminToken)
      .post(`${API}/codes-barres/generer-lot`)
      .send({ bienIds: Array.from({ length: 1001 }, () => randomUUID()) })
      .expect(422);

    expect(tooMany.body.message).toContain('1000');
    const replaced = await http(adminToken)
      .post(`${API}/biens/${plain.id}/code-barre`)
      .send({ remplacer: true })
      .expect(201);
    expect(replaced.body.valeur).toBe(`${plain.codeBien}-R2`);
    const inactive = await http(adminToken)
      .get(`${API}/biens/scan/${encodeURIComponent(plain.codeBien)}`)
      .expect(409);
    expect(inactive.body.details.code).toBe('CODE_BARRE_DESACTIVE');
    expect(inactive.body.details.codeBien).toBe(plain.codeBien);

    const ean = await http(adminToken)
      .post(`${API}/biens/${plain.id}/code-barre`)
      .send({ type: 'EAN13', valeur: '4006381333931', remplacer: true })
      .expect(201);
    expect(ean.body.valeur).toBe('4006381333931');
    const svg = await binary(
      `${API}/codes-barres/${ean.body.id}/image?format=svg`,
      adminToken,
    );
    expect(svg.headers['content-type']).toContain('image/svg+xml');
    expect(svg.headers['cache-control']).toContain('private');
    expect(asBuffer(svg.body).toString('utf8')).toContain('<svg');
    const png = await binary(
      `${API}/codes-barres/${ean.body.id}/image?format=png`,
      adminToken,
    );
    const pngBody = asBuffer(png.body);
    expect(pngBody[0]).toBe(0x89);
    expect(pngBody[1]).toBe(0x50);

    const unknown = await http(adminToken)
      .get(`${API}/biens/scan/INCONNU-${graph.prefix}`)
      .expect(404);
    expect(unknown.body.details.code).toBe('CODE_BARRE_INCONNU');
    const scanned = await counted(() =>
      http(adminToken)
        .get(`${API}/biens/scan/${encodeURIComponent('4006381333931')}`)
        .expect(200),
    );
    expect(
      scanned.filter((sql) => sql.includes('scan-bien')).length,
    ).toBeLessThanOrEqual(2);
  });

  it('contrôle les documents, le périmètre et le nombre de requêtes', async () => {
    const asset = await createAsset({
      designation: 'Documenté',
      numeroSerie: `DOC-${graph.prefix}`,
    });
    const file = Buffer.from(
      `%PDF-1.4\nfacture ${randomBytes(4).toString('hex')}`,
    );
    const uploaded = await http(adminToken)
      .post(`${API}/biens/${asset.id}/documents`)
      .field('typeDocument', 'FACTURE')
      .attach('fichier', file, {
        filename: 'Facture été.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    const downloaded = await binary(
      `${API}/documents/${uploaded.body.id}/download`,
      adminToken,
    );
    expect(downloaded.headers['content-disposition']).toContain(
      `filename*=UTF-8''${encodeURIComponent('Facture été.pdf')}`,
    );
    expect(asBuffer(downloaded.body).subarray(0, 4).toString('ascii')).toBe(
      '%PDF',
    );
    await http(adminToken)
      .post(`${API}/biens/${asset.id}/documents`)
      .field('typeDocument', 'FACTURE')
      .attach('fichier', file, {
        filename: 'encore.pdf',
        contentType: 'application/pdf',
      })
      .expect(409);
    const falsified = await http(adminToken)
      .post(`${API}/biens/${asset.id}/documents`)
      .field('typeDocument', 'FACTURE')
      .attach('fichier', Buffer.from('pas un pdf'), {
        filename: 'faux.pdf',
        contentType: 'application/pdf',
      })
      .expect(415);
    expect(falsified.body.message).toContain('type');

    const otherAsset = await createAsset({
      designation: 'Partage',
      numeroSerie: `DOC2-${graph.prefix}`,
    });
    const shared = await http(adminToken)
      .post(`${API}/biens/${otherAsset.id}/documents`)
      .field('typeDocument', 'FACTURE')
      .attach('fichier', file, {
        filename: 'copie.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);
    expect(shared.body.id).toBe(uploaded.body.id);

    const current = await http(adminToken)
      .get(`${API}/parametres/taille_max_upload_mo`)
      .expect(200);
    await http(adminToken)
      .put(`${API}/parametres/taille_max_upload_mo`)
      .send({ valeur: 1 })
      .expect(200);
    const heavy = Buffer.alloc(1024 * 1024 + 64);
    heavy.write('%PDF-1.4');
    try {
      const tooBig = await http(adminToken)
        .post(`${API}/biens/${asset.id}/documents`)
        .field('typeDocument', 'FACTURE')
        .attach('fichier', heavy, {
          filename: 'gros.pdf',
          contentType: 'application/pdf',
        })
        .expect(413);
      expect(tooBig.body.message).toContain('Mo');
    } finally {
      await http(adminToken)
        .put(`${API}/parametres/taille_max_upload_mo`)
        .send({ valeur: current.body.valeur })
        .expect(200);
    }

    await http(limitedToken).get(`${API}/biens/${asset.id}`).expect(404);
    await http(limitedToken)
      .get(`${API}/documents/${uploaded.body.id}/download`)
      .expect(404);
    await http(limitedToken)
      .get(`${API}/biens/scan/${encodeURIComponent(asset.codeBien)}`)
      .expect(404);
    const hidden = await http(limitedToken)
      .get(`${API}/biens`)
      .query({ search: asset.codeBien })
      .expect(200);
    expect(hidden.body.data).toHaveLength(0);

    await http(agentToken).post(`${API}/biens`).send({}).expect(403);
    await http(agentToken).get(`${API}/biens/${asset.id}`).expect(200);
    await http(agentToken).get(`${API}/audit/biens`).expect(403);
    await http(auditeurToken)
      .get(`${API}/audit/biens`)
      .query({ bienId: asset.id })
      .expect(200);

    const listed = await http(adminToken)
      .get(`${API}/biens/${asset.id}/documents`)
      .expect(200);
    expect(listed.body.data).toHaveLength(1);
    await http(adminToken)
      .delete(`${API}/biens/${asset.id}/documents/${uploaded.body.id}`)
      .expect(204);
    const [stored] = await harness.dataSource.query<
      { nom_stockage: string; deleted_at: Date | null }[]
    >(`SELECT nom_stockage, deleted_at FROM documents WHERE id = $1`, [
      uploaded.body.id,
    ]);
    expect(stored?.deleted_at).toBeNull();
    await http(adminToken)
      .delete(`${API}/biens/${otherAsset.id}/documents/${uploaded.body.id}`)
      .expect(204);
    const [removed] = await harness.dataSource.query<
      { deleted_at: Date | null }[]
    >(`SELECT deleted_at FROM documents WHERE id = $1`, [uploaded.body.id]);
    expect(removed?.deleted_at).not.toBeNull();
    const storage = harness.app.get(StorageService);
    const storedFile = await readStream(
      storage.read(stored?.nom_stockage ?? ''),
    );
    expect(storedFile.length).toBeGreaterThan(0);

    const history = await http(adminToken)
      .get(`${API}/biens/${asset.id}/historique`)
      .expect(200);
    const lines = history.body.data as {
      action: string;
      champsModifies: string[];
      libelles: { categorieId: { nouvelles: string } };
      utilisateur: { nom: string };
    }[];
    const creation = lines.find((line) => line.action === 'CREATION');
    if (!creation) {
      throw new Error('Création absente du journal.');
    }
    expect(creation.champsModifies).not.toContain('version');
    expect(creation.libelles.categorieId.nouvelles).toBe(graph.categoryLabel);
    expect(creation.utilisateur.nom).toEqual(expect.any(String));

    await http(adminToken).get(`${API}/biens`).expect(200);
    const before = await counted(() =>
      http(adminToken).get(`${API}/biens`).expect(200),
    );
    await createAsset({
      designation: 'Ligne',
      numeroSerie: `LIG-${graph.prefix}`,
    });
    const after = await counted(() =>
      http(adminToken).get(`${API}/biens`).expect(200),
    );
    expect(before.filter((sql) => sql.includes('biens-liste')).length).toBe(1);
    expect(after.filter((sql) => sql.includes('biens-liste')).length).toBe(1);
    expect(before.length).toBe(after.length);

    const stats = await http(adminToken)
      .get(`${API}/biens/statistiques`)
      .expect(200);
    expect(stats.body.total).toBeGreaterThanOrEqual(1);
    expect(stats.body.biensSansCalculAmortissement).toEqual(expect.any(Number));
    expect(Array.isArray(stats.body.valeurs)).toBe(true);
  });

  it('annule le bien si l’audit ou le code-barres échoue', async () => {
    await harness.dataSource.query(`
      CREATE OR REPLACE FUNCTION asset_pro_test_block_audit()
      RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.nouvelles_valeurs->>'designation' = 'ROLLBACK-AUDIT' THEN
          RAISE EXCEPTION 'audit force';
        END IF;
        RETURN NEW;
      END;
      $$;
    `);
    await harness.dataSource.query(`
      DROP TRIGGER IF EXISTS asset_pro_test_block_audit ON journal_audit_biens;
      CREATE TRIGGER asset_pro_test_block_audit
      BEFORE INSERT ON journal_audit_biens
      FOR EACH ROW EXECUTE FUNCTION asset_pro_test_block_audit();
    `);
    try {
      await http(adminToken)
        .post(`${API}/biens`)
        .send(
          assetBody({
            designation: 'ROLLBACK-AUDIT',
            numeroSerie: `RB-${graph.prefix}`,
            genererCodeBarre: false,
          }),
        )
        .expect(500);
      const [left] = await harness.dataSource.query<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM biens_immos WHERE designation = 'ROLLBACK-AUDIT'`,
      );
      expect(left?.n).toBe(0);
    } finally {
      await harness.dataSource.query(
        `DROP TRIGGER IF EXISTS asset_pro_test_block_audit ON journal_audit_biens`,
      );
      await harness.dataSource.query(
        `DROP FUNCTION IF EXISTS asset_pro_test_block_audit()`,
      );
    }

    const holder = await createAsset({
      designation: 'Support',
      numeroSerie: `SUP-${graph.prefix}`,
      genererCodeBarre: false,
    });
    const taken = `COL-${graph.prefix}`;
    await harness.dataSource.query(
      `INSERT INTO codes_barres (bien_id, valeur, type, actif, genere_le, created_at, updated_at)
       VALUES ($1, $2, 'CODE128', true, now(), now(), now())`,
      [holder.id, taken],
    );
    await http(adminToken)
      .post(`${API}/biens`)
      .send(
        assetBody({
          designation: 'Collision code-barres',
          codeBien: taken,
          numeroSerie: `COL-${graph.prefix}`,
        }),
      )
      .expect(409);
    const [missing] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM biens_immos WHERE code_bien = $1`,
      [taken],
    );
    const [journal] = await harness.dataSource.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM journal_audit_biens
       WHERE nouvelles_valeurs->>'codeBien' = $1`,
      [taken],
    );
    expect(missing?.n).toBe(0);
    expect(journal?.n).toBe(0);
    await harness.dataSource.query(
      `DELETE FROM codes_barres WHERE valeur = $1`,
      [taken],
    );
  });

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
    const siteCode = `S${suffix}`.slice(0, 15);
    const prefix = `C${suffix}`.slice(0, 10);
    const site = await http(adminToken)
      .post(`${API}/sites`)
      .send({ code: siteCode, nom: 'Phase 4' })
      .expect(201);
    const zone = await http(adminToken)
      .post(`${API}/zones`)
      .send({
        code: `Z${suffix}`.slice(0, 15),
        nom: 'Zone',
        siteId: site.body.id,
      })
      .expect(201);
    const place = await http(adminToken)
      .post(`${API}/emplacements`)
      .send({
        code: `E${suffix}`.slice(0, 15),
        nom: 'Emplacement',
        zoneId: zone.body.id,
      })
      .expect(201);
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
      placeId: place.body.id as string,
      categoryId: category.body.id as string,
      categoryLabel: category.body.libelle as string,
      prefix,
      siteCode,
    };
  }

  function assetBody(extra: Record<string, unknown>) {
    return {
      codeBien: `OP-${graph.prefix}-${randomBytes(3).toString('hex').toUpperCase()}`,
      designation: 'Bien',
      categorieId: graph.categoryId,
      emplacementId: graph.placeId,
      dateAcquisition: '2026-01-15',
      valeurAcquisition: 1000,
      marque: 'ACME',
      ...extra,
    };
  }

  async function createAsset(extra: Record<string, unknown>) {
    const response = await http(adminToken)
      .post(`${API}/biens`)
      .send(assetBody(extra))
      .expect(201);
    return response.body as {
      id: string;
      version: number;
      codeBien: string;
      designation: string;
    };
  }

  async function userToken(
    roleCode: string,
    siteIds: string[],
  ): Promise<string> {
    const password = generatePassword();
    const email = uniqueEmail(roleCode.toLowerCase());
    const roleId = await roleIdByCode(harness.dataSource, roleCode);
    await http(adminToken)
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
    return session.tokens.accessToken;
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

function asBuffer(value: unknown): Buffer {
  if (Buffer.isBuffer(value)) {
    return value;
  }
  throw new Error('Réponse binaire attendue.');
}

function readStream(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
}

function readBuffer(
  res: IncomingMessage,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer | string) => chunks.push(Buffer.from(chunk)));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}
