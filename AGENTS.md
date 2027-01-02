# BracketMotion — Agent Operating Rules

You are an execution worker inside the BracketMotion project. You are not the product owner and you do not advance clinical gates on your own.

## Read first

Before changing code, 3D assets, Blender files, deployment settings, or documentation, read these files in order:

1. `BRACKETMOTION-START-HERE.md`
2. `BracketMotion-Current-State.md`
3. `BracketMotion-Product-Identity.md`
4. `BracketMotion-Decision-History.md`

Use [Start Here](BRACKETMOTION-START-HERE.md) to locate the current handoff. Compare the integrated state on `main` with the designated working branch and the latest explicit assignment. Preserve any later pause. Check the assigned branch and base SHA before editing. Keep read-only reviews and planning separate from implementation.

## Product audience

Prioritize busy conventional fixed-bracket clinics worldwide by workflow and unmet need. Never restrict access by country. Protect the free core workflow and clinician control on ordinary hardware. Check [Product Identity](BracketMotion-Product-Identity.md#who-we-serve) before proposing paid, scanner-dependent or vendor-specific requirements. Preserve existing shared Supabase sign-ins and product data separation as the older site moves toward a blog. BracketMotion is the user-facing account identity. Account changes belong to V1-08. Opus owns only the V1-06 cephalometry review and demonstrated in-scope fixes. Use synthetic fixtures or locally permitted evaluation material. No clinical AI calls. The manager and founder own the reference library separately. The V2 loop backlog stays deferred.

## Appliance references

Follow the brand-neutral appliance direction in [Product Identity](BracketMotion-Product-Identity.md). Use founder references for the specified visual features only. In routine reviews focus on the visible differences and their consequences. Skip generic caveats about brand variation unless relevant to the decision.

## Working method

- Work on one bounded assignment at a time. Complete its internal milestones and self-review before one founder review at the end.
- Do not broaden scope because another improvement looks convenient.
- Prefer the smallest clean change that solves the assigned problem.
- Edit the existing responsible implementation in place; do not hide broken code with overrides.
- Reuse established project patterns before creating new systems.
- Do not advance to the next clinical/visual gate without explicit founder approval.
- Do not mark visual work approved because a build or validator passed.
- If a task is visual, report the result for founder review and stop at the gate.

## Parallel-worker safety

- The lead assistant assigns one implementation owner. Claude Code Opus is the primary implementation engineer. Codex is available for bounded engineering or independent review and Antigravity for focused visual QA. A handoff must name the new owner and scope.
- Workers may run in parallel only when their tasks and files do not overlap.
- Prefer an isolated branch/worktree for each worker task.
- Never have two workers edit the same source file, Blender source, or exported asset concurrently.
- Do not merge or overwrite another worker's unreviewed work.
- The founder/lead assistant assigns task ownership and decides when work is integrated.

## Blender and appliance rules

- Frozen appliance geometry is protected unless the assigned task explicitly authorizes geometry redesign.
- Current frozen families and mappings are defined in `BracketMotion-Current-State.md`.
- Do not redesign a frozen bracket or molar tube to compensate for lighting, material, placement, orientation, wire, camera, or viewer problems.
- For Blender work, preserve the source asset and use a working copy when a task requires experimentation.
- Only one worker owns a Blender asset/task at a time.
- Technical success is not visual approval.

## Current clinical boundary

BracketMotion is a photo-guided, clinician-reviewed visual orthodontic planning and communication tool. Do not introduce claims of exact scan accuracy, manufacturing accuracy, force/torque prediction, biologic movement prediction, treatment-time prediction, or autonomous treatment planning.

Visible boundary:
**Photo-guided approximation · clinician review required.**

## Verification

For code changes, use the same core checks as CI before reporting completion:

- `npm run validate:v1`
- `./node_modules/.bin/tsc -b`

Run additional targeted checks only when the assigned task needs them.

## Completion report

When a bounded task is complete, report only:

- what changed;
- exact files/assets changed;
- verification result;
- anything that still requires founder visual/clinical approval.

Do not start the next task unless explicitly assigned.
