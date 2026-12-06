import { randomUUID } from 'node:crypto';

import type { ExtensionAPI, ExtensionCommandContext } from '@earendil-works/pi-coding-agent';
import type { Run, ControllerDeps, SprintEvent, WorkerAssignment } from './types.ts';
import { sprintWorkerEnv } from './worker-context.ts';

// Keep the target separate from human text (never send the note to a shell or backend).
function startArgs(args: string) {
  const input = args.trim();
  const once = /^--once(?:\s|$)/.test(input);
  const rest = once ? input.slice(6).trimStart() : input;
  // An unquoted JSON path may contain spaces. Quotes or ` -- ` disambiguate other paths.
  const match = /^(?:"([^"]+)"|'([^']+)'|(#?\d+|[^\r\n]*?\.json)(?=\s|$)|(.+?)(?=\s+--\s|$))(?:\s+(?:--\s+)?([\s\S]*))?$/i.exec(rest);
  return { once, target: match && (match[1] ?? match[2] ?? match[3] ?? match[4]), note: match?.[5] ?? '' };
}

// Host-neutral controller. Only a tagged turn sent by this controller can advance it.
export function installSprint(pi: ExtensionAPI, { inspect, dispatch, retired, observe }: ControllerDeps) {
  const insideWorker = process.env[sprintWorkerEnv] === '1';
  let active: Run | undefined, remembered: Run | undefined, pending: Promise<void> | undefined;
  const prefix = '[pi-sprint-turn:';
  const live = (s: Run) => active === s && !s.controller.signal.aborted;
  function show(s: Run,e: SprintEvent) { try { observe?.(s,e); } catch { /* Display cannot change execution. */ } }
  async function batch(s: Run,signal: AbortSignal,assignments?: WorkerAssignment[]) {
    const result=await dispatch(s.cwd,s.target,signal,s.model,s.digest,assignments,e=>show(s,e));
    show(s,{type:'result',report:result.report}); return result;
  }
  function pause(status='paused',reason='Interrupted') {
    const s = active;
    active = undefined;
    if (s) show(s,{type:'stop',status,reason});
    s?.controller.abort();
    if (s && !s.once) remembered = s;
  }
  function background(s: Run, fn: () => Promise<void>) {
    const done = Promise.resolve().then(fn).catch(e => {
      if (live(s)) { pause('paused',e.message); s.notify(`Sprint paused: ${e.message}`, 'warning'); }
    }).finally(() => { if (pending === done) pending = undefined; });
    pending = done;
  }
  async function snapshot(s: Run) {
    const p = await inspect(s.cwd, s.target, s.controller.signal);
    if (!live(s)) return;
    if (s.digest && s.digest !== p.digest) throw Error('Approved plan changed. Start the revised sprint explicitly.');
    s.digest = p.digest;
    if (p.state !== 'running') {
      pause(p.state,p.state); s.notify(`Sprint ${s.target}: ${p.state}. No further turns queued.`, 'info'); return;
    }
    return p;
  }
  function queue(s: Run,text: string) {
    const token = `${prefix}${randomUUID()}]`; s.queued = token;
    const note = s.note ? `\n\nDirection from the human for team-lead (within the approved sprint):\n${s.note}` : '';
    pi.sendUserMessage(`${token}\n${text}${note}`, {deliverAs:'followUp'});
  }
  async function advance(s: Run) {
    const p = await snapshot(s);
    if (!p) return;
    s.issueMode = p.mode === 'issue';
    if (s.issueMode) {
      show(s,{type:'phase',phase:s.last?'Reconcile':'Coordinate'});
      if (++s.rounds > 20 || s.noTool >= 2) throw Error('Continuation limit reached. Inspect progress before resuming.');
      queue(s,`The human invoked /sprint for ${p.url}. That approves execution of this issue as written. Act as team-lead under the repository instructions; read .pi/prompts/team-lead.md if present. Do not plan, expand scope, ask for approval metadata, push or open PRs. Use the existing issue and its linked tasks, not a new manifest. Inspect current progress before acting.\nIssue title: ${p.title}\nIssue brief:\n${p.body}\nEnd issue brief.\nUse sprint_workers for one or two existing, ready tasks with explicit disjoint write ownership. Supply the assigned repo-local skill name and required evidence paths for each worker; include issue-based upstream decisions or evidence with their sources in the assignment itself. Do not dispatch without required inputs. Use sequential execution where parallelism does not fit. Review results, verify integration SHAs, record progress in issue comments and retire only reconciled checkouts. ${s.last ? `Reconcile results at ${s.last.report} first.` : ''} Use sprint_handoff when blocked on a human decision or when all gates and the acceptance checklist are recorded. No approval label or JSON block is required. ${s.once ? 'Single batch only; after the first batch report and stop.' : 'Progress alone is not a reason to stop.'}`);
      return;
    }
    const integrated = s.last?.results.every(r => p.integrated.includes(r.task));
    if (integrated && s.last && await retired(s.cwd, s.last.results)) s.last = undefined;
    if (!live(s)) return;
    if (!s.last && p.batch.length) {
      if (s.note) {
        show(s,{type:'phase',phase:'Coordinate'});
        queue(s,`Act as execution-only team-lead for ${JSON.stringify(s.target)}. Read the human's direction before the automatic batch starts. Use the repo's team-lead instructions. Do not dispatch or implement tasks yourself in this turn. If the direction conflicts with the approved tasks or requires a pause, call sprint_handoff with status blocked; otherwise return control to the scheduler. No scope changes or waived gates.`);
        return;
      }
      const result = await batch(s,s.controller.signal);
      s.last = result; // retain partial results even when interrupted during dispatch
      s.noTool = 0; s.rounds = 0;
      pi.sendMessage({ customType: 'sprint-batch', display: true, content: `Sprint ${s.target}: ${result.results.map(r => `${r.task}: ${r.status} — ${r.checkout}`).join('\n')}\nFull results: ${result.report}` });
      if (!live(s)) return;
      if (s.once) { pause('returned','Single batch finished; inspect worker results.'); return; }
      if (result.results.some(r => r.status !== 'returned')) throw Error(`Worker failed or was cancelled. Inspect ${result.report}; no automatic retry.`);
    } else if (s.once) { pause(); s.notify('No ready tasks. Nothing dispatched.', 'info'); return; }
    if (!live(s)) return;
    if (++s.rounds > 20 || s.noTool >= 2) throw Error('Continuation limit reached without completing this handoff. Inspect the report and use /sprint-resume when ready.');
    queue(s,`Act as execution-only team-lead for the approved sprint ${JSON.stringify(s.target)}. Follow the repository team-lead instructions (including .pi/prompts/team-lead.md if present). Do not replan, approve, push, open PRs, or dispatch workers yourself.\n${s.last ? `Inspect the worker report at ${JSON.stringify(s.last.report)}. Review the changes and perform required gates, integrate only accepted work, record the verified integration SHAs in the sprint manifest, and safely retire those exact checkouts after preservation checks.` : 'All tasks are integrated. Finish required sprint-level tests, reports and acceptance checklist before recording executionState: awaiting-acceptance.'}\nExecute the next required action with tools, rather than ending with a progress summary. If a decision, failed gate or unavailable prerequisite prevents safe execution, record executionState: blocked with the reason in the authoritative sprint record (commit filesystem progress). Never waive a gate or change the approved plan. Never mark human acceptance.`);
  }
  async function start(args: string, ctx: ExtensionCommandContext, resume: boolean) {
    if (insideWorker) return ctx.ui.notify('Sprint workers cannot start or resume a sprint. Return control to team-lead.', 'warning');
    if (active || pending || !ctx.isIdle()) return ctx.ui.notify('Wait for the current run to finish or /sprint-stop.', 'warning');
    const {once,target,note} = resume
      ? {once:false,target:remembered?.target,note:[remembered?.note,args.trim()].filter(Boolean).join('\n')}
      : startArgs(args);
    if (!ctx.model || !target || (resume && remembered?.cwd !== ctx.cwd)) return ctx.ui.notify('Choose a model and use /sprint [--once] <target> [message], or /sprint-resume [message] in the interrupted session.', 'warning');
    const s: Run = { target, note, cwd: ctx.cwd, model: ctx.model, notify: (msg,level) => ctx.ui.notify(msg,level), once, controller: new AbortController(), rounds: 0, noTool: 0, last: resume ? remembered?.last : undefined, digest: resume ? remembered?.digest : undefined };
    active = s; remembered = undefined;
    show(s,{type:'start',ctx});
    background(s, () => advance(s));
  }
  pi.registerCommand('sprint', { description: 'Execute a sprint: /sprint [--once] <target> [message to team-lead]', handler: (args,ctx) => start(args,ctx,false) });
  pi.registerCommand('sprint-resume', { description: 'Recheck the interrupted sprint: /sprint-resume [message to team-lead]', handler: (args,ctx) => start(args,ctx,true) });
  pi.registerCommand('sprint-stop', { description: 'Pause sprint execution; preserve partial work', handler: async (_,ctx) => {
    if (!active) return ctx.ui.notify('No sprint is running.', 'info');
    const inTurn = active.inTurn; pause('stopped','Stopped by user'); if (inTurn) ctx.abort(); await pending;
    ctx.ui.notify('Sprint paused.', 'info');
  } });
  pi.on('input', async e => {
    if (e.source === 'interactive' || e.source === 'rpc') { pause(); return; }
    if (e.source !== 'extension' || !e.text.startsWith(prefix)) return;
    const s = active;
    if (!s || e.text.split('\n',1)[0] !== s.queued) return { action: 'handled' };
    s.queued = undefined;
    try { if (!await snapshot(s)) return { action: 'handled' }; }
    catch (error) { if (live(s)) { pause(); s.notify(String(error),'warning'); } return { action: 'handled' }; }
    s.steered = Boolean(s.note); s.note = ''; // Consumed only after the tagged turn passed revalidation.
    s.inTurn = true; s.usedTool = false;
    return { action: 'continue' };
  });
  pi.on('tool_execution_end', () => { if (active?.inTurn) active.usedTool = true; });
  pi.on('agent_end', event => {
    if (active?.inTurn) { const last = event.messages.at(-1); active.modelError = last?.role === 'assistant' && last.stopReason === 'error'; }
  });
  pi.on('agent_settled', event => {
    const s = active;
    if (!s?.inTurn) return;
    s.inTurn = false;
    if ((s.once && s.issueMode) || event.aborted || s.modelError) { pause(); return; }
    s.noTool = s.usedTool ? 0 : s.noTool + 1;
    background(s, () => advance(s));
  });
  pi.on('session_shutdown', async () => { pause(); await pending; remembered = undefined; });
  return {
    async workers(tasks: WorkerAssignment[], signal?: AbortSignal) {
      const s = active;
      if (!s?.inTurn || !s.issueMode || s.busy || (s.once && s.last)) throw Error('Worker dispatch requires an active issue sprint turn.');
      s.busy = true;
      try {
        if (!await snapshot(s)) throw Error('Sprint is no longer active.');
        if (s.last && !await retired(s.cwd,s.last.results)) throw Error('Reconcile previous worker checkouts first.');
        const result = await batch(s,AbortSignal.any([s.controller.signal, ...(signal ? [signal] : [])]),tasks);
        s.last = result; s.rounds = 0;
        if (live(s) && (s.once || result.results.some(r => r.status !== 'returned'))) pause();
        return result;
      } finally { s.busy = false; }
    },
    async handoff(status: string, evidence: string) {
      const s = active;
      if (!s?.inTurn || (!s.issueMode && !(s.steered && status === 'blocked')) || s.busy || !['blocked','awaiting-acceptance'].includes(status) || !evidence.trim()) throw Error('Expected an active issue sprint and an evidenced handoff.');
      if (status === 'awaiting-acceptance' && s.last && !await retired(s.cwd,s.last.results)) throw Error('Reconcile worker checkouts before the final handoff.');
      if (!live(s)) throw Error('Sprint no longer active.');
      pause(status,evidence); if (status === 'awaiting-acceptance') remembered = undefined;
      s.notify(`Sprint ${s.target}: ${status} — ${evidence}`, 'info');
    },
  };
}
