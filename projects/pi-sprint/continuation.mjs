import { randomUUID } from 'node:crypto';

// Host-neutral controller. Only a tagged turn sent by this controller can advance it.
export function installSprint(pi, { inspect, dispatch, retired }) {
  let active, remembered, pending;
  const prefix = '[pi-sprint-turn:';
  const live = s => active === s && !s.controller.signal.aborted;
  function pause() {
    const s = active;
    active = undefined;
    s?.controller.abort();
    if (s && !s.once) remembered = s;
  }
  function background(s, fn) {
    const done = Promise.resolve().then(fn).catch(e => {
      if (live(s)) { pause(); s.notify(`Sprint paused: ${e.message}`, 'warning'); }
    }).finally(() => { if (pending === done) pending = undefined; });
    pending = done;
  }
  async function snapshot(s) {
    const p = await inspect(s.cwd, s.target, s.controller.signal);
    if (!live(s)) return;
    if (s.digest && s.digest !== p.digest) throw Error('Approved plan changed. Start the revised sprint explicitly.');
    s.digest = p.digest;
    if (p.state !== 'running') {
      pause(); s.notify(`Sprint ${s.target}: ${p.state}. No further turns queued.`, 'info'); return;
    }
    return p;
  }
  async function advance(s) {
    const p = await snapshot(s);
    if (!p) return;
    const integrated = s.last?.results.every(r => p.integrated.includes(r.task));
    if (integrated && await retired(s.cwd, s.last.results)) s.last = undefined;
    if (!live(s)) return;
    if (!s.last && p.batch.length) {
      const result = await dispatch(s.cwd, s.target, s.controller.signal, s.model, s.digest);
      s.last = result; // retain partial results even when interrupted during dispatch
      s.noTool = 0; s.rounds = 0;
      pi.sendMessage({ customType: 'sprint-batch', display: true, content: `Sprint ${s.target}: ${result.results.map(r => `${r.task}: ${r.status} — ${r.checkout}`).join('\n')}\nFull results: ${result.report}` });
      if (!live(s)) return;
      if (s.once) { pause(); return; }
      if (result.results.some(r => r.status !== 'returned')) throw Error(`Worker failed or was cancelled. Inspect ${result.report}; no automatic retry.`);
    } else if (s.once) { pause(); s.notify('No ready tasks. Nothing dispatched.', 'info'); return; }
    if (!live(s)) return;
    if (++s.rounds > 20 || s.noTool >= 2) throw Error('Continuation limit reached without completing this handoff. Inspect the report and use /sprint-resume when ready.');
    const token = `${prefix}${randomUUID()}]`;
    s.queued = token;
    pi.sendUserMessage(`${token}\nAct as execution-only team-lead for the approved sprint ${JSON.stringify(s.target)}. Follow the repository team-lead instructions (including .pi/prompts/team-lead.md if present). Do not replan, approve, push, open PRs, or dispatch workers yourself.\n${s.last ? `Inspect the worker report at ${JSON.stringify(s.last.report)}. Review the changes and perform required gates, integrate only accepted work, record the verified integration SHAs in the sprint manifest, and safely retire those exact checkouts after preservation checks.` : 'All tasks are integrated. Finish required sprint-level tests, reports and acceptance checklist before recording executionState: awaiting-acceptance.'}\nExecute the next required action with tools, rather than ending with a progress summary. If a decision, failed gate or unavailable prerequisite prevents safe execution, record executionState: blocked with the reason in the authoritative sprint record (commit filesystem progress). Never waive a gate or change the approved plan. Never mark human acceptance.`, { deliverAs: 'followUp' });
  }
  function start(args, ctx, resume) {
    if (active || pending || !ctx.isIdle()) return ctx.ui.notify('Wait for the current run to finish or /sprint-stop.', 'warning');
    const once = !resume && /^--once(?:\s|$)/.test(args.trim());
    const target = resume ? remembered?.target : args.trim().replace(/^--once(?:\s+|$)/, '');
    if (!ctx.model || !target || (resume && (args.trim() || remembered.cwd !== ctx.cwd))) return ctx.ui.notify('Choose a model and use /sprint [--once] <target>, or /sprint-resume in the interrupted session.', 'warning');
    const s = { target, cwd: ctx.cwd, model: ctx.model, notify: (msg,level) => ctx.ui.notify(msg,level), once, controller: new AbortController(), rounds: 0, noTool: 0, last: resume ? remembered.last : undefined, digest: resume ? remembered.digest : undefined };
    active = s; remembered = undefined;
    background(s, () => advance(s));
  }
  pi.registerCommand('sprint', { description: 'Execute an approved sprint continuously; --once runs one worker batch', handler: (args,ctx) => start(args,ctx,false) });
  pi.registerCommand('sprint-resume', { description: 'Recheck and resume the interrupted sprint in this session', handler: (args,ctx) => start(args,ctx,true) });
  pi.registerCommand('sprint-stop', { description: 'Pause sprint execution; preserve partial work', handler: async (_,ctx) => {
    if (!active) return ctx.ui.notify('No sprint is running.', 'info');
    const inTurn = active.inTurn; pause(); if (inTurn) ctx.abort(); await pending;
    ctx.ui.notify('Sprint paused.', 'info');
  } });
  pi.on('input', async e => {
    if (e.source === 'interactive' || e.source === 'rpc') { pause(); return; }
    if (e.source !== 'extension' || !e.text.startsWith(prefix)) return;
    const s = active;
    if (!s || e.text.split('\n',1)[0] !== s.queued) return { action: 'handled' };
    s.queued = undefined;
    try { if (!await snapshot(s)) return { action: 'handled' }; }
    catch (error) { if (live(s)) { pause(); s.notify(error.message,'warning'); } return { action: 'handled' }; }
    s.inTurn = true; s.usedTool = false;
    return { action: 'continue' };
  });
  pi.on('tool_execution_end', () => { if (active?.inTurn) active.usedTool = true; });
  pi.on('agent_end', event => {
    if (active?.inTurn) active.modelError = event.messages.at(-1)?.stopReason === 'error';
  });
  pi.on('agent_settled', event => {
    const s = active;
    if (!s?.inTurn) return;
    s.inTurn = false;
    if (event.aborted || s.modelError) { pause(); return; }
    s.noTool = s.usedTool ? 0 : s.noTool + 1;
    background(s, () => advance(s));
  });
  pi.on('session_shutdown', async () => { pause(); await pending; remembered = undefined; });
}
