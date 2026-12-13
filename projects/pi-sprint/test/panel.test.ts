import test from 'node:test';
import assert from 'node:assert/strict';
import {installPanel} from '../panel.ts';

import {fakeHost, result} from './fixtures.ts';
import type {SprintEvent,Run} from '../types.ts';
import type {ExtensionCommandContext} from '@earendil-works/pi-coding-agent';
function fixture(mode:string) {
  type Widget = {render:(width:number)=>string[]};
  let widget: Widget|string[]|undefined; const {pi,handlers,commands}=fakeHost(); const ctx={mode,hasUI:true,ui:{setWidget:(_:string,v:string[]|undefined|((tui:{requestRender():void})=>Widget))=>{widget=typeof v==='function'?v({requestRender(){}}):v;},notify(){}}};
  const observe=installPanel(pi,(line,width)=>line.slice(0,width));
  const run={target:'docs/sprints/cli.json',model:{provider:'local',id:'model'}};
  const event=(e:SprintEvent)=>observe(run as Run,e); const start=()=>event({type:'start',ctx:ctx as unknown as ExtensionCommandContext}); start();
  return {event,start,cmd:(a:string)=>commands['sprint-view'](a,ctx),lines:()=>Array.isArray(widget)?widget:widget?.render(2000),shutdown:()=>handlers.session_shutdown()};
}
for(const mode of ['tui','rpc']) test(`${mode}: live worker rows, safe details and display-only controls`,()=>{
  const h=fixture(mode); try {
    h.event({type:'batch'}); h.event({type:'worker',id:'one',status:'running',activity:'Running read'});
    assert.match(h.lines()!.join('\n'),/Running read/); assert.equal(h.lines()![0].includes('\ue0b0'),mode==='tui');
    h.cmd('plain'); assert.doesNotMatch(h.lines()!.join('\n'),/\x1b/);
    h.cmd('hide'); assert.equal(h.lines(),undefined);
    h.event({type:'worker',id:'one',status:'returned',activity:'Returned',result:{...result('one'),checkout:'path',workerReport:'\x1b[31munsafe\nreport'}});
    h.event({type:'result',report:'batch.json'}); assert.equal(h.lines(),undefined);
    h.cmd('show'); h.cmd('details'); assert.match(h.lines()!.join('\n'),/Worktree: path/); assert.match(h.lines()!.join('\n'),/Worker reported: unsafe report/);
    h.event({type:'worker',id:'one',status:'failed',activity:'Inspection failed',result:{
      ...result('one','failed'),workerReport:'The check passed.',observed:null,diagnostics:['Git inspection failed.'],
    }});
    const details=h.lines()!.join('\n');
    assert.match(details,/Worker reported: The check passed/);
    assert.match(details,/Extension observed: Changed paths and HEAD unknown/);
    assert.match(details,/Extension diagnostic: Git inspection failed/);
    assert.doesNotMatch(details,/0 changed/);
    h.event({type:'stop',status:'blocked',reason:'Needs human input'}); assert.equal(h.lines(),undefined); h.cmd('show'); assert.match(h.lines()!.join('\n'),/Needs human input/);
    h.cmd('clear'); h.event({type:'worker',id:'late',status:'running',activity:'late'}); assert.equal(h.lines(),undefined);
    h.start(); assert.doesNotMatch(h.lines()!.join('\n'),/late/);
  } finally {h.shutdown();} assert.equal(h.lines(),undefined);
});
