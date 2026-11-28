/**
 * Trust and verification (marketplace core).
 *
 * Levels: 0 unverified → 1 contact verified (email + phone codes)
 *       → 2 ID verified (SA ID number + ID photo + selfie, reviewed by an admin).
 * Businesses are verified separately (CIPC number + proof), and only after the
 * manager's own ID is verified.
 *
 * POPIA: an explicit consent timestamp is required; documents are private,
 * readable by admins only, and deleted once a decision is made. Only their
 * SHA-256 fingerprints, the masked numbers and the decision are kept.
 */
import { createHash, randomInt, randomUUID } from "node:crypto";
import { transaction, type Db } from "../../adapters/db.ts";
import type { BlobStore } from "../../adapters/storage.ts";
import type { Messenger } from "../../adapters/messaging.ts";
import { type Actor, requireBusinessRole, requireRole } from "../accounts/accounts.ts";
import { imageType, maxAssetBytes } from "../vault/vault.ts";
import { checkCipcNumber, checkSaIdNumber, maskNumber, normaliseSaMobile } from "./checks.ts";

type ErrorCode = "VALIDATION" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "EXPIRED";

export class TrustError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "TrustError";
    this.code = code;
  }
}

export type DocumentKind = "id_document" | "selfie" | "business_proof";
export type VerificationStatus = "collecting" | "pending" | "approved" | "rejected";

const codeTtlMs = 10 * 60 * 1000;
const maxCodeAttempts = 5;
const requiredDocuments: Record<"person" | "business", DocumentKind[]> = {
  person: ["id_document", "selfie"],
  business: ["business_proof"],
};
export const consentText =
  "I agree that Rebook may process my identity information to verify my account. Documents are reviewed by a Rebook " +
  "administrator, kept private, and deleted once a decision is made. Only the outcome and a fingerprint of each document are kept.";

const sha256 = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");

function text(value: unknown, field: string, max: number): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || trimmed.length > max || /[\x00-\x1f\x7f]/u.test(trimmed)) {
    throw new TrustError("VALIDATION", `Enter ${field} (up to ${max} characters).`);
  }
  return trimmed;
}

