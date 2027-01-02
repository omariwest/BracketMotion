// V1-05: putting back what the assistant changed, and nothing else. Each request
// keeps how the viewer stood before and after it. Something the clinician has
// changed since is theirs and stays.
import type { Bite } from "./biteRaisers";
import type { CameraKept } from "./ClinicalViewer";
import type { Choices, Layer } from "./assistantActions";
import type { ViewName } from "./assistantLanguage";
import type { ViewerTool } from "./ViewerPopover";
import type { HiddenPart } from "./viewerStatus";

export type ViewerMoment = Choices & {
  camera: CameraKept | null;
  view: ViewName;
  viewNonce: number; // counts the presets chosen
  bothArches: boolean;
  selected: string | null;
  tool: ViewerTool | "context" | null;
  hidden: readonly HiddenPart[];
  layers: Record<Layer, boolean>;
  bite: Bite;
};
export type Change = { before: ViewerMoment; after: ViewerMoment; moved: boolean }; // `moved`: the camera

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const NAMES = { bite: "the bite", hidden: "what is hidden", chains: "the power chains", springs: "the coil springs", elastics: "the elastics" } as const;

// Whether taking it back would change what is applied.
export const reassigned = ({ before, after }: Change) => !same([before.chains, before.springs, before.elastics], [after.chains, after.springs, after.elastics]);

// Whether there is anything left in it to take back.
export const spent = (change: Change) => !change.moved && !Object.keys(takenBack([change], change.after).put).length;

// The camera alone, to where it was before the latest change that moved it, and
// that change without its camera move. What else it did stays done. Null if no
// view of the assistant's is left to go back from. `closeUp`: what it left was one.
export function viewBefore(changes: readonly Change[], now: ViewerMoment): { put: Partial<ViewerMoment>; changes: Change[]; closeUp: boolean } | null {
  const i = changes.map(({ moved }) => moved).lastIndexOf(true);
  if (i < 0 || now.viewNonce !== changes[i].after.viewNonce) return null;
  const { camera, view, viewNonce, bothArches } = changes[i].before;
  return { put: { camera, view, viewNonce, bothArches }, closeUp: Boolean(changes[i].after.camera?.saved), changes: changes.map((change, k) => (k === i ? { ...change, moved: false } : change)) };
}

// What to put back for these changes, the latest first, and what was left.
export function takenBack(changes: readonly Change[], now: ViewerMoment): { put: Partial<ViewerMoment>; left: string[] } {
  const put: Partial<ViewerMoment> = {};
  const left = new Set<string>();
  let state = now;
  for (const { before, after, moved } of changes) {
    const back: Partial<ViewerMoment> = {};
    if (moved) {
      // Turning the model by hand still leads back, as the viewer's own Back
      // does. A preset chosen since is a new view, not one to leave.
      if (state.viewNonce === after.viewNonce) Object.assign(back, { camera: before.camera, view: before.view, viewNonce: before.viewNonce, bothArches: before.bothArches });
      else left.add("the view");
    }
    for (const what of ["selected", "tool", "hidden", "bite", "chains", "springs", "elastics"] as const) {
      if (same(before[what], after[what])) continue;
      if (same(state[what], after[what])) Object.assign(back, { [what]: before[what] });
      else if (what in NAMES) left.add(NAMES[what as keyof typeof NAMES]);
    }
    const layers = { ...state.layers };
    for (const layer of Object.keys(layers) as Layer[]) {
      if (before.layers[layer] === after.layers[layer]) continue;
      if (state.layers[layer] === after.layers[layer]) layers[layer] = before.layers[layer];
    }
    if (!same(layers, state.layers)) back.layers = layers;
    state = { ...state, ...back };
    Object.assign(put, back);
  }
  return { put, left: [...left] };
}
