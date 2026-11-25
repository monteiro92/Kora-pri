import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BatteryCharging,
  Bell,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Headphones,
  Home,
  Info,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Navigation,
  ScanQrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Store as StoreIcon,
  Tag,
  Truck,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import { BALSAS_NEIGHBORHOODS } from '../../utils/seedData';
import { DeliveryMode, ServiceCategory, Store, StoreProduct } from '../../types';
import {
  formatBRL,
  getInitials,
  getPlanRank,
  getStoreCatalogSummary,
} from '../../utils/format';
import { formatPhoneBR } from '../../utils/masks';
import {
  EmptyState,
  MobileShell,
  StoreAvatar,
  ZunetLogo,
} from '../BrandUI';
import { HomeBannerCard } from '../HomeBannerCard';
import { recordStoreRotationImpressions } from '../../services/rotationApi';
import {
  NotificationsScreen,
  ProfileSubScreen,
  ProfileSubView,
  ReviewOrderScreen,
  StoreDetailScreen,
  TrackOrderScreen,
} from './ClientSubScreens';
import { SacolaScreen } from './SacolaScreen';
import { ZunetBottomNav } from './ZunetBottomNav';
import { PhraseAction, ZunetLocationTicker } from '../ZunetLocationTicker';
import { PWAInstallButton } from '../PWAInstallButton';
import { ZunetStatusBarTheme } from '../ZunetStatusBarTheme';

type ClientTab = 'inicio' | 'busca' | 'sacola' | 'perfil';
type HomeFilter = 'todos' | 'proximos' | 'avaliados' | 'menor_preco' | 'entrega_gratis';
type HomeCategory = ServiceCategory | 'Loja';

const CATEGORIES: { id: HomeCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'Loja', label: 'Loja', icon: <StoreIcon size={21} strokeWidth={1.85} /> },
  { id: 'Tela', label: 'Tela', icon: <Smartphone size={21} strokeWidth={1.85} /> },
  { id: 'Bateria', label: 'Bateria', icon: <BatteryCharging size={21} strokeWidth={1.85} /> },
  { id: 'Reparos', label: 'Reparos', icon: <Wrench size={21} strokeWidth={1.85} /> },
  { id: 'Acessórios', label: 'Acessórios', icon: <Headphones size={21} strokeWidth={1.85} /> },
];

