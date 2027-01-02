// V1-05: the words the assistant knows, by what they mean. Phrases are matched
// longest first. Nothing here names a tooth, a case or a finding.
import type { OTieColour } from "./oTies";

export type Concept =
  // things to do
  | "focus" | "select" | "show" | "hide" | "off" | "away" | "back" | "only" | "remove" | "keep" | "preview" | "apply" | "change"
  | "why" | "check" | "findings" | "compare" | "raise" | "original" | "differs"
  | "inway" | "undo" | "approve" | "yes" | "decline" | "no" | "close" | "open" | "settings" | "zoomout" | "help" | "whatif"
  // what the viewer does not do
  | "move" | "turn" | "treatment" | "loops" | "record" | "foreign"
  // what it is about
  | "chain" | "spring" | "elastics" | "ligatures" | "gingiva" | "brackets" | "archwire" | "all" | "teeth" | "bite" | "arch" | "view" | "tooth" | "attachment"
  // which
  | "upper" | "lower" | "right" | "left" | "sides" | "other" | "same" | "that" | "here" | "both" | "again" | "temporary"
  | "front" | "occlusal" | "from" | "to" | "between" | "and" | "without" | "except" | "not" | "the" | "a" | "can" | "last"
  | "central" | "lateral" | "incisor" | "canine" | "premolar" | "molar" | "frontteeth" | "first" | "second" | "third";

