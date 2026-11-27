'use strict';

/** The smoke test kills the process on failure; blocking stdio keeps the crash log. */
for (const stream of [process.stdout, process.stderr]) {
  if (stream._handle && typeof stream._handle.setBlocking === 'function') {
    stream._handle.setBlocking(true);
  }
}
