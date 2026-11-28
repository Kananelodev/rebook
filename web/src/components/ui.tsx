import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
  type ButtonHTMLAttributes, type ReactNode,
} from "react";
import { Link } from "react-router";
import { money, statusLabel, date } from "../lib/format.ts";
import type { BookingStatus, Terms } from "../lib/types.ts";
import { AlertIcon, CheckCircleIcon, CheckIcon, CopyIcon, InfoIcon, StarIcon, XIcon } from "./icons.tsx";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({ variant = "secondary", size, loading, block, children, className = "", disabled, ...rest }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm"; loading?: boolean; block?: boolean }) {
  return (
    <button type="button" className={`btn btn-${variant}${size ? ` btn-${size}` : ""}${block ? " btn-block" : ""} ${className}`}
      disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, error, optional, children }:
  { label: string; hint?: ReactNode; error?: string; optional?: boolean; children: ReactNode }) {
  return (
    <label className="field">
      <span className="label">{label}{optional && <span className="optional"> (optional)</span>}</span>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && <span className="error-text">{error}</span>}
    </label>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warning" | "error" | "success"; children: ReactNode }) {
  const Icon = tone === "success" ? CheckCircleIcon : tone === "info" ? InfoIcon : AlertIcon;
  return (
    <div className={`notice notice-${tone}`} role={tone === "error" ? "alert" : undefined}>
      <Icon />
      <div>{children}</div>
    </div>
  );
}

const chipTone: Record<string, string> = {
  requested: "info", accepted: "primary", delivered: "info", changes_requested: "warning", approved: "success",
  draft: "neutral", published: "success", hidden: "neutral", secured: "success",
};

export function StatusChip({ status, label }: { status: string; label?: string }) {
  return <span className={`chip chip-${chipTone[status] ?? "neutral"}`}>{label ?? statusLabel[status] ?? status}</span>;
}

export function Simulated() {
  return <span className="badge-sim" title="No real money moves in this MVP">Simulated</span>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return <span className="spinner" role="status" aria-label={label} />;
}

export function PageLoader() {
  return <div className="center-page"><Spinner /></div>;
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      {icon}
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <Notice tone="error">
      <div className="row-between">
        <span>{error.message}</span>
        {retry && <Button size="sm" variant="ghost" onClick={retry}>Try again</Button>}
      </div>
    </Notice>
  );
}

/**
 * Page title as a poster headline. `outline` is the outlined second half (STU|DIO);
 * a string `sub` is the serif tagline, anything else renders as a plain row.
 */
export function PageHead({ title, outline, sub, actions, back }:
  { title: string; outline?: string; sub?: ReactNode; actions?: ReactNode; back?: { to: string; label: string } }) {
  return (
    <>
      {back && <Link className="back" to={back.to}>← {back.label}</Link>}
      <div className="page-head">
        <div className="grow">
          <h1 aria-label={outline ? title + outline : undefined}>
            <span aria-hidden={outline ? true : undefined}>{title}</span>
            {outline && <span className="outline outline-ink" aria-hidden="true">{outline}</span>}
          </h1>
          {sub && (typeof sub === "string" ? <p className="sub">{sub}</p> : <div className="muted small" style={{ marginTop: 8 }}>{sub}</div>)}
        </div>
        {actions && <div className="row">{actions}</div>}
      </div>
    </>
  );
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} onCancel={onClose} aria-labelledby="modal-title">
      {open && (
        <>
          <div className="modal-head">
            <h3 id="modal-title" style={{ margin: 0 }}>{title}</h3>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><XIcon /></button>
          </div>
          <div className="modal-body">{children}</div>
        </>
      )}
    </dialog>
  );
}

// ---------- Toasts ----------
interface Toast { id: number; message: string; tone: "ok" | "error" }
const ToastContext = createContext<(message: string, tone?: "ok" | "error") => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((message: string, tone: "ok" | "error" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current.slice(-2), { id, message, tone }]);
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), tone === "error" ? 6000 : 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((toast) => <div key={toast.id} className={`toast${toast.tone === "error" ? " toast-error" : ""}`}>{toast.message}</div>)}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

export function CopyButton({ text, label = "Copy", size }: { text: string; label?: string; size?: "sm" }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  return (
    <Button size={size} variant="secondary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        toast("Couldn't copy. Select the text and copy it manually.", "error");
      }
    }}>
      {copied ? <CheckIcon /> : <CopyIcon />}{copied ? "Copied" : label}
    </Button>
  );
}

// ---------- Booking pieces ----------

/** Fee · Scope · Usage rights · Deadline — the same block on offer, booking and payout screens. */
export function MoneySummary({ terms }: { terms: Pick<Terms, "feeCents" | "currency" | "scope" | "usageRights"> & { deadline?: string } }) {
  return (
    <dl className="money">
      <div><dt>Fee</dt><dd className="fee">{money(terms.feeCents, terms.currency)}</dd></div>
      <div><dt>Scope</dt><dd>{terms.scope}</dd></div>
      <div><dt>Usage rights</dt><dd>{terms.usageRights}</dd></div>
      <div><dt>Deadline</dt><dd>{terms.deadline ? date(terms.deadline) : "You choose"}</dd></div>
    </dl>
  );
}

const steps: { key: BookingStatus; label: string }[] = [
  { key: "requested", label: "Requested" },
  { key: "accepted", label: "Accepted" },
  { key: "delivered", label: "Delivered" },
  { key: "approved", label: "Approved" },
];

export function BookingStepper({ status }: { status: BookingStatus }) {
  const current = status === "changes_requested" ? 2 : steps.findIndex((step) => step.key === status);
  return (
    <ol className="stepper" aria-label="Booking progress">
      {steps.map((step, index) => {
        const changes = status === "changes_requested" && index === 2;
        const state = changes ? "warn" : index <= current ? (index === current && status !== "approved" ? "current" : "done") : "";
        return (
          <li key={step.key} className={state} aria-current={index === current ? "step" : undefined}>
            {changes ? "Changes requested" : step.label}
          </li>
        );
      })}
    </ol>
  );
}

/** A read-only star rating, e.g. "4.8 ★ (12)". Nothing when there are no reviews yet. */
export function Rating({ value, count, size = 14 }: { value: number | null | undefined; count?: number; size?: number }) {
  if (value === null || value === undefined || !count) return null;
  return (
    <span className="rating" aria-label={`Rated ${value} out of 5 from ${count} review${count === 1 ? "" : "s"}`}>
      <StarIcon width={size} height={size} aria-hidden="true" />
      <span className="strong">{value.toFixed(1)}</span>
      <span className="subtle">({count})</span>
    </span>
  );
}

/** Five tappable stars for leaving a rating. */
export function StarInput({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button key={star} type="button" role="radio" aria-checked={value === star} aria-label={`${star} star${star === 1 ? "" : "s"}`}
          className={star <= value ? "on" : ""} onClick={() => onChange(star)}>
          <StarIcon width={30} height={30} />
        </button>
      ))}
    </div>
  );
}

/** Trust badge: shown wherever a person or business has passed verification. */
export function VerifiedBadge({ kind = "id", verified }: { kind?: "id" | "business"; verified?: boolean }) {
  if (!verified) return null;
  return (
    <span className="badge-verified" title={kind === "business"
      ? "Business registration checked by Rebook" : "Identity checked by Rebook"}>
      <CheckIcon />{kind === "business" ? "Business verified" : "ID verified"}
    </span>
  );
}
