import { HomeBanner } from '../types';

export interface MasterAuthStatus {
  setupRequired: boolean;
  email: string;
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

  const parseAndEmit = (raw: string) => {
    try {
      const parsed = JSON.parse(raw) as { banners?: HomeBanner[] };
      if (Array.isArray(parsed?.banners)) {
        onUpdate(parsed.banners);
      }
    } catch {
      onFallbackRefresh();
    }
  };

  const connectSse = () => {
    if (closed || typeof EventSource === 'undefined') return;
    try {
      eventSource = new EventSource('/api/banners/stream');
      eventSource.addEventListener('banners:init', (evt) => {
        parseAndEmit((evt as MessageEvent).data);
      });
      eventSource.addEventListener('banners:updated', (evt) => {
        parseAndEmit((evt as MessageEvent).data);
      });
      eventSource.onerror = () => {
        if (eventSource) {
          eventSource.close();
          eventSource = null;
        }
        if (!closed && reconnectTimer === null) {
          reconnectTimer = window.setTimeout(() => {
            reconnectTimer = null;
            onFallbackRefresh();
            connectSse();
          }, 4000);
        }
      };
    } catch {
      // Fallback to manual/visibility refresh if SSE unavailable
    }
  };

  connectSse();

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
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
    }
    if (eventSource) {
      eventSource.close();
    }
    if (channel) {
      channel.close();
    }
  };
}

export async function fetchMasterAuthStatus(): Promise<MasterAuthStatus> {
  const res = await fetch('/api/auth/master-status', {
    method: 'GET',
    cache: 'no-store',
  });
  return parseJsonResponse<MasterAuthStatus>(res);
}

export async function setupMasterAdminPassword(password: string): Promise<MasterAuthResult> {
  const res = await fetch('/api/auth/master-setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return parseJsonResponse<MasterAuthResult>(res);
}

export async function loginMasterAdmin(
  email: string,
  password: string
): Promise<MasterAuthResult> {
  const res = await fetch('/api/auth/master-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJsonResponse<MasterAuthResult>(res);
}

export async function fetchAdminBanners(
  token: string
): Promise<{ banners: HomeBanner[]; maxBanners: number }> {
  const res = await fetch(`/api/admin/banners?_t=${Date.now()}`, {
    method: 'GET',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      'Cache-Control': 'no-cache',
    },
  });
  return parseJsonResponse<{ banners: HomeBanner[]; maxBanners: number }>(res);
}

export async function createAdminBanner(
  token: string,
  formData: FormData
): Promise<{ banner: HomeBanner; banners: HomeBanner[] }> {
  const res = await fetch('/api/admin/banners', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });
  return parseJsonResponse<{ banner: HomeBanner; banners: HomeBanner[] }>(res);
}

export async function updateAdminBanner(
  token: string,
  id: string,
  formData: FormData
): Promise<{ banner: HomeBanner; banners: HomeBanner[] }> {
  const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });
  return parseJsonResponse<{ banner: HomeBanner; banners: HomeBanner[] }>(res);
}

export async function toggleAdminBannerStatus(
  token: string,
  id: string,
  active: boolean
): Promise<{ banner: HomeBanner; banners: HomeBanner[] }> {
  const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ active }),
  });
  return parseJsonResponse<{ banner: HomeBanner; banners: HomeBanner[] }>(res);
}

export async function deleteAdminBanner(
  token: string,
  id: string
): Promise<{ ok: boolean; banners: HomeBanner[] }> {
  const res = await fetch(`/api/admin/banners/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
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
