import { describe, it, expect } from "vitest";
import {
  generateRandomPassword,
  validatePasswordPolicy,
  AMBIGUOUS_GLYPHS,
} from "@/lib/password";

describe("generateRandomPassword", () => {
  it("generates an 8-character password meeting all legacy policy constraints", () => {
    // Run 100 times to verify consistency across random selections
    for (let i = 0; i < 100; i++) {
      const pwd = generateRandomPassword(8);

      // 1. Length must be 8
      expect(pwd).toHaveLength(8);

      // 2. Must begin with a letter (A-Z or a-z)
      expect(/^[A-Za-z]/.test(pwd)).toBe(true);

      // 3. At least 1 uppercase
      expect(/[A-Z]/.test(pwd)).toBe(true);

      // 4. At least 1 lowercase
      expect(/[a-z]/.test(pwd)).toBe(true);

      // 5. At least 1 number
      expect(/[0-9]/.test(pwd)).toBe(true);

      // 6. At least 1 symbol (only @ or #)
      expect(/[@#]/.test(pwd)).toBe(true);

      // 7. No forbidden symbols (only @ and # allowed)
      expect(/[^a-zA-Z0-9@#]/.test(pwd)).toBe(false);

      // 8. No duplicate characters
      const chars = pwd.split("");
      const uniqueChars = new Set(chars);
      expect(uniqueChars.size).toBe(chars.length);

      // 9. No ambiguous glyphs (i, I, 1, o, O, 0, l)
      for (const char of chars) {
        expect(AMBIGUOUS_GLYPHS.has(char)).toBe(false);
      }
    }
  });

  it("validates password policy requiring length >= 8", () => {
    expect(validatePasswordPolicy("short").valid).toBe(false);
    expect(validatePasswordPolicy("12345678").valid).toBe(true);
    const pwd = generateRandomPassword(8);
    expect(validatePasswordPolicy(pwd).valid).toBe(true);
  });
});

