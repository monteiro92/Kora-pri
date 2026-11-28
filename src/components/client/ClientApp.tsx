import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BatteryCharging,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  FileText,
  Headphones,
  Home,
  Info,
  Keyboard,
  LayoutGrid,
  LogOut,
  MapPin,
  Menu,
  Navigation,
  Pencil,
  Plus,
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
  VerifiedBadge,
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
import { ZunetScrollHeader, ZunetSearchBar } from './ZunetScrollHeader';
import { PhraseAction, ZunetLocationTicker } from '../ZunetLocationTicker';
import { PWAInstallButton } from '../PWAInstallButton';
import { ZunetStatusBarTheme } from '../ZunetStatusBarTheme';
import { useZunetTheme, ZunetTheme } from '../../context/ThemeContext';
import { ThemeSwitcher } from '../ThemeSwitcher';
import { HighlightsCarousel } from './HighlightsCarousel';
import { playNotificationSound } from '../../utils/notificationSounds';
import { processProfilePhotoFile } from '../../utils/profilePhoto';

type ClientTab = 'inicio' | 'busca' | 'sacola' | 'perfil';
type HomeFilter = 'todos' | 'proximos' | 'avaliados' | 'menor_preco' | 'entrega_gratis';
type HomeCategory = ServiceCategory | 'Loja';

