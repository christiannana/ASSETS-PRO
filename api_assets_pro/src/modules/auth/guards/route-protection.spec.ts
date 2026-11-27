import 'reflect-metadata';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';

/** `@SkipThrottle()` stores `true` under `THROTTLER:SKIP` + the throttler name. */
const THROTTLER_SKIP_DEFAULT = 'THROTTLER:SKIPdefault';
import { PERMISSION_CATALOG } from '../../../database/seeds/permissions.catalog';
import {
  IS_PUBLIC_KEY,
  REQUIRED_PERMISSIONS_KEY,
  STRICT_THROTTLE_KEY,
} from '../decorators/auth.decorators';

/** Routes reachable with no access token. Anything else here is a mistake. */
const PUBLIC_ROUTES = [
  'GET api/health',
  'POST auth/forgot-password',
  'POST auth/login',
  'POST auth/logout',
  'POST auth/refresh',
  'POST auth/reset-password',
];

/**
 * Authenticated, but not tied to a permission: the caller's own session.
 * `/auth/me` is deliberately outside the stricter auth rate limit (README).
 */
const SESSION_ROUTES = ['GET auth/me', 'POST auth/change-password'];

const CATALOG = new Set(
  PERMISSION_CATALOG.map((permission) => permission.code),
);

interface RouteFact {
  id: string;
  isPublic: boolean;
  permissions: string[];
  strictThrottle: boolean;
  skipThrottle: boolean;
}

function controllerFiles(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = join(directory, entry.name);
    if (entry.isDirectory()) {
      found.push(...controllerFiles(full));
    } else if (entry.name.endsWith('.controller.ts')) {
      found.push(full);
    }
  }
  return found;
}

type ControllerClass = abstract new (...args: never[]) => object;

function isController(value: unknown): value is ControllerClass {
  return (
    typeof value === 'function' && Reflect.hasMetadata(PATH_METADATA, value)
  );
}

function loadControllers(): ControllerClass[] {
  const files = controllerFiles(join(__dirname, '..', '..', '..'));
  const controllers: ControllerClass[] = [];
  for (const file of files) {
    // Loaded from disk so a new controller file cannot skip this inventory.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const exported = require(file) as Record<string, unknown>;
    const found = Object.values(exported).filter(isController);
    if (found.length === 0) {
      throw new Error(`Aucun contrôleur exporté par ${file}`);
    }
    controllers.push(...found);
  }
  return controllers;
}

function routePath(controllerPath: unknown, methodPath: unknown): string {
  const parts = [controllerPath, methodPath]
    .flatMap((value) => (typeof value === 'string' ? value.split('/') : []))
    .filter((part) => part.length > 0);
  return parts.join('/');
}

function readRoutes(): RouteFact[] {
  const routes: RouteFact[] = [];
  for (const controller of loadControllers()) {
    const skipThrottle =
      Reflect.getMetadata(THROTTLER_SKIP_DEFAULT, controller) === true;
    const prototype = controller.prototype as Record<string, unknown>;
    for (const methodName of Object.getOwnPropertyNames(prototype)) {
      const handler = prototype[methodName];
      if (typeof handler !== 'function') {
        continue;
      }
      const httpMethod: unknown = Reflect.getMetadata(METHOD_METADATA, handler);
      if (typeof httpMethod !== 'number') {
        continue;
      }
      const http = RequestMethod[httpMethod];
      if (typeof http !== 'string') {
        continue;
      }
      const permissions = Reflect.getMetadata(
        REQUIRED_PERMISSIONS_KEY,
        handler,
      ) as unknown;
      routes.push({
        id: `${http} ${routePath(
          Reflect.getMetadata(PATH_METADATA, controller),
          Reflect.getMetadata(PATH_METADATA, handler),
        )}`,
        isPublic:
          Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true ||
          Reflect.getMetadata(IS_PUBLIC_KEY, controller) === true,
        permissions: Array.isArray(permissions)
          ? permissions.filter(
              (item): item is string => typeof item === 'string',
            )
          : [],
        strictThrottle:
          Reflect.getMetadata(STRICT_THROTTLE_KEY, handler) === true,
        skipThrottle,
      });
    }
  }
  return routes;
}

describe('protection des routes', () => {
  const routes = readRoutes();
  const byId = new Map(routes.map((route) => [route.id, route]));

  it('découvre chaque contrôleur et ne déclare pas deux fois la même route', () => {
    expect(routes.length).toBeGreaterThanOrEqual(120);
    const ids = routes.map((route) => route.id);
    expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
  });

  it('ne laisse publiques que les routes d’authentification et la sonde de santé', () => {
    const publics = routes
      .filter((route) => route.isPublic)
      .map((route) => route.id)
      .sort();
    expect(publics).toEqual([...PUBLIC_ROUTES].sort());
    for (const id of PUBLIC_ROUTES) {
      expect(byId.get(id)?.permissions).toEqual([]);
    }
  });

  it('exige une permission du catalogue sur toutes les autres routes', () => {
    const open = routes
      .filter((route) => !route.isPublic && route.permissions.length === 0)
      .map((route) => route.id)
      .sort();
    expect(open).toEqual([...SESSION_ROUTES].sort());

    const unknown = routes.flatMap((route) =>
      route.permissions
        .filter((code) => !CATALOG.has(code))
        .map((code) => `${route.id} → ${code}`),
    );
    expect(unknown).toEqual([]);
  });

  it('resserre le débit sur /auth sauf /auth/me, et exempte la sonde', () => {
    for (const id of PUBLIC_ROUTES) {
      if (id.startsWith('GET api/health')) {
        expect(byId.get(id)?.skipThrottle).toBe(true);
        expect(byId.get(id)?.strictThrottle).toBe(false);
      } else {
        expect(byId.get(id)?.strictThrottle).toBe(true);
      }
    }
    expect(byId.get('POST auth/change-password')?.strictThrottle).toBe(true);
    expect(byId.get('GET auth/me')?.strictThrottle).toBe(false);
  });
});
