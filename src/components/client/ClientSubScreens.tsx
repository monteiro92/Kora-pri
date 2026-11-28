import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  CreditCard,
  Headphones,
  Heart,
  HelpCircle,
  Layers,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import {
  Order,
  OrderStatus,
  ReviewAspect,
  ServiceItem,
  Store,
  StoreProduct,
  StoreProductCategory,
} from '../../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatInstallment,
  formatPhoneBR,
  formatShortDate,
  formatShortWarranty,
  getInitials,
  getStoreCatalogSummary,
  ORDER_HERO_TITLE,
  ORDER_STEPS,
  ORDER_TIMELINE_LABEL,
} from '../../utils/format';
import { processProfilePhotoFile } from '../../utils/profilePhoto';
import { EmptyState, StoreAvatar } from '../BrandUI';
import { InternalRouteMap } from './InternalRouteMap';

/* ========================= 1. STORE DETAIL ========================= */

const GENERIC_DEVICE_REGEX =
  /^(linha\s|todas\s|todos\s|universal|qualquer|aparelho\s+molhado)/i;

function extractDeviceModelsFromService(deviceModel: string): string[] {
  const cleaned = deviceModel.trim();
  if (!cleaned || GENERIC_DEVICE_REGEX.test(cleaned)) return [];

  const parts = cleaned
    .split(/[\/,]/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return [];

  const first = parts[0];
  let brandPrefix = '';
  const iphoneMatch = first.match(/^(iPhone)\s+/i);
  const galaxyMatch = first.match(/^(?:Samsung\s+)?(Galaxy)\s+/i);
  const redmiMatch = first.match(/^(Redmi\s+Note|Redmi|Poco|Xiaomi)\s+/i);
  const motoMatch = first.match(/^(Moto\s+[A-Z]|Motorola)\s+/i);

  if (iphoneMatch) brandPrefix = 'iPhone';
  else if (galaxyMatch) brandPrefix = 'Galaxy';
  else if (redmiMatch) brandPrefix = redmiMatch[1];
  else if (motoMatch) brandPrefix = motoMatch[1];

  const models: string[] = [];
  for (const part of parts) {
    let label = part.replace(/^Samsung\s+Galaxy\s+/i, 'Galaxy ').trim();
    if (brandPrefix && !label.toLowerCase().startsWith(brandPrefix.toLowerCase())) {
      if (/^[0-9A-Z]{1,4}(\s+(Pro|Max|Plus|Ultra|Mini|Lite))?$/i.test(label)) {
        label = `${brandPrefix} ${label}`;
      }
    }
    // Normaliza sufixos como "iPhone 13 Pro" para o modelo base "iPhone 13" nos filtros
    const baseIphone = label.match(/^(iPhone\s+(?:\d{1,2}|XR|XS|SE))/i);
    const normalized = baseIphone ? baseIphone[1] : label;
    if (normalized && !models.includes(normalized)) {
      models.push(normalized);
    }
  }
  return models;
}

function serviceMatchesDevice(srv: ServiceItem, selectedDevice: string): boolean {
  if (selectedDevice === 'Todos') return true;
  if (GENERIC_DEVICE_REGEX.test(srv.deviceModel.trim())) return true;
  const models = extractDeviceModelsFromService(srv.deviceModel);
  return (
    models.some((m) => m.toLowerCase() === selectedDevice.toLowerCase()) ||
    srv.deviceModel.toLowerCase().includes(selectedDevice.toLowerCase())
  );
}

function formatTwelveInstallments(price: number): string {
  const installment = price / 12;
  const isWhole = Math.abs(installment - Math.round(installment)) < 0.005;
  const formatted = installment.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  });
  return `12x de ${formatted}`;
}

function parseMinutesFromTime(label: string): number {
  const lower = label.toLowerCase();
  if (lower.includes('imediato')) return 0;
  let total = 0;
  const hMatch = lower.match(/(\d+)\s*h/);
  if (hMatch) total += Number(hMatch[1]) * 60;
  const mMatch = lower.match(/(\d+)\s*min/);
  if (mMatch) total += Number(mMatch[1]);
  return total;
}

function formatDurationMinutes(totalMinutes: number): string {
  if (totalMinutes <= 0) return '';
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
}

function getReadyTimeLabel(store: Store): string {
  if (!store.isOpen) {
    return `abre às ${store.hours.weekdaysStart}`;
  }
  const [closeH = 18, closeM = 0] = store.hours.weekdaysEnd.split(':').map(Number);
  const closeTotalMin = closeH * 60 + closeM;
  const now = new Date();
  const readyTotalMin = now.getHours() * 60 + now.getMinutes() + 60;
  if (readyTotalMin <= closeTotalMin) {
    const readyHour = Math.min(closeH, Math.ceil(readyTotalMin / 60));
    return `pronto hoje às ${readyHour}h`;
  }
  return `pronto amanhã a partir das ${store.hours.weekdaysStart}`;
}

function getComboDiscountPrice(price: number): number {
  if (price === 119) return 99;
  const discounted = Math.round((price * 0.84) / 5) * 5;
  return Math.max(1, discounted < price ? discounted : Math.max(1, price - 10));
}

function getStoreProfileTags(store: Store): string[] {
  const raw = store.categoryLabel.trim();
  if (/iphone/i.test(raw) && /assist[eê]ncia/i.test(raw) && /express/i.test(raw)) {
    return ['iPhone', 'Assistência técnica', 'Express'];
  }
  const tokens = raw
    .split(/[&·,|/]/)
    .map((t) => t.trim())
    .filter(Boolean)
    .flatMap((t) => {
      if (/^assist[eê]ncia\s+express$/i.test(t)) return ['Assistência técnica', 'Express'];
      if (/^assist[eê]ncia$/i.test(t)) return ['Assistência técnica'];
      return [t];
    });
  return Array.from(new Set(tokens)).slice(0, 3);
}

function formatDistanceKm(distanceKm: number): string {
  return `${distanceKm.toFixed(1).replace('.', ',')} km`;
}

function estimateTravelMinutes(distanceKm: number): string {
  const mins = Math.max(2, Math.round(distanceKm * 5));
  return `${mins} min`;
}

