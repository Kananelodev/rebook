export function simulatedSettlement(booking, redemptions = []) {
  if (booking.status !== "approved") return undefined;
  const { feeCents, currency } = booking.terms;
  const creatorFeeCents = Math.round(feeCents / 10);
  const creatorPoolCents = feeCents - creatorFeeCents;
  const mentorShareCents = booking.mentorship ? Math.round(creatorPoolCents / 5) : 0;
  let campaignBonusCents = 0;
  let campaignBonusNetCents = 0;
  let bonusSpendCents = 0;
  let bonusPlatformFeeCents = 0;
  for (const redemption of redemptions) {
    campaignBonusCents += redemption.bonusCents;
    campaignBonusNetCents += redemption.creatorBonusEarningsCents;
    bonusSpendCents += redemption.businessBonusChargeCents;
    bonusPlatformFeeCents += redemption.platformBonusFeeCents;
  }
  return {
    status: "simulated",
    currency,
    agreedFeeCents: feeCents,
    creatorFeeCents,
    creatorPoolCents,
    creatorNetCents: creatorPoolCents - mentorShareCents + campaignBonusNetCents,
    mentorShareCents,
    businessChargeCents: feeCents + creatorFeeCents + bonusSpendCents,
    platformFeeCents: creatorFeeCents * 2 + bonusPlatformFeeCents,
    campaignBonusCents,
    campaignBonusNetCents,
    bonusSpendCents,
  };
}

const amounts = ["agreedFeeCents", "creatorFeeCents", "mentorShareCents", "creatorNetCents"];

const bonusAmounts = ["campaignBonusCents", "campaignBonusNetCents"];

export function creatorEarnings(bookings, creatorId, redemptionsForBooking = new Map()) {
  const jobs = [];
  const totals = new Map();
  for (const booking of bookings) {
    if (booking.creatorId !== creatorId) continue;
    const settlement = simulatedSettlement(booking, redemptionsForBooking.get(booking.id)?.values());
    if (!settlement) continue;

    const job = {
      bookingId: booking.id,
      project: booking.terms.scope,
      approvedAt: booking.history.findLast(({ to }) => to === "approved").at,
      status: settlement.status,
      currency: settlement.currency,
    };
    const total = totals.get(job.currency) ?? {
      status: "simulated", currency: job.currency, jobCount: 0,
    };
    for (const amount of [...amounts, ...bonusAmounts]) {
      job[amount] = settlement[amount];
      total[amount] = (total[amount] ?? 0) + job[amount];
    }
    jobs.push(job);
    total.jobCount += 1;
    totals.set(job.currency, total);
  }
  jobs.sort((left, right) => right.approvedAt.localeCompare(left.approvedAt));
  return { status: "simulated", jobs, totals: [...totals.values()] };
}

/** What the booking side (business or client) was charged, per approved booking. Simulated. */
export function requesterPayments(bookings, redemptionsForBooking = new Map()) {
  const jobs = [];
  const totals = new Map();
  for (const booking of bookings) {
    const settlement = simulatedSettlement(booking, redemptionsForBooking.get(booking.id)?.values());
    if (!settlement) continue;
    const job = {
      bookingId: booking.id,
      project: booking.terms.scope,
      approvedAt: booking.history.findLast(({ to }) => to === "approved").at,
      status: settlement.status,
      currency: settlement.currency,
      agreedFeeCents: settlement.agreedFeeCents,
      bookingFeeCents: settlement.creatorFeeCents,
      bonusSpendCents: settlement.bonusSpendCents,
      simulatedChargeCents: settlement.businessChargeCents,
    };
    const total = totals.get(job.currency) ?? {
      status: "simulated", currency: job.currency, jobCount: 0, simulatedChargeCents: 0,
    };
    total.jobCount += 1;
    total.simulatedChargeCents += job.simulatedChargeCents;
    totals.set(job.currency, total);
    jobs.push(job);
  }
  jobs.sort((left, right) => right.approvedAt.localeCompare(left.approvedAt));
  return { status: "simulated", jobs, totals: [...totals.values()] };
}

function csvCell(value) {
  if (typeof value === "number") return String(value);
  const text = /^[\s]*[=+@-]|^[\t\r\n]/u.test(value) ? "'" + value : value;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function earningsCsv({ jobs, totals }) {
  const rows = [
    ["type", "status", "booking_id", "project", "approved_at", "currency",
      "agreed_fee_cents", "creator_platform_fee_cents", "mentor_share_cents", "simulated_payout_cents", "job_count",
      "campaign_bonus_gross_cents", "campaign_bonus_net_cents"],
    ...jobs.map((job) => ["job", job.status, job.bookingId, job.project, job.approvedAt,
      job.currency, ...amounts.map((amount) => job[amount]), 1, ...bonusAmounts.map((amount) => job[amount])]),
    ...totals.map((total) => ["total", total.status, "", "", "",
      total.currency, ...amounts.map((amount) => total[amount]), total.jobCount, ...bonusAmounts.map((amount) => total[amount])]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
