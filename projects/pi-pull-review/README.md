# Fresh review for /pull-request

Run the project's existing `/pull-request [number]`. Install with `pi install /absolute/path/to/projects/pi-pull-review -l` in the target repo, then `/reload`. Installing alone does not update existing project prompts; adapt their review phase using the contract below.

## Prompt contract

1. Resolve the repository and target before writing. No argument: create or update the current committed branch's PR. Issue number: find its matching current-branch PR, create one linked to the issue if absent, or reuse/update it. Open PR number: review that published PR; skip push, creation and body refresh before review. Use provider metadata to distinguish issues from PRs. Stop on closed, mismatched, unresolved or ambiguous targets; never duplicate a PR.
2. Read the published PR URL and full base/head SHAs from the provider. Call `start_pr_review` with those values, the project reviewer skill path, and neutral references to approved scope, acceptance criteria or decisions. No transcript, suggested findings or prior verdicts. Configure the reviewer skill with the project's required routing and evidence rules. If fresh review or required routing is unavailable, report incomplete, not a same-context verdict.
3. The reviewer works in fresh interactive context in the same checkout, using the assigned reviewer skill. Read committed objects or provider evidence; do not create a worktree or attribute dirty-checkout results to the PR. The developer can redirect the review. Submit the reviewed head SHA, verdict and full report with `finish_pr_review`; questions and ordinary ends of turns are not completion signals.
4. Back in the original session, resume **after review**, not at publication. Recheck the remote PR head before posting; on mismatch, review the new revision or report stale/incomplete. The parent owns authorized posting, follow-ups and UAT. No implicit merge, remediation or retro.

The extension navigates Pi sessions, not Git or GitHub. It does not impose a permissions sandbox. Start from a saved session. If return is cancelled, the report remains in the review session; ask the reviewer to retry submission.

Development: Node 22.13+, `npm ci`, `npm run typecheck`, `npm test`. Targets Pi 1.8's replacement-session API. Inspired by [Earendil’s pi-review](https://github.com/earendil-works/pi-review)'s origin tracking, without its checkout modes or menus.
