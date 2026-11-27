import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  renderRolesPermissionsDoc,
  ROLES_PERMISSIONS_DOC_PATH,
} from './roles-permissions.doc';

/** `npm run docs:roles`: regenerates docs/ROLES_PERMISSIONS.md. */
const target = join(process.cwd(), ROLES_PERMISSIONS_DOC_PATH);
writeFileSync(target, renderRolesPermissionsDoc(), 'utf8');
process.stdout.write(`${ROLES_PERMISSIONS_DOC_PATH} généré.\n`);
