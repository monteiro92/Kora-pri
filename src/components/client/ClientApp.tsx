import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Heart,
  Home,
  MapPin,
  MonitorSmartphone,
  Search,
  ShoppingBag,
  Smartphone,
  Store as StoreIcon,
  TabletSmartphone,
  Trash2,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { BALSAS_NEIGHBORHOODS } from '../../data/seedData';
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

const CATEGORIES: { id: ServiceCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'Tela', label: 'Tela', icon: <MonitorSmartphone size={22} strokeWidth={1.8} /> },
  {
    id: 'Bateria',
    label: 'Bateria',
    icon: <BatteryCharging size={22} strokeWidth={1.8} />,
  },
  { id: 'Reparos', label: 'Reparos', icon: <Wrench size={22} strokeWidth={1.8} /> },
  {
    id: 'Acessórios',
    label: 'Acessórios',
    icon: <Headphones size={22} strokeWidth={1.8} />,
  },
  { id: 'iPhone', label: 'iPhone', icon: <Smartphone size={22} strokeWidth={1.8} /> },
  {
    id: 'Samsung',
    label: 'Samsung',
    icon: <TabletSmartphone size={22} strokeWidth={1.8} />,
  },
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
    logout,
    exitGuestMode,
    setSelectedNeighborhood,
    toggleFavoriteStore,
    removeFromCart,
    checkoutCart,
    requestStoreQuote,
  } = useKora();

  const isGuest = !currentUser && state.guestMode;
  const cityLabel = selectedCity
    ? `${selectedCity.name} - ${selectedCity.uf}`
    : 'Balsas - MA';

  const handleLogout = onLogout ?? logout;

  const [tab, setTab] = useState<ClientTab>('inicio');
  const [bagSubTab, setBagSubTab] = useState<'itens' | 'pedidos'>('pedidos');

  // Filtros Início / Busca
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | null>(null);
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('todos');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);

  // Modal de orçamento rápido ("Pedir orçamento")
  const [quoteStore, setQuoteStore] = useState<Store | null>(null);
  const [quoteServiceId, setQuoteServiceId] = useState<string | null>(null);
  const [quoteDevice, setQuoteDevice] = useState('');
  const [quoteIssue, setQuoteIssue] = useState('');
  const [quoteBudget, setQuoteBudget] = useState('');
  const [quoteDeliveryMode, setQuoteDeliveryMode] = useState<DeliveryMode>('retirada');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2800);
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

  // Apenas lojas com status 'ativa' aparecem para o cliente
  const activeStores = useMemo(
    () => state.stores.filter((s) => s.status === 'ativa'),
    [state.stores]
  );

  const clientOrders = useMemo(
    () => state.orders.filter((o) => o.clientId === currentUser?.id),
    [state.orders, currentUser?.id]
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

      if (selectedCategory) {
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
        if (!matchStore && !matchSrv) return false;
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
      // Padrão: Premium em destaque primeiro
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
      if (selectedCategory && srv.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        srv.name.toLowerCase().includes(q) ||
        srv.deviceModel.toLowerCase().includes(q) ||
        srv.category.toLowerCase().includes(q)
      );
    });
  }, [state.services, activeStores, searchQuery, selectedCategory]);

  const openStore = openStoreId
    ? activeStores.find((s) => s.id === openStoreId) ?? null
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
        className="bg-white border border-[#ECEEF2] rounded-[20px] p-3.5 shadow-[0_2px_10px_rgba(22,24,29,0.04)] transition-all hover:border-[#D7DBE3] active:scale-[0.995] cursor-pointer"
      >
        <div className="flex gap-3">
          <div className="shrink-0 pt-0.5">
            <StoreAvatar store={store} size="lg" />
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-1">
              <div className="flex items-center gap-1.5 flex-wrap text-left min-w-0">
                <span className="text-[16px] font-bold text-[#16181D] tracking-[-0.2px] truncate">
                  {store.name}
                </span>
                {store.verified && <VerifiedBadge />}
                {isNewStore && (
                  <span className="inline-flex items-center h-[20px] px-2 rounded-full bg-[#FFF2F3] text-[var(--brand)] text-[11px] font-bold shrink-0 whitespace-nowrap">
                    Novo
                  </span>
                )}
              </div>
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
                className="w-[44px] h-[44px] -mt-2.5 -mr-2.5 -mb-2.5 flex items-center justify-center shrink-0 rounded-full hover:bg-[#FFF2F3] transition-colors"
              >
                <Heart
                  size={20}
                  strokeWidth={1.9}
                  className={isFav ? 'text-[var(--brand)]' : 'text-[#8C929C]'}
                  fill={isFav ? 'var(--brand)' : 'none'}
                />
              </button>
            </div>

            <div className="w-full text-left">
              <div className="text-[12.5px] text-[#5F6368] mt-0.5 truncate">
                {store.rating !== null ? (
                  <>
                    <span className="text-[#E59A00] font-bold tabular-nums">
                      ★ {store.rating.toFixed(1).replace('.', ',')}
                    </span>{' '}
                    <span className="tabular-nums">
                      ({store.reviewCount} avaliações)
                    </span>{' '}
                    · {store.categoryLabel}
                  </>
                ) : (
                  <span>{store.categoryLabel}</span>
                )}
              </div>

              <div className="text-[12.5px] text-[#5F6368] mt-1 tabular-nums truncate">
                {store.distanceKm.toFixed(1).replace('.', ',')} km · {store.etaText}
                {store.freeDelivery ? (
                  <>
                    {' '}
                    ·{' '}
                    <span className="text-[#15803D] font-semibold">
                      Entrega grátis
                    </span>
                  </>
                ) : (
                  <> · Retirada na loja</>
                )}
              </div>

              <div className="flex items-center gap-2 mt-2 text-[12px] font-semibold flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-[#E8F8EE] text-[#15803D] whitespace-nowrap">
                  {warrantyDays} dias de garantia
                </span>
                {summary.minPrice !== null ? (
                  <span className="text-[#16181D] font-bold tabular-nums whitespace-nowrap">
                    a partir de {formatBRL(summary.minPrice)}
                  </span>
                ) : (
                  <span className="text-[#5F6368] font-semibold whitespace-nowrap">
                    Sob orçamento
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!currentUser) {
              requestAuth('pedir um orçamento');
              return;
            }
            setQuoteStore(store);
            setQuoteServiceId(null);
            setQuoteDevice('');
            setQuoteIssue('');
            setQuoteBudget('');
            setQuoteDeliveryMode(store.freeDelivery ? 'entrega' : 'retirada');
          }}
          className="w-full h-[44px] mt-3 rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] active:scale-[0.985] text-white text-[14px] font-bold tracking-[-0.1px] transition-all flex items-center justify-center"
        >
          Pedir orçamento
        </button>
      </article>
    );
  };

  // Subtelas em tela cheia (ocultam menu inferior)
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
            className="absolute inset-0 bg-black/45 z-50 flex items-end"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-white rounded-t-[20px] p-5 pb-6 space-y-3"
            >
              <div className="text-[18px] font-extrabold text-[#16181D]">
                Entre para continuar
              </div>
              <p className="text-[14px] text-[#5F6368] leading-relaxed">
                Crie uma conta ou entre para {authPromptReason} no Kora.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={goToAuth}
                  className="w-full h-[50px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[15px] font-bold"
                >
                  Entrar ou criar conta
                </button>
                <button
                  type="button"
                  onClick={() => setAuthPromptReason(null)}
                  className="w-full h-[46px] rounded-[14px] border border-[#D5D8DF] bg-white text-[#16181D] text-[14px] font-semibold"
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
  const defaultAddress =
    currentUser?.addresses?.find((a) => a.isDefault) ??
    currentUser?.addresses?.[0];

  return (
    <MobileShell>
      {/* ===================== ABA INÍCIO ===================== */}
      {tab === 'inicio' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F7F8FA]">
          <header className="bg-white/95 backdrop-blur-md px-4 pt-[max(18px,env(safe-area-inset-top))] pb-3 border-b border-[#EEF0F4] shrink-0">
            <div className="flex items-center justify-between gap-2 h-[44px]">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory(null);
                  setHomeFilter('todos');
                  setSearchQuery('');
                }}
                aria-label="Início Kora"
                className="min-h-[44px] flex items-center shrink-0"
              >
                <img
                  src="/assets/aistudio/logo-red_503d6ebf.svg"
                  alt="Kora"
                  className="h-[34px] w-auto object-contain select-none"
                />
              </button>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCityPickerOpen(true)}
                  className="h-[44px] px-3.5 rounded-full bg-[#F2F3F7] hover:bg-[#EAECEF] transition-colors flex items-center gap-1.5 text-[13px] font-semibold text-[#16181D] whitespace-nowrap"
                >
                  <MapPin size={15} strokeWidth={2.1} className="text-[var(--brand)] shrink-0" />
                  <span>
                    {state.selectedNeighborhood === 'Centro'
                      ? cityLabel
                      : `${state.selectedNeighborhood}, ${selectedCity?.name ?? 'Balsas'}`}
                  </span>
                  <ChevronDown size={14} className="text-[#6E737D] shrink-0" />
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
                  className="relative w-[44px] h-[44px] rounded-full bg-[#F2F3F7] hover:bg-[#EAECEF] transition-colors flex items-center justify-center shrink-0 text-[#16181D]"
                >
                  <Bell size={20} strokeWidth={1.9} />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-[var(--brand)] ring-2 ring-[#F2F3F7]" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 h-[46px] mt-2.5 pl-4 pr-1.5 rounded-full bg-[#F2F3F7] border border-transparent focus-within:border-[var(--brand)] focus-within:bg-white transition-colors">
              <Search size={19} strokeWidth={2} className="text-[#6E737D] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar loja, produto ou serviço"
                aria-label="Buscar loja, produto ou serviço"
                className="flex-1 min-w-0 bg-transparent border-0 text-[15px] text-[#16181D] placeholder:text-[#6E737D] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="w-[44px] h-[44px] flex items-center justify-center text-[#6E737D] shrink-0"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </header>

          <main className="flex-1 min-h-0 overflow-y-auto pt-3.5 pb-6">
            {/* Categorias em scroll horizontal com fade suave na borda direita */}
            <div className="relative">
              <div className="flex gap-2.5 px-4 pr-10 overflow-x-auto no-scrollbar">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategory(active ? null : cat.id)
                      }
                      className={`shrink-0 w-[80px] h-[78px] rounded-[18px] border flex flex-col items-center justify-center gap-1.5 text-[12px] font-semibold transition-all active:scale-[0.96] ${
                        active
                          ? 'bg-[#16181D] border-[#16181D] text-white shadow-[0_4px_12px_rgba(22,24,29,0.16)]'
                          : 'bg-white border-[#ECEEF2] text-[#16181D] shadow-[0_1px_4px_rgba(22,24,29,0.03)]'
                      }`}
                    >
                      <span
                        className={`w-9 h-9 rounded-[12px] flex items-center justify-center ${
                          active
                            ? 'bg-white/12 text-white'
                            : 'bg-[#FFF2F3] text-[var(--brand)]'
                        }`}
                      >
                        {cat.icon}
                      </span>
                      <span className="leading-none">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 bottom-0 w-10 bg-gradient-to-l from-[#F7F8FA] via-[#F7F8FA]/80 to-transparent"
              />
            </div>

            {/* Banner promocional vermelho */}
            {state.banner.active && (
              <div className="mx-4 mt-3.5 min-h-[84px] rounded-[20px] bg-[var(--brand)] flex items-center justify-between gap-3 px-4 py-3 text-white shadow-[0_6px_18px_rgba(230,57,70,0.22)]">
                <div className="min-w-0">
                  <div className="text-[16px] font-extrabold tracking-[-0.3px] leading-snug">
                    {state.banner.title}
                  </div>
                  <div className="text-[12.5px] mt-0.5 text-white/90 leading-snug">
                    {state.banner.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setHomeFilter(
                      homeFilter === 'entrega_gratis' ? 'todos' : 'entrega_gratis'
                    )
                  }
                  className="h-[44px] px-4 rounded-full bg-white text-[var(--brand)] text-[13px] font-bold shrink-0 whitespace-nowrap shadow-[0_2px_6px_rgba(0,0,0,0.08)] active:scale-[0.97] transition-transform"
                >
                  {homeFilter === 'entrega_gratis'
                    ? 'Ver todas'
                    : state.banner.ctaLabel}
                </button>
              </div>
            )}

            {/* Filtros em scroll horizontal */}
            <div className="relative pt-4">
              <div className="flex gap-2 px-4 pr-10 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'todos', label: 'Todos' },
                    { id: 'proximos', label: 'Mais próximos' },
                    { id: 'avaliados', label: 'Melhor avaliados' },
                    { id: 'menor_preco', label: 'Menor preço' },
                    { id: 'entrega_gratis', label: 'Entrega grátis' },
                  ] as const
                ).map((pill) => {
                  const active = homeFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setHomeFilter(pill.id)}
                      className={`h-[44px] px-4 rounded-full text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-[#16181D] text-white'
                          : 'bg-white border border-[#E6E8EE] text-[#16181D]'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-4 bottom-0 w-10 bg-gradient-to-l from-[#F7F8FA] via-[#F7F8FA]/80 to-transparent"
              />
            </div>

            {/* Seção: Lojas e assistências em Balsas */}
            <div className="px-4 pt-4 pb-2.5 flex items-center justify-between">
              <h2 className="text-[17px] font-extrabold text-[#16181D] tracking-[-0.3px]">
                Lojas e assistências em {selectedCity?.name ?? 'Balsas'}
              </h2>
              {(selectedCategory || homeFilter !== 'todos' || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setHomeFilter('todos');
                    setSearchQuery('');
                  }}
                  className="text-[13px] font-bold text-[var(--brand)] min-h-[44px] px-1"
                >
                  Limpar
                </button>
              )}
            </div>

            <div className="px-4 space-y-3">
              {filteredStores.length === 0 ? (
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
                      className="w-full h-[44px] rounded-[14px] bg-[#16181D] text-white text-[13px] font-bold"
                    >
                      Ver todas as lojas
                    </button>
                  }
                />
              ) : (
                filteredStores.map(renderStoreCard)
              )}
            </div>
          </main>
        </div>
      )}

      {/* ===================== ABA BUSCA ===================== */}
      {tab === 'busca' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="bg-white px-4 pt-5 pb-3 border-b border-[#ECEDF0] shrink-0">
            <h1 className="text-[20px] font-extrabold tracking-[-0.5px]">
              Buscar em Balsas
            </h1>
            <div className="flex items-center gap-2.5 h-[48px] mt-2.5 pl-3.5 pr-1.5 rounded-[14px] bg-[#F4F5F7] border border-[#E3E4E8] focus-within:border-[var(--brand)] focus-within:bg-white transition-colors">
              <Search size={20} className="text-[#5F6368] shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ex.: iPhone 13, troca de tela, bateria"
                aria-label="Buscar serviço ou aparelho"
                className="flex-1 min-w-0 bg-transparent border-0 text-[15px] text-[#16181D] outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="w-[44px] h-[44px] flex items-center justify-center text-[#5F6368] shrink-0"
                >
                  <X size={18} />
                </button>
              )}
            </div>
            <div className="flex gap-2 mt-2.5 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className={`h-[44px] px-3.5 rounded-[22px] text-[13px] font-semibold shrink-0 ${
                  selectedCategory === null
                    ? 'bg-[#16181D] text-white'
                    : 'bg-white border border-[#E3E4E8]'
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
                  className={`h-[44px] px-3.5 rounded-[22px] text-[13px] font-semibold shrink-0 ${
                    selectedCategory === c.id
                      ? 'bg-[#16181D] text-white'
                      : 'bg-white border border-[#E3E4E8]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-6 space-y-5">
            <div>
              <div className="text-[14px] font-bold text-[#16181D] mb-2">
                Serviços encontrados ({matchingServices.length})
              </div>
              {matchingServices.length === 0 ? (
                <EmptyState
                  icon={<Search size={20} />}
                  title="Nenhum serviço encontrado"
                  description="Tente buscar por outro modelo de aparelho ou categoria."
                />
              ) : (
                <div className="space-y-2">
                  {matchingServices.map((srv) => {
                    const store = activeStores.find((s) => s.id === srv.storeId);
                    if (!store) return null;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => setOpenStoreId(store.id)}
                        className="w-full text-left bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-[#16181D] truncate">
                            {srv.name}
                          </div>
                          <div className="text-[12px] text-[#5F6368] mt-0.5 truncate">
                            {srv.deviceModel} · {store.name}
                          </div>
                          <div className="text-[12px] font-semibold text-[#17692F] mt-1">
                            {srv.warrantyDays} dias de garantia · {srv.estimatedTime}
                          </div>
                        </div>
                        <div className="text-[15px] font-extrabold text-[#16181D] tabular-nums shrink-0">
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
                <div className="text-[14px] font-bold text-[#16181D] mb-2">
                  Lojas ({filteredStores.length})
                </div>
                <div className="space-y-2.5">{filteredStores.map(renderStoreCard)}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== ABA SACOLA ===================== */}
      {tab === 'sacola' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="px-4 pt-5 pb-2 shrink-0">
            <div className="flex items-center h-[44px]">
              <button
                type="button"
                onClick={() => setTab('inicio')}
                aria-label="Voltar ao início"
                className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
              >
                <ChevronLeft size={22} strokeWidth={2} />
              </button>
              <div className="text-[18px] font-extrabold tracking-[-0.4px]">
                Sacola
              </div>
            </div>

            <div className="flex gap-1.5 bg-[#EEF0F3] rounded-[14px] p-1 mt-1.5">
              <button
                type="button"
                onClick={() => setBagSubTab('itens')}
                className={`flex-1 h-[44px] rounded-[11px] text-[14px] transition-colors ${
                  bagSubTab === 'itens'
                    ? 'bg-white text-[#16181D] font-bold shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-[#5F6368] font-semibold'
                }`}
              >
                Itens{state.cart.length > 0 ? ` · ${state.cart.length}` : ''}
              </button>
              <button
                type="button"
                onClick={() => setBagSubTab('pedidos')}
                className={`flex-1 h-[44px] rounded-[11px] text-[14px] transition-colors ${
                  bagSubTab === 'pedidos'
                    ? 'bg-white text-[#16181D] font-bold shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                    : 'text-[#5F6368] font-semibold'
                }`}
              >
                Meus pedidos
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-2 pb-6">
            {isGuest ? (
              <div className="mt-2">
                <EmptyState
                  icon={<ShoppingBag size={22} />}
                  title="Entre para fazer e acompanhar pedidos"
                  description="Você está navegando sem conta. Entre ou crie sua conta para pedir serviços e acompanhar o reparo."
                  action={
                    <button
                      type="button"
                      onClick={goToAuth}
                      className="w-full h-[48px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
                    >
                      Entrar ou criar conta
                    </button>
                  }
                />
              </div>
            ) : bagSubTab === 'itens' ? (
              state.cart.length === 0 ? (
                <div className="mt-2">
                  <EmptyState
                    icon={<ShoppingBag size={22} />}
                    title="Sua sacola está vazia"
                    description="Escolha uma loja em Balsas e adicione um reparo ou acessório."
                    action={
                      <button
                        type="button"
                        onClick={() => setTab('inicio')}
                        className="w-full h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
                      >
                        Explorar lojas
                      </button>
                    }
                  />
                </div>
              ) : (
                <div className="space-y-3 mt-1">
                  {state.cart.map((item) => {
                    const store = state.stores.find((s) => s.id === item.storeId);
                    return (
                      <div
                        key={item.id}
                        className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold">
                            {item.serviceName}
                          </div>
                          <div className="text-[13px] text-[#5F6368] mt-0.5">
                            {store?.name} · {item.deviceModel}
                          </div>
                          <div className="text-[13px] font-bold text-[#16181D] mt-1.5 tabular-nums">
                            {formatBRL(item.price)} ·{' '}
                            <span className="text-[#17692F] font-semibold">
                              {item.warrantyDays} dias de garantia
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Remover item"
                          onClick={() => removeFromCart(item.id)}
                          className="w-[44px] h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#5F6368] hover:text-[#A8203A]"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    );
                  })}

                  <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 space-y-3">
                    <div className="text-[13px] font-bold">Recebimento</div>
                    <div className="flex gap-2">
                      {(
                        [
                          { id: 'retirada', label: 'Retirar na loja' },
                          { id: 'entrega', label: 'Entrega em Balsas' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setDeliveryMode(m.id)}
                          className={`flex-1 h-[44px] rounded-[12px] text-[13px] font-semibold ${
                            deliveryMode === m.id
                              ? 'bg-[#16181D] text-white'
                              : 'bg-white border border-[#D5D8DF] text-[#16181D]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {deliveryMode === 'entrega' && (
                      <div className="text-[12px] text-[#5F6368] bg-[#FAFAFB] border border-[#E3E4E8] rounded-[10px] p-2.5">
                        {defaultAddress
                          ? `${defaultAddress.street} — ${defaultAddress.neighborhood}, ${defaultAddress.city}`
                          : `Bairro ${state.selectedNeighborhood}, Balsas - MA`}
                      </div>
                    )}

                    <label className="block">
                      <span className="text-[13px] font-bold">Pagamento</span>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full h-[46px] mt-1.5 px-3 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px]"
                      >
                        <option value="Pix (instantâneo)">Pix (instantâneo)</option>
                        <option value="Cartão na retirada/entrega">
                          Cartão na retirada/entrega
                        </option>
                        <option value="Dinheiro">Dinheiro</option>
                      </select>
                    </label>

                    <div className="flex justify-between items-center pt-2 border-t border-[#ECEDF0] text-[16px]">
                      <span className="font-bold">Total</span>
                      <strong className="tabular-nums">{formatBRL(cartTotal)}</strong>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        checkoutCart({
                          deliveryMode,
                          deliveryAddress: defaultAddress
                            ? `${defaultAddress.street} — ${defaultAddress.neighborhood}`
                            : `${state.selectedNeighborhood} — Balsas - MA`,
                          paymentMethod,
                        });
                        setBagSubTab('pedidos');
                      }}
                      className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold"
                    >
                      Finalizar pedido
                    </button>
                  </div>
                </div>
              )
            ) : clientOrders.length === 0 ? (
              <div className="mt-2">
                <EmptyState
                  icon={<ShoppingBag size={22} />}
                  title="Nenhum pedido ainda"
                  description="Seus reparos e compras aparecerão aqui com acompanhamento em tempo real."
                  action={
                    <button
                      type="button"
                      onClick={() => setTab('inicio')}
                      className="w-full h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
                    >
                      Buscar lojas
                    </button>
                  }
                />
              </div>
            ) : (
              <div className="space-y-2.5 mt-1">
                {clientOrders.map((ord) => {
                  const badge = getOrderStatusStyle(ord.status);
                  return (
                    <div
                      key={ord.id}
                      className="bg-white border border-[#E3E4E8] rounded-[14px] p-3"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="text-[15px] font-bold text-[#16181D] truncate">
                          {ord.serviceName}
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-[8px] whitespace-nowrap shrink-0 ${badge.bg} ${badge.text}`}
                        >
                          {ORDER_STATUS_LABEL[ord.status]}
                        </span>
                      </div>
                      <div className="text-[13px] text-[#5F6368] mt-1 tabular-nums">
                        {ord.storeName} ·{' '}
                        {ord.total > 0 ? formatBRL(ord.total) : 'Sob orçamento'} ·{' '}
                        {formatShortDate(ord.createdAt)}
                      </div>

                      <div className="mt-2.5 flex items-center gap-2">
                        {ord.status === 'pronto' ? (
                          <button
                            type="button"
                            onClick={() => setTrackOrderId(ord.id)}
                            className="h-[44px] px-4 rounded-[12px] bg-[var(--brand)] text-white text-[13px] font-bold"
                          >
                            Ver como retirar
                          </button>
                        ) : ord.status === 'entregue' ? (
                          ord.reviewed ? (
                            <button
                              type="button"
                              onClick={() => setTrackOrderId(ord.id)}
                              className="h-[44px] px-4 rounded-[12px] border border-[#D5D8DF] bg-white text-[#16181D] text-[13px] font-bold"
                            >
                              Avaliado · Ver detalhes
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setReviewOrderId(ord.id)}
                              className="h-[44px] px-4 rounded-[12px] border border-[#D5D8DF] bg-white text-[#16181D] text-[13px] font-bold"
                            >
                              Avaliar
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => setTrackOrderId(ord.id)}
                            className="h-[44px] px-4 rounded-[12px] border border-[#D5D8DF] bg-white text-[#16181D] text-[13px] font-bold"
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
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-6">
          <div className="flex items-center h-[44px]">
            <h1 className="text-[24px] font-extrabold tracking-[-0.6px]">
              Perfil
            </h1>
          </div>

          {isGuest ? (
            <>
              <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[16px] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-[52px] h-[52px] rounded-full bg-[#F4F5F7] text-[#5F6368] flex items-center justify-center shrink-0">
                    <User size={24} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[16px] font-bold text-[#16181D]">
                      Modo visitante
                    </div>
                    <div className="text-[13px] text-[#5F6368] mt-0.5">
                      Entre para pedir, favoritar lojas e avaliar reparos.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={goToAuth}
                  className="w-full h-[48px] rounded-[12px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[15px] font-bold"
                >
                  Entrar ou criar conta
                </button>
              </div>

              <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[16px] overflow-hidden">
                {[
                  ...(onOpenCitySelect
                    ? [
                        {
                          title: `Cidade: ${cityLabel}`,
                          onClick: onOpenCitySelect,
                        },
                      ]
                    : []),
                  {
                    title: 'Termos e privacidade',
                    onClick: () => setProfileSubView('terms'),
                  },
                  {
                    title: 'Cadastrar minha loja no Kora',
                    onClick: onStartStoreRegistration,
                  },
                ].map((row, idx, arr) => (
                  <button
                    key={row.title}
                    type="button"
                    onClick={row.onClick}
                    className={`w-full min-h-[52px] px-3.5 bg-transparent flex items-center justify-between text-left text-[15px] font-semibold text-[#16181D] ${
                      idx < arr.length - 1 ? 'border-b border-[#F0F1F4]' : ''
                    }`}
                  >
                    <span>{row.title}</span>
                    <ChevronRight size={18} className="text-[#5F6368] shrink-0" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[16px] p-3.5 flex items-center gap-3.5">
                <div className="w-[56px] h-[56px] rounded-full bg-[#EEF1F6] text-[#2A3A55] flex items-center justify-center text-[20px] font-extrabold shrink-0">
                  {getInitials(currentUser?.name ?? 'Cliente')}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[17px] font-bold text-[#16181D] truncate">
                    {currentUser?.name}
                  </div>
                  <div className="text-[13px] text-[#5F6368] mt-0.5 truncate">
                    {currentUser?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileSubView('edit')}
                  className="h-[44px] px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[13px] font-semibold shrink-0"
                >
                  Editar
                </button>
              </div>

              <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[16px] overflow-hidden">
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
                    className={`w-full min-h-[54px] px-3.5 py-2.5 bg-transparent flex items-center justify-between text-left ${
                      idx < arr.length - 1 ? 'border-b border-[#F0F1F4]' : ''
                    }`}
                  >
                    <span className="min-w-0 pr-2">
                      <span className="block text-[15px] font-semibold text-[#16181D]">
                        {row.title}
                      </span>
                      <span className="block text-[12px] text-[#5F6368] font-medium mt-0.5 truncate">
                        {row.sub}
                      </span>
                    </span>
                    <ChevronRight size={18} className="text-[#5F6368] shrink-0" />
                  </button>
                ))}
              </div>

              <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[16px] overflow-hidden">
                {[
                  ...(onOpenCitySelect
                    ? [
                        {
                          title: `Cidade: ${cityLabel}`,
                          onClick: onOpenCitySelect,
                        },
                      ]
                    : []),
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
                    title: 'Cadastrar minha loja no Kora',
                    onClick: onStartStoreRegistration,
                  },
                ].map((row, idx, arr) => (
                  <button
                    key={row.title}
                    type="button"
                    onClick={row.onClick}
                    className={`w-full min-h-[52px] px-3.5 bg-transparent flex items-center justify-between text-left text-[15px] font-semibold text-[#16181D] ${
                      idx < arr.length - 1 ? 'border-b border-[#F0F1F4]' : ''
                    }`}
                  >
                    <span>{row.title}</span>
                    <ChevronRight size={18} className="text-[#5F6368] shrink-0" />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-[48px] mt-3 rounded-[14px] border border-[#E3E4E8] bg-white text-[#A8203A] text-[15px] font-bold"
              >
                Sair
              </button>
            </>
          )}
        </div>
      )}

      {/* ===================== MENU INFERIOR (iOS TAB BAR) ===================== */}
      <nav
        aria-label="Navegação do cliente"
        className="shrink-0 w-full min-h-[76px] pb-[max(10px,env(safe-area-inset-bottom))] bg-white/95 backdrop-blur-md border-t border-[#E8EAEF] flex px-2 pt-1.5 z-30 shadow-[0_-4px_16px_rgba(22,24,29,0.04)]"
      >
        {(
          [
            {
              id: 'inicio',
              label: 'Início',
              icon: <Home size={22} strokeWidth={2} />,
            },
            {
              id: 'busca',
              label: 'Busca',
              icon: <Search size={22} strokeWidth={2} />,
            },
            {
              id: 'sacola',
              label: 'Sacola',
              icon: <ShoppingBag size={22} strokeWidth={2} />,
              badge:
                state.cart.length > 0
                  ? state.cart.length
                  : clientOrders.filter(
                      (o) => o.status !== 'entregue' && o.status !== 'cancelado'
                    ).length,
            },
            {
              id: 'perfil',
              label: 'Perfil',
              icon: <User size={22} strokeWidth={2} />,
            },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`relative flex-1 h-[54px] flex flex-col items-center justify-center gap-1 text-[11px] transition-colors ${
                active
                  ? 'font-bold text-[var(--brand)]'
                  : 'font-medium text-[#6E737D]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
              {'badge' in item && item.badge > 0 && (
                <span className="absolute top-0.5 left-[calc(50%+8px)] min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--brand)] text-white text-[10.5px] font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* ===================== SELETOR DE BAIRRO / CIDADE ===================== */}
      {cityPickerOpen && (
        <div
          onClick={() => setCityPickerOpen(false)}
          className="absolute inset-0 bg-black/45 z-40 flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-[20px] p-4 pb-6 max-h-[75%] flex flex-col"
          >
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[17px] font-extrabold">{cityLabel}</div>
                <div className="text-[12px] text-[#5F6368]">
                  Escolha seu bairro ou troque de cidade
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCityPickerOpen(false)}
                className="h-[44px] px-3 text-[13px] font-bold text-[#5F6368]"
              >
                Fechar
              </button>
            </div>
            {onOpenCitySelect && (
              <button
                type="button"
                onClick={() => {
                  setCityPickerOpen(false);
                  onOpenCitySelect();
                }}
                className="mb-3 w-full h-[46px] px-3.5 rounded-[12px] border border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)] text-[14px] font-bold flex items-center justify-between"
              >
                <span>Trocar cidade</span>
                <ChevronRight size={18} />
              </button>
            )}
            <div className="overflow-y-auto space-y-1.5">
              {BALSAS_NEIGHBORHOODS.map((b) => {
                const active = state.selectedNeighborhood === b;
                return (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      setSelectedNeighborhood(b);
                      setCityPickerOpen(false);
                    }}
                    className={`w-full h-[48px] px-3.5 rounded-[12px] flex items-center justify-between text-[14px] font-semibold ${
                      active
                        ? 'bg-[#16181D] text-white'
                        : 'bg-[#FAFAFB] border border-[#E3E4E8] text-[#16181D]'
                    }`}
                  >
                    <span>
                      {b} — {cityLabel}
                    </span>
                    {active && <span className="text-[12px]">Selecionado</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL PEDIR ORÇAMENTO ===================== */}
      {quoteStore && (() => {
        const storeActiveServices = state.services.filter(
          (s) => s.storeId === quoteStore.id && s.active
        );
        const parsedBudget = Number(quoteBudget.replace(/\./g, '').replace(',', '.'));
        const validBudget = !Number.isNaN(parsedBudget) && parsedBudget > 0 ? parsedBudget : 0;

        return (
          <div
            onClick={() => setQuoteStore(null)}
            className="absolute inset-0 bg-black/45 backdrop-blur-[2px] z-50 flex items-end"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (!quoteDevice.trim() || !quoteIssue.trim()) return;
                const created = requestStoreQuote({
                  storeId: quoteStore.id,
                  deviceModel: quoteDevice,
                  description: quoteIssue,
                  deliveryMode: quoteDeliveryMode,
                  deliveryAddress: defaultAddress
                    ? `${defaultAddress.street} — ${defaultAddress.neighborhood}`
                    : `${state.selectedNeighborhood} — ${cityLabel}`,
                  estimatedTotal: validBudget > 0 ? validBudget : undefined,
                });
                setQuoteStore(null);
                if (created) {
                  showToast(`Orçamento #${created.code} enviado para ${quoteStore.name}.`);
                }
              }}
              className="w-full bg-white rounded-t-[24px] px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))] space-y-3.5 max-h-[88%] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-[#D8DCE3] mx-auto" />
              <div className="flex items-start justify-between gap-2 pt-1">
                <div>
                  <div className="text-[18px] font-extrabold text-[#16181D] tracking-[-0.3px]">
                    Pedir orçamento
                  </div>
                  <div className="text-[13px] text-[#5F6368] mt-0.5">
                    {quoteStore.name} · resposta em até {quoteStore.etaText}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteStore(null)}
                  aria-label="Fechar"
                  className="w-[44px] h-[44px] -mr-2 -mt-2 flex items-center justify-center text-[#5F6368]"
                >
                  <X size={20} />
                </button>
              </div>

              {storeActiveServices.length > 0 && (
                <div>
                  <div className="text-[13px] font-semibold text-[#16181D] mb-1.5">
                    Serviços de referência (R$)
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
                          className={`shrink-0 min-h-[44px] px-3 py-1.5 rounded-[12px] border text-left transition-colors ${
                            active
                              ? 'bg-[#16181D] border-[#16181D] text-white'
                              : 'bg-[#FAFAFB] border-[#E3E4E8] text-[#16181D]'
                          }`}
                        >
                          <div className="text-[12.5px] font-bold leading-tight whitespace-nowrap">
                            {srv.name}
                          </div>
                          <div
                            className={`text-[12px] font-bold tabular-nums mt-0.5 ${
                              active ? 'text-[#FF858F]' : 'text-[var(--brand)]'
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
                      className={`shrink-0 min-h-[44px] px-3 py-1.5 rounded-[12px] border text-left transition-colors ${
                        quoteServiceId === null
                          ? 'bg-[#16181D] border-[#16181D] text-white'
                          : 'bg-[#FAFAFB] border-[#E3E4E8] text-[#16181D]'
                      }`}
                    >
                      <div className="text-[12.5px] font-bold leading-tight whitespace-nowrap">
                        Outro reparo
                      </div>
                      <div
                        className={`text-[12px] font-semibold mt-0.5 ${
                          quoteServiceId === null ? 'text-white/80' : 'text-[#5F6368]'
                        }`}
                      >
                        Sob orçamento
                      </div>
                    </button>
                  </div>
                </div>
              )}

              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">
                  Modelo do celular
                </span>
                <input
                  type="text"
                  required
                  value={quoteDevice}
                  onChange={(e) => setQuoteDevice(e.target.value)}
                  placeholder="Ex.: iPhone 13, Galaxy A54, Redmi Note 13"
                  className="w-full h-[48px] mt-1.5 px-3.5 rounded-[14px] border border-[#D5D8DF] bg-[#FAFAFB] focus:bg-white focus:border-[var(--brand)] text-[15px] outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold text-[#16181D]">
                  O que precisa consertar?
                </span>
                <textarea
                  required
                  rows={2}
                  value={quoteIssue}
                  onChange={(e) => setQuoteIssue(e.target.value)}
                  placeholder="Ex.: Tela trincada, bateria descarregando rápido ou conector com folga"
                  className="w-full mt-1.5 p-3.5 rounded-[14px] border border-[#D5D8DF] bg-[#FAFAFB] focus:bg-white focus:border-[var(--brand)] text-[15px] outline-none resize-none"
                />
              </label>

              <div>
                <div className="text-[13px] font-semibold text-[#16181D] mb-1.5">
                  Como prefere atender?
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
                      className={`flex-1 h-[44px] rounded-[12px] text-[13px] font-semibold transition-colors ${
                        quoteDeliveryMode === opt.id
                          ? 'bg-[#16181D] text-white'
                          : 'bg-[#F2F3F7] text-[#16181D]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-[14px] bg-[#F7F8FA] border border-[#ECEEF2] px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[12px] font-semibold text-[#5F6368]">
                    {validBudget > 0 ? 'Valor estimado' : 'Solicitação gratuita'}
                  </div>
                  <div className="text-[11.5px] text-[#6E737D]">
                    {validBudget > 0
                      ? 'Confirmado pela loja antes do reparo'
                      : 'A loja responde com o valor em R$'}
                  </div>
                </div>
                <div className="text-[16px] font-extrabold text-[#16181D] tabular-nums whitespace-nowrap">
                  {validBudget > 0 ? formatBRL(validBudget) : 'Sob orçamento'}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-[50px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[15px] font-bold transition-colors"
              >
                Enviar pedido de orçamento
              </button>
            </form>
          </div>
        );
      })()}

      {/* ===================== MODAL ENTRAR PARA CONTINUAR (VISITANTE) ===================== */}
      {authPromptReason && (
        <div
          onClick={() => setAuthPromptReason(null)}
          className="absolute inset-0 bg-black/45 backdrop-blur-[2px] z-50 flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-[24px] p-5 pb-6 space-y-3"
          >
            <div className="w-10 h-1 rounded-full bg-[#D8DCE3] mx-auto mb-1" />
            <div className="text-[18px] font-extrabold text-[#16181D]">
              Entre para continuar
            </div>
            <p className="text-[14px] text-[#5F6368] leading-relaxed">
              Crie uma conta ou entre para {authPromptReason} no Kora.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={goToAuth}
                className="w-full h-[50px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[15px] font-bold"
              >
                Entrar ou criar conta
              </button>
              <button
                type="button"
                onClick={() => setAuthPromptReason(null)}
                className="w-full h-[46px] rounded-[14px] border border-[#D5D8DF] bg-white text-[#16181D] text-[14px] font-semibold"
              >
                Agora não
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== TOAST FEEDBACK ===================== */}
      {toastMessage && (
        <div className="absolute top-[74px] left-4 right-4 z-50 bg-[#16181D] text-white text-[13px] font-semibold rounded-[14px] px-4 py-3 shadow-lg flex items-center justify-between gap-2">
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => {
              setToastMessage(null);
              setTab('sacola');
              setBagSubTab('pedidos');
            }}
            className="text-[#FF858F] font-bold whitespace-nowrap shrink-0"
          >
            Ver pedido
          </button>
        </div>
      )}
    </MobileShell>
  );
}
