// What the viewer is showing now. A choice outside it is kept, not drawn.
export type ViewerShown = {
  brackets: boolean;
  wire: boolean;
  isolated: "upper" | "lower" | null; // the one arch in view, if only one is
  loaded: boolean; // the approved appliances have arrived
};

// Why something carried by one arch (or, without `arch`, by both) is out of
// view now, or null. It ends with the current view or layer choice and never
// says anything about the arrangement itself.
export function outOfView(
  shown: ViewerShown,
  { arch, brackets = true, wire = false }: { arch?: "upper" | "lower"; brackets?: boolean; wire?: boolean },
): string | null {
  if (!shown.loaded) return "the brackets and wires have not loaded";
  if (brackets && !shown.brackets) return "brackets are hidden";
  if (wire && !shown.wire) return "the wire is hidden";
  if (shown.isolated && shown.isolated !== arch) return `only the ${shown.isolated} arch is in view`;
  return null;
}