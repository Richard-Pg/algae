import { riskTone, type RiskTone } from "@/lib/format";
import type { EcologyInfo, ToxinInfo } from "@/lib/types";

export const NO_TOXIN_LABEL = "No toxin records";

/** Boilerplate such as "Non-toxic." claims more than an absence of records supports. */
export function healthNote(toxin: ToxinInfo): string | undefined {
  const text = (toxin.health_effects || "").trim();
  if (riskTone(toxin.risk_level) !== "none") return text || undefined;
  if (/^(non-?toxic( green alga)?|not known to be toxic)\.?$/i.test(text)) return undefined;
  const rest = text.replace(/^non-?toxic;\s*/i, "");
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : undefined;
}

export function formsBlooms(ecology: EcologyInfo): boolean {
  return Boolean(ecology.bloom_conditions) && !/^not (usually |generally )?bloom/i.test(ecology.bloom_conditions || "");
}

/** Genera that commonly produce toxins, for warning about look-alike candidates. */
const TOXIC_GENERA = new Set(
  (
    "Alexandrium Azadinium Cylindrospermopsis Dinophysis Dolichospermum Fukuyoa Gambierdiscus Karenia Microcystis Nodularia " +
    "Planktothrix Prymnesium Pseudo-nitzschia Pyrodinium Raphidiopsis Anabaena Aphanizomenon Oscillatoria Lyngbya Microcoleus"
  ).split(" "),
);
export const isToxicGenus = (genus?: string) => Boolean(genus && TOXIC_GENERA.has(genus));

export interface SafetyAdvice {
  tone: RiskTone;
  headline: string;
  summary: string;
  steps: string[];
}

/**
 * Plain answer to "is it harmful, and what should I do?".
 * Exposure advice follows CDC guidance on harmful algal blooms.
 */
export function safetyAdvice(genus: string, toxin: ToxinInfo, ecology: EcologyInfo, flaggedByModel: boolean): SafetyAdvice {
  let tone = riskTone(toxin.risk_level);
  if (flaggedByModel && (tone === "none" || tone === "unknown")) tone = "medium";
  const marine = /marine|coastal|estuar/i.test(ecology.water_type || "") && !/fresh/i.test(ecology.water_type || "");
  const type = toxin.toxin_type && !/^(none|unknown)/i.test(toxin.toxin_type) ? toxin.toxin_type : "";

  if (tone === "high" || tone === "medium") {
    return {
      tone,
      headline: tone === "high" ? "Yes, this genus can be harmful" : "Possibly. Some members of this genus are harmful",
      summary: `${type ? `Linked to: ${type}. ` : ""}A photo can't show whether toxins are in the water, so act as if they are until a test says otherwise.`,
      steps: [
        marine
          ? "Don't collect or eat shellfish or fish from this water. Cooking doesn't remove the toxins."
          : "Keep people, pets and livestock out of the water, and don't drink it. Boiling doesn't remove the toxins.",
        "Note the place, date and extent of the bloom, and take photos.",
        "Report it to your local water, environment or health agency and ask for a toxin test.",
        "Rinse off with tap water after any contact. Get medical or veterinary help if someone or an animal feels ill.",
      ],
    };
  }
  if (tone === "low") {
    return {
      tone,
      headline: "Low concern for people",
      summary: toxin.health_effects || `${genus} is rarely linked to harm.`,
      steps: [
        "Stay out of water that is discoloured, scummy or smells bad, whatever grows in it.",
        "Send a sample to a lab if the water is used for drinking, swimming or livestock.",
      ],
    };
  }
  return {
    tone,
    headline: tone === "none" ? `No toxin records for ${genus}` : "Harm unknown",
    summary:
      tone === "none"
        ? "That isn't a water safety test. The same water can hold other species that weren't in this image."
        : "We have no reliable toxin information for this genus, so don't treat the water as safe on this result alone.",
    steps: [
      "Stay out of water that is discoloured, scummy or smells bad.",
      "Send a sample to a lab if the water is used for drinking, swimming or livestock.",
    ],
  };
}

export const CDC_HAB_URL = "https://www.cdc.gov/harmful-algal-blooms/prevention/index.html";

/** Our own failure stored as a result by older versions, not a verdict on the image. */
export function isSystemError(message?: string): boolean {
  return /could not be read|JSON|delimiter|unterminated|api key|timed? ?out/i.test(message || "");
}
