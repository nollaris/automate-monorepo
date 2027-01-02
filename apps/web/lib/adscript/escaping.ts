import { ProvisioningError } from "./catalog.ts";

/**
 * Renders a value as a PowerShell single-quoted string literal.
 */
export function toPowerShellLiteral(value: unknown): string {
  const text = value == null ? "" : String(value);
  const singleLine = text.replace(/[\u0000-\u001F\u007F]+/g, " ");
  const escaped = singleLine.replace(
    /['\u2018\u2019\u201A\u201B]/g,
    (quote) => quote + quote,
  );
  return `'${escaped}'`;
}

/** Escapes a value for use inside an LDAP search filter (RFC 4515). */
export function escapeLdapFilterValue(value: string): string {
  return value.replace(
    /[\\*()\u0000]/g,
    (char) => `\\${char.charCodeAt(0).toString(16).padStart(2, "0")}`,
  );
}

/** Escapes a value for use as an RDN value inside a distinguished name (RFC 4514). */
export function escapeDnValue(value: string): string {
  return value
    .replace(/[,+"\\<>;=]/g, "\\$&")
    .replace(/^[ #]/, "\\$&")
    .replace(/ $/, "\\ ");
}

/** Converts "DC=g5,DC=local" into "g5.local". */
export function dnToDnsDomain(dn: string): string {
  return dn
    .split(",")
    .map((part) => part.trim())
    .filter((part) => /^DC=/i.test(part))
    .map((part) => part.slice(3))
    .join(".");
}

const TITLE_WORDS = String.raw`(?:Adjunct|Clinical|Acting|Visiting|Honorary|Assoc(?:iate)?\.?\s*Prof(?:essor)?|Asst(?:istant)?\.?\s*Prof(?:essor)?|Prof(?:essor)?|Doctor|Dr|Mr|Mrs|Ms|Miss|Khun|Pol\.?\s*(?:Gen|Lt|Col|Maj)?|Gen|Col|Capt|Lt)`;

const NAME_PREFIX_PATTERN = new RegExp(`^${TITLE_WORDS}(?:\\.|\\s)+`, "i");

const NAME_SUFFIX_PATTERN =
  /(?:[\s,.]+(?:M\.?\s*D\.?|Ph\.?\s*D\.?|M\.?\s*S\.?|Dr\.?))+\s*$/i;

/**
 * Removes honorific prefixes and professional suffixes.
 * Supports multiple consecutive prefixes and suffixes.
 */
export function cleanDoctorName(rawName: string): string {
  let name = (rawName ?? "").trim();

  if (!name) return "";

  let previous: string;

  do {
    previous = name;
    name = name
      .replace(/^[\s,.]+/, "")
      .replace(NAME_PREFIX_PATTERN, "")
      .trim();
  } while (name !== previous);

  do {
    previous = name;
    name = name.replace(NAME_SUFFIX_PATTERN, "").trim();
  } while (name !== previous);

  return name.replace(/^[\s,.]+|[\s,.]+$/g, "").trim();
}

/** Normalises a name to Title Case. */
export function toTitleCase(str: string): string {
  const trimmed = str?.trim();
  if (!trimmed) return "";

  return trimmed
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(
      /(^|[\s'\u2019-])(\p{L})/gu,
      (_match, separator: string, letter: string) => {
        return separator + letter.toUpperCase();
      },
    );
}

/** Splits a display name at the first space. */
export function splitFirstLastName(displayName: string): {
  firstName: string;
  lastName: string;
} {
  const trimmed = displayName.trim();
  const firstSpaceIndex = trimmed.indexOf(" ");

  if (firstSpaceIndex === -1) {
    return { firstName: trimmed, lastName: "" };
  }

  return {
    firstName: trimmed.substring(0, firstSpaceIndex).trim(),
    lastName: trimmed.substring(firstSpaceIndex + 1).trim(),
  };
}

const SAM_ACCOUNT_NAME_FORBIDDEN = /["\/\\[\]:;|=,+*?<>\u0000-\u001F]/;
const SAM_ACCOUNT_NAME_MAX_LENGTH = 20;

/** Throws when `username` cannot be used as an AD sAMAccountName. */
export function assertValidSamAccountName(username: string): void {
  const value = (username ?? "").trim();

  if (!value) {
    throw new ProvisioningError("INVALID_USERNAME", "กรุณากรอก Username");
  }

  if (value.length > SAM_ACCOUNT_NAME_MAX_LENGTH) {
    throw new ProvisioningError(
      "INVALID_USERNAME",
      `Username "${value}" ยาวเกิน ${SAM_ACCOUNT_NAME_MAX_LENGTH} ตัวอักษร`,
    );
  }

  if (SAM_ACCOUNT_NAME_FORBIDDEN.test(value) || value.endsWith(".")) {
    throw new ProvisioningError(
      "INVALID_USERNAME",
      `Username "${value}" มีอักขระที่ระบบไม่รองรับ`,
    );
  }
}

/** Merges group lists, trimming and removing blanks and duplicates (order preserved). */
export function collectGroups(
  ...lists: ReadonlyArray<readonly string[]>
): string[] {
  const groups = new Set<string>();
  for (const name of lists.flat()) {
    const trimmed = name?.trim();
    if (trimmed) groups.add(trimmed);
  }
  return [...groups];
}
