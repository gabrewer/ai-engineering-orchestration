import { spawn, execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename } from 'node:path';
import { createInterface } from 'node:readline';

export function piInvocation(args) {
  const script = process.argv[1];
  if (script && !script.startsWith('/$bunfs/') && existsSync(script)) return [process.execPath, [script, ...args]];
  if (!/^(node|bun)(\.exe)?$/i.test(basename(process.execPath))) return [process.execPath, args];
  throw Error('Cannot locate the running Pi CLI.');
}

export function createWorker(model, invocation = piInvocation, timeoutMs = 600000) {
  return async (task, cwd, signal, onTool) => {
    signal.throwIfAborted();
    const args = ['--mode', 'json', '--print', '--no-session', '--no-mcp', '--no-extensions', '--no-prompt-templates', '--no-skills', '--provider', model.provider, '--model', model.id];
    const [command, argv] = invocation(args);
    const prompt = `Execute only this approved task in your detached checkout. Follow applicable repository instructions. Do not plan, delegate, commit, switch branches, update sprint state, push, deploy, or use shared runtime resources. Leave changes uncommitted. Work only within the owned paths. If blocked, report why rather than expanding scope. Report changed files, checks actually run and outcomes, and remaining risks.\nTask: ${task.id}\nAssignment: ${task.assignment}\nOwned paths: ${JSON.stringify(task.paths)}\nVerification: ${task.verify}`;
    return new Promise((resolve, reject) => {
      const child = spawn(command, argv, { cwd, detached: process.platform !== 'win32', windowsHide: true, stdio: 'pipe' });
      let diagnostic = '', report = '', reason = '', stopped = '';
      function stop(why) {
        if (stopped) return;
        stopped = why;
        if (!child.pid) return;
        if (process.platform === 'win32') execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true }, err => { if (err && child.exitCode === null) child.kill(); });
        else { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill(); } }
      }
      const abort = () => stop('Cancelled; inspect partial work.');
      const timer = setTimeout(() => stop('Worker timed out; inspect partial work.'), timeoutMs);
      signal.addEventListener('abort', abort, { once: true });
      const lines = createInterface({ input: child.stdout });
      lines.on('line', line => {
        try {
          const e = JSON.parse(line);
          if (e.type === 'tool_execution_start') onTool?.(e.toolName);
          if (e.type !== 'message_end' || e.message?.role !== 'assistant') return;
          reason = e.message.stopReason;
          report = e.message.content.filter(p => p.type === 'text').map(p => p.text).join('\n').slice(-16000);
          if (e.message.errorMessage) diagnostic = String(e.message.errorMessage).slice(-4000);
        } catch { /* Not a worker report. */ }
      });
      child.stderr.on('data', data => { diagnostic = (diagnostic + data).slice(-4000); });
      child.on('error', e => { diagnostic = e.message; });
      child.stdin.on('error', () => {});
      child.on('close', code => {
        clearTimeout(timer); signal.removeEventListener('abort', abort); lines.close();
        if (stopped || code !== 0 || reason !== 'stop' || !report) reject(Error(stopped || diagnostic || 'No successful final worker message.'));
        else resolve(report);
      });
      child.stdin.end(prompt);
      if (signal.aborted) abort();
    });
  };
}
