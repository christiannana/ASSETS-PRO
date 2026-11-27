/**
 * Compiled-server smoke test for phase 9.
 * Uses `.env.test` (or DOTENV_PATH), refuses any database whose name does not end
 * with `_test`, creates three temporary accounts, then deletes them.
 * Prints statuses only: no token, password, hash or connection string.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createWriteStream, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { Client } from 'pg';
import { uuidV7 } from '../src/common/ids/uuid-v7';
import { PasswordHasherService } from '../src/modules/auth/password/password-hasher.service';

const ROOT = join(__dirname, '..');
const PASSWORD = `P9-${randomBytes(9).toString('base64url')}aA1!`;
let port = 0;

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

interface Call {
  status: number;
  text: string;
  headers: Headers;
}

const captured: string[] = [];
const checks: Check[] = [];

function record(name: string, ok: boolean, detail: string): void {
  checks.push({ name, ok, detail });
}

function redactSecrets(blob: string): string {
  const secrets = [
    PASSWORD,
    process.env.JWT_ACCESS_SECRET,
    process.env.JWT_REFRESH_SECRET,
    process.env.DB_PASSWORD,
  ].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  return secrets.reduce(
    (text, secret) => text.split(secret).join('[MASQUÉ]'),
    blob,
  );
}

function leakKind(blob: string, storageDir: string): string {
  const secrets = [
    PASSWORD,
    process.env.JWT_ACCESS_SECRET,
    process.env.JWT_REFRESH_SECRET,
    process.env.DB_PASSWORD,
  ].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  if (secrets.some((secret) => blob.includes(secret))) {
    return 'secret';
  }
  if (/argon2|motDePasseHash/i.test(blob)) {
    return 'condensat';
  }
  if (blob.includes(storageDir) || /[A-Za-z]:\\/.test(blob)) {
    return 'chemin';
  }
  return 'ok';
}

async function call(
  path: string,
  init: {
    method?: string;
    token?: string;
    body?: unknown;
    origin?: string;
  } = {},
): Promise<Call> {
  const headers: Record<string, string> = {};
  if (init.body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (init.token) {
    headers.authorization = `Bearer ${init.token}`;
  }
  if (init.origin) {
    headers.origin = init.origin;
  }
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const text = await response.text();
  captured.push(text);
  return { status: response.status, text, headers: response.headers };
}

async function login(email: string, password: string): Promise<Call> {
  return call('/api/v1/auth/login', {
    method: 'POST',
    body: { email, motDePasse: password },
  });
}

function tokenOf(payload: Call, field: 'accessToken' | 'refreshToken'): string {
  const parsed = JSON.parse(payload.text) as Record<string, unknown>;
  const value = parsed[field];
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Réponse de connexion sans ${field}.`);
  }
  return value;
}

async function stop(child: ChildProcess): Promise<void> {
  if (!child.pid || child.exitCode !== null) {
    return;
  }
  if (process.platform === 'win32') {
    await new Promise<void>((resolve) => {
      const killer = spawn(
        'taskkill',
        ['/PID', String(child.pid), '/T', '/F'],
        {
          stdio: 'ignore',
        },
      );
      killer.on('exit', () => resolve());
      killer.on('error', () => resolve());
    });
    return;
  }
  child.kill('SIGTERM');
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const chosen = typeof address === 'object' && address ? address.port : 0;
      server.close((error) => (error ? reject(error) : resolve(chosen)));
    });
  });
}

async function waitForHealth(): Promise<void> {
  const deadline = Date.now() + 60_000;
  let last = 'aucune réponse';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.status === 200) {
        await response.text();
        return;
      }
      last = String(response.status);
    } catch {
      last = 'connexion refusée';
    }
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  throw new Error(`L'API n'a pas démarré (${last}).`);
}

async function main(): Promise<void> {
  const dotenvPath = process.env.DOTENV_PATH ?? join(ROOT, '.env.test');
  loadDotenv({ path: dotenvPath });
  const database = process.env.DB_NAME ?? '';
  if (!database.endsWith('_test')) {
    throw new Error(
      'Refusé : DB_NAME doit se terminer par _test (base de test uniquement).',
    );
  }
  if (!existsSync(join(ROOT, 'dist', 'main.js'))) {
    throw new Error('dist/main.js est absent : lancer npm run build avant.');
  }

  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database,
  });
  await client.connect();

  const storageDir = await mkdtemp(join(tmpdir(), 'asset-pro-p9-'));
  const logPath = join(tmpdir(), `asset-pro-p9-${process.pid}.log`);
  const log = createWriteStream(logPath);
  const userIds: string[] = [];
  let child: ChildProcess | undefined;

  try {
    const roles = await client.query<{ id: string; code: string }>(
      `SELECT id, code FROM roles
       WHERE deleted_at IS NULL AND code = ANY($1::text[])`,
      [['GESTIONNAIRE_PATRIMOINE', 'AUDITEUR', 'AGENT_INVENTAIRE']],
    );
    if (roles.rowCount !== 3) {
      throw new Error(
        'Rôles système absents de la base de test : exécuter npm run seed.',
      );
    }
    const roleId = new Map(roles.rows.map((row) => [row.code, row.id]));
    const hash = await new PasswordHasherService().hash(PASSWORD);
    const accounts = [
      ['gestionnaire', 'GESTIONNAIRE_PATRIMOINE'],
      ['auditeur', 'AUDITEUR'],
      ['agent', 'AGENT_INVENTAIRE'],
    ] as const;
    const emails = new Map<string, string>();

    for (const [name, code] of accounts) {
      const id = uuidV7();
      const email = `phase9-${name}-${id.slice(0, 8)}@example.test`;
      userIds.push(id);
      emails.set(name, email);
      await client.query(
        `INSERT INTO users (
           id, nom, prenom, email, mot_de_passe_hash, actif, doit_changer_mdp,
           tentatives_echec, created_at, updated_at
         ) VALUES ($1, 'Phase9', $2, $3, $4, true, false, 0, now(), now())`,
        [id, name, email, hash],
      );
      await client.query(
        `INSERT INTO users_roles (user_id, role_id) VALUES ($1, $2)`,
        [id, roleId.get(code)],
      );
    }

    port = await freePort();
    child = spawn(
      process.execPath,
      ['-r', join(ROOT, 'scripts/stdout-blocking.cjs'), 'dist/main.js'],
      {
        cwd: ROOT,
        env: {
          ...process.env,
          DOTENV_PATH: dotenvPath,
          PORT: String(port),
          STORAGE_DIR: storageDir,
          NODE_ENV: 'test',
          LOG_LEVEL: 'warn',
          LOG_PRETTY: 'false',
          THROTTLE_LIMIT: '1000',
          THROTTLE_AUTH_LIMIT: '100',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    child.stdout?.pipe(log);
    child.stderr?.pipe(log);
    await waitForHealth();

    const health = await call('/api/health');
    record(
      'santé et en-têtes helmet',
      health.status === 200 &&
        health.headers.get('x-content-type-options') === 'nosniff' &&
        health.headers.get('x-frame-options') !== null,
      String(health.status),
    );

    const anonymous = await call('/api/v1/biens');
    record(
      'biens sans jeton',
      anonymous.status === 401,
      String(anonymous.status),
    );

    const audit = await call('/api/v1/audit/biens');
    record('audit sans jeton', audit.status === 401, String(audit.status));

    const malformed = await call('/api/v1/auth/login', {
      method: 'POST',
      body: {},
    });
    record(
      'login incomplet',
      malformed.status === 400,
      String(malformed.status),
    );

    const cors = await call('/api/v1/biens', {
      origin: 'https://not-allowed.example',
    });
    record(
      'origine CORS refusée',
      cors.headers.get('access-control-allow-origin') !==
        'https://not-allowed.example',
      cors.headers.get('access-control-allow-origin') ?? 'absente',
    );

    const wrong = await login(emails.get('gestionnaire') ?? '', `${PASSWORD}x`);
    record(
      'mot de passe incorrect',
      wrong.status === 401,
      String(wrong.status),
    );

    const gestionnaire = await login(
      emails.get('gestionnaire') ?? '',
      PASSWORD,
    );
    record(
      'connexion gestionnaire',
      gestionnaire.status === 200,
      String(gestionnaire.status),
    );
    const access = tokenOf(gestionnaire, 'accessToken');
    const me = await call('/api/v1/auth/me', { token: access });
    const meBody = JSON.parse(me.text) as { permissions?: string[] };
    record(
      'profil gestionnaire',
      me.status === 200 && meBody.permissions?.includes('biens:read') === true,
      String(me.status),
    );
    const list = await call('/api/v1/biens', { token: access });
    record(
      'liste des biens',
      list.status === 200 && list.text.includes('"meta"'),
      String(list.status),
    );

    const auditeur = await login(emails.get('auditeur') ?? '', PASSWORD);
    const auditeurAccess = tokenOf(auditeur, 'accessToken');
    const calculate = await call('/api/v1/amortissements/calculer', {
      method: 'POST',
      token: auditeurAccess,
      body: { exercice: 2026, simulation: true },
    });
    record(
      'auditeur ne calcule pas',
      calculate.status === 403,
      String(calculate.status),
    );

    const agent = await login(emails.get('agent') ?? '', PASSWORD);
    const agentAccess = tokenOf(agent, 'accessToken');
    const dotations = await call('/api/v1/amortissements?exercice=2026', {
      token: agentAccess,
    });
    record(
      'agent sans amortissements',
      dotations.status === 403,
      String(dotations.status),
    );

    const refresh = await call('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: tokenOf(agent, 'refreshToken') },
    });
    record(
      'rotation du refresh token',
      refresh.status === 200,
      String(refresh.status),
    );
    const reuse = await call('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: tokenOf(agent, 'refreshToken') },
    });
    record('réutilisation refusée', reuse.status === 401, String(reuse.status));

    const responses = leakKind(captured.join('\n'), storageDir);
    record('réponses sans secret ni chemin', responses === 'ok', responses);
  } finally {
    if (child) {
      await stop(child);
    }
    await new Promise<void>((resolve) => {
      log.end(resolve);
    });
    const journal = await readFile(logPath, 'utf8').catch(() => '');
    const journalKind = leakKind(journal, storageDir);
    record('journal sans secret ni chemin', journalKind === 'ok', journalKind);
    if (checks.length === 1 && journal.length > 0) {
      console.error(redactSecrets(journal).slice(-1200));
    }
    try {
      if (userIds.length > 0) {
        await client.query(
          `DELETE FROM refresh_tokens WHERE user_id = ANY($1::uuid[])`,
          [userIds],
        );
        await client.query(
          `DELETE FROM jetons_reinitialisation WHERE user_id = ANY($1::uuid[])`,
          [userIds],
        );
        await client.query(
          `DELETE FROM users_roles WHERE user_id = ANY($1::uuid[])`,
          [userIds],
        );
        await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [
          userIds,
        ]);
      }
    } finally {
      await client.end();
      await rm(storageDir, { recursive: true, force: true });
      await rm(logPath, { force: true });
    }
    const failed = checks.filter((check) => !check.ok).length;
    for (const check of checks) {
      console.log(
        `${check.ok ? 'OK' : 'ECHEC'}  ${check.name}  ${check.detail}`,
      );
    }
    console.log(`${checks.length - failed}/${checks.length} contrôles`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Échec du contrôle.';
  console.error(message.replace(PASSWORD, '[MOT_DE_PASSE]'));
  process.exitCode = 1;
});
