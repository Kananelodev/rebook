/**
 * Faux product UI for the landing demos. Built from the app's own styles
 * (badges, ratings, chips, bubbles) so the page shows what the product
 * really looks like. Decorative: callers hide it from screen readers and
 * give a one-line summary instead.
 */
import type { ReactNode } from "react";
import { CheckIcon, FingerprintIcon, LockIcon, MapPinIcon, SearchIcon, StarIcon } from "../../components/icons.tsx";

export const people = {
  thando: { name: "Thando Mokoena", does: "Photographer", where: "Soweto", from: "R500", avatar: "/assets/avatars/thando-mokoena.jpg" },
  naledi: { name: "Naledi Khumalo", does: "Podcast producer", where: "Durban", from: "R800", avatar: "/assets/avatars/naledi-khumalo.jpg" },
  sipho: { name: "Dlamini Car Wash", does: "Sipho Dlamini", where: "Soweto", from: "", avatar: "/assets/avatars/sipho-dlamini.jpg" },
};

export function Phone({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="lp-phone">
      <div className="lp-phone-bar"><span className="lp-wordmark">rebook.</span>{label && <span className="lp-phone-label">{label}</span>}</div>
      <div className="lp-phone-screen">{children}</div>
    </div>
  );
}

export function Badge({ kind = "id" }: { kind?: "id" | "business" }) {
  return <span className="badge-verified"><CheckIcon />{kind === "business" ? "Business verified" : "ID verified"}</span>;
}

export function Stars({ value = "5.0", count = 1 }: { value?: string; count?: number }) {
  return (
    <span className="rating"><StarIcon width={13} height={13} /><span className="strong">{value}</span><span className="subtle">({count})</span></span>
  );
}

export function CreatorCard({ who, badge, extra }: { who: keyof typeof people; badge?: ReactNode; extra?: ReactNode }) {
  const person = people[who];
  return (
    <div className="lp-card">
      <img className="lp-avatar" src={person.avatar} alt="" />
      <div className="lp-card-body">
        <span className="strong">{person.name}</span>
        <span className="small muted">{person.does}</span>
        <span className="lp-card-meta">{badge ?? <Badge />}<Stars /></span>
        <span className="lp-card-meta small">
          <span className="muted"><MapPinIcon width={12} /> {person.where}</span>
          {person.from && <span className="strong">From {person.from}</span>}
        </span>
        {extra}
      </div>
    </div>
  );
}

export function SearchBar({ text }: { text: string }) {
  return <div className="lp-search"><SearchIcon width={14} /><span>{text}</span></div>;
}

export function Chip({ tone, children }: { tone: "ok" | "info" | "wine"; children: ReactNode }) {
  return <span className={`chip ${tone === "ok" ? "chip-success" : tone === "info" ? "chip-info" : "chip-primary"}`}>{children}</span>;
}

export function Secured({ text = "Payment secured until you approve" }: { text?: string }) {
  return <div className="lp-secured"><LockIcon width={14} /><span>{text}</span><span className="badge-sim">Simulated</span></div>;
}

export function Fingerprint({ name }: { name: string }) {
  return (
    <div className="lp-file">
      <span className="strong small">{name}</span>
      <span className="lp-hash"><FingerprintIcon width={12} /> 9f2c…a41e</span>
    </div>
  );
}

export function FauxButton({ children, light }: { children: ReactNode; light?: boolean }) {
  return <span className={`lp-fbtn${light ? " light" : ""}`}>{children}</span>;
}
