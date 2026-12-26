<p align="center">
  <img src="docs/media/orchestration-hero.svg" alt="AI Engineering Orchestration — a journey, not a destination; a team lead coordinating agents and quality gates with retrospective feedback" width="100%">
</p>

<h1 align="center">AI Engineering Orchestration</h1>

<p align="center">
  <strong>A journey, not a destination.</strong><br>
  A practical, human-directed workflow for planning, building, reviewing, and continuously improving software delivery with AI.
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-315C83?style=flat-square"></a>
  <a href="instructions/TOOL-PI.md"><img alt="Harness: Pi" src="https://img.shields.io/badge/harness-Pi-146D68?style=flat-square"></a>
  <a href="docs/WORKFLOW-EXISTING-PROJECT.md"><img alt="Start with an existing project" src="https://img.shields.io/badge/start-existing_project-315C83?style=flat-square"></a>
  <a href="docs/WORKFLOW-NEW-PROJECT.md"><img alt="New project setup" src="https://img.shields.io/badge/setup-new_project-315C83?style=flat-square"></a>
</p>

> [!IMPORTANT]
> **This is an evolving engineering workflow, not a turnkey autonomous coding platform.** The instructions and extensions in this repository are real artifacts I use and refine, but project-specific prompts and skills must be generated for each codebase. **Pi is the supported harness.** Installation does not authorize an agent to execute work, publish pull requests, or merge code.

## Why this exists

I have spent more than three decades building software and leading teams. AI is changing how I spend my engineering time. I write less implementation code directly and spend more time defining the problem, explaining constraints, making tradeoffs, coordinating work, and checking results.

That does not make engineering judgment less important. It makes it more visible.

**AI can reduce the mechanics of implementation. It cannot take ownership of the outcome.**

This repository is where I develop and share the practical side of that shift: the role contracts, project-specific setup instructions, reusable skills, and Pi extensions that help take a real software change from intent to verifiable delivery, then use what we learn to improve the next iteration.

This is an approach I am exploring and evolving as the technology changes. I want to keep up with what becomes possible, learn from real engineering work, and share what is useful. It is not a universal prescription or a claim that this is the best way to work.

## Orchestration is a graph, not a pipeline

<p align="center">
  <img src="docs/media/orchestration-flow.svg" alt="The orchestration graph: the team lead coordinates specialists, builders, validation, adversarial testing, review, commits and final testing; findings drive remediation and retrospectives improve future work." width="100%">
</p>

The PM defines the work as a graph of tasks and dependencies in the sprint manifest. Once a human approves that plan, the team lead decides how to traverse it: which tasks are ready, which can safely run in parallel, how to route specialized workers, and how to respond to evidence and failures. It respects the approved dependencies, scope and required gates. Material changes go back to planning for approval; independent tasks need not wait for unrelated work.

There are two related graphs: the **approved task dependency graph** tells the team lead what work is ready, while the **orchestration graph** determines which specialist, builder, or quality gate to invoke and how to respond to its result. For example, a failed build returns to its builder; the reviewer evaluates destroyer findings, and actionable findings return to the appropriate worker. A material change requires a return to planning. A successful review leads to a scoped commit, and final verification and an acceptance handoff follow. The exact roles and their applicability are tailored to the project.

The task dependencies are acyclic. The orchestration and learning processes can revisit work. The diagram shows the actual role relationships and feedback, not a prescribed sequence for every task.

| Responsibility | What it produces | Who owns the decision |
| --- | --- | --- |
| **Define intent** | The problem, desired outcome, and constraints | Human owner |
| **Understand context** | Repository facts, existing conventions, risks, and open questions | Engineer and Pi, grounded in evidence |
| **Plan** | Reviewable task graph, scope, dependencies, write paths, acceptance criteria | `/pm-agent`; human approves |
| **Traverse the graph** | Ready-task dispatch, worker routing, remediation and verified integration | `/team-lead`, within approved dependencies and scope |
| **Verify and review** | Tests, coverage, findings, and unresolved risks | Project checks and a separately invoked `/pull-request` workflow |
| **Accept** | A decision about whether the result meets the goal | Human owner |
| **Retrospect and improve** | Evidence-backed improvements to instructions, skills, or verification checks | Human invokes `/skill:retro` and approves proposed changes |

