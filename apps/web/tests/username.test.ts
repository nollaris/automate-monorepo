import { describe, expect, it } from "vitest";
import { generateUsernameCandidates } from "@/lib/username";

describe("generateUsernameCandidates", () => {
  it("generates candidates correctly locating to the fourth letter for round 2", () => {
    const candidates = generateUsernameCandidates("John Doeasdas", "EMP001");
    // Fullname = John Doeasdas
    // Round 1: john_doe (first 3 chars)
    expect(candidates[0]).toBe("john_doe");
    // Round 2: john_doa (first 2 chars + 4th letter 'a')
    expect(candidates[1]).toBe("john_doa");
    // Round 3: john_dos (first 2 chars + 5th letter 's')
    expect(candidates[2]).toBe("john_dos");
    // Round 4: john_dod (first 2 chars + 6th letter 'd')
    expect(candidates[3]).toBe("john_dod");
  });

  it("cleans honorific and academic titles before generating candidates", () => {
    const candidates = generateUsernameCandidates(
      "Adjunct Assoc.Prof.Dr.John Doeasdas",
      "EMP002",
    );
    expect(candidates[0]).toBe("john_doe");
    expect(candidates[1]).toBe("john_doa");
  });

  it("handles short surnames gracefully", () => {
    const candidates = generateUsernameCandidates("John Wu", "EMP003");
    expect(candidates).toEqual(["john_wu"]);
  });

  it("handles single-word names and missing names", () => {
    expect(generateUsernameCandidates("Madonna", "EMP004")).toEqual([
      "madonna",
    ]);
    expect(generateUsernameCandidates("", "EMP005")).toEqual(["emp005"]);
    expect(generateUsernameCandidates(null, "")).toEqual(["user.gen"]);
  });

  it("handles 'No Data', dashes, and zeros safely without generating 'no_dat'", () => {
    expect(generateUsernameCandidates("No Data", "EMP123")).toEqual(["emp123"]);
    expect(generateUsernameCandidates("-", "EMP123")).toEqual(["emp123"]);
    expect(generateUsernameCandidates("0000", "EMP123")).toEqual(["emp123"]);
    expect(generateUsernameCandidates("No Data", "No Data")).toEqual([
      "user.gen",
    ]);
    expect(generateUsernameCandidates("No Data", "0000")).toEqual(["user.gen"]);
  });
});