const PHRASES: Record<Concept, string> = {
  focus: "let me have a look at|let me have a closer look at|in close|go in close|get in close|up close|study|blow up|let's have a look at|let's have a look|let's have a closer look at|pull up|fill the screen with|fill the view with|bigger|larger|enlarge|magnify|let me check|check out|check on|into focus|in focus|focus|focus in|focus on|focusing|zoom|zoom in|zoom into|zoom to|zooming|zoom on|closer|closer to|nearer|nearer to|close up|closeup|close-up|look at|looking at|a look at|look closely at|get in tight on|go to|go in on|move to|move in on|move closer|jump to|take me to|bring up|navigate to|center|center on|centre|centre on|inspect|inspecting|examine|highlight|find|locate|make out|better look|a better look at|better look at|closer look|closer look at|a closer look at|zero in|zero in on|get me to|get me there|get me closer to|bring me to|walk me to|eyes on|where is|where's|where are|point to|point out|home in on",
  select: "select|pick|choose|selecting|pick out",
  show: "let me have a look|where did|appear|appears|come back|comes back|shown|displayed|show|show me|showing|see|seeing|display|displaying|view|reveal|unhide|bring back|turn on|switch on|turn back on|switch back on|put on show|look|have a look|visible|make visible|give me|reinstate|want to see|like to see|want to look at|see the|let me see|let's see|visible again|reappear|uncover",
  hide: "suppress|clutter|cluttering|cluttering up|cluttering the view|hide|hiding|hide away|conceal|turn off|switch off|toggle off|get rid of|clear away|lose|fade|fade out|drop|blank|blank out|get out of the way|out of the way|invisible|dim|strip|strip away|ditch|out of sight|out of view|out of the picture|rather not have|rather not see|not have|distracting|bothering|annoying|in my way|disappear|vanish|unclutter|clear the|clear out|kill|no more|no longer|any more|can go",
  off: "off",
  away: "away|take off|take away|take out|taking off|take|taking",
  back: "back|back on|back in|put back",
  only: "only|nothing but|on its own|alone|by itself|solely|isolate|bare|declutter|nothing else",
  remove: "remove|removing|delete|deleting|erase|scrap|permanently|for good|forever",
  keep: "stay|stays|keep|leave|leave on|keep on|keep showing|leaving|keeping",
  preview: "let's have|let me have|preview|previewing|try|try out|trying|add|adding|put|put in|put on|putting|place|placing|attach|run|running|string|stretch|mock up|simulate|set up|insert|use|using|fit a|fit an|install|look like|looks like|would look like|draw|drawing|demonstrate|illustrate|connect|link|hook up|wear|picture a|let me picture|imagine|visualise|visualize|visualising|visualizing|envision|lace|lacing|pop|pop in|test|test out|testing|would sit|sits|lay|lay out|stick|throw|slot|slot in|engage|mount",
  apply: "apply|applying",
  change: "change|changing|swap|switch|switch to|make|set|convert|recolour|recolor|replace|upgrade|swap out",
  why: "why|why's|how come|explain|what's stopping|what is stopping|what stops|what's blocking|what is blocking|what blocks|blocking|blocked|what's in the way|what is in the way|what prevents|what's preventing|preventing|prevents|reason|what's wrong|what is wrong|what's the problem|what is the problem|what's the matter|what's the issue|what is the issue|obstructing|obstructed|obstruction|unavailable|greyed out|grayed out|what's up with|refuses|refuse|refused|rejects|rejected|impossible|not possible|isn't possible|won't go|won't fit|will not go|will not fit|can't go|doesn't go|doesn't fit|hit by|get hit by|gets hit by|fails|failing|denied|stopped|stopping|ruled out",
  check: "clear for|clearance|can i|could i|can we|could we|may i|is there room|enough room|room|room for|space for|feasible|doable|would go|will go|would it go|go in|squeeze|squeeze in|reckon|workable|is it possible|possible|fit|fits|available|allowed|able",
  findings: "run into|runs into|running into|did it find|did they find|did we find|did the check find|did the checks find|was found|tell me about|tell me more about|talk me through|describe|problem|issue|concern|concerns|something off|something is off|is off|looks off|seems off|touch|touches|what's going on|what is going on|going on at|came up with|come up with|trouble|notice|noticed|conflict|conflicts|collision|collisions|colliding|contacts|contact|clash|clashes|clashing|overlap|overlaps|overlapping|interference|interferences|findings|finding|problems|issues|did you find|what did you find|found|anything wrong|touching|hit|hits|hitting|bump|bumps|bumping|bumping into|colliding|collide|collides|crash|crashing|interfere|interferes|interfering|report|what should i look at|worth checking",
  compare: "compare|comparing|comparison|contrast|side by side|versus|vs|toggle between|flip between|switch between|against",
  raise: "opening the bite|opening up the bite|open up the bite|jaws apart|jaws open|bite open|wedge open|raise|raised|raising|raise the bite|raisers|raiser|bite raisers|bite raiser|bite turbos|turbos|bite blocks|open bite|open the bite|opened|disocclude|bite up",
  original: "teeth meet|let the teeth meet|lower the bite|bring the bite back|original|original bite|close the bite|closed bite|natural bite|normal bite|unraised|starting bite|without raisers|without the raisers|as reconstructed",
  differs: "how much does|before and after|with and without|any better|better|clear anything|clears anything|clear up|clears|help|helps|improve|improves|change when|changes when|changes if|changes|different|difference|differences|differ|differs",
  inway: "in the way|in our way|blocking my view|covering",
  undo: "as we were|undo|undoing|revert|restore|reverse|roll back|rollback|put it back|put that back|put them back|put everything back|put all back|go back|back to before|back to how it was|how it was|as it was|as before|like before|the way it was|go back to before|where i was|where we were|back to where|previous|previous view|earlier view|last view|earlier|return|return to|back up|reset|take it back|take that back",
  approve: "i'll take it|approve|approved|accept|confirm|confirmed|go ahead|keep it|keep this|keep that|do it|commit|use it|use this|use that one",
  yes: "yes|yep|yeah|yup|sure|correct|affirmative|please do",
  decline: "decline|cancel|cancel that|cancel it|never mind|nevermind|forget it|forget that|abort|reject|discard|drop it|scrap it|scrap that|leave it|changed my mind|dismiss it",
  no: "no|nope|nah|neither|none",
  close: "close|dismiss|go away|goodbye|bye|that's all|that is all|i'm done",
  open: "open|open up|opening",
  settings: "settings|options|controls|panel|menu|inspector",
  zoomout: "too close|zoom all the way out|all the way out|as a whole|zoom out|zooming out|pull back|step back|further away|whole model|full view|see everything|whole mouth|whole thing|entire model|fit the view|reset the view|reset view|reset the camera|recenter|recentre",
  help: "help|what can you do|what can i do|what can i ask|how does this work|commands",
  whatif: "what if|what happens|what would happen|what will happen|happens|if",
  move: "move|moving|shift|shifting|distalize|distalise|mesialize|mesialise|rotate|rotating|derotate|tip|tipping|torque|torquing|intrude|extrude|retract|protract|procline|retrocline|upright|align|level|translate|nudge|push|pull|drag|distally|mesially|buccally|lingually|palatally|straighten|straightening|reposition|bring down|pull down|push back|uncrowd",
  turn: "turn|turning|spin|orbit|swing|swing round|swing around|flip|pan",
  treatment: "better off|gap close|gap closes|space closes|would you do|would you use|would you close|would you pick|would you choose|would you go with|would you place|do you think|you think|your opinion|right call|right choice|good choice|right move|traction|come off|comes off|when can|when will|when should|mechanics|suit|suits|suitable|load the|loading|how strong|how tight|how big|how thick|come down|work out|going to work|succeed|should i|should we|recommend|recommended|recommendation|advise|advice|suggest|best|better|ideal|optimal|treat|treatment|treating|treatment plan|prescribe|prescription|diagnose|diagnosis|diagnostic|prognosis|predict|prediction|forecast|outcome|force|forces|extraction|extractions|extract|how long|how soon|how often|how much|months|weeks|overjet|overbite|crossbite|crowding|malocclusion|deep bite|fix|cure|pain|painful|hurts|hurt|sore|safe|risk|risks|indicated|contraindicated|activate|activation|close this space|close the space|close the gap|close spaces|space closure|anchorage|correct the|correct his|correct her|correct their|does the patient need|does this patient need|patient need|finish treatment|effective|worth it|good idea|wise|necessary|healthy|unhealthy|health|inflamed|inflammation|infected|infection|disease|gingivitis|periodontitis|recession|need extractions|stage|sequence|plan",
  loops: "loop|loops|t-loop|tloop|t loop|keyhole|bend|bends|bending|v-bend|miniscrew|miniscrews|mini-screw|mini screw|miniimplant|tad|tads|implant|implants|expander|headgear|facemask|aligner|aligners|utility arch|cantilever|transpalatal|tpa|quad helix|herbst|forsus|retainer|segmental",
  record: "save|saving|export|download|print|email|e-mail|mail|send|share|upload|screenshot|record this|record it|to the record|to the chart|in the chart|in the record|in the notes|note|note down|write|write down|log this|patient's record|patient record|chart this|copy",
  foreign: "see you|see ya|give me a second|give me a moment|give me a minute|hold on|hang on|wait|x-ray|x-rays|xray|xrays|radiograph|radiographs|cbct|scan|scans|photo|photos|photograph|photographs|image|video|root|roots|bone|bones|nerve|caries|cavity|filling|restoration|name|file|files|document|weather|ceph|cephalogram|landmarks|patient's name|website|software|music|email address|password|account|invoice",
  chain: "chain|chains|power chain|power chains|powerchain|powerchains|c-chain|e-chain|elastomeric chain|elastomeric|pc",
  spring: "spring|springs|coil spring|coil springs|open coil|open-coil|open coil spring|open-coil spring|open coils|coil|coils|coilspring|ocs",
  elastics: "elastic|elastics|interarch elastic|interarch elastics|inter-arch elastic|inter-arch elastics|rubber band|rubber bands|intermaxillary elastic|intermaxillary elastics",
  ligatures: "ligature|ligatures|tie|ties|o-tie|o-ties|otie|oties|o tie|o ties|steel tie|steel ties|steel ligature|steel ligatures|elastomeric ligature|elastomeric ligatures|module|modules",
  gingiva: "pink stuff|pink bit|pink bits|pink part|pink parts|gums|gum|gingiva|gingivae|gingival|soft tissue|soft tissues|tissue|gumline",
  brackets: "bracket|brackets|braces|tube|tubes|molar tubes",
  archwire: "wire|wires|archwire|archwires|arch wire|arch wires|main wire",
  all: "everything|all of it|all of them|all|the lot|appliances|appliance|hardware|every appliance|all appliances|all the appliances",
  teeth: "teeth|crowns|dentition",
  bite: "bite|bites|occlusion|both bites|two bites",
  arch: "arch|arches|jaw|jaws",
  view: "view|angle|side|sides view|perspective|camera|position|model|screen",
  tooth: "tooth|crown|number",
  attachment: "attachment|attachments|hook|hooks",
  upper: "upper|uppers|maxillary|maxilla|top",
  lower: "lower|lowers|mandibular|mandible|bottom",
  right: "right|right hand|right-hand|righthand",
  left: "left|left hand|left-hand|lefthand",
  sides: "both sides|each side|either side|bilateral|bilaterally|left and right|right and left|both the left and right|sides",
  other: "other side|opposite side|other one|the other|opposite|contralateral",
  same: "same|same again|same thing|likewise|ditto|instead|what about|how about|and what about|also|too|as well|now",
  that: "it|that|this|that one|this one|them|those|these|the one|that tooth|this tooth|selected tooth|the selected tooth|selected one|selection|same one",
  here: "here|there",
  both: "both|both of them|the two|two|pair",
  again: "again|once more",
  temporary: "for a moment|for a second|for a sec|for a minute|for a bit|for now|temporarily|briefly|momentarily|for a while|a moment|a second|just now|for comparison",
  front: "in front of|front|frontal|facial|anterior view|head on|head-on|straight on|straight-on|from the front|face on",
  occlusal: "occlusal|biting surface|chewing surface|underneath|from below|from above|birds eye|bird's eye",
  from: "from|look from|looking from|seen from|as seen from",
  to: "to|through|until|up to|across to|all the way to|over to|thru|til|till",
  between: "between|in between",
  and: "and|&|plus|then|and then|after that|followed by|while",
  without: "without|with no|minus|sans",
  except: "except|except for|apart from|other than|excluding|all but|bar",
  not: "don't|dont|do not|not|never|no need to|stop|doesn't|does not|didn't|instead of|rather than|avoid",
  the: "the|my|our|its|his|her|their",
  a: "a|an|some|any|new|another",
  can: "can you|could you|would you|will you|can u|could u|please|would you mind",
  last: "last|previous one",
  central: "central|central incisor|centrals|central incisors",
  lateral: "lateral|lateral incisor|laterals|lateral incisors",
  incisor: "incisor|incisors",
  canine: "canine|canines|cuspid|cuspids|eye tooth|eye teeth|eyetooth|threes",
  premolar: "premolar|premolars|bicuspid|bicuspids|pre-molar|pre-molars",
  molar: "molar|molars",
  frontteeth: "front teeth|anteriors|anterior teeth|anterior|front six",
  first: "first|1st",
  second: "second|2nd",
  third: "third|3rd",
};

