import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
  isMissingOrNoData,
  toPowerShellLiteral,
} from "./adscript.ts";

function resolveDepartment(record) {
  return (
    [record["แผนก"], record["ฝ่าย"]]
      .find((v) => !isMissingOrNoData(v))
      ?.trim() || ""
  );
}

describe("adscript generation and PowerShell escaping", () => {
  const baseRecord = {
    "Ref No": "ITUPYT1/2026/001",
    "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Somchai Jaidee",
    "ชื่อผู้ขอ (ภาษาไทย)": "สมชาย ใจดี",
    รหัสพนักงานผู้ขอ: "EMP001",
    เลขที่บัตรประชาชน: "1101700203451",
    ตำแหน่ง: "Analyst",
    แผนก: "IT",
    ฝ่าย: "Technology",
    สังกัด: "PT1",
    "Domain Phyathai (AD)": "Y",
    "E-mail (มีค่าใช้จ่าย)": "Y",
    Internet: "Y",
    โรงพยาบาล: "PT1",
  };

  const testCatalog = {
    hospitals: [
      {
        code: "PT1",
        name_th: "รพ. พญาไท 1",
        name_en: "Phyathai 1 Hospital",
        hospital_group: "phyathai",
        name_patterns: ["พญาไท 1", "พญาไท1"],
        ref_no_patterns: ["ITUPYT1"],
      },
      {
        code: "PTP",
        name_th: "รพ. พญาไท พหลโยธิน",
        name_en: "Phyathai Phaholyothin Hospital",
        hospital_group: "prasit",
        name_patterns: ["พญาไท พหลโยธิน", "เปาโล พหลโยธิน"],
        ref_no_patterns: ["ITUPTP", "ITUPLP"],
      },
      {
        code: "PLR",
        name_th: "รพ. เปาโล รังสิต",
        name_en: "Paolo Rangsit Hospital",
        hospital_group: "paolo",
        name_patterns: ["เปาโล รังสิต"],
        ref_no_patterns: ["ITUPLR"],
      },
    ],
    hospital_name_prefixes: ["โรงพยาบาล", "รพ."],
    multisite_ref_prefixes: [{ prefix: "ITUPPCL", office_code: "PPG" }],
  };

  function generateAll(record, username = "somchai_jai") {
    const params = {
      record,
      catalog: testCatalog,
      username,
      displayName: record["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
      department: resolveDepartment(record),
      password: "Password@1",
    };
    return {
      ad: generateAdScript(params),
      email: generateEmailScript(params),
      exchange: generateExchangeHybridScript(username),
    };
  }

  it("updates Name, DisplayName, GivenName, Surname, and CN when English name changes", () => {
    const updated = {
      ...baseRecord,
      "ชื่อผู้ขอ (ภาษาอังกฤษ)": "Dr. somsak rakdee",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /Name\s+=\s+'Somsak Rakdee'/);
    assert.match(ad, /DisplayName\s+=\s+'Somsak Rakdee'/);
    assert.match(ad, /GivenName\s+=\s+'Somsak'/);
    assert.match(ad, /Surname\s+=\s+'Rakdee'/);
    assert.match(email, /\$ou\.Create\('user', 'CN=Somsak Rakdee'\)/);
    assert.match(email, /\$user\.Put\('displayName', 'Somsak Rakdee'\)/);
    assert.match(email, /\$user\.Put\('givenName', 'Somsak'\)/);
    assert.match(email, /\$user\.Put\('sn', 'Rakdee'\)/);
  });

  it("updates Description when Thai name changes", () => {
    const updated = {
      ...baseRecord,
      "ชื่อผู้ขอ (ภาษาไทย)": "สมศักดิ์ รักดี",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /Description\s+=\s+'สมศักดิ์ รักดี'/);
    assert.match(email, /\$user\.Put\('description', 'สมศักดิ์ รักดี'\)/);
  });

  it("updates EmployeeID when employee_id changes", () => {
    const updated = {
      ...baseRecord,
      รหัสพนักงานผู้ขอ: "EMP999",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /EmployeeID\s+=\s+'EMP999'/);
    assert.match(email, /\$user\.Put\('employeeID', 'EMP999'\)/);
  });

  it("updates EmployeeNumber when citizen_id changes", () => {
    const updated = {
      ...baseRecord,
      เลขที่บัตรประชาชน: "1101700999888",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /EmployeeNumber\s+=\s+'1101700999888'/);
    assert.match(email, /\$user\.Put\('employeeNumber', '1101700999888'\)/);
  });

  it("updates Title when position changes", () => {
    const updated = {
      ...baseRecord,
      ตำแหน่ง: "Senior Analyst",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /Title\s+=\s+'Senior Analyst'/);
    assert.match(email, /\$user\.Put\('title', 'Senior Analyst'\)/);
  });

  it("updates Department when department changes", () => {
    const updated = {
      ...baseRecord,
      แผนก: "Security",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /Department\s+=\s+'Security'/);
    assert.match(email, /\$user\.Put\('department', 'Security'\)/);
  });

  it("falls back to division when department is cleared", () => {
    const updated = {
      ...baseRecord,
      แผนก: "",
      ฝ่าย: "Digital Health",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /Department\s+=\s+'Digital Health'/);
    assert.match(email, /\$user\.Put\('department', 'Digital Health'\)/);
  });

  it("updates Office, Company, OU, and UPN domain when affiliation fallback changes", () => {
    const updated = {
      ...baseRecord,
      "Ref No": "CUSTOM/2026/001",
      สังกัด: "PLR",
      โรงพยาบาล: "",
    };
    const { ad, email } = generateAll(updated);

    assert.match(ad, /Office\s+=\s+'PLR'/);
    assert.match(ad, /Company\s+=\s+'PLR'/);
    assert.match(
      ad,
      /UserPrincipalName\s+=\s+'somchai_jai@paolohospital\.local'/,
    );
    assert.match(ad, /Path\s+=\s+'OU=PAOLOHOSPITAL,DC=paolohospital,DC=local'/);
    assert.match(email, /\$user\.Put\('physicalDeliveryOfficeName', 'PLR'\)/);
    assert.match(email, /\$user\.Put\('company', 'paolohospital\.com'\)/);
    assert.match(
      email,
      /\$ouDn\s+=\s+'OU=PLR,OU=PAOLOHOSPITAL,DC=g5,DC=local'/,
    );
  });

  it("updates username references across AD, Email, and Exchange Hybrid scripts", () => {
    const { ad, email, exchange } = generateAll(baseRecord, "somsak_rak");

    assert.match(ad, /SamAccountName\s+=\s+'somsak_rak'/);
    assert.match(ad, /UserPrincipalName\s+=\s+'somsak_rak@phyathai\.com'/);
    assert.match(
      ad,
      /Add-ADGroupMember -Identity 'Proxy-General' -Members 'somsak_rak'/,
    );
    assert.match(email, /\$user\.Put\('sAMAccountName', 'somsak_rak'\)/);
    assert.match(
      email,
      /\$user\.Put\('userPrincipalName', 'somsak_rak@g5\.local'\)/,
    );
    assert.equal(
      exchange,
      "Enable-RemoteMailbox -Identity 'g5.local\\somsak_rak' -RemoteRoutingAddress 'somsak_rak@pytpl.mail.onmicrosoft.com'",
    );
  });

  it("escapes single quotes, typographic quotes, control characters, and PowerShell expressions", () => {
    assert.equal(
      toPowerShellLiteral("O'Connor; $(whoami)\n`calc` $env:PATH"),
      "'O''Connor; $(whoami) `calc` $env:PATH'",
    );
    assert.equal(toPowerShellLiteral("D’Arcy"), "'D’’Arcy'");

    const trickyRecord = {
      ...baseRecord,
      "ชื่อผู้ขอ (ภาษาอังกฤษ)": "John O'Connor",
      "ชื่อผู้ขอ (ภาษาไทย)": "จอห์น ' ; Remove-Item C:\\ -Force\n$(whoami)",
      ตำแหน่ง: "Admin`nRole",
    };
    const adScript = generateAdScript({
      record: trickyRecord,
      catalog: testCatalog,
      username: "john_oco",
      displayName: trickyRecord["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
      department: "IT's Team",
      password: "Password@1",
    });
    const emailScript = generateEmailScript({
      record: trickyRecord,
      catalog: testCatalog,
      username: "john_oco",
      displayName: trickyRecord["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
      department: "IT's Team",
      password: "Password@1",
    });

    assert.ok(adScript.includes("'John O''Connor'"));
    assert.ok(
      adScript.includes("'It''s Team'") || adScript.includes("'IT''s Team'"),
    );
    assert.ok(
      adScript.includes("'จอห์น '' ; Remove-Item C:\\ -Force $(whoami)'"),
    );
    assert.ok(adScript.includes("'Admin`nRole'"));
    assert.ok(
      !adScript.includes("Remove-Item C:\\ -Force\n"),
      "Newline must not break out of the PowerShell literal",
    );
    assert.ok(
      emailScript.includes("$user.Put('displayName', 'John O''Connor')"),
    );
    assert.ok(
      emailScript.includes(
        "$user.Put('description', 'จอห์น '' ; Remove-Item C:\\ -Force $(whoami)')",
      ),
    );
  });

  it("tracks userCreated, failedGroups, PartialSuccess, and colored output in AD script", () => {
    const { ad } = generateAll(baseRecord);

    assert.match(ad, /\$userCreated = \$false/);
    assert.match(ad, /\$failedGroups = @\(\)/);
    assert.match(
      ad,
      /New-ADUser @userParams -ErrorAction Stop\n\s+\$userCreated = \$true/,
    );
    assert.match(ad, /if \(\$userCreated\)/);
    assert.match(ad, /\$failedGroups \+= 'Proxy-General'/);
    assert.match(ad, /\$result\.status = 'PartialSuccess'/);
    assert.match(ad, /\$result\.status = 'Success'/);
    assert.match(ad, /'Success'\s+\{\s*'Green'\s*\}/);
    assert.match(ad, /'PartialSuccess'\s+\{\s*'Yellow'\s*\}/);
    assert.match(ad, /default\s+\{\s*'Red'\s*\}/);
    assert.match(
      ad,
      /Write-Host \(\$result \| ConvertTo-Json -Compress -Depth 3\) -ForegroundColor \$outputColor/,
    );
  });

  it("fixes inverted status guard, resets searcher, and outputs colored status in Email script", () => {
    const { email } = generateAll(baseRecord);

    assert.ok(
      !email.includes("$userCreated -and $result.status -ne 'Failed'"),
      "Email script must not skip group assignment/Success when try succeeds",
    );
    assert.match(email, /\$configFailed = \$false/);
    assert.match(email, /\$groupError = \$false/);
    assert.match(
      email,
      /if \(\$userCreated\) \{\n\s+try \{\n\s+\$groupEntries = @\(/,
    );
    assert.match(
      email,
      /foreach \(\$entry in \$groupEntries\) \{\n\s+\$searcher = \$null/,
    );
    assert.match(email, /\$result\.status = 'Success'/);
    assert.match(email, /'Success'\s+\{\s*'Green'\s*\}/);
    assert.match(email, /'PartialSuccess'\s+\{\s*'Yellow'\s*\}/);
    assert.match(email, /default\s+\{\s*'Red'\s*\}/);
    assert.match(
      email,
      /Write-Host \(\$result \| ConvertTo-Json -Compress -Depth 3\) -ForegroundColor \$outputColor/,
    );
  });

  it("throws when catalog is not provided (no hardcoded fallback)", () => {
    assert.throws(() =>
      generateAdScript({
        record: baseRecord,
        username: "somchai_jai",
        displayName: baseRecord["ชื่อผู้ขอ (ภาษาอังกฤษ)"],
        department: "IT",
        password: "Password@1",
      }),
    );
  });
});
