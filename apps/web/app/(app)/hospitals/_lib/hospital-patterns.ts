const REGEX_META_RE = /[\^\$\.\*\+\?\[\]\(\)\|\\]/;

export type RefPatternRuleType = "prefix" | "regex";

export function isRegexPattern(pattern: string): boolean {
  return REGEX_META_RE.test(pattern);
}

export function getRefPatternRuleType(pattern: string): RefPatternRuleType {
  return isRegexPattern(pattern) ? "regex" : "prefix";
}

export function validateRefPattern(pattern: string): string | null {
  if (isRegexPattern(pattern)) {
    try {
      new RegExp(pattern, "i");
    } catch (err) {
      return err instanceof Error
        ? `รูปแบบ regex ไม่ถูกต้อง "${pattern}": ${err.message}`
        : `รูปแบบ regex ไม่ถูกต้อง "${pattern}"`;
    }
  }
  return null;
}

export interface NameMatchResult {
  matched: boolean;
  matchedBy: string | null;
  matchType: "name_th" | "name_en" | "pattern" | null;
}

function normalizeText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function testHospitalNameMatch(
  input: string,
  options: {
    nameTh?: string | null;
    nameEn?: string | null;
    patterns: string[];
  },
): NameMatchResult {
  const query = normalizeText(input);
  if (!query) {
    return { matched: false, matchedBy: null, matchType: null };
  }

  const nameTh = options.nameTh ? normalizeText(options.nameTh) : "";
  if (nameTh && (query.includes(nameTh) || nameTh.includes(query))) {
    return {
      matched: true,
      matchedBy: options.nameTh ?? null,
      matchType: "name_th",
    };
  }

  const nameEn = options.nameEn ? normalizeText(options.nameEn) : "";
  if (nameEn && (query.includes(nameEn) || nameEn.includes(query))) {
    return {
      matched: true,
      matchedBy: options.nameEn ?? null,
      matchType: "name_en",
    };
  }

  for (const pattern of options.patterns) {
    const normalized = normalizeText(pattern);
    if (!normalized) continue;
    if (query.includes(normalized) || normalized.includes(query)) {
      return {
        matched: true,
        matchedBy: pattern,
        matchType: "pattern",
      };
    }
  }

  return { matched: false, matchedBy: null, matchType: null };
}

export interface RefNoMatchResult {
  matched: boolean;
  matchedPattern: string | null;
  ruleType: RefPatternRuleType | null;
  error: string | null;
}

export function testRefNoMatch(
  input: string,
  patterns: string[],
): RefNoMatchResult {
  const query = input.trim();
  if (!query) {
    return {
      matched: false,
      matchedPattern: null,
      ruleType: null,
      error: null,
    };
  }

  const queryUpper = query.toUpperCase();
  for (const pattern of patterns) {
    const trimmed = pattern.trim();
    if (!trimmed) continue;

    if (isRegexPattern(trimmed)) {
      try {
        const regex = new RegExp(trimmed, "i");
        if (regex.test(query)) {
          return {
            matched: true,
            matchedPattern: trimmed,
            ruleType: "regex",
            error: null,
          };
        }
      } catch (err) {
        return {
          matched: false,
          matchedPattern: trimmed,
          ruleType: "regex",
          error:
            err instanceof Error
              ? `regex ไม่ถูกต้อง: ${err.message}`
              : "regex ไม่ถูกต้อง",
        };
      }
    } else if (queryUpper.startsWith(trimmed.toUpperCase())) {
      return {
        matched: true,
        matchedPattern: trimmed,
        ruleType: "prefix",
        error: null,
      };
    }
  }

  return { matched: false, matchedPattern: null, ruleType: null, error: null };
}
