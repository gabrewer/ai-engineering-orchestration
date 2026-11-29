import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { installSprint } from '../continuation.mjs';

function host() {
  const handlers = {}, commands = {}, queue = [], dispatches = [], notes = [];
  const plan = { digest:'approved', state:'running', batch:[{id:'a'}], integrated:[] };
  const ctx = {cwd:'/repo',model:{},isIdle:()=>true,ui:{notify:m=>notes.push(m)},abort(){} };
  const deps = {inspect:async()=>plan, retired:async()=>true, dispatch:async()=>{
    dispatches.push(plan.batch.map(t=>t.id));
    return {report:'results.json',results:plan.batch.map(t=>({task:t.id,status:'returned',checkout:'/tmp/'+t.id}))};
  }};
  installSprint({on:(n,f)=>handlers[n]=f,registerCommand:(n,c)=>commands[n]=c.handler,sendUserMessage:m=>queue.push(m),sendMessage(){}}, {
    inspect:(...a)=>deps.inspect(...a), retired:(...a)=>deps.retired(...a), dispatch:(...a)=>deps.dispatch(...a),
  });
  const command = async (n,args='') => {await commands[n](args,ctx); await flush();};
  const deliver = async () => { assert.ok(queue.length); return (await handlers.input({source:'extension',text:queue.shift()})).action; };
  const settle = async (tool=true) => {if(tool) handlers.tool_execution_end(); handlers.agent_settled({aborted:false}); await flush();};
  return {command,deliver,settle,handlers,plan,dispatches,queue,notes,deps};
}

test('progress leads to another coordinator turn, then a dependent batch and final acceptance handoff',async()=>{
  const h=host(); await h.command('sprint','42'); assert.deepEqual(h.dispatches,[['a']]);
  assert.equal(await h.deliver(),'continue'); await h.settle(false); // progress report alone
  assert.equal(await h.deliver(),'continue'); h.plan.integrated=['a']; h.plan.batch=[{id:'b'}];
  h.deps.retired=async()=>false; await h.settle(); assert.deepEqual(h.dispatches,[['a']]);
  assert.equal(await h.deliver(),'continue'); h.deps.retired=async()=>true; await h.settle(); assert.deepEqual(h.dispatches,[['a'],['b']]);
  assert.equal(await h.deliver(),'continue'); h.plan.integrated.push('b'); h.plan.batch=[]; await h.settle();
  assert.match(h.queue[0],/acceptance checklist/); assert.equal(await h.deliver(),'continue'); h.plan.state='awaiting-acceptance'; await h.settle();
  assert.equal(h.queue.length,0); assert.match(h.notes.at(-1),/awaiting-acceptance/);
});
test('human interruption invalidates queued turn even after explicit resume',async()=>{
  const h=host(); await h.command('sprint','42'); await h.handlers.input({source:'interactive',text:'question'});
  await h.command('sprint-resume'); assert.equal(await h.deliver(),'handled'); assert.equal(await h.deliver(),'continue');
  await h.command('sprint-stop'); await h.settle(); assert.deepEqual(h.dispatches,[['a']]); assert.equal(h.queue.length,0);
});
for (const change of ['digest','state','error']) test(`queued continuation fails closed on ${change}`,async()=>{
  const h=host(); await h.command('sprint','42'); if(change==='error') h.deps.inspect=async()=>{throw Error('offline')}; else h.plan[change]=change==='state'?'blocked':'revised';
  assert.equal(await h.deliver(),'handled'); await h.settle(); assert.equal(h.queue.length,0);
});
test('single batch, failure, and repeated tool-free turns do not run forever',async()=>{
  const h=host(); await h.command('sprint','--once 42'); assert.equal(h.queue.length,0);
  h.deps.dispatch=async()=>({results:[{task:'a',status:'failed'}],report:'failed.json'});
  await h.command('sprint','42'); assert.match(h.notes.at(-1),/no automatic retry/); assert.equal(h.queue.length,0);
  const j=host(); await j.command('sprint','42'); for(let n=0;n<2;n++) {await j.deliver(); await j.settle(false);}
  assert.equal(j.queue.length,0); assert.match(j.notes.at(-1),/limit reached/);
});
