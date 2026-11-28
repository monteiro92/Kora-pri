import {
  HighlightAuditRecord,
  HighlightCampaign,
  HighlightCampaignStatus,
  HighlightPaymentStatus,
  HighlightPricingTier,
  StoryContentCategory,
  StoreStory,
} from '../types';

export interface PublicHighlightsResponse {
  stories: StoreStory[];
  campaigns: HighlightCampaign[];
  pricing: HighlightPricingTier[];
  viewedStoryIds: string[];
  serverTime: string;
}

export interface StoreHighlightsResponse {
  storeId: string;
  stories: StoreStory[];
  activeCount: number;
  totalViews: number;
  campaigns: HighlightCampaign[];
  serverTime: string;
}

export interface MasterHighlightsStoreStat {
  storeId: string;
  totalStories: number;
  activeStories: number;
  totalViews: number;
}

export interface MasterHighlightsResponse {
  campaigns: HighlightCampaign[];
  pricing: HighlightPricingTier[];
  stories: StoreStory[];
  storeStats: MasterHighlightsStoreStat[];
  auditLogs: HighlightAuditRecord[];
  serverTime: string;
}

export interface CreateStoryPayload {
  storeId: string;
  storeName?: string;
  title: string;
  caption?: string;
  contentCategory: StoryContentCategory;
  price?: number | null;
  ctaLabel?: string;
  mediaFile?: File | null;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
}

export interface CreateCampaignBatchPayload {
  storeIds: string[];
  storeNames?: Record<string, string>;
  position?: number;
  priority?: number;
  status?: HighlightCampaignStatus;
  startsAt: string;
  endsAt: string;
  periodDays?: number;
  price: number;
  paymentStatus: HighlightPaymentStatus;
  paymentAmount?: number;
  paymentMethod?: string;
  paidAt?: string | null;
  notes?: string;
}

export interface UpdateCampaignPayload {
  position?: number;
  priority?: number;
  status?: HighlightCampaignStatus;
  startsAt?: string;
  endsAt?: string;
  price?: number;
  paymentStatus?: HighlightPaymentStatus;
  paymentAmount?: number;
  paymentMethod?: string;
  paidAt?: string | null;
  notes?: string;
}

export interface UpsertPricingPayload {
  id?: string;
  label: string;
  positionMin: number;
  positionMax: number;
  periodDays: number;
  price: number;
  active?: boolean;
}

const VIEWER_KEY_STORAGE = 'kora_highlights_viewer_key_v1';
const VIEWED_STORIES_CACHE_KEY = 'kora_highlights_viewed_stories_v1';

export function getOrCreateHighlightsViewerKey(userId?: string | null): string {
  if (userId && userId.trim()) {
    return `usr:${userId.trim()}`;
  }
  try {
    const existing = window.localStorage.getItem(VIEWER_KEY_STORAGE);
    if (existing && existing.length >= 8) return existing;
    const generated = `guest:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VIEWER_KEY_STORAGE, generated);
    return generated;
  } catch {
    return 'guest:session';
  }
}

export function loadCachedViewedStoryIds(): string[] {
  try {
    const raw = window.localStorage.getItem(VIEWED_STORIES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string').slice(-300);
  } catch {
    return [];
  }
}

export function saveCachedViewedStoryIds(ids: Iterable<string>): void {
  try {
    const unique = Array.from(new Set(ids)).slice(-300);
    window.localStorage.setItem(VIEWED_STORIES_CACHE_KEY, JSON.stringify(unique));
  } catch {
    // ignore cache errors
  }
}

function buildAuthHeaders(token?: string | null, isJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isJson) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function parseApiJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro na requisição (${res.status}).`);
  }
  return data;
}

export async function fetchPublicHighlightsApi(viewerKey?: string): Promise<PublicHighlightsResponse> {
  const params = new URLSearchParams();
  if (viewerKey) params.set('viewerKey', viewerKey);
  const qs = params.toString();
  const res = await fetch(`/api/highlights${qs ? `?${qs}` : ''}`, {
    cache: 'no-store',
  });
  return parseApiJson<PublicHighlightsResponse>(res);
}

export async function recordStoryViewApi(
  storyId: string,
  viewerKey: string,
  authToken?: string | null
): Promise<{ ok: boolean; storyId: string; viewsCount: number; alreadyViewed: boolean }> {
  const res = await fetch(`/api/stories/${encodeURIComponent(storyId)}/view`, {
    method: 'POST',
    headers: buildAuthHeaders(authToken, true),
    body: JSON.stringify({ viewerKey }),
  });
  return parseApiJson(res);
}

