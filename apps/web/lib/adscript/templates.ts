import {
  EXCHANGE_ACCOUNT_DOMAIN,
  EXCHANGE_DOMAIN_CONTROLLER,
  EXCHANGE_ROOT_DN,
  EXCHANGE_ROUTING_DOMAIN,
  PROXY_GROUP_NAME,
  ProvisioningError,
  RECORD_FIELD,
  isMissingOrNoData,
  isVpnRequest,
  normalizeText,
  readRecordField,
  resolveBranchMetadataForRecord,
  sanitizeOptionalValue,
  shouldAssignProxyGroup,
  type AdScriptParams,
  type BranchMetadata,
  type EmailScriptParams,
} from "./catalog.ts";
import {
  assertValidSamAccountName,
  cleanDoctorName,
  collectGroups,
  dnToDnsDomain,
  escapeDnValue,
  escapeLdapFilterValue,
  splitFirstLastName,
  toPowerShellLiteral,
  toTitleCase,
} from "./escaping.ts";

interface UserAttributes {
  samAccountName: string;
  displayName: string;
  givenName: string;
  surname: string;
  department: string;
  description: string;
  title: string;
  employeeId: string;
  employeeNumber: string;
  office: string;
  company: string;
}

function buildUserAttributes(
  params: AdScriptParams,
  branch: BranchMetadata,
): UserAttributes {
  const { record, username, displayName, department, password } = params;

  assertValidSamAccountName(username);
  if (!password) {
    throw new ProvisioningError(
      "INVALID_PASSWORD",
      "กรุณากรอกรหัสผ่านเริ่มต้น",
    );
  }

  const cleanedDisplayName = cleanDoctorName(normalizeText(displayName));
  const fullName = isMissingOrNoData(cleanedDisplayName)
    ? ""
    : toTitleCase(cleanedDisplayName);
  if (!fullName) {
    throw new ProvisioningError(
      "INVALID_DISPLAY_NAME",
      "ไม่พบชื่อแสดงผลที่ใช้สร้างบัญชีได้",
    );
  }
  const { firstName, lastName } = splitFirstLastName(fullName);

  return {
    samAccountName: username.trim(),
    displayName: fullName,
    givenName: firstName,
    surname: lastName,
    department: sanitizeOptionalValue(department),
    description: readRecordField(record, RECORD_FIELD.NAME_TH),
    title: readRecordField(record, RECORD_FIELD.JOB_TITLE),
    employeeId: readRecordField(record, RECORD_FIELD.EMPLOYEE_ID),
    employeeNumber: readRecordField(record, RECORD_FIELD.CITIZEN_ID),
    office: branch.officeCode,
    company: branch.emailDomain,
  };
}

type PsEntry = readonly [key: string, expression: string];

function optionalEntry(key: string, value: string): PsEntry[] {
  return value ? [[key, toPowerShellLiteral(value)]] : [];
}

function renderHashtable(
  variableName: string,
  entries: readonly PsEntry[],
): string {
  const width = Math.max(...entries.map(([key]) => key.length));
  const rows = entries.map(
    ([key, expression]) => `    ${key.padEnd(width)} = ${expression}`,
  );
  return [`$${variableName} = @{`, ...rows, "}"].join("\n");
}

/**
 * Generates a user-provisioning script for the ActiveDirectory module
 * (`New-ADUser` + `Add-ADGroupMember`).
 */