**A plan is not permission to execute. A review is not permission to merge.** Those are intentional boundaries, not incidental implementation details.

### The retrospective makes the process evolve

**This is a journey, not a destination.** The retrospective is what makes this approach work: each delivery gives us an opportunity to improve how we engineer the next one. When an engineer has to correct an assumption, repeat an instruction, or catch a missed check, that is an opportunity to improve how the next session operates instead of relying on someone to make the same correction again.

Run [`/skill:retro`](.agents/skills/retro/SKILL.md) after a meaningful session or sprint. Review the evidence, identify the cause, and propose a small, durable improvement in the appropriate instruction, skill, test, or check. Apply only human-approved changes and verify them. Those improvements can inform future planning, worker routing, implementation or verification. As the models, tools and our experience evolve, so can the engineering process. Retro is human-invoked, not a release gate or an automatic self-modification mechanism.

## What is here today

<table>
<tr><th>Area</th><th>What you can explore</th></tr>
<tr><td><strong>Project setup</strong></td><td><a href="docs/WORKFLOW-EXISTING-PROJECT.md">Existing-project workflow</a> and <a href="docs/WORKFLOW-NEW-PROJECT.md">new-project workflow</a>; adapt orchestration to the repository rather than replacing its conventions.</td></tr>
<tr><td><strong>Agent generation</strong></td><td><a href="instructions/AGENT-GENERATION.md">Generation guidance</a> and <a href="instructions/agents/README.md">canonical role contracts</a> for project-specific prompts and worker skills.</td></tr>
<tr><td><strong>Planning and delivery</strong></td><td><a href="instructions/TEAM-ORCHESTRATION.md">Orchestration rules</a> and <a href="instructions/TOOL-PI.md">Pi configuration</a> for planning, execution, and review boundaries.</td></tr>
<tr><td><strong>Reusable skills</strong></td><td><a href=".agents/skills/brainstorm/SKILL.md">brainstorm</a>, <a href=".agents/skills/inspire/SKILL.md">inspire</a>, <a href=".agents/skills/retro/SKILL.md">retro</a>, and <a href=".agents/skills/refresh/SKILL.md">refresh</a>.</td></tr>
<tr><td><strong>Pi sprint workers</strong></td><td><a href="projects/pi-sprint/README.md">Optional extension</a> for executing an approved sprint with isolated workers and explicit handoff boundaries. Includes <a href="projects/pi-sprint/test">tests</a>.</td></tr>
<tr><td><strong>Pi pull-request review</strong></td><td><a href="projects/pi-pull-review/README.md">Optional extension</a> for fresh-context PR review and model-routing behavior. Includes <a href="projects/pi-pull-review/test">tests</a>.</td></tr>
</table>

For the engineering principles behind these choices, read [**Ship, Learn, Improve**](docs/engineering-philosophy.md). For a shorter explanation of the concepts and boundaries, see [**How the pieces fit together**](docs/CONCEPTS.md).

## Quickstart: add orchestration to an existing project

**First goal:** produce one reviewable plan for a real change, without modifying application code or starting a sprint.

### 1. Prepare the project

You need:

