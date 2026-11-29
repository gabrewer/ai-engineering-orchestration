import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { inspectSprint, runBatch, checkRetirement } from './batch.mjs';
import { createWorker } from './worker.mjs';
import { installSprint } from './continuation.mjs';

export default function (pi: ExtensionAPI) {
  installSprint(pi, {
    inspect: inspectSprint,
    retired: checkRetirement,
    dispatch: (cwd, target, signal, model, digest) => runBatch(cwd, target, signal, createWorker(model), undefined, digest),
  });
}