export function StoreDetailScreen({
  store,
  initialTab = 'servicos',
  onBack,
  onGoToBag,
  onRequireAuth,
}: {
  store: Store;
  initialTab?: 'servicos' | 'loja';
  onBack: () => void;
  onGoToBag: () => void;
  onRequireAuth?: (reason: string) => void;
}) {
  const {
    state,
    currentUser,
    toggleFavoriteStore,
    addToCart,
    removeFromCart,
    addProductToCart,
    getProductsForStoreLive,
  } = useKora();
  const [activeTab, setActiveTab] = useState<'servicos' | 'loja'>(initialTab);
  const [productCategory, setProductCategory] = useState<StoreProductCategory | 'Todos'>('Todos');
  const [selectedDevice, setSelectedDevice] = useState<string>('Todos');
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const [recentlyAddedProductId, setRecentlyAddedProductId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [verifiedTooltipOpen, setVerifiedTooltipOpen] = useState(false);

  const [routeMapOpen, setRouteMapOpen] = useState(false);
  const reviewsSectionRef = useRef<HTMLDivElement | null>(null);

  const activeServices = useMemo(
    () => state.services.filter((s) => s.storeId === store.id && s.active),
    [state.services, store.id]
  );

  const deviceChips = useMemo(() => {
    const set = new Set<string>();
    activeServices.forEach((srv) => {
      extractDeviceModelsFromService(srv.deviceModel).forEach((m) => set.add(m));
    });
    return Array.from(set);
  }, [activeServices]);

  const effectiveSelectedDevice =
    selectedDevice !== 'Todos' && !deviceChips.includes(selectedDevice)
      ? 'Todos'
      : selectedDevice;

  const filteredServices = useMemo(
    () => activeServices.filter((srv) => serviceMatchesDevice(srv, effectiveSelectedDevice)),
    [activeServices, effectiveSelectedDevice]
  );

  const repairServices = useMemo(
    () => filteredServices.filter((srv) => srv.category !== 'Acessórios'),
    [filteredServices]
  );
  const accessoryServices = useMemo(
    () => filteredServices.filter((srv) => srv.category === 'Acessórios'),
    [filteredServices]
  );
  const mainCatalogServices = repairServices.length > 0 ? repairServices : filteredServices;
  const upsellAccessory = repairServices.length > 0 ? accessoryServices[0] ?? null : null;

  const storeCartItems = useMemo(
    () => state.cart.filter((item) => item.storeId === store.id),
    [state.cart, store.id]
  );
  const storeCartTotal = useMemo(
    () => storeCartItems.reduce((acc, item) => acc + item.price, 0),
    [storeCartItems]
  );
  const storeCartDuration = useMemo(() => {
    const mins = storeCartItems.reduce(
      (acc, item) => acc + parseMinutesFromTime(item.estimatedTime),
      0
    );
    return formatDurationMinutes(mins);
  }, [storeCartItems]);

  const storeProducts = getProductsForStoreLive(store.id);
  const productCategories = Array.from(
    new Set(storeProducts.map((p) => p.category))
  ) as StoreProductCategory[];
  const filteredProducts =
    productCategory === 'Todos'
      ? storeProducts
      : storeProducts.filter((p) => p.category === productCategory);
  const storeReviews = state.reviews.filter((r) => r.storeId === store.id);
  const isFavorite = (currentUser?.favoriteStoreIds ?? []).includes(store.id);

  const storeWhatsAppUrl = buildWhatsAppUrl(
    store.whatsapp,
    `Olá ${store.name}! Vim pelo perfil da loja na ZUNET e tenho uma dúvida rápida.`
  );

  const getProductCategoryIcon = (cat: StoreProductCategory, size = 28) => {
    switch (cat) {
      case 'Celular':
        return <Smartphone size={size} strokeWidth={1.6} />;
      case 'Fone':
        return <Headphones size={size} strokeWidth={1.6} />;
      case 'Carregador':
        return <Zap size={size} strokeWidth={1.6} />;
      default:
        return <Package size={size} strokeWidth={1.6} />;
    }
  };

  const handleToggleServiceInBag = (srv: ServiceItem, priceOverride?: number) => {
    const existing = storeCartItems.find((item) => item.serviceId === srv.id);
    if (existing) {
      removeFromCart(existing.id);
      return;
    }
    const targetDevice =
      effectiveSelectedDevice !== 'Todos' ? effectiveSelectedDevice : srv.deviceModel;
    const itemToAdd =
      typeof priceOverride === 'number' ? { ...srv, price: priceOverride } : srv;
    addToCart(itemToAdd, targetDevice);
  };

  const handleAddProductToBag = (product: StoreProduct) => {
    addProductToCart(product);
    setRecentlyAddedProductId(product.id);
    setAddedToast(`${product.name} adicionado à sacola.`);
    setTimeout(() => {
      setRecentlyAddedProductId((prev) => (prev === product.id ? null : prev));
    }, 1200);
    setTimeout(() => setAddedToast(null), 2800);
  };

  const readyLabel = getReadyTimeLabel(store);
  const hasScreenRepair = repairServices.some((s) => s.category === 'Tela');
  const profileTags = useMemo(() => getStoreProfileTags(store), [store]);
  const totalReviewsCount = Math.max(store.reviewCount ?? 0, storeReviews.length);

  const handleScrollToReviews = () => {
    reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F6F6F6] font-['Inter',sans-serif] relative">
      <header className="bg-[#FFFFFF] px-3 zunet-header-safe-top pb-2.5 border-b border-[#E6E6E6] grid grid-cols-[44px_1fr_44px] items-center shrink-0">
        <button
          type="button"
          onClick={onBack}
          aria-label="Voltar"
          className="w-[44px] h-[44px] flex items-center justify-center rounded-full text-[#111111] hover:bg-[#F6F6F6] active:scale-95 transition-all"
        >
          <ChevronLeft size={22} strokeWidth={2.2} aria-hidden="true" />
        </button>
        <div className="text-[18px] font-semibold tracking-[-0.01em] text-[#111111] text-center truncate px-2">
          {store.name}
        </div>
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth?.('favoritar lojas');
              return;
            }
            toggleFavoriteStore(store.id);
          }}
          aria-label={isFavorite ? 'Remover loja dos favoritos' : 'Favoritar loja'}
          aria-pressed={isFavorite}
          className="w-[44px] h-[44px] flex items-center justify-center rounded-full hover:bg-[#F6F6F6] active:scale-95 transition-all"
        >
          <Heart
            size={21}
            strokeWidth={2}
            aria-hidden="true"
            className={isFavorite ? 'text-[#E11D48]' : 'text-[#444444]'}
            fill={isFavorite ? '#E11D48' : 'none'}
          />
        </button>
      </header>

      <div
        className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-10"
        onClick={() => {
          if (verifiedTooltipOpen) setVerifiedTooltipOpen(false);
        }}
      >
        <section
          aria-label={`Perfil da loja ${store.name}`}
          className="bg-[#FFFFFF] border border-[#E6E6E6] rounded-[20px] p-4"
        >
          {/* 1. Logo 64px azul (#2A45C4, raio 16) + Nome 21px bold + selo verificado com tooltip */}
          <div className="flex items-start gap-3.5">
            {store.logoUrl ? (
              <div className="w-16 h-16 rounded-[16px] bg-[#2A45C4] overflow-hidden shrink-0 flex items-center justify-center border border-[#E6E6E6]">
                <img
                  src={store.logoUrl}
                  alt={`Logo de ${store.name}`}
                  className="w-full h-full object-cover"
                />
              </div>
            ) : (
              <div
                aria-hidden="true"
                className="w-16 h-16 rounded-[16px] bg-[#2A45C4] text-[#FFFFFF] shrink-0 flex items-center justify-center shadow-[0_2px_8px_rgba(42,69,196,0.22)]"
              >
                <Smartphone size={28} strokeWidth={2} />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <div className="relative flex items-center gap-1.5 flex-wrap">
                <h1 className="text-[22px] font-bold text-[#111111] leading-tight tracking-[-0.01em]">
                  {store.name}
                </h1>
                {store.verified && (
                  <div className="relative inline-flex items-center">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setVerifiedTooltipOpen((prev) => !prev);
                      }}
                      aria-label="Loja verificada — tocar para saber mais"
                      aria-expanded={verifiedTooltipOpen}
                      aria-describedby={verifiedTooltipOpen ? 'verified-badge-tooltip' : undefined}
                      className="min-w-[28px] min-h-[28px] -m-1 inline-flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2A45C4]"
                    >
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2L14.8 3.9L18.2 3.8L19.4 7L22 9.2L21.3 12.5L22 15.8L19.4 18L18.2 21.2L14.8 21.1L12 23L9.2 21.1L5.8 21.2L4.6 18L2 15.8L2.7 12.5L2 9.2L4.6 7L5.8 3.8L9.2 3.9L12 2Z"
                          fill="#2A45C4"
                        />
                        <path
                          d="M8.5 12.4L10.8 14.7L15.6 9.8"
                          stroke="#FFFFFF"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </button>

                    {verifiedTooltipOpen && (
                      <div
                        id="verified-badge-tooltip"
                        role="tooltip"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 sm:left-0 top-full mt-2 w-[235px] rounded-xl bg-[#111111] text-[#FFFFFF] text-[13px] leading-relaxed p-3 shadow-lg z-30"
                      >
                        <div className="font-semibold text-[#FFFFFF] mb-0.5">
                          Loja verificada
                        </div>
                        <p className="text-[#E6E6E6]">
                          CNPJ/CPF, endereço físico e histórico de atendimento validados pela equipe ZUNET.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 2. Avaliação clicável -> lista de avaliações */}
              <button
                type="button"
                onClick={handleScrollToReviews}
                aria-label={`Ver ${totalReviewsCount} avaliações da loja`}
                className="mt-1 inline-flex items-center gap-1 text-[14px] text-[#444444] hover:underline underline-offset-2 text-left min-h-[28px]"
              >
                <Star
                  size={15}
                  className="text-[#EAB308] shrink-0"
                  fill="#EAB308"
                  aria-hidden="true"
                />
                <strong className="font-semibold text-[#111111] tabular-nums">
                  {store.rating ? store.rating.toFixed(1).replace('.', ',') : 'Novo'}
                </strong>
                <span>
                  · {totalReviewsCount}{' '}
                  {totalReviewsCount === 1 ? 'avaliação' : 'avaliações'}
                </span>
              </button>

              {/* 3. Tags em pílula cinza */}
              {profileTags.length > 0 && (
                <div className="mt-2 flex items-center flex-wrap gap-1.5">
                  {profileTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full bg-[#F0F0F0] text-[#333333] text-[13px] font-medium leading-none"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4. Endereço com ícone de pin vinho (#8E1F32) + distância e tempo em negrito */}
          <div className="mt-4 pt-3.5 border-t border-[#EFEFEF] flex items-start gap-2.5">
            <MapPin
              size={18}
              strokeWidth={2.2}
              className="text-[#8E1F32] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-[14px] text-[#333333] leading-snug">
                {store.address}
              </p>
              <p className="text-[14px] font-semibold text-[#111111] mt-0.5 tabular-nums">
                {formatDistanceKm(store.distanceKm)} · {estimateTravelMinutes(store.distanceKm)}
              </p>
            </div>
          </div>

          {/* 5. Horário em seção expansível (<details>/<summary>) + 6. Pílula Entrega grátis em 2 colunas */}
          <div className="mt-3.5 relative">
            <details className="group w-full">
              <summary
                className={`list-none [&::-webkit-details-marker]:hidden cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#111111]/30 rounded-full ${
 store.freeDelivery ? 'w-[calc(50%-5px)]' : 'inline-flex'
 }`}
              >
                <span
                  className={`w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
 store.isOpen
 ? 'bg-[#DFF3E7] text-[#0B5A31]'
 : 'bg-[#F0F0F0] text-[#333333]'
 }`}
                >
                  <span>
                    {store.isOpen ? 'Aberta agora' : 'Fechada agora'}
                  </span>
                  <ChevronDown
                    size={15}
                    strokeWidth={2.3}
                    aria-hidden="true"
                    className="transition-transform duration-200 group-open:rotate-180 shrink-0"
                  />
                </span>
              </summary>

              <dl className="mt-2.5 w-full rounded-xl bg-[#F6F6F6] border border-[#E6E6E6] px-3.5 py-2.5 space-y-1.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#444444]">Segunda a sexta</dt>
                  <dd className="font-semibold text-[#111111] tabular-nums">
                    {store.hours.weekdaysStart}–{store.hours.weekdaysEnd}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#444444]">Sábado</dt>
                  <dd className="font-semibold text-[#111111] tabular-nums">
                    {store.hours.saturdayStart}–{store.hours.saturdayEnd}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#444444]">Domingo</dt>
                  <dd className="font-semibold text-[#444444]">Fechado</dd>
                </div>
              </dl>
            </details>

            {store.freeDelivery && (
              <span className="absolute top-0 right-0 w-[calc(50%-5px)] min-h-[38px] inline-flex items-center justify-center px-3 py-1.5 rounded-full bg-[#FBEAEC] text-[#8E1F32] text-[13px] font-semibold leading-none">
                Entrega grátis
              </span>
            )}
          </div>

          {/* 7. Dois botões lado a lado (altura 52px, raio 14px): Traçar rota + WhatsApp */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setRouteMapOpen((prev) => !prev)}
              aria-expanded={routeMapOpen}
              aria-controls="zunet-internal-route-map"
              className={`h-[52px] px-3 rounded-[14px] border text-[15px] font-medium flex items-center justify-center gap-2 whitespace-nowrap transition-colors active:scale-[0.98] ${
 routeMapOpen
 ? 'border-[#8E1F32] bg-[#FBEAEC]/60 text-[#111111]'
 : 'border-[#D4D4D4] bg-[#FFFFFF] hover:bg-[#F6F6F6] text-[#111111]'
 }`}
            >
              <MapPin
                size={18}
                strokeWidth={2.2}
                className="text-[#8E1F32] shrink-0"
                aria-hidden="true"
              />
              <span>Traçar rota</span>
            </button>

            <a
              href={storeWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`h-[52px] px-3 rounded-[14px] text-[15px] font-medium flex items-center justify-center gap-2 whitespace-nowrap transition-colors active:scale-[0.98] ${
 store.isOpen
 ? 'bg-[#0E7A3E] hover:bg-[#0B6432] text-[#FFFFFF]'
 : 'border-2 border-[#0E7A3E] bg-[#FFFFFF] hover:bg-[#DFF3E7]/40 text-[#0E7A3E]'
 }`}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.32-1.66a11.88 11.88 0 0 0 5.74 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.79h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.87 9.87 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.88-9.89 9.88Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"
                  fill="currentColor"
                />
              </svg>
              <span>WhatsApp</span>
            </a>
          </div>

          {routeMapOpen && (
            <InternalRouteMap
              onClose={() => setRouteMapOpen(false)}
              destinationName={store.name}
              destinationAddress={store.address}
              destinationCity={store.city}
            />
          )}
        </section>

        {/* Abas: Serviços e catálogo | Loja */}
        <div className="mt-5 mb-2">
          <div className="flex items-center bg-[#EFEFF1] p-1 rounded-xl border border-[#E4E4E7]">
            <button
              type="button"
              onClick={() => setActiveTab('servicos')}
              className={`flex-1 h-[38px] px-2 rounded-lg text-[14px] whitespace-nowrap transition-all flex items-center justify-center gap-1.5 ${
 activeTab === 'servicos'
 ? 'bg-[#FFFFFF] text-[#111111] font-medium border border-[#E4E4E7] shadow-xs'
 : 'text-[#555555] font-medium hover:text-[#111111]'
 }`}
            >
              <span>Serviços e catálogo</span>
              <span
                className={`text-[13px] px-1.5 py-0.5 rounded-full tabular-nums ${
 activeTab === 'servicos'
 ? 'bg-[#FBEDEE] text-[#9B2F36] font-semibold'
 : 'bg-[#E4E4E7]/80 text-[#555555]'
 }`}
              >
                {activeServices.length}
              </span>
            </button>
            <div className="w-px h-4 bg-[#E4E4E7] mx-0.5 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setActiveTab('loja')}
              className={`flex-1 h-[38px] px-2 rounded-lg text-[14px] whitespace-nowrap transition-all flex items-center justify-center gap-1.5 ${
 activeTab === 'loja'
 ? 'bg-[#FFFFFF] text-[#111111] font-medium border border-[#E4E4E7] shadow-xs'
 : 'text-[#555555] font-medium hover:text-[#111111]'
 }`}
            >
              <span>Loja</span>
              <span
                className={`text-[13px] px-1.5 py-0.5 rounded-full tabular-nums ${
 activeTab === 'loja'
 ? 'bg-[#FBEDEE] text-[#9B2F36] font-semibold'
 : 'bg-[#E4E4E7]/80 text-[#555555]'
 }`}
              >
                {storeProducts.length}
              </span>
            </button>
          </div>

          {activeTab === 'servicos' ? (
            <div className="pt-4 pb-1">
              <h2 className="text-[22px] font-semibold tracking-[-0.02em] text-[#111111] leading-tight">
                Serviços e catálogo
              </h2>
              {deviceChips.length > 0 && (
                <p className="text-[14px] text-[#555555] mt-0.5">
                  Qual é o seu aparelho?
                </p>
              )}

              {deviceChips.length > 0 && (
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-2.5 -mx-4 px-4">
                  {(['Todos', ...deviceChips] as string[]).map((device) => {
                    const isSelected = effectiveSelectedDevice === device;
                    return (
                      <button
                        key={device}
                        type="button"
                        onClick={() => setSelectedDevice(device)}
                        className={`shrink-0 rounded-full px-4 py-2.5 text-[14px] font-medium transition-colors active:scale-[0.98] ${
 isSelected
 ? 'bg-[#9B2F36] text-[#FFFFFF] border border-[#9B2F36]'
 : 'bg-[#FFFFFF] text-[#222222] border border-[#D5D5D8] hover:border-[#9B2F36]/40'
 }`}
                      >
                        {device}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="pt-1 pb-1.5 text-[14px] text-[#555555]">
                {filteredServices.length}{' '}
                {filteredServices.length === 1 ? 'serviço' : 'serviços'}
                {effectiveSelectedDevice !== 'Todos'
                  ? ` para o ${effectiveSelectedDevice}`
                  : ''}{' '}
                · {readyLabel}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2 mt-3 mb-1">
              <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[#09090B]">
                Produtos da loja
              </h2>
              <span className="text-[13px] font-semibold text-[#52525B] tabular-nums">
                {filteredProducts.length}{' '}
                {filteredProducts.length === 1 ? 'item' : 'itens'} · WhatsApp
              </span>
            </div>
          )}
        </div>

        {activeTab === 'servicos' ? (
          activeServices.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag size={22} />}
              title="Nenhum serviço disponível"
              description="Esta loja ainda não publicou serviços ativos no catálogo."
            />
          ) : (
            <div className="flex flex-col gap-3.5 pt-1">
              {mainCatalogServices.map((srv) => {
                const isInBag = storeCartItems.some((item) => item.serviceId === srv.id);
                const showsStartingFrom =
                  srv.deviceModel.split('/').length >= 3 ||
                  GENERIC_DEVICE_REGEX.test(srv.deviceModel.trim());

                return (
                  <div
                    key={srv.id}
                    className="bg-[#FFFFFF] rounded-[20px] p-[18px] flex flex-col gap-2.5 shadow-[0_1px_4px_rgba(0,0,0,0.08)]"
                  >
                    <div>
                      <h3 className="text-[18px] font-semibold text-[#111111] leading-snug">
                        {srv.name}
                      </h3>
                      <p className="text-[14px] text-[#555555] mt-1 leading-snug">
                        {srv.deviceModel}
                      </p>
                    </div>

                    <div className="flex items-center flex-wrap gap-2">
                      <span className="inline-flex items-center gap-[5px] bg-[#EFEFF1] text-[#222222] rounded-full px-2.5 py-[5px] text-[13px] font-medium">
                        <Clock size={14} strokeWidth={2} className="shrink-0" />
                        <span>{srv.estimatedTime}</span>
                      </span>
                      <span className="inline-flex items-center gap-[5px] bg-[#E3F3E8] text-[#17623A] rounded-full px-2.5 py-[5px] text-[13px] font-semibold">
                        <Shield size={14} strokeWidth={2} className="shrink-0" />
                        <span>{srv.warrantyDays} dias</span>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 mt-1">
                      <div>
                        {showsStartingFrom && (
                          <div className="text-[13px] text-[#555555] leading-tight">
                            a partir de
                          </div>
                        )}
                        <div className="text-[22px] font-semibold text-[#111111] leading-tight tabular-nums">
                          {formatBRL(srv.price)}
                        </div>
                        <div className="text-[13px] text-[#555555] leading-tight mt-0.5 tabular-nums">
                          {formatTwelveInstallments(srv.price)}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleServiceInBag(srv)}
                        className={`min-h-[44px] px-[22px] rounded-full text-[15px] font-medium transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5 shrink-0 ${
 isInBag
 ? 'bg-[#E3F3E8] text-[#17623A]'
 : 'bg-[#9B2F36] hover:bg-[#82252B] text-[#FFFFFF]'
 }`}
                      >
                        {isInBag ? (
                          <>
                            <Check size={16} strokeWidth={2.5} />
                            <span>Adicionado</span>
                          </>
                        ) : (
                          'Adicionar'
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}

              {upsellAccessory && (() => {
                const comboPrice = getComboDiscountPrice(upsellAccessory.price);
                const isIncluded = storeCartItems.some(
                  (item) => item.serviceId === upsellAccessory.id
                );
                return (
                  <div className="bg-[#FBEDEE] rounded-[16px] p-[14px] flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[#111111] leading-snug">
                        Leve junto: {upsellAccessory.name}
                      </div>
                      <div className="text-[13px] text-[#555555] mt-0.5 leading-snug">
                        <s>{formatBRL(upsellAccessory.price)}</s> por{' '}
                        <strong className="text-[#7E2128] font-semibold">
                          {formatBRL(comboPrice)}
                        </strong>{' '}
                        {hasScreenRepair ? 'com a troca de tela' : 'junto com o reparo'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleServiceInBag(upsellAccessory, comboPrice)}
                      className={`shrink-0 min-h-[44px] px-4 rounded-full text-[14px] font-medium transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1 ${
 isIncluded
 ? 'bg-[#9B2F36] text-[#FFFFFF] border-2 border-[#9B2F36]'
 : 'bg-[#FFFFFF] text-[#9B2F36] border-2 border-[#9B2F36] hover:bg-[#FDF2F3]'
 }`}
                    >
                      {isIncluded ? (
                        <>
                          <Check size={15} strokeWidth={2.5} />
                          <span>Incluído</span>
                        </>
                      ) : (
                        'Incluir'
                      )}
                    </button>
                  </div>
                );
              })()}
            </div>
          )
        ) : (
          <div>
            {productCategories.length > 1 && (
              <div className="flex items-center justify-center flex-wrap gap-2 mb-3.5">
                {(['Todos', ...productCategories] as const).map((cat) => {
                  const active = productCategory === cat;
                  const chipIcon =
                    cat === 'Todos' ? (
                      <Layers size={14} strokeWidth={2.2} className="shrink-0" />
                    ) : (
                      getProductCategoryIcon(cat, 14)
                    );
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setProductCategory(cat)}
                      className={`h-[36px] px-3.5 rounded-full text-[14px] font-medium whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-all active:scale-95 ${
 active
 ? 'bg-[#09090B] text-[#FFFFFF] border border-[#09090B] shadow-[0_2px_6px_rgba(9,9,11,0.16)]'
 : 'bg-[#FFFFFF] text-[#09090B] border border-[#E4E4E7] hover:border-[#D4D4D8]'
 }`}
                    >
                      <span
                        className={
                          active ? 'text-[#FFFFFF]' : 'text-[#52525B]'
                        }
                      >
                        {chipIcon}
                      </span>
                      <span>{cat}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {filteredProducts.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag size={20} />}
                title="Nenhum produto nesta categoria"
                description="Esta loja não possui itens cadastrados nesta categoria no momento."
                action={
                  <button
                    type="button"
                    onClick={() => setProductCategory('Todos')}
                    className="w-full h-[42px] rounded-xl bg-[#09090B] text-[#FFFFFF] text-[14px] font-medium"
                  >
                    Ver todos os produtos
                  </button>
                }
              />
            ) : (
            <div className="grid grid-cols-2 gap-3">
              {filteredProducts.map((prod) => {
                const whatsappBuyUrl = buildWhatsAppUrl(
                  store.whatsapp,
                  `Olá ${store.name}! Gostaria de pedir: ${prod.name} (${prod.condition}) por ${formatBRL(prod.price)} na ZUNET.`
                );
                const showPhoto = Boolean(prod.imageUrl) && !failedImages[prod.id];
                const shortWarranty =
                  prod.shortWarranty ?? formatShortWarranty(prod.warrantyLabel);
                const justAdded = recentlyAddedProductId === prod.id;

                return (
                  <div
                    key={prod.id}
                    className="bg-[#FFFFFF] rounded-2xl p-2.5 border border-[#E4E4E7] shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      {/* Área de destaque da imagem (altura 96px, fundo #F8F8F9, rounded-xl) */}
                      <div className="relative h-[96px] w-full rounded-xl bg-[#F8F8F9] overflow-hidden flex items-center justify-center mb-2.5">
                        {showPhoto ? (
                          <img
                            src={prod.imageUrl}
                            alt={prod.name}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedImages((prev) => ({ ...prev, [prod.id]: true }))
                            }
                            className="w-full h-full object-contain p-1.5 mix-blend-multiply select-none"
                          />
                        ) : (
                          <span className="text-[#52525B] flex items-center justify-center">
                            {getProductCategoryIcon(prod.category, 30)}
                          </span>
                        )}

                        <span
                          className={`absolute top-1.5 right-1.5 text-[13px] px-2 py-0.5 rounded-full font-semibold whitespace-nowrap shadow-xs ${
 prod.condition === 'Seminovo'
 ? 'bg-[#FFFFFF] text-[#09090B] border border-[#E4E4E7]'
 : 'bg-[#09090B] text-[#FFFFFF]'
 }`}
                        >
                          {prod.condition}
                        </span>
                      </div>

                      <h3 className="font-semibold text-[#09090B] text-[16px] leading-tight">
                        {prod.name}
                      </h3>

                      {prod.condition === 'Seminovo' && prod.batteryHealth ? (
                        <p className="text-[13px] text-[#52525B] mt-1 flex items-center gap-1 flex-wrap leading-snug">
                          <span>{prod.specs || prod.description}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center font-semibold text-[#09090B] tabular-nums">
                            🔋 {prod.batteryHealth}%
                          </span>
                        </p>
                      ) : (
                        <p className="text-[13px] text-[#52525B] mt-1 leading-snug line-clamp-2">
                          {prod.specs || prod.description}
                        </p>
                      )}

                      <p className="text-[13px] text-[#52525B] mt-1.5 truncate">
                        {typeof prod.stockQuantity === 'number' && prod.stockQuantity <= 2
                          ? `Últimas ${prod.stockQuantity} un. • ${shortWarranty}`
                          : `Pronta entrega • ${shortWarranty}`}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[#F4F4F5] flex flex-col">
                      <span className="font-semibold text-[#09090B] text-[16px] leading-tight tabular-nums">
                        {formatBRL(prod.price)}
                      </span>
                      <span className="text-[13px] text-[#52525B] leading-tight mt-0.5 tabular-nums truncate">
                        {formatInstallment(prod.price)}
                      </span>

                      <div className="mt-2.5 flex items-center gap-1.5">
                        <a
                          href={whatsappBuyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 h-[36px] bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-medium px-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            className="shrink-0"
                            aria-hidden="true"
                          >
                            <path
                              d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.32-1.66a11.88 11.88 0 0 0 5.74 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.79h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.87 9.87 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.88-9.89 9.88Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"
                              fill="currentColor"
                            />
                          </svg>
                          <span>Pedir</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleAddProductToBag(prod)}
                          aria-label={`Adicionar ${prod.name} à sacola`}
                          title="Adicionar à sacola"
                          className="w-[36px] h-[36px] shrink-0 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F8F8F9] hover:border-[#09090B]/30 active:scale-[0.96] text-[#09090B] flex items-center justify-center transition-all"
                        >
                          {justAdded ? (
                            <Check size={16} strokeWidth={2.5} className="text-[#A62632]" />
                          ) : (
                            <Plus size={16} strokeWidth={2.3} />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

        <div ref={reviewsSectionRef} id="store-reviews-section" className="mt-6 mb-2.5 scroll-mt-4">
          <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[#111111]">
            Avaliações ({totalReviewsCount})
          </h2>
        </div>

        {storeReviews.length === 0 ? (
          <EmptyState
            icon={<Star size={20} />}
            title="Nenhuma avaliação ainda"
            description="As avaliações aparecem após os clientes receberem seus pedidos."
          />
        ) : (
          <div className="space-y-2.5">
            {storeReviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-semibold text-[#09090B]">{rev.clientName}</span>
                  <span className="text-[13px] font-semibold text-[#A62632] tabular-nums inline-flex items-center gap-1">
                    <Star size={13} fill="#A62632" className="text-[#A62632]" />
                    {rev.rating.toFixed(1).replace('.', ',')}
                  </span>
                </div>
                {rev.aspects.length > 0 && (
                  <div className="text-[13px] text-[#52525B] mt-1">
                    {rev.aspects.join(' · ')}
                  </div>
                )}
                {rev.comment && (
                  <p className="text-[13px] text-[#09090B] mt-1.5 leading-relaxed">
                    {rev.comment}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {storeCartItems.length > 0 ? (
        <div className="shrink-0 bg-[#FFFFFF] shadow-[0_-2px_10px_rgba(0,0,0,0.10)] px-4 pt-3.5 pb-[max(20px,env(safe-area-inset-bottom))] flex items-center justify-between gap-3 z-20">
          <div className="min-w-0">
            <div className="text-[13px] text-[#555555] leading-snug truncate">
              {storeCartItems.length}{' '}
              {storeCartItems.length === 1 ? 'serviço' : 'serviços'}
              {storeCartDuration ? ` · ${storeCartDuration}` : ''}
            </div>
            <div className="text-[22px] font-semibold text-[#111111] leading-tight tabular-nums">
              {formatBRL(storeCartTotal)}
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToBag}
            className="min-h-[48px] px-[26px] rounded-full bg-[#9B2F36] hover:bg-[#82252B] active:scale-[0.98] text-[#FFFFFF] text-[16px] font-medium transition-all shrink-0"
          >
            Agendar
          </button>
        </div>
      ) : (
        addedToast && (
          <div className="fixed sm:absolute bottom-[calc(16px+env(safe-area-inset-bottom))] left-4 right-4 bg-[#09090B] text-[#FFFFFF] rounded-2xl px-4 py-3 flex items-center justify-between shadow-lg z-30">
            <span className="text-[13px] font-semibold">{addedToast}</span>
            <button
              type="button"
              onClick={onGoToBag}
              className="px-3 py-1.5 rounded-full bg-[#9B2F36] text-[#FFFFFF] text-[14px] font-medium shrink-0"
            >
              Ver sacola
            </button>
          </div>
        )
      )}
    </div>
  );
}

/* ========================= 2. TRACK ORDER ========================= */

export function TrackOrderScreen({
  order,
  onBack,
  onOpenReview,
}: {
  order: Order;
  onBack: () => void;
  onOpenReview: (orderId: string) => void;
}) {
  const { state } = useKora();
  const store = state.stores.find((s) => s.id === order.storeId);

  const currentIdx = ORDER_STEPS.indexOf(order.status);
  const whatsappUrl = buildWhatsAppUrl(
    store?.whatsapp ?? '5599991245501',
    `Olá ${order.storeName}, estou acompanhando meu pedido #${order.code} (${order.serviceName}) pela ZUNET.`
  );

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden bg-white zunet-safe-top relative">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-28 bg-[#F8F8F9]">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-semibold tracking-[-0.02em] text-[#09090B]">
            Acompanhar pedido
          </div>
        </div>

        {/* Cartão de status escuro */}
        <div className="mt-3 bg-[#09090B] text-[#FFFFFF] rounded-2xl p-4">
          <div className="text-[13px] text-[#FFFFFF]/75 font-semibold tabular-nums">
            Pedido #{order.code}
          </div>
          <div className="text-[22px] font-semibold tracking-[-0.02em] mt-0.5 leading-snug">
            {ORDER_HERO_TITLE[order.status]}
          </div>
          <div className="text-[13px] text-[#FFFFFF]/85 mt-1">
            {order.status === 'pronto'
              ? order.deliveryMode === 'retirada'
                ? `Retire em: ${store?.address ?? 'Balsas - MA'}`
                : 'Pronto para sair para entrega'
              : order.status === 'cancelado'
              ? 'Entre em contato com a loja se precisar de ajuda.'
              : `Previsão: ${order.estimatedDeliveryLabel}`}
          </div>
        </div>

        {/* Linha do tempo */}
        {order.status === 'cancelado' ? (
          <div className="mt-3 bg-[#FDF2F3] border border-[#A62632]/25 rounded-2xl p-4 text-[13px] text-[#A62632] font-medium">
            Este pedido foi cancelado. Caso tenha dúvidas, fale com a loja pelo WhatsApp abaixo.
          </div>
        ) : (
          <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4">
            {ORDER_STEPS.map((stepStatus, idx) => {
              const isDone = idx < currentIdx || order.status === 'entregue';
              const isCurrent = idx === currentIdx && order.status !== 'entregue';
              const isLast = idx === ORDER_STEPS.length - 1;
              const event = order.statusHistory.find((h) => h.status === stepStatus);

              return (
                <div
                  key={stepStatus}
                  className="relative flex items-center gap-3 h-[38px]"
                >
                  <div
                    className={`w-[14px] h-[14px] rounded-full shrink-0 z-10 box-border ${
 isDone
 ? 'bg-[#A62632]'
 : isCurrent
 ? 'bg-[#FFFFFF] border-4 border-[#A62632]'
 : 'bg-[#E4E4E7]'
 }`}
                  />
                  {!isLast && (
                    <div
                      className={`absolute left-[6px] top-[24px] w-[2px] h-[24px] ${
 idx < currentIdx ? 'bg-[#A62632]' : 'bg-[#E4E4E7]'
 }`}
                    />
                  )}
                  <div
                    className={`flex-1 text-[14px] ${
 isCurrent
 ? 'font-semibold text-[#09090B]'
 : isDone
 ? 'font-semibold text-[#09090B]'
 : 'font-semibold text-[#52525B]'
 }`}
                  >
                    {ORDER_TIMELINE_LABEL[stepStatus as Exclude<OrderStatus, 'cancelado'>]}
                  </div>
                  <div className="text-[13px] text-[#52525B] tabular-nums">
                    {isCurrent ? 'Agora' : event?.timestamp ?? ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Dados da loja */}
        <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex gap-3 items-center">
          {store ? (
            <StoreAvatar store={store} size="md" />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#09090B] text-[#FFFFFF] flex items-center justify-center font-semibold">
              ZN
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-semibold text-[#09090B] truncate">
              {order.storeName}
            </div>
            <div className="text-[13px] text-[#52525B] mt-0.5">
              {order.serviceName} · {order.warrantyDays} dias de garantia
            </div>
            {store && (
              <div className="text-[13px] text-[#52525B] mt-0.5 truncate">
                {store.address}
              </div>
            )}
          </div>
        </div>

        {/* Resumo do pedido */}
        <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 text-[14px] space-y-2">
          <div className="flex justify-between">
            <span className="text-[#52525B]">Aparelho</span>
            <strong className="text-[#09090B]">{order.deviceModel}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#52525B]">Modalidade</span>
            <strong className="text-[#09090B]">
              {order.deliveryMode === 'retirada' ? 'Retirada na loja' : 'Entrega'}
            </strong>
          </div>
          {order.quoteNote && (
            <div className="pt-1 text-[13px] text-[#09090B] bg-[#F8F8F9] border border-[#E4E4E7] rounded-xl p-2.5">
              <span className="text-[13px] font-semibold text-[#52525B] block">
                Orçamento da loja
              </span>
              {order.quoteNote}
            </div>
          )}
          <div className="flex justify-between pt-2.5 border-t border-[#E4E4E7] text-[15px]">
            <span className="font-semibold text-[#09090B]">Total</span>
            <strong className="tabular-nums text-[#09090B]">
              {order.total > 0 ? formatBRL(order.total) : 'Sob orçamento'}
            </strong>
          </div>
        </div>

        {order.status === 'entregue' && !order.reviewed && (
          <button
            type="button"
            onClick={() => onOpenReview(order.id)}
            className="mt-3 w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-medium transition-colors"
          >
            Avaliar serviço
          </button>
        )}
      </div>

      {/* Rodapé WhatsApp */}
      <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-[#FFFFFF] border-t border-[#E4E4E7]">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-[48px] rounded-xl bg-[#09090B] hover:bg-[#09090B]/90 text-[#FFFFFF] text-[15px] font-medium flex items-center justify-center transition-colors"
        >
          Falar com a loja no WhatsApp
        </a>
      </div>
    </div>
  );
}

/* ========================= 3. REVIEW ORDER ========================= */

const ASPECT_OPTIONS: ReviewAspect[] = [
  'Atendimento',
  'Prazo',
  'Qualidade do reparo',
  'Preço',
];

export function ReviewOrderScreen({
  order,
  onBack,
  onSubmitted,
}: {
  order: Order;
  onBack: () => void;
  onSubmitted: () => void;
}) {
  const { state, submitReview } = useKora();
  const store = state.stores.find((s) => s.id === order.storeId);

  const [rating, setRating] = useState(5);
  const [aspects, setAspects] = useState<ReviewAspect[]>([
    'Atendimento',
    'Qualidade do reparo',
  ]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const toggleAspect = (aspect: ReviewAspect) => {
    setAspects((prev) =>
      prev.includes(aspect) ? prev.filter((a) => a !== aspect) : [...prev, aspect]
    );
  };

  const handleSubmit = () => {
    setError(null);
    const res = submitReview({
      orderId: order.id,
      rating,
      aspects,
      comment,
    });
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível enviar a avaliação.');
      return;
    }
    onSubmitted();
  };

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden bg-white zunet-safe-top relative">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-28 bg-[#F8F8F9]">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-semibold tracking-[-0.02em] text-[#09090B]">
            Avaliar serviço
          </div>
        </div>

        <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex gap-3 items-center">
          {store && <StoreAvatar store={store} size="md" />}
          <div>
            <div className="text-[15px] font-semibold text-[#09090B]">{order.storeName}</div>
            <div className="text-[13px] text-[#52525B] mt-0.5">
              {order.serviceName} · Pedido #{order.code}
            </div>
          </div>
        </div>

        <h1 className="text-[22px] font-bold tracking-[-0.02em] text-center text-[#09090B] mt-7">
          Como foi sua experiência?
        </h1>

        <div className="flex justify-center mt-3">
          {[1, 2, 3, 4, 5].map((starVal) => {
            const filled = starVal <= rating;
            return (
              <button
                key={starVal}
                type="button"
                aria-label={`${starVal} estrelas`}
                onClick={() => setRating(starVal)}
                className="w-[48px] h-[48px] flex items-center justify-center"
              >
                <Star
                  size={32}
                  strokeWidth={1.7}
                  color={filled ? '#A62632' : '#E4E4E7'}
                  fill={filled ? '#A62632' : 'none'}
                />
              </button>
            );
          })}
        </div>

        <div className="text-[13px] font-semibold text-[#09090B] mt-6">O que mais pesou?</div>
        <div className="flex gap-2 flex-wrap mt-2">
          {ASPECT_OPTIONS.map((item) => {
            const active = aspects.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleAspect(item)}
                className={`h-[40px] px-4 rounded-full text-[14px] font-medium transition-colors ${
 active
 ? 'bg-[#09090B] text-[#FFFFFF]'
 : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B]'
 }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        <label className="block mt-5">
          <span className="text-[13px] font-semibold text-[#09090B]">Comentário (opcional)</span>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Conte como foi"
            className="block w-full mt-1.5 p-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[15px] text-[#09090B] outline-none focus:border-[#A62632] resize-none"
          />
        </label>

        {error && (
          <div className="mt-3 rounded-xl bg-[#FDF2F3] border border-[#A62632]/25 px-3.5 py-2.5 text-[13px] text-[#A62632] font-medium">
            {error}
          </div>
        )}
      </div>

      <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-[#FFFFFF] border-t border-[#E4E4E7]">
        <button
          type="button"
          onClick={handleSubmit}
          className="w-full h-[50px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-medium transition-colors"
        >
          Enviar avaliação
        </button>
      </div>
    </div>
  );
}

/* ========================= 4. NOTIFICATIONS ========================= */

export { NotificationsScreen } from './NotificationsScreen';

/* ========================= 5. PROFILE SUBPAGES ========================= */

export type ProfileSubView =
  | 'edit'
  | 'addresses'
  | 'payments'
  | 'favorites'
  | 'warranties'
  | 'help'
  | 'terms';

export function ProfileSubScreen({
  view,
  onBack,
  onOpenStore,
}: {
  view: ProfileSubView;
  onBack: () => void;
  onOpenStore: (storeId: string) => void;
}) {
  const {
    state,
    currentUser,
    clientAvatarUrl,
    updateClientAvatar,
    updateClientProfile,
    addClientAddress,
    removeClientAddress,
    toggleFavoriteStore,
    createSupportTicket,
  } = useKora();

  const [editName, setEditName] = useState(currentUser?.name ?? '');
  const [editPhone, setEditPhone] = useState(formatPhoneBR(currentUser?.phone ?? ''));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const [addrLabel, setAddrLabel] = useState('Casa');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNeighborhood, setAddrNeighborhood] = useState('');
  const [addrError, setAddrError] = useState<string | null>(null);

  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSent, setTicketSent] = useState(false);

  const titles: Record<ProfileSubView, string> = {
    edit: 'Editar dados',
    addresses: 'Endereços',
    payments: 'Formas de pagamento',
    favorites: 'Lojas favoritas',
    warranties: 'Garantias',
    help: 'Ajuda e suporte',
    terms: 'Termos e privacidade',
  };

  const favoriteStores = state.stores.filter(
    (s) =>
      s.status === 'ativa' &&
      (currentUser?.favoriteStoreIds ?? []).includes(s.id)
  );

  const warrantyOrders = state.orders.filter(
    (o) => o.clientId === currentUser?.id && o.status === 'entregue'
  );

  return (
    <div className="flex-1 min-h-0 h-full flex flex-col overflow-hidden bg-white zunet-safe-top">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3 pb-8 bg-[#F8F8F9]">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-semibold tracking-[-0.02em] text-[#09090B]">
            {titles[view]}
          </div>
        </div>

        {view === 'edit' && (
          <div className="mt-4 space-y-3">
            <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex items-center gap-3.5">
              <div className="w-[56px] h-[56px] rounded-[17px] bg-[#09090B] text-[#FFFFFF] flex items-center justify-center text-[18px] font-semibold shrink-0 overflow-hidden">
                {clientAvatarUrl ? (
                  <img
                    src={clientAvatarUrl}
                    alt={`Foto de ${currentUser?.name ?? 'perfil'}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  getInitials(editName || currentUser?.name || 'Cliente')
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-semibold text-[#09090B]">Foto de perfil</div>
                <div className="text-[12px] text-[#52525B] mt-0.5">
                  Aparece no seu perfil e na tela inicial
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  <label className="h-[34px] px-3 rounded-xl bg-[#09090B] text-[#FFFFFF] text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer">
                    <Camera size={14} />
                    <span>{clientAvatarUrl ? 'Trocar foto' : 'Adicionar foto'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setPhotoError(null);
                        try {
                          const dataUrl = await processProfilePhotoFile(file);
                          updateClientAvatar(dataUrl);
                          setSavedMsg('Foto de perfil atualizada!');
                        } catch (err) {
                          setPhotoError(
                            err instanceof Error
                              ? err.message
                              : 'Não foi possível carregar a foto.'
                          );
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                  {clientAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        updateClientAvatar(undefined);
                        setSavedMsg('Foto de perfil removida.');
                      }}
                      className="h-[34px] px-3 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#52525B] text-[13px] font-medium inline-flex items-center gap-1"
                    >
                      <Trash2 size={13} />
                      <span>Remover</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
            {photoError && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[13px] font-medium text-[#991B1B]">
                {photoError}
              </div>
            )}
            <label className="block">
              <span className="text-[13px] font-semibold text-[#09090B]">Nome</span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[15px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-[#09090B]">Celular / WhatsApp</span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={15}
                value={editPhone}
                onChange={(e) => setEditPhone(formatPhoneBR(e.target.value))}
                placeholder="(99) 99999-9999"
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[15px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold text-[#09090B]">E-mail</span>
              <input
                type="email"
                value={currentUser?.email ?? ''}
                disabled
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F4F4F5] text-[15px] text-[#52525B]"
              />
            </label>
            {savedMsg && (
              <div className="rounded-xl bg-[#FDF2F3] border border-[#A62632]/25 px-3.5 py-2.5 text-[13px] font-semibold text-[#A62632]">
                {savedMsg}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (!editName.trim()) return;
                updateClientProfile({ name: editName, phone: editPhone });
                setSavedMsg('Dados atualizados com sucesso.');
              }}
              className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-medium transition-colors"
            >
              Salvar alterações
            </button>
          </div>
        )}

        {view === 'addresses' && (
          <div className="mt-4 space-y-3">
            {(currentUser?.addresses ?? []).length === 0 ? (
              <EmptyState
                icon={<MapPin size={20} />}
                title="Nenhum endereço cadastrado"
                description="Adicione um endereço para facilitar suas entregas."
              />
            ) : (
              (currentUser?.addresses ?? []).map((addr) => (
                <div
                  key={addr.id}
                  className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[14px] font-semibold text-[#09090B]">{addr.label}</div>
                    <div className="text-[13px] text-[#52525B] mt-0.5">
                      {addr.street} · {addr.neighborhood} · {addr.city}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Remover endereço"
                    onClick={() => removeClientAddress(addr.id)}
                    className="w-[44px] h-[44px] flex items-center justify-center text-[#52525B] hover:text-[#A62632]"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))
            )}

            <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 space-y-3 mt-4">
              <div className="text-[14px] font-semibold text-[#09090B]">Adicionar endereço</div>
              <input
                type="text"
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Apelido (ex.: Casa, Trabalho)"
                className="w-full h-[46px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
              <input
                type="text"
                value={addrStreet}
                onChange={(e) => setAddrStreet(e.target.value)}
                placeholder="Rua e número"
                className="w-full h-[46px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
              <input
                type="text"
                required
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={addrNeighborhood}
                onChange={(e) => {
                  setAddrNeighborhood(e.target.value);
                  setAddrError(null);
                }}
                placeholder="Digite o bairro"
                className="w-full h-[46px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
              {addrError && (
                <p className="text-[13px] font-medium text-[#A8203A]">{addrError}</p>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!addrStreet.trim()) {
                    setAddrError('Informe a rua e o número.');
                    return;
                  }
                  if (!addrNeighborhood.trim()) {
                    setAddrError('Informe o bairro.');
                    return;
                  }
                  setAddrError(null);
                  addClientAddress({
                    label: addrLabel.trim() || 'Endereço',
                    street: addrStreet.trim(),
                    neighborhood: addrNeighborhood.trim(),
                    city: 'Balsas - MA',
                    isDefault: (currentUser?.addresses ?? []).length === 0,
                  });
                  setAddrStreet('');
                  setAddrNeighborhood('');
                }}
                className="w-full h-[46px] rounded-xl bg-[#09090B] text-[#FFFFFF] text-[14px] font-medium flex items-center justify-center gap-1.5"
              >
                <Plus size={18} /> Salvar endereço
              </button>
            </div>
          </div>
        )}

        {view === 'payments' && (
          <div className="mt-4 space-y-2.5">
            {(currentUser?.paymentMethods ?? [
              'Pix (instantâneo)',
              'Cartão na retirada/entrega',
              'Dinheiro',
            ]).map((method) => (
              <div
                key={method}
                className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-xl bg-[#FDF2F3] flex items-center justify-center text-[#A62632]">
                  <CreditCard size={18} />
                </div>
                <div className="flex-1">
                  <div className="text-[14px] font-semibold text-[#09090B]">{method}</div>
                  <div className="text-[13px] text-[#52525B]">
                    Aceito em todas as lojas ativas na ZUNET
                  </div>
                </div>
                <Check size={18} className="text-[#A62632]" />
              </div>
            ))}
          </div>
        )}

        {view === 'favorites' && (
          <div className="mt-4 space-y-2.5">
            {favoriteStores.length === 0 ? (
              <EmptyState
                icon={<Heart size={20} />}
                title="Nenhuma loja favorita ainda"
                description="Toque no coração de uma loja no início para salvá-la aqui."
              />
            ) : (
              favoriteStores.map((store) => {
                const summary = getStoreCatalogSummary(state.services, store.id);
                return (
                  <div
                    key={store.id}
                    className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex gap-3 items-center"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenStore(store.id)}
                      className="flex-1 flex gap-3 items-center text-left min-w-0"
                    >
                      <StoreAvatar store={store} size="md" />
                      <div className="min-w-0">
                        <div className="text-[15px] font-semibold text-[#09090B] truncate">
                          {store.name}
                        </div>
                        <div className="text-[13px] text-[#52525B] mt-0.5">
                          {store.neighborhood} ·{' '}
                          {summary.minPrice !== null
                            ? `a partir de ${formatBRL(summary.minPrice)}`
                            : store.categoryLabel}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Remover dos favoritos"
                      onClick={() => toggleFavoriteStore(store.id)}
                      className="w-[44px] h-[44px] flex items-center justify-center text-[#A62632] shrink-0"
                    >
                      <Heart size={20} fill="#A62632" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {view === 'warranties' && (
          <div className="mt-4 space-y-2.5">
            {warrantyOrders.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck size={22} />}
                title="Nenhuma garantia ativa ainda"
                description="Assim que um reparo for entregue, o certificado de garantia aparece aqui."
              />
            ) : (
              warrantyOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[15px] font-semibold text-[#09090B]">{ord.serviceName}</div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FDF2F3] text-[#A62632] text-[13px] font-semibold">
                      {ord.warrantyDays} dias
                    </span>
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-1">
                    {ord.storeName} · {ord.deviceModel}
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-2 pt-2 border-t border-[#E4E4E7] flex justify-between">
                    <span>Pedido #{ord.code}</span>
                    <span>Emitida em {formatShortDate(ord.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {view === 'help' && (
          <div className="mt-4 space-y-3">
            <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#09090B]">
                <HelpCircle size={18} className="text-[#A62632]" />
                <span>Enviar mensagem ao suporte ZUNET</span>
              </div>
              <input
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="Assunto"
                className="w-full h-[46px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
              <textarea
                rows={3}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Descreva como podemos ajudar"
                className="w-full p-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632] resize-none"
              />
              {ticketSent && (
                <div className="rounded-xl bg-[#FDF2F3] border border-[#A62632]/25 px-3.5 py-2.5 text-[13px] font-semibold text-[#A62632]">
                  Chamado enviado. Nossa equipe da ZUNET responderá em breve.
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!ticketSubject.trim() || !ticketMessage.trim()) return;
                  createSupportTicket(ticketSubject, ticketMessage);
                  setTicketSubject('');
                  setTicketMessage('');
                  setTicketSent(true);
                }}
                className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-medium transition-colors"
              >
                Enviar chamado
              </button>
            </div>
          </div>
        )}

        {view === 'terms' && (
          <div className="mt-4 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 space-y-4 text-[14px] text-[#4B5563] leading-relaxed">
            <div className="pb-3 border-b border-[#F3F4F6]">
              <h2 className="text-[18px] font-semibold text-[#111827] tracking-[-0.01em]">
                Termos de Uso e Privacidade — ZUNET
              </h2>
              <p className="mt-2">
                A <strong className="font-semibold text-[#111827]">ZUNET (zunet.com.br)</strong> é uma
                plataforma que conecta clientes a lojas de celulares e assistências técnicas
                parceiras, facilitando a busca por produtos, serviços de reparo e soluções para
                dispositivos móveis.
              </p>
            </div>

            <section className="space-y-1.5">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                1. Lojas e serviços
              </h3>
              <p>
                As lojas e assistências técnicas cadastradas são responsáveis pelas informações de
                seus anúncios, preços, condições de atendimento e serviços oferecidos. A ZUNET
                busca manter uma rede de parceiros verificados, mas recomenda que o cliente
                confirme as condições diretamente com a loja antes de concluir qualquer
                contratação.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                2. Garantia dos serviços
              </h3>
              <p>
                Os prazos e condições de garantia apresentados nos anúncios e cards correspondem
                às informações cadastradas pela respectiva loja no momento da solicitação. A
                responsabilidade pelo cumprimento da garantia informada é da loja ou assistência
                técnica responsável pelo serviço, respeitados os direitos previstos na legislação
                vigente.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                3. Proteção e compartilhamento de dados
              </h3>
              <p>
                A ZUNET trata os dados pessoais dos usuários com responsabilidade e de acordo com
                a Lei Geral de Proteção de Dados (LGPD). As informações de contato e endereço
                fornecidas pelo cliente são compartilhadas com a loja escolhida somente quando
                necessário para viabilizar o atendimento, a entrega ou a execução do reparo.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                4. Privacidade e segurança
              </h3>
              <p>
                Adotamos medidas técnicas e administrativas para proteger os dados pessoais contra
                acessos não autorizados, perdas, alterações ou usos indevidos. Não comercializamos
                dados pessoais dos usuários.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                5. Responsabilidades
              </h3>
              <p>
                A loja selecionada é responsável pela execução dos serviços contratados, pelo
                atendimento ao cliente e pelo cumprimento das condições anunciadas. A ZUNET atua
                como plataforma de conexão entre clientes e estabelecimentos parceiros.
              </p>
            </section>

            <section className="space-y-1.5">
              <h3 className="text-[16px] font-semibold text-[#111827]">
                6. Atualizações dos termos
              </h3>
              <p>
                Estes termos poderão ser atualizados para refletir melhorias na plataforma,
                alterações operacionais ou mudanças na legislação. Recomendamos consultar esta
                página periodicamente.
              </p>
            </section>

            <div className="pt-3 border-t border-[#F3F4F6]">
              <p className="text-[13px] font-semibold text-[#111827]">
                ZUNET — Conectando você às melhores soluções para seu celular.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
