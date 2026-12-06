import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { installSprint } from '../continuation.ts';

import {fakeHost, task, result, model} from './fixtures.ts';
import type { ControllerDeps, Plan } from '../types.ts';
function host() {
  const queue:string[] = [], dispatches:string[][] = [], notes:string[] = [];
  const {pi, handlers, commands}=fakeHost(m=>{queue.push(m);});
  const plan:Plan = { digest:'approved', state:'running', batch:[task('a')], integrated:[] };
  const ctx = {cwd:'/repo',model,isIdle:()=>true,ui:{notify:(m:string)=>notes.push(m)},abort(){} };
  const deps:ControllerDeps = {inspect:async()=>plan, retired:async()=>true, dispatch:async()=>{
    dispatches.push(plan.batch.map(t=>t.id));
    return {report:'results.json',results:plan.batch.map(t=>result(t.id))};
  }};
  const tools = installSprint(pi, {
    inspect:(...a)=>deps.inspect(...a), retired:(...a)=>deps.retired(...a), dispatch:(...a)=>deps.dispatch(...a),
  });
  const command = async (n:string,args='') => {await commands[n](args,ctx); await flush();};
  const deliver = async () => { assert.ok(queue.length); return (await handlers.input({source:'extension',text:queue.shift()})).action; };
  const settle = async (tool=true) => {if(tool) handlers.tool_execution_end(); handlers.agent_settled({aborted:false}); await flush();};
  return {command,deliver,settle,handlers,plan,dispatches,queue,notes,deps,tools};
}

test('a worker refuses start and resume before even inspecting a target', async () => {
  const previous = process.env.PI_SPRINT_WORKER;
  process.env.PI_SPRINT_WORKER = '1';
  let h: ReturnType<typeof host>;
  try { h = host(); } finally {
    if (previous === undefined) delete process.env.PI_SPRINT_WORKER;
    else process.env.PI_SPRINT_WORKER = previous;
  }
  let inspections = 0;
  h.deps.inspect = async () => { inspections++; return h.plan; };
  await h.command('sprint','42');
  await h.command('sprint-resume');
  assert.deepEqual(h.notes, Array(2).fill('Sprint workers cannot start or resume a sprint. Return control to team-lead.'));
  assert.equal(inspections,0);
  assert.deepEqual(h.dispatches,[]);
  assert.deepEqual(h.queue,[]);
});

test('progress leads to another coordinator turn, then a dependent batch and final acceptance handoff',async()=>{
  const h=host(); await h.command('sprint','42'); assert.deepEqual(h.dispatches,[['a']]);
  assert.equal(await h.deliver(),'continue'); await h.settle(false); // progress report alone
  assert.equal(await h.deliver(),'continue'); h.plan.integrated=['a']; h.plan.batch=[task('b')];
  h.deps.retired=async()=>false; await h.settle(); assert.deepEqual(h.dispatches,[['a']]);
  assert.equal(await h.deliver(),'continue'); h.deps.retired=async()=>true; await h.settle(); assert.deepEqual(h.dispatches,[['a'],['b']]);
  assert.equal(await h.deliver(),'continue'); h.plan.integrated.push('b'); h.plan.batch=[]; await h.settle();
  assert.match(h.queue[0],/acceptance checklist/); assert.equal(await h.deliver(),'continue'); h.plan.state='awaiting-acceptance'; await h.settle();
  assert.equal(h.queue.length,0); assert.match(h.notes.at(-1)!,/awaiting-acceptance/);
});
test('explicit /sprint on an ordinary issue delegates without approval ceremony and stops on evidenced handoff', async()=>{
  const h=host(); Object.assign(h.plan,{mode:'issue',body:'- [ ] Implement CLI',title:'CLI sprint',url:'https://github.com/o/r/issues/42',batch:[]});
  await assert.rejects(h.tools.workers([]),/active issue sprint/);
  await h.command('sprint','42'); assert.match(h.queue[0],/Implement CLI/); assert.equal(await h.deliver(),'continue');
  h.deps.dispatch=async (...args)=>({results:args[5]!.map(t=>result(t.id)),report:'r.json'});
  const batch=await h.tools.workers([task('a')]); assert.equal(batch.results[0].task,'a'); await h.settle();
  assert.match(h.queue[0],/r.json/); await h.deliver(); await h.tools.handoff('awaiting-acceptance','issue comment #4');
  await h.settle(); assert.equal(h.queue.length,0); assert.match(h.notes.at(-1)!,/awaiting-acceptance/);
});

