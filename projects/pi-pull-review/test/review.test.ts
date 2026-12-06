import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SessionManager, type ExtensionAPI} from '@earendil-works/pi-coding-agent';
import install from '../extension.ts';

const brief={prUrl:'https://github.com/fixture/project/pull/12',baseSha:'1'.repeat(40),headSha:'2'.repeat(40),reviewerSkill:'.agents/skills/reviewer/SKILL.md',references:['docs/acceptance.md']};
async function fixture(t:TestContext) {
  const dir=await mkdtemp(join(tmpdir(),'pr-review-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  let sm=SessionManager.create(dir,dir), cancel=false;
  const say=(content:string)=>sm.appendMessage({role:'user',content,timestamp:Date.now()});
  say('/pull-request 42');say('parent-only implementation sentinel');
  const origin=sm.getSessionFile()!;
  type Callback=(...args:any[])=>any;
  const commands:Record<string,Callback>={},events:Record<string,Callback>={},tools:Record<string,Callback>={};
  const queue:string[]=[], reports:{content:string;trigger:boolean}[]=[], notices:string[]=[];
  const pi={registerCommand:(n:string,c:{handler:Callback})=>commands[n]=c.handler,
    registerTool:(c:{name:string;execute:Callback})=>tools[c.name]=c.execute,
    on:(n:string,f:Callback)=>events[n]=f,appendEntry:(k:string,v:unknown)=>sm.appendCustomEntry(k,v),
    sendUserMessage:(s:string,o:{expandPromptTemplates:boolean})=>{assert.equal(o.expandPromptTemplates,true);queue.push(s);}};
  const load=()=>install(pi as unknown as ExtensionAPI);
  const ctx=()=>({sessionManager:sm,isIdle:()=>true,ui:{notify:(s:string)=>notices.push(s)},
    newSession:async (o:{parentSession:string;setup:Callback;withSession:Callback})=>{
      if(cancel)return {cancelled:true};
      sm=SessionManager.create(dir,dir);sm.newSession({parentSession:o.parentSession});load();await o.setup(sm);
      await o.withSession({sendUserMessage:(s:string,opts:{expandPromptTemplates:boolean})=>{assert.equal(opts.expandPromptTemplates,false);say(s);}});return {cancelled:false};},
    switchSession:async (f:string,o:{withSession:Callback})=>{
      if(cancel)return {cancelled:true};
      assert.equal(f,origin);sm=SessionManager.open(f);load();await o.withSession({...ctx(),sendMessage:(m:{content:string},opts:{triggerTurn:boolean})=>reports.push({content:m.content,trigger:opts.triggerTurn})});return {cancelled:false};}});
  load();
  const settle=(aborted=false)=>events.agent_settled({aborted},ctx());
  const dispatch=async()=>{const s=queue.shift()!;assert.ok(s); const [name,arg]=s.slice(1).split(' ');await commands[name](arg,ctx());};
  const call=(n:string,args:unknown)=>tools[n]('',args,undefined,undefined,ctx());
  const start=()=>call('start_pr_review',brief);
  const finish=(headSha=brief.headSha)=>call('finish_pr_review',{headSha,verdict:'CHANGES NEEDED',report:'Missing fixture'});
  return {origin,start,finish,settle,dispatch,queue,reports,sm:()=>sm,cancel:(v:boolean)=>{cancel=v;},notices,say};
}
test('published PR goes to fresh interactive context, then resumes the exact origin after review',async t=>{
  const h=await fixture(t);assert.equal((await h.start()).terminate,true);
  assert.equal(h.sm().getSessionFile(),h.origin);assert.equal(h.queue.length,0);
  h.settle();await h.dispatch();const review=h.sm();assert.equal(review.getHeader()?.parentSession,h.origin);
  assert.equal(review.getCwd(),SessionManager.open(h.origin).getCwd());
  const input=JSON.stringify(review.buildSessionContext().messages);
  for(const ref of [brief.prUrl,brief.headSha,brief.baseSha,brief.reviewerSkill,brief.references[0]])assert.ok(input.includes(ref));
  assert.doesNotMatch(input,/parent-only|\/pull-request/);
  h.say('Focus on the regression fixture');h.settle();assert.deepEqual(h.queue,[]);assert.equal(h.sm(),review);
  await assert.rejects(h.start(),/already active/);await assert.rejects(h.finish('0'.repeat(40)),/assigned PR head/);
  await h.finish();assert.equal(h.sm(),review);h.settle();await h.dispatch();
  assert.equal(h.sm().getSessionFile(),h.origin);assert.equal(h.reports.length,1);assert.equal(h.reports[0].trigger,true);
  for(const term of ['AFTER review',brief.headSha,'CHANGES NEEDED','Missing fixture','Re-read the remote PR head'])assert.ok(h.reports[0].content.includes(term));
});
test('aborted or cancelled handoffs do not switch or claim success; cancelled return is retryable',async t=>{
  const h=await fixture(t);await h.start();h.settle(true);assert.equal(h.queue.length,0);
  h.cancel(true);await h.start();h.settle();await h.dispatch();assert.equal(h.sm().getSessionFile(),h.origin);
  h.cancel(false);await h.start();h.settle();await h.dispatch();const review=h.sm();
  h.cancel(true);await h.finish();h.settle();await h.dispatch();assert.equal(h.sm(),review);assert.equal(h.reports.length,0);
  h.cancel(false);await h.finish();h.settle();await h.dispatch();assert.equal(h.reports.length,1);
});
test('unrelated session cannot submit, and unsaved origin cannot launch',async t=>{
  const h=await fixture(t);await assert.rejects(h.finish(),/Not in/);await rm(h.origin);await assert.rejects(h.start(),/saved originating/);assert.equal(h.queue.length,0);
});