function documentType(kind: DocumentKind, content: Buffer): string {
  const image = imageType(content);
  if (image) return image;
  if (kind === "business_proof" && content.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  throw new TrustError("VALIDATION", kind === "business_proof"
    ? "Upload a photo (PNG, JPEG, WebP) or a PDF."
    : "Upload a clear photo (PNG, JPEG or WebP).");
}

export function createTrust(db: Db, store: BlobStore, messenger: Messenger, { demoMode = false } = {}) {
  function latest(kind: "person" | "business", where: string, value: string) {
    return db.prepare(`SELECT * FROM verifications WHERE kind = ? AND ${where} = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`)
      .get(kind, value);
  }

  function isContactVerified(userId: string): boolean {
    const row = db.prepare("SELECT email_verified_at, phone_verified_at FROM users WHERE id = ?").get(userId);
    return Boolean(row?.email_verified_at && row?.phone_verified_at);
  }

  function isIdVerified(userId: string): boolean {
    return latest("person", "user_id", userId)?.status === "approved";
  }

  function isBusinessVerified(businessId: string): boolean {
    return latest("business", "business_id", businessId)?.status === "approved";
  }

  function load(id: string) {
    const row = db.prepare("SELECT * FROM verifications WHERE id = ?").get(id);
    if (!row) throw new TrustError("NOT_FOUND", "That verification does not exist.");
    return row;
  }

  function summary(row: Record<string, unknown> | undefined) {
    if (!row) return null;
    const documents = db.prepare("SELECT kind FROM verification_documents WHERE verification_id = ?")
      .all(String(row.id)).map((doc) => String(doc.kind));
    return {
      id: String(row.id),
      status: row.status as VerificationStatus,
      details: JSON.parse(String(row.details)),
      documents,
      submittedAt: row.submitted_at ? String(row.submitted_at) : undefined,
      decidedAt: row.decided_at ? String(row.decided_at) : undefined,
      reason: row.reason ? String(row.reason) : undefined,
    };
  }

  function owned(actor: Actor, id: string) {
    const row = load(id);
    if (row.user_id !== actor.userId) throw new TrustError("NOT_FOUND", "That verification does not exist.");
    return row;
  }

  function startVerification(actor: Actor, kind: "person" | "business", details: object, consent: unknown,
    businessId: string | null, now: Date) {
    if (consent !== true) throw new TrustError("VALIDATION", "Please give consent before we can verify you.");
    const existing = kind === "person" ? latest("person", "user_id", actor.userId) : latest("business", "business_id", businessId!);
    if (existing && ["collecting", "pending"].includes(String(existing.status))) {
      throw new TrustError("CONFLICT", existing.status === "pending"
        ? "Your verification is already waiting for review."
        : "You already have a verification in progress. Finish it below.");
    }
    if (existing?.status === "approved") throw new TrustError("CONFLICT", "You're already verified.");
    const id = randomUUID();
    db.prepare(`INSERT INTO verifications (id, kind, user_id, business_id, status, details, consent_at, created_at)
      VALUES (?, ?, ?, ?, 'collecting', ?, ?, ?)`)
      .run(id, kind, actor.userId, businessId, JSON.stringify(details), now.toISOString(), now.toISOString());
    return summary(load(id))!;
  }

  return {
    isContactVerified,
    isIdVerified,
    isBusinessVerified,

    /** What the signed-in person has verified, and what's next. */
    status(actor: Actor) {
      const user = db.prepare("SELECT email, phone, email_verified_at, phone_verified_at FROM users WHERE id = ?").get(actor.userId)!;
      const business = actor.memberships.find((m) => m.role === "manager");
      const contact = isContactVerified(actor.userId);
      const idVerified = isIdVerified(actor.userId);
      return {
        level: idVerified && contact ? 2 : contact ? 1 : 0,
        contact: {
          email: { target: user.email ? String(user.email) : null, verified: Boolean(user.email_verified_at) },
          phone: { target: user.phone ? String(user.phone) : null, verified: Boolean(user.phone_verified_at) },
        },
        identity: summary(latest("person", "user_id", actor.userId)),
        business: business ? {
          businessId: business.businessId,
          businessName: business.businessName,
          verification: summary(latest("business", "business_id", business.businessId)),
        } : null,
        idVerified,
        businessVerified: business ? isBusinessVerified(business.businessId) : false,
        consentText,
      };
    },

    /** Public trust signals for a user (badges). */
    badges(userId: string) {
      return { idVerified: isIdVerified(userId) };
    },

    async sendCode(actor: Actor, channel: unknown, phoneInput?: unknown, now = Date.now()) {
      if (channel !== "email" && channel !== "phone") throw new TrustError("VALIDATION", "Choose email or phone.");
      const user = db.prepare("SELECT email, phone FROM users WHERE id = ?").get(actor.userId)!;
      let target: string;
      if (channel === "email") {
        if (!user.email) throw new TrustError("VALIDATION", "Your account has no email address.");
        target = String(user.email);
      } else {
        const phone = normaliseSaMobile(String(phoneInput ?? user.phone ?? ""));
        if (!phone) throw new TrustError("VALIDATION", "Enter a South African mobile number, for example 082 123 4567.");
        target = phone;
      }
      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      db.prepare(`INSERT INTO contact_codes (user_id, channel, target, code_hash, expires_at_ms, attempts)
        VALUES (?, ?, ?, ?, ?, 0)
        ON CONFLICT(user_id, channel) DO UPDATE SET target = excluded.target, code_hash = excluded.code_hash,
          expires_at_ms = excluded.expires_at_ms, attempts = 0`)
        .run(actor.userId, channel, target, sha256(`${actor.userId}:${code}`), now + codeTtlMs);
      await messenger.send(channel, target, `Your Rebook verification code is ${code}. It expires in 10 minutes.`);
      return {
        sentTo: channel === "email" ? target.replace(/^(.{2}).*(@.*)$/, "$1***$2") : maskNumber(target),
        expiresAt: now + codeTtlMs,
        // Demo mode has no inbox or SMS provider, so the code is shown on screen.
        ...(demoMode ? { demoCode: code } : {}),
      };
    },

    confirmCode(actor: Actor, channel: unknown, code: unknown, now = Date.now()) {
      if (channel !== "email" && channel !== "phone") throw new TrustError("VALIDATION", "Choose email or phone.");
      const row = db.prepare("SELECT * FROM contact_codes WHERE user_id = ? AND channel = ?").get(actor.userId, channel);
      if (!row) throw new TrustError("NOT_FOUND", "Ask for a new code first.");
      if (Number(row.expires_at_ms) <= now) throw new TrustError("EXPIRED", "That code has expired. Ask for a new one.");
      if (Number(row.attempts) >= maxCodeAttempts) throw new TrustError("EXPIRED", "Too many wrong attempts. Ask for a new code.");
      if (typeof code !== "string" || sha256(`${actor.userId}:${code.trim()}`) !== row.code_hash) {
        db.prepare("UPDATE contact_codes SET attempts = attempts + 1 WHERE user_id = ? AND channel = ?").run(actor.userId, channel);
        throw new TrustError("VALIDATION", "That code isn't right. Check it and try again.");
      }
      const at = new Date(now).toISOString();
      if (channel === "email") db.prepare("UPDATE users SET email_verified_at = ? WHERE id = ?").run(at, actor.userId);
      else db.prepare("UPDATE users SET phone = ?, phone_verified_at = ? WHERE id = ?").run(row.target, at, actor.userId);
      db.prepare("DELETE FROM contact_codes WHERE user_id = ? AND channel = ?").run(actor.userId, channel);
      return { verified: true };
    },

    startPerson(actor: Actor, input: Record<string, unknown>, now = new Date()) {
      if (!isContactVerified(actor.userId)) {
        throw new TrustError("VALIDATION", "Verify your email and phone first.");
      }
      const legalName = text(input.legalName, "your full legal name", 120);
      const check = checkSaIdNumber(String(input.idNumber ?? ""), now);
      if (!check.valid) throw new TrustError("VALIDATION", check.reason!);
      if ((check.age ?? 0) < 18) throw new TrustError("VALIDATION", "You need to be 18 or older to be verified on Rebook.");
      const idNumber = String(input.idNumber).replace(/\s+/g, "");
      const duplicate = db.prepare(`SELECT 1 FROM verifications WHERE kind = 'person' AND status IN ('pending', 'approved')
        AND user_id <> ? AND json_extract(details, '$.idNumberHash') = ?`).get(actor.userId, sha256(idNumber));
      if (duplicate) throw new TrustError("CONFLICT", "This ID number is already linked to another account. Contact Rebook support.");
      return startVerification(actor, "person", {
        legalName, idNumberMasked: maskNumber(idNumber), idNumberHash: sha256(idNumber), dateOfBirth: check.dateOfBirth,
      }, input.consent, null, now);
    },

    startBusiness(actor: Actor, input: Record<string, unknown>, now = new Date()) {
      const membership = actor.memberships.find((m) => m.role === "manager");
      if (!membership) throw new TrustError("FORBIDDEN", "Only a business manager can verify a business.");
      requireBusinessRole(actor, membership.businessId, "manager");
      if (!isIdVerified(actor.userId)) throw new TrustError("VALIDATION", "Verify your own ID first, then your business.");
      const registeredName = text(input.registeredName, "the registered business name", 160);
      const registrationNumber = String(input.registrationNumber ?? "").trim();
      const check = checkCipcNumber(registrationNumber, now);
      if (!check.valid) throw new TrustError("VALIDATION", check.reason!);
      return startVerification(actor, "business", { registeredName, registrationNumber }, input.consent, membership.businessId, now);
    },

    addDocument(actor: Actor, id: string, kind: unknown, content: Buffer) {
      const row = owned(actor, id);
      if (row.status !== "collecting") throw new TrustError("CONFLICT", "This verification has already been submitted.");
      const allowed = requiredDocuments[row.kind as "person" | "business"];
      if (!allowed.includes(kind as DocumentKind)) throw new TrustError("VALIDATION", "That document isn't needed here.");
      if (content.length === 0 || content.length > maxAssetBytes) throw new TrustError("VALIDATION", "Upload a file up to 5 MB.");
      const contentType = documentType(kind as DocumentKind, content);
      const blobKey = `kyc-${id}-${kind}`;
      store.put(blobKey, content);
      db.prepare(`INSERT INTO verification_documents (verification_id, kind, blob_key, sha256, content_type)
        VALUES (?, ?, ?, ?, ?) ON CONFLICT(verification_id, kind) DO UPDATE SET sha256 = excluded.sha256,
        content_type = excluded.content_type`).run(id, String(kind), blobKey, sha256(content), contentType);
      return summary(load(id))!;
    },

    submit(actor: Actor, id: string, now = new Date()) {
      const row = owned(actor, id);
      if (row.status !== "collecting") throw new TrustError("CONFLICT", "This verification has already been submitted.");
      const have = new Set(db.prepare("SELECT kind FROM verification_documents WHERE verification_id = ?").all(id).map((d) => String(d.kind)));
      const missing = requiredDocuments[row.kind as "person" | "business"].filter((kind) => !have.has(kind));
      if (missing.length) throw new TrustError("VALIDATION", `Upload the remaining documents first: ${missing.join(", ").replace(/_/g, " ")}.`);
      db.prepare("UPDATE verifications SET status = 'pending', submitted_at = ? WHERE id = ?").run(now.toISOString(), id);
      return summary(load(id))!;
    },

    // ---------- Admin ----------

    queue(actor: Actor, status: unknown = "pending") {
      requireRole(actor, "admin");
      const wanted = ["pending", "approved", "rejected"].includes(String(status)) ? String(status) : "pending";
      return db.prepare(`SELECT v.*, u.display_name, b.name AS business_name FROM verifications v
        JOIN users u ON u.id = v.user_id LEFT JOIN businesses b ON b.id = v.business_id
        WHERE v.status = ? ORDER BY COALESCE(v.submitted_at, v.created_at) ASC LIMIT 200`).all(wanted)
        .map((row) => ({
          ...summary(row)!,
          kind: String(row.kind),
          accountName: String(row.display_name),
          businessName: row.business_name ? String(row.business_name) : undefined,
        }));
    },

    document(actor: Actor, id: string, kind: string) {
      requireRole(actor, "admin");
      const doc = db.prepare("SELECT * FROM verification_documents WHERE verification_id = ? AND kind = ?").get(id, kind);
      const content = doc ? store.get(String(doc.blob_key)) : undefined;
      if (!doc || !content) throw new TrustError("NOT_FOUND", "That document is not available (it may already be deleted).");
      return { content, contentType: String(doc.content_type) };
    },

    /** Approve or reject, then delete the documents and keep only their fingerprints. */
    decide(actor: Actor, id: string, decision: unknown, reasonInput: unknown, now = new Date()) {
      requireRole(actor, "admin");
      const row = load(id);
      if (row.status !== "pending") throw new TrustError("CONFLICT", "Only pending verifications can be decided.");
      if (decision !== "approved" && decision !== "rejected") throw new TrustError("VALIDATION", "Approve or reject.");
      if (row.user_id === actor.userId) throw new TrustError("FORBIDDEN", "You can't review your own verification.");
      const reason = decision === "rejected" ? text(reasonInput, "a reason the person can act on", 300) : null;
      const docs = db.prepare("SELECT * FROM verification_documents WHERE verification_id = ?").all(id);
      const hashes = Object.fromEntries(docs.map((doc) => [String(doc.kind), String(doc.sha256)]));
      for (const doc of docs) store.delete(String(doc.blob_key));
      db.prepare("DELETE FROM verification_documents WHERE verification_id = ?").run(id);
      db.prepare(`UPDATE verifications SET status = ?, decided_at = ?, decided_by = ?, reason = ?, document_hashes = ?
        WHERE id = ?`).run(decision, now.toISOString(), actor.userId, reason, JSON.stringify(hashes), id);
      return summary(load(id))!;
    },

    // ---------- Reports ----------

    report(actor: Actor, input: Record<string, unknown>, now = new Date()) {
      const handle = text(input.handle, "the profile", 40).toLowerCase();
      if (!db.prepare("SELECT 1 FROM creator_profiles WHERE handle = ?").get(handle)) {
        throw new TrustError("NOT_FOUND", "That profile does not exist.");
      }
      const reasons = ["fake_or_impersonation", "stolen_work", "scam_or_fraud", "inappropriate", "other"];
      if (!reasons.includes(String(input.reason))) throw new TrustError("VALIDATION", "Choose a reason.");
      let details = typeof input.details === "string" ? input.details.trim().slice(0, 1000) : "";
      let evidenceUrl: string | null = null;
      const itemId = input.itemId === undefined ? null : text(input.itemId, "the portfolio item", 64);
      const item = itemId ? db.prepare(`SELECT i.title, i.creator_id, a.sha256 FROM portfolio_items i
        JOIN creator_profiles p ON p.user_id = i.creator_id
        JOIN vault_assets a ON a.id = i.vault_asset_id
        WHERE i.id = ? AND p.handle = ? AND p.published = 1 AND i.published = 1`).get(itemId, handle) : undefined;
      if (itemId) {
        if (!item) throw new TrustError("NOT_FOUND", "That public portfolio item does not exist.");
        if (item.creator_id === actor.userId) throw new TrustError("FORBIDDEN", "You cannot report your own portfolio item.");
        if (input.reason !== "stolen_work") throw new TrustError("VALIDATION", "Choose copied work for item reports.");
        details = typeof input.details === "string" ? input.details.trim() : "";
        if (!details || details.length > 1000) throw new TrustError("VALIDATION", "Explain what was copied in up to 1000 characters.");
        let evidence: URL | undefined;
        try { evidence = new URL(text(input.evidenceUrl, "the original work link", 800)); } catch {}
        if (evidence?.protocol !== "https:" || evidence.username || evidence.password) {
          throw new TrustError("VALIDATION", "Enter an HTTPS link to the original work.");
        }
        evidenceUrl = evidence.href;
      }
      const id = randomUUID();
      const insert = db.prepare(`INSERT INTO reports (id, reporter_id, handle, reason, details, status, created_at,
        portfolio_item_id, portfolio_title, reported_creator_id, portfolio_sha256, evidence_url)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
        .run(id, actor.userId, handle, String(input.reason), details, now.toISOString(),
          itemId, item?.title ?? null, item?.creator_id ?? null, item?.sha256 ?? null, evidenceUrl);
      if (!insert.changes) throw new TrustError("CONFLICT", "You already have an open report for this item.");
      return { id, status: "open" };
    },

    reports(actor: Actor, status: unknown = "open") {
      requireRole(actor, "admin");
      return db.prepare(`SELECT r.*, u.display_name AS reporter FROM reports r JOIN users u ON u.id = r.reporter_id
        WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 200`).all(status === "resolved" ? "resolved" : "open")
        .map((row) => ({
          id: String(row.id), handle: String(row.handle), reason: String(row.reason), details: String(row.details),
          reporter: String(row.reporter), status: String(row.status), outcome: row.outcome ? String(row.outcome) : undefined,
          createdAt: String(row.created_at),
          ...(row.portfolio_item_id ? {
            itemId: String(row.portfolio_item_id), itemTitle: String(row.portfolio_title), evidenceUrl: String(row.evidence_url),
          } : {}),
          ...(row.decision_note ? { decisionNote: String(row.decision_note) } : {}),
        }));
    },

    /** Resolve a report against a profile or an individual portfolio item. */
    resolveReport(actor: Actor, id: string, outcome: unknown, now = new Date(), note?: unknown) {
      requireRole(actor, "admin");
      const row = db.prepare("SELECT * FROM reports WHERE id = ?").get(id);
      if (!row) throw new TrustError("NOT_FOUND", "That report does not exist.");
      if (row.status !== "open") throw new TrustError("CONFLICT", "This report is already closed.");
      if (outcome !== "dismissed" && outcome !== "hidden") throw new TrustError("VALIDATION", "Choose dismiss or hide.");
      const decisionNote = row.portfolio_item_id ? text(note, "a decision reason", 500) : null;
      transaction(db, () => {
        if (outcome === "hidden" && row.portfolio_item_id && row.reported_creator_id && row.portfolio_sha256) {
          db.prepare(`INSERT INTO portfolio_publication_blocks (creator_id, sha256, report_id)
            VALUES (?, ?, ?) ON CONFLICT DO NOTHING`).run(row.reported_creator_id, row.portfolio_sha256, id);
          db.prepare(`UPDATE portfolio_items SET published = 0 WHERE creator_id = ? AND vault_asset_id IN
            (SELECT id FROM vault_assets WHERE owner_id = ? AND sha256 = ?)`)
            .run(row.reported_creator_id, row.reported_creator_id, row.portfolio_sha256);
        } else if (outcome === "hidden" && !row.portfolio_item_id) {
          db.prepare("UPDATE creator_profiles SET published = 0, updated_at = ? WHERE handle = ?").run(now.toISOString(), row.handle);
        }
        db.prepare("UPDATE reports SET status = 'resolved', outcome = ?, resolved_at = ?, resolved_by = ?, decision_note = ? WHERE id = ?")
          .run(outcome, now.toISOString(), actor.userId, decisionNote, id);
      });
      return { id, status: "resolved", outcome };
    },
  };
}

export type Trust = ReturnType<typeof createTrust>;
