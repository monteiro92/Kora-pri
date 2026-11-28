import { HomeBanner } from '../types';

export interface MasterAuthStatus {
  setupRequired: boolean;
  email: string;
  authorizedEmails?: string[];
  source: 'env' | 'db' | 'unconfigured';
}

export interface MasterAuthResult {
  ok: true;
  token: string;
  role: 'master_admin';
  email: string;
}

export class ApiError extends Error {
  status: number;
  setupRequired?: boolean;

  constructor(message: string, status: number, setupRequired?: boolean) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.setupRequired = setupRequired;
  }
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const errObj = data as { error?: string; setupRequired?: boolean } | null;
    throw new ApiError(
      errObj?.error || `Erro na requisição (${res.status}).`,
      res.status,
      errObj?.setupRequired
    );
  }

  return data as T;
}

export async function fetchPublicBanners(): Promise<HomeBanner[]> {
  const res = await fetch(`/api/banners?_t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      'Cache-Control': 'no-cache',
    },
  });
  const data = await parseJsonResponse<{ banners: HomeBanner[] }>(res);
  return Array.isArray(data?.banners) ? data.banners : [];
}

const BANNER_CHANNEL_NAME = 'zunet_banners_sync_v1';

export function notifyBannerTabsUpdated(banners?: HomeBanner[]) {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(BANNER_CHANNEL_NAME);
    channel.postMessage({ type: 'banners:updated', banners, at: Date.now() });
    channel.close();
  } catch {
    // ignore unsupported environments
  }
}

export function subscribeToBannerUpdates(
  onUpdate: (banners: HomeBanner[]) => void,
  onFallbackRefresh: () => void
): () => void {
  let closed = false;
  let eventSource: EventSource | null = null;
  let reconnectTimer: number | null = null;
  let channel: BroadcastChannel | null = null;
  let reconnectAttempt = 0;
  let fallbackRequested = false;

  const clearReconnect = () => {
    if (reconnectTimer !== null) { window.clearTimeout(reconnectTimer); reconnectTimer = null; }
  };
  const closeSse = () => { if (eventSource) { eventSource.close(); eventSource = null; } };
  const requestFallbackOnce = () => {
    if (fallbackRequested) return;
    fallbackRequested = true;
    onFallbackRefresh();
  };
  const parseAndEmit = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as { banners?: HomeBanner[] };
      if (Array.isArray(parsed?.banners)) {
        fallbackRequested = false;
        reconnectAttempt = 0;
        onUpdate(parsed.banners);
      }
    } catch { requestFallbackOnce(); }
  };
  const scheduleReconnect = () => {
    if (closed || document.visibilityState === 'hidden' || reconnectTimer !== null) return;
    const baseDelay = Math.min(30000, 3000 * 2 ** reconnectAttempt);
    const delay = Math.round(baseDelay * (0.8 + Math.random() * 0.4));
    reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
    reconnectTimer = window.setTimeout(() => { reconnectTimer = null; connectSse(); }, delay);
  };
  const connectSse = () => {
    if (closed || document.visibilityState === 'hidden' || typeof EventSource === 'undefined') return;
    try {
      const source = new EventSource('/api/banners/stream');
      eventSource = source;
      source.addEventListener('banners:init', (evt) => {
        if (eventSource === source) parseAndEmit((evt as MessageEvent).data);
      });
      source.addEventListener('banners:updated', (evt) => {
        if (eventSource === source) parseAndEmit((evt as MessageEvent).data);
      });
      source.onerror = () => {
        if (eventSource !== source) return;
        source.close();
        eventSource = null;
        requestFallbackOnce();
        scheduleReconnect();
      };
    } catch { requestFallbackOnce(); scheduleReconnect(); }
  };
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') { clearReconnect(); closeSse(); }
    else if (!eventSource) connectSse();
  };

  connectSse();
  document.addEventListener('visibilitychange', handleVisibilityChange);

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(BANNER_CHANNEL_NAME);
      channel.onmessage = (evt: MessageEvent) => {
        const msg = evt.data as { type?: string; banners?: HomeBanner[] } | null;
        if (msg?.type === 'banners:updated') {
          if (Array.isArray(msg.banners)) {
            onUpdate(msg.banners);
          } else {
            onFallbackRefresh();
          }
        }
      };
    } catch {
      channel = null;
    }
  }

  return () => {
    closed = true;
    clearReconnect();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    closeSse();
    if (channel) {
      channel.close();
    }
  };
}

function buildAdminHeaders(
  token?: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(extra ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchMasterAuthStatus(email?: string): Promise<MasterAuthStatus> {
  const qs = email ? `?email=${encodeURIComponent(email.trim().toLowerCase())}` : '';
  const res = await fetch(`/api/auth/master-status${qs}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
  });
  return parseJsonResponse<MasterAuthStatus>(res);
}

