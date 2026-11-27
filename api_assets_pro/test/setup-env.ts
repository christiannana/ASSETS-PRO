import 'reflect-metadata';
import { loadTestEnv } from './test-env';

loadTestEnv();

// Uploaded files of the e2e suites never land in the developer's `./storage`:
// `global-setup.ts` creates a temporary directory and `global-teardown.ts` removes it.
if (process.env.E2E_STORAGE_DIR) {
  process.env.STORAGE_DIR = process.env.E2E_STORAGE_DIR;
}
