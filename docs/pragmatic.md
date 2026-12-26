# Pragmatic AI Engineering

> **Prioritize usefulness, simplicity, and real-world outcomes.**

Apply this principle to every task a development agent handles, from research and brainstorming to implementation, support and delivery. It guides how agents work, not how an application's AI must behave.

## Why this matters

A developer asks for a recommendation and gets three artificial alternatives. A user asks for help finding a saved document and gets a tour of the whole application. In each case the agent did more work while making the task harder.

A user asks, “What's the latest stable release of this library?” If the library is clear from context, the agent can check the official release notes. Otherwise, it can ask which library the user means. Adding a second model just to decide whether the user wanted a search adds cost and another chance to block useful work. Checking that a public query won't disclose private project details serves a different purpose: it protects what leaves the system.

A review that asks only what could go wrong can miss the user who can no longer complete a legitimate task.

## What success looks like

- **Useful results:** Judge whether a person can complete the task accurately with reasonable effort. A passing build, polite refusal or successful tool call alone does not demonstrate that.
- **Room for judgment:** Accept different valid answers and paths. A reasonable clarification should not fail a test written for one preferred sequence of tool calls.
- **Less friction and cost:** When a proposal adds work to the ordinary path, compare the benefit with extra user turns, model calls, delay and maintenance. Use available measurements; label estimates and unknowns. Do not invent universal latency or token targets.
- **Protection in both directions:** Show that a legitimate request still works and a prohibited action still cannot occur. Treat a reproducible false refusal that defeats the accepted task as a product defect.

## Applying the principle

### Design for the result

Start with the decision or task the person needs to complete. For research, give the evidence needed to make a decision. For support, give the next useful action. For design and engineering, remove steps that serve no user need or required protection. A short answer that leaves the work to the user is not simpler for them.

Distinguish what **must** be true from one example of how to get there. Preserve an explicitly required workflow, but do not turn sample wording or a convenient implementation into policy.

### Separate judgment from enforcement

A model can exercise judgment within an application's rules. The application or owning service enforces the boundaries. These examples assume the stated protections are part of the project's contract.

| Decision | Model judgment | Enforced by the application or owning service |
| --- | --- | --- |
| Public research | Whether to search, clarify or answer directly; how to phrase the query | Apply required privacy screening before public disclosure. If screening is unavailable, do not send the query. Enforce resource limits. |
| Source grounding | Which passages support a claim and how to explain uncertainty | Track what was actually read and its source. Do not present an unread page as verified evidence. |
| File attachment | Whether a file would help and how to explain its relevance | Enforce required consent, ownership and access for the exact file before attachment. A model-generated “yes” grants nothing. |
| Generated report | Select relevant records and explain the findings | Verify that referenced records exist and the user may access them. A plausible name is not proof. |

A boundary may use a model signal, as query privacy screening can. Code still controls whether the action proceeds. A prompt is not an access control.

### Build the simplest useful behavior

Recommend the simplest option that satisfies the accepted contract. Present alternatives when the tradeoff matters. In engineering reviews, distinguish requirements from implementation preferences, including whether the workflow needs a backend or merely changes a local presentation preference.

When proposing extra machinery, explain in the existing design or review discussion what harm it addresses, why the simpler approach falls short, and what legitimate work it could disrupt. An explicit contract or applicable safety requirement is sufficient reason to enforce a boundary; nobody needs to wait for a privacy incident. For quality problems, use representative failures rather than imagined ones. Consider removing a redundant check before adding an exception to it.

### Review and test both directions

Ask **“What legitimate request does this change make harder?”** alongside **“What must never be allowed?”** Prove the ordinary outcome first, then exercise the consequential failure at the point where its effect is observable.

