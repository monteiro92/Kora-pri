import { OrderStatus } from '../types';
import { buildWhatsAppUrl } from './format';

export const PIN_MAX_ATTEMPTS = 5;

export function cleanOrderCode(orderCode: string): string {
  return orderCode.replace(/^#/, '').trim();
}

export function buildOrderTrackingPath(orderCode: string): string {
  return `/acompanhar/${encodeURIComponent(cleanOrderCode(orderCode))}`;
}

export function buildOrderTrackingUrl(orderCode: string): string {
  const path = buildOrderTrackingPath(orderCode);
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function buildStorePublicUrl(storeId: string): string {
  const path = `/?loja=${encodeURIComponent(storeId)}`;
  if (typeof window === 'undefined') return path;
  return `${window.location.origin}${path}`;
}

export function buildInitialOrderWhatsAppMessage(params: {
  clientName: string;
  storeName: string;
  trackingUrl: string;
  pin: string;
}): string {
  const name = params.clientName.trim() || 'cliente';
  const store = params.storeName.trim() || 'iCenter Balsas';
  return `Olá, ${name}! Recebemos seu pedido na ${store}. Acompanhe cada etapa aqui: ${params.trackingUrl}. Seu PIN: ${params.pin}`;
}

export function buildStageChangeWhatsAppMessage(params: {
  clientName: string;
  storeName: string;
  orderCode: string;
  deviceModel: string;
  nextStatus: OrderStatus;
  trackingUrl: string;
  pin?: string;
}): string {
  const name = params.clientName.trim() || 'cliente';
  const store = params.storeName.trim() || 'iCenter Balsas';
  const code = cleanOrderCode(params.orderCode);
  const pinSuffix = params.pin ? ` Seu PIN: ${params.pin}` : '';

  switch (params.nextStatus) {
    case 'recebido':
      return buildInitialOrderWhatsAppMessage({
        clientName: name,
        storeName: store,
        trackingUrl: params.trackingUrl,
        pin: params.pin || '----',
      });
    case 'diagnostico':
      return `Olá, ${name}! Seu pedido #${code} (${params.deviceModel}) na ${store} entrou na etapa de Diagnóstico. Acompanhe aqui: ${params.trackingUrl}.${pinSuffix}`;
    case 'em_reparo':
      return `Olá, ${name}! Seu pedido #${code} (${params.deviceModel}) na ${store} está Em reparo. Acompanhe cada atualização aqui: ${params.trackingUrl}.${pinSuffix}`;
    case 'pronto':
      return `Olá, ${name}! Seu pedido #${code} (${params.deviceModel}) na ${store} está Pronto para retirada! Veja os detalhes aqui: ${params.trackingUrl}.${pinSuffix}`;
    case 'entregue':
      return `Olá, ${name}! Seu pedido #${code} na ${store} foi entregue. Obrigado pela confiança! Por segurança, seu PIN de acompanhamento foi encerrado.`;
    case 'cancelado':
      return `Olá, ${name}! Informamos que o pedido #${code} na ${store} foi cancelado. Qualquer dúvida, fale com a loja por aqui.`;
  }
}

export function buildStorePromoWhatsAppMessage(params: {
  storeName: string;
  storeUrl: string;
}): string {
  const store = params.storeName.trim() || 'iCenter Balsas';
  return `Olá! Conheça a ${store} no ZUNET — assistência técnica especializada com acompanhamento em tempo real pelo celular. Veja nossos serviços e agende aqui: ${params.storeUrl}`;
}

export function buildWhatsAppLinkWithOptionalPhone(
  rawPhone: string | undefined,
  message: string
): string {
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits) {
    return `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  return buildWhatsAppUrl(digits, message);
}

/**
 * Abre um link externo (WhatsApp) via âncora temporária sem usar window.open.
 */
export function triggerExternalLink(url: string): void {
  if (typeof document === 'undefined') return;
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
