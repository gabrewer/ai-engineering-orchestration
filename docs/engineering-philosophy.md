# Engineering Philosophy: Ship, Learn, Improve

**The standard is meaningful improvement, not perfection.** Deliver the requested feature, meet its acceptance criteria, and leave the affected workflow better than it was. Compare the result with what users can do today, not with an imagined ideal system.

Shipping gives us a chance to learn what customers actually need. Keep the implementation simple enough to change when they tell us.

## Core principles

### 1. Overengineering is a quality defect

Challenge unnecessary complexity as seriously as missing functionality. For each proposed layer, dependency, restriction, or safeguard, ask: **What would stop working or become unsafe if we left this out?** If the answer is unclear, prefer the simpler design.

### 2. Solve real problems

Build for established requirements, observed problems, and credible risks. Being able to imagine a failure does not establish a requirement to prevent it. Conversely, a clear failure path with serious consequences deserves attention before a customer experiences it.

### 3. Prefer simplicity

Reuse existing components, libraries, and infrastructure when they meet the need. Favor straightforward code that another engineer can read, test, and modify. Avoid replacing working systems to accommodate a small change.

### 4. Design for evolution

Prefer compatible additions and reversible decisions. Avoid making every client change at once when an optional field would do. Keep open-ended product values flexible; today's dropdown choices are not necessarily tomorrow's API contract. Enforce closed sets where the domain, authorization rules, or an external contract actually requires them.

### 5. Match protections to actual risk

Preserve existing safeguards and meet established requirements. Before adding a control, identify the data or action at risk, the trust boundary, what already protects it, and the risk that remains. Weigh the additional protection against maintenance, delay, and legitimate use it could prevent.

For example, before adding application-level encryption between services, check what the deployed transport already protects and what threat another layer would address. The label “internal” alone proves neither safety nor the need for another control.

### 6. Treat best practices as guidance

Evaluate a recommendation in the context of the application, deployment environment, users, and business. An industry convention alone is not a requirement. A pattern that solves a problem at another company's scale may introduce more failure modes than it removes here.

### 7. Test what matters

Prove the primary user outcome first. Then test consequential failures and regressions at the boundaries where they can occur. Assert observable behavior rather than incidental implementation choices. When tightening validation, show both that an invalid request is rejected and that a legitimate one still succeeds.

### 8. Make blockers earn their severity

A blocker should explain **what can go wrong, how it can happen, what evidence supports it, and which requirement or material risk is at stake**. Code inspection, a realistic reproduction, or operational evidence can establish a credible failure path. A test with invented assumptions proves only what happens under those assumptions.

- **Defect:** The behavior violates a requirement or creates a credible failure. Assess severity by its consequence.
- **Improvement:** The feature works, but another approach could make it better. Explain the benefit without making it a release condition.
- **Speculation:** The concern depends on unproven assumptions. State them if useful; don't turn them into mandatory work.

Apply this distinction to complexity, too. A restriction that breaks an existing supported client is a defect. A reviewer preferring a shorter implementation is not, by itself, a reason to delay delivery.

### 9. Respect the cost of delay

Missing a sales window, postponing customer feedback, and spending the next iteration repairing brittle code all have costs. Compare the cost of acting now with the cost of waiting. When a decision is reversible and more information will soon be available, deliver the useful part now and let evidence guide the next change.

## Apply the philosophy at every stage

| Stage | Guiding question |
| --- | --- |
| Discovery | What do we need to learn from real users? |
| Requirements | What is the smallest outcome that delivers meaningful value? |
| Design | How can users accomplish the task more easily than they can today? |
| Audit | What already works, and what gap remains? |
| Planning | What must ship together, and what can wait for feedback? |
| Architecture | Which existing patterns meet the requirements and keep future changes affordable? |
| Implementation | What is the simplest correct solution? |
| Adversarial testing | What realistic failure could cause meaningful harm? |
| Review | What is missing, and what adds cost or restrictions without a clear benefit? |
| Testing | Can users achieve the promised result without consequential regressions? |
| Delivery | What can customers verify now, and what should we learn from them next? |

## Workflow and accountability

Use these questions within the existing workflow, not as a new checklist or a reason to bypass a quality gate. **Skipping a required step requires explicit human approval.** Urgency is not approval.

Report actual results, failures, and gaps honestly. Never present an unrun check as passing. Respect human decisions and reopen a settled concern only when materially new evidence changes the assessment.

**Ship useful software. Keep it simple. Learn from customers. Improve continuously.**
