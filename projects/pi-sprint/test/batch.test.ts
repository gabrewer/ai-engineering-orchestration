import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { inspectSprint, planDigest, runBatch } from '../batch.ts';
import { createWorker } from '../worker.ts';
import { githubManifest } from '../github.ts';
import type { TestContext } from 'node:test';
import type { Worker, Task } from '../types.ts';
import type { Request } from '../github.ts';
import { model, task } from './fixtures.ts';
const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore','pipe','pipe'] }).trim();
async function fixture(t: TestContext, tasks: Task[], change: (m:{approval?:unknown;executionState?:string})=>void = () => {}) {
  const repo = await mkdtemp(path.join(tmpdir(), 'sprint-project-'));
  t.after(async () => {
    const trees = git(repo, 'worktree', 'list', '--porcelain').split('\n').filter(l => l.startsWith('worktree ')).slice(1);
    for (const tree of trees) { const checkout = tree.slice(9); git(repo, 'worktree', 'remove', '--force', checkout); await rm(path.join(path.dirname(checkout), 'results.json'), { force: true }); }
    await rm(repo, { recursive: true, force: true });
  });
  git(repo, 'init'); git(repo, 'config', 'user.name', 'Test'); git(repo, 'config', 'user.email', 'test@example.invalid');
  await writeFile(path.join(repo, 'AGENTS.md'), '**State backend:** filesystem\n');
  await mkdir(path.join(repo,'.pi/skills/builder'), {recursive:true});
  await writeFile(path.join(repo,'.pi/skills/builder/SKILL.md'),'Builder must check upstream inputs.');
  await writeFile(path.join(repo,'inputs.md'),'Reviewed fixture');
  const m = { version: 1, approval: { status: 'approved', recordedBy: 'pm', evidence: 'fixture human approval', planDigest: planDigest(tasks) }, tasks }; change(m);
  await writeFile(path.join(repo, 'plan.json'), JSON.stringify(m)); git(repo, 'add', '.'); git(repo, 'commit', '-m', 'fixture');
  return repo;
}
const run = (repo: string, worker: Worker, signal = new AbortController().signal) => runBatch(repo, 'plan.json', signal, worker);

test('two child processes overlap in real detached worktrees; dependent waits and parent stays clean', async t => {
  const repo = await fixture(t, [task('a'), task('b'), task('c', ['c'], ['a','b'])]);
  const sync = await mkdtemp(path.join(tmpdir(), 'worker-sync-')); t.after(() => rm(sync, { recursive: true, force: true }));
  // Each process waits for its peer: a serial implementation cannot pass this test.
  const code = `const fs=require('node:fs'),p=require('node:path'),id=p.basename(process.cwd()),sync=process.argv[1]; process.stdin.resume();fs.writeFileSync(p.join(sync,id),'ready'); const timer=setInterval(()=>{ if(!fs.existsSync(p.join(sync,id==='a'?'b':'a')))return; clearInterval(timer);fs.writeFileSync(id,'ok'); console.log(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:'fixture checked'}]}})); },20);`;
  const worker = createWorker(model, () => [process.execPath, ['-e', code, sync]], 15000);
  const { results, report } = await run(repo, worker);
  assert.deepEqual(results.map(r => [r.task,r.status,r.observed?.changed,r.observed?.outsideScope]), [['a','returned',['a'],[]],['b','returned',['b'],[]]]);
  assert.equal(results[0].base, results[1].base); assert.equal(git(repo, 'status', '--porcelain'), '');
  assert.deepEqual(JSON.parse(await readFile(report,'utf8')), results);
  await assert.rejects(run(repo, worker), /retire previous/);
});

