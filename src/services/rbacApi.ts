import { Order, PlanId, StoreStatus, SupportTicket } from '../types';

export interface AdminPermissions {
  canManageStores: boolean;
  canVerifyDocs: boolean;
  canApproveStores: boolean;
  canManageProducts: boolean;
  canManageServices: boolean;
  canManageCategories: boolean;
  canManageSupport: boolean;
  canViewReports: boolean;
}

export const DEFAULT_ADMIN_PERMISSIONS: AdminPermissions = {
  canManageStores: true,
  canVerifyDocs: true,
  canApproveStores: false,
  canManageProducts: true,
  canManageServices: true,
  canManageCategories: true,
  canManageSupport: true,
  canViewReports: true,
};

export interface OperationalAdminRecord {
  id: string;
  name: string;
  email: string;
  active: boolean;
  permissions: AdminPermissions;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ManagedStoreRecord {
  id: string;
  name: string;
  ownerName: string;
  ownerEmail: string;
  document: string;
  whatsapp: string;
  address: string;
  neighborhood: string;
  city: string;
  categoryLabel: string;
  plan: PlanId;
  status: StoreStatus;
  verified: boolean;
  docsVerified: boolean;
  logoUrl?: string;
  etaText?: string;
  freeDelivery?: boolean;
  isOpen?: boolean;
  createdByRole?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  actor_role: string;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details: string;
  created_at: string;
}

export interface ComplaintReportRecord {
  id: string;
  target_type: 'store' | 'product' | 'review';
  target_id: string;
  target_name: string;
  reporter_name: string;
  reason: string;
  status: 'aberta' | 'em_analise' | 'resolvida' | 'arquivada';
  resolution_note: string;
  created_at: string;
  updated_at: string;
}

function authHeaders(token: string | null | undefined, json = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export interface ClientAccountRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  neighborhood: string;
  cityId: string;
  createdAt: string;
}

export class RbacApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'RbacApiError';
    this.status = status;
  }
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new RbacApiError(data.error || `Erro na requisição (${res.status}).`, res.status);
  }
  return data;
}

