/**
 * Password generation and utility functions.
 * Generation adheres strictly to:
 * - At least 1 uppercase (A-Z, excluding I, O)
 * - At least 1 lowercase (a-z, excluding i, l, o)
 * - At least 1 symbol (@# only)
 * - At least 1 number (2-9, excluding 0, 1)
 * - No duplicate characters
 * - No ambiguous glyphs (i, I, 1, o, O, 0, l)
 * - Begins with a letter (A-Z or a-z)
 * - Default length: 8
 */

export const UPPERCASE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const LOWERCASE = "abcdefghjkmnpqrstuvwxyz";
export const NUMBERS = "23456789";
export const SYMBOLS = "@#";
export const AMBIGUOUS_GLYPHS = new Set(["i", "I", "1", "o", "O", "0", "l"]);

export interface PasswordRuleItem {
  id: string;
  label: string;
  labelTh: string;
  valid: boolean;
}

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
  rules: PasswordRuleItem[];
}

/**
 * Validates whether a password strictly complies with the policy constraints (at least minLength characters).
 */
export function validatePasswordPolicy(
  password: string,
  minLength: number = 8,
): PasswordValidationResult {
  const errors: string[] = [];
  const isMinLength = !!password && password.length >= minLength;

  if (!isMinLength) {
    errors.push(`Password must be at least ${minLength} characters`);
  }

  const rules: PasswordRuleItem[] = [
    {
      id: "minLength",
      label: `At least ${minLength} characters`,
      labelTh: `At least ${minLength} characters`,
      valid: isMinLength,
    },
  ];

  return {
    valid: errors.length === 0,
    errors,
    rules,
  };
}

/**
 * Generates a compliant random password of the requested length.
 * Guarantees:
 * - At least 1 uppercase (excluding ambiguous I, O)
 * - At least 1 lowercase (excluding ambiguous i, l, o)
 * - At least 1 number (excluding ambiguous 0, 1)
 * - At least 1 symbol (@ or #)
 * - Begins with a letter
 * - No duplicate characters
 *
 * @param length Desired password length (default: 8, min: 4, max: 57)
 * @returns Fully compliant password string
 */
export function generateRandomPassword(length: number = 8): string {
  const targetLength = Math.max(4, Math.min(length, 57));

  // 1. Pick 1 guaranteed character from each required category
  const upper = UPPERCASE[Math.floor(Math.random() * UPPERCASE.length)];
  const lower = LOWERCASE[Math.floor(Math.random() * LOWERCASE.length)];
  const number = NUMBERS[Math.floor(Math.random() * NUMBERS.length)];
  const symbol = SYMBOLS[Math.floor(Math.random() * SYMBOLS.length)];

  const selectedSet = new Set<string>([upper, lower, number, symbol]);

  // 2. Build remaining pool excluding already selected characters
  const allPool = (UPPERCASE + LOWERCASE + NUMBERS + SYMBOLS).split("");
  const remainingPool = allPool.filter((c) => !selectedSet.has(c));

  // Fisher-Yates shuffle the remaining pool
  for (let i = remainingPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [remainingPool[i], remainingPool[j]] = [remainingPool[j], remainingPool[i]];
  }

  // 3. Pick additional characters until targetLength is reached
  const additional = remainingPool.slice(0, targetLength - 4);
  const chosenChars = [upper, lower, number, symbol, ...additional];

  // 4. Must begin with a letter (uppercase or lowercase)
  const letterIndices = chosenChars
    .map((c, idx) =>
      (c >= "a" && c <= "z") || (c >= "A" && c <= "Z") ? idx : -1,
    )
    .filter((idx) => idx !== -1);

  const chosenLetterIdx =
    letterIndices[Math.floor(Math.random() * letterIndices.length)];
  const firstLetter = chosenChars[chosenLetterIdx];

  // 5. Shuffle the remaining characters
  const restChars = chosenChars.filter((_, idx) => idx !== chosenLetterIdx);
  for (let i = restChars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [restChars[i], restChars[j]] = [restChars[j], restChars[i]];
  }

  return firstLetter + restChars.join("");
}

/**
 * Generates the default compliant password.
 *
 * @param _employeeId Optional employee ID
 * @returns Compliant password string
 */
export function generateDefaultPassword(_employeeId?: string | null): string {
  return generateRandomPassword(8);
}
