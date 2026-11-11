import { cleanDoctorName } from "./adscript";

export function isMissingOrNoData(val: string | undefined | null): boolean {
  if (!val) return true;
  const s = val.trim();
  if (!s || /^[-—_]+$/.test(s) || /^0+$/.test(s)) return true;
  const lower = s.toLowerCase();
  return (
    lower === "no data" ||
    lower === "n/a" ||
    lower === "none" ||
    lower === "null"
  );
}

/**
 * Generates an ordered list of Active Directory username candidates from
 * an English full name and an optional employee ID.
 *
 * Candidate Generation Rules:
 * - Round 1: first_name (up to 9 chars) + "_" + last_name (first 3 chars) e.g. "john_doe"
 * - Round 2 to N: first_name + "_" + last_name[:2] + 4th, 5th, 6th... letter e.g. "john_doa", "john_dos"
 * - Round N+1+: first_name + "_" + last_name[:length] for lengths >= 4 e.g. "john_doea", "john_doeas"
 * - Duplicates are eliminated while maintaining order.
 * - Single-word names or missing surnames fallback to first_name or employee ID.
 */
export function generateUsernameCandidates(
  enName: string | undefined | null,
  empId?: string | undefined | null,
): string[] {
  const safeEmpId = isMissingOrNoData(empId) ? "" : empId!.trim().toLowerCase();
  const fallback = safeEmpId || "user.gen";

  if (isMissingOrNoData(enName)) {
    return [fallback];
  }

  const cleaned = cleanDoctorName(enName!).trim();
  if (isMissingOrNoData(cleaned)) {
    return [fallback];
  }

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return [fallback];
  }

  const firstName = parts[0]
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase()
    .slice(0, 9);
  if (!firstName) {
    return [fallback];
  }

  if (parts.length < 2) {
    return [firstName.slice(0, 12) || fallback];
  }

  // Use the last token as the family surname
  let lastName = parts[parts.length - 1]
    .replace(/[^a-zA-Z]/g, "")
    .toLowerCase();
  if (!lastName && parts.length > 2) {
    lastName = parts[1].replace(/[^a-zA-Z]/g, "").toLowerCase();
  }

  if (!lastName) {
    return [firstName.slice(0, 12) || fallback];
  }

  const candidates: string[] = [];
  const add = (val: string) => {
    if (val && !candidates.includes(val)) {
      candidates.push(val);
    }
  };

  // If last name is shorter than 3 characters (e.g. "Wu", "Li")
  if (lastName.length < 3) {
    add(`${firstName}_${lastName}`);
    return candidates;
  }

  // Round 1: first 3 characters of last name
  add(`${firstName}_${lastName.slice(0, 3)}`);

  // Round 2..: first 2 chars + 4th char (index 3), 5th char (index 4), etc.
  for (let i = 3; i < lastName.length; i++) {
    add(`${firstName}_${lastName.slice(0, 2)}${lastName[i]}`);
  }

  // Extended lengths (4, 5, ... up to full last name)
  for (let len = 4; len <= lastName.length; len++) {
    add(`${firstName}_${lastName.slice(0, len)}`);
  }

  return candidates.length > 0 ? candidates : [fallback];
}
