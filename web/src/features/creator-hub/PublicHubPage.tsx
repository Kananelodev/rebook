import { useEffect } from "react";
import { Link, useParams } from "react-router";
import type { PublicHub } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { ShareIcon } from "../../components/icons.tsx";
import { CopyButton, EmptyState, ErrorState, PageLoader } from "../../components/ui.tsx";
import { HubView } from "./HubView.tsx";

export function PublicHubPage() {
  const { handle = "" } = useParams();
  const { data, error, loading, reload } = useApi<PublicHub>(`/public/creators/${encodeURIComponent(handle)}`);

  useEffect(() => {
    if (data) document.title = `${data.displayName} · ${data.discipline} · Rebook`;
    return () => {
      document.title = "Rebook";
    };
  }, [data]);

  if (loading && !data) return <PageLoader />;
  if (error) {
    return (
      <div className="container" style={{ padding: "48px 16px" }}>
        {"status" in error && (error as { status: number }).status === 404 ? (
          <div className="card">
            <EmptyState title="This Creator Hub isn't available" action={<Link className="btn btn-secondary" to="/creators">Browse creators</Link>}>
              The link may be wrong, or the creator has made their page private.
            </EmptyState>
          </div>
        ) : <ErrorState error={error} retry={reload} />}
      </div>
    );
  }
  if (!data) return null;
  const url = `${window.location.origin}/c/${data.handle}`;
  return (
    <div className="container" style={{ padding: "32px 16px 0", maxWidth: 960 }}>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <Link className="back" to="/creators" style={{ margin: 0 }}>← All creators</Link>
        <span className="row">
          {typeof navigator.share === "function" && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.share({ title: data.displayName, url }).catch(() => {})}>
              <ShareIcon />Share
            </button>
          )}
          <CopyButton size="sm" text={url} label="Copy link" />
        </span>
      </div>
      <HubView hub={data} />
    </div>
  );
}
