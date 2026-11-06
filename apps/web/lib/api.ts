import type { RequestRecord, User } from '@/types';

const API_BASE = '';

function extractErrorMessage(data: any, fallback: string): string {
  if (data?.error?.message) return data.error.message;
  if (typeof data?.detail === 'string') return data.detail;
  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return data.detail.map((d: any) => d.msg || JSON.stringify(d)).join(', ');
  }
  if (data?.message) return data.message;
  return fallback;
}

function setAuthCookies(token: string, refreshToken?: string) {
  if (typeof document !== 'undefined') {
    document.cookie = `access_token=${token}; path=/; max-age=3600; SameSite=Lax`;
    if (refreshToken) {
      document.cookie = `refresh_token=${refreshToken}; path=/; max-age=604800; SameSite=Lax`;
    }
  }
}

function clearAuthCookies() {
  if (typeof document !== 'undefined') {
    document.cookie = `access_token=; path=/; max-age=0; SameSite=Lax`;
    document.cookie = `refresh_token=; path=/; max-age=0; SameSite=Lax`;
  }
}

function getAuthHeaders(): HeadersInit {
  if (typeof window === 'undefined') return { 'Content-Type': 'application/json' };
  const token = localStorage.getItem('token');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// Inflight refresh promise to prevent duplicate concurrent refresh requests
let refreshPromise: Promise<string | null> | null = null;

export async function requestRefreshToken(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const storedRefreshToken =
        typeof window !== 'undefined' ? localStorage.getItem('refreshToken') : null;

      const res = await fetch(`${API_BASE}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ refresh_token: storedRefreshToken || undefined })
      });

      if (!res.ok) {
        throw new Error('Refresh token invalid or expired');
      }

      const data = await res.json();
      const accessToken =
        data.data?.access_token || data.data?.token || data.access_token || data.token;
      const newRefreshToken = data.data?.refresh_token || data.refresh_token;
      const user = data.data?.user || (data.data?.id ? data.data : null) || data.user;

      if (accessToken) {
        if (typeof window !== 'undefined') {
          localStorage.setItem('token', accessToken);
          if (newRefreshToken) {
            localStorage.setItem('refreshToken', newRefreshToken);
          }
          setAuthCookies(accessToken, newRefreshToken);
          if (user) {
            localStorage.setItem('user', JSON.stringify(user));
          }
        }
        return accessToken as string;
      }
      return null;
    } catch {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('user');
        clearAuthCookies();
        window.dispatchEvent(new CustomEvent('auth:expired'));
      }
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const headers = new Headers(init.headers || {});

  if (!headers.has('Content-Type') && !(init.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include'
  });

  // If 401 Unauthorized, try refreshing token (skip if already calling auth endpoints)
  if (
    res.status === 401 &&
    !url.includes('/auth/login') &&
    !url.includes('/auth/refresh')
  ) {
    const newToken = await requestRefreshToken();
    if (newToken) {
      const retryHeaders = new Headers(init.headers || {});
      if (!retryHeaders.has('Content-Type') && !(init.body instanceof FormData)) {
        retryHeaders.set('Content-Type', 'application/json');
      }
      retryHeaders.set('Authorization', `Bearer ${newToken}`);
      res = await fetch(url, {
        ...init,
        headers: retryHeaders,
        credentials: 'include'
      });
    }
  }

  return res;
}

export const authService = {
  async login(username: string, password: string) {
    const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to sign in'));

    const token =
      data.data?.access_token || data.data?.token || data.access_token || data.token;
    const refreshToken = data.data?.refresh_token || data.refresh_token;
    const user = data.data?.user || (data.data?.id ? data.data : null) || data.user;

    if (typeof window !== 'undefined') {
      if (token) {
        localStorage.setItem('token', token);
      }
      if (refreshToken) {
        localStorage.setItem('refreshToken', refreshToken);
      }
      if (token) {
        setAuthCookies(token, refreshToken);
      }
      if (user) {
        localStorage.setItem('user', JSON.stringify(user));
      }
    }
    return { token, refresh_token: refreshToken, user, ...data };
  },

  async refreshToken(): Promise<{ token: string; refresh_token?: string; user: User }> {
    const token = await requestRefreshToken();
    if (!token) {
      throw new Error('Failed to refresh session');
    }
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('user') : null;
    const user = userStr ? JSON.parse(userStr) : null;
    const refreshToken = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') || undefined : undefined;
    return { token, refresh_token: refreshToken, user };
  },

  async me(): Promise<{ user: User }> {
    const res = await authFetch(`${API_BASE}/api/v1/auth/me`);
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Not authenticated'));
    const user = data.data?.user || (data.data?.id ? data.data : null) || data.user;
    return { user };
  },

  async logout() {
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include'
      });
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
      clearAuthCookies();
    }
  },

  async changePassword(new_password: string, confirm_password: string) {
    const res = await authFetch(`${API_BASE}/api/v1/auth/change-password`, {
      method: 'POST',
      body: JSON.stringify({ new_password, confirm_password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to change password'));
    return data;
  }
};

export interface GetRequestsQueryOptions {
  page?: number;
  limit?: number;
  q?: string;
  sortBy?: string;
  order?: 'asc' | 'desc';
}

export const requestService = {
  async getData(
    optionsOrQ?: string | GetRequestsQueryOptions
  ): Promise<{
    records: RequestRecord[];
    columns: string[];
    total: number;
    meta?: {
      page: number;
      limit: number;
      total: number;
      total_pages: number;
      columns: string[];
    };
  }> {
    const params = new URLSearchParams();
    if (typeof optionsOrQ === 'string') {
      if (optionsOrQ) params.set('q', optionsOrQ);
    } else if (optionsOrQ && typeof optionsOrQ === 'object') {
      if (optionsOrQ.page) params.set('page', String(optionsOrQ.page));
      if (optionsOrQ.limit) params.set('limit', String(optionsOrQ.limit));
      if (optionsOrQ.q) params.set('q', optionsOrQ.q);
      if (optionsOrQ.sortBy) params.set('sort_by', optionsOrQ.sortBy);
      if (optionsOrQ.order) params.set('order', optionsOrQ.order);
    }

    const qs = params.toString();
    const url = qs ? `${API_BASE}/api/v1/requests?${qs}` : `${API_BASE}/api/v1/requests`;
    const res = await authFetch(url);
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to fetch data'));

    const records = data.data || data.records || [];
    const meta = data.meta;
    const columns = meta?.columns || data.columns || [];
    const total = meta?.total !== undefined ? meta.total : (data.total || records.length);

    return { records, columns, total, meta };
  },

  async getRequest(ref_no: string): Promise<{ record: RequestRecord; columns: string[] }> {
    const res = await authFetch(`${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Request record not found'));
    const record = data.data?.record || data.record;
    const columns = data.data?.columns || data.columns || [];
    return { record, columns };
  },

  async toggleStatus(ref_no: string): Promise<{ status: string; message: string }> {
    const res = await authFetch(`${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}/status`, {
      method: 'PATCH'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to update request status'));
    const statusVal = data.data?.status || data.status;
    const messageVal = data.data?.message || data.message;
    return { status: statusVal, message: messageVal };
  },

  async deleteRecord(ref_no: string) {
    const res = await authFetch(`${API_BASE}/api/v1/requests/${encodeURIComponent(ref_no)}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to delete request'));
    return data;
  },

  async clearAll() {
    const res = await authFetch(`${API_BASE}/api/v1/requests`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to clear database'));
    return data;
  },

  async uploadPdfs(files: File[]) {
    const formData = new FormData();
    files.forEach(f => formData.append('pdf_files', f));

    const res = await authFetch(`${API_BASE}/api/v1/uploads`, {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to upload files'));
    return data;
  },

  getExportUrl() {
    return `${API_BASE}/api/v1/exports`;
  }
};

export const userService = {
  async listUsers(): Promise<{ users: User[] }> {
    const res = await authFetch(`${API_BASE}/api/v1/users`);
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to retrieve user list'));
    const users = data.data || data.users || [];
    return { users };
  },

  async createUser(payload: { username: string; password: string; full_name?: string; role: string; must_change_password?: boolean }) {
    const res = await authFetch(`${API_BASE}/api/v1/users`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to create user'));
    return data;
  },

  async updateUser(userId: number, payload: { full_name?: string; role: string; is_active: boolean }) {
    const res = await authFetch(`${API_BASE}/api/v1/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to update user'));
    return data;
  },

  async resetPassword(userId: number, payload: { new_password: string; must_change_password?: boolean }) {
    const res = await authFetch(`${API_BASE}/api/v1/users/${userId}/reset-password`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to reset password'));
    return data;
  },

  async deleteUser(userId: number) {
    const res = await authFetch(`${API_BASE}/api/v1/users/${userId}`, {
      method: 'DELETE'
    });
    const data = await res.json();
    if (!res.ok) throw new Error(extractErrorMessage(data, 'Failed to delete user'));
    return data;
  }
};
