import React, { useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Heart,
  Home,
  LayoutGrid,
  MapPin,
  MonitorSmartphone,
  Navigation,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Star,
  Store as StoreIcon,
  Tag,
  Trash2,
  User,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { getProductsForStore } from '../../data/seedData';
import { useKora } from '../../context/KoraContext';
import { DeliveryMode, ServiceCategory, Store } from '../../types';
import {
  formatBRL,
  formatShortDate,
  getInitials,
  getOrderStatusStyle,
  getStoreCatalogSummary,
  ORDER_STATUS_LABEL,
} from '../../utils/format';
import {
  EmptyState,
  MobileShell,
  StoreAvatar,
  VerifiedBadge,
  ZunetLogo,
} from '../BrandUI';
import {
  NotificationsScreen,
  ProfileSubScreen,
  ProfileSubView,
  ReviewOrderScreen,
  StoreDetailScreen,
  TrackOrderScreen,
} from './ClientSubScreens';

type ClientTab = 'inicio' | 'busca' | 'sacola' | 'perfil';
type HomeFilter = 'todos' | 'proximos' | 'avaliados' | 'menor_preco' | 'entrega_gratis';
type HomeCategory = ServiceCategory | 'Loja';

const CATEGORIES: { id: HomeCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'Loja', label: 'Loja', icon: <StoreIcon size={21} strokeWidth={1.75} /> },
  { id: 'Tela', label: 'Tela', icon: <MonitorSmartphone size={21} strokeWidth={1.75} /> },
  { id: 'Bateria', label: 'Bateria', icon: <BatteryCharging size={21} strokeWidth={1.75} /> },
  { id: 'Reparos', label: 'Reparos', icon: <Wrench size={21} strokeWidth={1.75} /> },
  { id: 'Acessórios', label: 'Acessórios', icon: <Headphones size={21} strokeWidth={1.75} /> },
  { id: 'iPhone', label: 'iPhone', icon: <Smartphone size={21} strokeWidth={1.75} /> },
];

