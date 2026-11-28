import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { isCreator, useAuth } from "../../lib/auth.tsx";
import { money, parseRand } from "../../lib/format.ts";
import type { Asset, HubOwnView, PortfolioItem, Profile, PublicHub, Service, TrustStatus } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { CheckCircleIcon, CircleIcon, ImageIcon, PlusIcon, ShieldIcon } from "../../components/icons.tsx";
import {
  Button, CopyButton, EmptyState, ErrorState, Field, Modal, Notice, PageHead, PageLoader, StatusChip, useToast,
} from "../../components/ui.tsx";
import { HubView } from "./HubView.tsx";
import { categories, provinces } from "../../lib/catalog.ts";

type Tab = "profile" | "portfolio" | "services" | "publish";
const imageName = /\.(png|jpe?g|webp|gif)$/i;

export function HubEditor() {
  return (
    <RoleGate allow={isCreator} message="The Creator Hub is for creator accounts.">
      <Editor />
    </RoleGate>
  );
}

function Editor() {
  const { data, error, loading, reload, setData } = useApi<HubOwnView>("/hub");
  const [tab, setTab] = useState<Tab>("profile");
  const { refresh, config } = useAuth();

  useEffect(() => {
    // Send creators with a finished profile straight to what's missing.
    if (data?.profile && tab === "profile") {
      if (!data.checklist.portfolio) setTab("portfolio");
      else if (!data.checklist.service) setTab("services");
      else setTab("publish");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(data)]);

  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;

  const tabs: { key: Tab; label: string; done: boolean }[] = [
    { key: "profile", label: "Profile", done: data.checklist.profile },
    { key: "portfolio", label: "Portfolio", done: data.checklist.portfolio },
    { key: "services", label: "Services", done: data.checklist.service },
    { key: "publish", label: "Preview & publish", done: data.checklist.published },
  ];

  return (
    <>
      <PageHead
        title="Creator Hub"
        sub="Your professional page: work and services, not follower counts."
        actions={data.profile?.published && <Link className="btn btn-secondary btn-sm" to={`/c/${data.profile.handle}`}>View public page</Link>}
      />
      {config.creatorReviewEnabled && <p><Link to="/app/creator-review">Creator Q&A and review status</Link></p>}
      <div className="tabs" role="tablist">
        {tabs.map((entry) => (
          <button key={entry.key} type="button" role="tab" aria-selected={tab === entry.key} onClick={() => setTab(entry.key)}>
            {entry.done ? "✓ " : ""}{entry.label}
          </button>
        ))}
      </div>
      {tab === "profile" && <ProfileForm profile={data.profile} onSaved={async (profile) => {
        setData({ ...data, profile, checklist: { ...data.checklist, profile: Boolean(profile.discipline && profile.bio) } });
        await refresh();
        void reload();
        setTab(data.checklist.portfolio ? "services" : "portfolio");
      }} />}
      {tab === "portfolio" && <Portfolio items={data.items} reload={reload} />}
      {tab === "services" && <Services services={data.services} reload={reload} />}
      {tab === "publish" && <Publish data={data} reload={reload} />}
    </>
  );
}

// ---------------------------------------------------------------------------

function ProfileForm({ profile, onSaved }: { profile: Profile | null; onSaved: (profile: Profile) => void }) {
  const { me } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({
    handle: profile?.handle ?? suggestHandle(me?.displayName ?? ""),
    displayName: profile?.displayName ?? me?.displayName ?? "",
    discipline: profile?.discipline ?? "",
    location: profile?.location ?? "",
    category: profile?.category ?? "",
    province: profile?.province ?? "",
    bio: profile?.bio ?? "",
    links: profile?.links ?? [],
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: "handle" | "displayName" | "discipline" | "location" | "category" | "province" | "bio") =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = await api<Profile>("/hub/profile", {
        method: "PUT", json: { ...form, links: form.links.filter((link) => link.label.trim() || link.url.trim()) },
      });
      toast("Profile saved.");
      onSaved(saved);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={submit} noValidate>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid-2">
        <Field label="Name on your page">
          <input className="input" value={form.displayName} onChange={set("displayName")} maxLength={80} required />
        </Field>
        <Field label="Your link" hint={`${window.location.host}/c/${form.handle || "your-name"}`}>
          <input className="input" value={form.handle} onChange={(e) => setForm({ ...form, handle: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") })}
            maxLength={32} required autoCapitalize="off" spellCheck={false} />
        </Field>
        <Field label="What you do" hint="For example: Photographer, Podcast producer, Videographer.">
          <input className="input" value={form.discipline} onChange={set("discipline")} maxLength={80} />
        </Field>
        <Field label="Where you work" optional>
          <input className="input" value={form.location} onChange={set("location")} maxLength={80} placeholder="Soweto, Johannesburg" />
        </Field>
        <Field label="Main category" hint="Clients filter the directory by this, and it decides which jobs you see first.">
          <select className="select" value={form.category} onChange={set("category")}>
            <option value="">Choose a category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
        </Field>
        <Field label="Province">
          <select className="select" value={form.province} onChange={set("province")}>
            <option value="">Choose a province</option>
            {provinces.map((province) => <option key={province}>{province}</option>)}
          </select>
        </Field>
      </div>
      <Field label="About you" hint="Two or three sentences about the work you do and who you do it for.">
        <textarea className="textarea" value={form.bio} onChange={set("bio")} maxLength={1000} />
      </Field>
      <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="strong small" style={{ marginBottom: 6 }}>Links <span className="subtle">(optional, up to 6)</span></legend>
        {form.links.map((link, index) => (
          <div key={index} className="row" style={{ alignItems: "stretch" }}>
            <input className="input" style={{ maxWidth: 180 }} placeholder="Label" aria-label="Link label" value={link.label} maxLength={40}
              onChange={(e) => setForm({ ...form, links: form.links.map((l, i) => i === index ? { ...l, label: e.target.value } : l) })} />
            <input className="input grow" type="url" placeholder="https://…" aria-label="Link address" value={link.url}
              onChange={(e) => setForm({ ...form, links: form.links.map((l, i) => i === index ? { ...l, url: e.target.value } : l) })} />
            <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, links: form.links.filter((_, i) => i !== index) })}>Remove</Button>
          </div>
        ))}
        {form.links.length < 6 && (
          <div><Button size="sm" variant="ghost" onClick={() => setForm({ ...form, links: [...form.links, { label: "", url: "" }] })}><PlusIcon />Add link</Button></div>
        )}
      </fieldset>
      <div><Button type="submit" variant="primary" loading={busy}>Save profile</Button></div>
    </form>
  );
}

function suggestHandle(name: string) {
  return name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32);
}

