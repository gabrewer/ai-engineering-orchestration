import test, {type TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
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
  const pi={getCommands:()=>[{name:'pull-request',source:'prompt',sourceInfo:{scope:'project'}}],registerCommand:(n:string,c:{handler:Callback})=>commands[n]=c.handler,
    registerTool:(c:{name:string;execute:Callback})=>tools[c.name]=c.execute,
    on:(n:string,f:Callback)=>events[n]=f,appendEntry:(k:string,v:unknown)=>sm.appendCustomEntry(k,v),
    sendUserMessage:(s:string,o:{expandPromptTemplates:boolean})=>{assert.equal(o.expandPromptTemplates,true);queue.push(s);}};
  const load=()=>install(pi as unknown as ExtensionAPI);
  const ctx=()=>({cwd:dir,sessionManager:sm,isIdle:()=>true,ui:{notify:(s:string)=>notices.push(s)},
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
  const finish=(verdict='CHANGES NEEDED',report='Missing fixture')=>call('finish_pr_review',{verdict,report});
  const reviewPrompt=()=>events.before_agent_start({messageType:'user',systemPrompt:''},ctx())?.systemPrompt;
  const input=(text:string,source='interactive')=>events.input({text,source},ctx());
  return {origin,start,finish,reviewPrompt,settle,dispatch,input,queue,reports,sm:()=>sm,cancel:(v:boolean)=>{cancel=v;},notices,say};
}
test('published PR goes to fresh interactive context, then resumes the exact origin after review',async t=>{
  const h=await fixture(t);h.input('/pull-request 42');assert.equal((await h.start()).terminate,true);
  assert.equal(h.sm().getSessionFile(),h.origin);assert.equal(h.queue.length,0);
  h.settle();await h.dispatch();const review=h.sm();assert.equal(review.getHeader()?.parentSession,h.origin);
  assert.equal(review.getCwd(),SessionManager.open(h.origin).getCwd());
  const input=JSON.stringify(review.buildSessionContext().messages);
  for(const ref of [brief.prUrl,brief.headSha,brief.baseSha,brief.reviewerSkill,brief.references[0]])assert.ok(input.includes(ref));
  assert.doesNotMatch(input,/parent-only|\/pull-request/);
  assert.match(h.reviewPrompt(),/## Review coverage/);
  assert.match(h.reviewPrompt(),/unchanged consumers/);
  h.say('Focus on the regression fixture');h.settle();assert.deepEqual(h.queue,[]);assert.equal(h.sm(),review);
  await assert.rejects(h.start(),/already active/); // The reviewer need not echo a SHA to submit findings.
  await h.finish();assert.equal(h.sm(),review);h.settle();await h.dispatch();
  assert.equal(h.sm().getSessionFile(),h.origin);assert.equal(h.reports.length,1);assert.equal(h.reports[0].trigger,true);
  for(const term of ['AFTER review',brief.headSha,'CHANGES NEEDED','Missing fixture','Re-read the remote PR head'])assert.ok(h.reports[0].content.includes(term));
});
for (const mode of ['standalone','extension replay','previous turn','lookalike','redirected']) test(mode+' review returns findings without a parent turn',async t=>{
  const h=await fixture(t); // Even this fixture's saved history already mentions /pull-request.
  if(mode==='extension replay') h.input('/pull-request 42','extension');
  if(mode==='previous turn'){h.input('/pull-request 42');h.settle();}
  if(mode==='lookalike') h.input('/pull-request-extra');
  if(mode==='redirected') h.input('/pull-request 42');
  await h.start();
  if(mode==='redirected') h.input('Just show me the findings.');
  h.settle();await h.dispatch();await h.finish();h.settle();await h.dispatch();
  assert.equal(h.sm().getSessionFile(),h.origin);assert.equal(h.reports.length,1);
  assert.equal(h.reports[0].trigger,false);assert.match(h.reports[0].content,/Missing fixture/);
  assert.doesNotMatch(h.reports[0].content,/Resume \/pull-request AFTER review|Follow project posting/);
});
for(const [scenario,verdict,report,expected] of [
  ['valid coverage','SHIP IT','## Review coverage\n\n- Inspected the changed route and its existing caller.','SHIP IT'],
  ['nested coverage','SHIP IT','## Review coverage\r\n### Consumers\r\n- Checked export readers.\r\n### Evidence\r\n- Regression passed.','SHIP IT'],
  ['empty subsections','SHIP IT','## Review coverage\n### Consumers\n### Evidence\n## Findings\nNone.','INCOMPLETE'],
  ['bold verdict only','SHIP IT','## Review coverage\n\n**Verdict:** SHIP IT','INCOMPLETE'],
  ['separator only','PASS','## Review coverage\n\n---\n\n## Findings\nNone.','INCOMPLETE'],
  ['missing coverage','SHIP IT','No findings.','INCOMPLETE'],
  ['empty coverage','SHIP','## Review coverage\n\n## Findings\nNone.','INCOMPLETE'],
  ['known blocker','CHANGES NEEDED','A blocker remains; coverage is incomplete.','CHANGES NEEDED'],
]) test(`review return handles ${scenario}`,async t=>{
  const h=await fixture(t);
  await h.start();h.settle();await h.dispatch();
  await h.finish(verdict,report);h.settle();await h.dispatch();
  assert.match(h.reports[0].content,new RegExp(`^Verdict: ${expected}$`,'m'));
  assert.ok(h.reports[0].content.includes(report));
  if(expected==='INCOMPLETE') assert.match(h.reports[0].content,/did not include a populated Review coverage section/);
});
test('required model pin is written only to the child; mismatched model cannot submit',async t=>{
  const h=await fixture(t), dir=join(h.sm().getCwd(),'.pi');await mkdir(dir);
  const model={provider:'test',model:'required',thinkingLevel:'high'};
  await writeFile(join(dir,'skill-models.json'),JSON.stringify({reviewer:model}));
  await h.start();h.settle();await h.dispatch();
  const entry=h.sm().getBranch().find(e=>e.type==='custom' && e.customType==='skill-model-pin');
  assert.deepEqual(entry?.type==='custom' && entry.data,model);
  assert.ok(!SessionManager.open(h.origin).getBranch().some(e=>e.type==='custom' && e.customType==='skill-model-pin'));
  await assert.rejects(h.finish(),/configured reviewer model is not active/);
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
