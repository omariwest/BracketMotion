# BracketMotion frozen assets

This directory contains only the canonical appliance inputs required by the active BracketMotion viewer and its regression checks.

Historical iterations, rejected Blender revisions, proof screenshots and diagnostics are preserved on:

`bracketmotion-archive-v135`

## Canonical families

- `standard-twin/` — founder-approved D2R2 source and standard GLB.
- `canine/` — founder-approved D2R3A-R7 handed family.
- `premolar/` — founder-approved D2R3B-R1 handed family.
- `molar/` — D4A approved source plus final D4B handed molar tubes.
- `placement/` — accepted D5C representative placement verification used by the viewer.

The served web GLBs remain under `public/appliances/`. `scripts/validate-v1.mjs` verifies those served files byte-for-byte against the frozen GLBs here.

Do not add experimental geometry to this directory. New experiments belong outside the active frozen set until founder approval.
