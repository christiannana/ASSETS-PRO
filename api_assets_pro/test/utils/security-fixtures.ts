import { INestApplication } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { configureApp } from '../../src/app.setup';
import { MailMessage, MailService } from '../../src/common/mail/mail.service';
import { runSeed } from '../../src/database/seeds/seed';
import type { AuthTokensResponse } from '../../src/modules/auth/auth.service';

export const API = '/api/v1';

/** Random password compliant with the policy (no password is hard-coded in the tests). */
export function generatePassword(): string {
  return `Aa1!${randomBytes(12).toString('base64url')}`;
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}.${randomBytes(4).toString('hex')}@asset-pro.test`;
}

/** Keeps every e-mail in memory instead of sending it. */
export class CapturingMailService extends MailService {
  readonly sent: MailMessage[] = [];

  send(message: MailMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  /** Waits for the next e-mail to `to` sent after `afterCount` messages. */
  async waitForMail(
    to: string,
    afterCount: number,
    timeoutMs = 10_000,
  ): Promise<MailMessage> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const mail = this.sent.slice(afterCount).find((m) => m.to === to);
      if (mail) {
        return mail;
      }
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Aucun e-mail reçu pour ${to}`);
  }
}

export function extractResetToken(mail: MailMessage): string {
  const match = /[?&]token=([A-Za-z0-9_-]+)/.exec(mail.text);
  if (!match) {
    throw new Error("Le lien de réinitialisation est absent de l'e-mail");
  }
  return match[1];
}

export interface TestApp {
  app: INestApplication<App>;
  dataSource: DataSource;
  mail: CapturingMailService;
}

export async function createTestApp(): Promise<TestApp> {
  // Imported lazily so that a suite can adjust process.env before the configuration loads.
  const { AppModule } = await import('../../src/app.module');
  const mail = new CapturingMailService();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(mail)
    .compile();
  const nestApp = moduleRef.createNestApplication<NestExpressApplication>({
    bufferLogs: true,
  });
  configureApp(nestApp);
  await nestApp.init();
  return { app: nestApp, dataSource: nestApp.get(DataSource), mail };
}

/**
 * Empties the security tables and the phase 3 referentials (DELETE, never TRUNCATE).
 * The append-only audit journal (`journal_audit_biens`) is never touched.
 */
export async function resetSecurityData(dataSource: DataSource): Promise<void> {
  await dataSource.transaction(async (manager) => {
    // Depreciation lines, transfers and campaigns reference users, places and
    // assets with RESTRICT keys.
    for (const table of [
      'import_jobs',
      'amortissements_biens',
      'transferts_documents',
      'transferts_biens_lignes',
      'transferts_biens',
      'campagnes_inventaire_lignes',
      'campagnes_agents',
      'campagnes_documents',
      'campagnes_perimetres',
      'campagnes_inventaire',
    ]) {
      await manager.query(`DELETE FROM ${table}`);
    }
    await manager.query('UPDATE refresh_tokens SET remplace_par_id = NULL');
    await manager.query('DELETE FROM refresh_tokens');
    await manager.query('DELETE FROM jetons_reinitialisation');
    await manager.query('DELETE FROM users_roles');
    await manager.query('DELETE FROM users_sites');
    await manager.query('DELETE FROM roles_permissions');
    await manager.query('DELETE FROM services_centres_couts');
    await manager.query(
      `DELETE FROM codes_barres WHERE bien_id IN (
         SELECT b.id FROM biens_immos b
         WHERE NOT EXISTS (SELECT 1 FROM journal_audit_biens j WHERE j.bien_id = b.id)
       )`,
    );
    await manager.query(
      `DELETE FROM biens_documents WHERE bien_id IN (
         SELECT b.id FROM biens_immos b
         WHERE NOT EXISTS (SELECT 1 FROM journal_audit_biens j WHERE j.bien_id = b.id)
       )`,
    );
    await manager.query(
      `DELETE FROM biens_immos b
       WHERE NOT EXISTS (
         SELECT 1 FROM journal_audit_biens j WHERE j.bien_id = b.id
       )`,
    );
    await manager.query(
      `DELETE FROM emplacements e
       WHERE NOT EXISTS (SELECT 1 FROM biens_immos b WHERE b.emplacement_id = e.id)`,
    );
    await manager.query(
      `DELETE FROM zones z
       WHERE NOT EXISTS (SELECT 1 FROM emplacements e WHERE e.zone_id = z.id)`,
    );
    await manager.query(
      `DELETE FROM localisations l
       WHERE NOT EXISTS (SELECT 1 FROM zones z WHERE z.localisation_id = l.id)`,
    );
    // A document keeps its uploader (RESTRICT): drop those no asset, transfer or campaign uses.
    await manager.query(
      `DELETE FROM documents d
       WHERE NOT EXISTS (SELECT 1 FROM biens_documents l WHERE l.document_id = d.id)
         AND NOT EXISTS (SELECT 1 FROM transferts_documents l WHERE l.document_id = d.id)
         AND NOT EXISTS (SELECT 1 FROM campagnes_documents l WHERE l.document_id = d.id)`,
    );
    await manager.query(
      'UPDATE services SET parent_id = NULL, responsable_id = NULL',
    );
    await manager.query('UPDATE users SET service_id = NULL');
    await manager.query(
      `DELETE FROM users u
       WHERE NOT EXISTS (
         SELECT 1 FROM journal_audit_biens j WHERE j.user_id = u.id
       )`,
    );
    await manager.query(
      `DELETE FROM services s
       WHERE NOT EXISTS (SELECT 1 FROM biens_immos b WHERE b.service_id = s.id)
         AND NOT EXISTS (SELECT 1 FROM services child WHERE child.parent_id = s.id)`,
    );
    await manager.query(
      `DELETE FROM centres_couts c
       WHERE NOT EXISTS (
         SELECT 1 FROM biens_immos b WHERE b.centre_cout_id = c.id
       )`,
    );
    await manager.query(
      `DELETE FROM categorie_biens c
       WHERE NOT EXISTS (SELECT 1 FROM biens_immos b WHERE b.categorie_id = c.id)`,
    );
    await manager.query(
      `DELETE FROM famille_biens f
       WHERE NOT EXISTS (SELECT 1 FROM categorie_biens c WHERE c.famille_id = f.id)`,
    );
    await manager.query(
      `DELETE FROM fournisseurs f
       WHERE NOT EXISTS (SELECT 1 FROM biens_immos b WHERE b.fournisseur_id = f.id)`,
    );
    await manager.query(
      `DELETE FROM sites s
       WHERE NOT EXISTS (
         SELECT 1 FROM localisations l WHERE l.site_id = s.id
       )`,
    );
    await manager.query('DELETE FROM roles');
    await manager.query('DELETE FROM permissions');
    await manager.query('DELETE FROM parametres');
  });
}

