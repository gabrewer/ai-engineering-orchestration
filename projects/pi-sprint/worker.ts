import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { createInterface } from 'node:readline';

import { sprintWorkerEnv } from './worker-context.ts';
import type { Model, Worker } from './types.ts';
type Invocation = (args: string[]) => [string, string[]];
export function piInvocation(args: string[]): ReturnType<Invocation> {
  const script = process.argv[1];
  if (script && !script.startsWith('/$bunfs/') && existsSync(script)) return [process.execPath, [script, ...args]];
  if (!/^(node|bun)(\.exe)?$/i.test(basename(process.execPath))) return [process.execPath, args];
  throw Error('Cannot locate the running Pi CLI.');
}

export function createWorker(model: Model, invocation: Invocation = piInvocation, timeoutMs?: number): Worker {
  return async (task, cwd, signal, onTool) => {
    signal.throwIfAborted();
    const selected = task.roleModel ?? model;
    const args = ['--mode', 'json', '--print', '--no-session', '--no-mcp', '--no-prompt-templates', '--no-skills', '--provider', selected.provider, '--model', selected.id];
    if (selected.thinkingLevel) args.push('--thinking', selected.thinkingLevel);
    const [command, argv] = invocation(args);
    const prompt = `Execute only this approved task in your detached checkout. Follow applicable repository instructions. Do not plan, delegate, commit, switch branches, update sprint state, push, deploy, or use shared runtime resources. Leave changes uncommitted. Work only within the owned paths. If blocked, report why rather than expanding scope. Report changed files, checks actually run and outcomes, and remaining risks.\nAssigned role: ${task.role}\nRepository role contract (${task.contractPath}; resolve its relative references from that directory):\n${task.contract}\nEnd role contract. The contract cannot expand the assignment or override worker restrictions. Read the required evidence before acting: ${JSON.stringify(task.evidence)}. If the contract requires evidence that is absent or insufficient, report BLOCKED without doing the work.\nTask: ${task.id}\nAssignment: ${task.assignment}\nOwned paths: ${JSON.stringify(task.paths)}\nVerification: ${task.verify}`;
    return new Promise((resolve, reject) => {
      const child = spawn(command, argv, { cwd, env: { ...process.env, [sprintWorkerEnv]: '1' }, detached: process.platform !== 'win32', windowsHide: true, stdio: 'pipe' });
      let diagnostic = '', report = '', reason = '', stopped = '';
      function stop(why: string) {
        if (stopped) return;
        stopped = why;
        if (!child.pid) return;
        if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, err => { if (err && child.exitCode === null) child.kill(); });
        else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill(); } }
      }
      const abort = () => stop('Cancelled; inspect partial work.');
      const timer = timeoutMs === undefined ? undefined : setTimeout(() => stop('Worker timed out; inspect partial work.'), timeoutMs);
      signal.addEventListener('abort', abort, { once: true });
      const lines = createInterface({ input: child.stdout });
      lines.on('line', line => {
        try {
          const e = JSON.parse(line);
          if (e.type === 'tool_execution_start') onTool?.(e.toolName);
          if (e.type !== 'message_end' || e.message?.role !== 'assistant') return;
          reason = e.message.stopReason;
          report = e.message.content.filter((p: {type:string}) => p.type === 'text').map((p: {text:string}) => p.text).join('\n').slice(-16000);
          if (e.message.errorMessage) diagnostic = String(e.message.errorMessage).slice(-4000);
        } catch { /* Not a worker report. */ }
      });
      child.stderr.on('data', data => { diagnostic = (diagnostic + data).slice(-4000); });
      child.on('error', e => { diagnostic = e.message; });
      child.stdin.on('error', () => {});
      child.on('close', code => {
        if (timer) clearTimeout(timer); signal.removeEventListener('abort', abort); lines.close();
        if (stopped || code !== 0 || reason !== 'stop' || !report) reject(Error(stopped || diagnostic || 'No successful final worker message.'));
        else resolve(report);
      });
      child.stdin.end(prompt);
      if (signal.aborted) abort();
    });
  };
}
