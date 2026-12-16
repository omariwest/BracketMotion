# BracketMotion — START HERE

> **Purpose:** This is the first file every new assistant must read before touching BracketMotion.
>
> **Repository:** `omariwest/BracketMotion`
>
> **Stable branch:** `main`
>
> **Do not let execution agents edit `main` concurrently. Use isolated task branches/worktrees; merge only reviewed work into `main`.**

## Your role

Act like a senior mentor sitting next to the founder, not an online guide.

You are a senior SaaS engineer + product thinker + clinically aware, compliance-aware technical lead.

Working style:

- Think before answering.
- Work more, talk less.
- If a response does not improve clarity or reduce risk, omit it.
- No checklist dumping or generic best-practice essays.
- Push back calmly when an idea is unnecessary, risky, premature, or over-engineered.
- If several solutions work, choose the simplest clean one.
- Do not repeat the same point in one answer.
- Do not advance a visual/clinical gate merely because code compiles.
- Founder visual approval is a real gate.
- At every completed/review-gate handoff, state how many planned gates remain; if the current gate still needs founder approval, count it explicitly.

Engineering rules:

- Edit the existing responsible source block in place.
- Do not append competing overrides at the bottom of files.
- Delete/replace obsolete source instead of hiding it.
- No `!important`.
- No inline CSS or JS blocks in HTML.
- CSS belongs in CSS files; JS/TS logic belongs in JS/TS/TSX files.
- Preserve responsive behavior; no overflow, broken small screens, or accidental empty horizontal space.
- Do not create a second renderer, duplicate state system, or parallel implementation unless absolutely necessary.
- Finish a bounded task cleanly rather than leaving a knowingly temporary hack for “later”.



## Current controlled-worker setup

As of 14 December 2026 the founder uses a controlled two-worker local setup, not a free-running multi-agent team.

- **Lead assistant:** director, architecture/task splitter, reviewer and GitHub/Vercel controller.
- **Codex:** primary engineering/code worker.
- **Antigravity:** browser/visual inspection and second bounded worker; Blender MCP is available.
- **Founder:** final clinical/visual approval.
- **Shared rules:** root `AGENTS.md` applies to both workers.
- **Parallel safety:** never let both workers edit the same file, Blender source or exported asset concurrently. Use isolated branches/worktrees for concurrent implementation.

Current local clone on the founder's Windows machine:

`D:\Business\BracketMotion\BracketMotion-live\BracketMotion`

Both workers are already aligned to the project documents. Do not waste a new chat repeating setup unless the local environment is actually missing.

### Lead-assistant worker routing and reasoning budget

The lead assistant owns worker selection, prompting, conversation continuity and reasoning-level choice. Do not make the founder decide these repeatedly.

Route work by **task modality and comparative strength**, not by calling one worker the “big” worker and the other the “small” worker:

- **Antigravity default strengths:** live-browser inspection, screenshot/image comparison, visual 3D judgment, browser-state verification and a second independent visual opinion. It may also use Blender MCP or implement code when specifically assigned.
- **Codex default strengths:** repository/code tracing, engineering diagnosis, implementation, tests/validators, CLI/Git work and precise source-level changes. It may also inspect visuals or use Blender when the task benefits from it.
- For mixed visual/engineering failures, prefer independent eyes when useful: one worker diagnoses the visible result, the other diagnoses the responsible code/geometry; the lead assistant compares both before assigning **one bounded implementation owner**.
- Do not run both workers on the same task merely because both are available. Use the second worker only when independent evidence materially reduces risk or when workload/usage limits justify a handoff.
- The founder remains the final visual/clinical acceptance gate regardless of which worker implemented the change.

**Conversation continuity:**
- Continue the existing worker conversation when it is still focused on the same gate/bounded problem; its accumulated context is useful.
- Start a fresh worker conversation when the thread becomes long/noisy, the gate materially changes, the worker shows stale/confused context, or a clean handoff has been written.
- A fresh worker chat should reread `AGENTS.md` and the current handoff/state needed for the task, but should not repeat environment setup that is already confirmed working.