export const COLOUR_WORDS: Record<string, OTieColour> = {
  pearl: "pearl", white: "pearl", clear: "pearl", silver: "silver", grey: "silver", gray: "silver", blue: "blue", teal: "teal", turquoise: "teal",
  purple: "purple", violet: "purple", pink: "pink", red: "red", black: "black",
};
export const ELASTIC_CLASS_WORDS = { class2: "class2", class3: "class3", class1: null } as const;

// Everyday words that carry nothing the viewer needs. A word outside these and
// the lists above counts against having understood.
const PLAIN = `hm hmm um uh er ah oh ok okay please thanks thank you i i'd i'm i'll me my we we're us let's let lets just really quickly quick slowly gently carefully little bit
 of in on at with for so be been am was were do did done has have having had get gets getting got go goes going come comes
 would could will shall might must need needs like love want wants wanted hello hi hey there's it's that's what's what which who where when how
 here's now then first already still yet even right-away immediately straight up down out over under near next beside along around round
 patient patient's patients clinician doctor case clinical orthodontic dental mouth area region part piece bits thing things one ones time moment way
 more less much many most very quite pretty nice good great perfect well actually maybe perhaps think know tell say said ask
 instead rather else some something anything nothing hand side sides both each every own whole entire full complete completely current currently
 applied shown showing displayed visible hidden present existing if as by or but because since while until before after
 upto upon into onto off away together separately individually detail detailed clearly clear bring brought take taken taking tight work works working
 also too again there here can't cannot couldn't won't wouldn't isn't aren't wasn't not allowed able does doesn't may possible going illustrate
 real start started picture list rundown summary neighbour neighbours neighbor viewer here gives gone wondering whether see way across able feel eyes
 fine cool look looks looking go them they their mine yours question answer mm distal mesial buccal lingual palatal tooth's sort kind type is are touch hold accept colour color`;

