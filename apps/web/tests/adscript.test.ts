import { describe, expect, it } from "vitest";
import { cleanDoctorName } from "@/lib/adscript";

describe("cleanDoctorName", () => {
  it("strips chained academic and honorific titles cleanly", () => {
    expect(cleanDoctorName("Adjunct Assoc.Prof.Dr.John Doe")).toBe("John Doe");
    expect(cleanDoctorName("Assoc.Prof.Dr.John Doe")).toBe("John Doe");
    expect(cleanDoctorName("Asst.Prof.Dr. Jane Smith")).toBe("Jane Smith");
    expect(cleanDoctorName("Prof. Dr. Somchai")).toBe("Somchai");
    expect(cleanDoctorName("Dr.John Doe")).toBe("John Doe");
    expect(cleanDoctorName("Doctor John Doe")).toBe("John Doe");
    expect(cleanDoctorName("Mr. Somchai")).toBe("Somchai");
    expect(cleanDoctorName("Mrs. Somying")).toBe("Somying");
    expect(cleanDoctorName("Miss Jane")).toBe("Jane");
    expect(cleanDoctorName("Khun Somying")).toBe("Somying");
    expect(cleanDoctorName("Clinical Prof. Dr. Somsak")).toBe("Somsak");
    expect(cleanDoctorName("Pol.Gen. Somyot")).toBe("Somyot");
    expect(cleanDoctorName("Gen. Prayut")).toBe("Prayut");
  });

  it("strips credential suffixes", () => {
    expect(cleanDoctorName("John Doe, M.D.")).toBe("John Doe");
    expect(cleanDoctorName("Jane Smith Ph.D.")).toBe("Jane Smith");
    expect(cleanDoctorName("Dr. Jane Smith M.D., Ph.D.")).toBe("Jane Smith");
    expect(cleanDoctorName("Adjunct Assoc.Prof.Dr.John Doe, M.D.")).toBe(
      "John Doe",
    );
  });

  it("preserves names that start with title characters but are not titles", () => {
    expect(cleanDoctorName("Drew Barrymore")).toBe("Drew Barrymore");
    expect(cleanDoctorName("Missy Elliott")).toBe("Missy Elliott");
  });
});
