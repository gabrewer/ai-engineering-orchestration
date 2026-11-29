// Prints the plan identity for PM; does not write or approve anything.
import { readFile } from 'node:fs/promises';
import { planDigest } from './batch.mjs';
const manifest = JSON.parse(await readFile(process.argv[2], 'utf8'));
console.log(planDigest(manifest.tasks));
