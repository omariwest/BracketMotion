// Parity (3 skewed rays) for tie vertices whose closest-face sign says "inside" a nearby closed mesh.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
const T = await import(pathToFileURL((process.env.BM_REPO || ".") + "/node_modules/three/build/three.module.js").href);
const [file, fdi, kind] = process.argv.slice(2);
const d = JSON.parse(fs.readFileSync(file, "utf8")); const t = d.ties.find((x) => x.fdi === fdi);
const n = t.near.find((x) => kind === "own" ? x.own : x.kind === kind);
const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(n.tris, 3));
const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide }));
const dirs = [[0.0137, 0.9993, 0.0311], [0.577, -0.577, 0.577], [-0.31, 0.12, -0.94]].map((v) => new T.Vector3(...v).normalize());
const ray = new T.Raycaster(); let inside = 0, disagree = 0;
for (let i = 0; i < t.verts.length; i += 3) {
  const p = new T.Vector3(t.verts[i], t.verts[i+1], t.verts[i+2]); const votes = dirs.map((dd) => { ray.set(p, dd); const h = ray.intersectObject(mesh); const u = []; h.forEach((x) => { if (!u.length || x.distance - u[u.length-1] > 1e-7) u.push(x.distance); }); return u.length % 2; });
  const v = votes.reduce((a, b) => a + b, 0); if (v >= 2) inside++; if (v === 1 || v === 2) disagree++;
}
console.log(`${fdi} vs ${n.id}: parity-inside ${inside} / ${t.verts.length / 3} (ray disagreements ${disagree}; ${n.tris.length / 9} tris, clipped to the tie box so parity is indicative)`);
