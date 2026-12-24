export {
  API_BASE,
  apiClient,
  authFetch,
  clearLegacyLocalAuth,
  extractErrorMessage,
  requestRefreshToken,
} from "./client";
export { authService } from "./auth";
export {
  requestService,
  type DailyIntakeBucket,
  type EntitlementCounts,
  type GetRequestsQueryOptions,
  type RequestAssigneeFilterOption,
  type RequestFilterOptionsResponse,
  type RequestHospitalFilterOption,
  type RequestScopeFilterOption,
  type RequestsSummaryResponse,
} from "./requests";
export { userService } from "./users";
export {
  hospitalService,
  type HospitalGroup,
  type HospitalPayload,
  type HospitalSite,
} from "./hospitals";
export {
  syncService,
  type SyncEvent,
  type SyncHistoryItem,
  type SyncJob,
  type SyncScope,
} from "./sync";
export { auditService, type AuditLog, type AuditLogResponse } from "./audit";
export { settingsService, type DatabaseStats } from "./settings";
