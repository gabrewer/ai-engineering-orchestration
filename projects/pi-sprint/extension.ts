import { installPanel } from './panel.mjs';
import { truncateToWidth } from '@earendil-works/pi-tui';
import { Type } from 'typebox';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { inspectSprint, runBatch, checkRetirement } from './batch.mjs';
import { createWorker } from './worker.mjs';
import { installSprint } from './continuation.mjs';

export default function (pi: ExtensionAPI) {
  const sprint = installSprint(pi, {
    inspect: inspectSprint, observe: installPanel(pi, truncateToWidth),
    retired: checkRetirement,
    dispatch: (cwd, target, signal, model, digest, assignments, update) => runBatch(cwd, target, signal, createWorker(model), undefined, digest, assignments, update),
  });
  pi.registerTool({ name: 'sprint_workers', label: 'Sprint workers', description: 'Execute a bounded batch of existing ready issue tasks in isolated worktrees. Never plan new tasks.',
    parameters: Type.Object({ tasks: Type.Array(Type.Object({id:Type.String(), assignment:Type.String(), paths:Type.Array(Type.String()), verify:Type.String()}),{minItems:1,maxItems:2}) }),
    async execute(_id, {tasks}, signal) { const result = await sprint.workers(tasks,signal); return { content:[{type:'text',text:JSON.stringify(result)}],details:result }; } });
  pi.registerTool({ name:'sprint_handoff', label:'Sprint handoff', description:'Stop issue continuation after recording a blocker or acceptance checklist in the sprint issue.',
    parameters:Type.Object({status:Type.Union([Type.Literal('blocked'),Type.Literal('awaiting-acceptance')]),evidence:Type.String()}),
    async execute(_id,{status,evidence}) { await sprint.handoff(status,evidence); return {content:[{type:'text',text:`Sprint stopped: ${status}`}],details:{} }; } });
}