export function generateAdScript(params: AdScriptParams): string {
  const {
    record,
    password,
    memberOf = [],
    forcePasswordChange = true,
  } = params;

  const branch = resolveBranchMetadataForRecord(record, params.catalog);
  const user = buildUserAttributes(params, branch);
  const groups = collectGroups(
    shouldAssignProxyGroup(record) ? [PROXY_GROUP_NAME] : [],
    memberOf,
  );

  const entries: PsEntry[] = [
    ["Name", toPowerShellLiteral(user.displayName)],
    ["SamAccountName", toPowerShellLiteral(user.samAccountName)],
    [
      "UserPrincipalName",
      toPowerShellLiteral(`${user.samAccountName}@${branch.adDomain}`),
    ],
    ["DisplayName", toPowerShellLiteral(user.displayName)],
    ...optionalEntry("GivenName", user.givenName),
    ...optionalEntry("Surname", user.surname),
    ...optionalEntry("Department", user.department),
    ...optionalEntry("Description", user.description),
    ...optionalEntry("Title", user.title),
    ...optionalEntry("EmployeeID", user.employeeId),
    ...optionalEntry("EmployeeNumber", user.employeeNumber),
    ["Office", toPowerShellLiteral(user.office)],
    ["Company", toPowerShellLiteral(user.office)],
    [
      "AccountPassword",
      `(ConvertTo-SecureString -String ${toPowerShellLiteral(password)} -AsPlainText -Force)`,
    ],
    ["Enabled", "$true"],
    ["ChangePasswordAtLogon", forcePasswordChange ? "$true" : "$false"],
    ["Path", toPowerShellLiteral(branch.targetAdOu)],
  ];

  const memberships = groups.map((group) =>
    [
      "        try {",
      `            Add-ADGroupMember -Identity ${toPowerShellLiteral(group)} -Members ${toPowerShellLiteral(user.samAccountName)} -ErrorAction Stop`,
      "        } catch {",
      `            $failedGroups += ${toPowerShellLiteral(group)}`,
      "        }",
    ].join("\n"),
  );

  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "",
    "$userCreated = $false",
    "$failedGroups = @()",
    "",
    "$result = [ordered]@{",
    "    status = 'Failed'",
    "    message = 'Failed to create user account.'",
    `    username = ${toPowerShellLiteral(user.samAccountName)}`,
    "    failedGroups = @()",
    "}",
    "",
    "try {",
    renderHashtable("userParams", entries)
      .split("\n")
      .map((line) => `    ${line}`)
      .join("\n"),
    "",
    "    New-ADUser @userParams -ErrorAction Stop",
    "    $userCreated = $true",
    "} catch {",
    "    $result.status = 'Failed'",
    "    $result.message = 'Failed to create user account. Please check the provided information and permissions.'",
    "}",
    "",
    "if ($userCreated) {",
    ...(memberships.length > 0
      ? [
          "    try {",
          ...memberships,
          "    } catch {",
          "        $result.status = 'PartialSuccess'",
          "        $result.message = 'User account was created, but group assignment could not be completed.'",
          "    }",
          "",
        ]
      : []),
    "    $result.failedGroups = @($failedGroups)",
    "",
    "    if ($result.status -ne 'PartialSuccess') {",
    "        if ($failedGroups.Count -gt 0) {",
    "            $result.status = 'PartialSuccess'",
    "            $result.message = 'User account was created, but some group assignments failed.'",
    "        } else {",
    "            $result.status = 'Success'",
    "            $result.message = 'User account created successfully.'",
    "        }",
    "    }",
    "}",
    "",
    "$outputColor = switch ($result.status) {",
    "    'Success'        { 'Green' }",
    "    'PartialSuccess' { 'Yellow' }",
    "    default          { 'Red' }",
    "}",
    "Write-Host ($result | ConvertTo-Json -Compress -Depth 3) -ForegroundColor $outputColor",
  ].join("\n");
}

/**
 * Generates an ADSI (LDAP) user-provisioning script for the Exchange forest.
 */
