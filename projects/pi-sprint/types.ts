import type { ExtensionCommandContext } from '@earendil-works/pi-coding-agent';

import { Type, type Static } from 'typebox';

export const assignmentSchema = Type.Object({
  id: Type.String(),
  assignment: Type.String(),
  role: Type.String({description:'Assigned repo-local worker skill name'}),
  evidence: Type.Array(Type.String(), {description:'Required committed repo-relative evidence file paths; [] only when none required'}),
  paths: Type.Array(Type.String()),
  verify: Type.String(),
});
export type WorkerAssignment = Static<typeof assignmentSchema>;
export interface Task extends WorkerAssignment {
  dependsOn: string[];
  status: string;
  commit?: string;
}
export interface Handoff extends WorkerAssignment { contract: string; contractPath: string; roleModel?: Model }
export type Worker = (task: Handoff, cwd: string, signal: AbortSignal, onTool?: (name: string) => void) => Promise<string>;
export interface WorkerResult {
  task: string; status: string; checkout: string; base: string;
  role: string; contractPath: string; evidence: string[]; verificationRequested: string;
  workerReport: string | null;
  diagnostics: string[];
  observed: { changed: string[]; outsideScope: string[]; head: string } | null;
}
export interface BatchResult { results: WorkerResult[]; report: string }
export interface Plan {
  batch: Task[]; integrated: string[]; state: string; digest: string;
  mode?: 'issue'; title?: string; body?: string; url?: string;
}
export interface Model { provider: string; id: string; thinkingLevel?: string }
export interface Run {
  target: string; cwd: string; model: Model; controller: AbortController; once: boolean;
  notify: (msg: string, level: 'info'|'warning') => void;
  rounds: number; noTool: number; note: string; last?: BatchResult; digest?: string;
  queued?: string; issueMode?: boolean; inTurn?: boolean; steered?: boolean;
  usedTool?: boolean; modelError?: boolean; busy?: boolean;
}
export type BatchEvent = {type:'batch'} | {type:'worker'; id:string; status:string; activity:string; model?:string; result?:WorkerResult};
export type SprintEvent = BatchEvent | {type:'start'; ctx:ExtensionCommandContext} | {type:'phase';phase:string} | {type:'result'; report:string} | {type:'stop'; status:string;reason:string};
export type Update = (event: BatchEvent) => void;
export type Observe = (run: Run, event: SprintEvent) => void;
export interface ControllerDeps {
  inspect: (cwd:string,target:string,signal:AbortSignal)=>Promise<Plan>;
  retired: (cwd:string,results:WorkerResult[])=>Promise<boolean>;
  dispatch: (cwd:string,target:string,signal:AbortSignal,model:Model,digest:string|undefined,assignments:WorkerAssignment[]|undefined,update:Update)=>Promise<BatchResult>;
  observe?: Observe;
}
