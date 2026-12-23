import type { ClientIdentity } from "@/types/clinical";

/**
 * Normalizes Persian/Arabic characters and strips diacritics & punctuation
 * so queries like "ح ا", "حا", "ح.ا", or Arabic "ي/ك" match reliably.
 */
export function normalizePersian(input: string): string {
  return input
    .trim()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/آ/g, "ا")
    .replace(/أ|إ/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/[\u200C\u200B\u064B-\u065F\u0670]/g, " ") // ZWNJ & diacritics
    .replace(/[.\-_،,/\\]/g, " ")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

/**
 * Extracts Persian initials from a full name.
 * Example: "حسین احمدی" -> spaced: "ح ا", compact: "حا"
 */
export function getPersianInitials(fullName: string): {
  spaced: string;
  compact: string;
} {
  const normalized = normalizePersian(fullName);
  const parts = normalized.split(" ").filter(Boolean);
  const letters = parts.map((part) => part[0]).filter(Boolean);
  return {
    spaced: letters.join(" "),
    compact: letters.join(""),
  };
}

/**
 * Matches a client against a search query supporting:
 * 1. Persian initials ("ح ا", "حا", "ح.ا")
 * 2. Client code ("CL-001", "001")
 * 3. Partial real name match (client-side only, never sent to DB)
 */
export function matchClientQuery(
  client: ClientIdentity,
  rawQuery: string
): { matched: boolean; matchType: "initials" | "code" | "name" | null } {
  const q = normalizePersian(rawQuery);
  if (!q) return { matched: true, matchType: null };

  const compactQuery = q.replace(/\s+/g, "");
  const codeNorm = client.client_code.toLowerCase();
  const initials = getPersianInitials(client.full_name);

  if (codeNorm.includes(compactQuery)) {
    return { matched: true, matchType: "code" };
  }

  if (
    initials.compact === compactQuery ||
    initials.compact.startsWith(compactQuery) ||
    initials.spaced === q
  ) {
    return { matched: true, matchType: "initials" };
  }

  const nameNorm = normalizePersian(client.full_name);
  if (nameNorm.includes(q)) {
    return { matched: true, matchType: "name" };
  }

  return { matched: false, matchType: null };
}

export function formatJalaliDate(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(isoDate));
  } catch {
    return isoDate.slice(0, 10);
  }
}

export function formatJalaliShort(isoDate: string): string {
  try {
    return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(isoDate));
  } catch {
    return isoDate.slice(0, 10);
  }
}

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

export function isToday(isoDate: string): boolean {
  const d = new Date(isoDate);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function isThisWeek(isoDate: string): boolean {
  const d = new Date(isoDate).getTime();
  const now = Date.now();
  const diffDays = Math.abs(now - d) / (1000 * 60 * 60 * 24);
  return diffDays <= 7;
}
