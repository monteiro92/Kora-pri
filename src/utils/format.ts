import { OrderStatus, PlanId, ServiceItem, StoreStatus } from '../types';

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
      return { bg: 'bg-[#FDF2F3]', text: 'text-[#A62632]' };
    case 'diagnostico':
      return { bg: 'bg-[#F4F4F5]', text: 'text-[#09090B]' };
    case 'em_reparo':
      return { bg: 'bg-[#09090B]', text: 'text-[#FFFFFF]' };
    case 'pronto':
      return { bg: 'bg-[#A62632]', text: 'text-[#FFFFFF]' };
    case 'entregue':
      return { bg: 'bg-[#F4F4F5]', text: 'text-[#52525B]' };
    case 'cancelado':
      return { bg: 'bg-[#FDF2F3]', text: 'text-[#851D27]' };
  }
}

export function getStoreStatusLabel(status: StoreStatus): { label: string; colorClass: string } {
  switch (status) {
    case 'ativa':
      return { label: 'Ativa', colorClass: 'text-[#09090B]' };
    case 'em_analise':
      return { label: 'Em análise', colorClass: 'text-[#A62632]' };
    case 'pausada':
      return { label: 'Pausada', colorClass: 'text-[#851D27]' };
    case 'recusada':
      return { label: 'Recusada', colorClass: 'text-[#52525B]' };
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

export function formatBRLCents(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function getPlanRank(plan: PlanId): number {
  switch (plan) {
    case 'business':
      return 3;
    case 'profissional':
      return 2;
    case 'destaque':
      return 1;
    case 'gratis':
    default:
      return 0;
  }
}

export function getPlanLabel(plan: PlanId): string {
  switch (plan) {
    case 'business':
      return 'Business';
    case 'profissional':
      return 'Profissional';
    case 'destaque':
      return 'Destaque';
    case 'gratis':
    default:
      return 'Grátis';
  }
}

export function formatInstallment(price: number): string {
  const installments = price >= 300 ? 12 : price >= 120 ? 6 : 3;
  const installmentValue =
    installments === 12 ? (price * 1.2) / 12 : price / installments;
  const formatted = installmentValue.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `ou ${installments}x de ${formatted}`;
}

export function formatShortWarranty(warrantyLabel: string): string {
  const normalized = warrantyLabel.trim().toLowerCase();
  const daysMatch = normalized.match(/^(\d+)\s*dias?/);
  if (daysMatch) return `${daysMatch[1]}d garantia`;
  const yearMatch = normalized.match(/^(\d+)\s*ano(s)?/);
  if (yearMatch) return `${yearMatch[1]} ano${yearMatch[2] ?? ''} garantia`;
  return warrantyLabel;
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
  if (parts.length === 0) return 'ZN';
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

export function readImageAsLogoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl) {
        reject(new Error('Arquivo de imagem inválido.'));
        return;
      }
      if (file.type === 'image/svg+xml') {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 320;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round((img.width || maxDim) * scale));
        const height = Math.max(1, Math.round((img.height || maxDim) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputType = file.type === 'image/png' || file.type === 'image/webp'
          ? 'image/png'
          : 'image/jpeg';
        resolve(canvas.toDataURL(outputType, 0.86));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

/**
 * Formata telefone brasileiro automaticamente:
 * 11 dígitos -> (63) 99120-4222
 * 10 dígitos -> (62) 9929-4322
 */
export function formatPhoneBR(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) return digits.length ? `(${digits}` : '';
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

/**
 * Formata CPF: 000.000.000-00
 */
export function formatCPF(value: string): string {
  const digits = onlyDigits(value).slice(0, 11);
  return digits
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

/**
 * Formata CNPJ: 00.000.000/0000-00
 */
export function formatCNPJ(value: string): string {
  const digits = onlyDigits(value).slice(0, 14);
  return digits
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
}

/**
 * Detecta automaticamente CPF (até 11 dígitos) ou CNPJ (12 a 14 dígitos)
 */
export function formatCpfCnpj(value: string): string {
  const digits = onlyDigits(value).slice(0, 14);
  return digits.length <= 11 ? formatCPF(digits) : formatCNPJ(digits);
}

export function isValidCpfDigits(raw: string): boolean {
  return onlyDigits(raw).length === 11;
}

export const formatCpf = formatCPF;
export const formatCpfOrCnpj = formatCpfCnpj;
export const formatPhone = formatPhoneBR;


