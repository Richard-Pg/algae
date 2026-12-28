import { riskTone } from "@/lib/format";
import { COMMON_GENERA, OTHER_NAMES } from "@/lib/speciesNames";
import type { SpeciesSummary } from "@/lib/types";

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, "")
    .replace(/[-_/,.;()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const genera = (names: string) => {
  const set = new Set(names.split(" "));
  return (s: SpeciesSummary) => set.has(s.genus);
};
const inClass = (pattern: RegExp) => (s: SpeciesSummary) => pattern.test(`${s.phylum || ""} ${s.class || ""}`);

/** Everyday words that stand for a set of genera rather than one name. */
const TOPICS: { words: string[]; match: (s: SpeciesSummary) => boolean }[] = [
  { words: ["blue green algae", "bluegreen", "cyanobacteria", "蓝藻", "蓝绿藻", "蓝细菌"], match: (s) => s.group === "cyanobacteria" },
  { words: ["diatoms", "硅藻"], match: (s) => s.group === "diatoms" },
  { words: ["green algae", "绿藻"], match: (s) => s.group === "green-algae" },
  { words: ["dinoflagellates", "甲藻"], match: (s) => s.group === "dinoflagellates" },
  { words: ["brown algae", "brown seaweed", "褐藻"], match: inClass(/phaeophyceae/i) },
  { words: ["red algae", "red seaweed", "红藻"], match: inClass(/rhodophyt|florideophyceae|bangiophyceae/i) },
  { words: ["golden algae", "金藻"], match: inClass(/chrysophyceae|synurophyceae|haptophyt/i) },
  { words: ["seaweeds", "macroalgae", "海藻", "大型藻"], match: (s) => inClass(/phaeophyceae|rhodophyt|ulvophyceae/i)(s) && /marine/i.test(s.water_type || "") },
  { words: ["red tide", "赤潮"], match: genera("Karenia Alexandrium Noctiluca Prorocentrum Margalefidinium Akashiwo Heterosigma Chattonella Gymnodinium Lingulodinium Karlodinium Heterocapsa Skeletonema") },
  { words: ["brown tide", "褐潮"], match: genera("Aureococcus Aureoumbra") },
  { words: ["green tide", "绿潮"], match: genera("Ulva Cladophora Chaetomorpha") },
  { words: ["golden tide", "金潮"], match: genera("Sargassum") },
  { words: ["water bloom", "lake bloom", "水华"], match: genera("Microcystis Dolichospermum Anabaena Aphanizomenon Planktothrix Raphidiopsis Cylindrospermopsis Woronichinia Gloeotrichia") },
  { words: ["toxic", "poisonous", "harmful", "hab", "有毒", "毒藻", "有害"], match: (s) => ["high", "medium"].includes(riskTone(s.risk_level)) },
  { words: ["shellfish poisoning", "贝毒"], match: (s) => /saxitoxin|okadaic|domoic|azaspir|brevetoxin|dinophysistoxin/i.test(s.toxin_note || "") },
  { words: ["ciguatera", "雪卡毒"], match: genera("Gambierdiscus Fukuyoa") },
  { words: ["淡水"], match: (s) => waterTypes(s).includes("fresh") },
  { words: ["海水", "海洋"], match: (s) => waterTypes(s).includes("marine") },
];

export type Water = "fresh" | "marine" | "brackish" | "land";
export const WATER_LABELS: Record<Water, string> = {
  fresh: "Freshwater",
  marine: "Marine",
  brackish: "Brackish or saline",
  land: "On land",
};

/** Records describe habitat in many wordings; the filter needs only four. */
export function waterTypes(s: SpeciesSummary): Water[] {
  const text = s.water_type || "";
  const types: Water[] = [];
  if (/fresh|eutroph|wastewater|polluted/i.test(text)) types.push("fresh");
  if (/marine|coastal/i.test(text)) types.push("marine");
  if (/brackish|saline|estuar|alkaline/i.test(text)) types.push("brackish");
  if (/terrestrial/i.test(text)) types.push("land");
  return types;
}

/** Edit distance where swapping two neighbouring letters counts once; stops caring past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = previous;
    previous = row;
  }
  return previous[b.length];
}

interface Entry {
  item: SpeciesSummary;
  genus: string;
  names: string[];
  species: string;
  taxonomy: string;
  toxin: string;
  text: string;
}

const cache = new WeakMap<SpeciesSummary[], Entry[]>();
function indexOf(items: SpeciesSummary[]): Entry[] {
  let entries = cache.get(items);
  if (!entries) {
    entries = items.map((item) => ({
      item,
      genus: normalize(item.genus),
      names: (OTHER_NAMES[item.genus] || []).map(normalize),
      species: normalize((item.species || []).join(" ")),
      taxonomy: normalize([item.family, item.class, item.phylum].filter(Boolean).join(" ")),
      toxin: normalize(item.toxin_note || ""),
      text: normalize(`${item.water_type || ""} ${item.description}`),
    }));
    cache.set(items, entries);
  }
  return entries;
}

function score(e: Entry, q: string, topics: typeof TOPICS): number {
  if (e.genus === q) return 100;
  if (e.names.includes(q)) return 95;
  if (e.genus.startsWith(q)) return 90;
  if (q.length > 1 && e.names.some((n) => n.startsWith(q))) return 85;
  if (e.genus.includes(q) || (q.length > 1 && e.names.some((n) => n.includes(q)))) return 70;
  if (q.length < 3 && !/[^\x00-\x7f]/.test(q)) return 0; // "ab" would match nearly every description
  if (e.species.includes(q) || (e.genus.length > 3 && q.startsWith(`${e.genus} `))) return 65;
  if (topics.some((t) => t.match(e.item))) return 50;
  if (e.taxonomy.includes(q)) return 45;
  if (e.toxin.includes(q)) return 40;
  if (e.text.includes(q)) return 20;
  return 0;
}

export interface SearchResult {
  items: SpeciesSummary[];
  /** True when nothing matched and these are only similar spellings. */
  fuzzy: boolean;
}

const topicsFor = (q: string) =>
  TOPICS.filter((t) => t.words.some((w) => w === q || (q.length >= 4 && w.startsWith(q)) || q === w.replace(/s$/, "")));

export function searchLibrary(items: SpeciesSummary[], query: string): SearchResult {
  const q = normalize(query);
  if (!q) return { items, fuzzy: false };
  const entries = indexOf(items);
  const rank = (scores: [Entry, number][]) =>
    scores
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1] || byImportance(a[0].item, b[0].item))
      .map(([e]) => e.item);

  const topics = topicsFor(q);
  const whole = rank(entries.map((e) => [e, score(e, q, topics)]));
  if (whole.length) return { items: whole, fuzzy: false };

  // Several words: every word has to match something.
  const words = q.split(" ").filter((w) => w.length > 1);
  if (words.length > 1) {
    const perWord = words.map((w) => ({ w, topics: topicsFor(w) }));
    const all = rank(entries.map((e) => {
      const scores = perWord.map((p) => score(e, p.w, p.topics));
      return [e, scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0)];
    }));
    if (all.length) return { items: all, fuzzy: false };
  }

  // Misspelt genus: compare the first word with whole names and with name beginnings.
  const word = words[0] || q;
  if (word.length < 4 || /[^\x00-\x7f]/.test(word)) return { items: [], fuzzy: false };
  const max = word.length <= 5 ? 1 : word.length <= 8 ? 2 : 3;
  const close = entries
    .map((e): [Entry, number] => [e, Math.min(editDistance(word, e.genus, max), editDistance(word, e.genus.slice(0, word.length), max) + 0.5)])
    .filter(([, d]) => d <= max)
    .sort((a, b) => a[1] - b[1] || byImportance(a[0].item, b[0].item));
  // Keep only the nearest spellings, not everything within reach.
  const best = close[0]?.[1] ?? 0;
  return { items: close.filter(([, d]) => d <= best + 0.5).slice(0, 12).map(([e]) => e.item), fuzzy: true };
}

const commonRank = new Map(COMMON_GENERA.map((g, i) => [g, i]));
const importance = (s: SpeciesSummary) => {
  const common = commonRank.get(s.genus);
  if (common !== undefined) return common;
  const tone = riskTone(s.risk_level);
  return tone === "high" ? 1000 : tone === "medium" ? 1001 : 1002;
};
/** Common and harmful genera first, then alphabetical. */
export function byImportance(a: SpeciesSummary, b: SpeciesSummary): number {
  return importance(a) - importance(b) || a.genus.localeCompare(b.genus);
}
