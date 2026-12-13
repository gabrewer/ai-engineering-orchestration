import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import type {ExtensionAPI} from '@earendil-works/pi-coding-agent';
import install from '../skill-model-router.ts';
import {reviewerModel} from '../reviewer-model.ts';

test('review route is snapshotted from role overrides; default alone cannot pin a reviewer',async t=>{
  const cwd=await mkdtemp(join(tmpdir(),'route-')); t.after(()=>rm(cwd,{recursive:true,force:true}));
  const skill='.agents/skills/review-agent/SKILL.md', dir=join(cwd,'.pi'); await mkdir(dir);
  const resolve=()=>reviewerModel(cwd,skill);
  assert.equal(await resolve(),undefined); // standalone, no routing configured
  const base={provider:'shared',model:'general',thinkingLevel:'medium'};
  await writeFile(join(dir,'skill-models.json'),JSON.stringify({default:base}));
  await assert.rejects(resolve(),/Explicit reviewer mapping/);
  await writeFile(join(dir,'skill-models.json'),JSON.stringify({'review-agent':base}));
  await writeFile(join(dir,'skill-models.local.json'),JSON.stringify({default:base}));
  assert.deepEqual(await resolve(),base);
  const override={provider:'local',model:'special',thinkingLevel:'high'};
  await writeFile(join(dir,'skill-models.local.json'),JSON.stringify({'review-agent':override}));
  assert.deepEqual(await resolve(),override);
});

test('pin applies on the first plain input and overrides skill reads and invocations only in the review branch',async t=>{
  const cwd=await mkdtemp(join(tmpdir(),'pin-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
  await mkdir(join(cwd,'.pi'));const builder={provider:'p',model:'builder',thinkingLevel:'low'};
  await writeFile(join(cwd,'.pi/skill-models.json'),JSON.stringify({builder}));
  const data={provider:'p',model:'reviewer',thinkingLevel:'high'};
  const entries=[{type:'custom',customType:'skill-model-pin',data}];
  const path=join(cwd,'skills','builder','SKILL.md'), handlers:Record<string,(...args:any[])=>any>={};
  let current={provider:'p',id:'parent'},thinking='low',available=true;
  const ctx={cwd,get model(){return current;}, modelRegistry:{find:(provider:string,id:string)=>available?{provider,id}:undefined},
    sessionManager:{getBranch:()=>entries},ui:{notify(){}}};
  install({on:(n:string,f:typeof handlers[string])=>{handlers[n]=f;},getCommands:()=>[{name:'skill:builder',source:'skill',sourceInfo:{path}}],
    getThinkingLevel:()=>thinking,setThinkingLevel:(v:string)=>{thinking=v;},setModel:async(m:typeof current)=>{current=m;return true;}} as unknown as ExtensionAPI);
  const emit=(n:string,e={})=>handlers[n](e,ctx);
  await emit('session_start');available=false;
  assert.deepEqual(await emit('input',{text:'Review this PR'}),{action:'handled'});
  available=true;await emit('input',{text:'Review this PR'});assert.equal(current.id,'reviewer');assert.equal(thinking,'high');
  await emit('tool_result',{toolName:'read',input:{path},toolCallId:'1'});
  await emit('turn_end',{toolResults:[{toolCallId:'1'}]});
  await emit('input',{text:'/skill:builder'});assert.equal(current.id,'reviewer');assert.equal(thinking,'high');
  entries.length=0;await emit('input',{text:'/skill:builder'});assert.equal(current.id,'builder');assert.equal(thinking,'low');
});
