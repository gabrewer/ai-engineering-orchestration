import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);
export type Request = typeof get;
async function get(repo: string, endpoint: string, signal?: AbortSignal) {
  const { stdout } = await exec('gh', ['api', '--hostname', 'github.com', endpoint], {
    cwd: repo, signal, timeout: 15000, windowsHide: true, maxBuffer: 1024 * 1024,
  });
  return JSON.parse(stdout);
}

// Pin requests to origin; gh's default repository can point upstream in forks.
export async function githubManifest(repo: string, target: string, origin: string, signal?: AbortSignal, request = get) {
  const number = /^#?([1-9]\d*)$/.exec(target)?.[1];
  if (!number) throw Error('GitHub Issues backend: use /sprint <issue-number> in the target checkout.');
  const remote = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+)\/([\w.-]+?)\/?$/i.exec(origin.trim());
  if (!remote) throw Error('GitHub Issues backend requires an HTTPS or SSH github.com origin.');
  const owner = remote[1], name = remote[2].replace(/\.git$/i, '');
  if ([owner, name].some(x => !x || x === '.' || x === '..')) throw Error('Invalid GitHub repository.');
  const prefix = `repos/${owner}/${name}`;
  const issue = await request(repo, `${prefix}/issues/${number}`, signal);
  if (String(issue.number) !== number || issue.pull_request || issue.state !== 'open' ||
      issue.html_url?.toLowerCase() !== `https://github.com/${owner}/${name}/issues/${number}`.toLowerCase()) throw Error('Target must be an open issue in the origin repository, not a pull request.');
  // Approval text in an arbitrary public issue is not authority to run code locally.
  const login = issue.user?.login;
  if (typeof login !== 'string' || !/^[\w-]+(?:\[bot\])?$/.test(login)) throw Error('Cannot verify issue author.');
  const access = await request(repo, `${prefix}/collaborators/${encodeURIComponent(login)}/permission`, signal);
  if (!['admin', 'maintain', 'write'].includes(access.permission)) throw Error('Sprint issue must be authored by a repository writer.');
  const body = typeof issue.body === 'string' ? issue.body.replaceAll('\r\n', '\n') : '';
  const starts = [...body.matchAll(/^```pi-sprint[ \t]*$/gm)];
  if (!starts.length) {
    if (!body.trim()) throw Error('Sprint issue has no execution brief. Return missing scope to PM.');
    const labels = (issue.labels ?? []).map((l: {name:string}) => l.name);
    const state = labels.includes('sprint-blocked') ? 'blocked' : labels.includes('sprint-awaiting-uat') ? 'awaiting-acceptance' : 'running';
    return { issueBrief: { body, url: issue.html_url, title: issue.title ?? '', state,
      digest: createHash('sha256').update(JSON.stringify([issue.html_url, issue.title, body])).digest('hex') } };
  }
  const block = /^```pi-sprint[ \t]*\n([\s\S]*?)^```[ \t]*$/m.exec(body);
  if (starts.length !== 1 || !block) throw Error('Expected exactly one fenced pi-sprint JSON manifest in the issue body.');
  const manifest = JSON.parse(block[1]);
  return { manifest };
}
