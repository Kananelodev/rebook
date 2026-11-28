import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { money } from "../../lib/format.ts";
import { categories, categoryLabel, provinces } from "../../lib/catalog.ts";
import { Avatar } from "../../components/Avatar.tsx";
import type { CreatorCard } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { GradCapIcon, MapPinIcon, SearchIcon } from "../../components/icons.tsx";
import { EmptyState, ErrorState, Rating, Spinner, VerifiedBadge } from "../../components/ui.tsx";

const priceCaps = [["", "Any price"], ["50000", "Up to R500"], ["100000", "Up to R1 000"], ["250000", "Up to R2 500"], ["500000", "Up to R5 000"]];
const sorts = [["", "Trusted first"], ["rating", "Top rated"], ["jobs", "Most jobs done"], ["price", "Lowest price"], ["newest", "Newest"]];

export function Directory() {
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get("q") ?? "");
  // Functional update: a debounced search must never overwrite a filter chosen meanwhile.
  const set = (key: string, value: string) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (value) next.set(key, value);
    else next.delete(key);
    return next;
  }, { replace: true });
  useEffect(() => {
    const timer = setTimeout(() => {
      if ((params.get("q") ?? "") !== query) set("q", query.trim());
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  const category = params.get("category") ?? "";
  const filtered = ["category", "province", "verified", "maxPriceCents", "academy"].some((key) => params.get(key));
  const { data, error, loading, reload } = useApi<CreatorCard[]>(`/public/creators?${params}`);

  return (
    <div className="container stack-lg" style={{ padding: "40px 16px 0" }}>
      <div>
        <h1>Find a creator</h1>
        <p className="muted">Local photographers, videographers and producers. See their work, their reviews and their prices before you book.</p>
        <p className="small" style={{ marginTop: 8 }}>Not sure who you need? <Link to="/app/match">Describe the job and get suggestions</Link>.</p>
      </div>
      <div className="stack">
        <label className="input-prefix" style={{ maxWidth: 520 }}>
          <span><SearchIcon width={18} /></span>
          <span className="sr-only">Search creators</span>
          <input className="input" type="search" placeholder="Search by name, skill or city" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <div className="pill-scroll" role="group" aria-label="Category">
          <button type="button" className={`pill${category ? "" : " on"}`} aria-pressed={!category} onClick={() => set("category", "")}>All</button>
          {categories.map((entry) => (
            <button key={entry.id} type="button" className={`pill${category === entry.id ? " on" : ""}`} aria-pressed={category === entry.id}
              onClick={() => set("category", category === entry.id ? "" : entry.id)}>{entry.label}</button>
          ))}
        </div>
        <div className="filter-row">
          <label><span className="sr-only">Province</span>
            <select className="select" value={params.get("province") ?? ""} onChange={(e) => set("province", e.target.value)}>
              <option value="">All provinces</option>
              {provinces.map((province) => <option key={province}>{province}</option>)}
            </select>
          </label>
          <label><span className="sr-only">Price</span>
            <select className="select" value={params.get("maxPriceCents") ?? ""} onChange={(e) => set("maxPriceCents", e.target.value)}>
              {priceCaps.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label><span className="sr-only">Sort by</span>
            <select className="select" value={params.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}>
              {sorts.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={params.get("verified") === "1"} onChange={(e) => set("verified", e.target.checked ? "1" : "")} />
            <span>ID verified only</span></label>
          <label className="check"><input type="checkbox" checked={params.get("academy") === "1"} onChange={(e) => set("academy", e.target.checked ? "1" : "")} />
            <span>Academy graduates</span></label>
        </div>
      </div>
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.length === 0 && (
        <div className="card">
          <EmptyState icon={<SearchIcon />} title="No creators match"
            action={filtered ? <button type="button" className="btn btn-secondary" onClick={() => { setQuery(""); setParams({}, { replace: true }); }}>Clear filters</button> : undefined}>
            {filtered ? "Try another province, a higher price or a different category." : "Try a different word, like \"photo\" or a city."}
          </EmptyState>
        </div>
      )}
      {data && data.length > 0 && (
        <div className="grid-cards">
          {data.map((creator) => (
            <Link key={creator.handle} to={`/c/${creator.handle}`} className="card creator-card">
              {creator.coverUrl
                ? <img src={creator.coverUrl} alt="" loading="lazy" />
                : <div className="ph" style={{ display: "grid", placeItems: "center" }}><Avatar name={creator.displayName} src={creator.avatarUrl} /></div>}
              <div className="body">
                <div className="row">
                  <Avatar name={creator.displayName} src={creator.avatarUrl} small />
                  <div className="stack-sm" style={{ gap: 2 }}>
                    <span className="strong">{creator.displayName}</span>
                    {creator.idVerified && <span><VerifiedBadge verified /></span>}
                    <span className="small muted">{creator.discipline || categoryLabel(creator.categories?.[0])}</span>
                  </div>
                </div>
                <span className="row small" style={{ gap: 10, marginTop: 6 }}>
                  <Rating value={creator.rating} count={creator.reviewCount} />
                  {Boolean(creator.completedJobs) && <span className="muted">{creator.completedJobs} job{creator.completedJobs === 1 ? "" : "s"} done</span>}
                  {Boolean(creator.academyBadges) && <span className="row muted" style={{ gap: 4 }}><GradCapIcon width={14} />Academy ×{creator.academyBadges}</span>}
                </span>
                <span className="row-between small">
                  {creator.location || creator.province
                    ? <span className="row muted" style={{ gap: 4 }}><MapPinIcon width={14} />{creator.location || creator.province}</span> : <span />}
                  {creator.fromPriceCents !== null && <span className="strong">From {money(creator.fromPriceCents)}</span>}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
