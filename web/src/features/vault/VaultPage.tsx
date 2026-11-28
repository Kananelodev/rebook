import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { downloadFile, errorMessage, uploadFile } from "../../lib/api.ts";
import { isCreator } from "../../lib/auth.tsx";
import { bytes, dateTime, sha256Hex } from "../../lib/format.ts";
import type { Asset } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { DownloadIcon, FileIcon, FingerprintIcon, LockIcon, ShieldIcon, UploadIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, Field, Notice, PageHead, PageLoader, useToast } from "../../components/ui.tsx";

const maxBytes = 5 * 1024 * 1024;
const imageName = /\.(png|jpe?g|webp|gif)$/i;

interface VaultList {
  notice: string;
  usage: { count: number; bytes: number; maxCount: number; maxBytes: number };
  assets: Asset[];
}

export function VaultPage() {
  return (
    <RoleGate allow={isCreator} message="The Creator Vault is for creator accounts.">
      <Vault />
    </RoleGate>
  );
}

function Vault() {
  const { data, error, loading, reload } = useApi<VaultList>("/vault/assets");
  const toast = useToast();
  const [exporting, setExporting] = useState(false);

  if (loading && !data) return <PageLoader />;
  return (
    <>
      <PageHead
        title="Creator Vault"
        sub="A private, portable archive of your original work. Only you can see these files."
        actions={data && data.assets.length > 0 && (
          <Button loading={exporting} onClick={async () => {
            setExporting(true);
            try {
              await downloadFile("/vault/export", `rebook-vault-${new Date().toISOString().slice(0, 10)}.json`);
              toast(`Exported ${data.assets.length} original${data.assets.length === 1 ? "" : "s"} with their records.`);
            } catch (failure) {
              toast(errorMessage(failure), "error");
            } finally {
              setExporting(false);
            }
          }}><DownloadIcon />Export archive</Button>
        )}
      />
      {error && <ErrorState error={error} retry={reload} />}
      {data && (
        <div className="stack-lg">
          <Notice tone="info">
            <span className="row" style={{ gap: 6 }}><LockIcon width={16} /> <strong>Private by default.</strong></span>
            {data.notice}
          </Notice>
          <UploadCard onUploaded={reload} usage={data.usage} />
          <section className="card" aria-labelledby="originals">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h2 id="originals" style={{ margin: 0 }}>Your originals</h2>
              <span className="subtle">{data.usage.count} file{data.usage.count === 1 ? "" : "s"}</span>
            </div>
            {data.assets.length === 0 ? (
              <EmptyState icon={<ShieldIcon />} title="No originals yet">
                Upload your first file above. It will be fingerprinted and kept private.
              </EmptyState>
            ) : (
              <ul className="list">{data.assets.map((asset) => <AssetRow key={asset.id} asset={asset} />)}</ul>
            )}
          </section>
          <VerifyCard assets={data.assets} />
        </div>
      )}
    </>
  );
}

