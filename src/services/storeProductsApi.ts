import { StoreProduct, StoreProductCategoryItem } from '../types';

export interface StoreProductsResponse {
  products: StoreProduct[];
  categories: StoreProductCategoryItem[];
}

export interface UpsertStoreProductPayload {
  storeId: string;
  name: string;
  category: string;
  description: string;
  specs?: string;
  condition: 'Novo' | 'Lacrado' | 'Seminovo';
  price: number;
  warrantyLabel: string;
  batteryHealth?: number | null;
  stockQuantity: number;
  inStock: boolean;
  imageFile?: File | null;
  removeImage?: boolean;
}

export interface PatchStoreProductPayload {
  storeId: string;
  price?: number;
  stockQuantity?: number;
  inStock?: boolean;
  category?: string;
}

async function parseJsonSafe<T>(res: Response): Promise<T & { error?: string }> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Erro na requisição (${res.status}).`);
  }
  return data;
}

function buildProductFormData(payload: UpsertStoreProductPayload): FormData {
  const fd = new FormData();
  fd.append('storeId', payload.storeId);
  fd.append('name', payload.name);
  fd.append('category', payload.category);
  fd.append('description', payload.description);
  if (payload.specs !== undefined) {
    fd.append('specs', payload.specs);
  }
  fd.append('condition', payload.condition);
  fd.append('price', String(payload.price));
  fd.append('warrantyLabel', payload.warrantyLabel);
  fd.append('stockQuantity', String(payload.stockQuantity));
  fd.append('inStock', String(payload.inStock));
  if (payload.batteryHealth !== undefined && payload.batteryHealth !== null) {
    fd.append('batteryHealth', String(payload.batteryHealth));
  } else {
    fd.append('batteryHealth', '');
  }
  if (payload.removeImage) {
    fd.append('removeImage', 'true');
  }
  if (payload.imageFile) {
    fd.append('image', payload.imageFile);
  }
  return fd;
}

function buildAuthHeaders(authToken?: string | null, isJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (isJson) headers['Content-Type'] = 'application/json';
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  return headers;
}

export async function fetchStoreProductsApi(
  storeId?: string,
  includeOutOfStock = true,
  authToken?: string | null
): Promise<StoreProductsResponse> {
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  if (!includeOutOfStock) params.set('includeOutOfStock', '0');
  const query = params.toString();
  const res = await fetch(`/api/store-products${query ? `?${query}` : ''}`, {
    cache: 'no-store',
    headers: buildAuthHeaders(authToken),
  });
  return parseJsonSafe<StoreProductsResponse>(res);
}

export async function createStoreProductApi(
  payload: UpsertStoreProductPayload,
  authToken?: string | null
): Promise<{ product: StoreProduct } & StoreProductsResponse> {
  const res = await fetch('/api/store-products', {
    method: 'POST',
    headers: buildAuthHeaders(authToken),
    body: buildProductFormData(payload),
  });
  return parseJsonSafe<{ product: StoreProduct } & StoreProductsResponse>(res);
}

export async function updateStoreProductApi(
  productId: string,
  payload: UpsertStoreProductPayload,
  authToken?: string | null
): Promise<{ product: StoreProduct } & StoreProductsResponse> {
  const res = await fetch(`/api/store-products/${encodeURIComponent(productId)}`, {
    method: 'PUT',
    headers: buildAuthHeaders(authToken),
    body: buildProductFormData(payload),
  });
  return parseJsonSafe<{ product: StoreProduct } & StoreProductsResponse>(res);
}

export async function patchStoreProductApi(
  productId: string,
  payload: PatchStoreProductPayload,
  authToken?: string | null
): Promise<{ product: StoreProduct } & StoreProductsResponse> {
  const res = await fetch(`/api/store-products/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(authToken, true),
    body: JSON.stringify(payload),
  });
  return parseJsonSafe<{ product: StoreProduct } & StoreProductsResponse>(res);
}

export async function deleteStoreProductApi(
  productId: string,
  storeId: string,
  authToken?: string | null
): Promise<{ ok: boolean } & StoreProductsResponse> {
  const res = await fetch(
    `/api/store-products/${encodeURIComponent(productId)}?storeId=${encodeURIComponent(storeId)}`,
    {
      method: 'DELETE',
      headers: buildAuthHeaders(authToken),
    }
  );
  return parseJsonSafe<{ ok: boolean } & StoreProductsResponse>(res);
}

export async function createStoreCategoryApi(
  storeId: string,
  name: string,
  authToken?: string | null
): Promise<{ category: StoreProductCategoryItem; categories: StoreProductCategoryItem[] }> {
  const res = await fetch('/api/store-products/categories', {
    method: 'POST',
    headers: buildAuthHeaders(authToken, true),
    body: JSON.stringify({ storeId, name }),
  });
  return parseJsonSafe<{
    category: StoreProductCategoryItem;
    categories: StoreProductCategoryItem[];
  }>(res);
}

export async function updateStoreCategoryApi(
  categoryId: string,
  storeId: string,
  name: string,
  authToken?: string | null
): Promise<{ ok: boolean; category: StoreProductCategoryItem } & StoreProductsResponse> {
  const res = await fetch(`/api/store-products/categories/${encodeURIComponent(categoryId)}`, {
    method: 'PATCH',
    headers: buildAuthHeaders(authToken, true),
    body: JSON.stringify({ storeId, name }),
  });
  return parseJsonSafe<{ ok: boolean; category: StoreProductCategoryItem } & StoreProductsResponse>(res);
}

export async function deleteStoreCategoryApi(
  categoryId: string,
  storeId: string,
  authToken?: string | null
): Promise<{ ok: boolean } & StoreProductsResponse> {
  const res = await fetch(
    `/api/store-products/categories/${encodeURIComponent(categoryId)}?storeId=${encodeURIComponent(storeId)}`,
    {
      method: 'DELETE',
      headers: buildAuthHeaders(authToken),
    }
  );
  return parseJsonSafe<{ ok: boolean } & StoreProductsResponse>(res);
}