export interface SeededAdmin {
  email: string;
  password: string;
}

export async function resetAndSeed(
  dataSource: DataSource,
): Promise<SeededAdmin> {
  await resetSecurityData(dataSource);
  const admin = { email: uniqueEmail('admin'), password: generatePassword() };
  await runSeed(dataSource, {
    adminEmail: admin.email,
    adminPassword: admin.password,
  });
  return admin;
}

export async function login(
  app: INestApplication<App>,
  email: string,
  password: string,
): Promise<AuthTokensResponse> {
  const response = await request(app.getHttpServer())
    .post(`${API}/auth/login`)
    .send({ email, motDePasse: password })
    .expect(200);
  return response.body as AuthTokensResponse;
}

/** Logs in and performs the mandatory first password change; returns a usable session. */
export async function loginWithPasswordChanged(
  app: INestApplication<App>,
  email: string,
  initialPassword: string,
): Promise<{ tokens: AuthTokensResponse; password: string }> {
  const tokens = await login(app, email, initialPassword);
  const password = generatePassword();
  await request(app.getHttpServer())
    .post(`${API}/auth/change-password`)
    .set('Authorization', `Bearer ${tokens.accessToken}`)
    .send({ ancienMotDePasse: initialPassword, nouveauMotDePasse: password })
    .expect(200);
  return { tokens, password };
}

export function bearer(tokens: { accessToken: string }): [string, string] {
  return ['Authorization', `Bearer ${tokens.accessToken}`];
}

export async function roleIdByCode(
  dataSource: DataSource,
  code: string,
): Promise<string> {
  const rows = await dataSource.query<{ id: string }[]>(
    'SELECT id FROM roles WHERE code = $1 AND deleted_at IS NULL',
    [code],
  );
  return rows[0].id;
}

export async function insertSite(
  dataSource: DataSource,
  code: string,
): Promise<string> {
  const rows = await dataSource.query<{ id: string }[]>(
    `INSERT INTO sites (code, nom) VALUES ($1, $2) RETURNING id`,
    [code, `Site ${code}`],
  );
  return rows[0].id;
}

/** Fails if a response body leaks a password hash, a token hash or an argon2 digest. */
export function expectNoSecrets(body: unknown): void {
  const serialized = JSON.stringify(body);
  for (const forbidden of [
    'motDePasseHash',
    'mot_de_passe_hash',
    'tokenHash',
    'token_hash',
    '$argon2',
  ]) {
    expect(serialized).not.toContain(forbidden);
  }
}
