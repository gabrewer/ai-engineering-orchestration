import test from 'node:test';
import assert from 'node:assert/strict';
import {installPanel} from '../panel.mjs';

function fixture(mode) {
  let widget,command; const handlers={}; const ctx={mode,hasUI:true,ui:{setWidget:(_,v)=>{widget=typeof v==='function'?v({requestRender(){}}):v;},notify(){}}};
  const observe=installPanel({on:(n,f)=>handlers[n]=f,registerCommand:(n,c)=>{assert.equal(n,'sprint-view');command=c.handler;}},(line,width)=>line.slice(0,width));
  const run={target:'docs/sprints/cli.json',model:{provider:'local',id:'model'}};
  const event=e=>observe(run,e); event({type:'start',ctx});
  return {event,start:()=>event({type:'start',ctx}),cmd:a=>command(a,ctx),lines:()=>widget?.render?.(2000)??widget,shutdown:()=>handlers.session_shutdown()};
}
for(const mode of ['tui','rpc']) test(`${mode}: live worker rows, safe details and display-only controls`,()=>{
  const h=fixture(mode); try {
    h.event({type:'batch'}); h.event({type:'worker',id:'one',status:'running',activity:'Running read'});
    assert.match(h.lines().join('\n'),/Running read/); assert.equal(h.lines()[0].includes('\ue0b0'),mode==='tui');
    h.cmd('plain'); assert.doesNotMatch(h.lines().join('\n'),/\x1b/);
    h.cmd('hide'); assert.equal(h.lines(),undefined);
    h.event({type:'worker',id:'one',status:'returned',activity:'Returned',result:{checkout:'path',report:'\x1b[31munsafe\nreport'}});
    h.event({type:'result',report:'batch.json'}); assert.equal(h.lines(),undefined);
    h.cmd('show'); h.cmd('details'); assert.match(h.lines().join('\n'),/Worktree: path/); assert.match(h.lines().join('\n'),/Report: unsafe report/);
    h.event({type:'stop',status:'blocked',reason:'Needs human input'}); assert.equal(h.lines(),undefined); h.cmd('show'); assert.match(h.lines().join('\n'),/Needs human input/);
    h.cmd('clear'); h.event({type:'worker',id:'late',status:'running',activity:'late'}); assert.equal(h.lines(),undefined);
    h.start(); assert.doesNotMatch(h.lines().join('\n'),/late/);
  } finally {h.shutdown();} assert.equal(h.lines(),undefined);
});