type Entry = { words: string[]; concept: Concept };
const ENTRIES: ReadonlyMap<string, readonly Entry[]> = (() => {
  const byFirst = new Map<string, Entry[]>();
  for (const [concept, phrases] of Object.entries(PHRASES) as Array<[Concept, string]>) {
    for (const phrase of phrases.split("|")) {
      const words = phrase.split(" ");
      const list = byFirst.get(words[0]) ?? [];
      list.push({ words, concept });
      byFirst.set(words[0], list);
    }
  }
  byFirst.forEach((list) => list.sort((a, b) => b.words.length - a.words.length));
  return byFirst;
})();
const KNOWN = new Set([
  ...Object.values(PHRASES).flatMap((phrases) => phrases.split(/[| ]/)), ...PLAIN.split(/\s+/), ...Object.keys(COLOUR_WORDS), ...Object.keys(ELASTIC_CLASS_WORDS),
]);
export const isKnown = (word: string) => KNOWN.has(word);

// What a misspelt word may be taken for: only the words that matter, and only
// where one of them alone is close enough.
const SPELLED = `focus zoom inspect select show hide display preview place compare explain undo restore approve decline cancel remove
 chain power spring coil elastic elastics ligature ligatures gingiva gums bracket brackets wire wires archwire everything bite raise raised original
 upper lower right left front occlusal between canine canines premolar premolars molar molars incisor incisors central lateral first second
 tooth teeth arch blue purple silver pearl black blocked conflicts maxillary mandibular temporarily moment`.trim().split(/\s+/);

