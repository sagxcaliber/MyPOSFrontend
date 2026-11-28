/**
 * Base HTTP client for MyPoSS API.
 *
 * All requests are sent to VITE_API_URL (default: http://localhost:8000).
 * The JWT token is read from localStorage on every call so it's always fresh.
 *
 * On 401 the token is cleared and the app navigates to the login screen via
 * a store action — no hard page reload, which would re-trigger bootstrap and
 * create a redirect loop.
 */

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8000';

function getToken(): string | null {
  return localStorage.getItem('myposs_token');
}

export function clearToken(): void {
  localStorage.removeItem('myposs_token');
  localStorage.removeItem('myposs_outlet_id');
  localStorage.removeItem('myposs_org_id');
}

export function saveAuth(token: string, outletId: string, orgId: string): void {
  localStorage.setItem('myposs_token', token);
  localStorage.setItem('myposs_outlet_id', outletId);
  localStorage.setItem('myposs_org_id', orgId);
}

/** Message to show on the login page after a session expiry. */
export const LOGIN_NOTICE_KEY = 'myposs_login_notice';

export function getSavedAuth(): { token: string | null; outletId: string | null; orgId: string | null } {
  return {
    token: localStorage.getItem('myposs_token'),
    outletId: localStorage.getItem('myposs_outlet_id'),
    orgId: localStorage.getItem('myposs_org_id'),
  };
}

/** Minimal JWT payload decode (no verification — verification is server-side). */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  try {
    const base64 = token.split('.')[1];
    const json = atob(base64.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Returns true if the JWT exp claim is in the past (or unreadable). */
export function isTokenExpired(token: string): boolean {
  try {
    const { exp } = decodeJwtPayload(token);
    if (typeof exp !== 'number') return false;
    return Date.now() / 1000 > exp;
  } catch {
    return false;
  }
}

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly raw?: unknown;

  constructor(status: number, detail: string, raw?: unknown) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.raw = raw;
  }
}

interface FetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Skip the Authorization header (used for /auth/login, /auth/signup, etc.) */
  unauthenticated?: boolean;
}

// Identical GET requests that are already in-flight share one network call.
// This stops duplicate calls when several components mount at the same time.
const inflightGets = new Map<string, Promise<unknown>>();

// Guard so only one 401 handler fires even when multiple requests expire together.
let handlingExpiry = false;

/** Called when any request receives a 401. Clears state and navigates to login once. */
function handleSessionExpiry(): void {
  if (handlingExpiry) return;
  handlingExpiry = true;

  clearToken();
  localStorage.removeItem('myposs_admin_token');
  sessionStorage.setItem(LOGIN_NOTICE_KEY, 'Session expired. Please log in again.');

  // Navigate via the router instead of a hard reload to avoid re-triggering bootstrap.
  // We dispatch a custom event that App.tsx listens for and handles with react-router navigate().
  window.dispatchEvent(new CustomEvent('myposs:session-expired'));
}

export function apiFetch<T = unknown>(path: string, options: FetchOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  if (method !== 'GET' || options.signal) return doApiFetch<T>(path, options);

  const key = `${options.unauthenticated ? '' : getToken() ?? ''}|${path}`;
  const existing = inflightGets.get(key);
  if (existing) return existing as Promise<T>;

  const request = doApiFetch<T>(path, options).finally(() => inflightGets.delete(key));
  inflightGets.set(key, request);
  return request;
}

async function doApiFetch<T = unknown>(path: string, options: FetchOptions = {}): Promise<T> {
  const { body, unauthenticated, ...rest } = options;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(rest.headers as Record<string, string> | undefined),
  };

  if (!unauthenticated) {
    const token = getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...rest,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.status === 401 && !unauthenticated) {
    handleSessionExpiry();
    throw new ApiError(401, 'Session expired');
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    let raw: unknown;
    try {
      raw = await response.json();
      if (raw && typeof raw === 'object' && 'detail' in (raw as object)) {
        detail = String((raw as { detail: unknown }).detail);
      }
    } catch {
      // non-JSON error body
    }
    throw new ApiError(response.status, detail, raw);
  }

  if (response.status === 204) return undefined as T;

  return response.json() as Promise<T>;
}

export async function apiDownloadBlob(path: string): Promise<Blob> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const response = await fetch(`${BASE_URL}${path}`, { method: 'GET', headers });

  if (response.status === 401) {
    handleSessionExpiry();
    throw new ApiError(401, 'Session expired');
  }

  if (!response.ok) {
    let detail = `Download failed (HTTP ${response.status})`;
    try {
      const raw = await response.json();
      if (raw && typeof raw === 'object' && 'detail' in (raw as object)) {
        detail = String((raw as { detail: unknown }).detail);
      }
    } catch {
      // non-JSON error
    }
    throw new ApiError(response.status, detail);
  }

  return response.blob();
}