export async function setupMasterAdminPassword(
  password: string,
  email?: string
): Promise<MasterAuthResult> {
  const res = await fetch('/api/auth/master-setup', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ email, password }),
  });
  return parseJsonResponse<MasterAuthResult>(res);
}

export async function loginMasterAdmin(
  email: string,
  password: string
): Promise<MasterAuthResult> {
  const res = await fetch('/api/auth/master-login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify({ email, password }),
  });
  return parseJsonResponse<MasterAuthResult>(res);
}

export async function verifyMasterAdminSession(
  token?: string | null
): Promise<MasterAuthResult | null> {
  try {
    const res = await fetch('/api/auth/master-verify', {
      method: 'GET',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: buildAdminHeaders(token),
    });
    if (!res.ok) return null;
    return await parseJsonResponse<MasterAuthResult>(res);
  } catch {
    return null;
  }
}

export async function logoutMasterAdmin(): Promise<void> {
  try {
    await fetch('/api/auth/master-logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
  } catch {
    // Ignore network errors on logout
  }
}

export async function fetchAdminBanners(
  token?: string | null
): Promise<{ banners: HomeBanner[]; maxBanners: number }> {
  const res = await fetch(`/api/admin/banners?_t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: buildAdminHeaders(token, {
      'Cache-Control': 'no-cache',
    }),
  });
  return parseJsonResponse<{ banners: HomeBanner[]; maxBanners: number }>(res);
}

export async function createAdminBanner(
  token: string | null | undefined,
  formData: FormData
): Promise<{ banner: HomeBanner; banners: HomeBanner[] }> {
  const res = await fetch('/api/admin/banners', {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildAdminHeaders(token),
    body: formData,
  });
  return parseJsonResponse<{ banner: HomeBanner; banners: HomeBanner[] }>(res);
}

export async function updateAdminBanner(
  token: string | null | undefined,
  id: string,
  formData: FormData
): Promise<{ banner: HomeBanner; banners: HomeBanner[] }> {
  const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: buildAdminHeaders(token),
    body: formData,
  });
  return parseJsonResponse<{ banner: HomeBanner; banners: HomeBanner[] }>(res);
}

export async function toggleAdminBannerStatus(
  token: string | null | undefined,
  id: string,
  active: boolean
): Promise<{ banner: HomeBanner; banners: HomeBanner[] }> {
  const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: buildAdminHeaders(token, {
      'Content-Type': 'application/json',
    }),
    body: JSON.stringify({ active }),
  });
  return parseJsonResponse<{ banner: HomeBanner; banners: HomeBanner[] }>(res);
}

export async function deleteAdminBanner(
  token: string | null | undefined,
  id: string
): Promise<{ ok: boolean; banners: HomeBanner[] }> {
  const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: buildAdminHeaders(token),
  });
  return parseJsonResponse<{ ok: boolean; banners: HomeBanner[] }>(res);
}

export function getSafeBannerHref(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^#[a-zA-Z0-9_-]+$/.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function isExternalBannerUrl(rawUrl: string): boolean {
  const safe = getSafeBannerHref(rawUrl);
  if (!safe) return false;
  return safe.startsWith('http://') || safe.startsWith('https://');
}