// Ordinary words that are one letter from one of those.
const NOT_MISSPELT = new Set(`chair chairs china chin wife wide wise wine wired fire hire tire dire wives sprint string strong sprung tower power powers cover over
 super supper slower loser lever tight light night sight might fight eight weight height bright lift loft felt font color moral polar solar foil soil boil toil
 bites biter bike kite site white write quite march search archer rose close closed closet table cable bracelet racket packet basket jacket glass brass grass
 places placed planes hidden hiding ride tide wade made side sides shows shown snow slow phone blew glue clue pearls peak plane black block blocks slack
 shelter seller canines cannon caning tenth tooth booth truth touch lateral literal later centre second seconds seconded reconds moments comment gum gun guns gust
 raised praise phrase arise rise upon upped`.trim().split(/\s+/));

// Edits between two words, a swap of neighbours counting once; stops past `most`.
export function spelledApart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let [before, row]: number[][] = [[], Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++) {
      next[k] = Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
      if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) next[k] = Math.min(next[k], before[k - 2] + 1);
    }
    if (Math.min(...next) > most) return most + 1;
    [before, row] = [row, next];
  }
  return row[b.length];
}

export function corrected(word: string): string {
  if (word.length < 4 || KNOWN.has(word) || NOT_MISSPELT.has(word) || !/^[a-z]+$/.test(word)) return word;
  const most = word.length >= 9 ? 2 : 1;
  const near = SPELLED.map((known) => ({ known, apart: spelledApart(word, known, most) }))
    .filter(({ apart }) => apart <= most).sort((a, b) => a.apart - b.apart);
  // A singular and its plural are the same word here.
  const rivals = near.filter(({ known, apart }) => apart === near[0].apart && known.replace(/s$/, "") !== near[0].known.replace(/s$/, ""));
  return near.length && !rivals.length ? near[0].known : word;
}

