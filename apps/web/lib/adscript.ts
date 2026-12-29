export {
  BRANCH_REGISTRY,
  ProvisioningError,
  RECORD_FIELD,
  isMissingOrNoData,
  isVpnRequest,
  resolveBranchMetadata,
  resolveBranchMetadataForRecord,
  shouldAssignProxyGroup,
  shouldCreateAdAccount,
  type AdScriptCatalog,
  type AdScriptHospitalEntry,
  type AdScriptMultisitePrefixEntry,
  type AdScriptParams,
  type AdUserRecord,
  type BranchMetadata,
  type EmailScriptParams,
  type HospitalNetwork,
  type ProvisioningErrorCode,
} from "./adscript/catalog.ts";

export {
  assertValidSamAccountName,
  cleanDoctorName,
  escapeDnValue,
  escapeLdapFilterValue,
  splitFirstLastName,
  toPowerShellLiteral,
  toTitleCase,
} from "./adscript/escaping.ts";

export {
  generateAdScript,
  generateEmailScript,
  generateExchangeHybridScript,
} from "./adscript/templates.ts";
