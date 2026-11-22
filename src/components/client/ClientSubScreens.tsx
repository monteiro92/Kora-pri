import React, { useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  Clock,
  CreditCard,
  Headphones,
  Heart,
  HelpCircle,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { BALSAS_NEIGHBORHOODS, getProductsForStore } from '../../data/seedData';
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
  formatShortDate,
  formatShortWarranty,
  getStoreCatalogSummary,
  ORDER_HERO_TITLE,
  ORDER_STEPS,
  ORDER_TIMELINE_LABEL,
} from '../../utils/format';
import { EmptyState, StoreAvatar, VerifiedBadge } from '../BrandUI';

/* ========================= 1. STORE DETAIL ========================= */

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
  const { state, currentUser, toggleFavoriteStore, addToCart, addProductToCart } = useKora();
  const [activeTab, setActiveTab] = useState<'servicos' | 'loja'>(initialTab);
  const [productCategory, setProductCategory] = useState<StoreProductCategory | 'Todos'>('Todos');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [deviceInput, setDeviceInput] = useState('');
  const [addedToast, setAddedToast] = useState<string | null>(null);
  const [recentlyAddedProductId, setRecentlyAddedProductId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeServices = state.services.filter(
    (s) => s.storeId === store.id && s.active
  );
  const storeProducts = getProductsForStore(store.id);
  const productCategories = Array.from(
    new Set(storeProducts.map((p) => p.category))
  ) as StoreProductCategory[];
  const filteredProducts =
    productCategory === 'Todos'
      ? storeProducts
      : storeProducts.filter((p) => p.category === productCategory);
  const storeReviews = state.reviews.filter((r) => r.storeId === store.id);
  const isFavorite = (currentUser?.favoriteStoreIds ?? []).includes(store.id);

  const mapsRouteUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${store.name}, ${store.address}, ${store.city}`
  )}`;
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

  const handleConfirmAdd = () => {
    if (!selectedService) return;
    addToCart(selectedService, deviceInput.trim() || selectedService.deviceModel);
    setAddedToast(`${selectedService.name} adicionado à sacola.`);
    setSelectedService(null);
    setDeviceInput('');
    setTimeout(() => setAddedToast(null), 2600);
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

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9] relative">
      <div className="bg-[#FFFFFF] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-3 border-b border-[#E4E4E7] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B] shrink-0"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px] text-[#09090B] truncate">
            {store.name}
          </div>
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
          aria-label="Favoritar loja"
          className="w-[44px] h-[44px] -mr-2 flex items-center justify-center shrink-0"
        >
          <Heart
            size={20}
            className={isFavorite ? 'text-[#A62632]' : 'text-[#52525B]'}
            fill={isFavorite ? '#A62632' : 'none'}
          />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-10">
        <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4">
          <div className="flex gap-3">
            <StoreAvatar store={store} size="lg" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-[17px] font-extrabold text-[#09090B]">
                  {store.name}
                </h1>
                {store.verified && <VerifiedBadge tone="brand" />}
              </div>
              <div className="text-[13px] text-[#52525B] mt-0.5 flex items-center gap-1">
                <Star size={13} className="text-[#A62632] shrink-0" fill="#A62632" />
                <strong className="text-[#09090B]">
                  {store.rating ? store.rating.toFixed(1).replace('.', ',') : 'Novo'}
                </strong>
                <span>· {store.categoryLabel}</span>
              </div>
              <div className="text-[12px] text-[#52525B] mt-1 flex items-center gap-1">
                <MapPin size={13} className="shrink-0 text-[#A62632]" />
                <span className="truncate">{store.address}</span>
              </div>
              <div className="text-[12px] text-[#52525B] mt-0.5 flex items-center gap-1">
                <Clock size={13} className="shrink-0" />
                <span>
                  Seg–Sex {store.hours.weekdaysStart}–{store.hours.weekdaysEnd} · Sáb{' '}
                  {store.hours.saturdayStart}–{store.hours.saturdayEnd}
                </span>
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-[12px] font-semibold flex-wrap">
                <span
                  className={`px-2.5 py-0.5 rounded-full ${
                    store.isOpen
                      ? 'bg-[#09090B] text-[#FFFFFF]'
                      : 'bg-[#F4F4F5] text-[#52525B]'
                  }`}
                >
                  {store.isOpen ? 'Aberta agora' : 'Fechada no momento'}
                </span>
                {store.freeDelivery && (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FDF2F3] text-[#A62632]">
                    Entrega grátis
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Ações rápidas: Traçar rota + WhatsApp da loja */}
          <div className="mt-3 pt-3 border-t border-[#F4F4F5] grid grid-cols-2 gap-2">
            <a
              href={mapsRouteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-[38px] px-2.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F8F8F9] hover:border-[#09090B]/25 text-[#09090B] text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <MapPin size={14} strokeWidth={2.1} className="text-[#A62632] shrink-0" />
              <span>Traçar rota</span>
            </a>
            <a
              href={storeWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-[38px] px-2.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F8F8F9] hover:border-[#09090B]/25 text-[#09090B] text-[12px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <MessageCircle size={14} strokeWidth={2.1} className="text-[#09090B] shrink-0" />
              <span>WhatsApp da loja</span>
            </a>
          </div>
        </div>

        {/* Abas: Serviços e catálogo | Loja */}
        <div className="mt-5 mb-3 space-y-2.5">
          <div className="flex items-center bg-[#F4F4F5] p-1 rounded-xl border border-[#E4E4E7]">
            <button
              type="button"
              onClick={() => setActiveTab('servicos')}
              className={`flex-1 h-[38px] px-2 rounded-lg text-[12.5px] whitespace-nowrap transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'servicos'
                  ? 'bg-[#FFFFFF] text-[#09090B] font-bold border border-[#E4E4E7] shadow-xs'
                  : 'text-[#52525B] font-semibold hover:text-[#09090B]'
              }`}
            >
              <span>Serviços e catálogo</span>
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                  activeTab === 'servicos'
                    ? 'bg-[#FDF2F3] text-[#A62632] font-bold'
                    : 'bg-[#E4E4E7]/80 text-[#52525B]'
                }`}
              >
                {activeServices.length}
              </span>
            </button>
            <div className="w-px h-4 bg-[#E4E4E7] mx-0.5 shrink-0" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setActiveTab('loja')}
              className={`flex-1 h-[38px] px-2 rounded-lg text-[12.5px] whitespace-nowrap transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'loja'
                  ? 'bg-[#FFFFFF] text-[#09090B] font-bold border border-[#E4E4E7] shadow-xs'
                  : 'text-[#52525B] font-semibold hover:text-[#09090B]'
              }`}
            >
              <span>Loja</span>
              <span
                className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                  activeTab === 'loja'
                    ? 'bg-[#FDF2F3] text-[#A62632] font-bold'
                    : 'bg-[#E4E4E7]/80 text-[#52525B]'
                }`}
              >
                {storeProducts.length}
              </span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold tracking-[-0.2px] text-[#09090B]">
              {activeTab === 'servicos' ? 'Serviços e catálogo' : 'Produtos da loja'}
            </h2>
            <span className="text-[12px] font-semibold text-[#52525B] tabular-nums">
              {activeTab === 'servicos'
                ? `${activeServices.length} ${activeServices.length === 1 ? 'serviço' : 'serviços'}`
                : `${filteredProducts.length} ${filteredProducts.length === 1 ? 'item' : 'itens'} · WhatsApp`}
            </span>
          </div>
        </div>

        {activeTab === 'servicos' ? (
          activeServices.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag size={22} />}
              title="Nenhum serviço disponível"
              description="Esta loja ainda não publicou serviços ativos no catálogo."
            />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {activeServices.map((srv) => (
                <div
                  key={srv.id}
                  className="bg-[#FFFFFF] rounded-2xl p-3 border border-[#E4E4E7] shadow-sm flex flex-col justify-between"
                >
                  <div>
                    <h3 className="font-bold text-[#09090B] text-sm leading-tight">
                      {srv.name}
                    </h3>
                    <p className="text-xs text-[#52525B] mt-1">
                      {srv.deviceModel}
                    </p>

                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      <span className="text-[11px] bg-[#F4F4F5] text-[#09090B] px-2 py-0.5 rounded-full font-medium">
                        {srv.estimatedTime}
                      </span>
                      <span className="text-[11px] bg-[#FDF2F3] text-[#A62632] px-2 py-0.5 rounded-full font-medium">
                        {srv.warrantyDays} dias de garantia
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-[#F4F4F5] flex flex-col gap-2">
                    <span className="font-extrabold text-[#09090B] text-base tabular-nums">
                      {formatBRL(srv.price)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedService(srv);
                        setDeviceInput(srv.deviceModel);
                      }}
                      className="w-full bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-xs font-semibold py-2 rounded-xl transition-colors"
                    >
                      Adicionar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div>
            {productCategories.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar mb-3">
                {(['Todos', ...productCategories] as const).map((cat) => {
                  const active = productCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setProductCategory(cat)}
                      className={`h-[34px] px-3 rounded-full text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#09090B] text-[#FFFFFF] border border-[#09090B]'
                          : 'bg-[#FFFFFF] text-[#09090B] border border-[#E4E4E7]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}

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
                          className={`absolute top-1.5 right-1.5 text-[10px] px-2 py-0.5 rounded-full font-bold whitespace-nowrap shadow-xs ${
                            prod.condition === 'Seminovo'
                              ? 'bg-[#FFFFFF] text-[#09090B] border border-[#E4E4E7]'
                              : 'bg-[#09090B] text-[#FFFFFF]'
                          }`}
                        >
                          {prod.condition}
                        </span>
                      </div>

                      <h3 className="font-bold text-[#09090B] text-[13.5px] leading-tight">
                        {prod.name}
                      </h3>

                      {prod.condition === 'Seminovo' && prod.batteryHealth ? (
                        <p className="text-[11.5px] text-[#52525B] mt-1 flex items-center gap-1 flex-wrap leading-snug">
                          <span>{prod.specs}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center font-bold text-[#09090B] tabular-nums">
                            🔋 {prod.batteryHealth}%
                          </span>
                        </p>
                      ) : (
                        <p className="text-[11.5px] text-[#52525B] mt-1 leading-snug line-clamp-2">
                          {prod.specs}
                        </p>
                      )}

                      <p className="text-[11px] text-[#52525B] mt-1.5 truncate">
                        Pronta entrega • {shortWarranty}
                      </p>
                    </div>

                    <div className="mt-2.5 pt-2 border-t border-[#F4F4F5] flex flex-col">
                      <span className="font-extrabold text-[#09090B] text-[16px] leading-tight tabular-nums">
                        {formatBRL(prod.price)}
                      </span>
                      <span className="text-[11px] text-[#52525B] leading-tight mt-0.5 tabular-nums truncate">
                        {formatInstallment(prod.price)}
                      </span>

                      <div className="mt-2.5 flex items-center gap-1.5">
                        <a
                          href={whatsappBuyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 h-[36px] bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[12px] font-bold px-2.5 rounded-xl transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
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
          </div>
        )}

        <div className="mt-6 mb-2.5">
          <h2 className="text-[16px] font-bold tracking-[-0.2px] text-[#09090B]">
            Avaliações ({storeReviews.length})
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
                  <span className="text-[14px] font-bold text-[#09090B]">{rev.clientName}</span>
                  <span className="text-[13px] font-bold text-[#A62632] tabular-nums inline-flex items-center gap-1">
                    <Star size={13} fill="#A62632" className="text-[#A62632]" />
                    {rev.rating.toFixed(1).replace('.', ',')}
                  </span>
                </div>
                {rev.aspects.length > 0 && (
                  <div className="text-[12px] text-[#52525B] mt-1">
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

      {addedToast && (
        <div className="fixed sm:absolute bottom-[calc(16px+env(safe-area-inset-bottom))] left-4 right-4 bg-[#09090B] text-[#FFFFFF] rounded-2xl px-4 py-3 flex items-center justify-between shadow-lg z-30">
          <span className="text-[13px] font-semibold">{addedToast}</span>
          <button
            type="button"
            onClick={onGoToBag}
            className="px-3 py-1.5 rounded-full bg-[#A62632] text-[#FFFFFF] text-[12px] font-bold shrink-0"
          >
            Ver sacola
          </button>
        </div>
      )}

      {selectedService && (
        <div className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end">
          <div className="w-full bg-[#FFFFFF] rounded-t-3xl p-5 pb-[calc(24px+env(safe-area-inset-bottom))] border-t border-[#E4E4E7]">
            <div className="text-[17px] font-extrabold text-[#09090B]">
              {selectedService.name}
            </div>
            <div className="text-[13px] text-[#52525B] mt-0.5">
              {store.name} · {formatBRL(selectedService.price)} ·{' '}
              {selectedService.warrantyDays} dias de garantia
            </div>

            <label className="block mt-4">
              <span className="text-[13px] font-bold text-[#09090B]">
                Modelo do seu aparelho
              </span>
              <input
                type="text"
                value={deviceInput}
                onChange={(e) => setDeviceInput(e.target.value)}
                placeholder="Ex.: iPhone 13 128GB"
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] text-[14.5px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
            </label>

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="flex-1 h-[46px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] font-semibold text-[#09090B]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAdd}
                className="flex-[1.6] h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold transition-colors"
              >
                Adicionar à sacola
              </button>
            </div>
          </div>
        </div>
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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9] relative">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-28">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px] text-[#09090B]">
            Acompanhar pedido
          </div>
        </div>

        {/* Cartão de status escuro */}
        <div className="mt-3 bg-[#09090B] text-[#FFFFFF] rounded-2xl p-4">
          <div className="text-[12px] text-[#FFFFFF]/75 font-semibold tabular-nums">
            Pedido #{order.code}
          </div>
          <div className="text-[20px] font-extrabold tracking-[-0.4px] mt-0.5 leading-snug">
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
                        ? 'font-bold text-[#09090B]'
                        : isDone
                        ? 'font-semibold text-[#09090B]'
                        : 'font-semibold text-[#52525B]'
                    }`}
                  >
                    {ORDER_TIMELINE_LABEL[stepStatus as Exclude<OrderStatus, 'cancelado'>]}
                  </div>
                  <div className="text-[12px] text-[#52525B] tabular-nums">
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
            <div className="w-12 h-12 rounded-xl bg-[#09090B] text-[#FFFFFF] flex items-center justify-center font-extrabold">
              ZN
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-bold text-[#09090B] truncate">
              {order.storeName}
            </div>
            <div className="text-[12px] text-[#52525B] mt-0.5">
              {order.serviceName} · {order.warrantyDays} dias de garantia
            </div>
            {store && (
              <div className="text-[12px] text-[#52525B] mt-0.5 truncate">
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
              <span className="text-[11px] font-bold text-[#52525B] block">
                Orçamento da loja
              </span>
              {order.quoteNote}
            </div>
          )}
          <div className="flex justify-between pt-2.5 border-t border-[#E4E4E7] text-[15px]">
            <span className="font-bold text-[#09090B]">Total</span>
            <strong className="tabular-nums text-[#09090B]">
              {order.total > 0 ? formatBRL(order.total) : 'Sob orçamento'}
            </strong>
          </div>
        </div>

        {order.status === 'entregue' && !order.reviewed && (
          <button
            type="button"
            onClick={() => onOpenReview(order.id)}
            className="mt-3 w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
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
          className="w-full h-[48px] rounded-xl bg-[#09090B] hover:bg-[#09090B]/90 text-[#FFFFFF] text-[15px] font-bold flex items-center justify-center transition-colors"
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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9] relative">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-28">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px] text-[#09090B]">
            Avaliar serviço
          </div>
        </div>

        <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex gap-3 items-center">
          {store && <StoreAvatar store={store} size="md" />}
          <div>
            <div className="text-[15px] font-bold text-[#09090B]">{order.storeName}</div>
            <div className="text-[12px] text-[#52525B] mt-0.5">
              {order.serviceName} · Pedido #{order.code}
            </div>
          </div>
        </div>

        <h1 className="text-[21px] font-extrabold tracking-[-0.5px] text-center text-[#09090B] mt-7">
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

        <div className="text-[13px] font-bold text-[#09090B] mt-6">O que mais pesou?</div>
        <div className="flex gap-2 flex-wrap mt-2">
          {ASPECT_OPTIONS.map((item) => {
            const active = aspects.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleAspect(item)}
                className={`h-[40px] px-4 rounded-full text-[13.5px] font-semibold transition-colors ${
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
          <span className="text-[13px] font-bold text-[#09090B]">Comentário (opcional)</span>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Conte como foi"
            className="block w-full mt-1.5 p-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14.5px] text-[#09090B] outline-none focus:border-[#A62632] resize-none"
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
          className="w-full h-[50px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
        >
          Enviar avaliação
        </button>
      </div>
    </div>
  );
}

/* ========================= 4. NOTIFICATIONS ========================= */

export function NotificationsScreen({
  onBack,
  onOpenOrder,
}: {
  onBack: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  const {
    state,
    currentUser,
    markNotificationRead,
    markAllNotificationsRead,
  } = useKora();
  const [filter, setFilter] = useState<'todas' | 'pedido' | 'promocao'>('todas');

  const userNotifications = state.notifications.filter(
    (n) => n.userId === currentUser?.id
  );
  const filtered = userNotifications.filter((n) =>
    filter === 'todas' ? true : n.type === filter
  );
  const hasUnread = userNotifications.some((n) => !n.read);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9]">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-8">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px] text-[#09090B]">
            Notificações
          </div>
        </div>

        <div className="flex gap-2 mt-2">
          {[
            { id: 'todas', label: 'Todas' },
            { id: 'pedido', label: 'Pedidos' },
            { id: 'promocao', label: 'Promoções' },
          ].map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as 'todas' | 'pedido' | 'promocao')}
                className={`h-[40px] px-4 rounded-full text-[13.5px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#09090B] text-[#FFFFFF]'
                    : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<Bell size={20} />}
              title="Nenhuma notificação por aqui"
              description="Quando o status de um pedido mudar, avisaremos você imediatamente."
            />
          </div>
        ) : (
          <div className="mt-3.5 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl overflow-hidden">
            {filtered.map((n, idx) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.orderId) onOpenOrder(n.orderId);
                }}
                className={`w-full text-left flex gap-2.5 p-4 transition-colors ${
                  !n.read ? 'bg-[#FDF2F3]/60' : 'bg-[#FFFFFF]'
                } ${idx < filtered.length - 1 ? 'border-b border-[#E4E4E7]' : ''}`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                    !n.read ? 'bg-[#A62632]' : 'bg-transparent'
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <strong className="text-[14px] text-[#09090B]">
                      {n.title}
                    </strong>
                    <span className="text-[12px] text-[#52525B] whitespace-nowrap">
                      {n.timeLabel}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-0.5 leading-snug">
                    {n.body}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {hasUnread && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="w-full h-[46px] mt-3 text-[#A62632] text-[14px] font-bold"
          >
            Marcar todas como lidas
          </button>
        )}
      </div>
    </div>
  );
}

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
    updateClientProfile,
    addClientAddress,
    removeClientAddress,
    toggleFavoriteStore,
    createSupportTicket,
  } = useKora();

  const [editName, setEditName] = useState(currentUser?.name ?? '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone ?? '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const [addrLabel, setAddrLabel] = useState('Casa');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNeighborhood, setAddrNeighborhood] = useState('Centro');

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
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9]">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-8">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px] text-[#09090B]">
            {titles[view]}
          </div>
        </div>

        {view === 'edit' && (
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="text-[13px] font-bold text-[#09090B]">Nome</span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14.5px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-bold text-[#09090B]">Celular / WhatsApp</span>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14.5px] text-[#09090B] outline-none focus:border-[#A62632]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-bold text-[#09090B]">E-mail</span>
              <input
                type="email"
                value={currentUser?.email ?? ''}
                disabled
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F4F4F5] text-[14.5px] text-[#52525B]"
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
              className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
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
                    <div className="text-[14px] font-bold text-[#09090B]">{addr.label}</div>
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
              <div className="text-[14px] font-bold text-[#09090B]">Adicionar endereço</div>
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
              <select
                value={addrNeighborhood}
                onChange={(e) => setAddrNeighborhood(e.target.value)}
                className="w-full h-[46px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632]"
              >
                {BALSAS_NEIGHBORHOODS.map((b) => (
                  <option key={b} value={b}>
                    {b} — Balsas - MA
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!addrStreet.trim()) return;
                  addClientAddress({
                    label: addrLabel.trim() || 'Endereço',
                    street: addrStreet.trim(),
                    neighborhood: addrNeighborhood,
                    city: 'Balsas - MA',
                    isDefault: (currentUser?.addresses ?? []).length === 0,
                  });
                  setAddrStreet('');
                }}
                className="w-full h-[46px] rounded-xl bg-[#09090B] text-[#FFFFFF] text-[14px] font-bold flex items-center justify-center gap-1.5"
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
                  <div className="text-[14px] font-bold text-[#09090B]">{method}</div>
                  <div className="text-[12px] text-[#52525B]">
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
                        <div className="text-[15px] font-bold text-[#09090B] truncate">
                          {store.name}
                        </div>
                        <div className="text-[12px] text-[#52525B] mt-0.5">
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
                    <div className="text-[15px] font-bold text-[#09090B]">{ord.serviceName}</div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FDF2F3] text-[#A62632] text-[12px] font-bold">
                      {ord.warrantyDays} dias
                    </span>
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-1">
                    {ord.storeName} · {ord.deviceModel}
                  </div>
                  <div className="text-[12px] text-[#52525B] mt-2 pt-2 border-t border-[#E4E4E7] flex justify-between">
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
              <div className="flex items-center gap-2 text-[15px] font-bold text-[#09090B]">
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
                className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold transition-colors"
              >
                Enviar chamado
              </button>
            </div>
          </div>
        )}

        {view === 'terms' && (
          <div className="mt-4 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 space-y-3 text-[13px] text-[#52525B] leading-relaxed">
            <h2 className="text-[15px] font-bold text-[#09090B]">
              Termos de uso e privacidade — ZUNET
            </h2>
            <p>
              A ZUNET (zunet.com.br) conecta clientes a lojas de celulares e assistências
              técnicas verificadas. Todas as garantias informadas nos cards seguem o prazo
              cadastrado pela loja no momento do pedido.
            </p>
            <p>
              Seus dados de contato e endereço são compartilhados exclusivamente com a loja
              escolhida para a execução do reparo ou entrega.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