export function ClientApp({
  onStartStoreRegistration,
  onLogout,
  onOpenCitySelect,
  onRequireAuth,
}: {
  onStartStoreRegistration: () => void;
  onLogout?: () => void;
  onOpenCitySelect?: () => void;
  onRequireAuth?: () => void;
}) {
  const {
    state,
    currentUser,
    selectedCity,
    selectCity,
    logout,
    exitGuestMode,
    toggleFavoriteStore,
    addQuoteToCart,
    removeFromCart,
    checkoutCart,
  } = useKora();

  const isGuest = !currentUser && state.guestMode;
  const cityLabel = selectedCity
    ? `${selectedCity.name} - ${selectedCity.uf}`
    : 'Balsas - MA';

  const handleLogout = onLogout ?? logout;

  const [tab, setTab] = useState<ClientTab>('inicio');
  const [bagSubTab, setBagSubTab] = useState<'itens' | 'pedidos'>('itens');

  // Filtros Início / Busca
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HomeCategory | null>(null);
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('todos');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [comingSoonCityLabel, setComingSoonCityLabel] = useState<string | null>(null);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const bannerScrollRef = useRef<HTMLDivElement | null>(null);

  // Modal de orçamento ("Pedir orçamento") -> adiciona à Sacola
  const [quoteStore, setQuoteStore] = useState<Store | null>(null);
  const [quoteServiceId, setQuoteServiceId] = useState<string | null>(null);
  const [quoteDevice, setQuoteDevice] = useState('');
  const [quoteIssue, setQuoteIssue] = useState('');
  const [quoteBudget, setQuoteBudget] = useState('');
  const [quoteDeliveryMode, setQuoteDeliveryMode] = useState<DeliveryMode>('retirada');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Prompt de login para modo visitante
  const [authPromptReason, setAuthPromptReason] = useState<string | null>(null);

  const requestAuth = (reason: string) => {
    setAuthPromptReason(reason);
  };

  const goToAuth = () => {
    setAuthPromptReason(null);
    exitGuestMode();
    if (onRequireAuth) {
      onRequireAuth();
    } else {
      handleLogout();
    }
  };

  // Subtelas
  const [openStoreId, setOpenStoreId] = useState<string | null>(null);
  const [trackOrderId, setTrackOrderId] = useState<string | null>(null);
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileSubView, setProfileSubView] = useState<ProfileSubView | null>(null);

  // Checkout na Sacola
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('retirada');
  const [paymentMethod, setPaymentMethod] = useState('Pix (instantâneo)');

  // Lojas ativas na cidade selecionada
  const activeStores = useMemo(() => {
    const normalizeCity = (val: string) =>
      val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
    const targetCity = normalizeCity(cityLabel);
    return state.stores.filter(
      (s) => s.status === 'ativa' && normalizeCity(s.city) === targetCity
    );
  }, [state.stores, cityLabel]);

  const clientOrders = useMemo(
    () => state.orders.filter((o) => o.clientId === currentUser?.id),
    [state.orders, currentUser?.id]
  );

  const activeOrdersCount = useMemo(
    () =>
      clientOrders.filter(
        (o) => o.status !== 'entregue' && o.status !== 'cancelado'
      ).length,
    [clientOrders]
  );

  const unreadNotificationsCount = useMemo(
    () =>
      state.notifications.filter(
        (n) => n.userId === currentUser?.id && !n.read
      ).length,
    [state.notifications, currentUser?.id]
  );

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = activeStores.filter((store) => {
      const storeServices = state.services.filter(
        (s) => s.storeId === store.id && s.active
      );
      const storeProducts = getProductsForStore(store.id);

      if (selectedCategory === 'Loja') {
        if (storeProducts.length === 0) return false;
      } else if (selectedCategory) {
        const hasCat = storeServices.some((s) => s.category === selectedCategory);
        if (!hasCat) return false;
      }

      if (homeFilter === 'entrega_gratis' && !store.freeDelivery) {
        return false;
      }

      if (q) {
        const matchStore =
          store.name.toLowerCase().includes(q) ||
          store.categoryLabel.toLowerCase().includes(q) ||
          store.neighborhood.toLowerCase().includes(q);
        const matchSrv = storeServices.some(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.deviceModel.toLowerCase().includes(q) ||
            s.category.toLowerCase().includes(q)
        );
        const matchProd = storeProducts.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.specs.toLowerCase().includes(q)
        );
        if (!matchStore && !matchSrv && !matchProd) return false;
      }

      return true;
    });

    const sorted = [...list].sort((a, b) => {
      if (homeFilter === 'proximos') return a.distanceKm - b.distanceKm;
      if (homeFilter === 'avaliados') return (b.rating ?? 0) - (a.rating ?? 0);
      if (homeFilter === 'menor_preco') {
        const minA = getStoreCatalogSummary(state.services, a.id).minPrice ?? 99999;
        const minB = getStoreCatalogSummary(state.services, b.id).minPrice ?? 99999;
        return minA - minB;
      }
      if (a.plan !== b.plan) return a.plan === 'premium' ? -1 : 1;
      return (b.rating ?? 0) - (a.rating ?? 0);
    });

    return sorted;
  }, [activeStores, state.services, selectedCategory, homeFilter, searchQuery]);

  const matchingServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeStoreIds = new Set(activeStores.map((s) => s.id));
    return state.services.filter((srv) => {
      if (!srv.active || !activeStoreIds.has(srv.storeId)) return false;
      if (selectedCategory && selectedCategory !== 'Loja' && srv.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        srv.name.toLowerCase().includes(q) ||
        srv.deviceModel.toLowerCase().includes(q) ||
        srv.category.toLowerCase().includes(q)
      );
    });
  }, [state.services, activeStores, searchQuery, selectedCategory]);

  const openStore = openStoreId
    ? state.stores.find((s) => s.id === openStoreId && s.status === 'ativa') ?? null
    : null;
  const trackOrder = trackOrderId
    ? clientOrders.find((o) => o.id === trackOrderId) ?? null
    : null;
  const reviewOrder = reviewOrderId
    ? clientOrders.find((o) => o.id === reviewOrderId) ?? null
    : null;

  const renderStoreCard = (store: Store) => {
    const summary = getStoreCatalogSummary(state.services, store.id);
    const isFav = (currentUser?.favoriteStoreIds ?? []).includes(store.id);
    const warrantyDays = summary.maxWarrantyDays ?? store.defaultWarrantyDays ?? 90;
    const isNewStore = store.rating === null;

    return (
      <article
        key={store.id}
        role="button"
        tabIndex={0}
        onClick={() => setOpenStoreId(store.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpenStoreId(store.id);
          }
        }}
        className="h-full bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3 shadow-sm flex flex-col justify-between transition-all hover:border-[#09090B]/25 active:scale-[0.99] cursor-pointer"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <StoreAvatar store={store} size="md" />
            <button
              type="button"
              aria-label="Favoritar"
              onClick={(e) => {
                e.stopPropagation();
                if (!currentUser) {
                  requestAuth('favoritar lojas');
                  return;
                }
                toggleFavoriteStore(store.id);
              }}
              className="w-8 h-8 -mt-1 -mr-1 flex items-center justify-center shrink-0 rounded-full hover:bg-[#FDF2F3] transition-colors"
            >
              <Heart
                size={17}
                strokeWidth={1.85}
                className={isFav ? 'text-[#A61C28]' : 'text-[#52525B]'}
                fill={isFav ? '#A61C28' : 'none'}
              />
            </button>
          </div>

          <div className="mt-2.5 flex items-center gap-1 min-w-0">
            <span className="text-[14px] font-bold text-[#09090B] tracking-[-0.2px] leading-tight truncate">
              {store.name}
            </span>
            {store.verified && <VerifiedBadge tone="brand" />}
            {isNewStore && (
              <span className="inline-flex items-center h-[18px] px-1.5 rounded-full bg-[#09090B] text-[#FFFFFF] text-[10px] font-bold shrink-0 whitespace-nowrap">
                Novo
              </span>
            )}
          </div>

          <p className="text-[11.5px] text-[#52525B] mt-0.5 truncate">
            {store.categoryLabel}
          </p>

          <div className="text-[11.5px] text-[#52525B] mt-1.5 flex items-center gap-1 tabular-nums truncate">
            {store.rating !== null ? (
              <>
                <Star
                  size={12}
                  strokeWidth={2}
                  className="text-[#A61C28] shrink-0"
                  fill="#A61C28"
                />
                <span className="text-[#09090B] font-bold">
                  {store.rating.toFixed(1).replace('.', ',')}
                </span>
                <span>({store.reviewCount})</span>
                <span>•</span>
                <span>{store.distanceKm.toFixed(1).replace('.', ',')} km</span>
              </>
            ) : (
              <span>
                {store.distanceKm.toFixed(1).replace('.', ',')} km • {store.etaText}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1 mt-2">
            {store.freeDelivery ? (
              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#FDF2F3] text-[#A61C28] whitespace-nowrap">
                Entrega grátis
              </span>
            ) : (
              <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#F4F4F5] text-[#52525B] whitespace-nowrap">
                Retirada
              </span>
            )}
            <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#F4F4F5] text-[#09090B] whitespace-nowrap">
              {warrantyDays}d garantia
            </span>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-[#F4F4F5] flex flex-col gap-2">
          {summary.minPrice !== null ? (
            <span className="text-[12.5px] font-extrabold text-[#09090B] tabular-nums truncate">
              a partir de {formatBRL(summary.minPrice)}
            </span>
          ) : (
            <span className="text-[12.5px] font-semibold text-[#52525B] truncate">
              Sob orçamento
            </span>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setQuoteStore(store);
              setQuoteServiceId(null);
              setQuoteDevice('');
              setQuoteIssue('');
              setQuoteBudget('');
              setQuoteDeliveryMode(store.freeDelivery ? 'entrega' : 'retirada');
            }}
            className="w-full py-2 rounded-xl bg-[#A61C28] hover:bg-[#851D27] active:scale-[0.985] text-[#FFFFFF] text-xs font-semibold transition-all flex items-center justify-center"
          >
            Pedir orçamento
          </button>
        </div>
      </article>
    );
  };

  // Subtelas em tela cheia
  if (notificationsOpen) {
    return (
      <MobileShell>
        <NotificationsScreen
          onBack={() => setNotificationsOpen(false)}
          onOpenOrder={(orderId) => {
            setNotificationsOpen(false);
            setTrackOrderId(orderId);
          }}
        />
      </MobileShell>
    );
  }

  if (reviewOrder) {
    return (
      <MobileShell>
        <ReviewOrderScreen
          order={reviewOrder}
          onBack={() => setReviewOrderId(null)}
          onSubmitted={() => {
            setReviewOrderId(null);
            setTab('sacola');
            setBagSubTab('pedidos');
          }}
        />
      </MobileShell>
    );
  }

  if (trackOrder) {
    return (
      <MobileShell>
        <TrackOrderScreen
          order={trackOrder}
          onBack={() => setTrackOrderId(null)}
          onOpenReview={(id) => {
            setTrackOrderId(null);
            setReviewOrderId(id);
          }}
        />
      </MobileShell>
    );
  }

  if (openStore) {
    return (
      <MobileShell>
        <StoreDetailScreen
          store={openStore}
          initialTab={selectedCategory === 'Loja' ? 'loja' : 'servicos'}
          onBack={() => setOpenStoreId(null)}
          onGoToBag={() => {
            setOpenStoreId(null);
            setTab('sacola');
            setBagSubTab('itens');
          }}
          onRequireAuth={(reason) => requestAuth(reason)}
        />
        {authPromptReason && (
          <div
            onClick={() => setAuthPromptReason(null)}
            className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-[#FFFFFF] rounded-t-3xl p-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 border-t border-[#E4E4E7]"
            >
              <div className="text-[18px] font-extrabold text-[#09090B]">
                Entre para continuar
              </div>
              <p className="text-[14px] text-[#52525B] leading-relaxed">
                Crie uma conta ou entre para {authPromptReason} na ZUNET.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={goToAuth}
                  className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
                >
                  Entrar ou criar conta
                </button>
                <button
                  type="button"
                  onClick={() => setAuthPromptReason(null)}
                  className="w-full h-[46px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#09090B] text-[14px] font-semibold"
                >
                  Agora não
                </button>
              </div>
            </div>
          </div>
        )}
      </MobileShell>
    );
  }

  if (profileSubView) {
    return (
      <MobileShell>
        <ProfileSubScreen
          view={profileSubView}
          onBack={() => setProfileSubView(null)}
          onOpenStore={(id) => {
            setProfileSubView(null);
            setOpenStoreId(id);
          }}
        />
      </MobileShell>
    );
  }

  const cartTotal = state.cart.reduce((acc, item) => acc + item.price, 0);
  const sacolaBadgeCount = state.cart.length + activeOrdersCount;
  const defaultAddress =
    currentUser?.addresses?.find((a) => a.isDefault) ??
    currentUser?.addresses?.[0];

  return (
    <MobileShell>
      {/* ===================== ABA INÍCIO ===================== */}
      {tab === 'inicio' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9]">
          {/* Header Fixo Branco #FFFFFF */}
          <header className="bg-[#FFFFFF] px-4 pt-[max(14px,env(safe-area-inset-top))] pb-3 border-b border-[#E4E4E7] shrink-0">
            <div className="flex items-center justify-between gap-2 h-[44px]">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setHomeFilter('todos');
                  setSearchQuery('');
                }}
                aria-label="Início ZUNET"
                className="min-h-[44px] flex items-center shrink-0"
              >
                <ZunetLogo size="md" />
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCityPickerOpen(true)}
                  className="h-[40px] px-3 rounded-full bg-[#F4F4F5] hover:bg-[#E4E4E7]/70 border border-[#E4E4E7] transition-colors flex items-center gap-1.5 text-[12.5px] font-semibold text-[#09090B] whitespace-nowrap"
                >
                  <MapPin size={14} strokeWidth={2.2} className="text-[#A61C28] shrink-0" />
                  <span className="max-w-[120px] truncate">{cityLabel}</span>
                  <ChevronDown size={13} className="text-[#52525B] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      requestAuth('ver notificações e avisos de pedidos');
                      return;
                    }
                    setNotificationsOpen(true);
                  }}
                  aria-label="Notificações"
                  className="relative w-[44px] h-[44px] -mr-1.5 rounded-full hover:bg-[#F4F4F5] transition-colors flex items-center justify-center shrink-0 text-[#09090B]"
                >
                  <Bell size={20} strokeWidth={1.9} />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#A61C28] ring-2 ring-[#FFFFFF]" />
                  )}
                </button>
              </div>
            </div>

            {/* Barra de Busca */}
            <div className="flex items-center gap-2.5 h-[46px] mt-2.5 pl-4 pr-1.5 rounded-full bg-[#F4F4F5] border border-transparent focus-within:border-[#A62632] focus-within:bg-[#FFFFFF] transition-colors">
              <Search size={18} strokeWidth={2} className="text-[#52525B] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar loja, produto ou serviço"
                aria-label="Buscar loja, produto ou serviço"
                className="flex-1 min-w-0 bg-transparent border-0 text-[14.5px] text-[#09090B] placeholder:text-[#52525B] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="w-[44px] h-[44px] flex items-center justify-center text-[#52525B] shrink-0"
                >
                  <X size={17} />
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain pt-4 pb-6">
            {/* Carrossel de Categorias */}
            <div>
              <div className="flex gap-2.5 px-4 overflow-x-auto no-scrollbar pb-0.5">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategory(active ? null : cat.id)
                      }
                      className={`shrink-0 min-w-[82px] px-2 h-[82px] rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap transition-all active:scale-[0.96] ${
                        active
                          ? 'bg-[#09090B] border-[#09090B] text-[#FFFFFF]'
                          : 'bg-[#FFFFFF] border-[#E4E4E7] text-[#09090B] hover:border-[#A62632]/40'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                          active
                            ? 'bg-[#A62632] text-[#FFFFFF]'
                            : 'bg-[#FDF2F3] text-[#A62632]'
                        }`}
                      >
                        {cat.icon}
                      </span>
                      <span className="leading-none tracking-[-0.1px]">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Carrossel de Destaques (Banners Top) */}
            <div className="mt-4">
              <div
                ref={bannerScrollRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const firstChild = el.firstElementChild as HTMLElement | null;
                  if (!firstChild) return;
                  const slideStride = firstChild.offsetWidth + 12;
                  if (slideStride <= 0) return;
                  const idx = Math.round(el.scrollLeft / slideStride);
                  setActiveBannerIndex(Math.max(0, Math.min(2, idx)));
                }}
                className="flex gap-3 px-4 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-pl-4"
              >
                {/* Banner 1: Diagnóstico Grátis */}
                <button
                  type="button"
                  onClick={() => {
                    const featuredStore = filteredStores[0] ?? activeStores[0];
                    if (featuredStore) {
                      setQuoteStore(featuredStore);
                      setQuoteServiceId(null);
                      setQuoteDevice('');
                      setQuoteIssue('');
                      setQuoteBudget('');
                      setQuoteDeliveryMode(featuredStore.freeDelivery ? 'entrega' : 'retirada');
                    } else {
                      showToast('Orçamento rápido disponível nas lojas parceiras.');
                    }
                  }}
                  className="snap-start shrink-0 w-[88%] rounded-2xl bg-gradient-to-br from-[#A61C28] to-[#7F1520] px-4 py-4 text-left text-[#FFFFFF] shadow-sm active:scale-[0.985] transition-transform flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#FFFFFF]/85">
                      <Sparkles size={12} strokeWidth={2.2} />
                      Sem compromisso
                    </span>
                    <div className="text-[16px] font-extrabold tracking-[-0.3px] leading-snug mt-0.5">
                      Diagnóstico Grátis
                    </div>
                    <div className="text-[12px] mt-1 text-[#FFFFFF]/85 leading-snug">
                      Orçamento rápido sem compromisso nas lojas parceiras
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[#FFFFFF]/15 border border-[#FFFFFF]/20 flex items-center justify-center shrink-0">
                    <Wrench size={20} strokeWidth={2} className="text-[#FFFFFF]" />
                  </div>
                </button>

                {/* Banner 2: Entrega Express */}
                <button
                  type="button"
                  onClick={() => {
                    const next = homeFilter === 'entrega_gratis' ? 'todos' : 'entrega_gratis';
                    setHomeFilter(next);
                    showToast(
                      next === 'entrega_gratis'
                        ? `Exibindo lojas com Entrega Express em ${selectedCity?.name ?? 'Balsas'}.`
                        : 'Exibindo todas as lojas disponíveis.'
                    );
                  }}
                  className="snap-start shrink-0 w-[88%] rounded-2xl bg-gradient-to-br from-[#111827] to-[#030712] px-4 py-4 text-left text-[#FFFFFF] shadow-sm active:scale-[0.985] transition-transform flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#FDF2F3]/85">
                      <Zap size={12} strokeWidth={2.2} className="text-[#A61C28]" />
                      Até 50 min
                    </span>
                    <div className="text-[16px] font-extrabold tracking-[-0.3px] leading-snug mt-0.5">
                      Entrega Express
                    </div>
                    <div className="text-[12px] mt-1 text-[#FFFFFF]/80 leading-snug">
                      Receba peças e acessórios em até 50 min em {selectedCity?.name ?? 'Balsas'}
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[#A61C28] flex items-center justify-center shrink-0">
                    <Zap size={20} strokeWidth={2} className="text-[#FFFFFF]" />
                  </div>
                </button>

                {/* Banner 3: Garantia de 90 Dias */}
                <button
                  type="button"
                  onClick={() => {
                    const nextCat = selectedCategory === 'Tela' ? null : 'Tela';
                    setSelectedCategory(nextCat);
                    showToast(
                      nextCat
                        ? 'Filtrando assistências com 90 dias de garantia em tela e bateria.'
                        : 'Mostrando todas as categorias.'
                    );
                  }}
                  className="snap-start shrink-0 w-[88%] rounded-2xl bg-gradient-to-br from-[#0F4C5C] to-[#164E63] px-4 py-4 text-left text-[#FFFFFF] shadow-sm active:scale-[0.985] transition-transform flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#FFFFFF]/85">
                      <ShieldCheck size={12} strokeWidth={2.2} />
                      Proteção ZUNET
                    </span>
                    <div className="text-[16px] font-extrabold tracking-[-0.3px] leading-snug mt-0.5">
                      Garantia de 90 Dias
                    </div>
                    <div className="text-[12px] mt-1 text-[#FFFFFF]/85 leading-snug">
                      Segurança total em trocas de tela e bateria
                    </div>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[#FFFFFF]/15 border border-[#FFFFFF]/20 flex items-center justify-center shrink-0">
                    <ShieldCheck size={20} strokeWidth={2} className="text-[#FFFFFF]" />
                  </div>
                </button>
              </div>

              {/* Indicadores de paginação (dots) sincronizados ao scroll */}
              <div className="flex items-center justify-center gap-1.5 mt-2.5" aria-label="Indicadores de destaque">
                {[0, 1, 2].map((idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Ver destaque ${idx + 1}`}
                    onClick={() => {
                      const container = bannerScrollRef.current;
                      const firstChild = container?.firstElementChild as HTMLElement | null;
                      if (!container || !firstChild) return;
                      const slideStride = firstChild.offsetWidth + 12;
                      container.scrollTo({
                        left: idx * slideStride,
                        behavior: 'smooth',
                      });
                      setActiveBannerIndex(idx);
                    }}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      activeBannerIndex === idx
                        ? 'w-5 bg-[#A61C28]'
                        : 'w-1.5 bg-[#D4D4D8] hover:bg-[#A1A1AA]'
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* Filtros Horizontais em Pílula com Ícones */}
            <div className="pt-4">
              <div className="flex gap-2 px-4 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'todos', label: 'Todos', Icon: LayoutGrid },
                    { id: 'proximos', label: 'Mais próximos', Icon: Navigation },
                    { id: 'avaliados', label: 'Melhor avaliados', Icon: Star },
                    { id: 'menor_preco', label: 'Menor preço', Icon: Tag },
                  ] as const
                ).map((pill) => {
                  const active = homeFilter === pill.id;
                  const PillIcon = pill.Icon;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setHomeFilter(pill.id)}
                      className={`h-[38px] px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#030712] text-[#FFFFFF] border border-[#030712]'
                          : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B] hover:border-[#09090B]/30'
                      }`}
                    >
                      <PillIcon
                        size={14}
                        strokeWidth={2.2}
                        className={active ? 'text-[#FFFFFF] shrink-0' : 'text-[#A61C28] shrink-0'}
                      />
                      <span>{pill.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Seção: Lojas e assistências */}
            <div className="px-4 pt-4 pb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[17px] font-extrabold text-[#09090B] tracking-[-0.3px] truncate">
                  Lojas e assistências em {selectedCity?.name ?? 'Balsas'}
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#F4F4F5] text-[#52525B] text-[11px] font-bold tabular-nums shrink-0">
                  {filteredStores.length}
                </span>
              </div>
              {(selectedCategory || homeFilter !== 'todos' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setHomeFilter('todos');
                    setSearchQuery('');
                  }}
                  className="text-[13px] font-bold text-[#A62632] min-h-[44px] px-1 shrink-0"
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="px-4">
              {activeStores.length === 0 ? (
                <EmptyState
                  icon={<StoreIcon size={22} />}
                  title={`Nenhuma loja em ${selectedCity?.name ?? 'esta cidade'} ainda`}
                  description={`Ainda não há lojas ou assistências cadastradas em ${cityLabel}.`}
                  action={
                    <button
                      type="button"
                      onClick={() => setCityPickerOpen(true)}
                      className="w-full h-[44px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[13px] font-bold transition-colors"
                    >
                      Trocar cidade
                    </button>
                  }
                />
              ) : filteredStores.length === 0 ? (
                <EmptyState
                  icon={<StoreIcon size={22} />}
                  title="Nenhuma loja encontrada"
                  description="Tente limpar os filtros ou buscar por outro serviço ou aparelho."
                  action={
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(null);
                        setHomeFilter('todos');
                        setSearchQuery('');
                      }}
                      className="w-full h-[44px] rounded-xl bg-[#09090B] text-[#FFFFFF] text-[13px] font-bold"
                    >
                      Ver todas as lojas
                    </button>
                  }
                />
              ) : (
                <div className="grid grid-cols-2 gap-3 items-stretch">
                  {filteredStores.map(renderStoreCard)}
                </div>
              )}
            </div>
          </main>
        </div>
      )}

      {/* ===================== ABA BUSCA ===================== */}
      {tab === 'busca' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9]">
          <div className="bg-[#FFFFFF] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-3 border-b border-[#E4E4E7] shrink-0">
            <h1 className="text-[20px] font-extrabold tracking-[-0.5px] text-[#09090B]">
              Buscar em {selectedCity?.name ?? 'Balsas'}
            </h1>
            <div className="flex items-center gap-2.5 h-[46px] mt-2.5 pl-4 pr-1.5 rounded-full bg-[#F4F4F5] border border-transparent focus-within:border-[#A62632] focus-within:bg-[#FFFFFF] transition-colors">
              <Search size={18} className="text-[#52525B] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ex.: iPhone 13, troca de tela, bateria"
                aria-label="Buscar serviço ou aparelho"
                className="flex-1 min-w-0 bg-transparent border-0 text-[14.5px] text-[#09090B] placeholder:text-[#52525B] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="w-[44px] h-[44px] flex items-center justify-center text-[#52525B] shrink-0"
                >
                  <X size={18} />
                </button>
              )}
            </div>
            <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className={`h-[40px] px-4 rounded-full text-[13px] font-semibold shrink-0 transition-colors ${
                  selectedCategory === null
                    ? 'bg-[#09090B] text-[#FFFFFF]'
                    : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B]'
                }`}
              >
                Todos
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setSelectedCategory(selectedCategory === c.id ? null : c.id)
                  }
                  className={`h-[40px] px-4 rounded-full text-[13px] font-semibold shrink-0 transition-colors ${
                    selectedCategory === c.id
                      ? 'bg-[#09090B] text-[#FFFFFF]'
                      : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-6 space-y-5">
            <div>
              <div className="text-[14px] font-bold text-[#09090B] mb-2.5">
                Serviços encontrados ({matchingServices.length})
              </div>
              {matchingServices.length === 0 ? (
                <EmptyState
                  icon={<Search size={20} />}
                  title="Nenhum serviço encontrado"
                  description="Tente buscar por outro modelo de aparelho ou categoria."
                />
              ) : (
                <div className="space-y-2.5">
                  {matchingServices.map((srv) => {
                    const store = activeStores.find((s) => s.id === srv.storeId);
                    if (!store) return null;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => setOpenStoreId(store.id)}
                        className="w-full text-left bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#09090B]/25 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-[#09090B] truncate">
                            {srv.name}
                          </div>
                          <div className="text-[12.5px] text-[#52525B] mt-0.5 truncate">
                            {srv.deviceModel} · {store.name}
                          </div>
                          <div className="text-[12px] font-semibold text-[#A62632] mt-1">
                            {srv.warrantyDays} dias de garantia · {srv.estimatedTime}
                          </div>
                        </div>
                        <div className="text-[15px] font-extrabold text-[#09090B] tabular-nums shrink-0">
                          {formatBRL(srv.price)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {filteredStores.length > 0 && (
              <div>
                <div className="text-[14px] font-bold text-[#09090B] mb-2.5">
                  Lojas ({filteredStores.length})
                </div>
                <div className="grid grid-cols-2 gap-3 items-stretch">
                  {filteredStores.map(renderStoreCard)}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== ABA SACOLA ===================== */}
      {tab === 'sacola' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F8F9]">
          <div className="bg-[#FFFFFF] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-3 border-b border-[#E4E4E7] shrink-0">
            <div className="flex items-center h-[44px]">
              <button
                type="button"
                onClick={() => setTab('inicio')}
                aria-label="Voltar ao início"
                className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#09090B]"
              >
                <ChevronLeft size={22} strokeWidth={2} />
              </button>
              <div className="text-[19px] font-extrabold tracking-[-0.4px] text-[#09090B]">
                Sacola
              </div>
            </div>

            <div className="flex gap-1.5 bg-[#F4F4F5] rounded-xl p-1 mt-2">
              <button
                type="button"
                onClick={() => setBagSubTab('itens')}
                className={`flex-1 h-[40px] rounded-lg text-[13.5px] transition-colors ${
                  bagSubTab === 'itens'
                    ? 'bg-[#FFFFFF] text-[#09090B] font-bold border border-[#E4E4E7]'
                    : 'text-[#52525B] font-semibold'
                }`}
              >
                Itens{state.cart.length > 0 ? ` (${state.cart.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setBagSubTab('pedidos')}
                className={`flex-1 h-[40px] rounded-lg text-[13.5px] transition-colors ${
                  bagSubTab === 'pedidos'
                    ? 'bg-[#FFFFFF] text-[#09090B] font-bold border border-[#E4E4E7]'
                    : 'text-[#52525B] font-semibold'
                }`}
              >
                Meus pedidos{clientOrders.length > 0 ? ` (${clientOrders.length})` : ''}
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-6">
            {bagSubTab === 'itens' ? (
              state.cart.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag size={22} />}
                  title="Sua sacola está vazia"
                  description="Escolha uma assistência ou toque em Pedir orçamento para adicionar um serviço."
                  action={
                    <button
                      type="button"
                      onClick={() => setTab('inicio')}
                      className="w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold transition-colors"
                    >
                      Explorar lojas
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {state.cart.map((item) => {
                    const store = state.stores.find((s) => s.id === item.storeId);
                    return (
                      <div
                        key={item.id}
                        className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-[#09090B]">
                            {item.serviceName}
                          </div>
                          <div className="text-[13px] text-[#52525B] mt-0.5">
                            {store?.name ?? 'ZUNET'} · {item.deviceModel}
                          </div>
                          <div className="flex items-center gap-2 mt-2 flex-wrap">
                            <span className="text-[13.5px] font-extrabold text-[#09090B] tabular-nums">
                              {item.price > 0 ? formatBRL(item.price) : 'Sob orçamento'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#FDF2F3] text-[#A62632] text-[11.5px] font-semibold">
                              {item.warrantyDays} dias de garantia
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Remover item"
                          onClick={() => removeFromCart(item.id)}
                          className="w-[44px] h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#52525B] hover:text-[#A62632]"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    );
                  })}

                  <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 space-y-3.5">
                    <div className="text-[13px] font-bold text-[#09090B]">Recebimento</div>
                    <div className="flex gap-2">
                      {(
                        [
                          { id: 'retirada', label: 'Retirar na loja' },
                          { id: 'entrega', label: `Entrega em ${selectedCity?.name ?? 'Balsas'}` },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDeliveryMode(m.id)}
                          className={`flex-1 h-[44px] rounded-xl text-[13px] font-semibold transition-colors ${
                            deliveryMode === m.id
                              ? 'bg-[#09090B] text-[#FFFFFF]'
                              : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {deliveryMode === 'entrega' && (
                      <div className="text-[12.5px] text-[#52525B] bg-[#F8F8F9] border border-[#E4E4E7] rounded-xl p-3">
                        {defaultAddress
                          ? `${defaultAddress.street} — ${defaultAddress.neighborhood}, ${defaultAddress.city}`
                          : `Bairro ${state.selectedNeighborhood}, ${cityLabel}`}
                      </div>
                    )}

                    <label className="block">
                      <span className="text-[13px] font-bold text-[#09090B]">Pagamento</span>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full h-[46px] mt-1.5 px-3 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[14px] text-[#09090B] outline-none focus:border-[#A62632]"
                      >
                        <option value="Pix (instantâneo)">Pix (instantâneo)</option>
                        <option value="Cartão na retirada/entrega">
                          Cartão na retirada/entrega
                        </option>
                        <option value="Dinheiro">Dinheiro</option>
                      </select>
                    </label>

                    <div className="flex justify-between items-center pt-2.5 border-t border-[#E4E4E7] text-[16px]">
                      <span className="font-bold text-[#09090B]">Total</span>
                      <strong className="tabular-nums text-[#09090B]">
                        {cartTotal > 0 ? formatBRL(cartTotal) : 'Sob orçamento'}
                      </strong>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          requestAuth('finalizar seu pedido');
                          return;
                        }
                        checkoutCart({
                          deliveryMode,
                          deliveryAddress: defaultAddress
                            ? `${defaultAddress.street} — ${defaultAddress.neighborhood}`
                            : `${state.selectedNeighborhood} — ${cityLabel}`,
                          paymentMethod,
                        });
                        setBagSubTab('pedidos');
                        showToast('Pedido enviado com sucesso para a loja.');
                      }}
                      className="w-full h-[50px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
                    >
                      Finalizar pedido
                    </button>
                  </div>
                </div>
              )
            ) : isGuest ? (
              <EmptyState
                icon={<ShoppingBag size={22} />}
                title="Entre para acompanhar seus pedidos"
                description="Faça login ou crie uma conta na ZUNET para acompanhar o andamento dos seus reparos."
                action={
                  <button
                    type="button"
                    onClick={goToAuth}
                    className="w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold"
                  >
                    Entrar ou criar conta
                  </button>
                }
              />
            ) : clientOrders.length === 0 ? (
              <EmptyState
                icon={<ShoppingBag size={22} />}
                title="Nenhum pedido ainda"
                description="Seus reparos e orçamentos aparecerão aqui com acompanhamento em tempo real."
                action={
                  <button
                    type="button"
                    onClick={() => setTab('inicio')}
                    className="w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold"
                  >
                    Buscar lojas
                  </button>
                }
              />
            ) : (
              <div className="space-y-3">
                {clientOrders.map((ord) => {
                  const badge = getOrderStatusStyle(ord.status);
                  return (
                    <div
                      key={ord.id}
                      className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="text-[15px] font-bold text-[#09090B] truncate">
                          {ord.serviceName}
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${badge.bg} ${badge.text}`}
                        >
                          {ORDER_STATUS_LABEL[ord.status]}
                        </span>
                      </div>
                      <div className="text-[13px] text-[#52525B] mt-1 tabular-nums">
                        {ord.storeName} ·{' '}
                        {ord.total > 0 ? formatBRL(ord.total) : 'Sob orçamento'} ·{' '}
                        {formatShortDate(ord.createdAt)}
                      </div>

                      <div className="mt-3 flex items-center gap-2">
                        {ord.status === 'pronto' ? (
                          <button
                            type="button"
                            onClick={() => setTrackOrderId(ord.id)}
                            className="h-[44px] px-4 rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[13px] font-bold transition-colors"
                          >
                            Ver como retirar
                          </button>
                        ) : ord.status === 'entregue' ? (
                          ord.reviewed ? (
                            <button
                              type="button"
                              onClick={() => setTrackOrderId(ord.id)}
                              className="h-[44px] px-4 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#09090B] text-[13px] font-bold"
                            >
                              Avaliado · Ver detalhes
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReviewOrderId(ord.id)}
                              className="h-[44px] px-4 rounded-xl border border-[#09090B] bg-[#09090B] text-[#FFFFFF] text-[13px] font-bold"
                            >
                              Avaliar serviço
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTrackOrderId(ord.id)}
                            className="h-[44px] px-4 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#09090B] text-[13px] font-bold"
                          >
                            Acompanhar
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== ABA PERFIL ===================== */}
      {tab === 'perfil' && (
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-[max(16px,env(safe-area-inset-top))] pb-6 bg-[#F8F8F9]">
          <div className="flex items-center justify-between h-[44px]">
            <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#09090B]">
              Perfil
            </h1>
            <span className="text-[12px] font-semibold text-[#52525B]">
              zunet.com.br
            </span>
          </div>

          {isGuest ? (
            <>
              <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-[52px] h-[52px] rounded-2xl bg-[#09090B] text-[#FFFFFF] flex items-center justify-center shrink-0">
                    <User size={24} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold text-[#09090B]">
                      Modo visitante
                    </div>
                    <div className="text-[13px] text-[#52525B] mt-0.5">
                      Entre para pedir, favoritar lojas e acompanhar reparos.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={goToAuth}
                  className="w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14.5px] font-bold transition-colors"
                >
                  Entrar ou criar conta
                </button>
              </div>

              <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl overflow-hidden">
                {[
                  {
                    title: `Cidade: ${cityLabel}`,
                    onClick: () => setCityPickerOpen(true),
                  },
                  {
                    title: 'Termos e privacidade',
                    onClick: () => setProfileSubView('terms'),
                  },
                  {
                    title: 'Cadastrar minha loja na ZUNET',
                    onClick: onStartStoreRegistration,
                  },
                ].map((row, idx, arr) => (
                  <button
                    key={row.title}
                    type="button"
                    onClick={row.onClick}
                    className={`w-full min-h-[52px] px-4 bg-transparent flex items-center justify-between text-left text-[14.5px] font-semibold text-[#09090B] ${
                      idx < arr.length - 1 ? 'border-b border-[#E4E4E7]' : ''
                    }`}
                  >
                    <span>{row.title}</span>
                    <ChevronRight size={18} className="text-[#52525B] shrink-0" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-4 flex items-center gap-3.5">
                <div className="w-[52px] h-[52px] rounded-2xl bg-[#09090B] text-[#FFFFFF] flex items-center justify-center text-[18px] font-extrabold shrink-0">
                  {getInitials(currentUser?.name ?? 'Cliente')}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[16px] font-bold text-[#09090B] truncate">
                    {currentUser?.name}
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-0.5 truncate">
                    {currentUser?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileSubView('edit')}
                  className="h-[40px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[13px] font-semibold text-[#09090B] shrink-0"
                >
                  Editar
                </button>
              </div>

              <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl overflow-hidden">
                {[
                  {
                    title: 'Meus pedidos',
                    sub: 'Acompanhe e avalie',
                    onClick: () => {
                      setTab('sacola');
                      setBagSubTab('pedidos');
                    },
                  },
                  {
                    title: 'Endereços',
                    sub: defaultAddress
                      ? `${defaultAddress.street} · ${cityLabel}`
                      : `Adicionar endereço em ${cityLabel}`,
                    onClick: () => setProfileSubView('addresses'),
                  },
                  {
                    title: 'Formas de pagamento',
                    sub: 'Pix e cartões',
                    onClick: () => setProfileSubView('payments'),
                  },
                  {
                    title: 'Lojas favoritas',
                    sub: `${(currentUser?.favoriteStoreIds ?? []).length} lojas`,
                    onClick: () => setProfileSubView('favorites'),
                  },
                  {
                    title: 'Garantias',
                    sub: 'Certificados dos seus reparos',
                    onClick: () => setProfileSubView('warranties'),
                  },
                ].map((row, idx, arr) => (
                  <button
                    key={row.title}
                    type="button"
                    onClick={row.onClick}
                    className={`w-full min-h-[54px] px-4 py-2.5 bg-transparent flex items-center justify-between text-left ${
                      idx < arr.length - 1 ? 'border-b border-[#E4E4E7]' : ''
                    }`}
                  >
                    <span className="min-w-0 pr-2">
                      <span className="block text-[14.5px] font-semibold text-[#09090B]">
                        {row.title}
                      </span>
                      <span className="block text-[12px] text-[#52525B] font-medium mt-0.5 truncate">
                        {row.sub}
                      </span>
                    </span>
                    <ChevronRight size={18} className="text-[#52525B] shrink-0" />
                  </button>
                ))}
              </div>

              <div className="mt-3 bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl overflow-hidden">
                {[
                  {
                    title: `Cidade: ${cityLabel}`,
                    onClick: () => setCityPickerOpen(true),
                  },
                  {
                    title: 'Notificações',
                    onClick: () => setNotificationsOpen(true),
                  },
                  {
                    title: 'Ajuda e suporte',
                    onClick: () => setProfileSubView('help'),
                  },
                  {
                    title: 'Termos e privacidade',
                    onClick: () => setProfileSubView('terms'),
                  },
                  {
                    title: 'Cadastrar minha loja na ZUNET',
                    onClick: onStartStoreRegistration,
                  },
                ].map((row, idx, arr) => (
                  <button
                    key={row.title}
                    type="button"
                    onClick={row.onClick}
                    className={`w-full min-h-[52px] px-4 bg-transparent flex items-center justify-between text-left text-[14.5px] font-semibold text-[#09090B] ${
                      idx < arr.length - 1 ? 'border-b border-[#E4E4E7]' : ''
                    }`}
                  >
                    <span>{row.title}</span>
                    <ChevronRight size={18} className="text-[#52525B] shrink-0" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-[46px] mt-3 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#A62632] text-[14.5px] font-bold hover:bg-[#FDF2F3] transition-colors"
              >
                Sair da conta
              </button>
            </>
          )}
        </div>
      )}

      {/* ===================== BOTTOM NAVIGATION FIXA ===================== */}
      <nav
        aria-label="Navegação principal ZUNET"
        className="shrink-0 w-full min-h-[68px] pb-[calc(10px+env(safe-area-inset-bottom))] bg-[#FFFFFF] border-t border-[#E4E4E7] flex px-2 pt-1.5 z-30"
      >
        {(
          [
            {
              id: 'inicio',
              label: 'Início',
              icon: <Home size={21} strokeWidth={1.9} />,
            },
            {
              id: 'busca',
              label: 'Busca',
              icon: <Search size={21} strokeWidth={1.9} />,
            },
            {
              id: 'sacola',
              label: 'Sacola',
              icon: <ShoppingBag size={21} strokeWidth={1.9} />,
              badge: sacolaBadgeCount,
            },
            {
              id: 'perfil',
              label: 'Perfil',
              icon: <User size={21} strokeWidth={1.9} />,
            },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                if (item.id === 'sacola' && state.cart.length > 0) {
                  setBagSubTab('itens');
                }
              }}
              className={`relative flex-1 h-[52px] flex flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                active
                  ? 'font-bold text-[#A62632]'
                  : 'font-medium text-[#52525B] hover:text-[#09090B]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {'badge' in item && item.badge > 0 && (
                <span className="absolute top-0.5 left-[calc(50%+8px)] min-w-[18px] h-[18px] px-1 rounded-full bg-[#A62632] text-[#FFFFFF] text-[10.5px] font-bold flex items-center justify-center tabular-nums ring-2 ring-[#FFFFFF]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ===================== MODAL SELETOR DE CIDADE ===================== */}
      {cityPickerOpen && (
        <div
          onClick={() => setCityPickerOpen(false)}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-[#FFFFFF] rounded-t-3xl p-4 pb-[calc(24px+env(safe-area-inset-bottom))] max-h-[82dvh] flex flex-col border-t border-[#E4E4E7]"
          >
            <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto mb-3 shrink-0" />
            <div className="flex items-center justify-between mb-3 shrink-0">
              <div>
                <div className="text-[17px] font-extrabold text-[#09090B]">
                  Escolher cidade
                </div>
                <div className="text-[12.5px] text-[#52525B]">
                  Atual: {cityLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCityPickerOpen(false)}
                aria-label="Fechar"
                className="w-[44px] h-[44px] -mr-2 flex items-center justify-center text-[#52525B]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain space-y-4 pr-0.5">
              {/* Cidades */}
              <div className="space-y-1.5">
                <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                  Cidades atendidas
                </div>
                {state.cities.map((city) => {
                  const isBalsas =
                    city.id === 'city-balsas-ma' ||
                    (city.name
                      .normalize('NFD')
                      .replace(/[\u0300-\u036f]/g, '')
                      .trim()
                      .toLowerCase() === 'balsas' &&
                      city.uf.toUpperCase() === 'MA');
                  const isSelected = isBalsas && selectedCity?.id === city.id;
                  const isComingSoon = !isBalsas || !city.available;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        if (isComingSoon) {
                          setCityPickerOpen(false);
                          setComingSoonCityLabel(`${city.name} - ${city.uf}`);
                          return;
                        }
                        selectCity(city.id);
                        setCityPickerOpen(false);
                        showToast(`Cidade alterada para ${city.name} - ${city.uf}.`);
                      }}
                      className={`w-full h-[48px] px-3.5 rounded-xl flex items-center justify-between text-[14px] font-semibold transition-colors ${
                        isSelected
                          ? 'bg-[#09090B] text-[#FFFFFF]'
                          : isComingSoon
                          ? 'bg-[#F8F8F9] border border-[#E4E4E7] text-[#52525B] hover:border-[#A62632]/40'
                          : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B] hover:border-[#A62632]'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <MapPin
                          size={15}
                          className={
                            isSelected
                              ? 'text-[#FFFFFF]'
                              : isComingSoon
                              ? 'text-[#52525B]'
                              : 'text-[#A62632]'
                          }
                        />
                        <span>
                          {city.name} - {city.uf}
                        </span>
                      </span>
                      {isSelected ? (
                        <Check size={16} strokeWidth={2.5} />
                      ) : isComingSoon ? (
                        <span className="text-[11px] font-semibold text-[#52525B]">
                          Em breve
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>

              {onOpenCitySelect && (
                <button
                  type="button"
                  onClick={() => {
                    setCityPickerOpen(false);
                    onOpenCitySelect();
                  }}
                  className="w-full h-[44px] rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] text-[#09090B] text-[13px] font-bold"
                >
                  Buscar outra cidade por GPS
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== POP-UP EM BREVE: OUTRAS CIDADES ===================== */}
      {comingSoonCityLabel && (
        <div
          onClick={() => {
            setComingSoonCityLabel(null);
            const balsas = state.cities.find((c) => c.id === 'city-balsas-ma');
            if (balsas) selectCity(balsas.id);
          }}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/55 z-50 flex items-center justify-center p-5"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="city-coming-soon-title"
            className="w-full max-w-[330px] bg-[#FFFFFF] border border-[#E4E4E7] rounded-3xl p-6 text-center shadow-xl"
          >
            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF2F3] text-[#A62632] text-[13px] font-bold">
              <span aria-hidden="true">📍</span>
              <span>{comingSoonCityLabel}</span>
            </div>

            <h3
              id="city-coming-soon-title"
              className="mt-3 text-[20px] font-extrabold text-[#09090B] tracking-[-0.4px]"
            >
              Em breve!
            </h3>

            <p className="mt-2 text-[14px] text-[#52525B] leading-relaxed">
              Estamos preparando nossa chegada à sua cidade. Aguarde novidades!
            </p>

            <button
              type="button"
              onClick={() => {
                setComingSoonCityLabel(null);
                const balsas = state.cities.find((c) => c.id === 'city-balsas-ma');
                if (balsas) selectCity(balsas.id);
              }}
              className="mt-5 w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-bold transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}

      {/* ===================== MODAL PEDIR ORÇAMENTO -> SACOLA ===================== */}
      {quoteStore && (() => {
        const storeActiveServices = state.services.filter(
          (s) => s.storeId === quoteStore.id && s.active
        );
        const parsedBudget = Number(quoteBudget.replace(/\./g, '').replace(',', '.'));
        const validBudget = !Number.isNaN(parsedBudget) && parsedBudget > 0 ? parsedBudget : 0;

        return (
          <div
            onClick={() => setQuoteStore(null)}
            className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (!quoteDevice.trim() || !quoteIssue.trim()) return;
                addQuoteToCart({
                  storeId: quoteStore.id,
                  deviceModel: quoteDevice.trim(),
                  serviceName: quoteIssue.trim(),
                  price: validBudget,
                  estimatedTime: quoteStore.etaText,
                  warrantyDays: quoteStore.defaultWarrantyDays ?? 90,
                });
                setQuoteStore(null);
                showToast(`Orçamento adicionado à Sacola (${quoteStore.name}).`);
              }}
              className="w-full bg-[#FFFFFF] rounded-t-3xl px-5 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 max-h-[86dvh] overflow-y-auto overscroll-contain border-t border-[#E4E4E7]"
            >
              <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto" />
              <div className="flex items-start justify-between gap-2 pt-1">
                <div>
                  <div className="text-[18px] font-extrabold text-[#09090B] tracking-[-0.3px]">
                    Pedir orçamento
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-0.5">
                    {quoteStore.name} · resposta em até {quoteStore.etaText}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteStore(null)}
                  aria-label="Fechar"
                  className="w-[44px] h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#52525B]"
                >
                  <X size={20} />
                </button>
              </div>

              {storeActiveServices.length > 0 && (
                <div>
                  <div className="text-[12.5px] font-bold text-[#09090B] mb-1.5">
                    Serviços populares da loja
                  </div>
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {storeActiveServices.map((srv) => {
                      const active = quoteServiceId === srv.id;
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => {
                            setQuoteServiceId(srv.id);
                            setQuoteIssue(srv.name);
                            if (!quoteDevice.trim()) setQuoteDevice(srv.deviceModel);
                            setQuoteBudget(String(srv.price));
                          }}
                          className={`shrink-0 min-h-[44px] px-3 py-1.5 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#09090B] border-[#09090B] text-[#FFFFFF]'
                              : 'bg-[#F8F8F9] border-[#E4E4E7] text-[#09090B]'
                          }`}
                        >
                          <div className="text-[12.5px] font-bold leading-tight whitespace-nowrap">
                            {srv.name}
                          </div>
                          <div
                            className={`text-[12px] font-bold tabular-nums mt-0.5 ${
                              active ? 'text-[#FDF2F3]' : 'text-[#A62632]'
                            }`}
                          >
                            {formatBRL(srv.price)}
                          </div>
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => {
                        setQuoteServiceId(null);
                        setQuoteBudget('');
                      }}
                      className={`shrink-0 min-h-[44px] px-3 py-1.5 rounded-xl border text-left transition-colors ${
                        quoteServiceId === null
                          ? 'bg-[#09090B] border-[#09090B] text-[#FFFFFF]'
                          : 'bg-[#F8F8F9] border-[#E4E4E7] text-[#09090B]'
                      }`}
                    >
                      <div className="text-[12.5px] font-bold leading-tight whitespace-nowrap">
                        Outro reparo
                      </div>
                      <div
                        className={`text-[12px] font-semibold mt-0.5 ${
                          quoteServiceId === null ? 'text-[#FFFFFF]/80' : 'text-[#52525B]'
                        }`}
                      >
                        Sob orçamento
                      </div>
                    </button>
                  </div>
                </div>
              )}

              <label className="block">
                <span className="text-[13px] font-bold text-[#09090B]">
                  Modelo do aparelho
                </span>
                <input
                  type="text"
                  required
                  value={quoteDevice}
                  onChange={(e) => setQuoteDevice(e.target.value)}
                  placeholder="Ex.: iPhone 13, Galaxy A54, Redmi Note 13"
                  className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[14.5px] text-[#09090B] placeholder:text-[#52525B] outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-bold text-[#09090B]">
                  Descreva o serviço ou defeito
                </span>
                <textarea
                  required
                  rows={2}
                  value={quoteIssue}
                  onChange={(e) => setQuoteIssue(e.target.value)}
                  placeholder="Ex.: Tela trincada, bateria descarregando rápido ou conector"
                  className="w-full mt-1.5 p-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[14.5px] text-[#09090B] placeholder:text-[#52525B] outline-none resize-none"
                />
              </label>

              <div>
                <div className="text-[13px] font-bold text-[#09090B] mb-1.5">
                  Atendimento
                </div>
                <div className="flex gap-2">
                  {(
                    [
                      { id: 'retirada', label: 'Levar na loja' },
                      {
                        id: 'entrega',
                        label: quoteStore.freeDelivery
                          ? 'Busca e entrega grátis'
                          : 'Busca e entrega',
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setQuoteDeliveryMode(opt.id)}
                      className={`flex-1 h-[42px] rounded-xl text-[13px] font-semibold transition-colors ${
                        quoteDeliveryMode === opt.id
                          ? 'bg-[#09090B] text-[#FFFFFF]'
                          : 'bg-[#F4F4F5] text-[#09090B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-[#FDF2F3] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] font-bold text-[#A62632]">
                    {validBudget > 0 ? 'Valor de referência' : 'Orçamento sem compromisso'}
                  </div>
                  <div className="text-[11.5px] text-[#52525B]">
                    {validBudget > 0
                      ? 'Confirmado pela assistência na análise'
                      : 'A loja retorna o valor antes do reparo'}
                  </div>
                </div>
                <div className="text-[15px] font-extrabold text-[#09090B] tabular-nums whitespace-nowrap">
                  {validBudget > 0 ? formatBRL(validBudget) : 'Sob orçamento'}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
              >
                Adicionar à sacola
              </button>
            </form>
          </div>
        );
      })()}

      {/* ===================== MODAL VISITANTE ===================== */}
      {authPromptReason && (
        <div
          onClick={() => setAuthPromptReason(null)}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-[#FFFFFF] rounded-t-3xl p-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3 border-t border-[#E4E4E7]"
          >
            <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto mb-1" />
            <div className="text-[18px] font-extrabold text-[#09090B]">
              Entre para continuar
            </div>
            <p className="text-[14px] text-[#52525B] leading-relaxed">
              Crie uma conta ou entre para {authPromptReason} na ZUNET.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={goToAuth}
                className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-bold transition-colors"
              >
                Entrar ou criar conta
              </button>
              <button
                type="button"
                onClick={() => setAuthPromptReason(null)}
                className="w-full h-[44px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#09090B] text-[14px] font-semibold"
              >
                Agora não
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TOAST FEEDBACK ===================== */}
      {toastMessage && (
        <div className="absolute top-[74px] left-4 right-4 z-50 bg-[#09090B] text-[#FFFFFF] text-[13px] font-semibold rounded-2xl px-4 py-3 shadow-lg flex items-center justify-between gap-2">
          <span className="truncate">{toastMessage}</span>
          <button
            type="button"
            onClick={() => {
              setToastMessage(null);
              setTab('sacola');
              setBagSubTab('itens');
            }}
            className="px-2.5 py-1 rounded-full bg-[#A62632] text-[#FFFFFF] text-[12px] font-bold whitespace-nowrap shrink-0"
          >
            Ver sacola
          </button>
        </div>
      )}
    </MobileShell>
  );
}
