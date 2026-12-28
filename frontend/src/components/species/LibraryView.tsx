"use client";

import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, Notice } from "@/components/ui/Primitives";
import { RiskBadge } from "@/components/ui/Tags";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { thumbUrl } from "@/lib/thumb";
import { byImportance, searchLibrary, WATER_LABELS, waterTypes, type Water } from "@/lib/librarySearch";
import { NO_TOXIN_LABEL } from "@/lib/toxin";
import { riskTone } from "@/lib/format";
import type { Library, SpeciesSummary } from "@/lib/types";

function Placeholder({ genus }: { genus: string }) {
  // A quiet, deterministic pattern so cards without photos still differ.
  const seed = Array.from(genus).reduce((a, c) => a + c.charCodeAt(0), 0);
  const dots = Array.from({ length: 9 }, (_, i) => ({
    cx: 20 + ((seed * (i + 3)) % 160),
    cy: 15 + ((seed * (i + 7)) % 90),
    r: 4 + ((seed + i) % 7),
  }));
  return (
    <svg viewBox="0 0 200 120" className="size-full" aria-hidden>
      <rect width="200" height="120" fill="#16231d" />
      {dots.map((d, i) => (
        <circle key={i} cx={d.cx} cy={d.cy} r={d.r} fill="#9fd18b" opacity={0.25 + (i % 3) * 0.15} />
      ))}
    </svg>
  );
}

function Thumbnail({ src, genus, priority, whole }: { src?: string | null; genus: string; priority?: boolean; whole?: boolean }) {
  // Try the resized copy first, then the original, then the drawn placeholder.
  const candidates = useMemo(() => [...new Set([thumbUrl(src, 640, whole ? undefined : 384), src].filter(Boolean) as string[])], [src, whole]);
  const [attempt, setAttempt] = useState(0);
  if (attempt >= candidates.length) return <Placeholder genus={genus} />;
  return (
    <img
      src={candidates[attempt]}
      alt=""
      width={640}
      height={384}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className={`size-full ${whole ? "object-contain" : "object-cover"}`}
      onError={() => setAttempt((n) => n + 1)}
    />
  );
}

/** Rows of grey cards shown only when the page had to load the list itself. */
function CardSkeletons() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="overflow-hidden rounded-xl border border-line bg-surface">
          <div className="aspect-[5/3] animate-pulse bg-ink-raised/60" />
          <div className="space-y-3 p-5">
            <div className="h-6 w-2/5 animate-pulse rounded bg-line" />
            <div className="h-3 w-3/5 animate-pulse rounded bg-line" />
            <div className="h-3 w-full animate-pulse rounded bg-line" />
          </div>
        </li>
      ))}
    </ul>
  );
}

type Params = Pick<URLSearchParams, "get" | "toString">;

const PAGE = 24;

// Kept while the tab is open, so going back to the list shows it as it was left.
let fullLibrary: Library | null = null;
const shownFor = new Map<string, number>();

const RISKS: { id: string; label: string; match: (s: SpeciesSummary) => boolean }[] = [
  { id: "any", label: "Toxic or harmful", match: (s) => ["high", "medium", "low"].includes(riskTone(s.risk_level)) },
  { id: "high", label: "High risk", match: (s) => riskTone(s.risk_level) === "high" },
  { id: "medium", label: "Medium risk", match: (s) => riskTone(s.risk_level) === "medium" },
  { id: "low", label: "Low risk", match: (s) => riskTone(s.risk_level) === "low" },
  { id: "none", label: NO_TOXIN_LABEL, match: (s) => riskTone(s.risk_level) === "none" },
];

async function fetchLibrary(): Promise<Library> {
  const cached = await fetch("/library.json").catch(() => null);
  if (cached?.ok) return cached.json();
  return api<Library>("/api/species", { auth: false }); // the site's copy failed: ask the API directly
}

