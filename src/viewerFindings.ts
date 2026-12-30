import { Matrix4 } from "three";
import { BITE_TOUCH, CROWN_LIMIT, deepestInside, type Bite, type BiteContact, type BiteReport, type BiteTooth } from "./biteRaisers";
import { coilSpringFitKey, coilSpringPairLabel, COIL_SPRING_ARCHES, type CoilSpringAssignments } from "./coilSprings";
import {
  ELASTIC_CLASS_LABEL, ELASTIC_SIDES, elasticAvailability, elasticEndsLabel, elasticFitKey,
  type ElasticFitReport, type InterarchElasticAssignments,
} from "./interarchElastics";
import { POWER_CHAIN_ARCHES, chainIntervalKey, chainIntervals, powerChainRange, type PowerChainAssignments } from "./powerChains";
import { spanAvailability, type Availability, type SpanReport } from "./viewerStatus";

// V1-04: the bite check compares the two arches; this looks at neighbours in
// one arch, for the teeth as they stand. The bite check itself is unchanged.
export type ViewerFindings = BiteReport & { neighbours?: BiteContact[] }; // absent while they are still being compared

const scaleOf = (matrix: Matrix4) => Math.hypot(matrix.elements[0], matrix.elements[1], matrix.elements[2]);
const nextTo = (a: string, b: string) => (a[0] === b[0] ? Math.abs(Number(a) - Number(b)) === 1
  : a[1] === "1" && b[1] === "1" && (a[0] < "3") === (b[0] < "3"));

// Neighbouring crowns inside each other, deepest first. In small steps, as
// `checkBite`. A crown keeps its place in its arch in either bite.
export function* neighbourOverlaps(teeth: readonly BiteTooth[]): Generator<void, BiteContact[]> {
  const found: BiteContact[] = [];
  const toCrown = new Matrix4();
  for (let i = 0; i < teeth.length; i++) {
    for (let k = i + 1; k < teeth.length; k++) {
      const [a, b] = [teeth[i], teeth[k]];
      if (!nextTo(a.fdi, b.fdi)) continue;
      toCrown.copy(a.crownToArch).invert().multiply(b.crownToArch);
      let depth = deepestInside(b.crownPoints, toCrown, a.crown) * scaleOf(a.crownToArch);
      yield;
      toCrown.invert();
      depth = Math.max(depth, deepestInside(a.crownPoints, toCrown, b.crown) * scaleOf(b.crownToArch));
      if (depth > BITE_TOUCH) found.push(a.fdi < b.fdi ? { fdi: a.fdi, against: b.fdi, depth } : { fdi: b.fdi, against: a.fdi, depth });
      yield;
    }
  }
  return found.sort((a, b) => b.depth - a.depth);
}

// Crowns normally touch where they meet, and the model's facets are not exact
// there: only what is deeper than the viewer's own limit is called an overlap.
export const overlapping = <T extends { depth: number }>(contacts: readonly T[]) => contacts.filter(({ depth }) => depth > CROWN_LIMIT);
export const borderline = <T extends { depth: number }>(contacts: readonly T[]) => contacts.filter(({ depth }) => depth <= CROWN_LIMIT);
// Second molars appear in the chewing-surface photographs only (V1-03), so
// nothing in the photographs supports how an upper and a lower one meet.
export const withoutPhotoSupport = (contacts: readonly BiteContact[]) =>
  contacts.filter(({ fdi, against }) => fdi[1] === "7" || against[1] === "7");

export const samePair = (a: BiteContact, b: BiteContact) => a.fdi === b.fdi && a.against === b.against;

// The same findings read from one tooth, for the inspector of that tooth.
export function toothFindings(fdi: string, report: ViewerFindings, bite: Bite): string[] {
  const found = bite === "raised" && "findings" in report.raised ? report.raised.findings : report.original;
  const other = (item: BiteContact) => (item.fdi === fdi ? item.against : item.against === fdi ? item.fdi : null);
  const each = (contacts: readonly BiteContact[], say: (against: string) => string) =>
    overlapping(contacts).flatMap((item) => other(item) ?? []).map(say);
  return [
    ...found.attachments.filter((item) => item.fdi === fdi).map(({ against }) => `Attachment inside opposing tooth ${against}`),
    ...found.attachments.filter((item) => item.against === fdi).map((item) => `Attachment of opposing tooth ${item.fdi} inside this crown`),
    ...found.sameArch.filter((item) => item.against === fdi).map(({ span }) => `Wire ${span} runs through this crown`),
    ...found.wires.filter((item) => item.against === fdi).map(({ span }) => `Opposing wire ${span} runs into this crown`),
    ...each(report.neighbours ?? [], (against) => `Crown overlaps its neighbour ${against}`),
    ...each(found.crowns, (against) => `Crown overlaps opposing tooth ${against}`),
  ];
}

// The applied choices that the teeth as they stand do not let the viewer draw,
// or that ask for a look first, in the words their own controls use.
export type ChoiceFinding = { name: string; found: Availability };
export function choiceFindings({ powerChains, coilSprings, elastics, spanFit, elasticFit, bracketed, present, bite }: {
  powerChains: PowerChainAssignments;
  coilSprings: CoilSpringAssignments;
  elastics: InterarchElasticAssignments;
  spanFit: SpanReport;
  elasticFit: ElasticFitReport;
  bracketed: readonly string[];
  present: readonly string[];
  bite: Bite;
}): ChoiceFinding[] {
  const all: Array<{ name: string; found: Availability | null }> = [];
  for (const arch of POWER_CHAIN_ARCHES) {
    const chain = powerChains[arch];
    const range = chain && powerChainRange(arch, chain.start, chain.end, bracketed);
    if (!range?.ok) continue;
    all.push({
      name: `Power chain ${range.teeth[0]}–${range.teeth[range.teeth.length - 1]}`,
      found: spanAvailability("chain", chainIntervals(range.teeth).map(({ start, end }) => spanFit[chainIntervalKey(arch, start, end)]), bite),
    });
  }
  for (const arch of COIL_SPRING_ARCHES) {
    const spring = coilSprings[arch];
    if (spring) all.push({ name: `Coil spring ${coilSpringPairLabel(spring)}`, found: spanAvailability("spring", [spanFit[coilSpringFitKey(arch, spring)]], bite) });
  }
  for (const side of ELASTIC_SIDES) {
    const elastic = elastics[side];
    if (elastic) all.push({ name: `${ELASTIC_CLASS_LABEL[elastic]} elastic ${elasticEndsLabel(side, elastic)}`, found: elasticAvailability(side, elastic, present, elasticFit[elasticFitKey(side, elastic)]) });
  }
  return all.filter((item): item is ChoiceFinding => Boolean(item.found?.reason));
}