- A local checkout of **this** repository and of the **target** project.
- [Pi](https://pi.dev) installed and able to access a model (`pi --version` should work). If you use a different Pi distribution, verify compatible project prompt and skill discovery before following these steps.
- Permission to review the setup changes in your target project.

Copy or merge only the assets you need:

| From this repository | Into the target project | Purpose |
| --- | --- | --- |
| `instructions/` | `instructions/` | **Required:** generation, philosophy, orchestration, Pi setup, and role contracts |
| `.agents/skills/` | `.agents/skills/` | Starter skills; `retro` and `refresh` are part of the standard setup |
| `projects/pi-sprint/` | `.pi/extensions/pi-sprint/` | **Optional:** approved-sprint worker execution |
| `projects/pi-pull-review/` | `.pi/extensions/pi-pull-review/` | **Optional:** fresh-context PR review |

**Merge; do not blindly overwrite.** Preserve the target project's `AGENTS.md`, existing Pi settings, prompts, skills, and conventions. Copy extension source and package files, not `node_modules`. You do **not** need either extension for the first plan. If the target already has a model router, review the [pull-review installation notes](projects/pi-pull-review/README.md) before installing that extension.

### 2. Generate project-specific Pi resources

From the **target project's root**, start `pi` and paste:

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

For state, choose either `filesystem` (plans stored in the target repository, typically under `docs/sprints/`) or `github-issues` (plans recorded through GitHub Issues; verify `gh auth status` and write access first). Keep an existing backend choice unless you explicitly decide to migrate it.

### 3. Get your first plan

Review the generated diff. In Pi, run `/reload`, confirm `/pm-agent` is discoverable, then request a small, real change:

```text
/pm-agent Plan a README update showing how to run this project's existing test suite. Planning only; stop after recording the plan.
```

Review the resulting plan in `docs/sprints/` or its GitHub issue. It should identify scope, dependencies, acceptance criteria, and how the work will be verified. **Do not approve execution merely because a plan was generated.**

If `/pm-agent` is not visible, check the current working directory, `.pi/prompts/pm-agent.md`, Pi project prompt discovery, and `/reload`. If planning cannot find its backend, confirm that `AGENTS.md` has exactly one `**State backend:**` marker. For GitHub-backed plans, also check authenticated `gh` access.

> [!TIP]
> Starting a new product instead? Follow the [new-project workflow](docs/WORKFLOW-NEW-PROJECT.md), which begins with the product brief rather than an existing codebase.

## Beyond the first plan

When you're ready to go further, the components remain distinct:

- **`/pm-agent`** — produce and refine the plan. [Planning contract](instructions/TEAM-ORCHESTRATION.md)
- **`/team-lead`** — traverse the approved task graph, scheduling ready tasks and coordinating workers, gates and verified integration. [Pi setup](instructions/TOOL-PI.md)
- **`/sprint <target>`** — optionally execute a specifically approved sprint with the [Pi sprint extension](projects/pi-sprint/README.md).
- **`/pull-request`** — separately invoke PR preparation and review. [Fresh-review extension](projects/pi-pull-review/README.md)
- **`/skill:retro`** — reflect on a session or sprint, identify the root cause of repeated corrections, and propose and verify approved improvements to the engineering process. [Retrospective](.agents/skills/retro/SKILL.md)
- **`/skill:refresh`** — keep a configured repository's instructions aligned with its current state and orchestration source, preserving local improvements. [Refresh](.agents/skills/refresh/SKILL.md)

Read each component's setup requirements and authority boundaries before use. The tools do not silently upgrade planning, review, or model output into approval.

## gabCode: The workflow and the workspace

I am also building [**gabCode**](https://github.com/gabrewer/gabCode), a **worktree-first, console-centric developer workspace** for CLI coding harnesses and parallel work. gabCode explores the **developer environment**; this repository explores the **engineering workflow**.

They complement one another, but **neither depends on the other**. gabCode is intended to support multiple CLI harnesses and workflows, while AI Engineering Orchestration currently targets Pi.

## What I believe

Useful software is still the goal. AI changes the implementation mechanics, not the responsibility to understand the problem, protect what matters, make deliberate tradeoffs, and demonstrate that the result works.

I favor **small, reversible improvements over unnecessary machinery**, verification of real outcomes over ceremonial checklists, and honest reporting of what has and has not been tested.

This is a living body of work. I share it so other engineers can explore the ideas, adapt the parts that help, and challenge the parts that don't.

— [Greg Brewer](https://github.com/gabrewer)

## License

[MIT](LICENSE).
