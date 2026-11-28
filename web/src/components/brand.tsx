import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router";

/** The "rebook." wordmark. */
export function Wordmark({ to = "/", light = false, size }: { to?: string; light?: boolean; size?: number }) {
  return (
    <Link to={to} className={`wordmark${light ? " light" : ""}`} style={size ? { fontSize: size } : undefined} aria-label="rebook, home">
      rebook<span className="dot">.</span>
    </Link>
  );
}

/** The four-point sparkle from the brand board. */
export function Sparkle({ size = 24, color = "var(--sky)", className = "", style }:
  { size?: number; color?: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={`sparkle ${className}`} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={style}>
      <path d="M12 0C13 7 17 11 24 12C17 13 13 17 12 24C11 17 7 13 0 12C7 11 11 7 12 0Z" fill={color} />
    </svg>
  );
}

/**
 * A poster headline split into a solid part and an outlined part, e.g. PRO|TECTED.
 * Screen readers get the whole word once.
 */
export function PosterTitle({ solid, outline, as: Tag = "h1", className = "", style }:
  { solid: string; outline: string; as?: "h1" | "h2"; className?: string; style?: CSSProperties }) {
  return (
    <Tag className={`poster ${className}`} style={style} aria-label={`${solid}${outline}`}>
      <span aria-hidden="true">{solid}</span><span className="outline" aria-hidden="true">{outline}</span>
    </Tag>
  );
}

/**
 * A photo slot: `web/public/photos/<name>.jpg` (black-and-white, per the brand board) layered
 * over the halftone placeholder, so dropping a photo in needs no code change.
 */
// Photos that exist in web/public/photos. Any other slot name shows the halftone, never a 404.
const photos = new Set(["hero", "myths", "studio"]);

export function photoFill(name?: string): CSSProperties {
  const halftone = "radial-gradient(color-mix(in srgb, var(--ink) 30%, transparent) 1px, transparent 1.3px) 0 0 / 5px 5px, linear-gradient(180deg, var(--halftone-a), var(--halftone-b)) var(--halftone-mid)";
  const src = name && (name.startsWith("/") ? name : photos.has(name) ? `/photos/${name}.jpg` : undefined);
  return { background: src ? `url("${src}") center top / cover no-repeat, ${halftone}` : halftone };
}

/**
 * The brand's photo composition: dotted paper, a wine ellipse and an arch-framed
 * black-and-white photo. Until the team's photos land, the arch shows a halftone fill.
 */
export function Stage({ photo, height = 300, note, spark = "var(--blue)", className = "" }:
  { photo?: string; height?: number; note?: ReactNode; spark?: string | null; className?: string }) {
  return (
    <div className={`stage dotted ${className}`} style={{ height }}>
      <div className="ground" />
      <div className="arch" style={photoFill(photo)} />
      {note && <div className="note">{note}</div>}
      {spark && <Sparkle className="spark" size={28} color={spark} />}
    </div>
  );
}
