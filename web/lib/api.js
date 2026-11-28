// Tiny API client for the local demo server. The session token lives in
// sessionStorage, so it is per-tab and cleared when the tab closes.

const tokenKey = "rebook.session";
const nameKey = "rebook.displayName";

function storage() {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export const session = {
  get token() {
    return storage()?.getItem(tokenKey) ?? "";
  },
  get displayName() {
    return storage()?.getItem(nameKey) ?? "";
  },
  save(token, displayName) {
    storage()?.setItem(tokenKey, token);
    storage()?.setItem(nameKey, displayName);
  },
  clear() {
    storage()?.removeItem(tokenKey);
    storage()?.removeItem(nameKey);
  },
};

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message || "Something went wrong. Please try again.");
    this.status = status;
    this.code = code;
  }
}

/** Calls /demo/*; returns parsed JSON, a Blob (raw: true) or undefined for 204. */
export async function api(path, { method = "GET", json, body, headers = {}, raw = false } = {}) {
  const response = await fetch("/demo" + path, {
    method,
    headers: {
      ...(session.token ? { authorization: `Bearer ${session.token}` } : {}),
      ...(json !== undefined ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : body,
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    if (response.status === 401) session.clear();
    throw new ApiError(response.status, problem.code, problem.message);
  }
  if (response.status === 204) return undefined;
  if (raw) return response.blob();
  return response.json();
}

/** Saves a Blob to the user's device under the given name. */
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