export function generateEmailScript(params: EmailScriptParams): string {
  const {
    record,
    password,
    memberOf = [],
    domainController = EXCHANGE_DOMAIN_CONTROLLER,
    rootDn = EXCHANGE_ROOT_DN,
  } = params;

  const branch = resolveBranchMetadataForRecord(record, params.catalog);
  const vpn = isVpnRequest(record);
  const targetOu = vpn
    ? `OU=${branch.network === "PAOLO" ? "PAOLO" : "PHYATHAI"},${rootDn}`
    : branch.targetEmailOu;
  const user = buildUserAttributes(params, branch);
  const groups = vpn ? [] : collectGroups(branch.defaultGroups, memberOf);
  const lit = toPowerShellLiteral;

  const attributes: ReadonlyArray<readonly [string, string]> = [
    ["sAMAccountName", user.samAccountName],
    ["userPrincipalName", `${user.samAccountName}@${dnToDnsDomain(rootDn)}`],
    ["displayName", user.displayName],
    ["givenName", user.givenName],
    ["sn", user.surname],
    ["department", user.department],
    ["description", user.description],
    ["title", user.title],
    ["employeeID", user.employeeId],
    ["employeeNumber", user.employeeNumber],
    ["physicalDeliveryOfficeName", user.office],
    ["company", user.company],
  ];
  const putCommands = attributes
    .filter(([, value]) => value !== "")
    .map(([name, value]) => `$user.Put(${lit(name)}, ${lit(value)})`);

  const groupEntries = groups
    .map(
      (group) =>
        `    @{ Name = ${lit(group)}; Filter = ${lit(
          `(&(objectCategory=group)(sAMAccountName=${escapeLdapFilterValue(group)}))`,
        )} }`,
    )
    .join(",\n");

  const createUser = [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    "",
    `$dc     = ${lit(domainController)}`,
    `$rootDn = ${lit(rootDn)}`,
    `$ouDn   = ${lit(targetOu)}`,
    "",
    "$userCreated = $false",
    "$configFailed = $false",
    "$groupError = $false",
    "$failedGroups = @()",
    "",
    "$result = [ordered]@{",
    "    status = 'Failed'",
    "    message = 'Failed to create user account.'",
    `    username = ${lit(user.samAccountName)}`,
    "    failedGroups = @()",
    "}",
    "",
    "try {",
    "    # Create the user object in the target OU.",
    '    $ou = [ADSI]"LDAP://$dc/$ouDn"',
    `    $user = $ou.Create('user', ${lit(`CN=${escapeDnValue(user.displayName)}`)})`,
    "",
    ...putCommands.map((command) => `    ${command}`),
    "",
    "    $user.SetInfo()",
    "    $userCreated = $true",
    "",
    "    # Set the initial password and configure the account.",
    `    $user.SetPassword(${lit(password)})`,
    "    $user.Put('userAccountControl', 512)",
    "    $user.Put('pwdLastSet', -1)",
    "    $user.SetInfo()",
    "",
    "} catch {",
    "    if ($userCreated) {",
    "        $configFailed = $true",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created but could not be fully configured.'",
    "    } else {",
    "        $result.status = 'Failed'",
    "        $result.message = 'Failed to create user account. Please check the provided information and permissions.'",
    "    }",
    "}",
    "",
    "if ($userCreated) {",
    "    try {",
    "        $groupEntries = @(",
    ...(groups.length > 0 ? [groupEntries] : []),
    "        )",
    "",
    "        # Add the user to the requested groups.",
    "        foreach ($entry in $groupEntries) {",
    "            $searcher = $null",
    "            try {",
    "                $searcher = [adsisearcher]$entry.Filter",
    '                $searcher.SearchRoot = [ADSI]"LDAP://$dc/$rootDn"',
    "                $group = $searcher.FindOne()",
    "",
    "                if (-not $group) {",
    "                    $failedGroups += $entry.Name",
    "                    continue",
    "                }",
    "",
    "                ([ADSI]$group.Path).Add($user.Path)",
    "            } catch {",
    "                $failedGroups += $entry.Name",
    "            } finally {",
    "                if ($searcher) {",
    "                    $searcher.Dispose()",
    "                    $searcher = $null",
    "                }",
    "            }",
    "        }",
    "    } catch {",
    "        $groupError = $true",
    "    }",
    "",
    "    $result.failedGroups = @($failedGroups)",
    "",
    "    if ($configFailed -and $failedGroups.Count -gt 0) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created, but configuration and some group assignments failed.'",
    "    } elseif ($configFailed) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created but could not be fully configured.'",
    "    } elseif ($groupError) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created, but group assignment could not be completed.'",
    "    } elseif ($failedGroups.Count -gt 0) {",
    "        $result.status = 'PartialSuccess'",
    "        $result.message = 'User account was created, but some group assignments failed.'",
    "    } else {",
    "        $result.status = 'Success'",
    "        $result.message = 'User account created successfully.'",
    "    }",
    "}",
    "",
    "$outputColor = switch ($result.status) {",
    "    'Success'        { 'Green' }",
    "    'PartialSuccess' { 'Yellow' }",
    "    default          { 'Red' }",
    "}",
    "Write-Host ($result | ConvertTo-Json -Compress -Depth 3) -ForegroundColor $outputColor",
  ].join("\n");

  return createUser;
}

/**
 * Generates the Exchange Hybrid command that links an on-prem AD user to a
 * mailbox in Exchange Online.
 */
export function generateExchangeHybridScript(
  username: string,
  routingDomain: string = EXCHANGE_ROUTING_DOMAIN,
  accountDomain: string = EXCHANGE_ACCOUNT_DOMAIN,
): string {
  assertValidSamAccountName(username);
  const user = username.trim();

  const identity = `${accountDomain.trim()}\\${user}`;
  const routingAddress = `${user}@${routingDomain.trim()}`;

  return `Enable-RemoteMailbox -Identity ${toPowerShellLiteral(identity)} -RemoteRoutingAddress ${toPowerShellLiteral(routingAddress)}`;
}
