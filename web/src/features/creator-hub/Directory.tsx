import { useEffect, useState } from "react";
import { Link } from "react-router";
import { money } from "../../lib/format.ts";
import { Avatar } from "../../components/Avatar.tsx";
import type { CreatorCard } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { MapPinIcon, SearchIcon } from "../../components/icons.tsx";
import { EmptyState, ErrorState, Spinner, VerifiedBadge } from "../../components/ui.tsx";

export function Directory() {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const { data, error, loading, reload } = useApi<CreatorCard[]>(`/public/creators?q=${encodeURIComponent(debounced)}`);

  return (
    <div className="container stack-lg" style={{ padding: "40px 16px 0" }}>
      <div>
        <h1>Find a creator</h1>
        <p className="muted">Photographers, videographers and producers with work you can see and prices you can book.</p>
      </div>
      <label className="input-prefix" style={{ maxWidth: 520 }}>
        <span><SearchIcon width={18} /></span>
        <span className="sr-only">Search creators</span>
        <input className="input" type="search" placeholder="Search by name, skill or city" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.length === 0 && (
        <div className="card"><EmptyState icon={<SearchIcon />} title="No creators match that search">Try a different word, like "photo" or a city.</EmptyState></div>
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
                    <span className="small muted">{creator.discipline}</span>
                  </div>
                </div>
                <span className="row-between small">
                  {creator.location ? <span className="row muted" style={{ gap: 4 }}><MapPinIcon width={14} />{creator.location}</span> : <span />}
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