test('issue start and resume text reaches team-lead once, after target revalidation',async()=>{
  const h=host(),targets:string[]=[];
  Object.assign(h.plan,{mode:'issue',title:'CLI',url:'issue42',body:'Existing scope'});
  h.deps.inspect=async (_,target)=>{targets.push(target);return h.plan;};
  await h.command('sprint','#42 Check existing fixtures first.\nKeep the old CLI.');
  assert.ok(h.queue[0].endsWith('Check existing fixtures first.\nKeep the old CLI.'));
  assert.equal(await h.deliver(),'continue'); await h.settle(); assert.doesNotMatch(h.queue[0],/old CLI/);
  await h.handlers.input({source:'interactive',text:'wait'});
  await h.command('sprint-resume','Use the local smoke suite instead.');
  assert.equal(await h.deliver(),'handled'); assert.ok(h.queue[0].endsWith('Use the local smoke suite instead.'));
  assert.equal(await h.deliver(),'continue'); assert.ok(targets.every(t=>t==='#42'));
});
test('structured --once gives team-lead the note before dispatch and preserves paths with spaces',async()=>{
  for(const args of ['"docs/my sprint.json" Check fixtures.', 'docs/my sprint.json -- Check fixtures.']) {
    const h=host(); h.deps.inspect=async(_,t)=>{assert.equal(t,'docs/my sprint.json');return h.plan;};
    await h.command('sprint','--once '+args);
    assert.equal(h.dispatches.length,0); assert.ok(h.queue[0].endsWith('Check fixtures.'));
    await h.deliver(); await h.settle(false); assert.deepEqual(h.dispatches,[['a']]); assert.equal(h.queue.length,0);
  }
});
test('structured steering can pause before any workers launch',async()=>{
  const h=host(); await h.command('sprint','docs/sprint.json Wait for the fixture.');
  await h.deliver(); await h.tools.handoff('blocked','fixture unavailable'); await h.settle();
  assert.equal(h.dispatches.length,0); assert.equal(h.queue.length,0);
});

test('human interruption invalidates queued turn even after explicit resume',async()=>{
  const h=host(); await h.command('sprint','42'); await h.handlers.input({source:'interactive',text:'question'});
  await h.command('sprint-resume'); assert.equal(await h.deliver(),'handled'); assert.equal(await h.deliver(),'continue');
  await h.command('sprint-stop'); await h.settle(); assert.deepEqual(h.dispatches,[['a']]); assert.equal(h.queue.length,0);
});
for (const change of ['digest','state','error'] as const) test(`queued continuation fails closed on ${change}`,async()=>{
  const h=host(); await h.command('sprint','42'); if(change==='error') h.deps.inspect=async()=>{throw Error('offline')}; else h.plan[change]=change==='state'?'blocked':'revised';
  assert.equal(await h.deliver(),'handled'); await h.settle(); assert.equal(h.queue.length,0);
});
test('single batch, failure, and repeated tool-free turns do not run forever',async()=>{
  const h=host(); await h.command('sprint','--once 42'); assert.equal(h.queue.length,0);
  h.deps.dispatch=async()=>({results:[result('a','failed')],report:'failed.json'});
  await h.command('sprint','42'); assert.match(h.notes.at(-1)!,/no automatic retry/); assert.equal(h.queue.length,0);
  const j=host(); await j.command('sprint','42'); for(let n=0;n<2;n++) {await j.deliver(); await j.settle(false);}
  assert.equal(j.queue.length,0); assert.match(j.notes.at(-1)!,/limit reached/);
});
