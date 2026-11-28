import { api, saveBlob, session } from "/web/lib/api.js";

const maxBytes = 5 * 1024 * 1024;
const $ = (id) => document.getElementById(id);
let assets = [];

if (!session.token) window.location.replace("/");

function show(element, message, kind = "") {
  element.textContent = message;
  element.className = `status ${kind}`;
}

function handleError(element, error) {
  if (error.status === 401) {
    window.location.replace("/");
    return;
  }
  show(element, error.message, "error");
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
}

function formatTime(iso) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function field(list, term, value) {
  const dt = document.createElement("dt");
  dt.textContent = term;
  const dd = document.createElement("dd");
  if (value instanceof Node) dd.append(value);
  else dd.textContent = value;
  list.append(dt, dd);
}

function renderAsset(asset) {
  const item = document.createElement("li");
  item.dataset.assetId = asset.id;

  const name = document.createElement("div");
  name.className = "asset-name";
  name.textContent = asset.filename;

  const summary = document.createElement("div");
  summary.className = "meta";
  summary.textContent = [asset.project, asset.version, formatBytes(asset.sizeBytes)]
    .filter(Boolean).join(" · ");

  const record = document.createElement("dl");
  record.className = "record";
  field(record, "Uploaded", formatTime(asset.uploadedAt));
  const hash = document.createElement("code");
  hash.className = "hash";
  hash.textContent = asset.sha256;
  field(record, "SHA-256", hash);
  if (asset.publicationUrl) {
    const link = document.createElement("a");
    link.href = asset.publicationUrl;
    link.rel = "noopener noreferrer";
    link.target = "_blank";
    link.textContent = asset.publicationUrl;
    field(record, "Published at", link);
  }

  const actions = document.createElement("div");
  actions.className = "actions";
  const download = document.createElement("button");
  download.type = "button";
  download.textContent = "Download original";
  download.addEventListener("click", async () => {
    download.disabled = true;
    try {
      saveBlob(await api(`/vault/assets/${encodeURIComponent(asset.id)}/download`, { raw: true }), asset.filename);
      show($("list-status"), `Downloaded ${asset.filename}.`, "ok");
    } catch (error) {
      handleError($("list-status"), error);
    } finally {
      download.disabled = false;
    }
  });
  actions.append(download);

  item.append(name, summary, record, actions);
  return item;
}

async function refresh() {
  try {
    const result = await api("/vault/assets");
    assets = result.assets;
    $("notice").textContent = result.notice;
    const list = $("assets");
    if (assets.length === 0) {
      const empty = document.createElement("li");
      empty.className = "empty";
      empty.textContent = "No originals yet. Upload your first file above.";
      list.replaceChildren(empty);
    } else {
      list.replaceChildren(...assets.map(renderAsset));
    }
    $("export").disabled = assets.length === 0;
  } catch (error) {
    handleError($("list-status"), error);
  }
}

$("upload").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = $("upload-status");
  const file = $("file").files[0];
  if (!file) return show(status, "Choose a file to upload.", "error");
  if (file.size === 0) return show(status, "That file is empty.", "error");
  if (file.size > maxBytes) return show(status, "Files must be 5 MiB or smaller.", "error");

  const params = new URLSearchParams({ filename: file.name });
  for (const key of ["project", "version", "publicationUrl"]) {
    const value = $(key).value.trim();
    if (value) params.set(key, value);
  }
  const button = $("upload-button");
  button.disabled = true;
  show(status, "Uploading and fingerprinting…");
  try {
    const saved = await api(`/vault/assets?${params}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: file,
    });
    show(status, `Saved ${saved.filename}. Fingerprint ${saved.sha256.slice(0, 12)}…`, "ok");
    event.target.reset();
    await refresh();
  } catch (error) {
    handleError(status, error);
  } finally {
    button.disabled = false;
  }
});

$("export").addEventListener("click", async () => {
  const button = $("export");
  button.disabled = true;
  try {
    const day = new Date().toISOString().slice(0, 10);
    saveBlob(await api("/vault/export", { raw: true }), `rebook-vault-${day}.json`);
    show($("list-status"), assets.length === 1
      ? "Exported 1 original with its record."
      : `Exported ${assets.length} originals with their records.`, "ok");
  } catch (error) {
    handleError($("list-status"), error);
  } finally {
    button.disabled = assets.length === 0;
  }
});

$("verify-file").addEventListener("change", async (event) => {
  const status = $("verify-status");
  const file = event.target.files[0];
  if (!file) return show(status, "");
  if (!globalThis.crypto?.subtle) {
    return show(status, "This browser cannot calculate fingerprints here. Open the demo on localhost.", "error");
  }
  show(status, "Calculating fingerprint…");
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const match = assets.find((asset) => asset.sha256 === hex);
  if (match) {
    show(status, `Match: identical to "${match.filename}", uploaded ${formatTime(match.uploadedAt)}.`, "ok");
  } else {
    show(status, `No match. This file (${hex.slice(0, 12)}…) differs from everything in your Vault.`, "error");
  }
});

$("who").textContent = session.displayName;
$("sign-out").addEventListener("click", async () => {
  try {
    await api("/sessions", { method: "DELETE" });
  } catch {
    // Signing out locally is enough for the demo.
  }
  session.clear();
  window.location.assign("/");
});

refresh();