export async function fetchStoreHighlightsApi(
  storeId: string,
  authToken?: string | null
): Promise<StoreHighlightsResponse> {
  const res = await fetch(`/api/store/${encodeURIComponent(storeId)}/highlights`, {
    cache: 'no-store',
    headers: buildAuthHeaders(authToken),
  });
  return parseApiJson<StoreHighlightsResponse>(res);
}

export async function createStoreStoryApi(
  payload: CreateStoryPayload,
  authToken?: string | null
): Promise<{ story: StoreStory }> {
  if (payload.mediaFile) {
    const fd = new FormData();
    fd.append('storeId', payload.storeId);
    if (payload.storeName) fd.append('storeName', payload.storeName);
    fd.append('title', payload.title);
    fd.append('caption', payload.caption ?? '');
    fd.append('contentCategory', payload.contentCategory);
    if (payload.price !== undefined && payload.price !== null) {
      fd.append('price', String(payload.price));
    }
    fd.append('ctaLabel', payload.ctaLabel || 'Ver loja');
    fd.append('media', payload.mediaFile);

    const res = await fetch('/api/stories', {
      method: 'POST',
      headers: buildAuthHeaders(authToken),
      body: fd,
    });
    return parseApiJson<{ story: StoreStory }>(res);
  }

  const res = await fetch('/api/stories', {
    method: 'POST',
    headers: buildAuthHeaders(authToken, true),
    body: JSON.stringify({
      storeId: payload.storeId,
      storeName: payload.storeName,
      title: payload.title,
      caption: payload.caption ?? '',
      contentCategory: payload.contentCategory,
      price: payload.price ?? null,
      ctaLabel: payload.ctaLabel || 'Ver loja',
      mediaUrl: payload.mediaUrl,
      mediaType: payload.mediaType || 'image',
    }),
  });
  return parseApiJson<{ story: StoreStory }>(res);
}

export async function deleteStoreStoryApi(
  storyId: string,
  authToken?: string | null
): Promise<{ ok: boolean; deletedId: string }> {
  const res = await fetch(`/api/stories/${encodeURIComponent(storyId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(authToken),
  });
  return parseApiJson(res);
}

export async function fetchMasterHighlightsApi(
  masterToken?: string | null
): Promise<MasterHighlightsResponse> {
  const res = await fetch('/api/master/highlights', {
    cache: 'no-store',
    headers: buildAuthHeaders(masterToken),
  });
  return parseApiJson<MasterHighlightsResponse>(res);
}

export async function createMasterHighlightCampaignsApi(
  payload: CreateCampaignBatchPayload,
  masterToken?: string | null
): Promise<{ campaigns: HighlightCampaign[] }> {
  const res = await fetch('/api/master/highlights/campaigns', {
    method: 'POST',
    headers: buildAuthHeaders(masterToken, true),
    body: JSON.stringify(payload),
  });
  return parseApiJson<{ campaigns: HighlightCampaign[] }>(res);
}

export async function updateMasterHighlightCampaignApi(
  campaignId: string,
  payload: UpdateCampaignPayload,
  masterToken?: string | null
): Promise<{ campaign: HighlightCampaign }> {
  const res = await fetch(`/api/master/highlights/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(masterToken, true),
    body: JSON.stringify(payload),
  });
  return parseApiJson<{ campaign: HighlightCampaign }>(res);
}

export async function deleteMasterHighlightCampaignApi(
  campaignId: string,
  masterToken?: string | null
): Promise<{ ok: boolean; deletedId: string }> {
  const res = await fetch(`/api/master/highlights/campaigns/${encodeURIComponent(campaignId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(masterToken),
  });
  return parseApiJson(res);
}

export async function upsertMasterHighlightPricingApi(
  payload: UpsertPricingPayload,
  masterToken?: string | null
): Promise<{ pricing: HighlightPricingTier[] }> {
  const res = await fetch('/api/master/highlights/pricing', {
    method: 'PUT',
    headers: buildAuthHeaders(masterToken, true),
    body: JSON.stringify(payload),
  });
  return parseApiJson<{ pricing: HighlightPricingTier[] }>(res);
}

export async function deleteMasterHighlightPricingApi(
  tierId: string,
  masterToken?: string | null
): Promise<{ ok: boolean; pricing: HighlightPricingTier[] }> {
  const res = await fetch(`/api/master/highlights/pricing/${encodeURIComponent(tierId)}`, {
    method: 'DELETE',
    headers: buildAuthHeaders(masterToken),
  });
  return parseApiJson(res);
}