test('child receives selected contract, role and evidence, with skill discovery still disabled', async t => {
  const repo = await fixture(t,[task('a')]);
  const code = `let prompt='';process.stdin.on('data',b=>prompt+=b);process.stdin.on('end',()=>console.log(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:JSON.stringify({prompt,worker:process.env.PI_SPRINT_WORKER})}]}})));`;
  const worker = createWorker(model, args => { assert.ok(args.includes('--no-skills')); assert.ok(!args.includes('--no-extensions') && !args.includes('-ne'), 'workers must retain configured Pi extensions'); return [process.execPath,['-e',code]]; });
  const {results:[r]} = await run(repo, worker);
  assert.equal(r.status,'returned');
  const child = JSON.parse(r.workerReport!);
  assert.equal(child.worker, '1');
  for (const s of ['Assigned role: builder','Builder must check upstream inputs.','inputs.md','Write a']) assert.ok(child.prompt.includes(s),s);
});
test('default model and sprint model are fallbacks when no role-specific mapping exists', async t => {
  const repo = await fixture(t,[{...task('a'),role:'writer'}]);
  await mkdir(path.join(repo,'.pi/skills/writer'),{recursive:true});
  await writeFile(path.join(repo,'.pi/skills/writer/SKILL.md'),'Write docs');
  await writeFile(path.join(repo,'.pi/skill-models.json'),JSON.stringify({default:{provider:'shared',model:'baseline',thinkingLevel:'medium'}}));
  await writeFile(path.join(repo,'.gitignore'),'.pi/skill-models.local.json\n');
  await writeFile(path.join(repo,'.pi/skill-models.local.json'),JSON.stringify({default:{provider:'local',model:'personal',thinkingLevel:'low'}}));
  git(repo,'add','.'); git(repo,'commit','-m','configure default model');
  const code = `process.stdin.resume(); console.log(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:JSON.stringify(process.argv.slice(1))}]}}));`;
  const {results:[r]} = await run(repo,createWorker(model,args => [process.execPath,['-e',code,'--',...args]]));
  const args:string[] = JSON.parse(r.workerReport!);
  assert.deepEqual(['--provider','--model','--thinking'].map(k=>args[args.indexOf(k)+1]),['local','personal','low']);

  const second = await fixture(t,[task('b')]);
  await writeFile(path.join(second,'.pi/skill-models.json'),JSON.stringify({_readme:'no role model entries'}));
  git(second,'add','.'); git(second,'commit','-m','configure no overrides');
  const {results:[fallback]} = await run(second,createWorker(model,args => [process.execPath,['-e',code,'--',...args]]));
  const fallbackArgs:string[] = JSON.parse(fallback.workerReport!);
  assert.deepEqual(['--provider','--model'].map(k=>fallbackArgs[fallbackArgs.indexOf(k)+1]),['fixture','model']);
});

test('each child launches with its role model and parent-local overrides, without recursive sprint registration', async t => {
  const repo = await fixture(t,[task('a'),{...task('b'),role:'writer'}]);
  await mkdir(path.join(repo,'.pi/skills/writer'),{recursive:true});
  await writeFile(path.join(repo,'.pi/skills/writer/SKILL.md'),'Write docs');
  const shared = {builder:{provider:'build',model:'alpha',thinkingLevel:'low'},writer:{provider:'shared',model:'beta'}};
  await writeFile(path.join(repo,'.pi/skill-models.json'),JSON.stringify(shared));
  await writeFile(path.join(repo,'.gitignore'),'.pi/skill-models.local.json\n');
  await writeFile(path.join(repo,'.pi/skill-models.local.json'),JSON.stringify({writer:{provider:'local',model:'gamma',thinkingLevel:'high'}}));
  git(repo,'add','.'); git(repo,'commit','-m','configure roles');
  const code = `process.stdin.resume(); console.log(JSON.stringify({type:'message_end',message:{role:'assistant',stopReason:'stop',content:[{type:'text',text:JSON.stringify([process.env.PI_SPRINT_WORKER,...process.argv.slice(1)])}]}}));`;
  const {results} = await run(repo,createWorker(model,args => [process.execPath,['-e',code,'--',...args]]));
  for (const [i,expected] of [['build','alpha','low'],['local','gamma','high']].entries()) {
    const args:string[] = JSON.parse(results[i].workerReport!);
    assert.equal(args[0],'1'); assert.ok(!args.includes('--no-extensions'));
    assert.deepEqual(['--provider','--model','--thinking'].map(k=>args[args.indexOf(k)+1]),expected);
  }
});

