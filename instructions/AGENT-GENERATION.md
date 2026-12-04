# Agent Generation

This file defines how to generate a project-specific AI team. It is separate from [`TEAM-ORCHESTRATION.md`](TEAM-ORCHESTRATION.md), which defines how the generated team plans and executes work.

## Purpose

Generate agents for the current project from the available source material—not a generic team copied across repositories. The source material may include a PRD, design or architecture documentation, other planning documents, and the current repository.

The generated agents, front doors, worker skills, prompts, model assignments, and tool permissions must be tailored to the described and verified environments while preserving the canonical role contracts in [`agents/README.md`](agents/README.md).

## Source authority

Use inputs in this order for the relevant concern:

1. Explicit human requirements and decisions
2. Approved PRD, sprint brief, or planning documentation
3. Repository instructions and project conventions
4. Source code, tests, configuration, and deployment files
5. Canonical worker contracts and orchestration rules

Treat documented target environments as intended environments and verify them against the repository. If documentation is absent, infer context from the repository and record assumptions. If inputs conflict or a material environment is ambiguous, ask the human before generating agents.

## Discovery and tailoring

Before generating resources, identify and encode:

- languages, frameworks, package managers, repository layout, and conventions;
- build, test, lint, format, and runtime commands;
- hosting, deployment, operating-system, browser, cloud, database, and integration environments;
- project domain terminology, architecture boundaries, security/privacy risks, and operational constraints;
- applicable specialist roles and worker routing;
- model assignments, tool permissions, quality gates, and verification commands.

Generated agents must reference project-specific files and commands, must not assume technologies or environments that are absent or unapproved, and must retain each role's mission, ownership, non-responsibilities, scope boundary, evidence, blocking conditions, and handoff.

## Generation process

1. Inspect the source inputs and repository.
2. Summarize the discovered project and environment, including assumptions and conflicts.
3. Propose a compact map of front-door agents, workers, environment tailoring, model assignments, and permissions.
4. Confirm any material ambiguity with the human.
5. Generate the active tool's native definitions using the relevant `TOOL-*.md` instructions. Include the [starter `retro` skill](../.agents/skills/retro/SKILL.md) in the initial skill set for every repo, independent of stack and state backend. Use the tool's discoverable skill location or native equivalent. Reuse an existing equivalent rather than installing a competing copy. Document its actual invocation (Pi: `/skill:retro`); it is a human-invoked utility, not a worker or a new release gate.
6. Generate repository-level routing instructions for `pm-agent` and `team-lead`.
7. Validate that generated resources use the discovered commands, paths, and environments.

The generated resources are project configuration. This file and the canonical worker contracts remain the source of truth for generation behavior; `TEAM-ORCHESTRATION.md` remains the source of truth for planning and execution behavior.

## Tailor the starter retro before finishing setup

Copying the starter (including via `PiLoop init`) is **scaffolding**, not completion of generation. During first-time generation, add a short **Repository context** section to the target's retro skill or enrich its equivalent in place. Keep the shared retro steps and approval boundary intact. Use the discovery already performed for the team:

- **Evidence:** Point to the repository instruction that selects the state backend and say where to find the authoritative sprint issue or file and its review/test evidence. Reference the setting rather than introducing a second one.
- **Owners:** Name the actual reviewer checklist, workflow skills, and project guide that own recurring decisions. Use repo-relative paths and link rather than copying their rules.
- **Checks:** For each relevant check, name the owning test, lint, hook, or CI path and the exact command from its script, config, or workflow, including the working directory where needed. Distinguish checks that exist from checks that CI actually runs. For a new repo with no suite yet, say so; do not invent a command.

Validate with one read-only example: trace a plausible correction to its evidence, one existing owner, and how the proposed fix would be verified. Resolve paths and command definitions; do not claim the check passed unless it ran. On later setup runs keep repo-authored guidance. If a reference is stale, propose a targeted update rather than replacing the skill with the starter.

## Output

Generation should produce the tool-specific prompts, skills, instructions, or agent files required by the active tool, plus any repository-level instruction needed to route planning through `pm-agent` and execution through `team-lead`.
