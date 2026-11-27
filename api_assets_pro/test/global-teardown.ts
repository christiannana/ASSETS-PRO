import { rmSync } from 'node:fs';

/** Removes the temporary storage directory created by `global-setup.ts`. */
export default function globalTeardown(): void {
  const directory = process.env.E2E_STORAGE_DIR;
  if (directory) {
    rmSync(directory, { recursive: true, force: true });
  }
}
