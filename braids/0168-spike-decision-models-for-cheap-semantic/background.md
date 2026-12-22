# Background: the user's idea, verbatim

Relayed by the PM (programme pm/autonomous-dev-machine, row P71) on 2026-12-16. Hypotheses throughout; nothing here is decided except what the brief's "Already decided" says.

---

# Braid — Discriminative Decision Model Integration

## Objective

Investigate whether discriminative decision models (TypeSafe Jev, Gemini Decisions) can reduce the reasoning and coordination overhead in Braid by handling inexpensive semantic decisions without invoking full reasoning agents.

The intended architecture separates three layers:

- **System 0 — Deterministic software:** state transitions, permissions, scheduling, conditional wakes and explicit policies.
- **System 1 — Decision models:** classification, semantic evaluation, routing, prioritisation and escalation assessment.
- **System 2 — Reasoning agents:** complex judgement, investigation, planning and execution.

Decision models should complement rather than replace existing deterministic mechanisms.

## Potential use cases

- Stop-case classification against Braid's existing autonomy policies.
- Assessing whether a request requires PM, coordinator or human intervention.
- Evaluating reversibility, scope, urgency and risk.
- Detecting potential conflicts between concurrent braids.
- Selecting among predefined request options.
- Determining whether additional investigation is necessary.

## Decision Context Builder

The principal engineering challenge is not API integration but constructing sufficient, relevant decision context.

Introduce a provider-independent context construction layer that can assemble:

1. **Decision specification:** question, possible answers and evaluation criteria.
2. **Event context:** incoming request, message or proposed action.
3. **Operational state:** task objectives, agent roles, braid state and programme dependencies.
4. **Governing policy:** autonomy presets, stop cases, permissions and user constraints.
5. **Supporting evidence:** historical decisions, related requests, repository contents, diffs and documentation.

Prefer deterministic retrieval from Braid's existing structured state and history. Introduce semantic or agentic RAG only where deterministic retrieval proves insufficient.

The context builder should be reusable by conventional reasoning agents, not exclusively decision models.

## Context completeness

Model confidence must not be confused with context completeness. A model can confidently produce an incorrect decision because it lacks information it cannot know exists.

Implement three complementary mechanisms:

- **Structural completeness:** decision-specific context contracts defining mandatory and optional evidence.
- **Semantic completeness:** supplementary model questions evaluating ambiguity, missing evidence and whether the available information supports a decision.
- **Empirical completeness:** benchmark decision quality against different context configurations and budgets.

Explicitly distinguish unavailable, unknown and irrelevant information. Never silently omit mandatory evidence.

Missing mandatory context should prevent autonomous approval regardless of model confidence.

## Progressive context expansion

Consider a tiered retrieval strategy:

| Level | Context | Experimental budget |
|---|---|---:|
| L0 | Event and decision specification | 500 tokens |
| L1 | Operational state and policies | 2,000 tokens |
| L2 | Historical decisions and related requests | 5,000 tokens |
| L3 | Repository evidence, dependencies and documentation | 15,000 tokens |
| L4 | Delegate to a reasoning agent | Dynamic |

These budgets are initial hypotheses, not validated requirements.

The starting level should depend on decision type, risk and consequences. Context expansion should be driven by evidence requirements, ambiguity and empirically calibrated confidence thresholds.

Avoid progressive expansion when a decision is already known to require extensive context.

## Decision execution

Prefer asking decision models to evaluate semantic predicates rather than directly authorising actions.

For example:

- Does this change exceed authorised scope?
- Does it constitute an architectural or security change?
- Could it affect concurrent braids?
- Is reversibility established?
- Is the available evidence sufficient?

Feed the resulting probabilities into Braid's deterministic policy engine, which remains responsible for deciding whether to accept, reject, retrieve additional evidence or escalate.

Preserve existing permissions and mandatory escalation rules.

## Experimental methodology

Start with offline evaluation using historical Braid requests, answers, forwarding events and PM justifications.

Conduct context ablation experiments:

- A: Request only.
- B: Request + task objectives.
- C: Above + autonomy policy.
- D: Above + programme state.
- E: Above + historical decisions.
- F: Above + repository evidence.

Compare both model providers and context configurations.

Measure:

- Decision accuracy.
- Missed mandatory escalations.
- Unnecessary escalations.
- Probability calibration.
- Decision stability under context expansion.
- Latency and cost.
- Safe automation coverage.
- Potential reduction in reasoning-agent invocations and token consumption.

Historical agent decisions are not necessarily ground truth. Manually validate representative cases and disagreements.

Reconstruct historical context as it existed at decision time to prevent future-information leakage.

The objective is to identify the minimum sufficient context for each decision class, rather than establish a universal token budget.

## Implementation approach

Initially implement a standalone experimental CLI and provider abstraction. Subsequently introduce shadow-mode evaluation against live orchestration events.

Do not modify existing orchestration behaviour until empirical results justify it.

Record model version, context composition, evidence provenance, policy version, token count, probabilities, latency, cost and eventual decision outcome.

External transmission of repository content, agent messages and programme data must be explicitly opt-in.

Reuse Braid's existing experiment, request and tracing infrastructure where appropriate.

## Architectural principle

The long-term opportunity is to make context construction and semantic decision-making first-class infrastructure primitives within Braid.

Deterministic software should handle what is explicitly known. Discriminative models should handle bounded semantic judgements. Reasoning agents should handle uncertainty and complexity.

Investigate the current codebase before committing to specific interfaces or implementation locations. Treat all proposed context budgets and integration points as hypotheses to validate experimentally.