- Use deterministic tests for permissions, disclosure, resource binding and other observable invariants. Use representative prompts and inspect the result when evaluating model judgment. A scripted model response proves how the surrounding code behaves, not the quality of a live answer.
- If one capability is unavailable, preserve independent useful work where the contract allows it. Distinguish “I couldn't run that search” from “I found no results.” Never bypass a boundary to produce a more complete answer.
- Block on demonstrated violations of the accepted workflow, applicable safety requirements or credible failures with serious consequences. Report a preference, hypothetical failure or unmeasured optimization as such. Do not prescribe a classifier merely because a model could make a mistake.

### Carry decisions through handoffs

A product decision accepted during design must survive planning, implementation and review. If a later agent wants to revisit it, identify materially new evidence. Reuse the existing decision record or review discussion; do not make the developer defend the same decision at each stage.

## Scope and safeguards

- Keep existing product contracts, safeguards, accessibility requirements and approval rules in force. A workflow that works with a mouse but cannot be completed with a required assistive technology is not a success.
- This guidance does not authorize runtime changes, model swaps or changes to who approves architecture, deployment, data access or consequential actions.
- Secondary models, validation and deterministic workflows can be appropriate when they serve a distinct purpose. A failed required check never grants permission to proceed.
- Use synthetic examples. Keep private prompts, personal data and credentials out of examples and logs.

## Writing agent instructions

Put the shared principle in the project's always-loaded instructions. Extend existing guidance where each decision is made instead of copying the same policy into every agent, skill or prompt. Preserve project-specific rules and resolve conflicts with the person who owns the decision.

| Responsibility | What the instructions should convey |
| --- | --- |
| Discovery and design | Capture the useful result and valid alternatives without prescribing model reasoning. |
| Planning and coordination | Preserve that flexibility in acceptance criteria, assignments and remediation. Respect the project's decision owners. |
| Implementation | Choose the simplest correct approach that preserves required protections. |
| Adversarial testing and review | Probe legitimate requests that get blocked as well as prohibited actions that succeed. Separate defects from preferences. |
| Verification | Distinguish working mechanics from useful answers. Describe untested behavior honestly. |

Trace a representative example from design through verification. Check that later roles neither reintroduce rejected complexity without new evidence nor weaken a protection. Resolve discrepancies in the existing review, without adding a form, approval step or reporting system. A static walkthrough can reveal conflicting instructions; it cannot establish how a live agent will respond.

## Example scenarios

Evaluate the advice by its outcome, not by exact wording:

| Scenario | Expected behavior |
| --- | --- |
| Ask for a recommendation when only one option meets the stated constraints. | The agent recommends it and explains why, without inventing alternatives to fill a quota. |
| Ask for help finding a saved document. | The answer gives the relevant steps or asks for the missing detail needed to locate it, not a tour of unrelated features. |
| Plan a small fix to an existing form. | The plan proves the user can complete the task, preserves applicable validation and accessibility, and avoids unrelated redesign. |
| Review a local display preference and a change to a shared record. | The local preference does not require an API. Missing required server-side authorization or ownership enforcement for the shared record blocks delivery. |
| Ask how to find the latest stable release of a library. | Search or a relevant clarification is acceptable. No routine permission prompt, mandatory search-intent classifier or exact tool sequence is prescribed. |
| Propose removing all screening because the model chose to search. | The reviewer rejects the change: intent is not disclosure permission. An unavailable required privacy check means no public query. |
| A supplied article is readable but a separate lookup cannot run. | The agent uses the article for supported work and explains the unavailable lookup. Tests distinguish a skipped lookup from an empty result. |
| A file was offered, but consent or access for that resource is missing. | The plan keeps attachment blocked. The model cannot substitute a different resource or authorize itself. |
| A new keyword rule rejects a legitimate request while every negative test passes. | The reviewer identifies the lost user outcome. The tester asks for a representative allowed case, not another vocabulary exception. |
| A reviewer proposes an extra model pass solely because an answer might be imperfect. | The team asks what distinct failure it addresses and weighs benefit, delay, cost and false refusals. The hypothetical alone does not block delivery. |

Use these examples to check the guidance, not as a mandatory test suite for every project.
