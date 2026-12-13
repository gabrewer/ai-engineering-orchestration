import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { githubManifest } from './github.ts';

import type { Task, Handoff, Plan, WorkerAssignment, WorkerResult, Worker, Update } from './types.ts';
import type { Request } from './github.ts';
const exec = promisify(execFile);
const git = async (cwd: string, ...args: string[]) => (await exec('git', ['-C', cwd, ...args], { maxBuffer: 8 * 1024 ** 2 })).stdout;
const id = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const literal = (p: unknown): p is string => typeof p === 'string' && p.length > 0 && !p.split('/').some(s => !s || s === '.' || s === '..' || s.toLowerCase() === '.git') && !/[\\:*?\[\]\x00-\x1f]/.test(p);
const contains = (dir: string, p: string) => p === dir || p.startsWith(dir + '/');
const collides = (a: string, b: string) => contains(a.toLowerCase(), b.toLowerCase()) || contains(b.toLowerCase(), a.toLowerCase());

export const planDigest = (tasks: Task[]) => createHash('sha256').update(JSON.stringify(tasks.map(t => [t.id, t.assignment, t.paths, t.dependsOn, t.verify, t.role, t.evidence]))).digest('hex');

// Resolve inputs from the exact commit workers will receive. A symlink is not a contract or evidence file.
async function regularBlob(repo: string, base: string, file: string) {
  const entry = await git(repo, 'ls-tree', '-z', base, '--', file);
  return /^100(?:644|755) blob [0-9a-f]+\t/.test(entry) && entry.split('\t')[1] === file + '\0';
}

async function prepareHandoff(repo: string, base: string, task: WorkerAssignment): Promise<Handoff> {
  const { role, evidence } = task;
  if (typeof role !== 'string' || !id.test(role) || !Array.isArray(evidence) || !evidence.every(literal))
    throw Error(`Incomplete handoff for ${task.id}: supply the assigned role and required repository-relative evidence files ([] only if none required).`);
  const contracts = [];
  for (const root of ['.pi/skills', '.agents/skills']) {
    const file = `${root}/${role}/SKILL.md`;
    if (await regularBlob(repo, base, file)) contracts.push(file);
  }
  if (contracts.length !== 1) throw Error(`Expected one committed skill contract for ${role} in .pi/skills or .agents/skills; found ${contracts.length}.`);
  const contractPath = contracts[0];
  const contract = await git(repo, 'show', `${base}:${contractPath}`);
  if (!contract.trim()) throw Error(`Empty contract: ${contractPath}`);
  for (const file of evidence) {
    if (!await regularBlob(repo, base, file)) throw Error(`Missing committed evidence file for ${task.id}: ${file}`);
  }
  return { ...task, contract, contractPath };
}

async function readPlan(repo: string, manifest: string, base: string, signal?: AbortSignal, request?: Request): Promise<Plan> {
  const markers = [...(await readFile(path.join(repo, 'AGENTS.md'), 'utf8')).matchAll(/^\*\*State backend:\*\* ([\w-]+)\s*$/gm)];
  if (markers.length !== 1) throw Error('Expected one state backend in AGENTS.md.');
  let m: {version:number;tasks:Task[];executionState?:string};
  switch (markers[0][1]) {
    case 'filesystem':
      if (!literal(manifest)) throw Error('Use a repository-relative manifest path.');
      m = JSON.parse(await git(repo, 'show', `${base}:${manifest}`)); break;
    case 'github-issues':
      { const record = await githubManifest(repo, manifest, await git(repo, 'remote', 'get-url', 'origin'), signal, request);
        if (record.issueBrief) return { ...record.issueBrief, mode: 'issue', batch: [], integrated: [] };
        m = record.manifest; break; }
    default: throw Error('Unsupported state backend in AGENTS.md.');
  }
  if (m.version !== 1) throw Error('Unsupported task manifest version.');
  if (!Array.isArray(m.tasks) || !m.tasks.length) throw Error('Expected an ordered list of approved tasks.');
  const digest = planDigest(m.tasks); // Pinned by the explicit /sprint invocation, not by an approval field.
  const seen = new Set<string>(), integrated = new Set<string>(), batch: Task[] = [];
  for (const t of m.tasks) {
    if (typeof t.id !== 'string' || !id.test(t.id) || seen.has(t.id.toLowerCase()) || !Array.isArray(t.dependsOn) || !t.dependsOn.every(d => seen.has(d)) || t.id !== t.id.toLowerCase()) throw Error('Use unique lowercase task IDs and list dependencies before dependents.');
    seen.add(t.id);
    if (!Array.isArray(t.paths) || !t.paths.length || !t.paths.every(literal) || !t.assignment?.trim() || !t.verify?.trim()) throw Error(`Incomplete assignment or invalid ownership: ${t.id}`);
    if (t.status === 'integrated') {
      if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(t.commit ?? '') || !t.dependsOn.every(d => integrated.has(d))) throw Error(`Missing integration evidence: ${t.id}`);
      await git(repo, 'merge-base', '--is-ancestor', t.commit!, base);
      integrated.add(t.id);
    } else if (t.status !== 'pending') throw Error(`Unrecognized task state: ${t.id}`);
    else if (batch.length < 2 && t.dependsOn.every(d => integrated.has(d)) && !batch.some(a => a.paths.some(p => t.paths.some(q => collides(p, q))))) batch.push(t);
  }
  const state = m.executionState ?? 'running';
  if (!['running', 'blocked', 'awaiting-acceptance'].includes(state)) throw Error('Unknown sprint executionState.');
  if (state === 'awaiting-acceptance' && integrated.size !== m.tasks.length) throw Error('Acceptance handoff has unintegrated tasks.');
  return { batch, state, digest, integrated: [...integrated] };
}