for (const [label, override, error] of [
  ['missing role', {role:undefined}, /Incomplete handoff/],
  ['unknown role', {role:'missing'}, /skill contract/],
  ['absent upstream input', {evidence:['missing.md']}, /Missing committed evidence/],
  ['outside input', {evidence:['../outside']}, /Incomplete handoff/]
] as [string, Partial<Task>, RegExp][]) test(label+' blocks the entire batch before launch', async t => {
  const repo = await fixture(t,[task('a'),{...task('b'),...override} as Task]);
  await assert.rejects(run(repo,()=>assert.fail('worker launched')),error);
  assert.equal(git(repo,'worktree','list').split('\n').length,1);
});
test('overlapping ownership serializes; unexpected writes fail and are preserved', async t => {
  const repo = await fixture(t, [task('a',['src']),task('b',['src/main'])]);
  const { results, report } = await run(repo, async (_, cwd) => { await writeFile(path.join(cwd,'unexpected'),'keep'); return 'claimed success'; });
  assert.equal(results.length,1);
  const [r] = results;
  assert.equal(r.status,'failed');
  assert.equal(r.workerReport,'claimed success');
  assert.deepEqual(r.observed,{changed:['unexpected'],outsideScope:['unexpected'],head:r.base});
  assert.match(r.diagnostics.join('\n'),/outside assigned paths/);
  assert.deepEqual(JSON.parse(await readFile(report,'utf8')), results);
  assert.equal(await readFile(path.join(r.checkout,'unexpected'),'utf8'),'keep');
});
test('local task list needs no stored approval metadata', async t => {
  const repo = await fixture(t,[task('a')],m => delete m.approval);
  assert.equal((await run(repo,async ()=>'checked')).results[0].status,'returned');
});
for (const state of ['blocked', 'awaiting-acceptance', 'unknown']) test(`no worker starts with executionState ${state}`, async t => {
  const repo = await fixture(t,[task('a')], m => { m.executionState = state; });
  await assert.rejects(run(repo, () => assert.fail('dispatched')), /Sprint stopped|unintegrated tasks|Unknown sprint executionState/);
  assert.equal(git(repo,'worktree','list').split('\n').length, 1);
});

test('a dependent starts only after its reviewed prerequisite has a reachable integration commit', async t => {
  const repo = await fixture(t,[task('a'),task('b',['b'],['a'])]);
  const filename = path.join(repo,'plan.json'); const m = JSON.parse(await readFile(filename,'utf8'));
  Object.assign(m.tasks[0], { status: 'integrated', commit: 'f'.repeat(40) });
  const save = async () => { await writeFile(filename,JSON.stringify(m)); git(repo,'add','plan.json'); git(repo,'commit','-m','record progress'); };
  await save(); let calls = 0;
  await assert.rejects(run(repo,async () => { calls++; return 'unexpected dispatch'; })); assert.equal(calls,0);
  await writeFile(path.join(repo,'a'),'reviewed work'); git(repo,'add','a'); git(repo,'commit','-m','integrate a');
  m.tasks[0].commit = git(repo,'rev-parse','HEAD'); await save();
  const {results} = await run(repo,async () => 'fixture checked'); assert.deepEqual(results.map(r => r.task), ['b']); assert.equal(results[0].status,'returned');
});

const issueBody = (m:unknown) => `Source brief and human-readable checklist\r\n\r\n\`\`\`pi-sprint\r\n${JSON.stringify(m)}\r\n\`\`\`\r\n`;
const issueFixture = (body:string) => ({number: 42, state: 'open', html_url: 'https://github.com/sample/project/issues/42', user: {login:'maintainer'}, body});

test('GitHub mode dispatches from the issue, without a local plan or provider mutations', async t => {
  const repo = await fixture(t,[task('a'),task('b'),task('c',['c'],['a','b'])]);
  const manifest = JSON.parse(await readFile(path.join(repo,'plan.json'),'utf8'));
  const body = issueBody(manifest);
  git(repo,'rm','plan.json'); git(repo,'remote','add','origin','git@github.com:sample/project.git');
  await writeFile(path.join(repo,'AGENTS.md'),'**State backend:** github-issues\n'); git(repo,'add','AGENTS.md'); git(repo,'commit','-m','use issues');
  const get: Request = async (_,endpoint) => {
    if (endpoint === 'repos/sample/project/issues/42') return issueFixture(body);
    assert.equal(endpoint,'repos/sample/project/collaborators/maintainer/permission'); return {permission:'write'};
  };
  const runIssue = (request:Request, worker:Worker) => runBatch(repo,'#42',new AbortController().signal,worker,request);
  const plain:Request = async (cwd,ep) => ep.endsWith('/42') ? issueFixture('- [ ] Update a and b independently; verify with unit tests.') : get(cwd,ep);
  const p = await inspectSprint(repo,'42',undefined,plain);
  assert.equal(p.mode,'issue');
  await assert.rejects(runBatch(repo,'42',new AbortController().signal,()=>assert.fail(),plain,'old digest',[task('a')]),/changed/);
  await assert.rejects(runBatch(repo,'42',new AbortController().signal,()=>assert.fail(),plain,p.digest,[task('a',['src']),task('b',['src/b'])]),/overlapping/);
  const {results} = await runIssue(get,async () => 'fixture checked');
  assert.deepEqual(results.map(r => [r.task,r.status]),[['a','returned'],['b','returned']]);
});

