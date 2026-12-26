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
5. Generate the active tool's native definitions using the relevant `TOOL-*.md` instructions. Include the [starter `retro` skill](../.agents/skills/retro/SKILL.md) and [starter `refresh` skill](../.agents/skills/refresh/SKILL.md) in the initial skill set for every repo, independent of stack and state backend. Use the tool's discoverable skill location or native equivalent. Reuse an existing equivalent rather than installing a competing copy. Document their actual invocations (Pi: `/skill:retro` and `/skill:refresh`); they are human-invoked utilities, not workers or new release gates.
6. Generate repository-level routing instructions for `pm-agent` and `team-lead`, including the development-agent guidance below.
7. Validate that generated resources use the discovered commands, paths, and environments, and carry that guidance through the applicable roles.

The generated resources are project configuration. This file and the canonical worker contracts remain the source of truth for generation behavior; `TEAM-ORCHESTRATION.md` remains the source of truth for planning and execution behavior.

## Carry the engineering philosophy into the generated project

For new and existing projects, adapt the [always-loaded guidance](ENGINEERING-PHILOSOPHY.md#always-loaded-project-guidance) into the target's `AGENTS.md` or harness equivalent. Include the guidance itself, not just a link. Keep one shared owner per context, covering all development-agent work, including research, writing, and support. This does not change application AI policy.

Apply the same judgment to generation. Reuse existing instructions; don't add rules for hypothetical problems or impose conventions from another stack. Tailor only the relevant decisions from the [philosophy](ENGINEERING-PHILOSOPHY.md) and canonical role contracts into native agents, skills, and prompts. Preserve those decisions when a worker runs in isolation. Avoid duplicating policy, adding checklists, or creating approval steps. On existing projects, keep equivalent guidance and intentional customizations. Propose targeted changes to conflicting or redundant rules in their owning files; resolve material conflicts with the human before editing.

During the review walkthrough below, trace the ordinary outcome and a consequential failure from design through testing. Check that valid alternatives survive handoffs, a required protection still holds, and an optional improvement doesn't become a release condition. Adapt the example to the project. This checks instruction consistency, not live-agent behavior.

## Carry review coverage into generated workflows

For every generated team, preserve the [finding criteria](ENGINEERING-PHILOSOPHY.md#how-to-apply-it) and [canonical review coverage and recheck rules](agents/review-agent.md#review-coverage) in the native reviewer. Make generated Team Lead and PR review entry points require that coverage before accepting a clean verdict. This applies across tools and state backends; use their existing reviewer and report, not an extra role, artifact, or release gate. Preserve local rules about review authority, posting and test requirements.

During generation validation, trace a representative change through an unchanged consumer and a meaningful failure path. For workflows with private data or continuation state, also verify the generated reviewer follows data to its allowed destinations and checks what the real next invocation receives. Confirm that unchecked material paths are reported as incomplete, and that remediation rechecks reuse valid evidence and honor deferrals. Existing repos can adopt this in place through the starter refresh flow.

## Tailor the starter retro before finishing setup

Copying the starter is **scaffolding**, not completion of generation. During first-time generation, add a short **Repository context** section to the target's retro skill or enrich its equivalent in place. Keep the shared retro steps and approval boundary intact. Use the discovery already performed for the team:

- **Evidence:** Point to the repository instruction that selects the state backend and say where to find the authoritative sprint issue or file and its review/test evidence. Reference the setting rather than introducing a second one.
- **Owners:** Name the actual reviewer checklist, workflow skills, and project guide that own recurring decisions. Use repo-relative paths and link rather than copying their rules.
- **Checks:** For each relevant check, name the owning test, lint, hook, or CI path and the exact command from its script, config, or workflow, including the working directory where needed. Distinguish checks that exist from checks that CI actually runs. For a new repo with no suite yet, say so; do not invent a command.

Validate with one read-only example: trace a plausible correction to its evidence, one existing owner, and how the proposed fix would be verified. Resolve paths and command definitions; do not claim the check passed unless it ran. On later setup runs keep repo-authored guidance. If a reference is stale, propose a targeted update rather than replacing the skill with the starter.

## Tailor the starter refresh before finishing setup

Tailor the refresh skill's **Repository context** or enrich its existing equivalent in place. Name the actual project generation inputs, installed shared contracts, native prompts/agents/skills/configuration, and verification paths and commands discovered during generation. Preserve its proposal and approval boundary and existing project-specific guidance.

Refresh compares both current repository evidence and a local copy of the orchestration source. Record a local source path only when supplied by the human and appropriate for that environment; otherwise ask for it when invoked. Do not add fetching, a version registry, or a new state backend.

Validate discovery and document the invocation. Trace one hypothetical stale repository fact and one shared-contract difference to their evidence, owning files, and verification methods without applying either. Distinguish intentional customizations from drift and walkthroughs from executed checks. Later refreshes should make approved targeted edits, not rerun generation over the whole team.

## Output

Generation should produce the tool-specific prompts, skills, instructions, or agent files required by the active tool, plus any repository-level instruction needed to route planning through `pm-agent` and execution through `team-lead`.
