import { mesh, FILES } from "./glb.mjs";
for (const f of [FILES.canineR, FILES.canineL]) {
  const m = mesh(f);
  const pts = [[14.31,-0.84,-3.34],[16.05,0.48,-2.95],[16.05,0.15,-2.96],[-14.31,-0.84,-3.34],[-16.05,0.48,-2.95]];
  console.log(f, "box x", m.box.min.x.toFixed(2), m.box.max.x.toFixed(2), pts.map((p) => `${p.join(",")}:${m.inside(...p) ? "INSIDE" : "outside"}`).join("  "));
}
