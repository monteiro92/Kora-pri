import {
  CouponPackageId,
  StoreCouponPurchase,
  StoreCouponWallet,
  StoreManagementSnapshot,
} from '../types';
import { auth } from '../firebase';

export const OFFICIAL_COUPON_PACKAGES = [
  {
    id: 'pack_1' as CouponPackageId,
    coupons: 1,
    label: '1 cupom',
    price: 30,
    unitPrice: 30,
    savings: 0,
  },
  {
    id: 'pack_2' as CouponPackageId,
    coupons: 2,
    label: '2 cupons',
    price: 52,
    unitPrice: 26,
    savings: 8,
  },
  {
    id: 'pack_3' as CouponPackageId,
    coupons: 3,
    label: '3 cupons',
    price: 72,
    unitPrice: 24,
    savings: 18,
  },
] as const;

async function parseApiJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Erro na requisição (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

async function resolveEffectiveToken(token?: string | null): Promise<string | null> {
  if (token && token.trim()) return token.trim();
  try {
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) return idToken;
    }
  } catch {
    // Ignore Firebase token lookup errors
  }
  return null;
}

async function buildAuthHeaders(
  token?: string | null,
  isJson = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  const effective = await resolveEffectiveToken(token);
  if (effective) {
    headers.Authorization = `Bearer ${effective}`;
  }
  return headers;
}

export async function fetchStoreManagementApi(
  storeId: string,
  token?: string | null,
  hints?: { rating?: number | null; createdAt?: string }
): Promise<StoreManagementSnapshot> {
  const params = new URLSearchParams();
  if (typeof hints?.rating === 'number' && Number.isFinite(hints.rating)) {
    params.set('rating', String(hints.rating));
  }
  if (hints?.createdAt) {
    params.set('createdAt', hints.createdAt);
  }
  const qs = params.toString();
  const url = `/api/store/${encodeURIComponent(storeId)}/management${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: await buildAuthHeaders(token, false),
    credentials: 'include',
    cache: 'no-store',
  });
  return parseApiJson<StoreManagementSnapshot>(res);
}

export interface UpdateStoreProfileApiPayload {
  name: string;
  whatsapp: string;
  address: string;
  neighborhood: string;
  categoryLabel: string;
  etaText: string;
  freeDelivery: boolean;
  isOpen: boolean;
  logoFile?: File | null;
  removeLogo?: boolean;
}

export async function updateStoreProfileApi(
  storeId: string,
  payload: UpdateStoreProfileApiPayload,
  token?: string | null
): Promise<{
  ok: true;
  store: StoreManagementSnapshot['store'];
}> {
  const formData = new FormData();
  formData.append('name', payload.name);
  formData.append('whatsapp', payload.whatsapp);
  formData.append('address', payload.address);
  formData.append('neighborhood', payload.neighborhood);
  formData.append('categoryLabel', payload.categoryLabel);
  formData.append('etaText', payload.etaText);
  formData.append('freeDelivery', String(Boolean(payload.freeDelivery)));
  formData.append('isOpen', String(Boolean(payload.isOpen)));
  if (payload.removeLogo) {
    formData.append('removeLogo', 'true');
  }
  if (payload.logoFile) {
    formData.append('image', payload.logoFile);
  }

  const res = await fetch(`/api/store/${encodeURIComponent(storeId)}/profile`, {
    method: 'PATCH',
    headers: await buildAuthHeaders(token, false),
    credentials: 'include',
    body: formData,
  });
  return parseApiJson(res);
}

export async function purchaseStoreCouponsApi(
  storeId: string,
  payload: {
    items: Partial<Record<CouponPackageId, number>>;
    idempotencyKey: string;
    paymentMethod?: string;
  },
  token?: string | null
): Promise<{
  ok: true;
  duplicate: boolean;
  purchase: StoreCouponPurchase;
  wallet: StoreCouponWallet;
  purchases: StoreCouponPurchase[];
}> {
  const res = await fetch(`/api/store/${encodeURIComponent(storeId)}/coupons/purchase`, {
    method: 'POST',
    headers: await buildAuthHeaders(token, true),
    credentials: 'include',
    body: JSON.stringify({
      items: {
        pack_1: payload.items.pack_1 || 0,
        pack_2: payload.items.pack_2 || 0,
        pack_3: payload.items.pack_3 || 0,
      },
      idempotencyKey: payload.idempotencyKey,
      paymentMethod: payload.paymentMethod || 'Pix',
    }),
  });
  return parseApiJson(res);
}

export function generateCouponIdempotencyKey(storeId: string): string {
  const safeStore = storeId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'store';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `cpn_${safeStore}_${rand}`.slice(0, 80);
}
