import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { logger } from './logger';

function normalizeApiBaseUrl(raw: string | undefined): string {
  const fallback =
    process.env.NODE_ENV === 'production'
      ? 'https://api.indnet.in/api/v1'
      : 'http://localhost:3001/api/v1';
  const value = (raw || fallback).trim().replace(/\/+$/, '');
  // Accept both `https://host` and `https://host/api/v1` in env config.
  // Every backend controller is mounted under /api/v1.
  if (/\/api\/v\d+$/i.test(value)) return value;
  if (/\/api$/i.test(value)) return `${value}/v1`;
  return `${value}/api/v1`;
}

export const API_BASE_URL = normalizeApiBaseUrl(
  process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_API_BASE_URL,
);

/** Public origin of the API host, used for uploaded files (`/uploads/...`). */
export const API_ORIGIN = (() => {
  const configured = (process.env.NEXT_PUBLIC_API_ORIGIN || '')
    .trim()
    .replace(/\/+$/, '');
  if (configured) return configured;
  try {
    return new URL(API_BASE_URL).origin;
  } catch {
    return '';
  }
})();

export function resolveAssetUrl(path?: string | null): string {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  // Required so the HttpOnly OAuth state cookie set by /auth/oauth/:provider/url
  // is stored and sent back on the provider callback.
  withCredentials: true,
});

let refreshPromise: Promise<string> | null = null;

function inPaths(pathname: string, paths: string[]): boolean {
  return paths.some((p) => pathname.startsWith(p));
}

const AUTH_PATHS = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-otp',
  '/verify-email',
  '/auth',
  '/callback',
  '/magic-link',
  '/unauthorized',
  '/session-expired',
  '/2fa',
  '/mfa',
  '/totp',
];

const REFRESH_PATH = '/auth/refresh-token';

// Credential-establishing endpoints must never trigger the transparent token
// refresh/retry flow: a wrong password would otherwise rotate the user's
// current session and then clear it after the retry fails again.
const PUBLIC_AUTH_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/forgot-password',
  '/auth/reset-password',
  '/auth/verify-otp',
  '/auth/verify-email',
  '/auth/resend-otp',
  '/auth/accept-invite',
  '/auth/password/validate',
  '/auth/oauth/',
  '/auth/health/',
];

function isPublicAuthRequest(url?: string): boolean {
  if (!url) return false;
  return PUBLIC_AUTH_PATHS.some((path) => url.split('?')[0].startsWith(path));
}

// Routes that genuinely need a session. A 401 on any other (public) page
// must never navigate the visitor to /login — public product/supplier pages
// are expected to work for guests.
const PROTECTED_PATHS = ['/workspace', '/admin', '/dashboard', '/account'];

function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATHS.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function clearSession() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('session_id');
    localStorage.removeItem('user');
    localStorage.removeItem('organization_id');
  } catch (err) {
    logger.error('Failed to clear session:', err);
  }
  window.dispatchEvent(new Event('indnet-auth-changed'));
}

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    const refreshToken = localStorage.getItem('refresh_token');
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    const response = await axios.post(`${API_BASE_URL}${REFRESH_PATH}`, {
      refresh_token: refreshToken,
    }, { timeout: 15000, withCredentials: true }).catch(error => {
      if (localStorage.getItem('refresh_token') !== refreshToken)
        throw new axios.CanceledError('Session changed during refresh');
      throw error;
    });
    // A logout or a new login can finish while the refresh request is pending.
    // Never restore an obsolete session over that newer decision.
    if (localStorage.getItem('refresh_token') !== refreshToken)
      throw new axios.CanceledError('Session changed during refresh');
    const { access_token, refresh_token, sessionId, session_id } = response.data || {};
    if (!access_token) {
      throw new Error('Refresh response missing access_token');
    }
    try {
      localStorage.setItem('access_token', access_token);
    } catch (err) {
        logger.error('Failed to persist access_token:', err);
    }
    if (refresh_token) {
      try {
        localStorage.setItem('refresh_token', refresh_token);
      } catch (err) {
        logger.error('Failed to persist refresh_token:', err);
      }
    }
    const nextSessionId = sessionId || session_id;
    if (nextSessionId) {
      try {
        localStorage.setItem('session_id', nextSessionId);
      } catch (err) {
        logger.error('Failed to persist session_id:', err);
      }
    }
    return access_token;
  })().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

function refreshCredentialRejected(error: unknown): boolean {
  return axios.isAxiosError(error) && [400, 401, 403].includes(error.response?.status || 0);
}

interface JwtPayload {
  exp?: number;
  nbf?: number;
  [key: string]: unknown;
}

function isTokenExpiring(token: string, thresholdSeconds = 30): boolean {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4;
    const padded = pad ? base64 + '='.repeat(4 - pad) : base64;
    const payload: JwtPayload = JSON.parse(atob(padded));
    const now = Date.now();
    if (payload.nbf && payload.nbf * 1000 > now) return true;
    return typeof payload.exp === 'number' && payload.exp * 1000 <= now + thresholdSeconds * 1000;
  } catch {
    return false;
  }
}

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig) => {
    if (typeof config.url === 'string' && /^\/api\/v1(?=\/|$)/i.test(config.url)) {
      config.url = config.url.replace(/^\/api\/v1/i, '') || '/';
    }
    if (typeof window !== 'undefined') {
      const method = (config.method || 'get').toLowerCase();
      const adminMutation = ['post', 'put', 'patch', 'delete'].includes(method)
        && window.location.pathname.startsWith('/admin')
        && !(config as any).__adminConfirmed;
      if (adminMutation) {
        const confirmAction = (
          window as Window & {
            __indnetAdminConfirm?: (payload: {
              method: string;
              url: string;
              data?: unknown;
            }) => boolean | Promise<boolean>;
          }
        ).__indnetAdminConfirm;
        if (!confirmAction || !await confirmAction({ method, url: config.url || '', data: config.data })) {
          return Promise.reject(new axios.CanceledError('Admin action cancelled'));
        }
        (config as any).__adminConfirmed = true;
      }
      let token: string | null = null;
      try {
        token = localStorage.getItem('access_token');
      } catch {
        token = null;
      }
      if (isPublicAuthRequest(config.url)) token = null;
      if (token && isTokenExpiring(token)) {
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
          try {
            token = await refreshAccessToken();
          } catch (error) {
            if (refreshCredentialRejected(error)) {
              clearSession();
              token = null;
            } else {
              // A provider outage or timeout is not evidence of an invalid
              // session. Preserve credentials and let the person retry.
              return Promise.reject(error);
            }
          }
        } else {
          // No way to refresh: drop the expired credential so the UI does
          // not keep presenting the visitor as signed in.
          clearSession();
          token = null;
        }
      }
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      try {
        const orgId = localStorage.getItem('organization_id');
        if (orgId && config.headers && !config.headers['x-org-id']) {
          config.headers['x-org-id'] = orgId;
        }
        const sessionId = localStorage.getItem('session_id');
        if (sessionId && config.headers && !config.headers['x-session-id']) {
          config.headers['x-session-id'] = sessionId;
        }
      } catch (err) {
        logger.error('Failed to read auth context:', err);
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const originalRequest = error.config as InternalAxiosRequestConfig & {
      _indnetRetry?: boolean;
      silentStatuses?: number[];
    };
    const failureData = error.response?.data as any;
    // Optional lookups (for example a company profile for an account that has
    // none) legitimately miss. Callers can silence those expected statuses so
    // the console is not filled with handled 404s.
    const silencesStatus =
      !!error.response &&
      (originalRequest?.silentStatuses || []).includes(error.response.status);
    if (error.response && !silencesStatus) {
      logger.error('API request failed', {
        method: originalRequest?.method?.toUpperCase(),
        url: originalRequest?.url,
        status: error.response.status,
        requestId:
          failureData?.requestId ||
          error.response.headers?.['x-request-id'] ||
          null,
        message: failureData?.message || error.message,
      });
    } else {
      logger.error('API request failed before receiving a response', {
        method: originalRequest?.method?.toUpperCase(),
        url: originalRequest?.url,
        message: error.message,
      });
    }

    const isRefreshRequest = originalRequest?.url?.endsWith(REFRESH_PATH);
    const isPublicAuth = isPublicAuthRequest(originalRequest?.url);

    // Buying or sending a request is blocked until the contact block exists.
    // Send the person to the profile tab instead of leaving a raw 403 toast.
    if (
      failureData?.code === 'PROFILE_REQUIRED' &&
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/workspace/account')
    ) {
      window.location.assign(
        '/workspace/account?tab=profile&profile=required',
      );
    }

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._indnetRetry &&
      !isRefreshRequest &&
      !isPublicAuth
    ) {
      originalRequest._indnetRetry = true;

      if (typeof window !== 'undefined') {
        // Guests hitting public endpoints should simply receive the error;
        // only protected areas send the user to the login screen.
        const hasRefreshToken = (() => {
          try {
            return !!localStorage.getItem('refresh_token');
          } catch {
            return false;
          }
        })();

        if (!hasRefreshToken) {
          clearSession();
          if (
            isProtectedPath(window.location.pathname) &&
            !inPaths(window.location.pathname, AUTH_PATHS)
          ) {
            window.location.assign('/login');
          }
          return Promise.reject(error);
        }

        try {
          const accessToken = await refreshAccessToken();
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          }
          return api(originalRequest);
        } catch (refreshErr) {
          logger.error('Token refresh failed:', refreshErr);
          if (!refreshCredentialRejected(refreshErr)) return Promise.reject(refreshErr);
          clearSession();
          if (
            isProtectedPath(window.location.pathname) &&
            !inPaths(window.location.pathname, AUTH_PATHS)
          ) {
            window.location.assign('/login');
          }
        }
      }
    }

    return Promise.reject(error);
  }
);

export { api };
export const apiClient = api;
export default api;

export async function apiGet<T = any>(
  url: string,
  params?: Record<string, any>,
  options?: { silentStatuses?: number[] },
): Promise<T> {
  const response = await api.get<T>(url, {
    params,
    ...(options?.silentStatuses?.length
      ? { silentStatuses: options.silentStatuses }
      : {}),
  } as any);
  return response.data;
}

export async function apiPost<T = any>(url: string, data?: any): Promise<T> {
  const response = await api.post<T>(url, data);
  return response.data;
}

export async function apiPut<T = any>(url: string, data?: any): Promise<T> {
  const response = await api.put<T>(url, data);
  return response.data;
}

export async function apiPatch<T = any>(url: string, data?: any): Promise<T> {
  const response = await api.patch<T>(url, data);
  return response.data;
}

export async function apiDelete<T = any>(url: string, data?: any): Promise<T> {
  const response = await api.delete<T>(url, data === undefined ? undefined : { data });
  return response.data;
}

export async function apiUpload<T = any>(url: string, formData: FormData): Promise<T> {
  const response = await api.post<T>(url, formData);
  return response.data;
}

