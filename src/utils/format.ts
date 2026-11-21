import { OrderStatus, ServiceItem, StoreStatus } from '../types';

export const ORDER_STEPS: OrderStatus[] = [
  'recebido',
  'diagnostico',
  'em_reparo',
  'pronto',
  'entregue',
];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  recebido: 'Novo',
  diagnostico: 'Diagnóstico',
  em_reparo: 'Em reparo',
  pronto: 'Pronto para retirada',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
};

export const ORDER_TIMELINE_LABEL: Record<Exclude<OrderStatus, 'cancelado'>, string> = {
  recebido: 'Pedido recebido',
  diagnostico: 'Diagnóstico concluído',
  em_reparo: 'Em reparo',
  pronto: 'Pronto para retirada',
  entregue: 'Entregue',
};

export const ORDER_HERO_TITLE: Record<OrderStatus, string> = {
  recebido: 'Pedido recebido pela loja',
  diagnostico: 'Seu aparelho está em diagnóstico',
  em_reparo: 'Seu aparelho está em reparo',
  pronto: 'Seu aparelho está pronto',
  entregue: 'Pedido entregue',
  cancelado: 'Pedido cancelado',
};

export const NEXT_ORDER_STATUS: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  recebido: { next: 'diagnostico', label: 'Iniciar diagnóstico' },
  diagnostico: { next: 'em_reparo', label: 'Iniciar reparo' },
  em_reparo: { next: 'pronto', label: 'Marcar como pronto' },
  pronto: { next: 'entregue', label: 'Confirmar entrega' },
};

export function getOrderStatusStyle(status: OrderStatus): { bg: string; text: string } {
  switch (status) {
    case 'recebido':
      return { bg: 'bg-[#FFF1D6]', text: 'text-[#8A5300]' };
    case 'diagnostico':
      return { bg: 'bg-[#FFF1D6]', text: 'text-[#8A5300]' };
    case 'em_reparo':
      return { bg: 'bg-[#E6F0FF]', text: 'text-[#0B4CB3]' };
    case 'pronto':
      return { bg: 'bg-[#EAF6EE]', text: 'text-[#17692F]' };
    case 'entregue':
      return { bg: 'bg-[#EEF0F3]', text: 'text-[#3C4043]' };
    case 'cancelado':
      return { bg: 'bg-[#FDECEF]', text: 'text-[#A8203A]' };
  }
}

export function getStoreStatusLabel(status: StoreStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'ativa':
      return { label: 'Ativa', colorClass: 'text-[#17692F]' };
    case 'em_analise':
      return { label: 'Em análise', colorClass: 'text-[#8A5300]' };
    case 'pausada':
      return { label: 'Pausada', colorClass: 'text-[#A8203A]' };
    case 'recusada':
      return { label: 'Recusada', colorClass: 'text-[#5F6368]' };
  }
}

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

export function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Hoje';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

export function formatNowTime(): string {
  const now = new Date();
  return now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

export function getStoreCatalogSummary(services: ServiceItem[], storeId: string): {
  minPrice: number | null;
  maxWarrantyDays: number | null;
  activeCount: number;
} {
  const active = services.filter((s) => s.storeId === storeId && s.active);
  if (active.length === 0) {
    return { minPrice: null, maxWarrantyDays: null, activeCount: 0 };
  }
  const minPrice = Math.min(...active.map((s) => s.price));
  const maxWarrantyDays = Math.max(...active.map((s) => s.warrantyDays));
  return { minPrice, maxWarrantyDays, activeCount: active.length };
}