function Card({ s, priority, isAdmin }: { s: SpeciesSummary; priority: boolean; isAdmin: boolean }) {
  return (
    <Link
      href={`/species/${encodeURIComponent(s.genus)}`}
      prefetch={false}
      className="grid h-full grid-cols-[7rem_minmax(0,1fr)] overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong sm:flex sm:flex-col"
    >
      <div className="overflow-hidden bg-ink-raised sm:aspect-[5/3]">
        <Thumbnail src={s.thumbnail} genus={s.genus} priority={priority} whole={s.thumbnail_fit === "contain"} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <h2 className="flex min-w-0 items-center gap-2 font-serif text-2xl leading-tight break-words italic">
            {s.genus}
            {isAdmin && s.review_status === "draft" && (
              <span className="size-1.5 shrink-0 rounded-full bg-[#d9c27a]" title="Draft: not yet reviewed" aria-label="Draft record" />
            )}
          </h2>
          <RiskBadge level={s.risk_level} />
        </div>
        <p className="mt-1 text-sm text-muted">{[s.phylum, s.family].filter(Boolean).join(" · ")}</p>
        <p className="mt-2 line-clamp-2 text-[15px] leading-relaxed text-[#2b3631] sm:mt-3 sm:line-clamp-3">{s.description}</p>
        <div className="mt-auto hidden gap-4 pt-4 text-xs text-muted sm:flex">
          {s.water_type && <span>{s.water_type}</span>}
          {s.species_count > 0 && (
            <span>
              <span className="font-mono">{s.species_count}</span> species listed
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

function FilterSelect({ id, label, value, onChange, children }: { id: string; label: string; value: string; onChange: (value: string) => void; children: ReactNode }) {
  return (
    <div className="min-w-0 flex-1 basis-[calc(50%-4px)] sm:flex-none sm:basis-auto">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`h-10 w-full rounded-lg border bg-surface px-3 text-sm ${value ? "border-ink font-medium text-text" : "border-line-strong text-muted"}`}
      >
        {children}
      </select>
    </div>
  );
}

function LibraryBody({ initial, params }: { initial: Library | null; params: Params }) {
  const { isAdmin } = useAuth();
  const [full, setFull] = useState<Library | null>(() => fullLibrary);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState(params.get("q") || "");
  const group = params.get("group") || "";
  const water = params.get("water") || "";
  // `harmful=1` is the old "toxin producers" link.
  const risk = params.get("risk") || (params.get("harmful") === "1" ? "any" : "");
  const sort = params.get("sort") === "az" ? "az" : "";
  const filtered = Boolean(query.trim() || group || water || risk || sort);

  useEffect(() => {
    if (fullLibrary) return;
    fetchLibrary()
      .then((library) => {
        fullLibrary = library;
        setFull(library);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Couldn't load the library."));
  }, []);

  // Changes not yet reflected in `params`: quick successive clicks build on each other.
  const pending = useRef<string | null>(null);
  const current = params.toString();
  useEffect(() => {
    pending.current = null;
  }, [current]);

  const setParams = (changes: Record<string, string>) => {
    const next = new URLSearchParams(pending.current ?? current);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    pending.current = next.toString();
    // Filtering happens here in the browser, so the URL changes without asking the server for the page again.
    window.history.replaceState(null, "", `/species${pending.current ? `?${pending.current}` : ""}`);
  };

  const { items, fuzzy, groupCounts, waterCounts, riskCounts } = useMemo(() => {
    const all = full?.items ?? [];
    const found = searchLibrary(all, query);
    const inGroup = (s: SpeciesSummary) => !group || s.group === group;
    const inWater = (s: SpeciesSummary) => !water || waterTypes(s).includes(water as Water);
    const riskRule = RISKS.find((r) => r.id === risk);
    const inRisk = (s: SpeciesSummary) => !riskRule || riskRule.match(s);
    const list = found.items.filter((s) => inGroup(s) && inWater(s) && inRisk(s));
    if (sort === "az") list.sort((a, b) => a.genus.localeCompare(b.genus));
    else if (!query.trim()) list.sort(byImportance);
    // Each count shows what choosing it would give, with the other filters kept.
    const forGroup = found.items.filter((s) => inWater(s) && inRisk(s));
    const forWater = found.items.filter((s) => inGroup(s) && inRisk(s));
    const forRisk = found.items.filter((s) => inGroup(s) && inWater(s));
    return {
      items: list,
      fuzzy: found.fuzzy,
      groupCounts: (id: string) => (id ? forGroup.filter((s) => s.group === id).length : forGroup.length),
      waterCounts: (id: Water) => forWater.filter((s) => waterTypes(s).includes(id)).length,
      riskCounts: (r: (typeof RISKS)[number]) => forRisk.filter(r.match).length,
    };
  }, [full, query, group, water, risk, sort]);

  const listKey = `${query}|${group}|${water}|${risk}|${sort}`;
  const [shown, setShown] = useState<{ key: string; count: number }>(() => ({ key: listKey, count: shownFor.get(listKey) ?? PAGE }));
  const count = shown.key === listKey ? shown.count : (shownFor.get(listKey) ?? PAGE);
  const showMore = () => {
    shownFor.set(listKey, count + PAGE);
    setShown({ key: listKey, count: count + PAGE });
  };

  // Until the full list arrives, the cards that came with the page stand in for the default view.
  const waiting = !full;
  const visible = waiting ? (filtered ? [] : (initial?.items ?? [])) : items.slice(0, count);
  const total = waiting ? (initial?.total ?? 0) : items.length;
  const groups = (full ?? initial)?.groups ?? [];

  const clearAll = () => {
    setQuery("");
    setParams({ q: "", group: "", water: "", risk: "", harmful: "", sort: "" });
  };

  return (
    <>
      <section className="on-ink bg-ink text-ink-text">
        <div className="mx-auto max-w-7xl px-4 pt-10 pb-8 sm:px-8 sm:pt-12 sm:pb-10">
          <p className="label">Open species library</p>
          <h1 className="mt-3 max-w-3xl font-serif text-4xl leading-[1.05] text-white sm:text-6xl">
            An open library of algae and diatoms
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-soft">
            Taxonomy, toxins, ecology and openly licensed photos for each genus.
          </p>
          <div className="mt-6 flex max-w-xl items-center gap-3 rounded-xl border border-ink-line bg-ink-raised px-4 focus-within:border-signal sm:mt-8">
            <Search className="size-5 shrink-0 text-ink-muted" aria-hidden />
            <label htmlFor="species-search" className="sr-only">
              Search genera
            </label>
            <input
              id="species-search"
              type="search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setParams({ q: e.target.value });
              }}
              placeholder="Genus, common name, toxin or 中文名"
              className="h-12 w-full bg-transparent text-white placeholder:text-ink-muted focus:outline-none"
            />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" role="group" aria-label="Group">
          {[{ id: "", label: "All", count: initial?.total ?? 0 }, ...groups].map((g) => (
            <button
              key={g.id || "all"}
              type="button"
              aria-pressed={group === g.id}
              onClick={() => setParams({ group: group === g.id ? "" : g.id })}
              className={`h-10 shrink-0 rounded-lg border px-3 text-sm ${group === g.id ? "border-ink bg-ink text-white" : "border-line bg-surface text-muted hover:text-text"}`}
            >
              {g.label} <span className="font-mono">{waiting ? g.count || "" : groupCounts(g.id)}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <FilterSelect id="filter-water" label="Water type" value={water} onChange={(v) => setParams({ water: v })}>
            <option value="">Any water</option>
            {(Object.keys(WATER_LABELS) as Water[]).map((w) => (
              <option key={w} value={w}>
                {WATER_LABELS[w]}
                {waiting ? "" : ` (${waterCounts(w)})`}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect id="filter-risk" label="Toxin risk" value={risk} onChange={(v) => setParams({ risk: v, harmful: "" })}>
            <option value="">Any risk</option>
            {RISKS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
                {waiting ? "" : ` (${riskCounts(r)})`}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect id="sort" label="Sort" value={sort} onChange={(v) => setParams({ sort: v })}>
            <option value="">{query.trim() ? "Best match first" : "Common first"}</option>
            <option value="az">A to Z</option>
          </FilterSelect>
          <p className="flex-1 basis-[calc(50%-4px)] text-right text-sm text-muted sm:ml-auto sm:flex-none sm:basis-auto" aria-live="polite">
            {waiting && filtered ? "Loading…" : `${total} ${total === 1 ? "genus" : "genera"}`}
          </p>
        </div>
        {risk && risk !== "none" && (
          <p className="mt-3 text-sm text-muted">
            Includes genera that harm fish, shellfish or water quality without being toxic to people. Each record says which.
          </p>
        )}

        <div className="mt-6">
          {error && <Notice tone="error">{error}</Notice>}
          {waiting && !visible.length && !error && <CardSkeletons />}
          {fuzzy && items.length > 0 && (
            <Notice className="mb-4" title={`No match for “${query.trim()}”`}>
              Showing genera with a similar spelling.
            </Notice>
          )}

          {!waiting && items.length === 0 && (
            <EmptyState
              title="No genera match"
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Button onClick={clearAll}>Clear search and filters</Button>
                  <ButtonLink href="/contribute" variant="secondary">Contribute a new genus</ButtonLink>
                </div>
              }
            >
              Try a genus, a common name such as “sea lettuce”, or a toxin such as “saxitoxin”.
            </EmptyState>
          )}

          <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
            {visible.map((s, index) => (
              <li key={s.genus}>
                <Card s={s} priority={index < 6} isAdmin={isAdmin} />
              </li>
            ))}
          </ul>

          {!waiting && items.length > count && (
            <div className="mt-8 flex flex-col items-center gap-2">
              <Button variant="secondary" onClick={showMore}>
                Show {Math.min(PAGE, items.length - count)} more
              </Button>
              <p className="text-sm text-muted">
                {count} of {items.length} shown
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function WithSearchParams({ initial }: { initial: Library | null }) {
  return <LibraryBody initial={initial} params={useSearchParams()} />;
}

const NO_FILTERS = new URLSearchParams();

/**
 * The page is pre-rendered with the first unfiltered cards as the Suspense
 * fallback, so they are in the HTML; the URL's filters apply once it hydrates.
 */
export default function LibraryView({ initial }: { initial: Library | null }) {
  return (
    <Suspense fallback={<LibraryBody initial={initial} params={NO_FILTERS} />}>
      <WithSearchParams initial={initial} />
    </Suspense>
  );
}
