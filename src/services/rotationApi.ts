import {
  AdminRotationPayload,
  PlanId,
  PublicRotationPayload,
  Store,
  StorePlanStatus,
  StoreStatus,
} from '../types';
import { ApiError } from './bannersApi';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }
  if (!res.ok) {
    const msg =
      typeof body.error === 'string'
        ? body.error
        : `Erro na requisição (${res.status})`;
    throw new ApiError(msg, res.status, Boolean(body.setupRequired));
  }
  return body as T;
}

export async function fetchPublicStoreRotation(
  city?: string
): Promise<PublicRotationPayload> {
  const qs = city ? `?city=${encodeURIComponent(city)}` : '';
  const res = await fetch(`/api/stores/rotation${qs}`, {
    method: 'GET',
    cache: 'no-store',
  });
  return parseJsonResponse<PublicRotationPayload>(res);
}

export async function recordStoreRotationImpressions(payload: {
  sessionKey: string;
  cycleIndex: number;
  premiumStoreIds: string[];
  freeStoreIds: string[];
}): Promise<{ ok: boolean; recorded: number; deduplicated: boolean }> {
  const res = await fetch('/api/stores/rotation/impressions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ ok: boolean; recorded: number; deduplicated: boolean }>(res);
}

export async function fetchAdminStoreRotation(
  token: string
): Promise<AdminRotationPayload> {
  const res = await fetch('/api/admin/rotation', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
  });
  return parseJsonResponse<AdminRotationPayload>(res);
}

export async function updateAdminRotationSettings(
  token: string,
  settings: {
    premiumEnabled: boolean;
    freeEnabled: boolean;
    intervalSeconds: number;
  }
): Promise<AdminRotationPayload> {
  const res = await fetch('/api/admin/rotation/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(settings),
  });
  return parseJsonResponse<AdminRotationPayload>(res);
}

export async function updateAdminRotationStore(
  token: string,
  storeId: string,
  patch: {
    rotationSuspended?: boolean;
    planStatus?: StorePlanStatus;
    plan?: PlanId;
    status?: StoreStatus;
  }
): Promise<AdminRotationPayload> {
  const res = await fetch(`/api/admin/rotation/stores/${encodeURIComponent(storeId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  return parseJsonResponse<AdminRotationPayload>(res);
}

export async function syncAdminRotationStores(
  token: string,
  stores: Pick<Store, 'id' | 'name' | 'city' | 'neighborhood' | 'plan' | 'status' | 'createdAt'>[]
): Promise<AdminRotationPayload> {
  const res = await fetch('/api/admin/rotation/sync', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      stores: stores.map((s) => ({
        id: s.id,
        name: s.name,
        city: s.city,
        neighborhood: s.neighborhood,
        plan: s.plan,
        status: s.status,
        createdAt: s.createdAt,
      })),
    }),
  });
  return parseJsonResponse<AdminRotationPayload>(res);
}

export async function resetAdminRotationImpressions(
  token: string
): Promise<AdminRotationPayload> {
  const res = await fetch('/api/admin/rotation/reset-impressions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  return parseJsonResponse<AdminRotationPayload>(res);
}
