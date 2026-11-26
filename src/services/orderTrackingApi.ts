import { DeliveryMode, Order, OrderStatus, OrderStatusEvent } from '../types';

export interface PublicOrderMeta {
  orderId: string;
  orderCode: string;
  storeId: string;
  storeName: string;
  storeWhatsapp: string;
  expired: boolean;
  locked: boolean;
  remainingAttempts: number;
  hasPin: boolean;
}

export interface VerifiedPublicOrder {
  orderId: string;
  orderCode: string;
  storeId: string;
  storeName: string;
  storeWhatsapp: string;
  clientName: string;
  clientPhone: string;
  cliente_id: string;
  serviceName: string;
  deviceModel: string;
  deliveryMode: DeliveryMode;
  estimatedDeliveryLabel: string;
  total: number;
  status: OrderStatus;
  pin_expira_em: string | null;
  statusHistory: OrderStatusEvent[];
  updatedAt: string;
}

export interface VerifyPinResponse {
  ok: boolean;
  order?: VerifiedPublicOrder;
  cliente_id?: string;
  createdClient?: boolean;
  error?: string;
  expired?: boolean;
  locked?: boolean;
  remainingAttempts?: number;
}

export async function syncOrderTrackingToServer(params: {
  order: Order;
  storeWhatsapp: string;
  authToken?: string | null;
}): Promise<{ ok: boolean; pin?: string; pin_expira_em?: string | null; cliente_id?: string | null }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.authToken) headers.Authorization = `Bearer ${params.authToken}`;
    const res = await fetch('/api/order-tracking/sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        orderId: params.order.id,
        orderCode: params.order.code,
        storeId: params.order.storeId,
        storeName: params.order.storeName,
        storeWhatsapp: params.storeWhatsapp,
        clientName: params.order.clientName,
        clientPhone: params.order.clientPhone,
        serviceName: params.order.serviceName,
        deviceModel: params.order.deviceModel,
        deliveryMode: params.order.deliveryMode,
        estimatedDeliveryLabel: params.order.estimatedDeliveryLabel,
        total: params.order.total,
        status: params.order.status,
        statusHistory: params.order.statusHistory,
        pin: params.order.pin,
        pin_expira_em: params.order.pin_expira_em ?? null,
        cliente_id: params.order.cliente_id ?? null,
      }),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as {
      ok: boolean;
      pin?: string;
      pin_expira_em?: string | null;
      cliente_id?: string | null;
    };
  } catch {
    return { ok: false };
  }
}

export async function fetchPublicOrderMeta(
  orderCode: string
): Promise<{ ok: boolean; meta?: PublicOrderMeta; error?: string }> {
  try {
    const clean = orderCode.replace(/^#/, '').trim();
    const res = await fetch(`/api/order-tracking/${encodeURIComponent(clean)}`, {
      cache: 'no-store',
    });
    const data = (await res.json()) as {
      ok?: boolean;
      meta?: PublicOrderMeta;
      error?: string;
    };
    if (!res.ok || !data.meta) {
      return { ok: false, error: data.error || 'Pedido não encontrado.' };
    }
    return { ok: true, meta: data.meta };
  } catch {
    return { ok: false, error: 'Não foi possível consultar o pedido.' };
  }
}

export async function verifyPublicOrderPin(params: {
  orderCode: string;
  pin: string;
  whatsapp: string;
}): Promise<VerifyPinResponse> {
  try {
    const clean = params.orderCode.replace(/^#/, '').trim();
    const res = await fetch(`/api/order-tracking/${encodeURIComponent(clean)}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pin: params.pin,
        whatsapp: params.whatsapp,
      }),
    });
    const data = (await res.json()) as VerifyPinResponse;
    return data;
  } catch {
    return { ok: false, error: 'Erro de conexão ao validar o PIN.' };
  }
}

export async function logStageWhatsAppDispatch(params: {
  orderCode: string;
  stage: OrderStatus;
  phone: string;
  message: string;
  authToken?: string | null;
}): Promise<void> {
  try {
    const clean = params.orderCode.replace(/^#/, '').trim();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.authToken) headers.Authorization = `Bearer ${params.authToken}`;
    await fetch(`/api/order-tracking/${encodeURIComponent(clean)}/notify`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        stage: params.stage,
        phone: params.phone,
        message: params.message,
      }),
    });
  } catch {
    // Non-blocking audit log
  }
}
