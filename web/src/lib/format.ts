/** "R 1 450.00" — rand symbol, space, thin thousands groups, two decimals (design guidelines). */
export function money(cents: number, currency = "ZAR"): string {
  const sign = cents < 0 ? "−" : "";
  const [whole, fraction] = (Math.abs(cents) / 100).toFixed(2).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}${currency === "ZAR" ? "R" : currency} ${grouped}.${fraction}`;
}

/** Parses "450", "450.5" or "1 450,00" into cents, or undefined. */
export function parseRand(text: string): number | undefined {
  const normalised = text.replace(/[R\s]/gi, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return undefined;
  return Math.round(Number(normalised) * 100);
}

export function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short" });
}

export function date(iso: string): string {
  return new Date(iso.length === 10 ? iso + "T00:00:00" : iso).toLocaleDateString("en-ZA", { dateStyle: "medium" });
}

export function bytes(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(2)} MB`;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("") || "?";
}

export function todayIso(offsetDays = 0): string {
  const day = new Date(Date.now() + offsetDays * 86400000);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
}

export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const statusLabel: Record<string, string> = {
  requested: "Requested",
  accepted: "Accepted",
  delivered: "Delivered",
  changes_requested: "Changes requested",
  approved: "Approved",
  draft: "Draft",
};
