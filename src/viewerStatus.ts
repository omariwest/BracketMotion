import { CROWN_LIMIT, type Bite, type PartFindings } from "./biteRaisers";

// V1-04: what the clinician can take off the model for a comparison, and put
// back, without changing the choice.
export type HideableAppliance = "ligatures" | "chain" | "spring" | "elastics";
// V1-05: all of a kind or, for one place, what one arch or patient side carries.
export type HiddenPart = HideableAppliance
  | `${Exclude<HideableAppliance, "elastics">}:${"upper" | "lower"}` | `elastics:${"right" | "left"}`;
const HIDDEN_PLACES: Record<HideableAppliance, readonly HiddenPart[]> = {
  ligatures: ["ligatures:upper", "ligatures:lower"], chain: ["chain:upper", "chain:lower"],
  spring: ["spring:upper", "spring:lower"], elastics: ["elastics:right", "elastics:left"],
};
// The kinds hidden at one place or, without one, everywhere.
export const hiddenAt = (hidden: readonly HiddenPart[], place?: "upper" | "lower" | "right" | "left"): HideableAppliance[] =>
  (Object.keys(HIDDEN_PLACES) as HideableAppliance[]).filter((part) => hidden.includes(part) ||
    (place ? (hidden as readonly string[]).includes(`${part}:${place}`) : HIDDEN_PLACES[part].every((item) => hidden.includes(item))));

// What the viewer is showing now. A choice outside it is kept, not drawn.
export type ViewerShown = {
  brackets: boolean;
  wire: boolean;
  isolated: "upper" | "lower" | null; // the one arch in view, if only one is
  loaded: boolean; // the approved appliances have arrived
  hidden?: readonly HiddenPart[]; // taken off for a comparison
};

// Why something carried by one arch (or, without `arch`, by both) is out of
// view now, or null. It ends with the current view or layer choice and never
// says anything about the arrangement itself.
export function outOfView(
  shown: ViewerShown,
  { arch, side, brackets = true, wire = false, part }: {
    arch?: "upper" | "lower"; side?: "right" | "left"; brackets?: boolean; wire?: boolean; part?: HideableAppliance;
  },
): string | null {
  if (!shown.loaded) return "the brackets and wires have not loaded";
  if (part && hiddenAt(shown.hidden ?? [], side ?? arch).includes(part)) return "hidden for comparison";
  if (brackets && !shown.brackets) return "brackets are hidden";
  if (wire && !shown.wire) return "the wire is hidden";
  if (shown.isolated && shown.isolated !== arch) return `only the ${shown.isolated} arch is in view`;
  return null;
}

// V1-02: whether the viewer can draw a choice in the arrangement as it stands.
// It says what the checks found and nothing about suitability.
//   available    drawn as usual
//   review       drawn, with something to look at first
//   unavailable  not drawn: something is confirmed to stand in the way
// Out of view (above) and not yet checked are neither: `null`, or `checking`
// beside what was found last, which decides nothing new until it is confirmed.
export type Availability = {
  state: "available" | "review" | "unavailable";
  reason: string | null; // one or two short sentences
  teeth: readonly string[]; // worth inspecting, the first one first
  compare?: true; // it lies between the arches: the other bite may differ
  checking?: true;
};

// A new choice is applied only on a current answer.
export const canApply = (found: Availability | null) => Boolean(found && !found.checking && found.state !== "unavailable");

// Added where a choice is refused for the sake of another that is itself kept
// but not drawn, so that nothing out of sight seems to stand in the way.
export const KEPT_NOT_SHOWN = " It is kept but not shown now. Remove it to use this stretch.";

// What the scene found for one spring or one interval of a chain.
export type SpanFinding = PartFindings & {
  room: boolean; // the attachments leave room for it
  checking?: true;
};
export type SpanReport = Readonly<Record<string, SpanFinding>>; // by the key of its subject

// Whether a spring or an interval may be drawn at all: looked at, with room, and
// not run into its own arch.
export const spanClear = (finding: SpanFinding | undefined) =>
  Boolean(finding?.room && !finding.own.some(({ depth }) => depth > CROWN_LIMIT));

const listed = (items: readonly string[]) =>
  (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const teethNamed = (fdis: readonly string[]) => `${fdis.length === 1 ? "tooth" : "teeth"} ${listed(fdis)}`;
const unique = (items: readonly string[]) => [...new Set(items)];

// One answer for a spring, or for a chain over all its intervals: a chain is
// drawn whole or not at all. Null until every part has been looked at.
export function spanAvailability(what: "spring" | "chain", findings: ReadonlyArray<SpanFinding | undefined>, bite: Bite): Availability | null {
  const known = findings.filter((finding) => finding !== undefined);
  if (!known.length || known.length < findings.length) return null;
  const checking = known.some((finding) => finding.checking) ? { checking: true as const } : {};
  if (known.some((finding) => !finding.room)) {
    return { state: "unavailable", reason: "Too little room between the attachments.", teeth: [], ...checking };
  }
  const own = known.flatMap((finding) => finding.own).sort((a, b) => b.depth - a.depth);
  if (own.length && own[0].depth > CROWN_LIMIT) {
    const { at, against, depth } = own[0];
    return {
      state: "unavailable",
      reason: `The ${what} ${at.includes("–") ? "between" : "at"} ${at.replace("–", " and ")} would run ${depth.toFixed(2)} model units into tooth ${against} of the same arch. Opening the bite does not change this.`,
      teeth: unique(own.filter((contact) => contact.depth > CROWN_LIMIT).map((contact) => contact.against)),
      ...checking,
    };
  }
  const reasons: string[] = [];
  const teeth: string[] = [];
  if (own.length) {
    reasons.push(`Touches ${teethNamed(unique(own.map((contact) => contact.against)))} of the same arch by up to ${own[0].depth.toFixed(2)} model units, too little to confirm.`);
    teeth.push(...own.map((contact) => contact.against));
  }
  const [met, before] = [bite, "original" as const].map((key) => unique(known.flatMap((finding) => finding[key])).sort());
  if (met.length) {
    reasons.push(bite === "raised" ? `Still meets opposing ${teethNamed(met)} in this preview.`
      : `Meets opposing ${teethNamed(met)} in this bite, which is unverified.`);
  } else if (before.length) reasons.push(`Clear in this preview. Meets opposing ${teethNamed(before)} in the original bite.`);
  const across = met.length ? met : before;
  return {
    state: own.length || met.length ? "review" : "available",
    reason: reasons.join(" ") || null,
    teeth: unique([...teeth, ...across]),
    ...(across.length ? { compare: true as const } : {}),
    ...checking,
  };
}