export function ClientApp({
  onStartStoreRegistration,
  onLogout,
  onOpenCitySelect,
  onRequireAuth,
  onStartClientSignup,
  suppressStatusBarTheme = false,
}: {
  onStartStoreRegistration: () => void;
  onLogout?: () => void;
  onOpenCitySelect?: () => void;
  onRequireAuth?: () => void;
  onStartClientSignup?: () => void;
  suppressStatusBarTheme?: boolean;
}) {
  const {
    state,
    currentUser,
    selectedCity,
    selectCity,
    setSelectedNeighborhood,
    logout,
    exitGuestMode,
    addQuoteToCart,
    publicBanners,
    refreshPublicBanners,
    storeRotation,
    refreshStoreRotation,
    getProductsForStoreLive,
  } = useKora();

  const isGuest = !currentUser && state.guestMode;
  const cityLabel = selectedCity
    ? `${selectedCity.name} – ${selectedCity.uf}`
    : 'Balsas – MA';
  const activeNeighborhood = state.selectedNeighborhood.trim() || 'Centro';

  const handleLogout = onLogout ?? logout;

  const [tab, setTab] = useState<ClientTab>('inicio');
  const [bagSubTab, setBagSubTab] = useState<'itens' | 'pedidos'>(() =>
    state.cart.length > 0 ? 'itens' : 'pedidos'
  );
  const [openStoreTabOverride, setOpenStoreTabOverride] = useState<'servicos' | 'loja' | null>(null);

  // Filtros Início / Busca
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<HomeCategory | null>(null);
  const [homeFilter, setHomeFilter] = useState<HomeFilter>('todos');
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [quickQuoteSheetOpen, setQuickQuoteSheetOpen] = useState(false);
  const [qrCodeInput, setQrCodeInput] = useState('');
  const [customNeighborhoodInput, setCustomNeighborhoodInput] = useState('');
  const [comingSoonCityLabel, setComingSoonCityLabel] = useState<string | null>(null);
  const [trustInfoStoreId, setTrustInfoStoreId] = useState<string | null>(null);
  const [activeBannerIndex, setActiveBannerIndex] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const bannerTouchStartRef = useRef<{ x: number; y: number } | null>(null);
  const bannerDraggedRef = useRef(false);
  const storesSectionRef = useRef<HTMLDivElement | null>(null);

  const activeBannerCount = publicBanners.length;
  const rotationSessionKeyRef = useRef<string>(
    `rot_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  );
  const lastReportedCycleRef = useRef<string | null>(null);

  useEffect(() => {
    if (tab === 'inicio') {
      void refreshPublicBanners();
      void refreshStoreRotation(cityLabel);
    }
  }, [tab, cityLabel, refreshPublicBanners, refreshStoreRotation]);

  useEffect(() => {
    const onFocus = () => {
      void refreshPublicBanners();
      void refreshStoreRotation(cityLabel);
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [cityLabel, refreshPublicBanners, refreshStoreRotation]);

  // Atualização automática do rodízio em tempo real sem recarregar a página
  useEffect(() => {
    if (tab !== 'inicio') return;
    const intervalSec = storeRotation?.settings.intervalSeconds ?? 15;
    const shouldRotate =
      !storeRotation ||
      storeRotation.settings.premiumEnabled ||
      storeRotation.settings.freeEnabled;
    if (!shouldRotate) return;

    const ms = Math.max(5000, intervalSec * 1000);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshStoreRotation(cityLabel);
      }
    }, ms);

    return () => window.clearInterval(timer);
  }, [
    tab,
    cityLabel,
    storeRotation?.settings.intervalSeconds,
    storeRotation?.settings.premiumEnabled,
    storeRotation?.settings.freeEnabled,
    refreshStoreRotation,
  ]);

  const bannerPauseUntilRef = useRef<number>(0);

  const pauseCarouselBriefly = (ms = 6000) => {
    bannerPauseUntilRef.current = Date.now() + ms;
  };

  const goToBannerSlide = (nextIdx: number) => {
    if (activeBannerCount <= 1) return;
    const normalized = ((nextIdx % activeBannerCount) + activeBannerCount) % activeBannerCount;
    pauseCarouselBriefly(6000);
    setActiveBannerIndex(normalized);
  };

  useEffect(() => {
    if (activeBannerCount === 0) {
      setActiveBannerIndex(0);
    } else if (activeBannerIndex >= activeBannerCount) {
      setActiveBannerIndex(0);
    }
  }, [activeBannerCount, activeBannerIndex]);

  useEffect(() => {
    if (tab !== 'inicio' || bannerPaused || activeBannerCount <= 1) return;
    const timer = window.setInterval(() => {
      if (Date.now() < bannerPauseUntilRef.current) return;
      if (document.visibilityState !== 'visible') return;
      setActiveBannerIndex((prev) => (prev + 1) % activeBannerCount);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [tab, bannerPaused, activeBannerCount]);

  const handleBannerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeBannerCount <= 1) return;
    setBannerPaused(true);
    bannerDraggedRef.current = false;
    bannerTouchStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleBannerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = bannerTouchStartRef.current;
    bannerTouchStartRef.current = null;
    setBannerPaused(false);
    if (!start || activeBannerCount <= 1) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) {
      bannerDraggedRef.current = true;
      pauseCarouselBriefly(6000);
      if (dx < 0) {
        setActiveBannerIndex((prev) => (prev + 1) % activeBannerCount);
      } else {
        setActiveBannerIndex((prev) => (prev - 1 + activeBannerCount) % activeBannerCount);
      }
      window.setTimeout(() => {
        bannerDraggedRef.current = false;
      }, 150);
    }
  };

  const handleBannerPointerCancel = () => {
    bannerTouchStartRef.current = null;
    setBannerPaused(false);
  };

  const handleBannerNavigate = (linkUrl: string) => {
    if (bannerDraggedRef.current) return;
    const target = linkUrl.trim();

    if (!target || target === '#lojas') {
      storesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (target === '#entrega-gratis') {
      const next = homeFilter === 'entrega_gratis' ? 'todos' : 'entrega_gratis';
      setHomeFilter(next);
      storesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(
        next === 'entrega_gratis'
          ? `Exibindo lojas com entrega grátis em ${selectedCity?.name ?? 'Balsas'}.`
          : 'Exibindo todas as lojas disponíveis.'
      );
      return;
    }
    const categoryByAnchor: Record<string, HomeCategory> = {
      '#loja': 'Loja',
      '#tela': 'Tela',
      '#bateria': 'Bateria',
      '#reparos': 'Reparos',
      '#acessorios': 'Acessórios',
    };
    const matchedCategory = categoryByAnchor[target.toLowerCase()];
    if (matchedCategory) {
      setSelectedCategory((prev) => (prev === matchedCategory ? null : matchedCategory));
      storesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (target.startsWith('/') && !target.startsWith('//')) {
      window.history.pushState({}, '', target);
      window.dispatchEvent(new PopStateEvent('popstate'));
      return;
    }
    storesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const safeActiveBannerIndex =
    activeBannerCount > 0 ? Math.min(activeBannerIndex, activeBannerCount - 1) : 0;
  const bannerTrackTranslateClass =
    safeActiveBannerIndex === 0
      ? 'translate-x-0'
      : safeActiveBannerIndex === 1
      ? '-translate-x-full'
      : '-translate-x-[200%]';

  // Modal de orçamento ("Pedir orçamento") -> adiciona à Sacola
  const [quoteStore, setQuoteStore] = useState<Store | null>(null);
  const [quoteServiceId, setQuoteServiceId] = useState<string | null>(null);
  const [quoteDevice, setQuoteDevice] = useState('');
  const [quoteIssue, setQuoteIssue] = useState('');
  const [quoteBudget, setQuoteBudget] = useState('');
  const [quotePhone, setQuotePhone] = useState(() => formatPhoneBR(currentUser?.phone ?? ''));
  const [quoteDeliveryMode, setQuoteDeliveryMode] = useState<DeliveryMode>('retirada');
  const [previewEmptyCity, setPreviewEmptyCity] = useState(false);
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

  // Lojas ativas na cidade selecionada
  const activeStores = useMemo(() => {
    if (previewEmptyCity) return [];
    const normalizeCity = (val: string) =>
      val
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[–—-]/g, '-')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    const targetCity = normalizeCity(cityLabel);
    return state.stores.filter(
      (s) => s.status === 'ativa' && normalizeCity(s.city) === targetCity
    );
  }, [state.stores, cityLabel, previewEmptyCity]);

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
      const storeProducts = getProductsForStoreLive(store.id);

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
      const rankDiff = getPlanRank(b.plan) - getPlanRank(a.plan);
      if (rankDiff !== 0) return rankDiff;
      return (b.rating ?? 0) - (a.rating ?? 0);
    });

    return sorted;
  }, [activeStores, state.services, selectedCategory, homeFilter, searchQuery, getProductsForStoreLive]);

  // Separação estrita em duas filas independentes: Lojas Premium (1ª) e Lojas disponíveis / Free (2ª)
  const { premiumStores, freeStores } = useMemo(() => {
    const byId = new Map(filteredStores.map((s) => [s.id, s]));

    const sortWithinTier = (items: Store[]): Store[] => {
      if (homeFilter === 'proximos') {
        return [...items].sort((a, b) => a.distanceKm - b.distanceKm);
      }
      if (homeFilter === 'avaliados') {
        return [...items].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
      }
      if (homeFilter === 'menor_preco') {
        return [...items].sort((a, b) => {
          const minA = getStoreCatalogSummary(state.services, a.id).minPrice ?? 99999;
          const minB = getStoreCatalogSummary(state.services, b.id).minPrice ?? 99999;
          return minA - minB;
        });
      }
      // Mantém a ordem exata do rodízio do backend para 'todos' e 'entrega_gratis'
      return items;
    };

    if (storeRotation) {
      const premiumSeen = new Set<string>();
      const premiumList: Store[] = [];
      for (const id of storeRotation.premiumStoreIds) {
        const st = byId.get(id);
        if (st && !premiumSeen.has(st.id)) {
          premiumSeen.add(st.id);
          premiumList.push(st);
        }
      }

      const freeSeen = new Set<string>();
      const freeList: Store[] = [];
      for (const id of storeRotation.freeStoreIds) {
        const st = byId.get(id);
        if (st && !premiumSeen.has(st.id) && !freeSeen.has(st.id)) {
          freeSeen.add(st.id);
          freeList.push(st);
        }
      }

      // Garante que lojas ativas locais/demo ainda não sincronizadas no rodízio também apareçam
      for (const st of filteredStores) {
        if (premiumSeen.has(st.id) || freeSeen.has(st.id)) continue;
        if (st.plan !== 'gratis') {
          premiumSeen.add(st.id);
          premiumList.push(st);
        } else {
          freeSeen.add(st.id);
          freeList.push(st);
        }
      }

      return {
        premiumStores: sortWithinTier(premiumList),
        freeStores: sortWithinTier(freeList),
      };
    }

    // Fallback instantâneo antes da primeira resposta do backend (sem mistura entre planos)
    const fallbackPremium = filteredStores.filter((s) => s.plan !== 'gratis');
    const fallbackFree = filteredStores.filter((s) => s.plan === 'gratis');
    return {
      premiumStores: sortWithinTier(fallbackPremium),
      freeStores: sortWithinTier(fallbackFree),
    };
  }, [filteredStores, storeRotation, homeFilter, state.services]);

  // Registra impressões reais por estabelecimento a cada ciclo exibido na tela inicial
  useEffect(() => {
    if (tab !== 'inicio' || openStoreId || !storeRotation) return;
    const premiumIds = premiumStores.map((s) => s.id);
    const freeIds = freeStores.map((s) => s.id);
    if (premiumIds.length === 0 && freeIds.length === 0) return;

    const cycleKey = `${cityLabel}:${storeRotation.cycleIndex}:${premiumIds.join(',')}|${freeIds.join(',')}`;
    if (lastReportedCycleRef.current === cycleKey) return;
    lastReportedCycleRef.current = cycleKey;

    void recordStoreRotationImpressions({
      sessionKey: rotationSessionKeyRef.current,
      cycleIndex: storeRotation.cycleIndex,
      premiumStoreIds: premiumIds,
      freeStoreIds: freeIds,
    }).catch(() => {
      // Silencioso em erro transitório de rede
    });
  }, [tab, openStoreId, storeRotation, premiumStores, freeStores, cityLabel]);

  const matchingServices = useMemo(() => {
    if (selectedCategory === 'Loja') return [];
    const q = searchQuery.trim().toLowerCase();
    const activeStoreIds = new Set(activeStores.map((s) => s.id));
    return state.services.filter((srv) => {
      if (!srv.active || !activeStoreIds.has(srv.storeId)) return false;
      if (selectedCategory && srv.category !== selectedCategory) {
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

  const matchingProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (selectedCategory && selectedCategory !== 'Loja' && selectedCategory !== 'Acessórios' && !q) {
      return [];
    }
    const items: Array<{ product: StoreProduct; store: Store }> = [];
    for (const store of activeStores) {
      const storeProducts = getProductsForStoreLive(store.id);
      for (const product of storeProducts) {
        if (selectedCategory === 'Acessórios' && product.category === 'Celular') continue;
        if (q) {
          const hit =
            product.name.toLowerCase().includes(q) ||
            product.specs.toLowerCase().includes(q) ||
            (product.description ?? '').toLowerCase().includes(q) ||
            product.category.toLowerCase().includes(q) ||
            product.condition.toLowerCase().includes(q) ||
            store.name.toLowerCase().includes(q);
          if (!hit) continue;
        }
        items.push({ product, store });
      }
    }
    return items;
  }, [activeStores, searchQuery, selectedCategory, getProductsForStoreLive]);

  const openStore = openStoreId
    ? state.stores.find((s) => s.id === openStoreId && s.status === 'ativa') ?? null
    : null;
  const trackOrder = trackOrderId
    ? clientOrders.find((o) => o.id === trackOrderId) ?? null
    : null;
  const reviewOrder = reviewOrderId
    ? clientOrders.find((o) => o.id === reviewOrderId) ?? null
    : null;

  const renderStoreCard = (store: Store, options?: { isPremium?: boolean }) => {
    const isPremium = Boolean(options?.isPremium);
    const summary = getStoreCatalogSummary(state.services, store.id);
    const warrantyDays = summary.maxWarrantyDays ?? store.defaultWarrantyDays ?? 90;
    const showTrustTooltip = trustInfoStoreId === store.id;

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
        className={`w-full rounded-2xl p-4 flex flex-col transition-all active:scale-[0.995] cursor-pointer text-left ${
          isPremium
            ? 'bg-gradient-to-b from-[#FFFDFD] to-[#FFFFFF] border border-[#991B1B]/25 shadow-[0_3px_12px_rgba(153,27,27,0.08)] hover:border-[#991B1B]/45 hover:shadow-[0_6px_18px_rgba(153,27,27,0.12)]'
            : 'bg-[#FFFFFF] border border-[#E5E7EB] shadow-[0_1px_3px_rgba(17,24,39,0.06)] hover:border-[#D1D5DB] hover:shadow-[0_4px_12px_rgba(17,24,39,0.08)]'
        }`}
      >
        {/* Top Highlight Ribbon (optional per card) */}
        {store.highlightTag && (
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            {store.highlightTag === 'melhor_avaliado' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-bold tracking-[0.01em]">
                <span aria-hidden="true">🏆</span>
                <span>Melhor avaliado</span>
              </span>
            )}
            {store.highlightTag === 'mais_proximo' && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-bold tracking-[0.01em]">
                <span aria-hidden="true">📍</span>
                <span>Mais próximo</span>
              </span>
            )}
          </div>
        )}

        {/* Card Header: 48x48 Colorful Brand Emblem + Store Identity */}
        <div className="flex items-start gap-3">
          <StoreAvatar store={store} size="md" />

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <h3 className="text-[14px] font-bold text-[#111827] leading-[1.3] tracking-[-0.15px] line-clamp-2">
                {store.name}
              </h3>

              {store.verified ? (
                <span
                  title="Loja verificada"
                  aria-label="Loja verificada"
                  className="inline-flex items-center justify-center shrink-0"
                >
                  <img
                    src="/assets/aistudio/verificar_30083126.png"
                    alt="Loja verificada"
                    className="w-[18px] h-[18px] object-contain shrink-0 select-none"
                  />
                </span>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTrustInfoStoreId((prev) => (prev === store.id ? null : store.id));
                  }}
                  aria-label="Informações sobre loja cadastrada"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] text-[#374151] hover:bg-[#E5E7EB] text-[11px] font-semibold shrink-0 whitespace-nowrap transition-colors"
                >
                  <span>Cadastrada</span>
                  <Info size={11.5} strokeWidth={2.2} className="text-[#4B5563] shrink-0" />
                </button>
              )}
            </div>

            {showTrustTooltip && !store.verified && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-1.5 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] px-2.5 py-2 text-[11.5px] text-[#374151] leading-snug flex items-start justify-between gap-2"
              >
                <span>
                  Loja com cadastro ativo na ZUNET em {selectedCity?.name ?? 'Balsas'}. O selo de verificação documental é opcional.
                </span>
                <button
                  type="button"
                  onClick={() => setTrustInfoStoreId(null)}
                  aria-label="Fechar aviso"
                  className="text-[#4B5563] hover:text-[#111827] p-0.5 shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <p className="text-[12.5px] text-[#4B5563] mt-0.5 truncate leading-snug">
              {store.categoryLabel}
            </p>

            <div className="mt-1.5 flex items-center flex-wrap gap-1 text-[12.5px] text-[#4B5563] tabular-nums leading-snug">
              {store.rating !== null ? (
                <>
                  <Star
                    size={13.5}
                    strokeWidth={2}
                    className="text-[#F59E0B] shrink-0"
                    fill="#F59E0B"
                  />
                  <span className="font-bold text-[#111827]">
                    {store.rating.toFixed(1).replace('.', ',')}
                  </span>
                  <span className="text-[#4B5563]">
                    ({store.reviewCount} {store.reviewCount === 1 ? 'avaliação' : 'avaliações'})
                  </span>
                  <span aria-hidden="true" className="text-[#9CA3AF]">•</span>
                  <span className="text-[#4B5563]">
                    {store.distanceKm.toFixed(1).replace('.', ',')} km
                  </span>
                </>
              ) : (
                <span className="text-[#4B5563]">
                  Novo na ZUNET • {store.distanceKm.toFixed(1).replace('.', ',')} km
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Badges Row (flex-wrap, never truncated) */}
        <div className="flex flex-wrap gap-2 mt-3">
          {store.freeDelivery ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[#374151] text-[11.5px] font-semibold">
              <Truck size={13} strokeWidth={2.1} className="text-[#991B1B] shrink-0" />
              <span>Entrega grátis</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[#374151] text-[11.5px] font-semibold">
              <StoreIcon size={13} strokeWidth={2.1} className="text-[#4B5563] shrink-0" />
              <span>Retirada na loja</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F3F4F6] text-[#374151] text-[11.5px] font-semibold">
            <ShieldCheck size={13} strokeWidth={2.1} className="text-[#065F46] shrink-0" />
            <span>{warrantyDays}d garantia</span>
          </span>
        </div>

        {/* Card Footer (separated by hairline border) */}
        <div className="mt-3.5 pt-3 border-t border-[#F3F4F6] flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#4B5563] leading-tight truncate">
              {store.minServiceLabel ?? 'Serviços a partir de'}
            </div>
            {summary.minPrice !== null ? (
              <div className="text-[16px] font-extrabold text-[#111827] tabular-nums leading-tight mt-0.5">
                {formatBRL(summary.minPrice)}
              </div>
            ) : (
              <div className="text-[14px] font-bold text-[#374151] leading-tight mt-0.5">
                Sob orçamento
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenStoreId(store.id);
              }}
              className="h-[38px] px-2.5 rounded-xl text-[12.5px] font-bold text-[#374151] hover:text-[#111827] hover:bg-[#F3F4F6] inline-flex items-center gap-0.5 transition-colors"
            >
              <span>Ver loja</span>
              <ChevronRight size={14} strokeWidth={2.3} />
            </button>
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
              className="h-[38px] px-4 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] active:scale-[0.98] text-[#FFFFFF] text-[12.5px] font-bold transition-all inline-flex items-center justify-center shadow-[0_2px_8px_rgba(153,27,27,0.22)]"
            >
              Orçamento
            </button>
          </div>
        </div>
      </article>
    );
  };

  // Subtelas em tela cheia
  if (notificationsOpen) {
    return (
      <MobileShell bgClassName="bg-[#F8F9FA]">
        {!suppressStatusBarTheme && <ZunetStatusBarTheme isCrimsonHeader={false} />}
        <NotificationsScreen
          onBack={() => setNotificationsOpen(false)}
          onOpenOrder={(orderId) => {
            setNotificationsOpen(false);
            setTrackOrderId(orderId);
          }}
          onUseCoupon={(storeName, couponCode) => {
            setNotificationsOpen(false);
            const matchedStore = state.stores.find(
              (s) =>
                s.status === 'ativa' &&
                s.name.toLowerCase() === storeName.toLowerCase()
            );
            if (matchedStore) {
              setOpenStoreId(matchedStore.id);
            } else {
              setTab('inicio');
            }
            showToast(`Cupom ${couponCode} pronto para usar em ${storeName}!`);
          }}
        />
      </MobileShell>
    );
  }

  if (reviewOrder) {
    return (
      <MobileShell>
        {!suppressStatusBarTheme && <ZunetStatusBarTheme isCrimsonHeader={false} />}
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
        {!suppressStatusBarTheme && <ZunetStatusBarTheme isCrimsonHeader={false} />}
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
        {!suppressStatusBarTheme && <ZunetStatusBarTheme isCrimsonHeader={false} />}
        <StoreDetailScreen
          store={openStore}
          initialTab={
            openStoreTabOverride ?? (selectedCategory === 'Loja' ? 'loja' : 'servicos')
          }
          onBack={() => {
            setOpenStoreId(null);
            setOpenStoreTabOverride(null);
          }}
          onGoToBag={() => {
            setOpenStoreId(null);
            setOpenStoreTabOverride(null);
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
        {!suppressStatusBarTheme && <ZunetStatusBarTheme isCrimsonHeader={false} />}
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

  const sacolaBadgeCount = state.cart.length;
  const defaultAddress =
    currentUser?.addresses?.find((a) => a.isDefault) ??
    currentUser?.addresses?.[0];

  const handleOpenQuickQuote = () => {
    if (activeStores.length === 1) {
      const st = activeStores[0];
      setQuoteStore(st);
      setQuoteServiceId(null);
      setQuoteDevice('');
      setQuoteIssue('');
      setQuoteBudget('');
      setQuoteDeliveryMode(st.freeDelivery ? 'entrega' : 'retirada');
      return;
    }
    setQuickQuoteSheetOpen(true);
  };

  const handleTickerAction = (action: PhraseAction) => {
    if (action === 'quote') {
      handleOpenQuickQuote();
    } else if (action === 'register_store') {
      onStartStoreRegistration();
    }
  };

  return (
    <MobileShell>
      {!suppressStatusBarTheme && (
        <ZunetStatusBarTheme isCrimsonHeader={tab === 'inicio'} />
      )}
      {/* ===================== ABA INÍCIO ===================== */}
      {tab === 'inicio' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FFFFFF]">
          {/* Header Fixo Vermelho Carmesim #B91C1C */}
          <header className="bg-[#B91C1C] shrink-0 text-[#FFFFFF] pt-[env(safe-area-inset-top)]">
            {/* Área superior carmesim (status bar em branco + navegação + busca) */}
            <div className="px-4 pt-3 pb-3.5">
              {/* Linha superior: Hambúrguer à esquerda | ZUNET. centralizado | Sino + Sacola à direita */}
              <div className="relative flex items-center justify-between h-[56px]">
                <button
                  type="button"
                  onClick={() => setMenuDrawerOpen(true)}
                  aria-label="Abrir menu"
                  className="w-[46px] h-[46px] -ml-1.5 rounded-full hover:bg-[#FFFFFF]/12 active:bg-[#FFFFFF]/20 transition-colors flex items-center justify-center text-[#FFFFFF] shrink-0"
                >
                  <Menu size={26} strokeWidth={2.1} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory(null);
                    setHomeFilter('todos');
                    setSearchQuery('');
                  }}
                  aria-label="Início ZUNET"
                  className="absolute left-1/2 -translate-x-1/2 min-h-[52px] flex items-center justify-center shrink-0"
                >
                  <ZunetLogo size="xl" dark showWordmark={false} />
                </button>

                <div className="flex items-center gap-1 -mr-1.5 shrink-0">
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
                    className="relative w-[46px] h-[46px] rounded-full hover:bg-[#FFFFFF]/12 active:bg-[#FFFFFF]/20 transition-colors flex items-center justify-center text-[#FFFFFF] shrink-0"
                  >
                    <Bell size={24} strokeWidth={2} />
                    {unreadNotificationsCount > 0 ? (
                      <span className="absolute top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-[#FFFFFF] text-[10.5px] font-extrabold tabular-nums flex items-center justify-center ring-[1.5px] ring-[#FFFFFF]">
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                      </span>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 right-2.5 w-3 h-3 rounded-full bg-[#EF4444] ring-[1.5px] ring-[#FFFFFF]"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTab('sacola');
                      setBagSubTab('itens');
                    }}
                    aria-label={`Sacola (${sacolaBadgeCount})`}
                    className="relative w-[46px] h-[46px] rounded-full hover:bg-[#FFFFFF]/12 active:bg-[#FFFFFF]/20 transition-colors flex items-center justify-center text-[#FFFFFF] shrink-0"
                  >
                    <ShoppingBag size={24} strokeWidth={2} />
                    <span className="absolute top-1.5 right-0.5 min-w-[19px] h-[19px] px-1 rounded-full bg-[#FFFFFF] text-[#B91C1C] text-[11px] font-extrabold tabular-nums flex items-center justify-center shadow-xs">
                      {sacolaBadgeCount > 99 ? '99+' : sacolaBadgeCount}
                    </span>
                  </button>
                </div>
              </div>

              {/* Barra de busca branca arredondada com lupa e leitor QR */}
              <div className="flex items-center gap-2 h-[44px] mt-2.5 pl-3.5 pr-1.5 rounded-full bg-[#FFFFFF] shadow-[0_2px_10px_rgba(0,0,0,0.12)] focus-within:ring-2 focus-within:ring-[#FFFFFF]/60 transition-all">
                <Search size={18} strokeWidth={2.1} className="text-[#6B7280] shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar loja, produto ou serviço"
                  aria-label="Buscar loja, produto ou serviço"
                  className="flex-1 min-w-0 bg-transparent border-0 text-[14px] text-[#111827] placeholder:text-[#6B7280] outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="w-[34px] h-[34px] rounded-full flex items-center justify-center text-[#6B7280] hover:bg-[#F3F4F6] shrink-0"
                  >
                    <X size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setQrCodeInput('');
                    setQrModalOpen(true);
                  }}
                  aria-label="Ler código QR"
                  className="w-[36px] h-[36px] rounded-full flex items-center justify-center text-[#B91C1C] hover:bg-[#FDF2F2] active:bg-[#FEE2E2] transition-colors shrink-0"
                >
                  <ScanQrCode size={19} strokeWidth={2.1} />
                </button>
              </div>
            </div>

            {/* Faixa claro rosada (#FDF2F2) encaixada com bordas superiores arredondadas */}
            <div className="bg-[#FDF2F2] rounded-t-2xl px-4 pt-2.5 pb-2.5 border-b border-[#F5D0D0]/70 text-[#111827] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setCustomNeighborhoodInput('');
                  setCityPickerOpen(true);
                }}
                className="flex items-center gap-1.5 min-w-0 text-left group py-0.5"
              >
                <MapPin size={15} strokeWidth={2.3} className="text-[#B91C1C] shrink-0" />
                <span className="text-[13px] font-bold text-[#111827] truncate">
                  {selectedCity?.name ?? 'Balsas'}
                </span>
                <ChevronDown
                  size={14}
                  strokeWidth={2.2}
                  className="text-[#B91C1C] shrink-0 transition-transform group-hover:translate-y-0.5"
                />
              </button>

              <ZunetLocationTicker
                phrases={state.tickerPhrases}
                enabled={state.tickerEnabled}
                intervalMs={state.tickerIntervalMs}
                onAction={handleTickerAction}
              />
            </div>
          </header>

          <main className="flex-1 min-h-0 overflow-y-auto overscroll-contain pt-4 pb-[calc(96px+env(safe-area-inset-bottom,0px))] bg-[#FFFFFF]">
            {/* Barra de Categorias Rápidas (5 cartões quadrados brancos) */}
            <div>
              <div className="flex gap-2.5 px-4 overflow-x-auto no-scrollbar py-0.5">
                {CATEGORIES.map((cat) => {
                  const active = selectedCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setSelectedCategory(active ? null : cat.id)
                      }
                      className={`shrink-0 min-w-[82px] px-2.5 h-[80px] rounded-2xl border flex flex-col items-center justify-center gap-1.5 text-[11.5px] whitespace-nowrap transition-all active:scale-[0.96] ${
                        active
                          ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#A61C28] font-bold shadow-[0_1px_4px_rgba(166,28,40,0.08)]'
                          : 'bg-[#FFFFFF] border-[#F3F4F6] text-[#374151] font-semibold shadow-[0_1px_4px_rgba(17,24,39,0.05)] hover:border-[#FCA5A5]/70'
                      }`}
                    >
                      <span
                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                          active
                            ? 'bg-[#A61C28] text-[#FFFFFF]'
                            : 'bg-[#FEF2F2] text-[#A61C28]'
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

            {/* Carrossel de Banners Promocionais (sincronizado em tempo real com banco de dados — oculto se 0 ativos) */}
            {activeBannerCount > 0 && (
              <div className="mt-4">
                <div
                  onMouseEnter={() => setBannerPaused(true)}
                  onMouseLeave={() => {
                    bannerTouchStartRef.current = null;
                    setBannerPaused(false);
                  }}
                  onFocusCapture={() => setBannerPaused(true)}
                  onBlurCapture={() => setBannerPaused(false)}
                  onPointerDown={handleBannerPointerDown}
                  onPointerUp={handleBannerPointerUp}
                  onPointerCancel={handleBannerPointerCancel}
                  className="relative mx-4 overflow-hidden rounded-2xl touch-pan-y select-none shadow-[0_10px_24px_rgba(17,24,39,0.12)]"
                >
                  <div
                    className={`flex transition-transform duration-500 ease-out will-change-transform ${bannerTrackTranslateClass}`}
                  >
                    {publicBanners.map((banner) => (
                      <HomeBannerCard
                        key={`${banner.id}-${banner.updatedAt}`}
                        banner={banner}
                        onNavigate={handleBannerNavigate}
                      />
                    ))}
                  </div>
                </div>

                {/* Indicadores manuais (somente quando há mais de 1 banner ativo) */}
                {activeBannerCount > 1 && (
                  <div
                    className="flex items-center justify-center gap-1 mt-2"
                    aria-label="Indicadores de destaque"
                  >
                    {publicBanners.map((banner, idx) => (
                      <button
                        key={banner.id}
                        type="button"
                        aria-label={`Ver banner ${idx + 1}: ${banner.title}`}
                        onClick={() => goToBannerSlide(idx)}
                        className="p-1.5 flex items-center justify-center"
                      >
                        <span
                          className={`block h-1.5 rounded-full transition-all duration-300 ${
                            safeActiveBannerIndex === idx
                              ? 'w-5 bg-[#A61C28]'
                              : 'w-1.5 bg-[#D4D4D8] hover:bg-[#A1A1AA]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Filtros Horizontais em Pílula com Ícones */}
            <div className="pt-4">
              <div className="flex gap-2 px-4 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'todos', label: 'Todos', Icon: LayoutGrid },
                    { id: 'proximos', label: 'Mais próximos', Icon: Navigation },
                    { id: 'avaliados', label: 'Melhor avaliados', Icon: Star },
                    { id: 'menor_preco', label: 'Menor preço', Icon: Tag },
                    { id: 'entrega_gratis', label: 'Entrega grátis', Icon: Truck },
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
                          ? 'bg-[#B91C1C] text-[#FFFFFF] border border-[#B91C1C]'
                          : 'bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] hover:border-[#FCA5A5]'
                      }`}
                    >
                      <PillIcon
                        size={14}
                        strokeWidth={2.2}
                        className={active ? 'text-[#FFFFFF] shrink-0' : 'text-[#991B1B] shrink-0'}
                      />
                      <span>{pill.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vitrine de Lojas com duas filas independentes: 1ª Lojas Premium, 2ª Lojas disponíveis */}
            <div ref={storesSectionRef} className="px-4 pt-5 scroll-mt-4">
              {activeStores.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] bg-[#FFFFFF] p-5 text-center space-y-3.5 shadow-[0_2px_10px_rgba(17,24,39,0.04)]">
                  <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#991B1B] mx-auto flex items-center justify-center">
                    <StoreIcon size={22} />
                  </div>

                  <div>
                    <h3 className="text-[16px] font-extrabold text-[#111827] tracking-[-0.2px]">
                      Lojas disponíveis: Em breve
                    </h3>
                    <p className="text-[13px] text-[#4B5563] mt-1 leading-relaxed">
                      {cityLabel} já está ativa na ZUNET. O cadastro de clientes é automático, sem aprovação manual, mesmo com 0 lojas.
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    {!currentUser ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (onStartClientSignup) {
                            onStartClientSignup();
                          } else {
                            requestAuth('criar sua conta gratuita em Balsas - MA');
                          }
                        }}
                        className="w-full h-[46px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] text-[13.5px] font-bold transition-colors"
                      >
                        Criar conta grátis
                      </button>
                    ) : (
                      <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2.5 text-[12.5px] font-semibold text-[#065F46]">
                        Conta ativa automaticamente em {cityLabel}. Assim que as primeiras lojas entrarem, elas aparecerão aqui.
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={onStartStoreRegistration}
                      className="w-full h-[42px] rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] hover:bg-[#F9FAFB] text-[#111827] text-[13px] font-semibold transition-colors"
                    >
                      Cadastrar minha loja
                    </button>

                    {previewEmptyCity && (
                      <button
                        type="button"
                        onClick={() => setPreviewEmptyCity(false)}
                        className="w-full h-[38px] text-[12.5px] font-semibold text-[#991B1B] hover:underline"
                      >
                        Voltar para lojas ativas em {selectedCity?.name ?? 'Balsas'}
                      </button>
                    )}
                  </div>
                </div>
              ) : premiumStores.length === 0 && freeStores.length === 0 ? (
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
                      className="w-full h-[44px] rounded-xl bg-[#111827] text-[#FFFFFF] text-[13px] font-bold"
                    >
                      Ver todas as lojas
                    </button>
                  }
                />
              ) : (
                <div className="space-y-6">
                  {/* 1ª SEÇÃO — LOJAS PREMIUM (oculta automaticamente se vazia) */}
                  {premiumStores.length > 0 && (
                    <section aria-label="Lojas Premium">
                      <div className="pb-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center justify-center shrink-0 text-[#FFA500]">
                            <Crown size={17} strokeWidth={2.3} className="text-[#FFA500]" />
                          </span>
                          <h2 className="text-[17px] font-extrabold text-[#111827] tracking-[-0.3px] truncate">
                            Lojas
                          </h2>
                        </div>
                        {(selectedCategory || homeFilter !== 'todos' || searchQuery) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedCategory(null);
                              setHomeFilter('todos');
                              setSearchQuery('');
                            }}
                            className="text-[13px] font-bold text-[#991B1B] min-h-[36px] px-1 shrink-0"
                          >
                            Limpar
                          </button>
                        )}
                      </div>
                      <div className="flex flex-col gap-3">
                        {premiumStores.map((st) => renderStoreCard(st, { isPremium: true }))}
                      </div>
                    </section>
                  )}

                  {/* 2ª SEÇÃO — LOJAS DISPONÍVEIS / FREE (oculta automaticamente se vazia) */}
                  {freeStores.length > 0 && (
                    <section aria-label="Lojas disponíveis" className={premiumStores.length > 0 ? '-mt-3' : undefined}>
                      {premiumStores.length === 0 &&
                        (selectedCategory || homeFilter !== 'todos' || searchQuery) && (
                          <div className="pb-3 flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedCategory(null);
                                setHomeFilter('todos');
                                setSearchQuery('');
                              }}
                              className="text-[13px] font-bold text-[#991B1B] min-h-[36px] px-1 shrink-0"
                            >
                              Limpar
                            </button>
                          </div>
                        )}
                      <div className="flex flex-col gap-3">
                        {freeStores.map((st) => renderStoreCard(st, { isPremium: false }))}
                      </div>
                    </section>
                  )}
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

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-[calc(96px+env(safe-area-inset-bottom,0px))] space-y-5">
            {(selectedCategory === 'Loja' || (matchingProducts.length > 0 && (Boolean(searchQuery.trim()) || selectedCategory === 'Acessórios'))) && (
              <div>
                <div className="text-[14px] font-bold text-[#09090B] mb-2.5">
                  Produtos e acessórios ({matchingProducts.length})
                </div>
                {matchingProducts.length === 0 ? (
                  <EmptyState
                    icon={<ShoppingBag size={20} />}
                    title="Nenhum produto encontrado"
                    description="Tente buscar por outro aparelho, fone, carregador ou acessório."
                  />
                ) : (
                  <div className="space-y-2.5">
                    {matchingProducts.slice(0, 12).map(({ product, store }) => (
                      <button
                        key={`${store.id}-${product.id}`}
                        type="button"
                        onClick={() => {
                          setOpenStoreTabOverride('loja');
                          setOpenStoreId(store.id);
                        }}
                        className="w-full text-left bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl p-3.5 flex items-center justify-between gap-3 hover:border-[#09090B]/25 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-[#09090B] truncate">
                            {product.name}
                          </div>
                          <div className="text-[12.5px] text-[#52525B] mt-0.5 truncate">
                            {product.condition} · {product.specs} · {store.name}
                          </div>
                          <div className="text-[12px] font-semibold text-[#A62632] mt-1">
                            {product.warrantyLabel}
                          </div>
                        </div>
                        <div className="text-[15px] font-extrabold text-[#09090B] tabular-nums shrink-0">
                          {formatBRL(product.price)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {selectedCategory !== 'Loja' && (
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
                          onClick={() => {
                            setOpenStoreTabOverride('servicos');
                            setOpenStoreId(store.id);
                          }}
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
            )}

            {filteredStores.length > 0 && (
              <div>
                <div className="text-[14px] font-bold text-[#09090B] mb-2.5">
                  Lojas ({filteredStores.length})
                </div>
                <div className="flex flex-col gap-3">
                  {filteredStores.map((st) =>
                    renderStoreCard(st, {
                      isPremium: storeRotation
                        ? storeRotation.premiumStoreIds.includes(st.id)
                        : st.plan !== 'gratis',
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== ABA SACOLA ===================== */}
      {tab === 'sacola' && (
        <SacolaScreen
          bagSubTab={bagSubTab}
          setBagSubTab={setBagSubTab}
          clientOrders={clientOrders}
          activeStores={activeStores}
          cityName={selectedCity?.name ?? 'Balsas'}
          isGuest={isGuest}
          onBackHome={() => setTab('inicio')}
          onGoToAuth={goToAuth}
          onOpenOrder={(orderId) => setTrackOrderId(orderId)}
          onReviewOrder={(orderId) => setReviewOrderId(orderId)}
          onShowToast={showToast}
        />
      )}

      {/* ===================== ABA PERFIL ===================== */}
      {tab === 'perfil' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white">
          <div className="bg-white px-4 pt-[max(14px,env(safe-area-inset-top))] pb-3 border-b border-[#E4E4E7] shrink-0">
            <div className="flex items-center justify-between h-[44px]">
              <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#09090B]">
                Perfil
              </h1>
              <span className="text-[12px] font-semibold text-[#52525B]">
                zunet.com.br
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(96px+env(safe-area-inset-bottom,0px))] bg-[#F8F8F9]">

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
                    <div className="text-[13px] text-[#4B5563] mt-0.5">
                      Acesso 100% gratuito para clientes. Entre sem taxas para acompanhar pedidos e salvar lojas favoritas.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={goToAuth}
                  className="w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14.5px] font-bold transition-colors"
                >
                  Entrar ou criar conta gratuita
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
        </div>
      )}

      {/* ===================== BOTTOM NAVIGATION FIXA ===================== */}
      <ZunetBottomNav
        activeTab={tab}
        onTabChange={setTab}
        bagCount={sacolaBadgeCount}
        onQuickAction={handleOpenQuickQuote}
      />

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
                  Selecionar bairro e cidade
                </div>
                <div className="text-[12.5px] text-[#52525B]">
                  Atual: {cityLabel} • {activeNeighborhood}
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
              {/* Bairros em Balsas – MA */}
              <div className="space-y-2">
                <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                  Bairros em {cityLabel}
                </div>
                <div className="flex flex-wrap gap-2">
                  {BALSAS_NEIGHBORHOODS.map((bairro) => {
                    const isCurrent =
                      activeNeighborhood.toLowerCase() === bairro.toLowerCase();
                    return (
                      <button
                        key={bairro}
                        type="button"
                        onClick={() => {
                          setSelectedNeighborhood(bairro);
                          setCityPickerOpen(false);
                          showToast(`Bairro selecionado: ${bairro} (${cityLabel}).`);
                        }}
                        className={`h-[38px] px-3.5 rounded-full text-[13px] font-semibold transition-colors border ${
                          isCurrent
                            ? 'bg-[#B91C1C] text-[#FFFFFF] border-[#B91C1C]'
                            : 'bg-[#FFFFFF] text-[#111827] border-[#E4E4E7] hover:border-[#B91C1C]/50'
                        }`}
                      >
                        {bairro}
                      </button>
                    );
                  })}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const trimmed = customNeighborhoodInput.trim();
                    if (!trimmed) return;
                    setSelectedNeighborhood(trimmed);
                    setCustomNeighborhoodInput('');
                    setCityPickerOpen(false);
                    showToast(`Bairro selecionado: ${trimmed} (${cityLabel}).`);
                  }}
                  className="flex gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={customNeighborhoodInput}
                    onChange={(e) => setCustomNeighborhoodInput(e.target.value)}
                    placeholder="Outro bairro..."
                    className="flex-1 min-w-0 h-[42px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#B91C1C] text-[13.5px] text-[#09090B] placeholder:text-[#52525B] outline-none"
                  />
                  <button
                    type="submit"
                    className="h-[42px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-[#FFFFFF] text-[13px] font-bold shrink-0 transition-colors"
                  >
                    Aplicar
                  </button>
                </form>
              </div>

              {/* Cidades */}
              <div className="space-y-2">
                <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#52525B]">
                  Cidade ativa
                </div>
                {state.cities.map((city) => {
                  const isComingSoon = !city.available;
                  const isSelected = !isComingSoon && selectedCity?.id === city.id;
                  const cityFullLabel = `${city.name} - ${city.uf}`;
                  const cityStoreCount = state.stores.filter(
                    (s) =>
                      s.status === 'ativa' &&
                      s.city.toLowerCase() === cityFullLabel.toLowerCase()
                  ).length;
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => {
                        if (isComingSoon) {
                          setCityPickerOpen(false);
                          setComingSoonCityLabel(cityFullLabel);
                          return;
                        }
                        selectCity(city.id);
                        setCityPickerOpen(false);
                        showToast(`${cityFullLabel} está ativa na ZUNET.`);
                      }}
                      className={`w-full min-h-[56px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-[14px] font-semibold transition-colors ${
                        isSelected
                          ? 'bg-[#09090B] text-[#FFFFFF]'
                          : isComingSoon
                          ? 'bg-[#F8F8F9] border border-[#E4E4E7] text-[#52525B] hover:border-[#A62632]/40'
                          : 'bg-[#FFFFFF] border border-[#E4E4E7] text-[#09090B] hover:border-[#A62632]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <MapPin
                          size={16}
                          className={
                            isSelected
                              ? 'text-[#FFFFFF] shrink-0'
                              : isComingSoon
                              ? 'text-[#52525B] shrink-0'
                              : 'text-[#A62632] shrink-0'
                          }
                        />
                        <span className="min-w-0">
                          <span className="block truncate">{cityFullLabel}</span>
                          {!isComingSoon && (
                            <span
                              className={`block text-[11.5px] font-medium ${
                                isSelected ? 'text-[#FFFFFF]/75' : 'text-[#52525B]'
                              }`}
                            >
                              {cityStoreCount > 0
                                ? `Cidade ativa · ${cityStoreCount} ${cityStoreCount === 1 ? 'loja disponível' : 'lojas disponíveis'}`
                                : 'Cidade ativa · Lojas disponíveis: Em breve'}
                            </span>
                          )}
                        </span>
                      </span>
                      {isSelected ? (
                        <Check size={16} strokeWidth={2.5} className="shrink-0" />
                      ) : isComingSoon ? (
                        <span className="text-[11px] font-semibold text-[#52525B] shrink-0">
                          Em breve
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                <div className="rounded-xl bg-[#F8F8F9] border border-[#E4E4E7] px-3.5 py-2.5 text-[12px] text-[#52525B] leading-relaxed flex items-center justify-between gap-2">
                  <span>
                    <strong className="text-[#09090B]">Estado sem lojas:</strong> visualizar tela &ldquo;Em breve&rdquo;
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewEmptyCity((prev) => !prev);
                      setCityPickerOpen(false);
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11.5px] font-bold shrink-0 transition-colors ${
                      previewEmptyCity
                        ? 'bg-[#991B1B] text-[#FFFFFF]'
                        : 'bg-[#FFFFFF] border border-[#D4D4D8] text-[#111827]'
                    }`}
                  >
                    {previewEmptyCity ? 'Ativo' : 'Simular'}
                  </button>
                </div>
              </div>

              {onOpenCitySelect && state.cities.length > 1 && (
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
            if (!selectedCity || !selectedCity.available) {
              const fallback = state.cities.find((c) => c.available);
              if (fallback) selectCity(fallback.id);
            }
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
                if (!selectedCity || !selectedCity.available) {
                  const fallback = state.cities.find((c) => c.available);
                  if (fallback) selectCity(fallback.id);
                }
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

              <label className="block">
                <span className="text-[13px] font-bold text-[#09090B]">
                  WhatsApp para retorno
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  value={quotePhone}
                  onChange={(e) => setQuotePhone(formatPhoneBR(e.target.value))}
                  placeholder="(99) 99999-9999"
                  className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[14.5px] text-[#09090B] placeholder:text-[#52525B] outline-none"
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
                    {validBudget > 0 ? 'Valor de referência · orçamento grátis' : 'Orçamento 100% gratuito e sem compromisso'}
                  </div>
                  <div className="text-[11.5px] text-[#4B5563]">
                    Sem taxa da ZUNET · valores finais são informados pela loja antes da contratação
                  </div>
                </div>
                <div className="text-[15px] font-extrabold text-[#09090B] tabular-nums whitespace-nowrap">
                  {validBudget > 0 ? formatBRL(validBudget) : 'Grátis'}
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

      {/* ===================== MENU LATERAL (HAMBÚRGUER) ===================== */}
      {menuDrawerOpen && (
        <div
          onClick={() => setMenuDrawerOpen(false)}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            aria-label="Menu principal"
            className="w-[82%] max-w-[300px] h-full bg-[#FFFFFF] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="bg-[#B91C1C] px-4 pt-[max(16px,env(safe-area-inset-top))] pb-4 text-[#FFFFFF]">
              <div className="flex items-center justify-between">
                <ZunetLogo size="sm" dark showWordmark />
                <button
                  type="button"
                  onClick={() => setMenuDrawerOpen(false)}
                  aria-label="Fechar menu"
                  className="w-[38px] h-[38px] -mr-1.5 rounded-full hover:bg-[#FFFFFF]/15 flex items-center justify-center text-[#FFFFFF]"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="mt-3 text-[13px] font-semibold text-[#FFFFFF]/90 truncate">
                {currentUser ? currentUser.name : 'Visitante ZUNET'}
              </div>
              <div className="text-[11.5px] text-[#FFFFFF]/75 truncate">
                {cityLabel} • {activeNeighborhood}
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setTab('inicio');
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-semibold text-[#111827] hover:bg-[#FDF2F2]"
              >
                <Home size={18} className="text-[#B91C1C]" />
                <span>Início</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setTab('busca');
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-semibold text-[#111827] hover:bg-[#FDF2F2]"
              >
                <Search size={18} className="text-[#B91C1C]" />
                <span>Buscar lojas e serviços</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setTab('sacola');
                  setBagSubTab('itens');
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center justify-between text-[14px] font-semibold text-[#111827] hover:bg-[#FDF2F2]"
              >
                <span className="flex items-center gap-3">
                  <ShoppingBag size={18} className="text-[#B91C1C]" />
                  <span>Sacola</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FDF2F2] text-[#B91C1C] text-[11.5px] font-bold tabular-nums">
                  {sacolaBadgeCount}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setCityPickerOpen(true);
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-semibold text-[#111827] hover:bg-[#FDF2F2]"
              >
                <MapPin size={18} className="text-[#B91C1C]" />
                <span>Selecionar bairro</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  if (!currentUser) {
                    requestAuth('ver notificações e avisos de pedidos');
                    return;
                  }
                  setNotificationsOpen(true);
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-semibold text-[#111827] hover:bg-[#FDF2F2]"
              >
                <Bell size={18} className="text-[#B91C1C]" />
                <span>Notificações</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setTab('perfil');
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-semibold text-[#111827] hover:bg-[#FDF2F2]"
              >
                <User size={18} className="text-[#B91C1C]" />
                <span>{currentUser ? 'Meu perfil' : 'Entrar ou criar conta'}</span>
              </button>

              <div className="my-2 border-t border-[#F3F4F6]" />

              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  onStartStoreRegistration();
                }}
                className="w-full h-[46px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-bold text-[#B91C1C] bg-[#FDF2F2] hover:bg-[#FEE2E2]"
              >
                <StoreIcon size={18} />
                <span>Quero vender na ZUNET</span>
              </button>

              <div className="pt-1">
                <PWAInstallButton onInstalled={() => setMenuDrawerOpen(false)} />
              </div>
            </nav>

            {currentUser && (
              <div className="p-3 border-t border-[#F3F4F6]">
                <button
                  type="button"
                  onClick={() => {
                    setMenuDrawerOpen(false);
                    handleLogout();
                  }}
                  className="w-full h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-[13.5px] font-semibold text-[#52525B] hover:bg-[#F3F4F6]"
                >
                  <LogOut size={17} />
                  <span>Sair da conta</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* ===================== MODAL LEITOR QR ===================== */}
      {qrModalOpen && (
        <div
          onClick={() => setQrModalOpen(false)}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = qrCodeInput.trim();
              if (!trimmed) return;
              const matched = activeStores.find(
                (s) =>
                  s.id.toLowerCase() === trimmed.toLowerCase() ||
                  s.name.toLowerCase().includes(trimmed.toLowerCase())
              );
              setQrModalOpen(false);
              if (matched) {
                setOpenStoreId(matched.id);
              } else {
                setSearchQuery(trimmed);
                showToast(`Buscando "${trimmed}" na ZUNET.`);
              }
            }}
            className="w-full bg-[#FFFFFF] rounded-t-3xl p-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 border-t border-[#E4E4E7]"
          >
            <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto" />
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#FDF2F2] text-[#B91C1C] flex items-center justify-center shrink-0">
                  <ScanQrCode size={20} />
                </div>
                <div>
                  <div className="text-[16px] font-extrabold text-[#09090B]">
                    Leitor QR ZUNET
                  </div>
                  <div className="text-[12.5px] text-[#52525B]">
                    Digite ou cole o código da loja ou cupom
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Fechar"
                className="w-[40px] h-[40px] -mr-2 -mt-1 flex items-center justify-center text-[#52525B]"
              >
                <X size={20} />
              </button>
            </div>

            <input
              type="text"
              value={qrCodeInput}
              onChange={(e) => setQrCodeInput(e.target.value)}
              placeholder="Ex.: código da loja ou nome do serviço"
              className="w-full h-[46px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#B91C1C] text-[14px] text-[#09090B] placeholder:text-[#52525B] outline-none"
            />

            <button
              type="submit"
              className="w-full h-[46px] rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-[#FFFFFF] text-[14.5px] font-bold transition-colors"
            >
              Buscar código
            </button>
          </form>
        </div>
      )}

      {/* ===================== MODAL AÇÃO RÁPIDA: PEDIR ORÇAMENTO ===================== */}
      {quickQuoteSheetOpen && (
        <div
          onClick={() => setQuickQuoteSheetOpen(false)}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/50 z-50 flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-[#FFFFFF] rounded-t-3xl p-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 max-h-[80dvh] flex flex-col border-t border-[#E4E4E7]"
          >
            <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto shrink-0" />
            <div className="flex items-start justify-between gap-2 shrink-0">
              <div>
                <div className="text-[17px] font-extrabold text-[#09090B]">
                  Pedir orçamento
                </div>
                <div className="text-[12.5px] text-[#52525B] mt-0.5">
                  {activeStores.length > 0
                    ? `Escolha uma loja em ${cityLabel}`
                    : `${cityLabel} · Lojas disponíveis em breve`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickQuoteSheetOpen(false)}
                aria-label="Fechar"
                className="w-[40px] h-[40px] -mr-2 -mt-1 flex items-center justify-center text-[#52525B]"
              >
                <X size={20} />
              </button>
            </div>

            {activeStores.length > 0 ? (
              <div className="overflow-y-auto overscroll-contain space-y-2 pr-0.5">
                {activeStores.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setQuickQuoteSheetOpen(false);
                      setQuoteStore(st);
                      setQuoteServiceId(null);
                      setQuoteDevice('');
                      setQuoteIssue('');
                      setQuoteBudget('');
                      setQuoteDeliveryMode(st.freeDelivery ? 'entrega' : 'retirada');
                    }}
                    className="w-full p-3 rounded-2xl border border-[#E4E4E7] hover:border-[#991B1B] bg-[#FFFFFF] flex items-center gap-3 text-left transition-colors"
                  >
                    <StoreAvatar store={st} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-bold text-[#09090B] truncate">
                        {st.name}
                      </div>
                      <div className="text-[12px] text-[#52525B] truncate">
                        {st.categoryLabel} · {st.etaText}
                      </div>
                    </div>
                    <ChevronRight size={16} className="text-[#991B1B] shrink-0" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-[13.5px] text-[#52525B] leading-relaxed">
                  As primeiras lojas e assistências de {cityLabel} estão sendo cadastradas. Assim que estiverem ativas, você poderá solicitar orçamentos direto por aqui.
                </p>
                <div className="flex flex-col gap-2">
                  {!currentUser && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickQuoteSheetOpen(false);
                        if (onStartClientSignup) {
                          onStartClientSignup();
                        } else {
                          goToAuth();
                        }
                      }}
                      className="w-full h-[46px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] text-[14px] font-bold transition-colors"
                    >
                      Criar conta grátis
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setQuickQuoteSheetOpen(false);
                      onStartStoreRegistration();
                    }}
                    className="w-full h-[44px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F8F8F9] text-[#09090B] text-[13.5px] font-bold transition-colors"
                  >
                    Cadastrar minha loja na ZUNET
                  </button>
                </div>
              </div>
            )}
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
