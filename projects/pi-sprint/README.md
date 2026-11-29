# Pi sprint workers: parallel batches with continuation

`/sprint 42` (GitHub Issues) or `/sprint docs/sprints/example.json` (filesystem) launches at most two ready builder tasks concurrently from one clean, committed Git baseline. Each gets a detached worktree and its own Pi process using the current session's provider/model. By default the parent team-lead continues after progress reports to review and integrate work, then the extension dispatches the next ready batch. `/sprint --once <target>` preserves manual single-batch behavior. Neither mode approves plans. Neither mode needs a model map, shared runtime, or panel. Filesystem mode works without GitHub.

## Try it in another repository

From a **trusted** target repository with Git, Node 22+ and Pi (tested with 1.7.0), start Pi with `pi -e /absolute/path/to/projects/pi-sprint/extension.ts`, or install the local package with `pi install /absolute/path/to/projects/pi-sprint -l` and reload. Do not load alongside another extension that registers `/sprint`. Workers may incur inference costs; use a provider available to a fresh Pi CLI process, not a provider registered only by a session extension.

Set exactly one backend marker on its own line in the repository-root `AGENTS.md`:

| Backend | Command | Authoritative record |
|---|---|---|
| `**State backend:** filesystem` | `/sprint docs/sprints/example.json` | A committed JSON file in this checkout |
| `**State backend:** github-issues` | `/sprint 42` or `/sprint #42` | The body of open issue #42 in this checkout's `github.com` origin, containing exactly one fenced `pi-sprint` block with the same JSON |

GitHub mode needs an authenticated `gh` CLI with access to read the issue and collaborator permission. The issue must have been opened by a user or bot with current repository write access; for an external bug report, PM should link it from a writer-authored sprint issue instead. Labels, comments and checkboxes are not substitutes for the PM manifest. Use this only with repositories whose writers you trust to supply local worker assignments. The adapter reads the current issue for each dispatch and never edits, labels, comments on, or closes it. No duplicate local sprint file is needed.

Example GitHub issue body layout (replace the placeholder with the full JSON):

````markdown
## Execution checklist
Source brief: …

```pi-sprint
{ ... }
```
````

PM owns planning; the extension never edits the manifest. Example **draft**, not authorization to run:

```json
{
  "version": 1,
  "approval": { "status": "draft" },
  "tasks": [
    { "id": "cli", "assignment": "Add the approved --version behavior", "paths": ["src/cli", "test/cli"], "dependsOn": [], "verify": "npm run test:cli", "status": "pending" },
    { "id": "guide", "assignment": "Document --version in the command reference", "paths": ["docs/cli.md"], "dependsOn": [], "verify": "npm run lint:docs", "status": "pending" },
    { "id": "smoke", "assignment": "Extend the installed CLI smoke case", "paths": ["test/smoke"], "dependsOn": ["cli", "guide"], "verify": "npm run test:smoke", "status": "pending" }
  ]
}
```

1. PM completes planning first, names literal repo-relative owned files/directories and lists prerequisites before dependents. After the human approves these exact tasks, `pm` or `pm-agent` records `approval` with `status: "approved"`, `recordedBy: "pm"` or `"pm-agent"`, `evidence` pointing to the actual human decision, and `planDigest` from `node /absolute/path/to/projects/pi-sprint/digest.mjs docs/sprints/example.json`. For GitHub mode the digest helper can use a temporary JSON copy outside the checkout. Save the approved block in the authoritative issue body; for filesystem mode commit the record before dispatch. The digest binds approval to the ordered task definitions, not progress. It detects accidental plan edits; it does **not** authenticate the human or protect against someone forging a trusted repository record.
2. Check disk headroom for two checkouts and their test outputs. In Pi, invoke the command for the configured backend. The dispatcher visits pending tasks in approved order, skips unmet dependencies, and takes at most two with disjoint ownership (including directory/child overlap). There are no parallel groups to plan. The example dispatches `cli` and `guide` only.
3. `/sprint-stop`, ordinary human input during the batch, or session shutdown cancels outstanding workers. Workers also have a ten-minute timeout. Inspect the printed worktree paths and `results.json` even after cancellation. `returned` means a child produced a report, **not** that it passed review. Results include the base SHA, actual changed and out-of-scope paths, requested verification, and the worker's own account of checks run. Out-of-scope edits or a changed worker HEAD fail the result.
4. Team-lead inspects the changes and runs the project's normal review and commit gates. After verifying integration on the parent, set the task's `status` to `integrated` with its full integration `commit` SHA; save that update in the issue block or commit the local file, respectively. The next dispatch verifies that SHA is an ancestor of its baseline. The parent is responsible for verifying the commit actually contains the reviewed change. A worker report alone never unblocks a dependency.
5. Reconcile and retire the exact checkout before dispatching again ([lifecycle rules](../../instructions/TEAM-ORCHESTRATION.md#when-workers-use-git-worktrees)). The dispatcher does not merge or delete worktrees for team-lead. It rechecks the approval digest, integrated SHAs and retirement before a new batch. Do not manually start replacement workers.

## Continuing and stopping

A worker return is a handoff, not completion. The parent receives a tagged execution turn with the results path. If it only reports progress, the extension requests the next action after Pi settles; it never infers completion from prose. In the authoritative manifest, optional top-level `executionState` defaults to `running`. Team-lead records `blocked` and the reason when human input is required, or `awaiting-acceptance` after integration, final gates and the acceptance checklist. These stop automatic work; neither means human acceptance. Commit filesystem updates so the adapter can see them. On GitHub the adapter remains read-only; team-lead records progress in the issue.

Use `/sprint-stop` to interrupt; `/sprint-resume` rechecks the same target and plan in the same session. Human messages, aborted turns, backend errors and failed workers do not cause silent retries. Resolve a durable blocker before resuming. Resume reconciles retained results instead of redispatching them. A changed approved plan requires a fresh explicit start. A session change forgets the loop; reconcile any retained work before restarting. Two consecutive tool-free turns or 20 coordinator turns per handoff pause the loop to bound inference costs.

## Boundaries and recovery

- Worktrees isolate working files, **not permissions**. Workers inherit the local user's shell access. Run only trusted tasks and repositories; scope detection reports violations after execution. Shared services, deployments and external writes are not worker assignments. MCP, other extensions, prompt templates and discovered skills are disabled in worker processes.
- A per-parent temporary lock prevents concurrent batches. Previous registered worker checkouts block a new batch, including failed/cancelled ones. After a crash, inspect `git worktree list`, child processes, and the reported temporary directory. Reconcile/preserve partial work first. Remove a stale `active` lock directory only after confirming its owner has stopped. Never delete the batch directory as a cleanup shortcut. Reports in the system temp directory are diagnostics, not the sprint ledger.
- There is no distributed lock across GitHub users or machines. Coordinate one executing parent per sprint. Continuation does not certify release readiness.

## Verify without inference

From this package run `npm test`. The tests use disposable Git repositories and fixture processes. The parallelism test requires both processes to be alive together, not merely two successful results.