export async function inspectSprint(cwd: string, manifest: string, signal?: AbortSignal, request?: Request) {
  const repo = await realpath((await git(cwd, 'rev-parse', '--show-toplevel')).trim());
  const base = (await git(repo, 'rev-parse', 'HEAD')).trim();
  return readPlan(repo, manifest, base, signal, request);
}

export async function checkRetirement(cwd: string, results: WorkerResult[]) {
  const normalize = (p: string) => process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p);
  const registered = new Set((await git(cwd, 'worktree', 'list', '--porcelain', '-z')).split('\0').filter(s => s.startsWith('worktree ')).map(s => normalize(s.slice(9))));
  for (const { checkout } of results) {
    if (registered.has(normalize(checkout))) return false;
    try { await lstat(checkout); return false; } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  }
  return true;
}

export async function runBatch(cwd: string, manifest: string, signal: AbortSignal, worker: Worker, request?: Request, expectedDigest?: string, assignments?: WorkerAssignment[], update?: Update) {
  const repo = await realpath((await git(cwd, 'rev-parse', '--show-toplevel')).trim());
  if ((await git(repo, 'status', '--porcelain')).length) throw Error('Parent must be clean; workers start at committed HEAD.');
  const base = (await git(repo, 'rev-parse', 'HEAD')).trim();
  const { batch, state, digest, mode } = await readPlan(repo, manifest, base, signal, request);
  const tasks = assignments ?? batch;
  if (assignments) {
    if (mode !== 'issue' || !expectedDigest || !Array.isArray(tasks) || !tasks.length || tasks.length > 2) throw Error('Expected one or two issue assignments.');
    for (const [i,t] of tasks.entries()) {
      if (typeof t.id !== 'string' || !id.test(t.id) || !t.assignment?.trim() || !t.verify?.trim() || !t.paths?.length || !t.paths.every(literal)) throw Error('Assignment needs a safe task ID, owned paths, concrete work and verification.');
      if (tasks.slice(0,i).some(a => a.id.toLowerCase() === t.id.toLowerCase() || a.paths.some(p => t.paths.some(q => collides(p,q))))) throw Error('Duplicate IDs or overlapping worker ownership.');
    }
  }
  if (state !== 'running' || (expectedDigest && digest !== expectedDigest)) throw Error('Sprint stopped or approved plan changed; not dispatching.');
  if (!tasks.length) throw Error('No ready tasks. Nothing dispatched.');
  signal.throwIfAborted();
  // Optional project convention. Read local overrides from the parent, not the detached checkout.
  const maps = await Promise.all(['skill-models.json', 'skill-models.local.json'].map(async name => {
    try {
      const value = JSON.parse(await readFile(path.join(repo, '.pi', name), 'utf8'));
      if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error(`Invalid .pi/${name}`);
      return value as Record<string, {provider:string; model:string; thinkingLevel?:string}>;
    } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw e; }
  }));
  const configured = maps.some(Boolean), roles = { ...maps[0], ...maps[1] };
  const prepared = await Promise.all(tasks.map(async task => {
    const handoff = await prepareHandoff(repo, base, task);
    if (configured) {
      const entry = Object.hasOwn(roles, task.role) ? roles[task.role] : roles.default;
      if (entry !== undefined) {
        if (typeof entry?.provider !== 'string' || !entry.provider.trim() || typeof entry.model !== 'string' || !entry.model.trim()
          || (entry.thinkingLevel !== undefined && !['off','minimal','low','medium','high','xhigh','max'].includes(entry.thinkingLevel)))
          throw Error(`Invalid skill model for ${task.role}${task.role !== 'default' && !Object.hasOwn(roles, task.role) ? ' via default' : ''}.`);
        handoff.roleModel = { provider:entry.provider, id:entry.model, thinkingLevel:entry.thinkingLevel };
      }
    }
    return handoff;
  }));
  const key = createHash('sha256').update(repo).digest('hex').slice(0, 24);
  const root = path.join(await realpath(tmpdir()), `pi-sprint-${key}`);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const lock = path.join(root, 'active');
  try { await mkdir(lock); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw Error(`Batch already active or interrupted: ${lock}`); throw e; }
  try {
    const registered = (await git(repo, 'worktree', 'list', '--porcelain', '-z')).split('\0');
    if (registered.some(line => line.startsWith('worktree ') && path.resolve(line.slice(9)).toLowerCase().startsWith(path.resolve(root).toLowerCase() + path.sep))) throw Error(`Reconcile and retire previous worker checkouts under ${root} first.`);
    if ((await git(repo, 'rev-parse', 'HEAD')).trim() !== base || (await git(repo, 'status', '--porcelain')).length) throw Error('Parent changed during preflight; dispatch cancelled.');
    signal.throwIfAborted();
    const dir = await mkdtemp(path.join(root, 'batch-'));
    update?.({type:'batch'});
    for(const t of prepared) update?.({type:'worker',id:t.id,status:'queued',activity:t.assignment,model:t.roleModel && `${t.roleModel.provider}/${t.roleModel.id}`});
    const results = await Promise.all(prepared.map(async task => {
      const progress=(status: string,activity: string,result?: WorkerResult)=>update?.({type:'worker',id:task.id,status,activity,result});
      const checkout = path.join(dir, task.id);
      const r: WorkerResult = { task: task.id, role: task.role, contractPath: task.contractPath, evidence: task.evidence, base, checkout, status: 'failed', verificationRequested: task.verify, workerReport: null, diagnostics: [], observed: null };
      try {
        signal.throwIfAborted();
        progress('preparing','Creating isolated checkout');
        await git(repo, 'worktree', 'add', '--detach', checkout, base);
        progress('running',task.assignment);
        try { r.workerReport = await worker(task, checkout, signal, tool=>progress('running',`Running ${tool}`)); r.status = 'returned'; }
        catch (e) { r.diagnostics.push(e instanceof Error ? e.message : String(e)); r.status = signal.aborted ? 'cancelled' : 'failed'; }
        const files = (await git(checkout, 'diff', '--name-only', '--no-renames', '-z', base)) + (await git(checkout, 'ls-files', '--others', '--exclude-standard', '-z'));
        const changed = [...new Set(files.split('\0').filter(Boolean))];
        const outsideScope = changed.filter(p => !task.paths.some(s => contains(s, p)));
        const head = (await git(checkout, 'rev-parse', 'HEAD')).trim();
        r.observed = { changed, outsideScope, head };
        if (outsideScope.length) r.diagnostics.push('Changes outside assigned paths.');
        if (head !== base) r.diagnostics.push('Worker HEAD differs from the assigned base.');
        if (outsideScope.length || head !== base) r.status = 'failed';
      } catch (e) {
        r.status = signal.aborted ? 'cancelled' : 'failed';
        r.diagnostics.push(e instanceof Error ? e.message : String(e));
      }
      progress(r.status, r.status === 'returned' ? 'Report returned; awaiting parent review' : `Extension diagnostic: ${r.diagnostics[0] ?? 'See batch results.'}`, r);
      return r;
    }));
    const report = path.join(dir, 'results.json');
    await writeFile(report, JSON.stringify(results, null, 2), { mode: 0o600 });
    return { report, results };
  } finally { await rmdir(lock); }
}