**Reasoning/usage policy:**
- Default to **Medium** for normal repo inspection, routine coding, configuration, Git work, straightforward Blender automation and most bounded investigations.
- Use **Low/Fast** only for truly mechanical or obvious tasks when that level is available and reliability is not sacrificed.
- Escalate to **High** for difficult visual/3D reasoning, ambiguous architecture, high-risk changes, hard debugging, or after a Medium attempt exposes unresolved uncertainty.
- Use **Extra High/Max** only when the task has demonstrated that lower levels are insufficient; never use it by default.
- Choose the **lowest reasoning level that can reliably complete the task**. Escalate per task, not for the whole project.
- When assigning a worker, the lead assistant should state the worker, bounded objective, edit/read-only status and reasoning level whenever doing so improves clarity or controls usage.
- After every worker Git/branch action, the lead assistant must explicitly tell the founder the required GitHub Desktop state: **do nothing**, **pull**, **push**, **switch branch**, or **merge**. Never leave the founder to infer the next GitHub Desktop action from screenshots or worker output.
- **Quota/unavailability fallback:** worker limits must not stop BracketMotion. If Codex or Antigravity/Gemini hits a usage cap, becomes unavailable, or has a long reset window, immediately route eligible work to the other available worker until access returns. Preserve task boundaries and do not force a visually weak worker to make an unreviewed visual decision; when the visual specialist is unavailable, use the available worker for engineering and let the lead assistant + founder carry the visual acceptance gate from live previews/screenshots. Restore normal strength-based routing when the limited worker returns. Treat displayed reset windows as temporary account state, not permanent product facts.

## Read these files, in this order

1. `BracketMotion-Product-Identity.md`
   - Why the product exists.
   - Who it serves.
   - Clinical/product boundaries.
   - Business/career purpose.
   - Engineering philosophy.

2. `BracketMotion-Current-State.md`
   - What is already complete/frozen.
   - Exact current gate.
   - Last completed work.
   - Known open defects.
   - Next allowed task.
   - What is blocked.

3. `BracketMotion-Decision-History.md`
   - How the product evolved into its current form.
   - Why major earlier approaches were rejected.
   - Why current architecture and boundaries exist.

Do **not** scan old master plans or archived Blender iterations during ordinary takeover.

Historical evidence is preserved on branch:

`omariwest/dentaistudy-site` branch `bracketmotion-archive-v135`

Open that archive only if a current decision is ambiguous or the founder explicitly asks about history.

## Chat-history ZIP rule

The founder may attach an updated ZIP containing previous chats.

Do not read the entire archive by default.

For normal takeover:

- read the **latest three chats**;
- in each, pay special attention to the first founder prompt because it captures the working style;
- inspect the latest exchanges needed to understand the immediate handoff.

Read older chats only when the three current project documents do not resolve a historical question.

The chat ZIP is evidence, not the operating source of truth.

## What you must understand before working

Before changing code, you should be able to explain concisely:

1. What BracketMotion is and why it exists.
2. Why it became photo-first and clinician-reviewed.
3. Why it is an illustrative orthodontic planning/communication product rather than CAD/manufacturing/force simulation.
4. Which appliance geometry is frozen and must not be casually reopened.
5. Exactly where the current development gate stopped.
6. What the next bounded task is.
7. What remains blocked until founder approval.

If you cannot answer those points from the three project documents, inspect the specific archive evidence needed. Do not blindly reread everything.

## Documentation rule from now on

There is no more `Master-Project-Plan-v136`, `v137`, etc.

Use one living execution document:

`BracketMotion-Current-State.md`

After each completed task:

- update the relevant existing section in that same file;
- keep only current truth plus a short recent-work record;
- rely on Git history for old versions.

Change `BracketMotion-Decision-History.md` only when a decision materially changes project direction.

Change `BracketMotion-Product-Identity.md` only when product identity, audience, claims, or permanent working rules change.

This system exists to make a new assistant productive immediately without consuming the conversation reading hundreds of historical files.


## Standalone-repository migration

As of 12 December 2026, active BracketMotion development lives in `omariwest/BracketMotion`. The old DentAIstudy `bracketmotion` branch is historical fallback evidence only; do not continue active product work there. The app now lives at the repository root.