export async function registerClientApi(payload: {
  name: string;
  email: string;
  phone?: string;
  neighborhood?: string;
  cityId?: string;
  password: string;
}): Promise<{ ok: true; token: string; user: ClientAccountRecord }> {
  const res = await fetch('/api/auth/client-register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function loginClientApi(
  email: string,
  password: string
): Promise<{ ok: true; token: string; user: ClientAccountRecord }> {
  const res = await fetch('/api/auth/client-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJson(res);
}

// =====================================================================
// Operational ADMIN Auth
// =====================================================================
export async function loginOperationalAdmin(
  email: string,
  password: string
): Promise<{ ok: true; token: string; admin: OperationalAdminRecord }> {
  const res = await fetch('/api/auth/admin-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJson(res);
}

export async function verifyOperationalAdmin(
  token: string
): Promise<{ ok: true; admin: OperationalAdminRecord }> {
  const res = await fetch('/api/auth/admin-verify', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

// =====================================================================
// Store Owner Server Auth
// =====================================================================
export async function loginStoreOwnerApi(
  email: string,
  password: string
): Promise<{ ok: true; token: string; store: ManagedStoreRecord }> {
  const res = await fetch('/api/auth/store-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJson(res);
}

export async function registerStoreOwnerApi(payload: {
  storeId?: string;
  storeName: string;
  ownerName: string;
  email: string;
  password: string;
  document?: string;
  whatsapp?: string;
  address?: string;
  neighborhood?: string;
  city?: string;
  categoryLabel?: string;
  plan?: PlanId;
}): Promise<{ ok: true; token: string; storeId: string; status: StoreStatus; store?: ManagedStoreRecord }> {
  const res = await fetch('/api/auth/store-register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

// =====================================================================
// MASTER-ONLY Admin Management & Store Status Controls
// =====================================================================
export async function fetchMasterAdmins(
  token: string
): Promise<{ admins: OperationalAdminRecord[] }> {
  const res = await fetch('/api/master/admins', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function createOperationalAdminApi(
  token: string,
  payload: {
    name: string;
    email: string;
    password: string;
    permissions: AdminPermissions;
  }
): Promise<{ ok: true; admin: OperationalAdminRecord }> {
  const res = await fetch('/api/master/admins', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function updateOperationalAdminApi(
  token: string,
  adminId: string,
  patch: { name?: string; active?: boolean; permissions?: AdminPermissions }
): Promise<{ ok: true; admin: OperationalAdminRecord }> {
  const res = await fetch(`/api/master/admins/${encodeURIComponent(adminId)}`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify(patch),
  });
  return parseJson(res);
}

export async function deleteOperationalAdminApi(
  token: string,
  adminId: string
): Promise<{ ok: true }> {
  const res = await fetch(`/api/master/admins/${encodeURIComponent(adminId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  return parseJson(res);
}

export async function updateMasterStoreStatusApi(
  token: string,
  storeId: string,
  status: StoreStatus,
  name?: string
): Promise<{ ok: true; store: ManagedStoreRecord }> {
  const res = await fetch(`/api/master/stores/${encodeURIComponent(storeId)}/status`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify({ status, name }),
  });
  return parseJson(res);
}

export async function toggleMasterStoreVerifyApi(
  token: string,
  storeId: string,
  verified: boolean
): Promise<{ ok: true; verified: boolean }> {
  const res = await fetch(`/api/master/stores/${encodeURIComponent(storeId)}/verify`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify({ verified }),
  });
  return parseJson(res);
}

export async function fetchMasterAuditLogs(
  token: string
): Promise<{ logs: AuditLogRecord[] }> {
  const res = await fetch('/api/master/audit-logs', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

// =====================================================================
// ADMIN + MASTER Operational Endpoints
// =====================================================================
export async function fetchAdminStoresApi(
  token: string
): Promise<{ stores: ManagedStoreRecord[] }> {
  const res = await fetch('/api/admin/stores', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function createAdminStoreApi(
  token: string,
  payload: {
    storeId?: string;
    storeName: string;
    ownerName: string;
    ownerEmail: string;
    ownerPassword: string;
    document?: string;
    whatsapp?: string;
    address?: string;
    neighborhood?: string;
    city?: string;
    categoryLabel?: string;
    plan?: PlanId;
    status?: StoreStatus;
  }
): Promise<{ ok: true; store: ManagedStoreRecord }> {
  const res = await fetch('/api/admin/stores', {
    method: 'POST',
    headers: authHeaders(token, true),
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function verifyAdminStoreDocsApi(
  token: string,
  storeId: string,
  docsVerified: boolean
): Promise<{ ok: true; docsVerified: boolean }> {
  const res = await fetch(`/api/admin/stores/${encodeURIComponent(storeId)}/verify-docs`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify({ docsVerified }),
  });
  return parseJson(res);
}

export async function approveAdminStoreApi(
  token: string,
  storeId: string,
  decision: 'ativa' | 'recusada'
): Promise<{ ok: true; status: StoreStatus }> {
  const res = await fetch(`/api/admin/stores/${encodeURIComponent(storeId)}/approve`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify({ decision }),
  });
  return parseJson(res);
}

export async function fetchAdminReportsApi(
  token: string
): Promise<{ reports: ComplaintReportRecord[] }> {
  const res = await fetch('/api/admin/reports', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function updateAdminReportApi(
  token: string,
  reportId: string,
  status: ComplaintReportRecord['status'],
  resolutionNote: string
): Promise<{ ok: true; status: ComplaintReportRecord['status'] }> {
  const res = await fetch(`/api/admin/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: authHeaders(token, true),
    body: JSON.stringify({ status, resolutionNote }),
  });
  return parseJson(res);
}

export async function fetchAdminAuditLogsApi(
  token: string
): Promise<{ logs: AuditLogRecord[] }> {
  const res = await fetch('/api/admin/audit-logs', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

// =====================================================================
// Public Stores + Cross-Panel Orders & Support Tickets Sync
// =====================================================================
export async function fetchPublicStoresApi(): Promise<{ stores: ManagedStoreRecord[] }> {
  const res = await fetch('/api/public/stores', {
    method: 'GET',
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function createOrderApi(
  order: Partial<Order> & { storeId: string; serviceName: string }
): Promise<{ ok: true; order: Order }> {
  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
  });
  return parseJson(res);
}

export async function fetchStoreOrdersApi(
  token: string,
  storeId: string
): Promise<{ orders: Order[] }> {
  const res = await fetch(`/api/store/${encodeURIComponent(storeId)}/orders`, {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function updateStoreOrderApi(
  token: string,
  storeId: string,
  orderId: string,
  patch: Partial<
    Pick<
      Order,
      | 'status'
      | 'total'
      | 'estimatedTime'
      | 'estimatedDeliveryLabel'
      | 'internalNotes'
      | 'quoteNote'
      | 'statusHistory'
    >
  >
): Promise<{ ok: true; order: Order }> {
  const res = await fetch(
    `/api/store/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      headers: authHeaders(token, true),
      body: JSON.stringify(patch),
    }
  );
  return parseJson(res);
}

export async function fetchAdminOrdersApi(
  token: string
): Promise<{ orders: Order[] }> {
  const res = await fetch('/api/admin/orders', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function createSupportTicketApi(payload: {
  id?: string;
  userId?: string;
  userName: string;
  userRole?: string;
  subject: string;
  message: string;
}): Promise<{ ok: true; ticket: SupportTicket }> {
  const res = await fetch('/api/support-tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson(res);
}

export async function fetchAdminSupportTicketsApi(
  token: string
): Promise<{ tickets: SupportTicket[] }> {
  const res = await fetch('/api/admin/support-tickets', {
    method: 'GET',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  return parseJson(res);
}

export async function resolveAdminSupportTicketApi(
  token: string,
  ticketId: string
): Promise<{ ok: true }> {
  const res = await fetch(
    `/api/admin/support-tickets/${encodeURIComponent(ticketId)}/resolve`,
    {
      method: 'PATCH',
      headers: authHeaders(token),
    }
  );
  return parseJson(res);
}
