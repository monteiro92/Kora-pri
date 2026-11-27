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

function parseCityLabel(rawCity?: string): { cityName: string; fullCity: string } {
  const trimmed = (rawCity ?? '').trim();
  if (!trimmed) return { cityName: 'Balsas', fullCity: 'Balsas - MA' };
  const parts = trimmed.split(/\s*[-–—]\s*/);
  const cityName = parts[0]?.trim() || 'Balsas';
  const fullCity = parts.length >= 2 ? `${cityName} - ${parts[1].trim()}` : `${cityName} - MA`;
  return { cityName, fullCity };
}

function getStoreShortName(storeName: string, cityName?: string): string {
  const trimmed = storeName.trim() || 'iCenter Balsas';
  if (cityName && cityName.trim()) {
    const escapedCity = cityName.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const stripped = trimmed.replace(new RegExp(`\\s+${escapedCity}$`, 'i'), '').trim();
    if (stripped) return stripped;
  }
  return trimmed;
}

function formatStoreLocation(
  storeName: string,
  storeNeighborhood?: string,
  storeCity?: string
): string {
  const neighborhood = storeNeighborhood?.trim() || 'Centro';
  const { fullCity } = parseCityLabel(storeCity);
  return `🏪 ${storeName} — ${neighborhood}, ${fullCity}`;
}

export function buildInitialOrderWhatsAppMessage(params: {
  clientName: string;
  storeName: string;
  trackingUrl: string;
  pin: string;
  orderCode?: string;
  deviceModel?: string;
  status?: OrderStatus;
  storeNeighborhood?: string;
  storeCity?: string;
}): string {
  return buildStageChangeWhatsAppMessage({
    clientName: params.clientName,
    storeName: params.storeName,
    orderCode: params.orderCode || '',
    deviceModel: params.deviceModel || '',
    nextStatus: params.status || 'recebido',
    trackingUrl: params.trackingUrl,
    pin: params.pin,
    storeNeighborhood: params.storeNeighborhood,
    storeCity: params.storeCity,
  });
}

export function buildStageChangeWhatsAppMessage(params: {
  clientName: string;
  storeName: string;
  orderCode: string;
  deviceModel: string;
  nextStatus: OrderStatus;
  trackingUrl: string;
  pin?: string;
  storeNeighborhood?: string;
  storeCity?: string;
}): string {
  const name = params.clientName.trim() || 'cliente';
  const store = params.storeName.trim() || 'iCenter Balsas';
  const { cityName } = parseCityLabel(params.storeCity);
  const shortStore = getStoreShortName(store, cityName);
  const code = cleanOrderCode(params.orderCode);
  const codeLabel = code ? ` *#${code}*` : '';
  const device = params.deviceModel.trim();
  const locationLine = formatStoreLocation(store, params.storeNeighborhood, params.storeCity);

  const headlineByStatus: Record<OrderStatus, string> = {
    recebido: `✅ Seu pedido${codeLabel} foi recebido pela ${store}!`,
    diagnostico: `✅ Seu pedido${codeLabel} foi recebido pela ${store}!`,
    em_reparo: `🛠️ Seu pedido${codeLabel} está em reparo na ${store}!`,
    pronto: `🎉 Seu pedido${codeLabel} está pronto na ${store}!`,
    entregue: `✅ Seu pedido${codeLabel} foi entregue pela ${store}!`,
    cancelado: `⚠️ Seu pedido${codeLabel} na ${store} foi cancelado.`,
  };

  const statusLineByStatus: Record<OrderStatus, string> = {
    recebido: '🔍 *Status:* Pedido recebido pela loja.',
    diagnostico: '🔍 *Status:* Diagnóstico em andamento.',
    em_reparo: '🛠️ *Status:* Reparo em andamento.',
    pronto: '✨ *Status:* Pronto para retirada.',
    entregue: '✅ *Status:* Pedido entregue.',
    cancelado: '⚠️ *Status:* Pedido cancelado.',
  };

  const lines: string[] = [
    `📱 *Olá,* ${name}!`,
    '',
    headlineByStatus[params.nextStatus],
    '',
  ];

  if (device) {
    lines.push(`🔧 *Aparelho:* ${device}`);
  }
  lines.push(statusLineByStatus[params.nextStatus]);

  if (params.nextStatus !== 'entregue' && params.nextStatus !== 'cancelado') {
    lines.push('', '📲 *Acompanhe seu pedido:*', params.trackingUrl);
    if (params.pin) {
      lines.push('', `🔐 *Seu PIN de acompanhamento: ${params.pin}*`);
    }
  } else if (params.nextStatus === 'entregue') {
    lines.push('', '🔒 Por segurança, seu PIN de acompanhamento foi encerrado.');
  }

  lines.push('', locationLine, '');

  if (params.nextStatus === 'cancelado') {
    lines.push(`💬 Qualquer dúvida, fale com a ${shortStore} por aqui.`);
  } else if (params.nextStatus === 'entregue') {
    lines.push(`🤝 Obrigado pela confiança! *Obrigado por escolher a ${shortStore}!*`);
  } else {
    lines.push(`🤝 Estamos cuidando do seu aparelho. *Obrigado por escolher a ${shortStore}!*`);
  }

  return lines.join('\n');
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
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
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
