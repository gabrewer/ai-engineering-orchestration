# AI Engineering Orchestration

This is not a demo repository.

This is where I keep the agents, skills, and orchestration patterns I’m using to build systems with AI.

I’ve spent 30+ years writing software. What’s changing now isn’t just the tools — it’s how we work. More and more, building software is shifting from writing code to defining intent, constraints, and evaluating outcomes.

I don’t have this fully figured out. This repo is a way to share what I’m learning as I go.


---

## What This Is

A living collection of:

- Agents
- Skills
- Orchestration workflows
- Patterns and experiments

These are the actual artifacts I use (or am actively exploring) when building systems with AI.

This is not meant to be polished or complete. It will evolve.


---

## What’s Changing (My Current View)

AI is very good at reducing *accidental complexity* — the mechanics of writing code.

What it doesn’t remove is *essential complexity*:
- Understanding the problem
- Defining constraints
- Making tradeoffs
- Aligning stakeholders

That’s where most of the work is moving.

In my own workflow, I’m spending less time writing code directly, and more time:

- Defining intent
- Providing context and constraints
- Orchestrating multiple agents
- Evaluating outcomes and refining

That shift is what this repo is trying to make visible.


---

## How I’m Thinking About It

Right now, building software often looks less like:

> Write code → test → refactor

and more like:

> Define intent → provide constraints → generate → evaluate → refine → repeat

The tooling is evolving quickly, but the underlying pattern seems consistent:
- Less direct implementation
- More system-level thinking
- More emphasis on clarity and judgment


---

## Repository Structure (Evolving)

This will change over time, but currently:

/agents # Individual agents (research, planning, implementation, review, etc.)

/skills # Reusable capabilities and patterns

/workflows # Orchestration patterns and multi-agent flows

/experiments # Things I’m trying that may or may not work

/notes # Observations, ideas, and rough thinking


Nothing here should be treated as “best practice.” It’s a working system.


---

## Who This Is For

This is for engineers who:

- Are trying to understand how AI changes day-to-day development
- Feel like something is shifting but aren’t sure how to adapt
- Want to move beyond just “using AI tools” into actually changing how they work

If you’re expecting a polished framework or final answers, this probably isn’t that.


---

## How to Use This Repo

For project setup, start with:

- [`docs/WORKFLOW-NEW-PROJECT.md`](docs/WORKFLOW-NEW-PROJECT.md) — add the orchestration system to a new project
- [`docs/WORKFLOW-EXISTING-PROJECT.md`](docs/WORKFLOW-EXISTING-PROJECT.md) — add it safely to an existing project
- [`instructions/AGENT-GENERATION.md`](instructions/AGENT-GENERATION.md) — generate project-tailored agents
- [`instructions/ENGINEERING-PHILOSOPHY.md`](instructions/ENGINEERING-PHILOSOPHY.md) — shared judgment for generated teams
- [`retro`](.agents/skills/retro/SKILL.md) — a starter skill for turning session corrections into verified process improvements (Pi: `/skill:retro`)
- [`refresh`](.agents/skills/refresh/SKILL.md) — compare an already-configured repo with current project evidence and a local orchestration copy, then approve targeted instruction updates (Pi: `/skill:refresh`)
- [`instructions/TEAM-ORCHESTRATION.md`](instructions/TEAM-ORCHESTRATION.md) — run planning and execution
- [`projects/pi-pull-review/`](projects/pi-pull-review/README.md) — run the generated PR review in fresh Pi context and return findings to the implementation session
- [`projects/pi-sprint/`](projects/pi-sprint/README.md) — run parallel Pi workers with optional single-batch execution from an approved sprint issue or filesystem manifest

Then:

- Browse the agents and workflows
- Try things out
- Adapt ideas to your own context
- Ignore what doesn’t fit

Most of the value here is in the patterns, not the specifics.


---

## Final Thought

Every major shift in software engineering has raised the level of abstraction.

This feels like another one.

The work isn’t going away — but it is moving.

I’m sharing what that looks like for me as it happens.
