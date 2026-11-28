/** Format checks for South African identity and company numbers. Pure functions. */

export interface IdNumberResult {
  valid: boolean;
  reason?: string;
  dateOfBirth?: string; // YYYY-MM-DD
  age?: number;
}

/** Luhn checksum over all 13 digits (the SA ID check digit is the last one). */
function luhnValid(digits: string): boolean {
  let sum = 0;
  for (let index = 0; index < digits.length; index++) {
    let digit = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/**
 * Validates a 13-digit South African ID number: YYMMDD SSSS C A Z.
 * Checks the date of birth, the citizenship digit and the Luhn check digit,
 * and works out the person's age.
 */
export function checkSaIdNumber(input: string, today = new Date()): IdNumberResult {
  const digits = String(input ?? "").replace(/\s+/g, "");
  if (!/^\d{13}$/.test(digits)) return { valid: false, reason: "An SA ID number has 13 digits." };
  const yy = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const day = Number(digits.slice(4, 6));
  const currentYy = today.getFullYear() % 100;
  const year = (yy > currentYy ? 1900 : 2000) + yy;
  const birth = new Date(Date.UTC(year, month - 1, day));
  if (month < 1 || month > 12 || birth.getUTCDate() !== day || birth.getUTCMonth() !== month - 1) {
    return { valid: false, reason: "The date of birth in this ID number isn't a real date." };
  }
  if (!["0", "1"].includes(digits[10]!)) {
    return { valid: false, reason: "This ID number's citizenship digit is invalid." };
  }
  if (!luhnValid(digits)) return { valid: false, reason: "This ID number's check digit doesn't match. Check for typos." };
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() < month - 1 || (today.getUTCMonth() === month - 1 && today.getUTCDate() < day)) age -= 1;
  return { valid: true, dateOfBirth: birth.toISOString().slice(0, 10), age };
}

/** CIPC company registration numbers look like 2021/123456/07. */
export function checkCipcNumber(input: string, today = new Date()): { valid: boolean; reason?: string } {
  const value = String(input ?? "").trim();
  const match = /^(\d{4})\/(\d{6})\/(\d{2})$/.exec(value);
  if (!match) return { valid: false, reason: "Use the CIPC format YYYY/NNNNNN/NN, for example 2021/123456/07." };
  const year = Number(match[1]);
  if (year < 1900 || year > today.getFullYear()) return { valid: false, reason: "The registration year isn't valid." };
  return { valid: true };
}

/** South African mobile numbers, normalised to +27XXXXXXXXX. */
export function normaliseSaMobile(input: string): string | undefined {
  const digits = String(input ?? "").replace(/[\s()-]/g, "");
  const match = /^(?:\+27|0027|0)([6-8]\d{8})$/.exec(digits);
  return match ? `+27${match[1]}` : undefined;
}

/** Shows only the last four characters of a sensitive number. */
export function maskNumber(value: string): string {
  const clean = value.replace(/\s+/g, "");
  return `${"•".repeat(Math.max(0, clean.length - 4))}${clean.slice(-4)}`;
}
