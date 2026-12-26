# AI Engineering Orchestration

Add a planning, implementation, and review workflow to a project you already work on with **Pi**. This repo provides the instructions, starter skills, and extensions; Pi generates the prompts and worker skills for your project. Pi is the only supported harness.

The first win: take one real change and get a reviewable plan without touching application code or starting a sprint.

## Quickstart: add it to an existing repo

### 1. Copy the starter files

Have a local checkout of this repo and one of your project. Make sure `pi --version` works and Pi can use a model before starting.

| Copy from this repo | Put it in your project | When you need it |
| --- | --- | --- |
| `instructions/` | `instructions/` | Required. Includes the generation guide, workflow rules, Pi setup guide, and role contracts. |
| `.agents/skills/` | `.agents/skills/` | Starter skills. `retro` and `refresh` are part of setup; `inspire` and `brainstorm` help shape ideas. |
| `projects/pi-sprint/` | `.pi/extensions/pi-sprint/` | Optional: run approved sprints with isolated workers. See the [sprint extension setup](projects/pi-sprint/README.md). |
| `projects/pi-pull-review/` | `.pi/extensions/pi-pull-review/` | Optional: review PRs in a fresh session. See the [PR review setup](projects/pi-pull-review/README.md), especially if you already have a model router. |

Merge directories rather than replacing them. Keep your project's `AGENTS.md`, Pi settings, and any equivalent skills or prompts; review overlaps before changing them. Copy extension source and package files, not `node_modules`. Neither extension is needed for the first plan. If you defer one, leave its directory out of `.pi/extensions/` until you're ready to use it.

### 2. Open Pi in your project and generate its setup

From the **target project's root**, run `pi` and paste this:

```text
Set up this repository for Pi orchestration. Read
@instructions/AGENT-GENERATION.md, @instructions/TEAM-ORCHESTRATION.md,
@instructions/ENGINEERING-PHILOSOPHY.md, and @instructions/TOOL-PI.md.
Read the matching contracts in instructions/agents/ before tailoring any role.

Inspect this project's existing instructions, Pi configuration, and real
build/test commands. Show me the proposed prompt-to-skill map, which files
you would add or update, and any missing prerequisites. Wait for my review
before writing. Preserve existing rules and reuse equivalent resources.

After approval, generate or adapt .pi/prompts/pm-agent.md,
.pi/prompts/team-lead.md, and .pi/prompts/pull-request.md, and tailor the
worker skills and the retro and refresh skills. Don't duplicate commands
or assume extensions I haven't installed.

Keep the existing state backend marker in AGENTS.md. If there is none,
ask me to choose exactly one: filesystem or github-issues. Update only
setup files. Do not write application code, plan or run a sprint, or
publish anything during setup.
```

Choose `filesystem` to keep plans under `docs/sprints/` in the target repo with no GitHub issue writes. Choose `github-issues` if GitHub Issues is already where you track work; check `gh auth status` and repository access first. In that mode, planning writes to GitHub issues, so use a repo and change where you want those records. Don't switch an existing backend just to try the example.

### 3. Reload and get your first plan

Review the generated diff, then run `/reload` in Pi. Start typing `/pm-agent` and check that it appears in autocomplete. Pick a small, real change, for example:

```text
/pm-agent Plan a README update showing how to run this project's existing test suite. Planning only; stop after recording the plan.
```

Or point `/pm-agent` at an existing brief or issue. Look for a sprint file under `docs/sprints/` or the linked GitHub issue, depending on your backend. It should say what is in and out of scope, what tasks depend on each other, how you'll know the change is done, and what commands verify it. Review that plan before giving any execution approval. If Pi asks about a missing product decision, answer it rather than having it guess.

If `/pm-agent` isn't listed, check that Pi is open in the target repo, `.pi/prompts/pm-agent.md` exists, and project prompt discovery isn't disabled in your settings. Then `/reload` again. If planning can't find the backend, check for exactly one `**State backend:**` marker in the root `AGENTS.md`. For GitHub failures, also check `gh auth status` and access to the intended repo before retrying.

## Where to go next

- [Existing-project workflow](docs/WORKFLOW-EXISTING-PROJECT.md) — a deeper setup checklist for preserving repo conventions and verifying a generated team.
- [New-project workflow](docs/WORKFLOW-NEW-PROJECT.md) — start from an idea or brief when there isn't a codebase yet.
- [Engineering philosophy](instructions/ENGINEERING-PHILOSOPHY.md) — shared guidance for the generated team.
- [Pi configuration](instructions/TOOL-PI.md) — prompt and skill layout, model routing, and command boundaries.
- [Orchestration rules](instructions/TEAM-ORCHESTRATION.md) — what `/pm-agent` records, what `/team-lead` executes after approval, and the checks both enforce. With the sprint extension installed, `/sprint <target>` explicitly authorizes execution of that sprint. `/pull-request` is separate and never authorizes merging.
- [`/skill:retro`](.agents/skills/retro/SKILL.md) and [`/skill:refresh`](.agents/skills/refresh/SKILL.md) — improve an already configured repo without regenerating the whole setup.

This is the workflow I use and refine in real projects, not a framework you have to adopt wholesale. Keep the pieces that help your team define intent, verify outcomes, and improve how it works.