/** Actionable API error for UI notifications and support diagnostics. */
export function apiErrorMessage(error: any, fallback: string = 'Operation failed'): string {
  const data = error?.response?.data;
  const rawMessage = data?.message ?? error?.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.filter(Boolean).join(', ')
    : typeof rawMessage === 'string' && rawMessage.trim()
      ? rawMessage.trim()
      : fallback;
  const status = error?.response?.status;
  const requestId =
    data?.requestId || error?.response?.headers?.['x-request-id'];
  const details = [
    status ? `HTTP ${status}` : null,
    requestId ? `Request ID ${requestId}` : null,
  ].filter(Boolean);
  return details.length ? `${message} (${details.join(' · ')})` : message;
}

/* =====================================================================
   AI Supplier Matching API
   ===================================================================== */

export interface SupplierMatchRequest {
  category: string;
  requiredCapabilities?: string[];
  location?: string;
  minRating?: number;
  maxPrice?: number;
  minReliability?: number;
  excludeSupplierIds?: string[];
  limit?: number;
}

export interface SupplierMatchResponse {
  supplierId: string;
  supplierName: string;
  score: number;
  matchReasons: string[];
  categoryMatch: number;
  locationMatch: number;
  ratingMatch: number;
  priceMatch: number;
  reliabilityMatch: number;
  riskScore: number;
  lastMatchedAt: string;
}

export async function aiMatchSuppliers(
  orgId: string,
  request: SupplierMatchRequest,
): Promise<SupplierMatchResponse[]> {
  const response = await api.post(
    `/ai/supplier-matching/match?orgId=${encodeURIComponent(orgId)}`,
    request,
  );
  return response.data;
}

export async function aiScoreSupplier(
  orgId: string,
  supplierId: string,
  criteria: Record<string, number>,
): Promise<number> {
  const response = await api.post(
    `/ai/supplier-matching/score?orgId=${encodeURIComponent(orgId)}`,
    { supplierId, orgId, criteria },
  );
  return response.data;
}

export async function aiGetSupplierRecommendations(
  orgId: string,
  category: string,
): Promise<SupplierMatchResponse[]> {
  const response = await api.get(
    `/ai/supplier-matching/recommendations?orgId=${encodeURIComponent(orgId)}&category=${encodeURIComponent(category)}`,
  );
  return response.data;
}

/* =====================================================================
   Workflow Builder API
   ===================================================================== */