function UploadCard({ onUploaded, usage }: { onUploaded: () => void; usage: VaultList["usage"] }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [details, setDetails] = useState({ project: "", version: "", publicationUrl: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const percent = Math.min(100, Math.round((usage.bytes / usage.maxBytes) * 100));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!file) return setError("Choose a file to upload.");
    if (file.size === 0) return setError("That file is empty.");
    if (file.size > maxBytes) return setError("Files must be 5 MB or smaller.");
    const params = new URLSearchParams({ filename: file.name });
    for (const [key, value] of Object.entries(details)) if (value.trim()) params.set(key, value.trim());
    setBusy(true);
    try {
      const saved = await uploadFile<Asset>(`/vault/assets?${params}`, file);
      toast(`Saved ${saved.filename}. Fingerprint ${saved.sha256.slice(0, 12)}…`);
      setFile(null);
      setDetails({ project: "", version: "", publicationUrl: "" });
      if (fileInput.current) fileInput.current.value = "";
      onUploaded();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="upload-heading">
      <div className="row-between">
        <h2 id="upload-heading" style={{ margin: 0 }}>Upload an original</h2>
        <span className="subtle">{bytes(usage.bytes)} of {bytes(usage.maxBytes)} used</span>
      </div>
      <div className="meter" role="meter" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label="Vault storage used">
        <span style={{ width: `${percent}%` }} />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="File" hint="Up to 5 MB. Images can later be published to your Creator Hub.">
        <input ref={fileInput} className="input" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
      <div className="grid-2">
        <Field label="Project" optional>
          <input className="input" maxLength={120} placeholder="Car-wash shoot" value={details.project}
            onChange={(e) => setDetails({ ...details, project: e.target.value })} />
        </Field>
        <Field label="Version" optional>
          <input className="input" maxLength={120} placeholder="v1" value={details.version}
            onChange={(e) => setDetails({ ...details, version: e.target.value })} />
        </Field>
      </div>
      <Field label="Where it was published" optional hint="A link to the post, if it's already public.">
        <input className="input" type="url" maxLength={512} placeholder="https://…" value={details.publicationUrl}
          onChange={(e) => setDetails({ ...details, publicationUrl: e.target.value })} />
      </Field>
      <div><Button type="submit" variant="primary" loading={busy}><UploadIcon />Upload to Vault</Button></div>
    </form>
  );
}

function AssetRow({ asset }: { asset: Asset }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <li className="stack-sm">
      <div className="row" style={{ alignItems: "flex-start" }}>
        {imageName.test(asset.filename)
          ? <img className="thumb" src={`/api/vault/assets/${asset.id}/preview`} alt="" loading="lazy" />
          : <span className="thumb"><FileIcon /></span>}
        <div className="grow stack-sm" style={{ gap: 2 }}>
          <span className="strong break">{asset.filename}</span>
          <span className="subtle">
            {[asset.project, asset.version, bytes(asset.sizeBytes), `uploaded ${dateTime(asset.uploadedAt)}`].filter(Boolean).join(" · ")}
          </span>
          {asset.bookingId && (
            <span className="small">Delivered for a <Link to={`/app/bookings/${asset.bookingId}`}>booking</Link></span>
          )}
          <span className="hash" title="SHA-256 fingerprint"><FingerprintIcon width={14} height={14} style={{ verticalAlign: "-2px" }} /> {asset.sha256}</span>
          {asset.publicationUrl && (
            <a className="small break" href={asset.publicationUrl} target="_blank" rel="noopener noreferrer">{asset.publicationUrl}</a>
          )}
        </div>
        <Button size="sm" variant="ghost" loading={busy} aria-label={`Download ${asset.filename}`} onClick={async () => {
          setBusy(true);
          try {
            await downloadFile(`/vault/assets/${asset.id}/download`, asset.filename);
          } catch (failure) {
            toast(errorMessage(failure), "error");
          } finally {
            setBusy(false);
          }
        }}><DownloadIcon /><span className="hide-sm">Download</span></Button>
      </div>
    </li>
  );
}

function VerifyCard({ assets }: { assets: Asset[] }) {
  const [result, setResult] = useState<{ tone: "success" | "warning"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <section className="card stack" aria-labelledby="verify-heading">
      <div>
        <h2 id="verify-heading" style={{ marginBottom: 4 }}>Check a file against your Vault</h2>
        <p className="muted small">Pick a copy of a file. Its fingerprint is calculated on this device (nothing is uploaded) and compared with your records.</p>
      </div>
      <Field label="File to check">
        <input className="input" type="file" disabled={busy} onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return setResult(null);
          if (!globalThis.crypto?.subtle) {
            return setResult({ tone: "warning", text: "This browser can't calculate fingerprints here. Use https or localhost." });
          }
          setBusy(true);
          const hex = await sha256Hex(file);
          setBusy(false);
          const match = assets.find((asset) => asset.sha256 === hex);
          setResult(match
            ? { tone: "success", text: `Match: identical to "${match.filename}", uploaded ${dateTime(match.uploadedAt)}.` }
            : { tone: "warning", text: `No match. This file (${hex.slice(0, 12)}…) differs from everything in your Vault.` });
        }} />
      </Field>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
    </section>
  );
}
