import { useAuthStore } from '../stores/auth-store';
import { useToastStore } from '../stores/toast-store';
import type { ApiErrorBody, AuthResponse } from '../types/api';

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let activeRefreshPromise: Promise<string | null> | null = null;
let slowRequestsCount = 0;

async function performSingleFlightRefresh(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) {
    return null;
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) {
        useAuthStore.getState().clearAuth();
        return null;
      }

      const data = (await response.json()) as AuthResponse;
      useAuthStore.getState().setAuth(data);
      return data.access_token;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export interface ApiFetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, headers = {}, signal } = options;
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  const execute = async (overrideToken?: string): Promise<Response> => {
    const reqHeaders: Record<string, string> = { ...headers };
    if (body !== undefined) {
      reqHeaders['Content-Type'] = 'application/json';
    }
    if (auth) {
      const token = overrideToken ?? useAuthStore.getState().accessToken;
      if (token) {
        reqHeaders.Authorization = `Bearer ${token}`;
      }
    }

    let flaggedSlow = false;
    const slowTimer = setTimeout(() => {
      flaggedSlow = true;
      slowRequestsCount += 1;
      useToastStore.getState().setServerWaking(true);
    }, 3500);

    try {
      return await fetch(url, {
        method,
        headers: reqHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal,
      });
    } finally {
      clearTimeout(slowTimer);
      if (flaggedSlow) {
        slowRequestsCount = Math.max(0, slowRequestsCount - 1);
        if (slowRequestsCount === 0) {
          useToastStore.getState().setServerWaking(false);
        }
      }
    }
  };

  let response: Response;
  try {
    response = await execute();
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Không thể kết nối đến máy chủ FreshOrder. Vui lòng kiểm tra mạng hoặc thử lại.',
    );
  }

  // Automatic single-flight refresh on 401 for authenticated endpoints (except auth endpoints themselves)
  const isAuthEndpoint =
    path.startsWith('/auth/login') ||
    path.startsWith('/auth/register') ||
    path.startsWith('/auth/refresh');

  if (response.status === 401 && auth && !isAuthEndpoint && useAuthStore.getState().refreshToken) {
    const newAccessToken = await performSingleFlightRefresh();
    if (newAccessToken) {
      response = await execute(newAccessToken);
    }
  }

  if (!response.ok) {
    let parsedError: ApiErrorBody | null = null;
    try {
      parsedError = (await response.json()) as ApiErrorBody;
    } catch {
      parsedError = null;
    }

    throw new ApiClientError(
      response.status,
      parsedError?.error?.code ?? `HTTP_${response.status}`,
      parsedError?.error?.message ?? 'Yêu cầu thất bại. Vui lòng thử lại.',
      parsedError?.error?.details,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