export interface WorkflowNode {
  id: string;
  type: 'trigger' | 'action' | 'condition' | 'delay' | 'approval' | 'webhook';
  name: string;
  position: { x: number; y: number };
  config: Record<string, unknown>;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  target: string;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  orgId: string;
  description?: string;
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  isActive: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface WorkflowExecution {
  id: string;
  workflowId: string;
  orgId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  triggerData: Record<string, unknown>;
  nodeResults: Record<string, unknown>;
  startedAt: string;
  completedAt?: string;
  errorMessage?: string;
}

export async function workflowCreate(
  orgId: string,
  data: {
    name: string;
    description?: string;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
    isActive?: boolean;
    createdBy?: string;
  },
): Promise<WorkflowDefinition> {
  const response = await api.post(
    `/private/automation/workflows?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function workflowList(orgId: string): Promise<WorkflowDefinition[]> {
  const response = await api.get(
    `/private/automation/workflows?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function workflowGet(
  workflowId: string,
  orgId: string,
): Promise<WorkflowDefinition | null> {
  const response = await api.get(
    `/private/automation/workflows/${workflowId}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function workflowUpdate(
  workflowId: string,
  orgId: string,
  data: Partial<WorkflowDefinition>,
): Promise<WorkflowDefinition> {
  const response = await api.post(
    `/private/automation/workflows/${workflowId}?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function workflowDelete(
  workflowId: string,
  orgId: string,
): Promise<void> {
  await api.delete(
    `/private/automation/workflows/${workflowId}?orgId=${encodeURIComponent(orgId)}`,
  );
}

export async function workflowExecute(
  workflowId: string,
  orgId: string,
  triggerData: Record<string, unknown>,
): Promise<WorkflowExecution> {
  const response = await api.post(
    `/private/automation/workflows/${workflowId}/execute?orgId=${encodeURIComponent(orgId)}`,
    { triggerData },
  );
  return response.data;
}

export async function workflowListExecutions(
  orgId: string,
  workflowId?: string,
): Promise<WorkflowExecution[]> {
  const url = workflowId
    ? `/private/automation/workflows/${workflowId}/executions?orgId=${encodeURIComponent(orgId)}`
    : `/private/automation/workflows/executions?orgId=${encodeURIComponent(orgId)}`;
  const response = await api.get(url);
  return response.data;
}

export async function workflowValidate(definition: {
  name?: string;
  nodes?: WorkflowNode[];
}): Promise<{ valid: boolean; errors: string[] }> {
  const response = await api.post('/private/automation/workflows/validate', definition);
  return response.data;
}

export async function workflowGetNodeTypes(): Promise<Array<{
  type: string;
  name: string;
  category: string;
  description: string;
  configSchema: Record<string, unknown>;
}>> {
  const response = await api.get('/private/automation/workflows/node-types');
  return response.data;
}

/* =====================================================================
   Financial Planning & Analysis API
   ===================================================================== */

export interface FinancialPlan {
  id: string;
  orgId: string;
  name: string;
  fiscalYear: number;
  currency: string;
  totalBudget: number;
  allocatedBudget: number;
  spentBudget: number;
  categories: any[];
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface FinancialForecast {
  id: string;
  orgId: string;
  name: string;
  forecastType: string;
  period: string;
  startDate: string;
  endDate: string;
  dataPoints: Array<{
    period: string;
    predictedValue: number;
    confidenceLower: number;
    confidenceUpper: number;
    actualValue?: number;
  }>;
  model: string;
  createdAt: string;
}

export interface VarianceAnalysis {
  id: string;
  orgId: string;
  fiscalYear: number;
  period: string;
  category: string;
  budgeted: number;
  actual: number;
  variance: number;
  variancePercent: number;
  varianceType: 'favorable' | 'unfavorable';
  explanation?: string;
}

export async function fpCreatePlan(
  orgId: string,
  data: Partial<FinancialPlan>,
): Promise<FinancialPlan> {
  const response = await api.post(
    `/private/financial-analytics/plans?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function fpListPlans(orgId: string): Promise<FinancialPlan[]> {
  const response = await api.get(
    `/private/financial-analytics/plans?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function fpCreateForecast(
  orgId: string,
  data: {
    name: string;
    forecastType: string;
    period: string;
    startDate: string;
    endDate: string;
    model?: string;
  },
): Promise<FinancialForecast> {
  const response = await api.post(
    `/private/financial-analytics/forecasts?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function fpListForecasts(orgId: string): Promise<FinancialForecast[]> {
  const response = await api.get(
    `/private/financial-analytics/forecasts?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function fpCalculateVariance(
  orgId: string,
  fiscalYear: number,
  period: string,
): Promise<VarianceAnalysis[]> {
  const response = await api.get(
    `/private/financial-analytics/variance?orgId=${encodeURIComponent(orgId)}&fiscalYear=${fiscalYear}&period=${encodeURIComponent(period)}`,
  );
  return response.data;
}

/* =====================================================================
   Zero Trust Security / MFA API
   ===================================================================== */

export interface MfaSetupResult {
  secret: string;
  qrCodeUrl: string;
  otpauthUrl: string;
  backupCodes: string[];
}

export async function mfaSetup(userId: string, orgId: string): Promise<MfaSetupResult> {
  const response = await api.post(
    `/private/zero-trust-security/mfa/setup?userId=${encodeURIComponent(userId)}&orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response.data;
}

export async function mfaVerifyToken(
  secret: string,
  token: string,
): Promise<{ valid: boolean; message?: string }> {
  const response = await api.post('/private/zero-trust-security/mfa/verify', {
    secret,
    token,
  });
  return response.data;
}

export async function mfaVerifyBackupCode(
  code: string,
  backupCodes: Array<{ code: string; used: boolean }>,
): Promise<{ valid: boolean; message?: string }> {
  const response = await api.post('/private/zero-trust-security/mfa/verify-backup', {
    code,
    backupCodes,
  });
  return response.data;
}

/* =====================================================================
   Integration Hub API
   ===================================================================== */

export interface IntegrationConnector {
  id: string;
  name: string;
  type: string;
  config: Record<string, unknown>;
  isActive: boolean;
}

export async function integrationListConnectors(
  orgId: string,
): Promise<IntegrationConnector[]> {
  const response = await api.get(
    `/private/integration-hub/connectors?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function integrationCreateConnector(
  orgId: string,
  data: Partial<IntegrationConnector>,
): Promise<IntegrationConnector> {
  const response = await api.post(
    `/private/integration-hub/connectors?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function integrationRunSync(
  orgId: string,
  connectorId: string,
): Promise<any> {
  const response = await api.post(
    `/private/integration-hub/connectors/${connectorId}/sync?orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response.data;
}

/* =====================================================================
   EDI Gateway API
   ===================================================================== */

export interface EdiTradingPartner {
  id: string;
  partner_code: string;
  partner_name: string;
  standard: string;
  sender_id: string | null;
  receiver_id: string | null;
  is_active: boolean;
  is_primary: boolean;
  supported_transaction_types: string[];
  communication: Record<string, any> | null;
  created_at: string;
}

export interface EdiTransaction {
  id: string;
  standard: string;
  transaction_type: string;
  direction: string;
  status: string;
  control_number: string | null;
  partner_id: string | null;
  raw_payload: string | null;
  parsed_payload: Record<string, any> | null;
  business_data: Record<string, any> | null;
  error_message: string | null;
  retry_count: number;
  created_at: string;
}

export interface EdiMessage {
  id: string;
  message_reference: string | null;
  standard: string;
  status: string;
  content: string;
  error_message: string | null;
  retry_count: number;
  created_at: string;
}

export async function ediListPartners(orgId: string): Promise<EdiTradingPartner[]> {
  const response = await api.get(`/private/edi-gateway/partners?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function ediCreatePartner(
  orgId: string,
  data: {
    partner_code: string;
    partner_name: string;
    standard: string;
    sender_id?: string;
    receiver_id?: string;
    communication?: Record<string, any>;
    supported_transaction_types?: string[];
    is_primary?: boolean;
  },
): Promise<EdiTradingPartner> {
  const response = await api.post(`/private/edi-gateway/partners?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function ediListTransactions(
  orgId: string,
  params?: { status?: string; transaction_type?: string; direction?: string; limit?: number; offset?: number },
): Promise<{ data: EdiTransaction[]; total: number }> {
  const response = await api.get(
    `/private/edi-gateway/transactions?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function ediCreateTransaction(
  orgId: string,
  data: {
    partner_id?: string;
    standard: string;
    transaction_type: string;
    direction: string;
    raw_payload?: string;
    business_data?: Record<string, any>;
  },
): Promise<EdiTransaction> {
  const response = await api.post(
    `/private/edi-gateway/transactions?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function ediAcknowledgeTransaction(
  orgId: string,
  transactionId: string,
  data: { ack_code: string; status: 'accepted' | 'accepted_with_errors' | 'rejected'; ack_description?: string },
): Promise<any> {
  const response = await api.post(
    `/private/edi-gateway/transactions/${encodeURIComponent(transactionId)}/acknowledge?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function ediListMessages(
  orgId: string,
  params?: { status?: string; limit?: number; offset?: number },
): Promise<{ data: EdiMessage[]; total: number }> {
  const response = await api.get(
    `/private/edi-gateway/messages?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function ediCreateMessage(
  orgId: string,
  data: {
    standard: string;
    message_reference?: string;
    content: string;
    transport_details?: Record<string, any>;
  },
): Promise<EdiMessage> {
  const response = await api.post(
    `/private/edi-gateway/messages?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function ediGetDashboard(orgId: string): Promise<any> {
  const response = await api.get(`/private/edi-gateway/dashboard?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   AI Anomaly & Fraud Detection API
   ===================================================================== */

export interface AnomalyDetectionRule {
  id: string;
  rule_name: string;
  description?: string | null;
  entity_type: string;
  detection_method: string;
  parameters: Record<string, any>;
  severity: string;
  status: string;
  evaluation_count: number;
  anomaly_count: number;
  false_positive_rate: number;
  created_at: string;
  updated_at: string;
}

export interface AnomalyRecord {
  id: string;
  entity_type: string;
  entity_id: string;
  entity_reference: string;
  anomaly_type: string;
  severity: string;
  anomaly_score: number;
  status: string;
  detected_values?: Record<string, any> | null;
  expected_values?: Record<string, any> | null;
  evidence?: Record<string, any> | null;
  detection_rule_id?: string | null;
  assigned_to?: string | null;
  investigation_notes?: string | null;
  resolution_reason?: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
  detected_at: string;
  updated_at: string;
}

export interface AnomalyListResponse {
  data: AnomalyRecord[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface AnomalyDashboard {
  total_anomalies: number;
  open_anomalies: number;
  critical_anomalies: number;
  by_severity: Record<string, number>;
  by_status: Record<string, number>;
  recent_anomalies: AnomalyRecord[];
  generated_at: string;
}

export async function anomalyListRules(
  orgId: string,
  params?: { entity_type?: string; status?: string; severity?: string },
): Promise<AnomalyDetectionRule[]> {
  const response = await api.get(
    `/private/ai-anomaly-detection/rules?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function anomalyCreateRule(
  orgId: string,
  data: Partial<AnomalyDetectionRule>,
): Promise<AnomalyDetectionRule> {
  const response = await api.post(
    `/private/ai-anomaly-detection/rules?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function anomalyGetRule(
  orgId: string,
  id: string,
): Promise<AnomalyDetectionRule> {
  const response = await api.get(
    `/private/ai-anomaly-detection/rules/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function anomalyToggleRule(
  orgId: string,
  id: string,
  status: string,
): Promise<{ id: string; status: string }> {
  const response = await api.post(
    `/private/ai-anomaly-detection/rules/${encodeURIComponent(id)}/toggle?orgId=${encodeURIComponent(orgId)}`,
    { status },
  );
  return response.data;
}

export async function anomalyListRecords(
  orgId: string,
  params?: {
    entity_type?: string;
    status?: string;
    severity?: string;
    page?: number;
    limit?: number;
  },
): Promise<AnomalyListResponse> {
  const response = await api.get(
    `/private/ai-anomaly-detection/anomalies?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function anomalyGetRecord(
  orgId: string,
  id: string,
): Promise<AnomalyRecord> {
  const response = await api.get(
    `/private/ai-anomaly-detection/anomalies/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function anomalyResolveRecord(
  orgId: string,
  id: string,
  data: { status: string; resolution_reason?: string; investigation_notes?: string },
): Promise<AnomalyRecord> {
  const response = await api.post(
    `/private/ai-anomaly-detection/anomalies/${encodeURIComponent(id)}/resolve?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function anomalyAssignRecord(
  orgId: string,
  id: string,
  data: { assigned_to: string },
): Promise<AnomalyRecord> {
  const response = await api.post(
    `/private/ai-anomaly-detection/anomalies/${encodeURIComponent(id)}/assign?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function anomalyRunDetection(
  orgId: string,
  data?: {
    entity_type?: string;
    lookback_days?: number;
    rule_id?: string;
  },
): Promise<any> {
  const response = await api.post(
    `/private/ai-anomaly-detection/detect?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function anomalySubmitFeedback(
  orgId: string,
  data: {
    anomaly_id: string;
    feedback_type: string;
    comment?: string;
  },
): Promise<any> {
  const response = await api.post(
    `/private/ai-anomaly-detection/feedback?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function anomalyGetDashboard(
  orgId: string,
): Promise<AnomalyDashboard> {
  const response = await api.get(
    `/private/ai-anomaly-detection/dashboard?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

/* =====================================================================
   Multi-Tier Supply Chain Mapping API
   ===================================================================== */

export interface SupplyChainNode {
  id: string;
  node_name: string;
  node_type: string;
  tier_level: number;
  legal_entity_name?: string | null;
  tax_id?: string | null;
  registration_number?: string | null;
  address?: Record<string, any> | null;
  country_code?: string | null;
  state_code?: string | null;
  city?: string | null;
  contact_person?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  categories_supplied?: string[] | null;
  annual_spend_usd?: number | null;
  risk_level: string;
  risk_score: number;
  risk_factors?: Record<string, any> | null;
  status: string;
  parent_node_id?: string | null;
  children?: SupplyChainNode[];
  created_at: string;
  updated_at: string;
}

export interface SupplyChainRelationship {
  id: string;
  parent_node_id: string;
  child_node_id: string;
  relationship_type: string;
  contract_id?: string | null;
  contract_start_date?: string | null;
  contract_end_date?: string | null;
  contracted_value_usd?: number | null;
  lead_time_days?: number | null;
  moq?: string | null;
  payment_terms?: Record<string, any> | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface SupplyChainListResponse {
  data: SupplyChainNode[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface SupplyChainTierGraph {
  max_depth: number;
  total_nodes: number;
  total_relationships: number;
  max_tier: number;
  by_tier: Record<number, number>;
  by_risk: Record<string, number>;
  by_type: Record<string, number>;
  trees: any[];
  generated_at: string;
}

export interface SupplyChainRiskSummary {
  total_nodes: number;
  total_annual_spend_usd: number;
  risk_distribution: Record<string, number>;
  high_risk_nodes: number;
  critical_risk_nodes: number;
  high_risk_spend_usd: number;
  critical_risk_spend_usd: number;
  by_tier_risk: Record<string, Record<string, number>>;
  risk_by_tier: Record<number, { low: number; medium: number; high: number; critical: number }>;
  generated_at: string;
}

export interface SupplyChainHeatmap {
  tiers: number[];
  risk_levels: string[];
  matrix: Array<{
    tier: number;
    risk_level: string;
    node_count: number;
    total_spend_usd: number;
    avg_risk_score: number;
  }>;
  generated_at: string;
}

export interface SupplyChainCriticalPath {
  critical_nodes: Array<{
    id: string;
    node_name: string;
    node_type: string;
    tier_level: number;
    risk_level: string;
    risk_score: number;
    annual_spend_usd: number;
    criticality_score: number;
    parent_node_id?: string | null;
  }>;
  total_critical_nodes: number;
  critical_spend_usd: number;
  generated_at: string;
}

export async function scmListNodes(
  orgId: string,
  params?: {
    node_type?: string;
    tier_level?: number;
    risk_level?: string;
    status?: string;
    page?: number;
    limit?: number;
  },
): Promise<SupplyChainListResponse> {
  const response = await api.get(
    `/private/supply-chain-mapping/nodes?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function scmCreateNode(
  orgId: string,
  data: Partial<SupplyChainNode>,
): Promise<SupplyChainNode> {
  const response = await api.post(
    `/private/supply-chain-mapping/nodes?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function scmGetNode(
  orgId: string,
  id: string,
): Promise<SupplyChainNode & { children: SupplyChainNode[]; relationships: SupplyChainRelationship[]; latest_risk_assessment: any }> {
  const response = await api.get(
    `/private/supply-chain-mapping/nodes/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function scmUpdateNode(
  orgId: string,
  id: string,
  data: Partial<SupplyChainNode>,
): Promise<SupplyChainNode> {
  const response = await api.post(
    `/private/supply-chain-mapping/nodes/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function scmAssessRisk(
  orgId: string,
  nodeId: string,
  data: { risk_level: string; risk_score: number; risk_factors?: Record<string, any>; assessment_notes?: string; next_assessment_due?: string },
): Promise<any> {
  const response = await api.post(
    `/private/supply-chain-mapping/nodes/${encodeURIComponent(nodeId)}/risk?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function scmListRelationships(
  orgId: string,
  params?: { parent_node_id?: string; child_node_id?: string; relationship_type?: string },
): Promise<SupplyChainRelationship[]> {
  const response = await api.get(
    `/private/supply-chain-mapping/relationships?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function scmCreateRelationship(
  orgId: string,
  data: {
    parent_node_id: string;
    child_node_id: string;
    relationship_type: string;
    contract_id?: string;
    contracted_value_usd?: number;
    lead_time_days?: number;
    moq?: string;
    payment_terms?: Record<string, any>;
  },
): Promise<SupplyChainRelationship> {
  const response = await api.post(
    `/private/supply-chain-mapping/relationships?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function scmGetTierGraph(
  orgId: string,
  params?: { root_node_id?: string; max_depth?: number },
): Promise<SupplyChainTierGraph> {
  const response = await api.get(
    `/private/supply-chain-mapping/graph?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function scmGetRiskSummary(
  orgId: string,
): Promise<SupplyChainRiskSummary> {
  const response = await api.get(
    `/private/supply-chain-mapping/risk-summary?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function scmGetHeatmap(
  orgId: string,
): Promise<SupplyChainHeatmap> {
  const response = await api.get(
    `/private/supply-chain-mapping/heatmap?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function scmGetCriticalPath(
  orgId: string,
): Promise<SupplyChainCriticalPath> {
  const response = await api.get(
    `/private/supply-chain-mapping/critical-path?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

/* =====================================================================
   Contract Clause Intelligence API
   ===================================================================== */

export interface ContractClause {
  id: string;
  contract_id: string;
  contract_name?: string | null;
  category: string;
  clause_type: string;
  clause_text: string;
  start_position: number;
  end_position: number;
  risk_level: string;
  risk_score: number;
  risk_factors?: Record<string, any> | null;
  status: string;
  extraction_method: string;
  confidence_score: number;
  extracted_entities?: Record<string, any> | null;
  suggested_revision?: string | null;
  review_notes?: string | null;
  reviewed_by?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ContractClauseListResponse {
  data: ContractClause[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface ContractClauseDashboard {
  total_clauses: number;
  high_risk_clauses: number;
  critical_clauses: number;
  by_category: Record<string, number>;
  by_risk: Record<string, number>;
  by_status: Record<string, number>;
  recent_clauses: ContractClause[];
  generated_at: string;
}

export interface ContractClauseSummary {
  contract_id: string;
  total_clauses: number;
  high_risk_clauses: number;
  average_risk_score: number;
  unreviewed_clauses: number;
  by_category: Record<string, number>;
  clauses: ContractClause[];
  generated_at: string;
}

export interface ClauseExtractionResult {
  job_id: string;
  contract_id: string;
  contract_name?: string | null;
  status: string;
  clauses_found: number;
  clauses_high_risk: number;
  clauses: ContractClause[];
  completed_at?: string | null;
}

export async function cciListClauses(
  orgId: string,
  params?: {
    contract_id?: string;
    category?: string;
    risk_level?: string;
    status?: string;
    page?: number;
    limit?: number;
  },
): Promise<ContractClauseListResponse> {
  const response = await api.get(
    `/private/contract-clause-intelligence/clauses?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cciGetClause(
  orgId: string,
  id: string,
): Promise<ContractClause> {
  const response = await api.get(
    `/private/contract-clause-intelligence/clauses/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function cciReviewClause(
  orgId: string,
  id: string,
  data: {
    status: string;
    risk_level?: string;
    risk_score?: number;
    review_notes?: string;
    suggested_revision?: string;
  },
): Promise<ContractClause> {
  const response = await api.post(
    `/private/contract-clause-intelligence/clauses/${encodeURIComponent(id)}/review?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function cciExtractClauses(
  orgId: string,
  data: {
    contract_id: string;
    contract_name?: string;
    contract_text: string;
    method?: string;
  },
): Promise<ClauseExtractionResult> {
  const response = await api.post(
    `/private/contract-clause-intelligence/extract?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function cciListExtractions(
  orgId: string,
  params?: { contract_id?: string; status?: string },
): Promise<any[]> {
  const response = await api.get(
    `/private/contract-clause-intelligence/extractions?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cciListTemplates(
  orgId: string,
  params?: { category?: string; is_default?: boolean },
): Promise<any[]> {
  const response = await api.get(
    `/private/contract-clause-intelligence/templates?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cciCreateTemplate(
  orgId: string,
  data: {
    category: string;
    template_name: string;
    clause_text: string;
    risk_level?: string;
    risk_score?: number;
    is_default?: boolean;
    is_active?: boolean;
    description?: string;
  },
): Promise<any> {
  const response = await api.post(
    `/private/contract-clause-intelligence/templates?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function cciGetDashboard(
  orgId: string,
): Promise<ContractClauseDashboard> {
  const response = await api.get(
    `/private/contract-clause-intelligence/dashboard?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function cciGetContractSummary(
  orgId: string,
  contractId: string,
): Promise<ContractClauseSummary> {
  const response = await api.get(
    `/private/contract-clause-intelligence/contracts/${encodeURIComponent(contractId)}/summary?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

/* =====================================================================
   Dynamic Pricing Engine API
   ===================================================================== */

export interface PricingRule {
  id: string;
  rule_name: string;
  description?: string | null;
  strategy: string;
  status: string;
  product_scope?: Record<string, any> | null;
  customer_scope?: Record<string, any> | null;
  change_type: string;
  change_value: number;
  min_price?: number | null;
  max_price?: number | null;
  target_margin_percent?: number | null;
  effective_from: string;
  effective_to?: string | null;
  priority: number;
  conditions?: Record<string, any> | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PriceRecommendation {
  id: string;
  product_id: string;
  product_name?: string | null;
  product_category?: string | null;
  current_price: number;
  recommended_price: number;
  change_type: string;
  change_value: number;
  change_percent?: number | null;
  confidence_score: number;
  reasoning?: Record<string, any> | null;
  market_data?: Record<string, any> | null;
  status: string;
  recommended_at: string;
  expires_at?: string | null;
  applied_by?: string | null;
  applied_at?: string | null;
  created_at: string;
}

export interface PriceCompetitorSnapshot {
  id: string;
  competitor_name: string;
  product_id: string;
  product_name?: string | null;
  price: number;
  currency?: string | null;
  source_url?: string | null;
  attributes?: Record<string, any> | null;
  captured_at: string;
}

export interface PriceChangeLog {
  id: string;
  product_id: string;
  rule_id?: string | null;
  old_price: number;
  new_price: number;
  change_type: string;
  change_value: number;
  change_percent?: number | null;
  reason?: string | null;
  changed_by?: string | null;
  changed_at: string;
}

export interface PricingRuleListResponse {
  data: PricingRule[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface PriceRecommendationListResponse {
  data: PriceRecommendation[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface PriceChangeLogListResponse {
  data: PriceChangeLog[];
  total: number;
  page: number;
  limit: number;
  total_pages: number;
}

export interface PricingDashboard {
  total_rules: number;
  active_rules: number;
  pending_recommendations: number;
  applied_recommendations: number;
  total_price_changes: number;
  by_strategy: Record<string, { total: number; active: number }>;
  recent_changes: PriceChangeLog[];
  generated_at: string;
}

export interface GenerateRecommendationsResult {
  recommendations_generated: number;
  recommendations: PriceRecommendation[];
  generated_at: string;
  message?: string;
}

export async function dpListRules(
  orgId: string,
  params?: { strategy?: string; status?: string; page?: number; limit?: number },
): Promise<PricingRuleListResponse> {
  const response = await api.get(
    `/private/dynamic-pricing/rules?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function dpCreateRule(
  orgId: string,
  data: Partial<PricingRule>,
): Promise<PricingRule> {
  const response = await api.post(
    `/private/dynamic-pricing/rules?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function dpGetRule(
  orgId: string,
  id: string,
): Promise<PricingRule> {
  const response = await api.get(
    `/private/dynamic-pricing/rules/${encodeURIComponent(id)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function dpToggleRule(
  orgId: string,
  id: string,
  status: string,
): Promise<{ id: string; status: string }> {
  const response = await api.post(
    `/private/dynamic-pricing/rules/${encodeURIComponent(id)}/toggle?orgId=${encodeURIComponent(orgId)}`,
    { status },
  );
  return response.data;
}

export async function dpListRecommendations(
  orgId: string,
  params?: { product_id?: string; status?: string; page?: number; limit?: number },
): Promise<PriceRecommendationListResponse> {
  const response = await api.get(
    `/private/dynamic-pricing/recommendations?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function dpGenerateRecommendations(
  orgId: string,
  data?: { product_id?: string; strategy?: string },
): Promise<GenerateRecommendationsResult> {
  const response = await api.post(
    `/private/dynamic-pricing/recommendations/generate?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function dpApplyRecommendation(
  orgId: string,
  id: string,
  data?: { approved_price?: number },
): Promise<any> {
  const response = await api.post(
    `/private/dynamic-pricing/recommendations/${encodeURIComponent(id)}/apply?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function dpListCompetitors(
  orgId: string,
  params?: { product_id?: string; competitor_name?: string },
): Promise<PriceCompetitorSnapshot[]> {
  const response = await api.get(
    `/private/dynamic-pricing/competitors?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function dpAddCompetitorSnapshot(
  orgId: string,
  data: {
    competitor_name: string;
    product_id: string;
    product_name?: string;
    price: number;
    currency?: string;
    source_url?: string;
    attributes?: Record<string, any>;
  },
): Promise<PriceCompetitorSnapshot> {
  const response = await api.post(
    `/private/dynamic-pricing/competitors?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function dpListChangeLogs(
  orgId: string,
  params?: { product_id?: string; page?: number; limit?: number },
): Promise<PriceChangeLogListResponse> {
  const response = await api.get(
    `/private/dynamic-pricing/change-logs?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function dpGetDashboard(
  orgId: string,
): Promise<PricingDashboard> {
  const response = await api.get(
    `/private/dynamic-pricing/dashboard?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

/* =====================================================================
   Managed File Transfer (MFT) API
   ===================================================================== */
export interface MftConnection {
  endpoint_name: string;
  protocol: string;
  host: string;
  port: number;
  username: string | null;
  is_active: boolean;
  status: string;
  total_transfers: number;
  failed_transfers: number;
  last_error: string | null;
  created_at: string;
}

export interface MftTransfer {
  id: string;
  connection_id: string | null;
  direction: string;
  status: string;
  remote_path: string;
  file_name: string;
  file_size: number;
  error_message: string | null;
  retry_count: number;
  max_retries: number;
  completed_at: string | null;
  created_at: string;
}

export interface MftMessage {
  id: string;
  message_id: string;
  protocol: string;
  subject: string;
  disposition: string;
  sent_at: string | null;
  received_at: string | null;
  created_at: string;
}

export async function mftListConnections(orgId: string): Promise<MftConnection[]> {
  const response = await api.get(`/private/mft/connections?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function mftCreateConnection(
  orgId: string,
  data: {
    endpoint_name: string;
    protocol: string;
    host: string;
    port?: number;
    username?: string;
    password?: string;
    as2_config?: Record<string, any>;
    sftp_config?: Record<string, any>;
    remote_directories?: Record<string, any>;
  },
): Promise<MftConnection> {
  const response = await api.post(`/private/mft/connections?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function mftTestConnection(orgId: string, connectionId: string): Promise<any> {
  const response = await api.post(
    `/private/mft/connections/${encodeURIComponent(connectionId)}/test?orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response.data;
}

export async function mftListTransfers(
  orgId: string,
  params?: { status?: string; direction?: string; connection_id?: string; limit?: number; offset?: number },
): Promise<{ data: MftTransfer[]; total: number }> {
  const response = await api.get(
    `/private/mft/transfers?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function mftCreateTransfer(
  orgId: string,
  data: {
    connection_id?: string;
    direction: string;
    remote_path: string;
    file_name: string;
    file_size: number;
    mime_type?: string;
    max_retries?: number;
  },
): Promise<MftTransfer> {
  const response = await api.post(`/private/mft/transfers?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function mftProcessTransfer(orgId: string, transferId: string): Promise<MftTransfer> {
  const response = await api.post(
    `/private/mft/transfers/${encodeURIComponent(transferId)}/process?orgId=${encodeURIComponent(orgId)}`,
    {},
  );
  return response.data;
}

export async function mftListMessages(
  orgId: string,
  params?: { disposition?: string; connection_id?: string; protocol?: string; limit?: number; offset?: number },
): Promise<{ data: MftMessage[]; total: number }> {
  const response = await api.get(
    `/private/mft/messages?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function mftCreateMessage(
  orgId: string,
  data: {
    message_id: string;
    protocol: string;
    subject: string;
    headers?: string;
    body?: string;
    disposition?: string;
  },
): Promise<MftMessage> {
  const response = await api.post(
    `/private/mft/messages?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function mftGetDashboard(orgId: string): Promise<any> {
  const response = await api.get(`/private/mft/dashboard?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   CPM Advanced Planning API
   Materials Requirements Planning, Production Scheduling, Capacity Planning
   ===================================================================== */

export interface CPM_MRPPlan {
  id: string;
  organization_id: string;
  plan_type: 'material_requirements' | 'capacity_requirements' | 'sales_forecast';
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  parent_plan_id: string | null;
  created_by: string;
  total_material_cost: number;
  total_capacity_hours: number;
  total_labor_hours: number;
  constraints: Record<string, any> | null;
  description: string | null;
  started_at: Date | null;
  completed_at: Date | null;
  results: Record<string, any> | null;
  error_details: Record<string, any> | null;
  created_at: Date;
  updated_at: Date;
}

export interface CPM_ProductionSchedule {
  id: string;
  organization_id: string;
  item_id: string;
  sku: string;
  item_name: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'delayed';
  scheduled_start: string;
  scheduled_end: string;
  actual_start: string | null;
  actual_end: string | null;
  planned_quantity: number | null;
  produced_quantity: number | null;
  yield_target: number;
  setup_time: number;
  run_time: number;
  teardown_time: number;
  total_time: number;
  machine_id: string;
  workcenter_id: string;
  priority: 'low' | 'normal' | 'high' | 'critical';
  lot_size: string | null;
  bottleneck_step: string | null;
  operation_sequence: string;
  routing_id: string;
  parent_job_id: string;
  constraints: string | null;
  dependencies: string[] | null;
  progress: number;
  efficiency: number;
  scrap_rate: number;
  estimated_cost: number;
  actual_cost: number | null;
  notes: string | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface CPM_CapacityPlan {
  id: string;
  organization_id: string;
  resource_id: string;
  resource_type: 'machine' | 'labor' | 'floor_space' | 'energy' | 'raw_material';
  resource_name: string;
  status: 'available' | 'constrained' | 'bottleneck' | 'excess';
  period_start: Date;
  period_end: Date;
  capacity_hours: number;
  used_hours: number;
  available_hours: number;
  utilization_rate: number;
  efficiency_percent: number;
  constraints: Record<string, any> | null;
  breakdowns: Record<string, any>[] | null;
  next_maintenance_date: Date | null;
  planned_downtime_hours: number;
  unplanned_downtime_hours: number;
  cost_per_hour: number;
  total_cost: number;
  created_by: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface CPM_DemandPlan {
  id: string;
  organization_id: string;
  item_id: string;
  sku: string;
  item_name: string;
  status: 'planned' | 'buffered' | 'committed' | 'released' | 'expailed';
  source: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
  source_reference_id: string | null;
  promised_date: Date;
  quantity: number;
  unit_price: number;
  extended_price: number;
  customer_id: string | null;
  customer_name: string | null;
  sales_order_id: string | null;
  po_id: string | null;
  rfq_id: string | null;
  confidence: number;
  fill_rate_target: number;
  attributes: Record<string, any> | null;
  notes: string | null;
  commitment_status: number;
  committed_at: Date | null;
  released_at: Date | null;
  shipped_at: Date | null;
  delivered_at: Date | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

export interface CPM_BoMLine {
  id: string;
  organization_id: string;
  parent_item_id: string;
  parent_sku: string;
  parent_name: string;
  component_item_id: string;
  component_sku: string;
  component_name: string;
  line_type: 'standard' | 'phantom' | 'alternative' | 'configurable';
  quantity: number;
  unit_of_measure: number;
  uom_code: string | null;
  scrap_allowance: number;
  yield_rate: number;
  lead_time: number;
  supplier_id: string | null;
  supplier_name: string | null;
  substitution_priority: 'preferred' | 'approved' | 'sourcing_pool' | 'any' | null;
  alternative_items: string[] | null;
  fixed_cost: number;
  variable_cost: number;
  routing_operation: string | null;
  setup_minutes: number;
  run_minutes: number;
  teardown_minutes: number;
  constraints: Record<string, any> | null;
  quality_target: number;
  compliance_required: number;
  sort_order: number;
  is_active: boolean;
  effective_from: Date | null;
  effective_to: Date | null;
  created_by: string;
  created_at: Date;
  updated_at: Date;
}

// MRP Planning
export async function cpmCreateMRPPlan(
  orgId: string,
  data: {
    plan_type: 'material_requirements' | 'capacity_requirements' | 'sales_forecast';
    horizon_months?: number;
    constraints?: Record<string, any>;
  },
): Promise<CPM_MRPPlan> {
  const response = await api.post(
    `/private/cpm-advanced-planning/mrp-plans?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function cpmRunMRPPlan(
  orgId: string,
  planId: string,
): Promise<{ schedules: CPM_ProductionSchedule[]; capacities: CPM_CapacityPlan[] }> {
  const response = await api.post(
    `/private/cpm-advanced-planning/mrp-plans/${encodeURIComponent(planId)}/run?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function cpmListMRPPlans(
  orgId: string,
  params?: { status?: string; limit?: number },
): Promise<CPM_MRPPlan[]> {
  const response = await api.get(
    `/private/cpm-advanced-planning/mrp-plans?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cpmGetMRPPlan(
  orgId: string,
  planId: string,
): Promise<CPM_MRPPlan> {
  const response = await api.get(
    `/private/cpm-advanced-planning/mrp-plans/${encodeURIComponent(planId)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

// Production Scheduling
export async function cpmCreateSchedule(
  orgId: string,
  data: {
    item_id: string;
    planned_quantity: number;
    scheduled_start: Date;
    scheduled_end: Date;
    priority?: 'low' | 'normal' | 'high' | 'critical';
    constraints?: Record<string, any>;
  },
): Promise<CPM_ProductionSchedule> {
  const response = await api.post(
    `/private/cpm-advanced-planning/schedules?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function cpmListSchedules(
  orgId: string,
  params?: {
    status?: string;
    priority?: string;
    item_id?: string;
    machine_id?: string;
    from?: string;
    to?: string;
    limit?: number;
  },
): Promise<CPM_ProductionSchedule[]> {
  const response = await api.get(
    `/private/cpm-advanced-planning/schedules?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cpmUpdateScheduleStatus(
  orgId: string,
  scheduleId: string,
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'delayed',
  updates?: {
    actual_start?: Date;
    actual_end?: Date;
    produced_quantity?: number;
    actual_cost?: number;
  },
): Promise<CPM_ProductionSchedule> {
  const response = await api.put(
    `/private/cpm-advanced-planning/schedules/${encodeURIComponent(scheduleId)}/status?orgId=${encodeURIComponent(orgId)}`,
    { status, ...updates },
  );
  return response.data;
}

// Capacity Planning
export async function cpmListCapacities(
  orgId: string,
  params?: {
    type?: 'machine' | 'labor' | 'floor_space' | 'energy' | 'raw_material';
    bottleneck?: boolean;
    from?: string;
    to?: string;
  },
): Promise<CPM_CapacityPlan[]> {
  const response = await api.get(
    `/private/cpm-advanced-planning/capacities?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cpmGetBottlenecks(
  orgId: string,
  threshold?: number,
): Promise<CPM_CapacityPlan[]> {
  const response = await api.get(
    `/private/cpm-advanced-planning/capacities?orgId=${encodeURIComponent(orgId)}&bottleneck=true`,
  );
  return response.data;
}

// Demand Planning
export async function cpmCreateDemandPlan(
  orgId: string,
  data: {
    sku: string;
    promised_date: Date;
    quantity: number;
    source?: 'forecast' | 'sales_order' | 'rfq' | 'campaign' | 'promotion' | 'manual';
    source_reference_id?: string;
    confidence?: number;
    customer_id?: string;
  },
): Promise<CPM_DemandPlan> {
  const response = await api.post(
    `/private/cpm-advanced-planning/demands?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function cpmListDemandPlans(
  orgId: string,
  params?: {
    status?: string;
    sku?: string;
    from?: string;
    to?: string;
  },
): Promise<CPM_DemandPlan[]> {
  const response = await api.get(
    `/private/cpm-advanced-planning/demands?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

// Supply Chain Analysis
export async function cpmGetSupplyChainImpact(
  orgId: string,
  itemId: string,
): Promise<{
  impactedItems: Array<{
    item_id: string;
    sku: string;
    name: string;
    dependency_depth: number;
    lead_time_impact: number;
  }>;
  totalExposure: number;
}> {
  const response = await api.get(
    `/private/cpm-advanced-planning/supply-chain-impact/${encodeURIComponent(itemId)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function cpmValidateSupplyChainCompleteness(
  orgId: string,
  itemId: string,
): Promise<{
  complete: boolean;
  missingItems: Array<{
    component_id: string;
    required: number;
    available: number;
    gap: number;
  }>;
}> {
  const response = await api.get(
    `/private/cpm-advanced-planning/supply-chain-validation/${encodeURIComponent(itemId)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

// Analytics
export async function cpmGetPlanningAnalytics(
  orgId: string,
  months?: number,
): Promise<{
  schedules: { date: string; count: number }[];
  utilization: { machine_id: string; name: string; avg_utilization: number }[];
  bottlenecks: CPM_CapacityPlan[];
  forecastAccuracy: { mape: number; count: number } | null;
}> {
  const params = months ? { months } : undefined;
  const response = await api.get(
    `/private/cpm-advanced-planning/analytics?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function cpmGenerateBOMFromForecasts(
  orgId: string,
  data: {
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
  },
): Promise<CPM_BoMLine[]> {
  const response = await api.post(
    `/private/cpm-advanced-planning/bom/generate?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

/* =====================================================================
   AI Process Mining API
   ===================================================================== */

export interface ProcessMiningEvent {
  organization_id: string;
  event_type: string;
  event_name?: string;
  case_id: string;
  activity_id?: string;
  start_time: Date;
  end_time?: Date;
  duration_ms?: number;
  actor_id?: string;
  actor_role?: string;
  resource_type?: string;
  resource_id?: string;
  status?: string;
  metadata?: Record<string, any>;
}

export interface ProcessMiningPattern {
  id: string;
  organization_id: string;
  pattern_name: string;
  pattern_type: 'bottleneck' | 'loop' | 'parallel' | 'branch' | 'sequential' | 'cycle';
  frequency: number;
  support: number;
  confidence: number;
  affected_case_count: number;
  description?: string;
  visualization_data?: Record<string, any>;
}

export interface ProcessMiningInsight {
  id: string;
  organization_id: string;
  insight_type: 'bottleneck' | 'inefficiency' | 'risk' | 'opportunity' | 'compliance';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  affected_activities: string[];
  impact_score: number;
  recommendations?: string[];
  confidence_score: number;
  calculated_at: string;
  resolved?: boolean;
  resolved_at?: string;
}

/** Record a process mining event */
export async function pmRecordEvent(orgId: string, event: ProcessMiningEvent): Promise<ProcessMiningEvent> {
  const response = await api.post('/private/ai/process-mining/events', event);
  return response.data;
}

/** Discover process patterns */
export async function pmDiscoverPatterns(
  orgId: string,
  options?: {
    startDate?: string;
    endDate?: string;
    processTypes?: string[];
    minSupport?: number;
    minConfidence?: number;
  },
): Promise<ProcessMiningPattern[]> {
  const response = await api.post('/private/ai/process-mining/patterns/discover', options || {});
  return response.data;
}

/** List process mining patterns */
export async function pmListPatterns(
  orgId: string,
  options?: { type?: string; status?: string; limit?: number },
): Promise<ProcessMiningPattern[]> {
  const response = await api.get('/private/ai/process-mining/patterns', { params: options });
  return response.data;
}

/** Generate process insights */
export async function pmGenerateInsights(
  orgId: string,
  options?: { insight_type?: 'bottleneck' | 'efficiency' | 'risk' | 'compliance' },
): Promise<ProcessMiningInsight[]> {
  const response = await api.post('/private/ai/process-mining/insights/generate', options || {});
  return response.data;
}

/** List process mining insights */
export async function pmListInsights(
  orgId: string,
  options?: { type?: string; severity?: string; resolved?: boolean; limit?: number },
): Promise<ProcessMiningInsight[]> {
  const params: Record<string, string | number | boolean | undefined> = {};
  if (options?.type) params.type = options.type;
  if (options?.severity) params.severity = options.severity;
  if (options?.resolved !== undefined) params.resolved = options.resolved;
  if (options?.limit) params.limit = options.limit;

  const response = await api.get('/private/ai/process-mining/insights', { params });
  return response.data;
}

/** Get process timeline for a case */
export async function pmGetTimeline(
  orgId: string,
  caseId: string,
): Promise<{
  events: ProcessMiningEvent[];
  activities: string[];
  timeline: Array<{ activity: string; start: Date; end: Date; duration_ms: number }>;
}> {
  const response = await api.get(`/private/ai/process-mining/timeline/${encodeURIComponent(caseId)}`);
  return response.data;
}

/** Get performance metrics */
export async function pmGetPerformanceMetrics(
  orgId: string,
  options?: { startDate?: string; endDate?: string },
): Promise<{
  totalEvents: number;
  totalCases: number;
  avgDurationMs: number;
  medianDurationMs: number;
  bottleneckRate: number;
  byEventType: Record<string, number>;
  trends: Array<{ date: string; eventCount: number; avgDuration: number }>;
}> {
  const response = await api.get('/private/ai/process-mining/performance', { params: options });
  return response.data;
}

/** List events */
export async function pmListEvents(
  orgId: string,
  options?: { caseId?: string; type?: string; limit?: number },
): Promise<ProcessMiningEvent[]> {
  const response = await api.get('/private/ai/process-mining/events', { params: options });
  return response.data;
}

/** Analyze process with AI */
export async function pmAnalyzeProcess(
  orgId: string,
  data: {
    analysis_type: 'bottleneck' | 'efficiency' | 'risk' | 'optimization' | 'compliance';
    scope?: 'current' | 'historical' | 'all';
    parameters?: Record<string, any>;
  },
): Promise<any> {
  const response = await api.post('/private/ai/process-mining/analyze', data);
  return response.data;
}

/** Predict delay for a workflow */
export async function pmPredictDelay(
  orgId: string,
  data: {
    predicted_activities: string[];
    current_status: string;
    context?: Record<string, any>;
  },
): Promise<any> {
  const response = await api.post('/private/ai/process-mining/predict-delay', data);
  return response.data;
}

/** Optimize a workflow */
export async function pmOptimizeWorkflow(
  orgId: string,
  data: {
    workflow_definition: Record<string, any>;
    constraints?: Record<string, any>;
    objectives?: string[];
  },
): Promise<any> {
  const response = await api.post('/private/ai/process-mining/optimize-workflow', data);
  return response.data;
}

/* =====================================================================
   AI Performance Intelligence API
   ===================================================================== */

export interface PerformanceMetricInput {
  metric_name: string;
  metric_type: 'time' | 'count' | 'ratio' | 'value';
  value: number;
  unit?: string;
  baseline_value?: number;
  target_value?: number;
  process_id?: string;
  task_id?: string;
  measured_at?: Date;
  metadata?: Record<string, any>;
}

export interface PerformanceAnomaly {
  id: string;
  organization_id: string;
  metric_name: string;
  anomaly_type: 'spike' | 'drop' | 'deviation' | 'trend_change';
  severity: 'low' | 'medium' | 'high' | 'critical';
  detected_at: string;
  measured_at?: string;
  expected_value?: number;
  actual_value: number;
  deviation_percent: number;
  description: string;
  process_id?: string;
  resolved?: boolean;
  resolved_at?: string;
}

export interface PerformanceForecast {
  id: string;
  organization_id: string;
  metric_name: string;
  model_type: string;
  accuracy: number;
  forecast_periods: number;
  created_at: string;
  expires_at: string;
  forecast_values: Array<{
    period: string;
    value: number;
    confidence_lower?: number;
    confidence_upper?: number;
  }>;
}

/** Record a performance metric */
export async function perfRecordMetric(orgId: string, metric: PerformanceMetricInput): Promise<any> {
  const response = await api.post('/private/ai/performance/metrics', metric);
  return response.data;
}

/** Record batch performance metrics */
export async function perfRecordBatchMetrics(orgId: string, metrics: PerformanceMetricInput[]): Promise<{ recorded: number }> {
  const response = await api.post('/private/ai/performance/metrics/batch', { metrics });
  return response.data;
}

/** Analyze performance */
export async function perfAnalyze(
  orgId: string,
  options?: {
    processId?: string;
    startDate?: string;
    endDate?: string;
    metrics?: string[];
    granularity?: 'hourly' | 'daily' | 'weekly' | 'monthly';
  },
): Promise<{
  metrics: any[];
  anomalies: PerformanceAnomaly[];
  trends: Array<{ metric: string; trend: 'improving' | 'declining' | 'stable' | 'volatile' }>;
  summary: Record<string, { avg: number; min: number; max: number; count: number }>;
}> {
  const response = await api.post('/private/ai/performance/analyze', options || {});
  return response.data;
}

/** List performance anomalies */
export async function perfListAnomalies(
  orgId: string,
  options?: { severity?: string; resolved?: boolean; metric?: string; limit?: number },
): Promise<PerformanceAnomaly[]> {
  const response = await api.get('/private/ai/performance/anomalies', { params: options });
  return response.data;
}

/** Resolve an anomaly */
export async function perfResolveAnomaly(
  orgId: string,
  anomalyId: string,
  notes?: string,
): Promise<PerformanceAnomaly> {
  const response = await api.post(`/private/ai/performance/anomalies/${encodeURIComponent(anomalyId)}/resolve`, { notes });
  return response.data;
}

/** Generate performance forecast */
export async function perfGenerateForecast(
  orgId: string,
  data: {
    metric_name: string;
    months?: number;
    process_id?: string;
  },
): Promise<{
  forecast: Array<{ period: string; predicted_value: number; confidence_lower: number; confidence_upper: number }>;
  model_used: string;
  accuracy: number;
}> {
  const response = await api.post('/private/ai/performance/forecast', data);
  return response.data;
}

/** Detect bottlenecks for a process */
export async function perfDetectBottlenecks(orgId: string, processId: string): Promise<any | null> {
  const response = await api.get(`/private/ai/performance/bottlenecks/${encodeURIComponent(processId)}`);
  return response.data;
}

/** Get performance heatmap */
export async function perfGetHeatmap(
  orgId: string,
  options?: { days?: number; metric?: string },
): Promise<{
  metrics: string[];
  periods: string[];
  matrix: number[][];
}> {
  const response = await api.get('/private/ai/performance/heatmap', { params: options });
  return response.data;
}

/* =====================================================================
   Supply Chain Orchestration API
   ===================================================================== */

export type NodeType = 
  | 'supplier'
  | 'manufacturer'
  | 'distributor'
  | 'warehouse'
  | 'retailer'
  | 'consumer'
  | 'logistics'
  | 'service_provider';

export type NodeStatus = 'active' | 'inactive' | 'suspended' | 'degraded' | 'critical';

export type EdgeType = 
  | 'supply'
  | 'manufacture'
  | 'distribute'
  | 'service'
  | 'logistics'
  | 'data';

export type EdgeStatus = 'active' | 'inactive' | 'blocked' | 'maintenance';

export type EventType = 
  | 'order_created'
  | 'order_confirmed'
  | 'order_cancelled'
  | 'shipment_dispatched'
  | 'delivery_in_transit'
  | 'delivery_delivered'
  | 'delivery_late'
  | 'production_started'
  | 'production_completed'
  | 'quality_inspection'
  | 'quality_approved'
  | 'quality_rejected'
  | 'inventory_update'
  | 'stock_low'
  | 'stock_out'
  | 'supplier_alert'
  | 'disaster'
  | 'maintenance'
  | 'recovery';

export type EventPriority = 'low' | 'medium' | 'high' | 'critical';

export type EventStatus = 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';

export type OrchestrationStatus = 
  | 'draft'
  | 'active'
  | 'paused'
  | 'stopped'
  | 'completed'
  | 'failed';


export interface SupplyChainEdge {
  id: string;
  organizationId: string;
  fromNodeId: string;
  toNodeId: string;
  edgeId: string;
  edgeType: EdgeType;
  status: EdgeStatus;
  capacity?: number;
  utilization?: number;
  leadTimeDays?: number;
  cost?: number;
  currency?: string;
  constraints?: Record<string, any>;
  performanceMetrics?: {
    onTimeDeliveryRate?: number;
    qualityScore?: number;
    costVariance?: number;
    leadTimeVariance?: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface SupplyChainEvent {
  id: string;
  organizationId: string;
  sourceNodeId: string;
  relatedNodeId?: string;
  eventType: EventType;
  priority: EventPriority;
  eventId: string;
  payload: Record<string, any>;
  impact?: {
    estimatedCost?: number;
    estimatedDelayHours?: number;
    affectedNodes?: string[];
    affectedOrders?: string[];
    affectedShipments?: string[];
  };
  status: EventStatus;
  acknowledgedBy?: string;
  acknowledgedAt?: Date;
  resolvedBy?: string;
  resolvedAt?: Date;
  resolutionNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupplyChainOrchestration {
  id: string;
  organizationId: string;
  orchestrationId: string;
  name: string;
  description: string;
  workflowDefinition: {
    nodes: Array<{ id: string; type: string; config: Record<string, any> }>;
    edges: Array<{ source: string; target: string; type: string }>;
  };
  status: OrchestrationStatus;
  triggers?: Array<Record<string, any>>;
  actions?: Array<Record<string, any>>;
  conditions?: Record<string, any>;
  settings?: {
    maxRetries?: number;
    retryDelaySeconds?: number;
    timeoutSeconds?: number;
    concurrencyLimit?: number;
    catchUpOnReconnect?: boolean;
  };
  executionState?: {
    currentStep?: string;
    activeNodes?: string[];
    completedNodes?: string[];
    failedNodes?: string[];
    inProgressNodes?: string[];
    lastUpdated?: Date;
    executionHistory?: Array<{
      nodeId: string;
      status: string;
      startedAt: Date;
      completedAt?: Date;
      durationMs?: number;
      error?: string;
    }>;
  };
  createdAt: Date;
  updatedAt: Date;
  startedBy?: string;
  stoppedBy?: string;
  lastRunAt?: Date;
  completedAt?: Date;
  failureReason?: string;
}

// Node operations
export async function scoCreateNode(orgId: string, node: Omit<SupplyChainNode, 'id' | 'organizationId' | 'createdAt' | 'updatedAt'>): Promise<SupplyChainNode> {
  const response = await api.post(`/private/supply-chain/nodes?orgId=${encodeURIComponent(orgId)}`, node);
  return response.data;
}

export async function scoListNodes(
  orgId: string,
  params?: { nodeType?: NodeType; status?: NodeStatus; search?: string; page?: number; limit?: number }
): Promise<{ data: SupplyChainNode[]; total: number }> {
  const response = await api.get(`/private/supply-chain/nodes?orgId=${encodeURIComponent(orgId)}`, { params });
  return response.data;
}

export async function scoGetNode(orgId: string, nodeId: string): Promise<SupplyChainNode> {
  const response = await api.get(`/private/supply-chain/nodes/${encodeURIComponent(nodeId)}?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function scoUpdateNode(orgId: string, nodeId: string, updates: Partial<SupplyChainNode>): Promise<SupplyChainNode> {
  const response = await api.patch(`/private/supply-chain/nodes/${encodeURIComponent(nodeId)}?orgId=${encodeURIComponent(orgId)}`, updates);
  return response.data;
}

export async function scoDeleteNode(orgId: string, nodeId: string): Promise<void> {
  await api.delete(`/private/supply-chain/nodes/${encodeURIComponent(nodeId)}?orgId=${encodeURIComponent(orgId)}`);
}

// Edge operations
export async function scoCreateEdge(orgId: string, edge: Omit<SupplyChainEdge, 'id' | 'organizationId' | 'createdAt' | 'updatedAt'>): Promise<SupplyChainEdge> {
  const response = await api.post(`/private/supply-chain/edges?orgId=${encodeURIComponent(orgId)}`, edge);
  return response.data;
}

export async function scoListEdges(
  orgId: string,
  params?: { fromNodeId?: string; toNodeId?: string; edgeType?: EdgeType; status?: EdgeStatus; page?: number; limit?: number }
): Promise<{ data: SupplyChainEdge[]; total: number }> {
  const response = await api.get(`/private/supply-chain/edges?orgId=${encodeURIComponent(orgId)}`, { params });
  return response.data;
}

export async function scoGetEdge(orgId: string, edgeId: string): Promise<SupplyChainEdge> {
  const response = await api.get(`/private/supply-chain/edges/${encodeURIComponent(edgeId)}?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

// Event operations
export async function scoCreateEvent(orgId: string, event: Omit<SupplyChainEvent, 'id' | 'organizationId' | 'createdAt' | 'updatedAt'>): Promise<SupplyChainEvent> {
  const response = await api.post(`/private/supply-chain/events?orgId=${encodeURIComponent(orgId)}`, event);
  return response.data;
}

export async function scoListEvents(
  orgId: string,
  params?: { eventType?: EventType; priority?: EventPriority; status?: EventStatus; sourceNodeId?: string; page?: number; limit?: number }
): Promise<{ data: SupplyChainEvent[]; total: number }> {
  const response = await api.get(`/private/supply-chain/events?orgId=${encodeURIComponent(orgId)}`, { params });
  return response.data;
}

export async function scoAcknowledgeEvent(orgId: string, eventId: string): Promise<SupplyChainEvent> {
  const response = await api.patch(`/private/supply-chain/events/${encodeURIComponent(eventId)}/acknowledge?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

// Orchestration operations
export async function scoCreateOrchestration(
  orgId: string,
  orchestration: Omit<SupplyChainOrchestration, 'id' | 'organizationId' | 'createdAt' | 'updatedAt' | 'startedBy' | 'stoppedBy'>
): Promise<SupplyChainOrchestration> {
  const response = await api.post(`/private/supply-chain/orchestrations?orgId=${encodeURIComponent(orgId)}`, orchestration);
  return response.data;
}

export async function scoListOrchestrations(
  orgId: string,
  params?: { status?: OrchestrationStatus; search?: string; page?: number; limit?: number }
): Promise<{ data: SupplyChainOrchestration[]; total: number }> {
  const response = await api.get(`/private/supply-chain/orchestrations?orgId=${encodeURIComponent(orgId)}`, { params });
  return response.data;
}

export async function scoGetOrchestration(orgId: string, orchestrationId: string): Promise<SupplyChainOrchestration> {
  const response = await api.get(`/private/supply-chain/orchestrations/${encodeURIComponent(orchestrationId)}?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function scoStartOrchestration(orgId: string, orchestrationId: string): Promise<SupplyChainOrchestration> {
  const response = await api.post(`/private/supply-chain/orchestrations/${encodeURIComponent(orchestrationId)}/start?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

export async function scoStopOrchestration(orgId: string, orchestrationId: string): Promise<SupplyChainOrchestration> {
  const response = await api.post(`/private/supply-chain/orchestrations/${encodeURIComponent(orchestrationId)}/stop?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

/* =====================================================================
   Supply Chain Control Tower API
   ===================================================================== */

export interface CtDashboard {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  scope?: 'regional' | 'global' | 'category' | 'supplier';
  layout?: Record<string, any>;
  widgets?: Record<string, any>;
  is_default: boolean;
  last_refreshed_at?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CtAlert {
  id: string;
  organization_id: string;
  dashboard_id?: string | null;
  title: string;
  description?: string | null;
  severity: 'low' | 'medium' | 'high' | 'critical' | 'emergency';
  status: 'open' | 'acknowledged' | 'resolved' | 'escalated' | 'closed';
  category?: string | null;
  assigned_to?: string | null;
  acknowledged_by?: string | null;
  resolved_by?: string | null;
  resolved_at?: string | null;
  acknowledged_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CtScenario {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  parameters?: Record<string, any>;
  status: 'draft' | 'active' | 'paused' | 'stopped' | 'completed' | 'failed';
  results?: Record<string, any>;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export async function ctListDashboards(orgId: string): Promise<CtDashboard[]> {
  const response = await api.get(`/private/control-tower/dashboards?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function ctCreateDashboard(orgId: string, data: Partial<CtDashboard>): Promise<CtDashboard> {
  const response = await api.post(`/private/control-tower/dashboards?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function ctGetDefaultDashboard(orgId: string): Promise<CtDashboard> {
  const response = await api.get(`/private/control-tower/dashboards/default?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function ctGetDashboardData(orgId: string, id: string): Promise<any> {
  const response = await api.get(`/private/control-tower/dashboards/${encodeURIComponent(id)}/data?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function ctGetHealthScore(orgId: string, id: string): Promise<any> {
  const response = await api.get(`/private/control-tower/dashboards/${encodeURIComponent(id)}/health-score?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function ctListAlerts(orgId: string, params?: { status?: string; severity?: string; category?: string; dashboardId?: string; offset?: number; limit?: number }): Promise<CtAlert[]> {
  const response = await api.get(`/private/control-tower/alerts?orgId=${encodeURIComponent(orgId)}`, { params });
  return response.data;
}

export async function ctCreateAlert(orgId: string, data: Partial<CtAlert>): Promise<CtAlert> {
  const response = await api.post(`/private/control-tower/alerts?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function ctAcknowledgeAlert(orgId: string, id: string): Promise<CtAlert> {
  const response = await api.post(`/private/control-tower/alerts/${encodeURIComponent(id)}/acknowledge?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

export async function ctResolveAlert(orgId: string, id: string, notes: string): Promise<CtAlert> {
  const response = await api.post(`/private/control-tower/alerts/${encodeURIComponent(id)}/resolve?orgId=${encodeURIComponent(orgId)}`, { notes });
  return response.data;
}

export async function ctListScenarios(orgId: string): Promise<CtScenario[]> {
  const response = await api.get(`/private/control-tower/scenarios?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function ctCreateScenario(orgId: string, data: Partial<CtScenario>): Promise<CtScenario> {
  const response = await api.post(`/private/control-tower/scenarios?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function ctRunScenario(orgId: string, id: string): Promise<CtScenario> {
  const response = await api.post(`/private/control-tower/scenarios/${encodeURIComponent(id)}/run?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

export async function ctGetExecutiveSummary(orgId: string): Promise<any> {
  const response = await api.get(`/private/control-tower/summary?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   Advanced Spend Intelligence API
   ===================================================================== */

export interface SpendAnalysis {
  id: string;
  organization_id: string;
  analysis_type: string;
  period_start: string;
  period_end: string;
  status: string;
  filters?: Record<string, any>;
  results?: Record<string, any>;
  insights?: any[];
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpendInsight {
  id: string;
  organization_id: string;
  analysis_id?: string | null;
  type: string;
  title: string;
  description?: string | null;
  priority: string;
  status: 'open' | 'in_progress' | 'resolved' | 'dismissed';
  assigned_to?: string | null;
  potential_savings?: number | null;
  created_at: string;
  updated_at: string;
}

export interface SpendModel {
  id: string;
  organization_id: string;
  name: string;
  model_type: string;
  status: string;
  accuracy?: number | null;
  trained_at?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface SpendPrediction {
  id: string;
  model_id: string;
  entity_type: string;
  entity_id: string;
  entity_name?: string | null;
  predicted_value?: number | null;
  confidence?: number | null;
  prediction_date?: string | null;
  created_at: string;
}

export async function siListAnalyses(orgId: string): Promise<SpendAnalysis[]> {
  const response = await api.get(`/private/advanced-spend-intelligence/analyses?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function siRunAnalysis(orgId: string, data: { analysisType: string; periodStart: string; periodEnd: string; filters?: Record<string, any> }): Promise<SpendAnalysis> {
  const response = await api.post(`/private/advanced-spend-intelligence/analyses?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function siListInsights(orgId: string): Promise<SpendInsight[]> {
  const response = await api.get(`/private/advanced-spend-intelligence/insights?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function siUpdateInsightStatus(orgId: string, id: string, data: { status: string; notes?: string }): Promise<SpendInsight> {
  const response = await api.put(`/private/advanced-spend-intelligence/insights/${encodeURIComponent(id)}/status?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function siListModels(orgId: string): Promise<SpendModel[]> {
  const response = await api.get(`/private/advanced-spend-intelligence/models?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function siTrainModel(orgId: string, id: string): Promise<SpendModel> {
  const response = await api.post(`/private/advanced-spend-intelligence/models/${encodeURIComponent(id)}/train?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

export async function siListPredictions(orgId: string): Promise<SpendPrediction[]> {
  const response = await api.get(`/private/advanced-spend-intelligence/predictions?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function siGetExecutiveSummary(orgId: string): Promise<any> {
  const response = await api.get(`/private/advanced-spend-intelligence/summary?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function siQuickMaverickAnalysis(orgId: string, data: { periodStart: string; periodEnd: string }): Promise<any> {
  const response = await api.post(`/private/advanced-spend-intelligence/quick-analysis/maverick?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function siQuickTailSpendAnalysis(orgId: string, data: { periodStart: string; periodEnd: string }): Promise<any> {
  const response = await api.post(`/private/advanced-spend-intelligence/quick-analysis/tail-spend?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

/* =====================================================================
   Autonomous Procurement API
   ===================================================================== */

export interface ApPolicy {
  id: string;
  organization_id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  automation_level: 'manual' | 'semi_automated' | 'fully_automated';
  status: 'draft' | 'active' | 'paused' | 'archived';
  approval_threshold?: number | null;
  max_order_value?: number | null;
  preferred_suppliers?: string[] | null;
  rules?: Record<string, any>;
  execution_count: number;
  successful_executions: number;
  last_executed_at?: string | null;
  created_by?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApExecution {
  id: string;
  policy_id: string;
  trigger_type: 'scheduled' | 'user_initiated' | 'event_driven' | 'threshold_breach';
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled' | 'awaiting_approval' | 'approved' | 'rejected';
  trigger_data?: Record<string, any>;
  results?: Record<string, any>;
  started_at?: string | null;
  completed_at?: string | null;
  error_message?: string | null;
  created_at: string;
  updated_at: string;
}

export async function apListPolicies(orgId: string): Promise<ApPolicy[]> {
  const response = await api.get(`/private/autonomous-procurement/policies?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function apCreatePolicy(orgId: string, data: Partial<ApPolicy>): Promise<ApPolicy> {
  const response = await api.post(`/private/autonomous-procurement/policies?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function apActivatePolicy(orgId: string, id: string): Promise<ApPolicy> {
  const response = await api.post(`/private/autonomous-procurement/policies/${encodeURIComponent(id)}/activate?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

export async function apPausePolicy(orgId: string, id: string): Promise<ApPolicy> {
  const response = await api.post(`/private/autonomous-procurement/policies/${encodeURIComponent(id)}/pause?orgId=${encodeURIComponent(orgId)}`, {});
  return response.data;
}

export async function apListExecutions(orgId: string): Promise<ApExecution[]> {
  const response = await api.get(`/private/autonomous-procurement/executions?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function apTriggerExecution(orgId: string, data: { policyId: string; triggerType?: string }): Promise<ApExecution> {
  const response = await api.post(`/private/autonomous-procurement/executions?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function apApproveExecution(orgId: string, id: string, comment?: string): Promise<ApExecution> {
  const response = await api.post(`/private/autonomous-procurement/executions/${encodeURIComponent(id)}/approve?orgId=${encodeURIComponent(orgId)}`, { comment });
  return response.data;
}

export async function apRejectExecution(orgId: string, id: string, comment: string): Promise<ApExecution> {
  const response = await api.post(`/private/autonomous-procurement/executions/${encodeURIComponent(id)}/reject?orgId=${encodeURIComponent(orgId)}`, { comment });
  return response.data;
}

export async function apGetDashboard(orgId: string): Promise<any> {
  const response = await api.get(`/private/autonomous-procurement/analytics/dashboard?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   Predictive Risk Intelligence API
   ===================================================================== */

export interface RiskAssessment {
  id: string;
  organization_id: string;
  entity_type: string;
  entity_id: string;
  entity_name?: string | null;
  risk_score: number;
  risk_level: 'low' | 'medium' | 'high' | 'critical';
  risk_factors?: Record<string, any>;
  assessment_date: string;
  next_assessment_due?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RiskSimulation {
  id: string;
  organization_id: string;
  name: string;
  simulation_type: 'monte_carlo' | 'var' | 'cvar' | 'scenario';
  parameters?: Record<string, any>;
  results?: Record<string, any>;
  status: 'pending' | 'running' | 'completed' | 'failed';
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface RiskAlert {
  id: string;
  organization_id: string;
  entity_type: string;
  entity_id: string;
  alert_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'acknowledged' | 'resolved';
  message?: string | null;
  created_at: string;
  updated_at: string;
}

export async function riListAssessments(orgId: string): Promise<RiskAssessment[]> {
  const response = await api.get(`/private/predictive-risk/intelligence/assessments?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function riCreateAssessment(orgId: string, data: Partial<RiskAssessment>): Promise<RiskAssessment> {
  const response = await api.post(`/private/predictive-risk/intelligence/assessments?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function riListSimulations(orgId: string): Promise<RiskSimulation[]> {
  const response = await api.get(`/private/predictive-risk/intelligence/simulations?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function riRunSimulation(orgId: string, data: Partial<RiskSimulation>): Promise<RiskSimulation> {
  const response = await api.post(`/private/predictive-risk/intelligence/simulations?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function riListAlerts(orgId: string): Promise<RiskAlert[]> {
  const response = await api.get(`/private/predictive-risk/intelligence/alerts?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function riGetDashboard(orgId: string): Promise<any> {
  const response = await api.get(`/private/predictive-risk/intelligence/dashboard?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   Contract Intelligence Platform API
   ===================================================================== */

export interface CipContract {
  id: string;
  organization_id: string;
  contract_name: string;
  contract_type?: string | null;
  supplier_id?: string | null;
  supplier_name?: string | null;
  status: string;
  effective_from?: string | null;
  effective_to?: string | null;
  total_value?: number | null;
  currency?: string | null;
  file_path?: string | null;
  extracted_text?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CipClause {
  id: string;
  contract_id: string;
  category: string;
  clause_type: string;
  clause_text: string;
  risk_level: string;
  risk_score: number;
  confidence_score: number;
  status: string;
  extraction_method?: string | null;
  suggested_revision?: string | null;
  review_notes?: string | null;
  reviewed_by?: string | null;
  created_at: string;
  updated_at: string;
}

export async function cipListContracts(orgId: string): Promise<CipContract[]> {
  const response = await api.get(`/private/contract-intelligence/contracts?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function cipCreateContract(orgId: string, data: Partial<CipContract>): Promise<CipContract> {
  const response = await api.post(`/private/contract-intelligence/contracts?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function cipListClauses(orgId: string, contractId?: string): Promise<CipClause[]> {
  const params: Record<string, string> = {};
  if (contractId) params.contract_id = contractId;
  const response = await api.get(`/private/contract-intelligence/clauses?orgId=${encodeURIComponent(orgId)}`, { params });
  return response.data;
}

export async function cipReviewClause(orgId: string, id: string, data: { status: string; risk_level?: string; risk_score?: number; review_notes?: string; suggested_revision?: string }): Promise<CipClause> {
  const response = await api.post(`/private/contract-intelligence/clauses/${encodeURIComponent(id)}/review?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function cipExtractClauses(orgId: string, data: { contract_id: string; contract_name?: string; contract_text: string; method?: string }): Promise<any> {
  const response = await api.post(`/private/contract-intelligence/extract?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function cipGetDashboard(orgId: string): Promise<any> {
  const response = await api.get(`/private/contract-intelligence/dashboard?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   Supplier Collaboration Network API
   ===================================================================== */

export interface ScnSupplier {
  id: string;
  organization_id: string;
  supplier_profile_id?: string | null;
  supplier_name: string;
  status: 'active' | 'inactive' | 'pending' | 'suspended';
  collaboration_level: 'tier_1' | 'tier_2' | 'tier_3' | 'strategic' | 'preferred';
  categories?: string[] | null;
  contact_person?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  performance_score?: number | null;
  risk_score?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ScnCollaboration {
  id: string;
  supplier_id: string;
  supplier_name?: string | null;
  type: 'joint_development' | 'cost_reduction' | 'quality_improvement' | 'innovation' | 'sustainability';
  title: string;
  description?: string | null;
  status: 'proposed' | 'active' | 'completed' | 'on_hold' | 'cancelled';
  start_date?: string | null;
  end_date?: string | null;
  target_savings?: number | null;
  actual_savings?: number | null;
  created_at: string;
  updated_at: string;
}

export interface ScnMessage {
  id: string;
  conversation_id: string;
  supplier_id: string;
  sender_type: 'buyer' | 'supplier';
  message: string;
  created_at: string;
}

export async function scnListSuppliers(orgId: string): Promise<ScnSupplier[]> {
  const response = await api.get(`/private/supplier-collaboration-network/suppliers?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function scnCreateSupplier(orgId: string, data: Partial<ScnSupplier>): Promise<ScnSupplier> {
  const response = await api.post(`/private/supplier-collaboration-network/suppliers?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function scnListCollaborations(orgId: string): Promise<ScnCollaboration[]> {
  const response = await api.get(`/private/supplier-collaboration-network/collaborations?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

export async function scnCreateCollaboration(orgId: string, data: Partial<ScnCollaboration>): Promise<ScnCollaboration> {
  const response = await api.post(`/private/supplier-collaboration-network/collaborations?orgId=${encodeURIComponent(orgId)}`, data);
  return response.data;
}

export async function scnGetDashboard(orgId: string): Promise<any> {
  const response = await api.get(`/private/supplier-collaboration-network/dashboard?orgId=${encodeURIComponent(orgId)}`);
  return response.data;
}

/* =====================================================================
   Data Import & Validation Hub API
   ===================================================================== */

export interface DataImportJob {
  id: string;
  organization_id: string;
  template_id: string | null;
  entity_type: string;
  file_name: string;
  file_size: number;
  status: string;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  committed_rows: number;
  source_columns: string[];
  error_summary: Record<string, any> | null;
  started_at: string | null;
  completed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DataImportRow {
  id: string;
  job_id: string;
  row_number: number;
  raw_row: Record<string, any>;
  mapped_row: Record<string, any> | null;
  status: string;
  errors: Record<string, string[]> | null;
  committed_entity_id: string | null;
  committed_entity_type: string | null;
  created_at: string;
  updated_at: string;
}

export interface DataImportPreview {
  jobId: string;
  headers: string[];
  totalRows: number;
  validRows: number;
  errorRows: number;
  sampleRows: Array<{
    rowNumber: number;
    mapped: Record<string, any>;
    errors: Array<{ field: string; messages: string[] }>;
  }>;
  columnSuggestions: Record<string, string[]>;
}

export interface DataImportCommitResult {
  committed: number;
  failed: number;
  results: Array<{
    rowNumber: number;
    entityId?: string;
    errors?: Array<{ field: string; messages: string[] }>;
  }>;
}

export async function diListJobs(
  orgId: string,
  params?: { status?: string; entityType?: string; page?: number; limit?: number },
): Promise<{ jobs: DataImportJob[]; total: number }> {
  const response = await api.get(
    `/private/data-import/jobs?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function diCreateJob(orgId: string, data: {
  fileName: string;
  fileSize: number;
  entityType: string;
  templateId?: string;
}): Promise<DataImportJob> {
  const response = await api.post(
    `/private/data-import/jobs?orgId=${encodeURIComponent(orgId)}`,
    data,
  );
  return response.data;
}

export async function diGetJob(orgId: string, jobId: string): Promise<DataImportJob> {
  const response = await api.get(
    `/private/data-import/jobs/${encodeURIComponent(jobId)}?orgId=${encodeURIComponent(orgId)}`,
  );
  return response.data;
}

export async function diDeleteJob(orgId: string, jobId: string): Promise<void> {
  await api.delete(
    `/private/data-import/jobs/${encodeURIComponent(jobId)}?orgId=${encodeURIComponent(orgId)}`,
  );
}

export async function diParseAndPreview(
  orgId: string,
  jobId: string,
  csvText: string,
): Promise<DataImportPreview> {
  const response = await api.post(
    `/private/data-import/jobs/${encodeURIComponent(jobId)}/parse?orgId=${encodeURIComponent(orgId)}`,
    { csvText },
  );
  return response.data;
}

export async function diGetRows(
  orgId: string,
  jobId: string,
  params?: { status?: string; page?: number; limit?: number },
): Promise<{ rows: DataImportRow[]; total: number }> {
  const response = await api.get(
    `/private/data-import/jobs/${encodeURIComponent(jobId)}/rows?orgId=${encodeURIComponent(orgId)}`,
    { params },
  );
  return response.data;
}

export async function diCommitJob(
  orgId: string,
  jobId: string,
  data?: { rowIds?: string[]; dryRun?: boolean },
): Promise<DataImportCommitResult> {
  const response = await api.post(
    `/private/data-import/jobs/${encodeURIComponent(jobId)}/commit?orgId=${encodeURIComponent(orgId)}`,
    data || {},
  );
  return response.data;
}

