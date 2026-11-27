import request from 'supertest';
import { randomBytes } from 'node:crypto';
import {
  API,
  bearer,
  createTestApp,
  loginWithPasswordChanged,
  resetAndSeed,
  TestApp,
} from './utils/security-fixtures';

describe('Biens (e2e)', () => {
  let harness: TestApp;
  let token: string;

  beforeAll(async () => {
    harness = await createTestApp();
    const admin = await resetAndSeed(harness.dataSource);
    const session = await loginWithPasswordChanged(
      harness.app,
      admin.email,
      admin.password,
    );
    token = session.tokens.accessToken;
  });

  afterAll(async () => {
    await harness.app.close();
  });

  it('crée un bien, son code-barres, le scanne, le modifie et le sort', async () => {
    const suffix = randomBytes(2).toString('hex').toUpperCase();
    const http = request(harness.app.getHttpServer());
    const auth = bearer({ accessToken: token });
    const site = await http
      .post(`${API}/sites`)
      .set(...auth)
      .send({ code: `S${suffix}`, nom: 'Phase 4' })
      .expect(201);
    const location = await http
      .post(`${API}/localisations`)
      .set(...auth)
      .send({ code: `L${suffix}`, nom: 'Lieu', siteId: site.body.id })
      .expect(201);
    const zone = await http
      .post(`${API}/zones`)
      .set(...auth)
      .send({
        code: `Z${suffix}`,
        nom: 'Zone',
        localisationId: location.body.id,
      })
      .expect(201);
    const place = await http
      .post(`${API}/emplacements`)
      .set(...auth)
      .send({ code: `E${suffix}`, nom: 'Emplacement', zoneId: zone.body.id })
      .expect(201);
    const family = await http
      .post(`${API}/familles-biens`)
      .set(...auth)
      .send({ code: `F${suffix}`, libelle: 'Famille', nature: 'AUTRE' })
      .expect(201);
    const category = await http
      .post(`${API}/categories-biens`)
      .set(...auth)
      .send({
        code: `C${suffix}`,
        libelle: 'Catégorie',
        familleId: family.body.id,
        prefixeCode: `C${suffix}`,
        dureeAmortissementDefautMois: 36,
        tauxDefaut: 20,
      })
      .expect(201);

    const created = await http
      .post(`${API}/biens`)
      .set(...auth)
      .send({
        designation: 'Ordinateur de test',
        categorieId: category.body.id,
        emplacementId: place.body.id,
        dateAcquisition: '2026-01-15',
        valeurAcquisition: 1500.5,
        numeroSerie: `P4-${suffix}`,
        marque: 'ACME',
      })
      .expect(201);
    const createdBody = created.body as {
      id: string;
      codeBien: string;
      codeBarreActif: { valeur: string };
    };
    expect(createdBody.codeBien).toMatch(
      new RegExp(`^C${suffix}-S${suffix}-2026-\\d{5}$`),
    );
    expect(createdBody.codeBarreActif.valeur).toBe(createdBody.codeBien);
    expect(createdBody.id.charAt(14)).toBe('7');

    const image = await http
      .get(`${API}/codes-barres/${created.body.codeBarreActif.id ?? ''}/image`)
      .set(...auth);
    if (image.status !== 200) {
      const barcode = await harness.dataSource.query<{ id: string }[]>(
        `SELECT id FROM codes_barres WHERE bien_id = $1 AND actif = true`,
        [created.body.id],
      );
      const png = await http
        .get(`${API}/codes-barres/${barcode[0].id}/image?format=png`)
        .set(...auth)
        .expect(200);
      expect(png.headers['content-type']).toContain('image/png');
    }

    const scan = await http
      .get(`${API}/biens/scan/${created.body.codeBien}`)
      .set(...auth)
      .expect(200);
    expect(scan.body.codeBien).toBe(created.body.codeBien);

    const patched = await http
      .patch(`${API}/biens/${created.body.id}`)
      .set(...auth)
      .send({
        version: created.body.version,
        designation: 'Ordinateur modifié',
      })
      .expect(200);
    await http
      .patch(`${API}/biens/${created.body.id}`)
      .set(...auth)
      .send({ version: created.body.version, designation: 'Trop tard' })
      .expect(409);

    await http
      .post(`${API}/biens/${created.body.id}/sortie`)
      .set(...auth)
      .send({
        statut: 'CEDE',
        dateSortie: '2026-02-01',
        motifSortie: 'Cession de test',
        valeurCession: 100,
        version: patched.body.version,
      })
      .expect(201);

    const history = await http
      .get(`${API}/biens/${created.body.id}/historique`)
      .set(...auth)
      .expect(200);
    const lines = history.body.data as { action: string }[];
    expect(lines.map((line) => line.action)).toEqual(
      expect.arrayContaining([
        'CREATION',
        'GENERATION_CODE_BARRE',
        'MODIFICATION',
        'SORTIE',
      ]),
    );

    const stats = await http
      .get(`${API}/biens/statistiques`)
      .set(...auth)
      .expect(200);
    expect(stats.body.total).toBeGreaterThanOrEqual(1);

    await http
      .post(`${API}/biens/${created.body.id}/documents`)
      .set(...auth)
      .field('typeDocument', 'FACTURE')
      .attach('fichier', Buffer.from('%PDF-1.4\n'), {
        filename: 'Facture été.pdf',
        contentType: 'application/pdf',
      })
      .expect(201);

    await http
      .delete(`${API}/biens/${created.body.id}`)
      .set(...auth)
      .expect(204);
  });
});
