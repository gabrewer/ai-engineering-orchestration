import type { ExtensionAPI, ExtensionCommandContext } from '@earendil-works/pi-coding-agent';
import type { Observe, Run, WorkerResult } from './types.ts';
interface Row { id:string; model?:string; start:number; end?:number; result?:WorkerResult; status:string; activity:string }
interface Panel { target:string; phase:string; status:string; model:string; workers:Map<string,Row>; note:string; report?:string }
// A projection of local runtime events, never a source of execution state.
const clean = (value: unknown) => String(value ?? '').replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g,'').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g,'').replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim();
const elapsed = (ms: number) => { const s = Math.max(0, Math.floor(ms/1000)); return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`; };
function badge(fields: [string,number][], fancy: boolean) {
  if (!fancy) return fields.map(([text])=>clean(text)).join(' | ');
  return fields.map(([text,color],i)=>`\x1b[48;5;${color}m\x1b[97m ${clean(text)} \x1b[0m\x1b[38;5;${color}m${fields[i+1] ? `\x1b[48;5;${fields[i+1][1]}m` : ''}\ue0b0\x1b[0m`).join('');
}
const colors: Record<string,number> = {running:23,returned:30,failed:124,cancelled:130,blocked:124,paused:130};
const color = (status:string) => colors[status] ?? 238;
export function renderPanel(s: Panel, fancy: boolean, details: boolean, now=Date.now()) {
  const lines = [badge([[`SPRINT ${s.target}`,25],[s.phase.toUpperCase(),24],[s.status.toUpperCase(),color(s.status)]],fancy),
    ['Preflight','Coordinate','Build','Reconcile','Handoff'].map(p=>p===s.phase?`[${p}]`:p).join(fancy?' › ':' > ')];
  for (const w of s.workers.values()) {
    lines.push(badge([[w.id,238],[w.status.toUpperCase(),color(w.status)],[elapsed((w.end??now)-w.start),236]],fancy)+` ${clean(w.model ?? s.model)}`,`  ${clean(w.activity).slice(0,240)}`);
    if (details && w.result) {
      const { observed, base, workerReport, diagnostics } = w.result;
      const evidence = observed
        ? `${observed.changed.length} changed path(s); ${observed.outsideScope.length} outside scope; HEAD ${observed.head === base ? 'unchanged' : 'changed'}.`
        : 'Changed paths and HEAD unknown.';
      lines.push(`  Worktree: ${clean(w.result.checkout)}`);
      lines.push(`  Extension observed: ${evidence}`);
      lines.push(`  Worker reported: ${clean(workerReport).slice(0,500) || 'No report available.'}`);
      for (const note of diagnostics) lines.push(`  Extension diagnostic: ${clean(note).slice(0,500)}`);
    }
  }
  if (s.note) lines.push(`  ${clean(s.note).slice(0,400)}`);
  if (details && s.report) lines.push(`  Results: ${clean(s.report)}`);
  lines.push('/sprint-view details | plain | hide'); return lines;
}

export function installPanel(pi: ExtensionAPI, truncate: (line:string,width:number)=>string): Observe {
  const key='pi-sprint';
  let ctx: ExtensionCommandContext|undefined, state: Panel|undefined, run: Run|undefined, refresh: (()=>void)|undefined, timer: NodeJS.Timeout|undefined;
  let hidden=false,fancy=true,details=false,dismissed=false;
  function unmount() {clearInterval(timer); timer=undefined; refresh=undefined; if(ctx?.hasUI) ctx.ui.setWidget(key,undefined);}
  function paint() {
    if (!ctx?.hasUI || !state || hidden || dismissed) return;
    if (ctx.mode!=='tui') {ctx.ui.setWidget(key,renderPanel(state,false,details)); return;}
    if (!refresh) ctx.ui.setWidget(key,tui=>{
      refresh=()=>tui.requestRender(); return {render:width=>state?renderPanel(state,fancy,details).map(l=>truncate(l,width)):[], invalidate(){}};
    });
    refresh?.();
    if (!timer && [...state.workers.values()].some(w=>!w.end)) {timer=setInterval(()=>refresh?.(),1000);timer.unref();}
  }
  function reset() {unmount(); state=run=ctx=undefined;}
  pi.on('session_shutdown',reset);
  pi.registerCommand('sprint-view',{description:'Sprint display: show, details, plain, powerline, hide, clear',handler:async(args,context)=>{
    ctx=context;
    switch(args.trim()) {
      case 'clear': reset(); return;
      case 'hide': hidden=true; unmount(); return;
      case 'details': details=!details; break;
      case 'plain': fancy=false; break;
      case 'powerline': fancy=true; break;
      case '': case 'show': hidden=false; dismissed=false; break;
      default: return ctx.ui.notify('Usage: /sprint-view [details|plain|powerline|hide|show|clear]','info');
    }
    if (!state) return ctx.ui.notify('No sprint activity to display.','info');
    paint();
  }});
  return (s,e)=>{
    if (e.type==='start') {
      unmount(); ctx=e.ctx; run=s; dismissed=false;
      state={target:s.target,model:`${s.model.provider}/${s.model.id}`,phase:'Preflight',status:'running',workers:new Map(),note:''};
    } else if (run!==s || !state) return; // clear, session change or a superseding run
    switch(e.type) {
      case 'phase': state.phase=e.phase; break;
      case 'batch': state.workers.clear(); state.report=undefined; state.note=''; state.phase='Build'; break;
      case 'worker': {
        const w=state.workers.get(e.id)??{id:e.id,start:Date.now(),status:e.status,activity:e.activity};
        Object.assign(w,{status:e.status,activity:e.activity}, e.model ? {model:e.model} : {});
        if(e.result){w.result=e.result; w.end=Date.now();}
        state.workers.set(e.id,w); break;
      }
      case 'result': state.report=e.report; state.phase='Reconcile'; clearInterval(timer);timer=undefined; break;
      case 'stop': state.status=e.status; state.note=e.reason; state.phase='Handoff';
        for(const w of state.workers.values()) if(!w.end){w.end=Date.now(); w.status='interrupted';}
        run=undefined; clearInterval(timer);timer=undefined;
        if(['stopped','awaiting-acceptance','blocked'].includes(e.status)){dismissed=true;unmount();return;} break;
    }
    paint();
  };
}