test('plain issue dispatches two real worker checkouts without any manifest', async t => {
  const repo = await fixture(t,[task('a')]); git(repo,'rm','plan.json'); git(repo,'remote','add','origin','https://github.com/sample/project.git');
  await writeFile(path.join(repo,'AGENTS.md'),'**State backend:** github-issues\n'); git(repo,'add','.'); git(repo,'commit','-m','plain issue');
  const get:Request=async (_,ep)=>ep.endsWith('/42')?issueFixture('- [ ] Write a\n- [ ] Write b'):{permission:'write'};
  const p=await inspectSprint(repo,'42',undefined,get);
  const r=await runBatch(repo,'42',new AbortController().signal,async(t,cwd)=>{await writeFile(path.join(cwd,t.id),'ok');return 'ok';},get,p.digest,[task('a'),task('b')]);
  assert.deepEqual(r.results.map(t=>[t.status,t.observed?.changed]),[['returned',['a']],['returned',['b']]]);
});

test('GitHub adapter refuses ambiguous, wrong-repo, untrusted and unavailable records', async () => {
  const origin = 'https://github.com/sample/project.git', base = issueFixture(issueBody({}));
  const read = (record:unknown, permission='write', target='42') => githubManifest('.',target,origin,undefined,async (_,ep) => ep.endsWith('/permission') ? {permission} : record);
  await assert.rejects(read(base,'read'),/writer/);
  await assert.rejects(read({...base,state:'closed'}),/open issue/);
  await assert.rejects(read({...base,pull_request:{}}),/pull request/);
  await assert.rejects(read({...base,html_url:'https://github.com/example/other/issues/42'}),/origin repository/);
  for (const body of [base.body+base.body,'```pi-sprint\n{}']) await assert.rejects(read({...base,body}),/exactly one/);
  await assert.rejects(read({...base,body:issueBody({}).replace('{}','not JSON')}), SyntaxError);
  await assert.rejects(read(base,'write','plan.json'),/issue-number/);
  await assert.rejects(githubManifest('.','42',origin,undefined,async () => {throw Error('gh authentication failed');}),/authentication failed/);
});

test('an explicitly configured timeout terminates the child and preserves partial work', async t => {
  const repo = await fixture(t,[task('a')]);
  const worker = createWorker(model, () => [process.execPath,['-e',"require('node:fs').writeFileSync('a','partial');setInterval(()=>{},1000)"]],80);
  const {results:[r]} = await run(repo,worker);
  assert.equal(r.status,'failed');
  assert.equal(r.workerReport,null);
  assert.match(r.diagnostics.join('\n'),/Worker timed out/);
  assert.deepEqual(r.observed?.changed,['a']);
});

test('cancellation terminates a real child and preserves partial work', async t => {
  const repo = await fixture(t,[task('a')]); const controller = new AbortController();
  const worker = createWorker(model, () => [process.execPath,['-e',"require('node:fs').writeFileSync('a','partial');setInterval(()=>{},1000)"]],10000);
  const {results} = await run(repo, async (task,cwd,signal) => {
    const poll = setInterval(async () => {try { await readFile(path.join(cwd,'a')); controller.abort(); } catch {}},30);
    try { return await worker(task,cwd,signal); } finally {clearInterval(poll);}
  },controller.signal);
  assert.equal(results[0].status,'cancelled');
  assert.equal(results[0].workerReport,null);
  assert.match(results[0].diagnostics.join('\n'),/Cancelled/);
  assert.deepEqual(results[0].observed?.changed,['a']);
});