export type Item = { concept: Concept | "fdi" | "digit" | "colour" | "class" | "measure" | "stop" | "word"; text: string };

const PLACED = new Set(["chain", "spring", "elastics", "ligatures", "gingiva", "brackets", "archwire", "attachment", "fdi", "digit", "class", "tooth", "teeth", "that"]);

// "Clear" has three senses: to take away, to pass without touching, and a
// colour. Said of an appliance or a tooth, in a question or as "clears", it is the
// second; of the bite it asks what changes. The other two are in the lists above.
function clearing(before: readonly Item[], words: readonly string[], i: number): "check" | "differs" | null {
  // "... and clear the gums" is a request of its own.
  const apart = /^(the|away|out)$/.test(words[i + 1] ?? "");
  const from = before.map(({ concept, text }) => (concept === "stop" && /[.;?!]/.test(text)) || (apart && concept === "and")).lastIndexOf(true) + 1;
  const said = before.slice(from);
  const asks = words[i - 1] === "to" || (from === 0 || said.length > 0) && words.slice(0, i).some((word, k) => /^(would|will|does|do|did|is|are|can|could|should|if|whether|won't|doesn't|wouldn't|can't)$/.test(word) && !/^(you|u|i|we)$/.test(words[k + 1]));
  if (!asks && words[i] !== "clears") return null;
  if (said.some(({ concept }) => concept === "raise" || concept === "original" || concept === "bite")) return "differs";
  return said.some(({ concept }) => PLACED.has(concept)) ? "check" : null;
}

// The words of a request as what they mean, in order.
export function items(words: readonly string[]): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < words.length;) {
    const word = words[i];
    const sense = word === "clear" || word === "clears" ? clearing(out, words, i) : null;
    if (sense) {
      out.push({ concept: sense, text: word });
      i++;
      continue;
    }
    if (/^#\d\d$/.test(word)) out.push({ concept: "fdi", text: word.slice(1) });
    else if (/^digit\d$/.test(word)) out.push({ concept: "digit", text: word.slice(5) });
    else if (/^class\d$/.test(word)) out.push({ concept: "class", text: word });
    else if (word === "<n>") out.push({ concept: "measure", text: word });
    else if (/^[,;.?!]$/.test(word)) out.push({ concept: "stop", text: word });
    else {
      const entry = ENTRIES.get(word)?.find(({ words: phrase }) => phrase.every((part, k) => words[i + k] === part)
        // "The gums can go", and "a spring can go between 44 and 45".
        && !(phrase[1] === "go" && phrase[0] === "can" && /^(between|from|in|on|at|to|there|here|with|across|over)$/.test(words[i + 2] ?? "")));
      if (entry) {
        out.push({ concept: entry.concept, text: entry.words.join(" ") });
        i += entry.words.length;
        continue;
      }
      out.push(COLOUR_WORDS[word] ? { concept: "colour", text: COLOUR_WORDS[word] } : { concept: "word", text: word });
    }
    i++;
  }
  return out;
}
