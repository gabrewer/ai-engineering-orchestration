# How the pieces fit together

AI Engineering Orchestration is a collection of **project-adaptable instructions, skills, and Pi extensions**—not a standalone IDE, a hosted agent service, or a framework that replaces a team's existing engineering practices.

## The short version

- **The human** owns product intent, consequential decisions, execution approval, acceptance, and merging.
- **Pi** is the supported terminal coding harness. It supplies the context, model interaction, tools, prompt templates, and extension mechanism.
- **The orchestration instructions** describe how to generate a project-specific planning and delivery team without assuming a generic stack.
- **Generated prompts and worker skills** live in the *target project*, where they can refer to that project's code, tests, policies, and build commands.
- **Optional Pi extensions** provide more specialized sprint execution and fresh-context pull-request review.

This separation matters. The workflow should adapt to a real application, not force the application to adapt to a demo.

## Distinguish roles from commands

| Component | Responsibility | Not an authorization for |
| --- | --- | --- |
| `/pm-agent` | Planning, scope, dependencies, acceptance criteria | Starting implementation |
| `/team-lead` | Traverse the approved task graph: scheduling, dispatch, tactical routing and verified integration | Changing product decisions, scope or dependencies without approval |
| `/sprint <target>` | Optional extension command for an explicitly approved sprint | Arbitrary new work or PR publication |
| `/pull-request` | A separately invoked PR lifecycle and review workflow | Merging a PR |
| `/skill:retro` | Learn from a session or sprint; propose a durable, verifiable process improvement | Applying changes without human approval |
| `/skill:refresh` | Identify instruction drift and propose targeted updates | Overwriting intentional project customizations |

The detailed contracts live in [TEAM-ORCHESTRATION](../instructions/TEAM-ORCHESTRATION.md), [TOOL-PI](../instructions/TOOL-PI.md), and the [extension READMEs](../projects/).

## The task graph and its traversal

The PM owns the executable manifest: tasks, dependencies, worker ownership, intended write paths, acceptance criteria, applicable specialist phases and verification requirements. The task dependencies must be acyclic. The human approves the manifest before execution.

The team lead does not create a replacement task graph. It chooses the next ready tasks within the approved graph and routes work to the appropriate specialists. At the configured trust level, it can dispatch independent tasks together when their prerequisites are integrated and their write paths are disjoint. A worker finishing is not the same as its work being integrated: dependents must wait for required review and verified integration. Failed checks can route back to the appropriate worker for remediation. Material changes to scope, dependencies or contracts return to planning and need human approval. The [orchestration rules](../instructions/TEAM-ORCHESTRATION.md) govern these decisions.

The task graph is only part of the story. The team lead also traverses an orchestration graph: applicable domain and API specialists establish shared inputs; test writers and builders produce evidence and implementation; the build gate, destroyer and reviewer evaluate it. The team lead routes credible findings back to the appropriate builder and rechecks affected gates, then coordinates commits, final tester verification and the PM completion summary. A material scope or architecture decision goes back to planning. The separate PR workflow is not automatic.

This is different from a fixed sequential pipeline, although individual tasks still have mandatory gates and ordered checks. The graph provides structure; traversal decisions respond to the current state and evidence. The retrospective improves how we plan and traverse future graphs, rather than creating cycles in a sprint's task dependencies.

## An example, without pretending it's automated magic

Suppose a team wants to improve the error state of an existing application form.

1. The owner explains what users are failing to accomplish and the desired behavior.
2. Pi examines the actual repository, relevant code, tests, accessibility and security requirements, and existing conventions.
3. `/pm-agent` creates a bounded plan with evidence, acceptance criteria, and verification commands.
4. A human examines the plan and explicitly approves execution.
5. Suppose the approved graph calls for a shared error contract, followed by independent UI and backend tasks with disjoint write paths, then an integration task that depends on both. `/team-lead` verifies that the shared contract is integrated, dispatches ready tasks together if permitted, and waits for their review and verified integration before the dependent task. A failed check returns to the appropriate worker for remediation; an unapproved contract change returns to planning.
6. The team runs relevant verification, checks real and consequential failure cases, and records what was not verified.
7. A separately invoked PR review examines the published change; the human decides whether to accept or merge it.
8. At a useful stopping point, the human invokes `/skill:retro` to identify what required correction or extra effort. For example, if accessibility checks were repeatedly missed, the retro proposes an improvement to the existing test or review checklist, rather than adding another generic reminder. After approval and verification, the next iteration benefits from that improvement.

The same pattern can fit different languages and repository structures because its emphasis is on **clear authority, project context, and evidence**, rather than one set of technology choices.

## Continuous improvement is part of the workflow

The [retrospective](../.agents/skills/retro/SKILL.md) turns experience into durable improvements. It investigates the cause of a correction, puts the fix with the right owner, and proposes a way to verify it before applying it. The aim is to keep learning as the technology and our experience change, not to declare a final engineering process. Not every correction warrants a new rule. A retro can conclude that no change is needed, and it never gates sprint completion. The [refresh skill](../.agents/skills/refresh/SKILL.md) serves a different purpose: checking for drift between the project's instructions, current evidence, and orchestration source while preserving retrospective improvements.

## A note on what is working versus still being explored

This repository contains real TypeScript Pi extension source and tests in [`pi-sprint`](../projects/pi-sprint/) and [`pi-pull-review`](../projects/pi-pull-review/), along with reusable starter skills and detailed instruction contracts. It does **not** ship a pre-generated team that will work unchanged in every target repository. Setup and model/tool permissions must be checked for each project, and the documentation's example quickstart is a process to follow—not a claim of an end-to-end integration test across every environment.

## Where gabCode fits

[**gabCode**](https://github.com/gabrewer/gabCode) addresses the interface side of AI-assisted development: a worktree-first, console-centric workspace for CLI coding tools. It is **harness-agnostic** and is not the execution engine for this repository.

AI Engineering Orchestration addresses the **process**: how to move from intent to scoped work and verified outcomes, with Pi as its currently supported harness.

You can use either project without the other. The relationship is a shared engineering philosophy, not a hard integration dependency.
