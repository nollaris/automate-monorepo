import { describe, expect, it } from "vitest";
import {
  cleanDoctorName,
  generateAdScript,
  generateEmailScript,
  shouldAssignProxyGroup,
  shouldCreateAdAccount,
} from "@/lib/adscript";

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

describe("AD & Email provisioning scripts", () => {
  const baseRecord = {
    "Ref No": "ITUPYT2-26-0001",
    "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย ใจดี",
    ตำแหน่ง: "IT Officer",
    รหัสพนักงานผู้ขอ: "100234",
    เลขที่บัตรประชาชน: "1100100200300",
    สังกัด: "PT2",
  };

  it("treats Internet and External Web App as AD creation with Proxy-General", () => {
    const internetOnly = { ...baseRecord, Internet: "Y" };
    expect(shouldCreateAdAccount(internetOnly)).toBe(true);
    expect(shouldAssignProxyGroup(internetOnly)).toBe(true);

    const webAppOnly = { ...baseRecord, "External Web App": "Y" };
    expect(shouldCreateAdAccount(webAppOnly)).toBe(true);
    expect(shouldAssignProxyGroup(webAppOnly)).toBe(true);

    const adOnly = { ...baseRecord, "Domain Phyathai (AD)": "Y" };
    expect(shouldCreateAdAccount(adOnly)).toBe(true);
    expect(shouldAssignProxyGroup(adOnly)).toBe(false);

    const internetScript = generateAdScript({
      record: internetOnly,
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "IT",
      password: "Password#1",
    });
    expect(internetScript).toContain("New-ADUser @userParams");
    expect(internetScript).toContain(
      "Add-ADGroupMember -Identity 'Proxy-General' -Members 'somchai.j'",
    );
    expect(internetScript).toContain("1100100200300");

    const adOnlyScript = generateAdScript({
      record: adOnly,
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "IT",
      password: "Password#1",
    });
    expect(adOnlyScript).toContain("New-ADUser @userParams");
    expect(adOnlyScript).not.toContain("Proxy-General");
  });

  it("never forces password change at next logon in Mailbox script and includes full citizen ID", () => {
    const script = generateEmailScript({
      record: { ...baseRecord, "E-mail (มีค่าใช้จ่าย)": "Y" },
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "IT",
      password: "Password#1",
      forcePasswordChange: true,
    });
    expect(script).toContain("$user.Put('pwdLastSet', -1)");
    expect(script).not.toContain("$user.Put('pwdLastSet', 0)");
    expect(script).toContain("$user.Put('employeeNumber', '1100100200300')");
  });

  it("forces password change at next logon by default in AD script", () => {
    const script = generateAdScript({
      record: { ...baseRecord, "Domain Phyathai (AD)": "Y" },
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "IT",
      password: "Password#1",
    });
    expect(script).toContain("ChangePasswordAtLogon = $true");
  });

  it("resolves ITUPPCL prefix to Site PPG in phyathai domain and OU=PPG,OU=PHYATHAI,DC=g5,DC=local for email", () => {
    const ppclRecord = {
      ...baseRecord,
      "Ref No": "ITUPPCL-26-00012",
      "Domain Phyathai (AD)": "Y",
      "E-mail (มีค่าใช้จ่าย)": "Y",
    };

    const adScript = generateAdScript({
      record: ppclRecord,
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "IT",
      password: "Password#1",
    });
    expect(adScript).toContain("Office                = 'PPG'");
    expect(adScript).toContain("UserPrincipalName     = 'somchai.j@phyathai.com'");
    expect(adScript).toContain("Path                  = 'OU=Sites,DC=phyathai,DC=com'");
    expect(adScript).toContain("ChangePasswordAtLogon = $true");

    const emailScript = generateEmailScript({
      record: ppclRecord,
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "IT",
      password: "Password#1",
    });
    expect(emailScript).toContain("OU=PPG,OU=PHYATHAI,DC=g5,DC=local");
    expect(emailScript).toContain("$user.Put('physicalDeliveryOfficeName', 'PPG')");
    expect(emailScript).toContain("DG-PhyathaiMember");
  });

  it("generates VPN email script in OU=PHYATHAI or OU=PAOLO without group membership", () => {
    const phyathaiVpn = generateEmailScript({
      record: {
        ...baseRecord,
        "Ref No": "ITUPYT1-26-00010",
        "VPN (เฉพาะรังสีแพทย์)": "Y",
      },
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "Radiology",
      password: "Password#1",
    });
    expect(phyathaiVpn).toContain("$ouDn   = 'OU=PHYATHAI,DC=g5,DC=local'");
    expect(phyathaiVpn).not.toContain("$groupFilters");
    expect(phyathaiVpn).not.toContain("DG-PhyathaiMember");

    const paoloVpn = generateEmailScript({
      record: {
        ...baseRecord,
        "Ref No": "ITUPLK-26-00010",
        "VPN (เฉพาะรังสีแพทย์)": "Y",
      },
      username: "somchai.j",
      displayName: "Somchai Jaidee",
      department: "Radiology",
      password: "Password#1",
    });
    expect(paoloVpn).toContain("$ouDn   = 'OU=PAOLO,DC=g5,DC=local'");
    expect(paoloVpn).not.toContain("$groupFilters");
    expect(paoloVpn).not.toContain("DG-PaoloMember");
  });
});
