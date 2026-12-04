---
name: retro
description: Review a session or sprint with the user to find repeated corrections and propose a small, verifiable improvement to the repository's delivery process.
disable-model-invocation: true
---

# Retro

Run when the human requests a retrospective. Default to the current session; for a named sprint, use its authoritative issue or file in the repo's configured state backend. A retro improves how work is done. It does not reopen product scope, grade a person, or gate sprint completion.

Use the skill's **Repository context** when present to locate evidence, owners, and checks. If a reference has drifted or this is still the portable starter, inspect the repo before recommending a change; never assume a tool or test suite exists.

1. **Collect evidence.** Identify where the human had to ask twice, correct an assumption, or repeat a manual check. Read the action immediately before the correction and the relevant existing instruction or check. Cite a short quote, message, file, or report that the user can locate. If the requested history is unavailable, say what you can see and ask for the missing excerpt. Do not copy private transcripts or secrets into shared artifacts.
2. **Explain the cause.** Distinguish an absent rule from an existing rule that was unclear, undiscovered, or not enforced. Distinguish a recurring need from a one-off preference. If no durable change is warranted, say so and stop.
3. **Pick one owner for each fix.** A repeatable mechanical error belongs in an existing test, lint rule, hook, or CI check; a judgment call in the owning review checklist; a missed workflow step in the skill that performs it; a repository fact in its existing project guide. For example, if the lint rule already catches the error but CI never runs lint, propose wiring in that check, not another reminder for builders. Do not create a second policy or a log just to record a retro.
4. **Propose before editing.** Start with the costliest correction. Show **evidence → cause → target path and proposed change → how to verify**. Ask whether to apply, defer, or drop it. A request to run retro is not permission to edit files, change gates, open issues, or persist personal preferences.
5. **Verify approved changes.** For a check, show that it rejects a representative bad case and accepts the intended good case. For instruction text, replay the original decision against the new wording and state what the agent should do differently; do not call that an executed test. Report what changed, what was actually checked, and what was deferred. If durable tracking is requested, use the existing backend; never promote suggestions into sprint tasks automatically.
