import { stat } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Type, type Static } from 'typebox';
import type { ExtensionAPI, ExtensionContext } from '@earendil-works/pi-coding-agent';

import { reviewerModel, type ModelPin } from './reviewer-model.ts';

const sha = Type.String({pattern:'^(?:[0-9a-f]{40}|[0-9a-f]{64})$'});
const briefSchema = Type.Object({
  prUrl:Type.String({pattern:'^https://[^/?#\\s]+/[^/?#\\s]+/[^/?#\\s]+/pull/[1-9][0-9]*$'}),
  baseSha:sha, headSha:sha,
  reviewerSkill:Type.String({pattern:'^\\.(agents|pi)/skills/[a-zA-Z0-9_-]+/SKILL\\.md$'}),
  references:Type.Array(Type.String({minLength:1,maxLength:512}), {description:'Neutral source references only: approved scope, acceptance criteria, decisions, and applicable standards. No summaries or prior verdicts.'}),
}, {additionalProperties:false});
type Brief = Static<typeof briefSchema>;
type Request = {id:string; origin:string; session:string; brief:Brief; pin?:ModelPin; resumeWorkflow:boolean};
const sourceKey='pr-review:source', resultKey='pr-review:submission';
function latest<T>(ctx: ExtensionContext,key:string): T | undefined {
  const item=ctx.sessionManager.getBranch().findLast(e=>e.type==='custom' && e.customType===key);
  return item?.type==='custom' ? item.data as T : undefined;
}
async function saved(file:string|undefined) {return !!file && (await stat(file).catch(()=>undefined))?.isFile();}
const done=(text:string)=>({content:[{type:'text' as const,text}],details:{},terminate:true});
const cleanVerdict=/^(?:SHIP(?: IT)?!?|PASS)$/i;
function hasCoverageSection(report:string) {
  let inCoverage=false;
  for(const raw of report.split(/\r?\n/)) {
    const line=raw.trim();
    if(!inCoverage) {
      inCoverage=/^## Review coverage$/i.test(line);
      continue;
    }
    // A peer or parent heading ends coverage. Subheadings organize evidence but aren't evidence themselves.
    if(/^#{1,2}(?:\s|$)/.test(line)) break;
    if(/^#{3,6}(?:\s|$)/.test(line)) continue;
    const text=line.replace(/[*_`~]/g,'').replace(/^[-+>\s]+/,'');
    if(/^verdict\s*:/i.test(text)) break;
    if(/[\p{L}\p{N}]/u.test(text) && !cleanVerdict.test(text.trim())) return true;
  }
  return false;
}

export default function install(pi:ExtensionAPI) {
  // A tool only requests navigation. A one-shot command performs it after the turn settles.
  let next: {session:string; token:string; open?:Request} | undefined;
  let ready: typeof next;
  // Authority comes from the host's input event, never the tool arguments or old transcript.
  let workflowSession: string | undefined;
  pi.on('input',(event,ctx)=>{
    workflowSession = undefined;
    if(next?.open) next.open.resumeWorkflow=false;
    if(ready?.open) ready.open.resumeWorkflow=false;
    if ((event.source==='interactive' || event.source==='rpc') && !event.streamingBehavior &&
        /^\/pull-request(?:\s+[1-9]\d*)?$/.test(event.text.trim()) &&
        pi.getCommands().some(c=>c.name==='pull-request' && c.source==='prompt' && c.sourceInfo.scope==='project'))
      workflowSession=ctx.sessionManager.getSessionId();
  });
  pi.registerTool({name:'start_pr_review',label:'Start independent PR review',
    description:'Handoff from /pull-request after resolving a published PR and reading its current base and head SHAs. Does not publish or update anything.',
    parameters:briefSchema,
    async execute(_id,brief,_signal,_update,ctx) {
      if (latest(ctx,sourceKey) || next || ready) throw Error('An independent review handoff is already active.');
      const origin=ctx.sessionManager.getSessionFile();
      if (!origin || !await saved(origin)) throw Error('A saved originating session is required. Do not review in this context.');
      const pin=await reviewerModel(ctx.cwd,brief.reviewerSkill);
      const session=ctx.sessionManager.getSessionId(), id=randomUUID();
      next={session,token:id,open:{id,origin,session,brief,pin,resumeWorkflow:workflowSession===session}};
      return done('Independent review requested. Wait for the report; do not publish again.');
    }});
  pi.on('before_agent_start',(event,ctx)=>{
    if(event.messageType!=='user') workflowSession=undefined;
    if (!latest(ctx,sourceKey)) return;
    return {systemPrompt:event.systemPrompt+`
You are the independent PR reviewer, not the publisher. Use the assigned repository reviewer skill and required model routing. If unavailable, report INCOMPLETE; never substitute the default reviewer.
Inspect the whole published diff and approved requirements, including human decisions. Trace materially affected paths into unchanged consumers, data/tool boundaries and real continuation inputs where applicable. Form first-hand findings before consulting prior verdicts; then reconcile existing findings and preserve scoped deferrals. Do not stop at the first blocker.
Stay in this checkout. Do not publish, edit files, switch branches, create worktrees or launch another reviewer. Do not attribute dirty-checkout tests to a committed SHA. Ask questions here when needed.
Call finish_pr_review with one verdict and the full report, including a populated ## Review coverage section with affected workflows, callers/boundaries inspected, evidence and unchecked scope. Uninspected material paths prevent a clean verdict. Report established blockers even if other coverage is incomplete.`};
  });
  pi.registerTool({name:'finish_pr_review',label:'Return independent review',description:'Return the complete review of the specified revision to its originating /pull-request workflow.',
    parameters:Type.Object({verdict:Type.String({minLength:1}),report:Type.String({minLength:1})}),
    async execute(_id,{verdict,report},_signal,_update,ctx) {
      const request=latest<Request>(ctx,sourceKey);
      if (!request || request.origin!==ctx.sessionManager.getHeader()?.parentSession) throw Error('Not in a fresh PR review session.');
      if (!verdict.trim() || !report.trim()) throw Error('Expected a nonempty verdict and report.');
      if(request.pin && (ctx.model?.provider!==request.pin.provider || ctx.model?.id!==request.pin.model ||
          (request.pin.thinkingLevel!==undefined && pi.getThinkingLevel()!==request.pin.thinkingLevel)))
        throw Error('The configured reviewer model is not active. Do not accept this review; resume the origin and retry.');
      const incomplete=cleanVerdict.test(verdict.trim()) && !hasCoverageSection(report);
      pi.appendEntry(resultKey,incomplete
        ? {verdict:'INCOMPLETE',report:'The reviewer did not include a populated Review coverage section.\n\n'+report}
        : {verdict,report});
      next={session:ctx.sessionManager.getSessionId(),token:randomUUID()};
      return done('Review submitted; returning to the original session.');
    }});
  pi.on('agent_settled',(event,ctx)=>{
    workflowSession=undefined;
    const action=next; next=undefined;
    if (!action || event.aborted || action.session!==ctx.sessionManager.getSessionId()) return;
    ready=action;
    pi.sendUserMessage('/pr-review-transition '+action.token,{expandPromptTemplates:true});
  });
  pi.registerCommand('pr-review-transition',{description:'Internal one-shot session transition requested by PR review tools.',handler:async (token,ctx)=>{
    const action=ready;
    if (!action || action.token!==token || action.session!==ctx.sessionManager.getSessionId()) return;
    ready=undefined;
    if (!ctx.isIdle()) return ctx.ui.notify('Review transition interrupted. Retry the pending handoff tool when idle.','warning');
    if (action.open) {
      const request=action.open;
      const result=await ctx.newSession({parentSession:request.origin,
        setup:async sm=>{sm.appendCustomEntry(sourceKey,request); if(request.pin) sm.appendCustomEntry('skill-model-pin',request.pin);},
        withSession:async fresh=>{await fresh.sendUserMessage('Review this published PR. Load the named reviewer skill and apply its contract.\n'+JSON.stringify(request.brief),{expandPromptTemplates:false});},
      });
      if (result.cancelled) ctx.ui.notify('Fresh review cancelled. No review was performed. Retry start_pr_review when ready.','warning');
    } else {
      const request=latest<Request>(ctx,sourceKey), result=latest<{verdict:string;report:string}>(ctx,resultKey);
      if (!request || !result || !await saved(request.origin)) return ctx.ui.notify('Cannot restore the origin; the report remains in this review session.','warning');
      const reviewSession=ctx.sessionManager.getSessionFile();
      const switched=await ctx.switchSession(request.origin,{withSession:async original=>{
        if(original.sessionManager.getSessionId()!==request.session) return original.ui.notify('Origin identity changed. No review continuation started.','warning');
        const resume=request.resumeWorkflow===true;
        const instruction=resume
          ? 'Resume /pull-request AFTER review; do not repeat publication. Re-read the remote PR head before posting. If it moved, review the new revision in fresh context or report stale/incomplete. Do not accept a clean verdict if the report leaves material scope unchecked. Follow project posting and UAT rules.'
          : 'Findings only. No publication or follow-up action is authorized by this return.';
        await original.sendMessage({customType:'pr-review-result',display:true,details:{reviewSession},content:
          `Independent review returned for ${request.brief.prUrl} (base ${request.brief.baseSha}, head ${request.brief.headSha}). ${instruction}\n\nVerdict: ${result.verdict}\n${result.report}`},{triggerTurn:resume});
      }});
      if(switched.cancelled) ctx.ui.notify('Return cancelled. Your report is preserved; retry finish_pr_review to return.','warning');
    }
  }});
}