const CATEGORIES: { id: HomeCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'Loja', label: 'Loja', icon: <StoreIcon className="w-[22px] h-[22px] text-[#B01E23]" strokeWidth={1.9} /> },
  { id: 'Tela', label: 'Tela', icon: <Smartphone className="w-[22px] h-[22px] text-[#B01E23]" strokeWidth={1.9} /> },
  { id: 'Bateria', label: 'Bateria', icon: <BatteryCharging className="w-[22px] h-[22px] text-[#B01E23]" strokeWidth={1.9} /> },
  { id: 'Reparos', label: 'Reparos', icon: <Wrench className="w-[22px] h-[22px] text-[#B01E23]" strokeWidth={1.9} /> },
  { id: 'Acessórios', label: 'Acessórios', icon: <Headphones className="w-[22px] h-[22px] text-[#B01E23]" strokeWidth={1.9} /> },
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
    requestStoreQuote,
    publicBanners,
    refreshPublicBanners,
    storeRotation,
    refreshStoreRotation,
    refreshPublicStores,
    getProductsForStoreLive,
    clientAvatarUrl,
    updateClientAvatar,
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
  const homeScrollRef = useRef<HTMLElement | null>(null);
  const [cityPickerOpen, setCityPickerOpen] = useState(false);
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const { theme } = useZunetTheme();
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [quickQuoteSheetOpen, setQuickQuoteSheetOpen] = useState(false);
  const [quickQuoteMode, setQuickQuoteMode] = useState<'single' | 'compare'>('single');
  const [quickQuoteSelectedIds, setQuickQuoteSelectedIds] = useState<string[]>([]);
  const [quickQuoteContextOpen, setQuickQuoteContextOpen] = useState(false);
  const [quickQuoteServiceTag, setQuickQuoteServiceTag] = useState('Reparo / Serviço');
  const [quickQuoteDeliveryTag, setQuickQuoteDeliveryTag] = useState('Entrega ou balcão');
  const [quickQuoteCompareStep, setQuickQuoteCompareStep] = useState<'select' | 'details'>('select');
  const [quickQuoteCompareDevice, setQuickQuoteCompareDevice] = useState('');
  const [quickQuoteCompareIssue, setQuickQuoteCompareIssue] = useState('');
  const [quickQuoteLimitNotice, setQuickQuoteLimitNotice] = useState(false);
  const [qrCodeInput, setQrCodeInput] = useState('');
  const [qrMode, setQrMode] = useState<'scan' | 'code'>('code');
  const [qrFeedback, setQrFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [customNeighborhoodInput, setCustomNeighborhoodInput] = useState('');
  const [draftNeighborhood, setDraftNeighborhood] = useState<string>('');
  const [draftComingSoonNeighborhood, setDraftComingSoonNeighborhood] = useState<string | null>(null);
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
      void refreshPublicStores();
    }
  }, [tab, cityLabel, refreshPublicBanners, refreshStoreRotation, refreshPublicStores]);

  useEffect(() => {
    const onFocus = () => {
      void refreshPublicBanners();
      void refreshStoreRotation(cityLabel);
      void refreshPublicStores();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [cityLabel, refreshPublicBanners, refreshStoreRotation, refreshPublicStores]);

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

  const handleThemeToast = (nextTheme: ZunetTheme) => {
    const label =
      nextTheme === 'vermelho'
        ? 'Vermelho'
        : nextTheme === 'escuro'
        ? 'Escuro'
        : 'Claro';
    showToast(`Tema alterado para ${label} em todo o ZUNET.`);
  };

  const renderHeaderThemePicker = (compact = false) => (
    <ThemeSwitcher
      variant="cards"
      compactCards={compact}
      title="Tema do aplicativo"
      onThemeChange={handleThemeToast}
      className={compact ? '' : 'mt-3'}
    />
  );

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  useEffect(() => {
    if (cityPickerOpen) {
      setDraftNeighborhood(activeNeighborhood);
      setDraftComingSoonNeighborhood(null);
      setCustomNeighborhoodInput('');
    }
  }, [cityPickerOpen, activeNeighborhood]);

  useEffect(() => {
    if (qrModalOpen) {
      setQrMode('code');
      setQrFeedback(null);
    }
  }, [qrModalOpen]);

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

  const activeClientId = currentUser?.id ?? 'guest';
  const clientOrders = useMemo(
    () => state.orders.filter((o) => o.clientId === activeClientId),
    [state.orders, activeClientId]
  );

  const unreadNotificationsCount = useMemo(
    () =>
      state.notifications.filter(
        (n) => n.userId === activeClientId && !n.read
      ).length,
    [state.notifications, activeClientId]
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

  const renderStoreCard = (store: Store, _options?: { isPremium?: boolean }) => {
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
        className="w-full bg-[#FFFFFF] border border-[#EFE3E3] rounded-[20px] p-4 flex flex-col gap-3 transition-all active:scale-[0.995] cursor-pointer text-left"
      >
        {/* Top Highlight Pill (optional per card) */}
        {store.highlightTag && (
          <span className="self-start bg-[#F1F1F1] text-[#333333] text-[13px] font-semibold px-2.5 py-[5px] rounded-full leading-none">
            {store.highlightTag === 'melhor_avaliado' ? 'Melhor avaliado' : 'Mais próximo'}
          </span>
        )}

        {/* Card Header: 56x56 Emblem + Store Identity */}
        <div className="flex items-center gap-3">
          <StoreAvatar store={store} size="card" />

          <div className="flex-1 min-w-0 flex flex-col gap-[3px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-[18px] font-semibold text-[#111111] leading-snug tracking-[-0.01em] line-clamp-2">
                {store.name}
              </h3>

              {store.verified ? (
                <span
                  title="Loja verificada"
                  aria-label="Loja verificada"
                  className="inline-flex items-center justify-center shrink-0"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <circle cx="12" cy="12" r="10" fill="#2A6FDB" />
                    <path
                      d="M7.5 12.5l3 3 6-6.5"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTrustInfoStoreId((prev) => (prev === store.id ? null : store.id));
                  }}
                  aria-label="Informações sobre loja cadastrada"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F1F1F1] text-[#333333] hover:bg-[#E5E7EB] text-[14px] font-medium shrink-0 whitespace-nowrap transition-colors"
                >
                  <span>Cadastrada</span>
                  <Info size={11.5} strokeWidth={2.2} className="text-[#555555] shrink-0" />
                </button>
              )}
            </div>

            {showTrustTooltip && !store.verified && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="mt-1 rounded-xl bg-[#F9FAFB] border border-[#EFE3E3] px-2.5 py-2 text-[13px] text-[#333333] leading-snug flex items-start justify-between gap-2"
              >
                <span>
                  Loja com cadastro ativo na ZUNET em {selectedCity?.name ?? 'Balsas'}. O selo de verificação documental é opcional.
                </span>
                <button
                  type="button"
                  onClick={() => setTrustInfoStoreId(null)}
                  aria-label="Fechar aviso"
                  className="text-[#555555] hover:text-[#111111] p-0.5 shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            <p className="text-[13px] text-[#555555] truncate leading-snug">
              {store.categoryLabel}
            </p>

            <div className="flex items-center flex-wrap gap-1 text-[13px] text-[#555555] tabular-nums leading-snug">
              {store.rating !== null ? (
                <>
                  <Star
                    size={14}
                    strokeWidth={1.8}
                    className="text-[#E8A020] shrink-0"
                    fill="#E8A020"
                  />
                  <strong className="font-semibold text-[#111111]">
                    {store.rating.toFixed(1).replace('.', ',')}
                  </strong>
                  <span>
                    ({store.reviewCount} {store.reviewCount === 1 ? 'avaliação' : 'avaliações'}) ·{' '}
                    {store.distanceKm.toFixed(1).replace('.', ',')} km
                  </span>
                </>
              ) : (
                <span>
                  Novo na ZUNET · {store.distanceKm.toFixed(1).replace('.', ',')} km
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Badges Row */}
        <div className="flex flex-wrap gap-2">
          <span className="bg-[#F1F1F1] text-[#333333] text-[13px] font-medium px-2.5 py-[5px] rounded-full leading-none">
            {store.freeDelivery ? 'Entrega grátis' : 'Retirada na loja'}
          </span>
          <span className="bg-[#F1F1F1] text-[#333333] text-[13px] font-medium px-2.5 py-[5px] rounded-full leading-none">
            {warrantyDays}d garantia
          </span>
        </div>

        {/* Card Footer */}
        <div className="pt-3 border-t border-[#EFE3E3] flex items-center justify-between gap-2">
          <div className="min-w-0 flex flex-col">
            <span className="text-[13px] text-[#555555] leading-tight truncate">
              A partir de
            </span>
            {summary.minPrice !== null ? (
              <strong className="text-[22px] font-semibold text-[#111111] tabular-nums leading-tight mt-0.5">
                {formatBRL(summary.minPrice)}
              </strong>
            ) : (
              <strong className="text-[15px] font-semibold text-[#111111] leading-tight mt-0.5">
                Sob orçamento
              </strong>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setOpenStoreId(store.id);
              }}
              className="h-[44px] px-2 text-[14px] font-medium text-[#111111] hover:text-[#333333] inline-flex items-center gap-0.5 transition-colors"
            >
              <span>Ver loja</span>
              <span aria-hidden="true" className="text-[16px] leading-none">›</span>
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
              className="h-[44px] px-5 rounded-[12px] bg-[#F4F4F5] hover:bg-[#E4E4E7] active:scale-[0.98] border border-[#E4E4E7] text-[#111111] text-[15px] font-medium transition-all inline-flex items-center justify-center"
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
              <div className="text-[18px] font-semibold text-[#09090B]">
                Entre para continuar
              </div>
              <p className="text-[14px] text-[#52525B] leading-relaxed">
                Crie uma conta ou entre para {authPromptReason} na ZUNET.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={goToAuth}
                  className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-medium transition-colors"
                >
                  Entrar ou criar conta
                </button>
                <button
                  type="button"
                  onClick={() => setAuthPromptReason(null)}
                  className="w-full h-[46px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#09090B] text-[14px] font-medium"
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

  const handleProfilePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await processProfilePhotoFile(file);
      updateClientAvatar(dataUrl);
      showToast('Foto de perfil atualizada!');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Não foi possível carregar a foto.');
    }
  };

  const handleTickerAction = (action: PhraseAction) => {
    if (action === 'quote') {
      handleOpenQuickQuote();
    } else if (action === 'register_store') {
      onStartStoreRegistration();
    }
  };

  return (
    <MobileShell bgClassName="bg-[var(--z-canvas)]">
      {!suppressStatusBarTheme && (
        <ZunetStatusBarTheme
          isCrimsonHeader={tab === 'inicio'}
          headerTheme={theme}
        />
      )}
      {/* ===================== ABA INÍCIO ===================== */}
      {tab === 'inicio' && (
        <div
          className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--z-canvas)] text-[var(--z-ink)] transition-colors duration-200"
        >
          {/* Header que recolhe ao rolar mantendo busca e cidade sempre acessíveis */}
          <ZunetScrollHeader
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            cityName={selectedCity?.name ?? 'Balsas'}
            cityUf={selectedCity?.uf ?? 'MA'}
            bagCount={sacolaBadgeCount}
            unreadNotificationsCount={unreadNotificationsCount}
            headerTheme={theme}
            scrollContainerRef={homeScrollRef}
            onOpenMenu={() => setMenuDrawerOpen(true)}
            onLogoClick={() => {
              setSelectedCategory(null);
              setHomeFilter('todos');
              setSearchQuery('');
              homeScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenNotifications={() => {
              if (!currentUser) {
                requestAuth('ver notificações e avisos de pedidos');
                return;
              }
              setNotificationsOpen(true);
            }}
            onOpenBag={() => {
              setTab('sacola');
              setBagSubTab('itens');
            }}
            onOpenProfile={() => {
              setTab('perfil');
            }}
            profileAvatarUrl={clientAvatarUrl}
            profileName={currentUser?.name}
            onOpenQr={() => {
              setQrCodeInput('');
              setQrModalOpen(true);
            }}
            onOpenCityPicker={() => {
              setCustomNeighborhoodInput('');
              setCityPickerOpen(true);
            }}
          />

          <main
            ref={homeScrollRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-24 bg-[var(--z-canvas)]"
          >
            {/* Carrossel horizontal Destaques — Stories de lojas e Patrocinados */}
            <HighlightsCarousel
              stores={state.stores}
              currentUserId={currentUser?.id ?? null}
              onOpenStore={(storeId) => setOpenStoreId(storeId)}
            />

            {/* Carrossel de Banners da Página Inicial (gerenciado pelo Admin Master em tempo real) */}
            {activeBannerCount > 0 && (
              <div className="mt-3 mb-3">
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
                  className="relative mx-4 overflow-hidden rounded-[20px] touch-pan-y select-none shadow-[0_10px_25px_-5px_rgba(185,28,28,0.45)]"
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

            {/* Barra de pesquisa posicionada abaixo do banner */}
            <div className="px-4 mt-3 mb-4">
              <ZunetSearchBar
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                headerTheme={theme}
                onOpenQr={() => {
                  setQrCodeInput('');
                  setQrModalOpen(true);
                }}
              />
            </div>

            {/* Filtros Horizontais em Pílula */}
            <div>
              <div className="flex gap-2 px-4 overflow-x-auto no-scrollbar">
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
                      className={`h-[44px] px-[18px] rounded-full text-[14px] font-medium whitespace-nowrap shrink-0 border-[1.5px] transition-colors ${
 active
 ? 'bg-[#B01E23] text-[#FFFFFF] border-[#B01E23]'
 : 'bg-[#FFFFFF] border-[#E2D6D6] text-[#111111] hover:border-[#B01E23]/50'
 }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vitrine de Lojas com duas filas independentes: 1ª Lojas Premium, 2ª Lojas disponíveis */}
            <div ref={storesSectionRef} className="px-4 pt-[18px] scroll-mt-4">
              {activeStores.length === 0 ? (
                <div className="rounded-[20px] border border-[#EFE3E3] bg-[#FFFFFF] p-5 text-center space-y-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#FBEDED] text-[#B01E23] mx-auto flex items-center justify-center">
                    <StoreIcon size={22} />
                  </div>

                  <div>
                    <h3 className="text-[16px] font-semibold text-[#111111] tracking-[-0.01em]">
                      Lojas disponíveis: Em breve
                    </h3>
                    <p className="text-[13px] text-[#555555] mt-1 leading-relaxed">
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
                        className="w-full h-[46px] rounded-[12px] bg-[#B01E23] hover:bg-[#96181D] text-[#FFFFFF] text-[14px] font-medium transition-colors"
                      >
                        Criar conta grátis
                      </button>
                    ) : (
                      <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2.5 text-[13px] font-semibold text-[#065F46]">
                        Conta ativa automaticamente em {cityLabel}. Assim que as primeiras lojas entrarem, elas aparecerão aqui.
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={onStartStoreRegistration}
                      className="w-full h-[44px] rounded-[12px] border border-[#EFE3E3] bg-[#FFFFFF] hover:bg-[#FFFAFA] text-[#111111] text-[14px] font-medium transition-colors"
                    >
                      Cadastrar minha loja
                    </button>

                    {previewEmptyCity && (
                      <button
                        type="button"
                        onClick={() => setPreviewEmptyCity(false)}
                        className="w-full h-[38px] text-[14px] font-medium text-[#B01E23] hover:underline"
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
                      className="w-full h-[44px] rounded-[12px] bg-[#111111] text-[#FFFFFF] text-[14px] font-medium"
                    >
                      Ver todas as lojas
                    </button>
                  }
                />
              ) : (
                <div className="space-y-3.5">
                  <div className="pb-0.5 flex items-center justify-between gap-2">
                    <h2 className="text-[18px] font-semibold text-[#111111] tracking-[-0.01em] truncate">
                      Lojas perto de você
                    </h2>
                    {(selectedCategory || homeFilter !== 'todos' || searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory(null);
                          setHomeFilter('todos');
                          setSearchQuery('');
                        }}
                        className="text-[14px] font-medium text-[#B01E23] min-h-[36px] px-1 shrink-0"
                      >
                        Limpar
                      </button>
                    )}
                  </div>

                  {/* 1ª SEÇÃO — LOJAS PREMIUM (oculta automaticamente se vazia) */}
                  {premiumStores.length > 0 && (
                    <section aria-label="Lojas Premium">
                      <div className="flex flex-col gap-3.5">
                        {premiumStores.map((st) => renderStoreCard(st, { isPremium: true }))}
                      </div>
                    </section>
                  )}

                  {/* 2ª SEÇÃO — LOJAS DISPONÍVEIS / FREE (oculta automaticamente se vazia) */}
                  {freeStores.length > 0 && (
                    <section aria-label="Lojas disponíveis">
                      <div className="flex flex-col gap-3.5">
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
          <div className="bg-[#FFFFFF] px-4 zunet-header-safe-top pb-3 border-b border-[#E4E4E7] shrink-0">
            <h1 className="text-[22px] font-bold tracking-[-0.02em] text-[#09090B]">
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
                className="flex-1 min-w-0 bg-transparent border-0 text-[15px] text-[#09090B] placeholder:text-[#52525B] outline-none"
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
                className={`h-[40px] px-4 rounded-full text-[14px] font-medium shrink-0 transition-colors ${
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
                  className={`h-[40px] px-4 rounded-full text-[14px] font-medium shrink-0 transition-colors ${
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

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-24 space-y-5">
            {(selectedCategory === 'Loja' || (matchingProducts.length > 0 && (Boolean(searchQuery.trim()) || selectedCategory === 'Acessórios'))) && (
              <div>
                <div className="text-[14px] font-semibold text-[#09090B] mb-2.5">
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
                          <div className="text-[15px] font-semibold text-[#09090B] truncate">
                            {product.name}
                          </div>
                          <div className="text-[13px] text-[#52525B] mt-0.5 truncate">
                            {product.condition} · {product.specs} · {store.name}
                          </div>
                          <div className="text-[13px] font-semibold text-[#A62632] mt-1">
                            {product.warrantyLabel}
                          </div>
                        </div>
                        <div className="text-[15px] font-semibold text-[#09090B] tabular-nums shrink-0">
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
                <div className="text-[14px] font-semibold text-[#09090B] mb-2.5">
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
                            <div className="text-[15px] font-semibold text-[#09090B] truncate">
                              {srv.name}
                            </div>
                            <div className="text-[13px] text-[#52525B] mt-0.5 truncate">
                              {srv.deviceModel} · {store.name}
                            </div>
                            <div className="text-[13px] font-semibold text-[#A62632] mt-1">
                              {srv.warrantyDays} dias de garantia · {srv.estimatedTime}
                            </div>
                          </div>
                          <div className="text-[15px] font-semibold text-[#09090B] tabular-nums shrink-0">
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
                <div className="text-[14px] font-semibold text-[#09090B] mb-2.5">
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
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--z-canvas)]">
          <div className="bg-[#FFFFFF] px-5 zunet-header-safe-top pb-3.5 border-b border-[#E4E4E7] shrink-0">
            <div className="flex items-center justify-between h-[44px]">
              <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[#09090B]">
                Perfil
              </h1>
              <span className="text-[13px] font-medium text-[#52525B]">
                zunet.com.br
              </span>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-4 pb-24 bg-[var(--z-canvas)] space-y-4">
          {isGuest ? (
            <>
              {/* Hero Card — Modo visitante */}
              <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-[24px] p-5 shadow-[0_6px_24px_rgba(15,23,42,0.05)] space-y-4">
                <div className="flex items-start gap-3.5">
                  <label
                    title="Adicionar ou trocar foto de perfil"
                    className="relative w-[56px] h-[56px] rounded-[18px] bg-[#09090B] text-[#FFFFFF] flex items-center justify-center shrink-0 cursor-pointer group"
                  >
                    {clientAvatarUrl ? (
                      <img
                        src={clientAvatarUrl}
                        alt="Foto de perfil"
                        referrerPolicy="no-referrer"
                        className="w-full h-full rounded-[18px] object-cover"
                      />
                    ) : (
                      <User size={25} strokeWidth={1.9} />
                    )}
                    <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#B01E23] text-[#FFFFFF] flex items-center justify-center ring-2 ring-[#FFFFFF] shadow-xs">
                      <Camera size={11} strokeWidth={2.2} />
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleProfilePhotoChange(e)}
                      className="hidden"
                    />
                  </label>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="text-[18px] font-semibold tracking-[-0.01em] text-[#09090B] leading-tight">
                        Modo visitante
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#52525B] text-[13px] font-semibold tracking-[0.04em] uppercase">
                        GRATUITO
                      </span>
                    </div>
                    <p className="text-[14px] text-[#52525B] leading-[1.45] mt-1.5">
                      Acesso 100% gratuito para clientes. Entre sem taxas para acompanhar pedidos e salvar lojas favoritas.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 pt-0.5">
                  <button
                    type="button"
                    onClick={goToAuth}
                    data-theme-static="true"
                    className="w-full h-[50px] rounded-[16px] bg-[#A61C28] hover:bg-[#8E1519] active:scale-[0.99] text-[#FFFFFF] text-[15px] font-medium inline-flex items-center justify-center gap-2 transition-all shadow-[0_6px_16px_rgba(166,28,40,0.22)]"
                  >
                    <span>Entrar ou criar conta gratuita</span>
                    <ArrowRight size={17} strokeWidth={2.3} />
                  </button>

                  <div className="flex items-center justify-center gap-1.5 text-[13px] font-medium text-[#52525B]">
                    <ShieldCheck size={15} strokeWidth={2.1} className="text-[#059669] shrink-0" />
                    <span>Leva menos de 1 minuto</span>
                    <span aria-hidden="true" className="text-[#94A3B8]">•</span>
                    <span>Sem mensalidades</span>
                  </div>
                </div>
              </div>

              {/* Grupo de Links — Cidade, Ajuda e Termos */}
              <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-[24px] overflow-hidden shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
                <button
                  type="button"
                  onClick={() => setCityPickerOpen(true)}
                  className="w-full min-h-[68px] px-4 py-3.5 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left border-b border-[#F1F5F9] transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#FDF2F3] text-[#B01E23] flex items-center justify-center shrink-0">
                    <MapPin size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Cidade: {cityLabel}
                    </span>
                    <span className="block text-[13px] text-[#52525B] mt-0.5 truncate">
                      Exibindo lojas e assistências locais
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setProfileSubView('help')}
                  className="w-full min-h-[68px] px-4 py-3.5 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left border-b border-[#F1F5F9] transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#F3F4F6] text-[#374151] flex items-center justify-center shrink-0">
                    <Headphones size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Ajuda e suporte
                    </span>
                    <span className="block text-[13px] text-[#52525B] mt-0.5 truncate">
                      Dúvidas sobre pedidos e orçamentos
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setProfileSubView('terms')}
                  className="w-full min-h-[62px] px-4 py-3.5 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#F3F4F6] text-[#374151] flex items-center justify-center shrink-0">
                    <FileText size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Termos e privacidade
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>
              </div>

              {/* Card Destaque — Cadastrar minha loja na ZUNET */}
              <button
                type="button"
                onClick={onStartStoreRegistration}
                className="w-full bg-[#FFFFFF] border border-[#F5C2CB] hover:border-[#B01E23]/60 rounded-[24px] p-4 shadow-[0_4px_18px_rgba(166,28,40,0.06)] flex items-center gap-3.5 text-left transition-all active:scale-[0.99]"
              >
                <span
                  data-theme-static="true"
                  className="w-[46px] h-[46px] rounded-[15px] bg-[#A61C28] text-[#FFFFFF] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(166,28,40,0.22)]"
                >
                  <StoreIcon size={22} strokeWidth={2} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[16px] font-semibold text-[#09090B] leading-snug truncate">
                    Cadastrar minha loja na ZUNET
                  </span>
                  <span className="block text-[13px] text-[#52525B] mt-0.5 truncate">
                    Venda produtos ou receba pedidos de serviço
                  </span>
                </span>
                <ChevronRight size={19} className="text-[#B01E23] shrink-0" />
              </button>

              {/* Seletor de Tema Global */}
              {renderHeaderThemePicker(false)}

              {/* Rodapé institucional local */}
              <div className="pt-1 flex justify-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFFFFF] border border-[#E4E4E7] shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                  <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Conectando você ao comércio local de {selectedCity?.name ?? 'Balsas'}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-[24px] p-4 shadow-[0_4px_18px_rgba(15,23,42,0.04)] flex items-center gap-3.5">
                <label
                  title="Adicionar ou trocar foto de perfil"
                  className="relative w-[54px] h-[54px] rounded-[17px] bg-[#09090B] text-[#FFFFFF] flex items-center justify-center text-[18px] font-semibold shrink-0 cursor-pointer group"
                >
                  {clientAvatarUrl ? (
                    <img
                      src={clientAvatarUrl}
                      alt={`Foto de ${currentUser?.name ?? 'perfil'}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full rounded-[17px] object-cover"
                    />
                  ) : (
                    getInitials(currentUser?.name ?? 'Cliente')
                  )}
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#B01E23] text-[#FFFFFF] flex items-center justify-center ring-2 ring-[#FFFFFF] shadow-xs">
                    <Camera size={11} strokeWidth={2.2} />
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleProfilePhotoChange(e)}
                    className="hidden"
                  />
                </label>
                <div className="flex-1 min-w-0">
                  <div className="text-[16px] font-semibold text-[#09090B] truncate">
                    {currentUser?.name}
                  </div>
                  <div className="text-[13px] text-[#52525B] mt-0.5 truncate">
                    {currentUser?.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileSubView('edit')}
                  className="h-[40px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#FAFAFB] text-[14px] font-medium text-[#09090B] shrink-0 transition-colors"
                >
                  Editar
                </button>
              </div>

              <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-[24px] overflow-hidden shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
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
                    className={`w-full min-h-[58px] px-4 py-3 bg-transparent hover:bg-[#FAFAFB] flex items-center justify-between text-left transition-colors ${
 idx < arr.length - 1 ? 'border-b border-[#F1F5F9]' : ''
 }`}
                  >
                    <span className="min-w-0 pr-2">
                      <span className="block text-[15px] font-semibold text-[#09090B]">
                        {row.title}
                      </span>
                      <span className="block text-[13px] text-[#52525B] font-medium mt-0.5 truncate">
                        {row.sub}
                      </span>
                    </span>
                    <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                  </button>
                ))}
              </div>

              <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-[24px] overflow-hidden shadow-[0_4px_18px_rgba(15,23,42,0.04)]">
                <button
                  type="button"
                  onClick={() => setCityPickerOpen(true)}
                  className="w-full min-h-[66px] px-4 py-3 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left border-b border-[#F1F5F9] transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#FDF2F3] text-[#B01E23] flex items-center justify-center shrink-0">
                    <MapPin size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Cidade: {cityLabel}
                    </span>
                    <span className="block text-[13px] text-[#52525B] mt-0.5 truncate">
                      Exibindo lojas e assistências locais
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  className="w-full min-h-[62px] px-4 py-3 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left border-b border-[#F1F5F9] transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#F3F4F6] text-[#374151] flex items-center justify-center shrink-0">
                    <Bell size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Notificações
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setProfileSubView('help')}
                  className="w-full min-h-[66px] px-4 py-3 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left border-b border-[#F1F5F9] transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#F3F4F6] text-[#374151] flex items-center justify-center shrink-0">
                    <Headphones size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Ajuda e suporte
                    </span>
                    <span className="block text-[13px] text-[#52525B] mt-0.5 truncate">
                      Dúvidas sobre pedidos e orçamentos
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setProfileSubView('terms')}
                  className="w-full min-h-[62px] px-4 py-3 bg-transparent hover:bg-[#FAFAFB] flex items-center gap-3.5 text-left transition-colors"
                >
                  <span className="w-[40px] h-[40px] rounded-[13px] bg-[#F3F4F6] text-[#374151] flex items-center justify-center shrink-0">
                    <FileText size={19} strokeWidth={2} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-[15px] font-semibold text-[#09090B] leading-snug truncate">
                      Termos e privacidade
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-[#94A3B8] shrink-0" />
                </button>
              </div>

              <button
                type="button"
                onClick={onStartStoreRegistration}
                className="w-full bg-[#FFFFFF] border border-[#F5C2CB] hover:border-[#B01E23]/60 rounded-[24px] p-4 shadow-[0_4px_18px_rgba(166,28,40,0.06)] flex items-center gap-3.5 text-left transition-all active:scale-[0.99]"
              >
                <span
                  data-theme-static="true"
                  className="w-[46px] h-[46px] rounded-[15px] bg-[#A61C28] text-[#FFFFFF] flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(166,28,40,0.22)]"
                >
                  <StoreIcon size={22} strokeWidth={2} />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[16px] font-semibold text-[#09090B] leading-snug truncate">
                    Cadastrar minha loja na ZUNET
                  </span>
                  <span className="block text-[13px] text-[#52525B] mt-0.5 truncate">
                    Venda produtos ou receba pedidos de serviço
                  </span>
                </span>
                <ChevronRight size={19} className="text-[#B01E23] shrink-0" />
              </button>

              {renderHeaderThemePicker(false)}

              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-[48px] rounded-[16px] border border-[#E4E4E7] bg-[#FFFFFF] text-[#A62632] text-[15px] font-medium hover:bg-[#FDF2F3] transition-colors"
              >
                Sair da conta
              </button>

              <div className="pt-1 flex justify-center">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFFFFF] border border-[#E4E4E7] shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                  <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" aria-hidden="true" />
                  <span className="text-[13px] font-medium text-[#52525B]">
                    Conectando você ao comércio local de {selectedCity?.name ?? 'Balsas'}
                  </span>
                </div>
              </div>
            </>
          )}
          </div>
        </div>
      )}

      {/* ===================== MODAL SELETOR DE BAIRRO ("ONDE VOCÊ ESTÁ?") ===================== */}
      {cityPickerOpen && (() => {
        const query = customNeighborhoodInput.trim().toLowerCase();
        const catalogNeighborhoods = [
          { name: 'Trizidela', stores: Math.max(12, activeStores.length), eta: '~25 min', highlight: null as string | null, comingSoon: false },
          { name: 'Centro', stores: Math.max(18, activeStores.length + 6), eta: '~20 min', highlight: 'Mais lojas', comingSoon: false },
          { name: 'Cajueiro', stores: Math.max(8, activeStores.length), eta: '~30 min', highlight: null, comingSoon: false },
          { name: 'Fátima', stores: Math.max(6, activeStores.length), eta: '~35 min', highlight: null, comingSoon: false },
          ...BALSAS_NEIGHBORHOODS.filter(
            (b) => !['Trizidela', 'Centro', 'Cajueiro', 'Fátima'].includes(b)
          ).map((b, idx) => ({
            name: b,
            stores: Math.max(4, activeStores.length + (idx % 3)),
            eta: `~${28 + idx * 4} min`,
            highlight: null as string | null,
            comingSoon: false,
          })),
          { name: 'Potengi', stores: 0, eta: 'Em breve', highlight: 'Em breve', comingSoon: true },
        ];

        const filteredNeighborhoods = catalogNeighborhoods.filter(
          (item) => !query || item.name.toLowerCase().includes(query)
        );
        const hasExactMatch = catalogNeighborhoods.some(
          (item) => item.name.toLowerCase() === query
        );
        const effectiveSelected = draftComingSoonNeighborhood ?? (draftNeighborhood || activeNeighborhood);

        return (
          <div
            onClick={() => setCityPickerOpen(false)}
            className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/55 z-50 flex items-end zunet-overlay-enter"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="zunet-where-title"
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-[#FFFFFF] rounded-t-[28px] pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] max-h-[88dvh] flex flex-col border-t border-[#E2E8F0] shadow-[0_-18px_44px_rgba(15,23,42,0.18)] zunet-sheet-enter"
            >
              <div className="w-11 h-1 rounded-full bg-[#CBD5E1] mx-auto mb-3.5 shrink-0" />

              {/* Cabeçalho */}
              <div className="px-5 pb-4 border-b border-[#F1F5F9] flex items-start justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[13px] leading-none">
                    <span className="font-semibold text-[#B91C1C]">{cityLabel}</span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">•</span>
                    <span className="font-semibold text-[#059669]">Cidade ativa</span>
                  </div>
                  <h2
                    id="zunet-where-title"
                    className="text-[22px] font-semibold tracking-[-0.02em] text-[#09090B] leading-tight mt-1.5"
                  >
                    Onde você está?
                  </h2>
                  <p className="text-[14px] text-[#64748B] leading-snug mt-1">
                    Escolha seu bairro em {cityLabel} para ver lojas e prazos
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setCityPickerOpen(false)}
                  aria-label="Fechar"
                  className="w-10 h-10 rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] flex items-center justify-center text-[#334155] shrink-0 transition-colors"
                >
                  <X size={19} strokeWidth={2.2} />
                </button>
              </div>

              {/* Busca + Lista Rolável */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 pt-4 pb-3 space-y-3">
                {/* Campo de busca ou outro bairro */}
                <div className="relative flex items-center">
                  <Search
                    size={17}
                    className="absolute left-3.5 text-[#94A3B8] pointer-events-none"
                  />
                  <input
                    type="text"
                    value={customNeighborhoodInput}
                    onChange={(e) => setCustomNeighborhoodInput(e.target.value)}
                    placeholder="Buscar ou digitar outro bairro..."
                    aria-label="Buscar ou digitar outro bairro"
                    className="w-full h-[48px] pl-10 pr-10 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-[#FFFFFF] focus:border-[#B91C1C] text-[14px] text-[#09090B] placeholder:text-[#94A3B8] outline-none transition-colors"
                  />
                  {customNeighborhoodInput && (
                    <button
                      type="button"
                      onClick={() => setCustomNeighborhoodInput('')}
                      aria-label="Limpar busca"
                      className="absolute right-1 w-9 h-9 flex items-center justify-center text-[#64748B]"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Opção personalizada quando o usuário digita um novo bairro */}
                {customNeighborhoodInput.trim().length >= 2 && !hasExactMatch && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftComingSoonNeighborhood(null);
                      setDraftNeighborhood(customNeighborhoodInput.trim());
                    }}
                    className={`w-full px-4 py-3.5 rounded-[18px] border text-left flex items-center justify-between gap-3 transition-all ${
 !draftComingSoonNeighborhood &&
 draftNeighborhood.toLowerCase() === customNeighborhoodInput.trim().toLowerCase()
 ? 'border-[1.5px] border-[#B91C1C] bg-[#FFF5F5]'
 : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1]'
 }`}
                  >
                    <div className="min-w-0">
                      <div
                        className={`text-[16px] font-semibold truncate ${
 !draftComingSoonNeighborhood &&
 draftNeighborhood.toLowerCase() === customNeighborhoodInput.trim().toLowerCase()
 ? 'text-[#B91C1C]'
 : 'text-[#09090B]'
 }`}
                      >
                        {customNeighborhoodInput.trim()}
                      </div>
                      <div className="text-[13px] text-[#64748B] mt-0.5 tabular-nums">
                        <strong className="font-semibold text-[#1E293B]">
                          {Math.max(4, activeStores.length)} lojas
                        </strong>{' '}
                        <span className="text-[#94A3B8]">•</span> ~30 min
                      </div>
                    </div>
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
 !draftComingSoonNeighborhood &&
 draftNeighborhood.toLowerCase() === customNeighborhoodInput.trim().toLowerCase()
 ? 'bg-[#B91C1C] text-[#FFFFFF]'
 : 'border-2 border-[#CBD5E1] bg-[#FFFFFF]'
 }`}
                    >
                      {!draftComingSoonNeighborhood &&
                        draftNeighborhood.toLowerCase() === customNeighborhoodInput.trim().toLowerCase() && (
                          <Check size={15} strokeWidth={2.8} />
                        )}
                    </span>
                  </button>
                )}

                {/* Cartões de Bairros */}
                <div className="space-y-2.5">
                  {filteredNeighborhoods.map((item) => {
                    const isSelected = item.comingSoon
                      ? draftComingSoonNeighborhood === item.name
                      : !draftComingSoonNeighborhood &&
                        effectiveSelected.toLowerCase() === item.name.toLowerCase();

                    return (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => {
                          if (item.comingSoon) {
                            setDraftComingSoonNeighborhood(item.name);
                          } else {
                            setDraftComingSoonNeighborhood(null);
                            setDraftNeighborhood(item.name);
                          }
                        }}
                        className={`w-full px-4 py-3.5 rounded-[18px] text-left flex items-center justify-between gap-3 transition-all ${
 isSelected
 ? 'border-[1.5px] border-[#B91C1C] bg-[#FFF5F5]'
 : 'border border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1]'
 }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`text-[16px] font-semibold leading-tight ${
 isSelected ? 'text-[#B91C1C]' : 'text-[#09090B]'
 }`}
                            >
                              {item.name}
                            </span>
                            {item.highlight === 'Mais lojas' && (
                              <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#475569] text-[13px] font-semibold">
                                Mais lojas
                              </span>
                            )}
                            {item.comingSoon && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[13px] font-semibold">
                                Em breve
                              </span>
                            )}
                          </div>

                          {item.comingSoon ? (
                            <div className="text-[13px] text-[#64748B] mt-1">
                              Expansão prevista em {cityLabel}
                            </div>
                          ) : (
                            <div className="text-[14px] text-[#64748B] mt-1 tabular-nums">
                              <strong className="font-semibold text-[#1E293B]">
                                {item.stores} lojas
                              </strong>{' '}
                              <span className="text-[#94A3B8]">•</span> {item.eta}
                            </div>
                          )}
                        </div>

                        <span
                          aria-hidden="true"
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
 isSelected
 ? 'bg-[#B91C1C] text-[#FFFFFF]'
 : 'border-2 border-[#CBD5E1] bg-[#FFFFFF]'
 }`}
                        >
                          {isSelected && <Check size={15} strokeWidth={2.8} />}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Outras cidades (Em breve / GPS) */}
                {state.cities.some((c) => !c.available) && (
                  <div className="pt-2 space-y-2">
                    <div className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[#64748B]">
                      Outras cidades
                    </div>
                    {state.cities
                      .filter((c) => !c.available)
                      .map((city) => {
                        const cityFullLabel = `${city.name} - ${city.uf}`;
                        return (
                          <button
                            key={city.id}
                            type="button"
                            onClick={() => {
                              setCityPickerOpen(false);
                              setComingSoonCityLabel(cityFullLabel);
                            }}
                            className="w-full min-h-[50px] px-4 py-2.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#CBD5E1] flex items-center justify-between gap-2 text-left"
                          >
                            <span className="flex items-center gap-2 min-w-0 text-[14px] font-semibold text-[#334155]">
                              <MapPin size={15} className="text-[#94A3B8] shrink-0" />
                              <span className="truncate">{cityFullLabel}</span>
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[13px] font-semibold shrink-0">
                              Em breve
                            </span>
                          </button>
                        );
                      })}
                  </div>
                )}

                {onOpenCitySelect && state.cities.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCityPickerOpen(false);
                      onOpenCitySelect();
                    }}
                    className="w-full h-[44px] rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] text-[14px] font-medium hover:bg-[#F1F5F9] transition-colors"
                  >
                    Buscar outra cidade por GPS
                  </button>
                )}
              </div>

              {/* Rodapé fixo: Confirmar [Bairro] */}
              <div className="px-5 pt-3 border-t border-[#F1F5F9] bg-[#FFFFFF] shrink-0 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    if (draftComingSoonNeighborhood) {
                      setPreviewEmptyCity(true);
                      setCityPickerOpen(false);
                      showToast(`${draftComingSoonNeighborhood} está em expansão (${cityLabel}).`);
                      return;
                    }
                    const chosen =
                      draftNeighborhood.trim() ||
                      customNeighborhoodInput.trim() ||
                      activeNeighborhood;
                    setPreviewEmptyCity(false);
                    setSelectedNeighborhood(chosen);
                    setCustomNeighborhoodInput('');
                    setCityPickerOpen(false);
                    showToast(`Bairro selecionado: ${chosen} (${cityLabel}).`);
                  }}
                  className="w-full h-[54px] rounded-[18px] bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.985] text-[#FFFFFF] text-[16px] font-medium shadow-[0_10px_22px_rgba(185,28,28,0.28)] transition-all"
                >
                  Confirmar {effectiveSelected}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPreviewEmptyCity((prev) => !prev);
                    setCityPickerOpen(false);
                  }}
                  className="w-full h-[32px] text-[14px] font-medium text-[#64748B] hover:text-[#09090B] transition-colors"
                >
                  {previewEmptyCity
                    ? 'Voltar para bairros com lojas ativas'
                    : 'Simular bairro sem lojas (Em breve)'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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
            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF2F3] text-[#A62632] text-[13px] font-semibold">
              <span aria-hidden="true">📍</span>
              <span>{comingSoonCityLabel}</span>
            </div>

            <h3
              id="city-coming-soon-title"
              className="mt-3 text-[18px] font-semibold text-[#09090B] tracking-[-0.02em]"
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
              className="mt-5 w-full h-[46px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[14px] font-medium transition-colors"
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
                requestStoreQuote({
                  storeId: quoteStore.id,
                  deviceModel: quoteDevice.trim(),
                  description: quoteIssue.trim(),
                  deliveryMode: quoteDeliveryMode,
                  estimatedTotal: validBudget,
                });
                setQuoteStore(null);
                showToast(`Orçamento enviado para ${quoteStore.name} e salvo na Sacola.`);
              }}
              className="w-full bg-[#FFFFFF] rounded-t-3xl px-5 pt-2.5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3.5 max-h-[86dvh] overflow-y-auto overscroll-contain border-t border-[#E4E4E7]"
            >
              <div className="w-10 h-1 rounded-full bg-[#E4E4E7] mx-auto" />
              <div className="flex items-start justify-between gap-2 pt-1">
                <div>
                  <div className="text-[18px] font-semibold text-[#09090B] tracking-[-0.01em]">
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
                  <div className="text-[13px] font-semibold text-[#09090B] mb-1.5">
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
                          <div className="text-[13px] font-semibold leading-tight whitespace-nowrap">
                            {srv.name}
                          </div>
                          <div
                            className={`text-[13px] font-semibold tabular-nums mt-0.5 ${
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
                      <div className="text-[13px] font-semibold leading-tight whitespace-nowrap">
                        Outro reparo
                      </div>
                      <div
                        className={`text-[13px] font-semibold mt-0.5 ${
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
                <span className="text-[13px] font-semibold text-[#09090B]">
                  Modelo do aparelho
                </span>
                <input
                  type="text"
                  required
                  value={quoteDevice}
                  onChange={(e) => setQuoteDevice(e.target.value)}
                  placeholder="Ex.: iPhone 13, Galaxy A54, Redmi Note 13"
                  className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[15px] text-[#09090B] placeholder:text-[#52525B] outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold text-[#09090B]">
                  Descreva o serviço ou defeito
                </span>
                <textarea
                  required
                  rows={2}
                  value={quoteIssue}
                  onChange={(e) => setQuoteIssue(e.target.value)}
                  placeholder="Ex.: Tela trincada, bateria descarregando rápido ou conector"
                  className="w-full mt-1.5 p-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[15px] text-[#09090B] placeholder:text-[#52525B] outline-none resize-none"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold text-[#09090B]">
                  WhatsApp para retorno
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  value={quotePhone}
                  onChange={(e) => setQuotePhone(formatPhoneBR(e.target.value))}
                  placeholder="(99) 99999-9999"
                  className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#E4E4E7] bg-[#F8F8F9] focus:bg-[#FFFFFF] focus:border-[#A62632] text-[15px] text-[#09090B] placeholder:text-[#52525B] outline-none"
                />
              </label>

              <div>
                <div className="text-[13px] font-semibold text-[#09090B] mb-1.5">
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
                      className={`flex-1 h-[42px] rounded-xl text-[14px] font-medium transition-colors ${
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
                  <div className="text-[13px] font-semibold text-[#A62632]">
                    {validBudget > 0 ? 'Valor de referência · orçamento grátis' : 'Orçamento 100% gratuito e sem compromisso'}
                  </div>
                  <div className="text-[13px] text-[#4B5563]">
                    Sem taxa da ZUNET · valores finais são informados pela loja antes da contratação
                  </div>
                </div>
                <div className="text-[15px] font-semibold text-[#09090B] tabular-nums whitespace-nowrap">
                  {validBudget > 0 ? formatBRL(validBudget) : 'Grátis'}
                </div>
              </div>

              <button
                type="submit"
                className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-medium transition-colors"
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
            <div className="text-[18px] font-semibold text-[#09090B]">
              Entre para continuar
            </div>
            <p className="text-[14px] text-[#52525B] leading-relaxed">
              Crie uma conta ou entre para {authPromptReason} na ZUNET.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={goToAuth}
                className="w-full h-[48px] rounded-xl bg-[#A62632] hover:bg-[#851D27] text-[#FFFFFF] text-[15px] font-medium transition-colors"
              >
                Entrar ou criar conta
              </button>
              <button
                type="button"
                onClick={() => setAuthPromptReason(null)}
                className="w-full h-[44px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[#09090B] text-[14px] font-medium"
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
            className={`w-[82%] max-w-[300px] h-full flex flex-col shadow-2xl overflow-hidden ${
              theme === 'escuro' ? 'bg-[#121216] text-[#F4F4F5]' : 'bg-[#FFFFFF] text-[#111827]'
            }`}
          >
            <div
              data-theme-static="true"
              className={`px-4 zunet-header-safe-top pb-4 transition-colors ${
 theme === 'claro'
 ? 'bg-[#FFFFFF] text-[#0F172A] border-b border-[#E2E8F0]'
 : theme === 'escuro'
 ? 'bg-[#09090B] text-[#FFFFFF] border-b border-[#24242C]'
 : 'bg-[#B01E23] text-[#FFFFFF]'
 }`}
            >
              <div className="flex items-center justify-between">
                <ZunetLogo
                  size="md"
                  dark={theme !== 'claro'}
                  showWordmark
                />
                <button
                  type="button"
                  onClick={() => setMenuDrawerOpen(false)}
                  aria-label="Fechar menu"
                  className={`w-[38px] h-[38px] -mr-1.5 rounded-full flex items-center justify-center ${
 theme === 'claro'
 ? 'hover:bg-[#F1F5F9] text-[#0F172A]'
 : 'hover:bg-[#FFFFFF]/15 text-[#FFFFFF]'
 }`}
                >
                  <X size={20} />
                </button>
              </div>
              <div className="mt-3 flex items-center gap-2.5 min-w-0">
                {clientAvatarUrl && (
                  <img
                    src={clientAvatarUrl}
                    alt={currentUser ? `Foto de ${currentUser.name}` : 'Foto de perfil'}
                    referrerPolicy="no-referrer"
                    className={`w-9 h-9 rounded-full object-cover shrink-0 ring-2 ${
                      theme === 'claro' ? 'ring-[#E2E8F0]' : 'ring-[#FFFFFF]/40'
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <div
                    className={`text-[14px] font-semibold truncate ${
 theme === 'claro' ? 'text-[#0F172A]' : 'text-[#FFFFFF]/95'
 }`}
                  >
                    {currentUser ? currentUser.name : 'Visitante ZUNET'}
                  </div>
                  <div
                    className={`text-[13px] truncate ${
 theme === 'claro' ? 'text-[#64748B]' : 'text-[#FFFFFF]/75'
 }`}
                  >
                    {cityLabel} • {activeNeighborhood}
                  </div>
                </div>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              <div
                className={`px-3 pt-1 pb-1 text-[12px] font-semibold uppercase tracking-wider ${
                  theme === 'escuro' ? 'text-[#A1A1AA]' : 'text-[#6B7280]'
                }`}
              >
                Categorias
              </div>
              {(
                [
                  { id: 'Loja', label: 'Loja', icon: StoreIcon },
                  { id: 'Tela', label: 'Tela', icon: Smartphone },
                  { id: 'Bateria', label: 'Bateria', icon: BatteryCharging },
                  { id: 'Reparos', label: 'Reparos', icon: Wrench },
                ] as const
              ).map((cat) => {
                const Icon = cat.icon;
                const isSelected = tab === 'inicio' && selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setMenuDrawerOpen(false);
                      setTab('inicio');
                      setSelectedCategory(cat.id);
                      homeScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`w-full h-[44px] px-3 rounded-xl flex items-center gap-3 text-[15px] font-medium transition-colors ${
                      isSelected
                        ? 'bg-[#FDF2F2] text-[#B01E23]'
                        : theme === 'escuro'
                        ? 'text-[#F4F4F5] hover:bg-[#1E1E26]'
                        : 'text-[#111827] hover:bg-[#FDF2F2]'
                    }`}
                  >
                    <Icon size={18} className="text-[#B01E23] shrink-0" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}

              <div
                className={`my-2 border-t ${
                  theme === 'escuro' ? 'border-[#27272F]' : 'border-[#F3F4F6]'
                }`}
              />

              <div
                className={`px-3 pt-1 pb-1 text-[12px] font-semibold uppercase tracking-wider ${
                  theme === 'escuro' ? 'text-[#A1A1AA]' : 'text-[#6B7280]'
                }`}
              >
                Menu
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setSelectedCategory(null);
                  setTab('inicio');
                  homeScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`w-full h-[44px] px-3 rounded-xl flex items-center gap-3 text-[15px] font-medium transition-colors ${
                  tab === 'inicio' && !selectedCategory
                    ? 'bg-[#FDF2F2] text-[#B01E23]'
                    : theme === 'escuro'
                    ? 'text-[#F4F4F5] hover:bg-[#1E1E26]'
                    : 'text-[#111827] hover:bg-[#FDF2F2]'
                }`}
              >
                <Home size={18} className="text-[#B01E23] shrink-0" />
                <span>Início</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setTab('busca');
                }}
                className={`w-full h-[44px] px-3 rounded-xl flex items-center gap-3 text-[15px] font-medium transition-colors ${
                  tab === 'busca'
                    ? 'bg-[#FDF2F2] text-[#B01E23]'
                    : theme === 'escuro'
                    ? 'text-[#F4F4F5] hover:bg-[#1E1E26]'
                    : 'text-[#111827] hover:bg-[#FDF2F2]'
                }`}
              >
                <Search size={18} className="text-[#B01E23] shrink-0" />
                <span>Busca</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setQuickQuoteSheetOpen(true);
                }}
                className={`w-full h-[44px] px-3 rounded-xl flex items-center gap-3 text-[15px] font-medium transition-colors ${
                  theme === 'escuro'
                    ? 'text-[#F4F4F5] hover:bg-[#1E1E26]'
                    : 'text-[#111827] hover:bg-[#FDF2F2]'
                }`}
              >
                <FileText size={18} className="text-[#B01E23] shrink-0" />
                <span>Orçamento</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  setTab('sacola');
                  setBagSubTab('itens');
                }}
                className={`w-full h-[44px] px-3 rounded-xl flex items-center justify-between text-[15px] font-medium transition-colors ${
                  tab === 'sacola'
                    ? 'bg-[#FDF2F2] text-[#B01E23]'
                    : theme === 'escuro'
                    ? 'text-[#F4F4F5] hover:bg-[#1E1E26]'
                    : 'text-[#111827] hover:bg-[#FDF2F2]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <ShoppingBag size={18} className="text-[#B01E23] shrink-0" />
                  <span>Sacola</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#FDF2F2] text-[#B01E23] text-[13px] font-semibold tabular-nums">
                  {sacolaBadgeCount}
                </span>
              </button>

              <div
                className={`my-2 border-t ${
                  theme === 'escuro' ? 'border-[#27272F]' : 'border-[#F3F4F6]'
                }`}
              />

              <button
                type="button"
                onClick={() => {
                  setMenuDrawerOpen(false);
                  onStartStoreRegistration();
                }}
                className="w-full h-[44px] px-3 rounded-xl flex items-center gap-3 text-[14px] font-medium text-[#B01E23] bg-[#FDF2F2] hover:bg-[#FEE2E2]"
              >
                <StoreIcon size={18} />
                <span>Quero vender na ZUNET</span>
              </button>

              <div className="pt-1">
                <PWAInstallButton onInstalled={() => setMenuDrawerOpen(false)} />
              </div>
            </nav>

            <div
              className={`shrink-0 p-3 pb-[max(14px,env(safe-area-inset-bottom))] border-t space-y-2.5 ${
                theme === 'escuro' ? 'border-[#27272F]' : 'border-[#F3F4F6]'
              }`}
            >
              <ThemeSwitcher
                variant="compact"
                surfaceTone={theme === 'escuro' ? 'dark' : 'light'}
                className="max-w-none"
                onThemeChange={handleThemeToast}
              />
              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuDrawerOpen(false);
                    handleLogout();
                  }}
                  className={`w-full h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-[14px] font-medium ${
                    theme === 'escuro'
                      ? 'text-[#A1A1AA] hover:bg-[#1E1E26]'
                      : 'text-[#52525B] hover:bg-[#F3F4F6]'
                  }`}
                >
                  <LogOut size={17} />
                  <span>Sair da conta</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ===================== MODAL LEITOR QR E CÓDIGO ZUNET ===================== */}
      {qrModalOpen && (
        <div
          onClick={() => setQrModalOpen(false)}
          className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/55 z-50 flex items-end zunet-overlay-enter"
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="zunet-qr-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = qrCodeInput.trim();
              if (!trimmed) return;
              const upper = trimmed.toUpperCase();

              if (upper === 'INVALIDO') {
                setQrFeedback({
                  type: 'error',
                  text: 'Código inválido ou expirado. Tente ZUNET15 ou o nome de uma loja.',
                });
                return;
              }

              if (upper === 'ZUNET15' || upper === 'ZUNET10') {
                setQrFeedback({
                  type: 'success',
                  text: `Cupom ${upper} validado! Use na Sacola para aplicar o desconto.`,
                });
                showToast(`Cupom ${upper} disponível na sua sacola.`);
                window.setTimeout(() => {
                  setQrModalOpen(false);
                  setQrCodeInput('');
                }, 700);
                return;
              }

              const matched = activeStores.find(
                (s) =>
                  s.id.toLowerCase() === trimmed.toLowerCase() ||
                  s.name.toLowerCase().includes(trimmed.toLowerCase()) ||
                  (upper === 'INFORCELL' && s.name.toLowerCase().includes('infor')) ||
                  (upper === 'LOJA-BALSAS' && s.city.toLowerCase().includes('balsas'))
              );

              if (matched) {
                setQrModalOpen(false);
                setQrCodeInput('');
                setOpenStoreId(matched.id);
                showToast(`Loja ${matched.name} localizada pelo código.`);
              } else {
                setQrFeedback({
                  type: 'error',
                  text: `Não encontramos loja ou cupom para "${upper}".`,
                });
              }
            }}
            className="w-full bg-[#FFFFFF] rounded-t-[28px] p-5 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-4 border-t border-[#E2E8F0] shadow-[0_-18px_44px_rgba(15,23,42,0.18)] zunet-sheet-enter"
          >
            <div className="w-11 h-1 rounded-full bg-[#CBD5E1] mx-auto" />

            {/* Cabeçalho */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-[#FFF1F2] border border-[#FECDD3] text-[#B91C1C] flex items-center justify-center shrink-0">
                  <ScanQrCode size={22} strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <h2
                    id="zunet-qr-title"
                    className="text-[18px] font-semibold tracking-[-0.01em] text-[#0F172A] leading-tight"
                  >
                    Leitor QR e Código ZUNET
                  </h2>
                  <p className="text-[14px] text-[#64748B] leading-snug mt-0.5">
                    {qrMode === 'code'
                      ? 'Digite ou cole o código da loja ou cupom'
                      : 'Aponte a câmera para o QR Code da placa ZUNET'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                aria-label="Fechar"
                className="w-[40px] h-[40px] -mr-2 -mt-1 rounded-full hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569] shrink-0"
              >
                <X size={21} strokeWidth={2.2} />
              </button>
            </div>

            {/* Controle Segmentado: Escanear QR Code | Inserir código */}
            <div
              role="tablist"
              aria-label="Modo do leitor ZUNET"
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={qrMode === 'scan'}
                onClick={() => {
                  setQrMode('scan');
                  setQrFeedback(null);
                }}
                className={`h-[42px] px-3 rounded-xl text-[14px] inline-flex items-center justify-center gap-2 transition-all ${
 qrMode === 'scan'
 ? 'bg-[#FFFFFF] text-[#0F172A] font-medium shadow-[0_2px_6px_rgba(15,23,42,0.08)]'
 : 'text-[#475569] font-medium hover:text-[#0F172A]'
 }`}
              >
                <Camera
                  size={16}
                  className={qrMode === 'scan' ? 'text-[#B91C1C]' : 'text-[#475569]'}
                />
                <span>Escanear QR Code</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={qrMode === 'code'}
                onClick={() => {
                  setQrMode('code');
                  setQrFeedback(null);
                }}
                className={`h-[42px] px-3 rounded-xl text-[14px] inline-flex items-center justify-center gap-2 transition-all ${
 qrMode === 'code'
 ? 'bg-[#FFFFFF] text-[#0F172A] font-medium shadow-[0_2px_6px_rgba(15,23,42,0.08)]'
 : 'text-[#475569] font-medium hover:text-[#0F172A]'
 }`}
              >
                <Keyboard
                  size={16}
                  className={qrMode === 'code' ? 'text-[#B91C1C]' : 'text-[#475569]'}
                />
                <span>Inserir código</span>
              </button>
            </div>

            {qrMode === 'code' ? (
              <>
                {/* Campo com botão Colar inline */}
                <div className="h-[56px] pl-4 pr-2 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] focus-within:bg-[#FFFFFF] focus-within:border-[#B91C1C] flex items-center gap-2 transition-colors">
                  <input
                    type="text"
                    value={qrCodeInput}
                    onChange={(e) => {
                      setQrCodeInput(e.target.value.toUpperCase());
                      setQrFeedback(null);
                    }}
                    placeholder="EX.: ZUNET10 OU LOJA-BALSAS"
                    aria-label="Código da loja ou cupom"
                    className="flex-1 min-w-0 bg-transparent text-[15px] font-semibold text-[#0F172A] placeholder:text-[#94A3B8] uppercase outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text && text.trim()) {
                          setQrCodeInput(text.trim().toUpperCase());
                          setQrFeedback(null);
                          return;
                        }
                      } catch {
                        // fallback quando área de transferência não é permitida no iframe
                      }
                      setQrCodeInput('ZUNET15');
                      setQrFeedback(null);
                    }}
                    className="h-[36px] px-3.5 rounded-xl bg-[#FFFFFF] border border-[#E2E8F0] hover:bg-[#FFF1F2] text-[#B91C1C] text-[14px] font-medium shadow-xs shrink-0 transition-colors"
                  >
                    Colar
                  </button>
                </div>

                {/* Chips de Exemplos */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[13px] text-[#64748B] font-medium">Exemplos:</span>
                  {(['ZUNET15', 'INFORCELL', 'INVALIDO'] as const).map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => {
                        setQrCodeInput(sample);
                        setQrFeedback(null);
                      }}
                      className={`h-[32px] px-3 rounded-full text-[14px] font-medium border transition-colors ${
 qrCodeInput.trim().toUpperCase() === sample
 ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#B91C1C]'
 : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#334155] hover:bg-[#E2E8F0]'
 }`}
                    >
                      {sample}
                    </button>
                  ))}
                </div>

                {qrFeedback && (
                  <div
                    role="status"
                    className={`rounded-xl px-3.5 py-2.5 text-[13px] font-semibold border ${
 qrFeedback.type === 'error'
 ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
 : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
 }`}
                  >
                    {qrFeedback.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!qrCodeInput.trim()}
                  className={`w-full h-[54px] rounded-2xl text-[16px] font-medium transition-all ${
 qrCodeInput.trim()
 ? 'bg-[#B91C1C] hover:bg-[#991B1B] active:scale-[0.985] text-[#FFFFFF] shadow-[0_10px_22px_rgba(185,28,28,0.28)]'
 : 'bg-[#E2E8F0] text-[#94A3B8] cursor-not-allowed'
 }`}
                >
                  Buscar código
                </button>
              </>
            ) : (
              /* Aba Escanear QR Code */
              <div className="space-y-3">
                <div className="relative h-[184px] rounded-2xl bg-[#0F172A] overflow-hidden flex flex-col items-center justify-center p-4 text-center">
                  <div className="relative w-[124px] h-[124px] flex items-center justify-center">
                    <span className="absolute top-0 left-0 w-6 h-6 border-t-[3px] border-l-[3px] border-[#EF4444] rounded-tl-lg" />
                    <span className="absolute top-0 right-0 w-6 h-6 border-t-[3px] border-r-[3px] border-[#EF4444] rounded-tr-lg" />
                    <span className="absolute bottom-0 left-0 w-6 h-6 border-b-[3px] border-l-[3px] border-[#EF4444] rounded-bl-lg" />
                    <span className="absolute bottom-0 right-0 w-6 h-6 border-b-[3px] border-r-[3px] border-[#EF4444] rounded-br-lg" />
                    <ScanQrCode size={42} className="text-white/75" />
                  </div>
                  <p className="text-[13px] text-white/75 mt-2">
                    Enquadre o QR Code da placa ZUNET ou teste uma loja abaixo
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {activeStores.slice(0, 2).map((store) => (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => {
                        setQrModalOpen(false);
                        setOpenStoreId(store.id);
                        showToast(`QR Code lido: ${store.name}`);
                      }}
                      className="min-h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#B91C1C] text-[14px] font-medium text-[#0F172A] truncate transition-colors"
                    >
                      Ler QR: {store.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* ===================== MODAL AÇÃO RÁPIDA: PEDIR ORÇAMENTO ===================== */}
      {quickQuoteSheetOpen && (() => {
        const closeQuickQuoteSheet = () => {
          setQuickQuoteSheetOpen(false);
          setQuickQuoteContextOpen(false);
          setQuickQuoteCompareStep('select');
          setQuickQuoteLimitNotice(false);
        };

        const getStoreResponseMinutes = (st: Store): number => {
          const match = st.etaText.match(/\d+/);
          const firstMin = match ? Number(match[0]) : 30;
          if (firstMin <= 25) return 8;
          if (firstMin <= 30) return 10;
          if (firstMin <= 40) return 15;
          return 20;
        };

        const getStoreEtaDetail = (st: Store): string => {
          const catLower = st.categoryLabel.toLowerCase();
          const isRetailFirst =
            catLower.includes('loja') &&
            !catLower.includes('reparo') &&
            !catLower.includes('assistência');
          return `${isRetailFirst ? 'Prazo' : 'Reparo'} ${st.etaText}`;
        };

        const orderedQuickStores =
          quickQuoteDeliveryTag === 'Entrega grátis'
            ? [...activeStores].sort((a, b) => Number(b.freeDelivery) - Number(a.freeDelivery))
            : activeStores;

        const selectedCompareStores = orderedQuickStores.filter((st) =>
          quickQuoteSelectedIds.includes(st.id)
        );

        const toggleCompareStore = (storeId: string) => {
          setQuickQuoteLimitNotice(false);
          setQuickQuoteSelectedIds((prev) => {
            if (prev.includes(storeId)) {
              return prev.filter((id) => id !== storeId);
            }
            if (prev.length >= 3) {
              setQuickQuoteLimitNotice(true);
              return prev;
            }
            return [...prev, storeId];
          });
        };

        const handleSelectSingleStore = (st: Store) => {
          closeQuickQuoteSheet();
          setQuoteStore(st);
          setQuoteServiceId(null);
          setQuoteDevice('');
          setQuoteIssue(
            quickQuoteServiceTag !== 'Reparo / Serviço' ? quickQuoteServiceTag : ''
          );
          setQuoteBudget('');
          setQuoteDeliveryMode(
            quickQuoteDeliveryTag === 'Retirar no balcão'
              ? 'retirada'
              : quickQuoteDeliveryTag === 'Entrega grátis'
              ? 'entrega'
              : st.freeDelivery
              ? 'entrega'
              : 'retirada'
          );
        };

        const handleSubmitCompareQuotes = (e: React.FormEvent) => {
          e.preventDefault();
          if (selectedCompareStores.length === 0) return;
          const deviceLabel = quickQuoteCompareDevice.trim();
          const issueLabel = quickQuoteCompareIssue.trim() || quickQuoteServiceTag;
          if (!deviceLabel) return;

          const compareDeliveryMode: DeliveryMode =
            quickQuoteDeliveryTag === 'Retirar no balcão' ? 'retirada' : 'entrega';
          selectedCompareStores.forEach((st) => {
            addQuoteToCart({
              storeId: st.id,
              deviceModel: deviceLabel,
              serviceName: `${issueLabel} (${quickQuoteDeliveryTag})`,
              price: 0,
              estimatedTime: st.etaText,
              warrantyDays: st.defaultWarrantyDays ?? 90,
            });
            requestStoreQuote({
              storeId: st.id,
              deviceModel: deviceLabel,
              description: `${issueLabel} (${quickQuoteDeliveryTag})`,
              deliveryMode: compareDeliveryMode,
              estimatedTotal: 0,
            });
          });

          const count = selectedCompareStores.length;
          setQuickQuoteSelectedIds([]);
          setQuickQuoteCompareDevice('');
          setQuickQuoteCompareIssue('');
          closeQuickQuoteSheet();
          showToast(
            `Orçamento enviado para ${count} ${count === 1 ? 'loja' : 'lojas'} e salvo na Sacola.`
          );
        };

        return (
          <div
            onClick={closeQuickQuoteSheet}
            className="fixed inset-0 sm:absolute sm:inset-0 bg-[#09090B]/55 z-50 flex items-end"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Pedir orçamento"
              className="w-full bg-[#FFFFFF] rounded-t-[28px] max-h-[88dvh] flex flex-col border-t border-[#E2E8F0] shadow-[0_-12px_36px_rgba(9,9,11,0.18)] overflow-hidden"
            >
              {/* Cabeçalho fixo */}
              <div className="px-5 pt-3 pb-3.5 border-b border-[#E2E8F0]/80 shrink-0">
                <div className="w-11 h-1 rounded-full bg-[#CBD5E1] mx-auto mb-3.5" />

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[22px] font-semibold text-[#09090B] tracking-[-0.03em] leading-tight">
                      Pedir orçamento
                    </h3>
                    <p className="text-[14px] font-medium text-[#64748B] mt-1">
                      {activeStores.length > 0
                        ? `Escolha uma ou mais lojas em ${cityLabel}`
                        : `${cityLabel} · Lojas disponíveis em breve`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={closeQuickQuoteSheet}
                    aria-label="Fechar"
                    className="w-10 h-10 -mr-2 -mt-1 rounded-full flex items-center justify-center text-[#334155] hover:bg-[#F1F5F9] transition-colors shrink-0"
                  >
                    <X size={21} strokeWidth={2.2} />
                  </button>
                </div>

                {activeStores.length > 0 && (
                  <>
                    {/* Pill editável de resumo do pedido */}
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => setQuickQuoteContextOpen((v) => !v)}
                        aria-expanded={quickQuoteContextOpen}
                        className="inline-flex items-center gap-2 max-w-full px-3.5 py-1.5 rounded-full bg-[#FFF1F2] border border-[#FECDD3] hover:bg-[#FFE4E6] text-[#991B1B] text-[14px] font-medium transition-colors"
                      >
                        <span className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0" />
                        <span className="truncate">
                          {quickQuoteServiceTag} · {quickQuoteDeliveryTag}
                        </span>
                        <Pencil size={13} strokeWidth={2.2} className="text-[#991B1B] shrink-0" />
                      </button>

                      {quickQuoteContextOpen && (
                        <div className="mt-2.5 p-3 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5">
                          <div>
                            <div className="text-[13px] font-semibold uppercase tracking-wide text-[#64748B] mb-1.5">
                              Tipo de pedido
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {['Reparo / Serviço', 'Troca de tela', 'Bateria', 'Acessório'].map(
                                (tag) => {
                                  const active = quickQuoteServiceTag === tag;
                                  return (
                                    <button
                                      key={tag}
                                      type="button"
                                      onClick={() => setQuickQuoteServiceTag(tag)}
                                      className={`px-2.5 py-1 rounded-lg text-[14px] font-medium border transition-colors ${
 active
 ? 'bg-[#991B1B] border-[#991B1B] text-[#FFFFFF]'
 : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#334155] hover:border-[#CBD5E1]'
 }`}
                                    >
                                      {tag}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>

                          <div>
                            <div className="text-[13px] font-semibold uppercase tracking-wide text-[#64748B] mb-1.5">
                              Atendimento
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {['Entrega ou balcão', 'Entrega grátis', 'Retirar no balcão'].map(
                                (opt) => {
                                  const active = quickQuoteDeliveryTag === opt;
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() => setQuickQuoteDeliveryTag(opt)}
                                      className={`px-2.5 py-1 rounded-lg text-[14px] font-medium border transition-colors ${
 active
 ? 'bg-[#09090B] border-[#09090B] text-[#FFFFFF]'
 : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#334155] hover:border-[#CBD5E1]'
 }`}
                                    >
                                      {opt}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Seletor segmentado: Escolher 1 loja vs Comparar várias (até 3) */}
                    <div
                      role="tablist"
                      aria-label="Modo de orçamento"
                      className="mt-3.5 grid grid-cols-2 gap-1 p-1 rounded-[16px] bg-[#F1F5F9] border border-[#E2E8F0]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={quickQuoteMode === 'single'}
                        onClick={() => {
                          setQuickQuoteMode('single');
                          setQuickQuoteCompareStep('select');
                          setQuickQuoteLimitNotice(false);
                        }}
                        className={`h-[40px] rounded-[12px] text-[14px] transition-all ${
 quickQuoteMode === 'single'
 ? 'bg-[#FFFFFF] text-[#09090B] font-medium shadow-xs'
 : 'text-[#475569] font-medium hover:text-[#0F172A]'
 }`}
                      >
                        Escolher 1 loja
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={quickQuoteMode === 'compare'}
                        onClick={() => {
                          setQuickQuoteMode('compare');
                          setQuickQuoteCompareStep('select');
                        }}
                        className={`h-[40px] rounded-[12px] text-[14px] transition-all ${
 quickQuoteMode === 'compare'
 ? 'bg-[#FFFFFF] text-[#09090B] font-medium shadow-xs'
 : 'text-[#475569] font-medium hover:text-[#0F172A]'
 }`}
                      >
                        Comparar várias (até 3)
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Corpo rolável */}
              {activeStores.length > 0 ? (
                quickQuoteMode === 'compare' && quickQuoteCompareStep === 'details' ? (
                  <form
                    onSubmit={handleSubmitCompareQuotes}
                    className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 pb-[calc(22px+env(safe-area-inset-bottom))] space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[13px] font-semibold text-[#0F172A]">
                        Lojas selecionadas ({selectedCompareStores.length})
                      </div>
                      <button
                        type="button"
                        onClick={() => setQuickQuoteCompareStep('select')}
                        className="text-[14px] font-medium text-[#B91C1C] hover:underline"
                      >
                        Alterar lojas
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {selectedCompareStores.map((st) => (
                        <span
                          key={st.id}
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[13px] font-semibold text-[#0F172A]"
                        >
                          <span>{st.name}</span>
                          {st.verified && <VerifiedBadge tone="blue" />}
                        </span>
                      ))}
                    </div>

                    <div>
                      <label className="block text-[13px] font-medium text-[#0F172A] mb-1.5">
                        Qual é o modelo do aparelho?
                      </label>
                      <input
                        type="text"
                        required
                        value={quickQuoteCompareDevice}
                        onChange={(e) => setQuickQuoteCompareDevice(e.target.value)}
                        placeholder="Ex.: iPhone 13, Galaxy A54, Redmi Note 12..."
                        className="w-full h-[46px] px-3.5 rounded-2xl border border-[#CBD5E1] bg-[#FFFFFF] text-[14px] text-[#09090B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#B91C1C]"
                      />
                    </div>

                    <div>
                      <label className="block text-[13px] font-medium text-[#0F172A] mb-1.5">
                        Descreva o serviço ou defeito
                      </label>
                      <textarea
                        rows={3}
                        value={quickQuoteCompareIssue}
                        onChange={(e) => setQuickQuoteCompareIssue(e.target.value)}
                        placeholder={`Ex.: ${quickQuoteServiceTag} — tela trincada, bateria descarregando rápido...`}
                        className="w-full p-3.5 rounded-2xl border border-[#CBD5E1] bg-[#FFFFFF] text-[14px] text-[#09090B] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#B91C1C] resize-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={!quickQuoteCompareDevice.trim()}
                      className="w-full h-[50px] rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-[#CBD5E1] disabled:text-[#64748B] text-[#FFFFFF] text-[15px] font-medium transition-colors"
                    >
                      Enviar orçamento para {selectedCompareStores.length}{' '}
                      {selectedCompareStores.length === 1 ? 'loja' : 'lojas'}
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-3">
                      {quickQuoteMode === 'compare' && (
                        <div className="flex items-center justify-between text-[13px] px-0.5">
                          <span className="font-semibold text-[#475569]">
                            {quickQuoteLimitNotice
                              ? 'Limite de 3 lojas atingido para comparação.'
                              : 'Toque nas lojas que deseja comparar:'}
                          </span>
                          <span className="font-semibold text-[#B91C1C] tabular-nums">
                            {quickQuoteSelectedIds.length}/3
                          </span>
                        </div>
                      )}

                      {orderedQuickStores.map((st) => {
                        const isSelected = quickQuoteSelectedIds.includes(st.id);
                        const ratingText =
                          st.rating != null
                            ? st.rating.toFixed(1).replace('.', ',')
                            : 'Nova';
                        const distanceText = `${st.distanceKm.toFixed(1).replace('.', ',')} km`;
                        const responseMinutes = getStoreResponseMinutes(st);
                        const etaDetail = getStoreEtaDetail(st);

                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() =>
                              quickQuoteMode === 'compare'
                                ? toggleCompareStore(st.id)
                                : handleSelectSingleStore(st)
                            }
                            aria-pressed={quickQuoteMode === 'compare' ? isSelected : undefined}
                            className={`w-full p-4 rounded-[22px] border flex items-center gap-3.5 text-left transition-all active:scale-[0.99] ${
 quickQuoteMode === 'compare' && isSelected
 ? 'border-[#B91C1C] bg-[#FFFDFD] ring-1 ring-[#B91C1C]/15'
 : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1]'
 }`}
                          >
                            <StoreAvatar store={st} size="lg" />

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-[16px] font-semibold text-[#09090B] tracking-[-0.02em] truncate">
                                  {st.name}
                                </span>
                                {st.verified && <VerifiedBadge tone="blue" />}
                              </div>

                              <div className="flex items-center gap-1.5 mt-0.5 text-[13px] tabular-nums">
                                <Star
                                  size={13}
                                  className="text-[#F59E0B] fill-[#F59E0B] shrink-0"
                                />
                                <span className="font-semibold text-[#0F172A]">{ratingText}</span>
                                {st.reviewCount > 0 && (
                                  <span className="text-[#94A3B8] font-medium">
                                    ({st.reviewCount})
                                  </span>
                                )}
                                <span className="text-[#CBD5E1]">·</span>
                                <span className="font-semibold text-[#334155]">
                                  {distanceText}
                                </span>
                              </div>

                              <div className="text-[13px] text-[#475569] font-medium truncate mt-0.5">
                                {st.categoryLabel}
                              </div>

                              <div className="flex items-center gap-1.5 mt-1.5 text-[13px] min-w-0">
                                <span className="font-semibold text-[#047857] shrink-0">
                                  Responde em {responseMinutes} min
                                </span>
                                <span className="text-[#94A3B8] shrink-0">·</span>
                                <span className="text-[#64748B] font-medium truncate">
                                  {etaDetail}
                                </span>
                              </div>
                            </div>

                            {quickQuoteMode === 'compare' ? (
                              <span
                                aria-hidden="true"
                                className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors ${
 isSelected
 ? 'bg-[#B91C1C] text-[#FFFFFF]'
 : 'border-2 border-[#CBD5E1] bg-[#FFFFFF]'
 }`}
                              >
                                {isSelected && <Check size={14} strokeWidth={2.7} />}
                              </span>
                            ) : (
                              <ChevronRight
                                size={18}
                                strokeWidth={2.2}
                                className="text-[#B91C1C] shrink-0"
                              />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {quickQuoteMode === 'compare' ? (
                      <div className="px-5 pt-3 pb-[calc(18px+env(safe-area-inset-bottom))] border-t border-[#E2E8F0] bg-[#FFFFFF] shrink-0">
                        <button
                          type="button"
                          disabled={quickQuoteSelectedIds.length === 0}
                          onClick={() => setQuickQuoteCompareStep('details')}
                          className="w-full h-[50px] rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] disabled:bg-[#E2E8F0] disabled:text-[#94A3B8] text-[#FFFFFF] text-[15px] font-medium transition-colors"
                        >
                          {quickQuoteSelectedIds.length > 0
                            ? `Continuar com ${quickQuoteSelectedIds.length} ${
                                quickQuoteSelectedIds.length === 1 ? 'loja' : 'lojas'
                              }`
                            : 'Selecione até 3 lojas para comparar'}
                        </button>
                      </div>
                    ) : (
                      <div className="pb-[calc(10px+env(safe-area-inset-bottom))] shrink-0" />
                    )}
                  </>
                )
              ) : (
                <div className="px-5 py-4 pb-[calc(24px+env(safe-area-inset-bottom))] space-y-3">
                  <p className="text-[14px] text-[#52525B] leading-relaxed">
                    As primeiras lojas e assistências de {cityLabel} estão sendo cadastradas. Assim que estiverem ativas, você poderá solicitar orçamentos direto por aqui.
                  </p>
                  <div className="flex flex-col gap-2">
                    {!currentUser && (
                      <button
                        type="button"
                        onClick={() => {
                          closeQuickQuoteSheet();
                          if (onStartClientSignup) {
                            onStartClientSignup();
                          } else {
                            goToAuth();
                          }
                        }}
                        className="w-full h-[46px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] text-[14px] font-medium transition-colors"
                      >
                        Criar conta grátis
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        closeQuickQuoteSheet();
                        onStartStoreRegistration();
                      }}
                      className="w-full h-[44px] rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] hover:bg-[#F8F8F9] text-[#09090B] text-[14px] font-medium transition-colors"
                    >
                      Cadastrar minha loja na ZUNET
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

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
            className="px-2.5 py-1 rounded-full bg-[#A62632] text-[#FFFFFF] text-[14px] font-medium whitespace-nowrap shrink-0"
          >
            Ver sacola
          </button>
        </div>
      )}

      {/* ===================== NAVEGAÇÃO PRINCIPAL FLUTUANTE ZUNET ===================== */}
      <nav
        aria-label="Navegação principal ZUNET"
        className="fixed bottom-0 inset-x-0 z-40 px-3.5 pb-[calc(env(safe-area-inset-bottom)+10px)] pt-2 pointer-events-none"
      >
        <div className="max-w-md mx-auto flex items-center gap-2 pointer-events-auto">
          {/* Cápsula flutuante principal com min-w-0 para nunca empurrar o botão circular */}
          <div className="flex-1 min-w-0 h-14 px-1.5 rounded-full bg-white/95 backdrop-blur-md border border-gray-200/80 shadow-[0_8px_24px_rgba(15,23,42,0.10)] flex items-center justify-between gap-1">
            {/* Início */}
            <button
              type="button"
              onClick={() => {
                playNotificationSound('tap', false);
                setTab('inicio');
              }}
              className={`h-10 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 shrink-0 ${
                tab === 'inicio'
                  ? 'bg-gray-100 text-gray-950 font-semibold text-xs'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <Home className="w-[18px] h-[18px]" />
              {tab === 'inicio' && <span>Início</span>}
            </button>

            {/* Lojas */}
            <button
              type="button"
              onClick={() => {
                playNotificationSound('tap', false);
                setTab('busca');
              }}
              className={`h-10 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 shrink-0 ${
                tab === 'busca'
                  ? 'bg-gray-100 text-gray-950 font-semibold text-xs'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <StoreIcon className="w-[18px] h-[18px]" />
              {tab === 'busca' && <span>Lojas</span>}
            </button>

            {/* Botão central + */}
            <button
              type="button"
              onClick={() => {
                playNotificationSound('tap', false);
                handleOpenQuickQuote();
              }}
              className="w-10 h-10 rounded-full bg-gradient-to-b from-[#DC2626] to-[#B91C1C] text-white shadow-[0_4px_12px_rgba(185,28,28,0.32)] flex items-center justify-center transition-transform duration-150 active:scale-90 shrink-0"
              aria-label="Pedir orçamento"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" />
            </button>

            {/* Pedidos */}
            <button
              type="button"
              onClick={() => {
                playNotificationSound('tap', false);
                setTab('sacola');
                setBagSubTab('pedidos');
              }}
              className={`h-10 px-3 rounded-full flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-95 shrink-0 ${
                tab === 'sacola'
                  ? 'bg-gray-100 text-gray-950 font-semibold text-xs'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              <FileText className="w-[18px] h-[18px]" />
              {tab === 'sacola' && <span>Pedidos</span>}
            </button>
          </div>

          {/* Botão circular separado do Menu sempre 100% visível dentro do ecrã */}
          <button
            type="button"
            onClick={() => {
              playNotificationSound('tap', false);
              setMenuDrawerOpen(true);
            }}
            aria-label="Abrir menu"
            className="relative w-[52px] h-[52px] rounded-full bg-white/95 backdrop-blur-md border border-gray-200/80 shadow-[0_8px_24px_rgba(15,23,42,0.10)] flex items-center justify-center text-gray-800 transition-transform duration-150 active:scale-95 shrink-0"
          >
            <Menu className="w-5 h-5 stroke-[2.1]" />
            <span className="absolute top-3 right-3 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-white" />
          </button>
        </div>
      </nav>
    </MobileShell>
  );
}
