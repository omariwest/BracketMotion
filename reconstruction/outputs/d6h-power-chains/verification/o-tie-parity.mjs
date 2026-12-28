// D6H: O-tie geometry is unchanged. Builds every O-tie variant (3 families x
// 2 handedness x 6 wire sizes x 6 crossing sets x 3 scales) with the D6G
// oTies.ts (commit f5e8b28) and with the working tree, and compares position,
// normal and index buffers byte for byte, plus geometry keys and crossings.
// Run from the repo root:
//   node reconstruction/outputs/d6h-power-chains/verification/o-tie-parity.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const D6G = "f5e8b28c2c26d4c535cc6fd0d433f6f8757e054a"; // the D6G base of D6H
const repo = process.cwd();
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "d6h-parity-"));
const oldFile = path.join(dir, "oTies.ts");
fs.writeFileSync(oldFile, execFileSync("git", ["show", `${D6G}:src/oTies.ts`], { cwd: repo }));
// Resolve "three" for the extracted copy through the repo's node_modules.
fs.symlinkSync(path.join(repo, "node_modules"), path.join(dir, "node_modules"), "junction");

const before = await import(pathToFileURL(oldFile).href);
const after = await import(pathToFileURL(path.join(repo, "src/oTies.ts")).href);
const { archwireSection, ARCHWIRE_SIZE_ORDER } = await import(pathToFileURL(path.join(repo, "src/archwire.ts")).href);

const REFERENCE_RADIUS = 0.147;
const crossing = (local, extra = {}) => ({ y: 0, z: -4.8, slopeY: 0, slopeZ: 0, ...local, ...extra });
const sets = (local) => ({
  seated: { plus: crossing(local), minus: crossing(local) },
  moderate: { plus: crossing(local, { y: 1.6, z: -7.1, slopeY: 0.14, slopeZ: -0.21 }), minus: crossing(local, { y: -1.0, z: -2.2, slopeY: 0.05, slopeZ: 0.2 }) },
  offset: { plus: crossing(local, { y: -3.3, z: -2.8, slopeY: -0.21, slopeZ: 0.09 }), minus: crossing(local, { y: 5.07, z: -8.99, slopeY: -0.46, slopeZ: 0.4 }) },
  facial: { plus: crossing(local, { y: 1.3, z: -10.5, slopeY: 0.1, slopeZ: -0.47 }), minus: crossing(local, { y: -1.5, z: 1.0, slopeY: -0.12, slopeZ: 0.47 }) },
  oneSided: { plus: crossing(local), minus: null },
  none: { plus: null, minus: null },
});
const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;

let compared = 0;
const failures = [];
for (const scale of [0.09, 0.1079, 0.12]) {
  for (const size of ARCHWIRE_SIZE_ORDER) {
    const localOld = before.oTieWireSection(archwireSection(size, REFERENCE_RADIUS), scale);
    const localNew = after.oTieWireSection(archwireSection(size, REFERENCE_RADIUS), scale);
    if (JSON.stringify(localOld) !== JSON.stringify(localNew)) failures.push(`wire section ${size} @${scale}`);
    for (const family of ["standard", "canine", "premolar"]) {
      for (const mirrored of [false, true]) {
        if (JSON.stringify(before.oTieCrossingPlanes(family, mirrored)) !== JSON.stringify(after.oTieCrossingPlanes(family, mirrored))) failures.push(`planes ${family} ${mirrored}`);
        for (const [name, crossings] of Object.entries(sets(localNew))) {
          const label = `${family}${mirrored ? "L" : "R"} ${size} ${name} @${scale}`;
          if (before.oTieGeometryKey(family, mirrored, crossings) !== after.oTieGeometryKey(family, mirrored, crossings)) failures.push(`${label}: key`);
          const a = before.buildOTieGeometry(family, mirrored, crossings);
          const b = after.buildOTieGeometry(family, mirrored, crossings);
          for (const attribute of ["position", "normal"]) {
            if (!same(a.getAttribute(attribute).array, b.getAttribute(attribute).array)) failures.push(`${label}: ${attribute}`);
          }
          if (!same(a.getIndex().array, b.getIndex().array)) failures.push(`${label}: index`);
          a.dispose(); b.dispose();
          compared++;
        }
      }
    }
  }
}
for (const key of ["O_TIE_COLOURS", "O_TIE_COLOUR_ORDER", "DEFAULT_O_TIE_COLOUR", "O_TIE_PATHS", "O_TIE_SECTION", "O_TIE_ANCHOR_Z", "NO_LIGATURES"]) {
  if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) failures.push(`constant ${key}`);
}
if (JSON.stringify(before.LIGATURE_FDIS) !== JSON.stringify(after.LIGATURE_FDIS) || !after.LIGATURE_FDIS) failures.push("eligible FDIs");
fs.rmSync(dir, { recursive: true, force: true });
console.log(`O-tie parity vs D6G ${D6G.slice(0, 7)}: ${compared} geometries compared byte for byte; ${failures.length} differences.`);
if (failures.length) { console.log(failures.slice(0, 20).join("\n")); process.exit(1); }