// ---------------------------------------------------------------------------

const permissionText = "I made this work, or I have permission to publish it, and anyone recognisable in it has agreed to be shown.";

function Portfolio({ items, reload }: { items: PortfolioItem[]; reload: () => void }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [publishing, setPublishing] = useState<PortfolioItem | null>(null);
  const [busyId, setBusyId] = useState("");

  async function act(item: PortfolioItem, action: () => Promise<unknown>, done: string) {
    setBusyId(item.id);
    try {
      await action();
      toast(done);
      reload();
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="stack">
      <Notice tone="info">
        Portfolio items come from your Vault. Publishing makes a separate public copy. Your original stays private, and unpublishing removes the copy.
      </Notice>
      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Portfolio</h2>
          <Button variant="primary" size="sm" onClick={() => setAdding(true)}><PlusIcon />Add from Vault</Button>
        </div>
        {items.length === 0 ? (
          <EmptyState icon={<ImageIcon />} title="No portfolio items yet"
            action={<Button variant="secondary" onClick={() => setAdding(true)}>Choose from your Vault</Button>}>
            Pick your best images from the Vault. Two or three strong pieces are enough to start.
          </EmptyState>
        ) : (
          <ul className="list">
            {items.map((item) => (
              <li key={item.id} className="row" style={{ alignItems: "center" }}>
                <img className="thumb" src={`/api/hub/items/${item.id}/media`} alt="" loading="lazy" />
                <div className="grow">
                  <span className="strong">{item.title}</span>
                  {item.caption && <><br /><span className="small muted">{item.caption}</span></>}
                </div>
                <StatusChip status={item.published ? "published" : "hidden"} label={item.published ? "Public" : "Hidden"} />
                {item.published ? (
                  <Button size="sm" variant="ghost" loading={busyId === item.id}
                    onClick={() => act(item, () => api(`/hub/items/${item.id}/unpublish`, { method: "POST" }), "Removed from your public page.")}>Unpublish</Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setPublishing(item)}>Publish</Button>
                )}
                <Button size="sm" variant="ghost" disabled={busyId === item.id}
                  onClick={() => act(item, () => api(`/hub/items/${item.id}`, { method: "DELETE" }), "Removed. The Vault original is untouched.")}>Remove</Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <AddFromVault open={adding} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); reload(); }} />
      <PublishItem item={publishing} onClose={() => setPublishing(null)} onDone={() => { setPublishing(null); reload(); }} />
    </div>
  );
}

function AddFromVault({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const toast = useToast();
  const { data, loading } = useApi<{ assets: Asset[] }>(open ? "/vault/assets" : null);
  const images = (data?.assets ?? []).filter((asset) => imageName.test(asset.filename));
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setSelected("");
      setTitle("");
      setCaption("");
      setPermission(false);
      setError("");
    }
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return setError("Choose an image from your Vault.");
    setBusy(true);
    setError("");
    try {
      await api("/hub/items", { method: "POST", json: { vaultAssetId: selected, title, caption, permissionConfirmed: permission } });
      toast(permission ? "Published to your portfolio." : "Added as hidden. Publish it when you're ready.");
      onAdded();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Add from your Vault" onClose={onClose}>
      {loading ? <PageLoader /> : images.length === 0 ? (
        <EmptyState icon={<ShieldIcon />} title="No images in your Vault yet" action={<Link className="btn btn-primary" to="/app/vault">Upload to Vault</Link>}>
          Upload a PNG, JPEG, WebP or GIF to your Vault first.
        </EmptyState>
      ) : (
        <form className="stack" onSubmit={submit}>
          {error && <Notice tone="error">{error}</Notice>}
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="strong small" style={{ marginBottom: 8 }}>Choose an image</legend>
            <div className="portfolio" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
              {images.map((asset) => (
                <label key={asset.id} className="choice" style={{ padding: 6 }}>
                  <input type="radio" name="asset" value={asset.id} checked={selected === asset.id} onChange={() => {
                    setSelected(asset.id);
                    if (!title) setTitle(asset.project ?? asset.filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
                  }} />
                  <img src={`/api/vault/assets/${asset.id}/preview`} alt="" style={{ aspectRatio: "1", objectFit: "cover", borderRadius: "var(--radius-sm)" }} />
                  <span className="caption break">{asset.filename}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Title"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required /></Field>
          <Field label="Caption" optional><input className="input" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} /></Field>
          <label className="check"><input type="checkbox" checked={permission} onChange={(e) => setPermission(e.target.checked)} />
            <span><strong>Publish now.</strong> {permissionText}</span></label>
          <Button type="submit" variant="primary" loading={busy}>{permission ? "Publish to portfolio" : "Add as hidden"}</Button>
        </form>
      )}
    </Modal>
  );
}

function PublishItem({ item, onClose, onDone }: { item: PortfolioItem | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [permission, setPermission] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPermission(false);
  }, [item]);
  return (
    <Modal open={Boolean(item)} title="Publish to your Creator Hub" onClose={onClose}>
      {item && (
        <div className="stack">
          <div className="row">
            <img className="thumb" src={`/api/hub/items/${item.id}/media`} alt="" />
            <span className="strong">{item.title}</span>
          </div>
          <p className="muted small">A public copy will be shown on your page. Your Vault original stays private.</p>
          <label className="check"><input type="checkbox" checked={permission} onChange={(e) => setPermission(e.target.checked)} /><span>{permissionText}</span></label>
          <Button variant="primary" disabled={!permission} loading={busy} onClick={async () => {
            setBusy(true);
            try {
              await api(`/hub/items/${item.id}/publish`, { method: "POST", json: { permissionConfirmed: true } });
              toast("Published.");
              onDone();
            } catch (failure) {
              toast(errorMessage(failure), "error");
            } finally {
              setBusy(false);
            }
          }}>Publish</Button>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------

function Services({ services, reload }: { services: Service[]; reload: () => void }) {
  const toast = useToast();
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const { data: trust } = useApi<TrustStatus>("/trust/me");
  const [busyId, setBusyId] = useState("");
  return (
    <div className="stack">
      {trust && !trust.idVerified && (
        <Notice tone="warning">Clients book creators they can trust. <Link to="/app/verify">Verify your ID</Link> to publish services. You can still prepare them as drafts.</Notice>
      )}
      <div className="card">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Services</h2>
          <Button variant="primary" size="sm" onClick={() => setEditing("new")}><PlusIcon />Add service</Button>
        </div>
        {services.length === 0 ? (
          <EmptyState title="No services yet" action={<Button onClick={() => setEditing("new")}>Add your first service</Button>}>
            A clear service with a price makes it easy for businesses to book you.
          </EmptyState>
        ) : (
          <ul className="list">
            {services.map((service) => (
              <li key={service.id} className="row" style={{ alignItems: "flex-start" }}>
                <div className="grow stack-sm" style={{ gap: 2 }}>
                  <span className="strong">{service.title}</span>
                  <span className="small muted">{service.deliverables} · {service.turnaroundDays} days</span>
                  <span className="small muted">Usage: {service.usageRights}</span>
                </div>
                <span className="strong">{money(service.priceCents)}</span>
                <StatusChip status={service.published ? "published" : "hidden"} label={service.published ? "Public" : "Hidden"} />
                <span className="row" style={{ gap: 4 }}>
                  <Button size="sm" variant="ghost" loading={busyId === service.id} onClick={async () => {
                    setBusyId(service.id);
                    try {
                      await api(`/hub/services/${service.id}/publish`, { method: "POST", json: { published: !service.published } });
                      toast(service.published ? "Service hidden." : "Service is now bookable.");
                      reload();
                    } catch (failure) {
                      toast(errorMessage(failure), "error");
                    } finally {
                      setBusyId("");
                    }
                  }}>{service.published ? "Hide" : "Publish"}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(service)}>Edit</Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ServiceForm service={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    </div>
  );
}

function ServiceForm({ service, onClose, onSaved }: { service: Service | "new" | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const existing = service && service !== "new" ? service : null;
  const blank = { title: "", price: "", description: "", deliverables: "", usageRights: "", turnaroundDays: "7", category: "", published: true };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setError("");
    setForm(existing ? {
      title: existing.title, price: (existing.priceCents / 100).toFixed(2), description: existing.description,
      deliverables: existing.deliverables, usageRights: existing.usageRights,
      turnaroundDays: String(existing.turnaroundDays), category: existing.category ?? "", published: Boolean(existing.published),
    } : blank);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service]);

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const priceCents = parseRand(form.price);
    if (priceCents === undefined || priceCents <= 0) return setError("Enter a price in rand, for example 450 or 450.00.");
    setBusy(true);
    setError("");
    const body = {
      title: form.title, priceCents, description: form.description, deliverables: form.deliverables,
      usageRights: form.usageRights, turnaroundDays: Number(form.turnaroundDays), category: form.category, published: form.published,
    };
    try {
      if (existing) await api(`/hub/services/${existing.id}`, { method: "PUT", json: body });
      else await api("/hub/services", { method: "POST", json: body });
      toast(existing ? "Service updated." : "Service added.");
      onSaved();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={service !== null} title={existing ? "Edit service" : "Add a service"} onClose={onClose}>
      <form className="stack" onSubmit={submit} noValidate>
        {error && <Notice tone="error">{error}</Notice>}
        <Field label="Service name"><input className="input" value={form.title} onChange={set("title")} maxLength={80} placeholder="Small business photo shoot" required /></Field>
        <div className="grid-2">
          <Field label="Price" hint="What the client pays you. A 10% platform fee applies.">
            <span className="input-prefix"><span>R</span>
              <input className="input" inputMode="decimal" value={form.price} onChange={set("price")} placeholder="500.00" required /></span>
          </Field>
          <Field label="Turnaround (days)">
            <input className="input" type="number" min={1} max={90} value={form.turnaroundDays} onChange={set("turnaroundDays")} />
          </Field>
        </div>
        <Field label="Category" optional>
          <select className="select" value={form.category} onChange={set("category")}>
            <option value="">Same as my main category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
          </select>
        </Field>
        <Field label="What the client gets"><input className="input" value={form.deliverables} onChange={set("deliverables")} maxLength={300} placeholder="10 edited photos (landscape and vertical)" required /></Field>
        <Field label="Usage rights" hint="Where and for how long the client may use the work.">
          <input className="input" value={form.usageRights} onChange={set("usageRights")} maxLength={300} placeholder="Website and social media, 12 months" required />
        </Field>
        <Field label="Description" optional><textarea className="textarea" value={form.description} onChange={set("description")} maxLength={600} /></Field>
        {!existing && (
          <label className="check"><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} />
            <span>Show on my public page so clients can book it</span></label>
        )}
        <Button type="submit" variant="primary" loading={busy}>{existing ? "Save changes" : "Add service"}</Button>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------

function Publish({ data, reload }: { data: HubOwnView; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const profile = data.profile;
  const { data: live } = useApi<PublicHub>(profile?.published ? `/public/creators/${profile.handle}` : null);
  if (!profile) {
    return <div className="card"><EmptyState title="Save your profile first">Your page needs a name and a link before you can preview it.</EmptyState></div>;
  }
  const url = `${window.location.origin}/c/${profile.handle}`;
  const preview: PublicHub = {
    handle: profile.handle, displayName: profile.displayName, discipline: profile.discipline, location: profile.location,
    bio: profile.bio, links: profile.links, completedJobs: live?.completedJobs ?? 0, reviews: live?.reviews,
    category: profile.category, province: profile.province,
    avatarUrl: live?.avatarUrl ?? data.avatarUrl,
    items: data.items.filter((item) => item.published).map((item) => ({
      id: item.id, title: item.title, caption: item.caption, mediaUrl: `/api/hub/items/${item.id}/media`,
    })),
    services: data.services.filter((service) => service.published),
  };
  const steps = [
    { done: data.checklist.profile, label: "Profile with what you do and a short bio" },
    { done: data.checklist.portfolio, label: "At least one published portfolio item" },
    { done: data.checklist.service, label: "At least one bookable service" },
  ];

  return (
    <div className="stack-lg">
      <div className="grid-2">
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Ready to share?</h2>
          <ul className="checklist">
            {steps.map((step) => (
              <li key={step.label} className={step.done ? "done" : "todo"}>
                {step.done ? <CheckCircleIcon /> : <CircleIcon />}
                <span><span className="sr-only">{step.done ? "Done: " : "To do: "}</span>{step.label}</span>
              </li>
            ))}
          </ul>
          <Button variant={profile.published ? "secondary" : "primary"} loading={busy} onClick={async () => {
            setBusy(true);
            try {
              await api("/hub/publish", { method: "POST", json: { published: !profile.published } });
              toast(profile.published ? "Your page is now private." : "Your Creator Hub is live!");
              reload();
            } catch (failure) {
              toast(errorMessage(failure), "error");
            } finally {
              setBusy(false);
            }
          }}>{profile.published ? "Make page private" : "Publish my page"}</Button>
        </div>
        <div className="card stack">
          <h2 style={{ margin: 0 }}>Your link</h2>
          {profile.published ? (
            <>
              <p className="muted small">Share it anywhere: WhatsApp, your email signature, your social bios. It works without an account.</p>
              <div className="copy-row"><input className="input" readOnly value={url} aria-label="Your public link" onFocus={(e) => e.target.select()} /><CopyButton text={url} /></div>
              <Link className="btn btn-ghost btn-sm" to={`/c/${profile.handle}`} style={{ alignSelf: "flex-start" }}>Open public page</Link>
            </>
          ) : (
            <p className="muted small">Your page is private. Publish it to get a shareable link: <span className="mono">{url}</span></p>
          )}
        </div>
      </div>
      <section aria-labelledby="preview-heading" className="stack">
        <h2 id="preview-heading" style={{ margin: 0 }}>Preview</h2>
        <p className="muted small" style={{ marginTop: -8 }}>Exactly what visitors see. Hidden items and services aren't shown.</p>
        <div className="preview-frame"><HubView hub={preview} preview /></div>
      </section>
    </div>
  );
}
