// Client for the Rebook API. The session lives in an HttpOnly cookie set by the server.

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string | undefined, message?: string) {
    super(message || "Something went wrong. Please try again.");
  }
}

interface Options {
  method?: string;
  json?: unknown;
  body?: BodyInit;
  headers?: Record<string, string>;
  raw?: boolean;
}

export async function api<T = unknown>(path: string, { method = "GET", json, body, headers = {}, raw = false }: Options = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api" + path, {
      method,
      credentials: "same-origin",
      headers: {
        ...(method !== "GET" ? { "x-requested-with": "rebook" } : {}),
        ...(json !== undefined ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : body,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach Rebook. Check your connection and try again.");
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => ({}));
    if (response.status === 401) window.dispatchEvent(new Event("rebook:signed-out"));
    throw new ApiError(response.status, problem.code, problem.message);
  }
  if (response.status === 204) return undefined as T;
  if (raw) return (await response.blob()) as T;
  return response.json() as Promise<T>;
}

/** Uploads raw file bytes (the API fingerprints exactly what was sent). */
export function uploadFile<T>(path: string, file: Blob): Promise<T> {
  return api<T>(path, { method: "POST", body: file, headers: { "content-type": "application/octet-stream" } });
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadFile(path: string, filename: string) {
  saveBlob(await api<Blob>(path, { raw: true }), filename);
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
