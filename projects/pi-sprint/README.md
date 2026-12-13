# Pi sprint workers

**Running `/sprint <target>` is the human approval to execute that sprint as written.** It is not permission to plan new work, push, open a PR or accept the result. No second confirmation, PM approval comment, digest command or approval label is needed.

## Install in an existing project

Copy this directory (including `package.json` and the sibling modules) to `.pi/extensions/pi-sprint/` in a trusted repository and `/reload`. Alternatively, run `pi install /absolute/path/to/projects/pi-sprint -l`. Don't load another extension registering the same commands or tools. Use Git, Node 22.13+ and Pi with a provider/model available to a fresh Pi CLI process. Worker runs can incur inference costs.

Set exactly one backend marker on its own line in the root `AGENTS.md`:

| Backend | Command | Input |
|---|---|---|
| `**State backend:** github-issues` | `/sprint 42` or `/sprint #42` | An open sprint issue in this checkout's `github.com` origin |
| `**State backend:** filesystem` | `/sprint docs/sprints/example.json` | A committed task list in this checkout |

## GitHub: use the issue you already have

Leave the title, checklist, linked tasks, acceptance criteria and project-specific conventions as they are. The adapter uses authenticated `gh` to read the issue and verify its author currently has repository write access. No particular headings, fenced block, local copy or labels are required. Team-lead follows repository instructions, uses `sprint_workers` for ready tasks with disjoint ownership and performs sequential work where parallelism doesn't fit. Missing product decisions go back to PM, not into a new planning phase. `--once` limits execution to one batch or one sequential coordinator turn.

Team-lead records progress and verified integration SHAs in issue **comments**. A change to the title or body pauses continuation until an explicit new `/sprint` invocation approves the revised brief. Existing `sprint-blocked` or `sprint-awaiting-uat` labels are respected on ordinary issues but need not be created. On a blocker or after recording the acceptance checklist, team-lead calls `sprint_handoff` with the outcome and evidence; no issue mutation is performed by that tool. Inspect existing progress before restarting a previously executed issue.

## Filesystem (and optional legacy structured GitHub issues)

A clean, committed local task list can look like this:

```json
{
  "version": 1,
  "tasks": [
    {"id":"cli", "role":"backend-builder", "evidence":["tests/version.test.js"], "assignment":"Implement the specified --version output", "paths":["src/cli"], "dependsOn":[], "verify":"npm run test:cli", "status":"pending"},
    {"id":"guide", "role":"docs-writer", "evidence":[], "assignment":"Document --version in the command reference", "paths":["docs/cli.md"], "dependsOn":[], "verify":"npm run lint:docs", "status":"pending"}
  ]
}
```

For both backends, each worker needs a role naming exactly one committed `.pi/skills/<role>/SKILL.md` or `.agents/skills/<role>/SKILL.md`, plus an explicit `evidence` list of committed file paths ([] only when no files are required). Use actual project role names. Team-lead supplies these in the tool call for ordinary issues; the issue needs no new fields. Include relevant issue comments or other non-file evidence in the assignment with their source. Older structured tasks need role and evidence before dispatch. The dispatcher checks the whole batch before starting any worker, then passes the selected contract text and evidence references without enabling unrelated skills. Worker launches leave normal Pi extension discovery enabled so configured extensions and their hooks can run in the worker checkout. The launcher marks worker processes with `PI_SPRINT_WORKER=1`; `/sprint` and `/sprint-resume` refuse to start a coordinator in that context. This prevents accidental nested sprints, not deliberate bypass of local permissions. File presence does not prove the evidence is adequate; the worker must read it and report a blocker if it cannot proceed.

List dependencies before dependents. After gates and integration, team-lead records `status: integrated` plus the full `commit` SHA on the task; the dispatcher verifies it is reachable from the new baseline. A worker report alone does not unblock a dependency. Commit filesystem updates. Set top-level `executionState` to `blocked` or `awaiting-acceptance` to stop. GitHub issues already using an explicit fenced `pi-sprint` JSON block retain this scheduler. Legacy approval fields are unnecessary; the extension fingerprints the selected task definitions when started and rejects changes during continuation.

When the parent checkout has a `.pi/skill-models.json` or `.pi/skill-models.local.json`, a role-specific entry overrides `default`; if neither exists, the worker uses the sprint model. `thinkingLevel` is optional. Local entries replace shared entries by role. Invalid selected entries stop the batch before launch. Projects without either file use the sprint model. Children load extensions normally, but `PI_SPRINT_WORKER=1` suppresses sprint registration inside them.

## Pass direction to team-lead

```text
/sprint 42 Use the existing CLI tests before adding fixtures.
/sprint --once "docs/sprints/CLI fixes.json" Check the Windows case first.
/sprint-resume The fixture is available now; rerun the failed check.
```

Text after the target is sent to the next team-lead turn, before a new worker batch. On resume, the entire message is direction for the remembered target. It does not modify the sprint, change dependencies, or skip approval and readiness checks. Use quotes around ambiguous paths or separate the target and message with ` -- `.

## Live sprint view

The live panel shows the sprint target, execution phase, worker IDs, model, elapsed time and current tool activity. `/sprint-view details` toggles checkout paths and worker reports. Use `/sprint-view plain` for terminals without Powerline glyphs, `powerline` to switch back, `hide` or `show` for visibility, and `clear` to discard the display. These controls never pause, resume or dispatch work. RPC clients receive plain text; worker reports are activity, not gate verdicts.

## Operation and recovery

- Each batch starts from a clean, committed Git baseline. Check disk headroom for two detached worktrees. Workers inherit local permissions: worktrees are not a sandbox. Use trusted repos and tasks. Shared services, migrations and deployments are not worker assignments.
- Results identify the base, checkout and requested verification. `workerReport` is the worker's account, `diagnostics` are extension errors or policy findings, and `observed` holds Git-inspected changed and out-of-scope paths and HEAD. A null observation means Git inspection was unavailable, not that no changes were made. `returned` is not a passing gate. Review changes, verify their integration and retire each exact checkout using the [worktree lifecycle](../../instructions/TEAM-ORCHESTRATION.md#when-workers-use-git-worktrees). Never delete unresolved changes.
- Default execution continues past progress reports. `/sprint --once <target>` requests one batch. `/sprint-stop` pauses; `/sprint-resume` rechecks the same target in the same session. Human input interrupts automatic work. Workers have no default execution timeout; explicit cancellation terminates them. If a caller opts into a timeout, timeout, failure and cancellation preserve partial work rather than retrying it. Repeated tool-free turns and bounded handoff turns limit inference costs.
- A local lock and retained checkout check prevent additional batches accumulating for one parent. After a crash inspect processes, `git worktree list`, reports and partial work before removing any stale lock. There is no distributed lock across operators or machines.

For development, run `npm ci` and `npm run typecheck` in this directory. Pi loads the TypeScript sources directly; no build is needed. Run `npm test` from this directory for offline fixture tests with real Git worktrees. No inference or GitHub writes are required.
