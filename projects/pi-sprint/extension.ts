import { installPanel } from './panel.ts';
import { truncateToWidth } from '@earendil-works/pi-tui';
import { Type } from 'typebox';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { inspectSprint, runBatch, checkRetirement } from './batch.ts';
import { createWorker } from './worker.ts';
import { assignmentSchema } from './types.ts';
import { installSprint } from './continuation.ts';

import { sprintWorkerEnv } from './worker-context.ts';

export default function (pi: ExtensionAPI) {
  if (process.env[sprintWorkerEnv] === '1') return; // Leave other extensions enabled; omit coordinator commands/tools.
  const sprint = installSprint(pi, {
    inspect: inspectSprint, observe: installPanel(pi, truncateToWidth),
    retired: checkRetirement,
    dispatch: (cwd, target, signal, model, digest, assignments, update) => runBatch(cwd, target, signal, createWorker(model), undefined, digest, assignments, update),
  });
  pi.registerTool({ name: 'sprint_workers', label: 'Sprint workers', description: 'Execute a bounded batch of existing ready issue tasks in isolated worktrees. Never plan new tasks.',
    parameters: Type.Object({ tasks: Type.Array(assignmentSchema,{minItems:1,maxItems:2}) }),
    async execute(_id, {tasks}, signal) { const result = await sprint.workers(tasks,signal); return { content:[{type:'text',text:JSON.stringify(result)}],details:result }; } });
  pi.registerTool({ name:'sprint_handoff', label:'Sprint handoff', description:'Stop issue continuation after recording a blocker or acceptance checklist in the sprint issue.',
    parameters:Type.Object({status:Type.Union([Type.Literal('blocked'),Type.Literal('awaiting-acceptance')]),evidence:Type.String()}),
    async execute(_id,{status,evidence}) { await sprint.handoff(status,evidence); return {content:[{type:'text',text:`Sprint stopped: ${status}`}],details:{} }; } });
}
