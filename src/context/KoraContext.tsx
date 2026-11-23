import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  INITIAL_ADDONS,
  INITIAL_BANNER,
  INITIAL_CART_ITEMS,
  INITIAL_CITIES,
  INITIAL_INVOICES,
  INITIAL_NOTIFICATIONS,
  INITIAL_ORDERS,
  INITIAL_PLANS,
  INITIAL_REVIEWS,
  INITIAL_SERVICES,
  INITIAL_STORES,
  INITIAL_TICKETS,
  INITIAL_USERS,
} from '../utils/seedData';
import {
  CartItem,
  City,
  DeliveryMode,
  HomeBanner,
  Invoice,
  NotificationItem,
  Order,
  OrderStatus,
  PlanAddon,
  PlanConfig,
  PlanId,
  PromoBanner,
  PublicRotationPayload,
  Review,
  ReviewAspect,
  ServiceCategory,
  ServiceItem,
  Store,
  StoreDocuments,
  StoreHours,
  StoreProduct,
  StoreStatus,
  SupportTicket,
  UserAccount,
  UserAddress,
} from '../types';
import {
  fetchPublicBanners,
  logoutMasterAdmin,
  subscribeToBannerUpdates,
  verifyMasterAdminSession,
} from '../services/bannersApi';
import { fetchPublicStoreRotation, syncAdminRotationStores } from '../services/rotationApi';
import { formatNowTime, getInitials, NEXT_ORDER_STATUS } from '../utils/format';

const STORAGE_KEY = 'zunet_app_state_v1';

interface KoraState {
  cities: City[];
  selectedCityId: string | null;
  guestMode: boolean;
  users: UserAccount[];
  stores: Store[];
  services: ServiceItem[];
  orders: Order[];
  reviews: Review[];
  notifications: NotificationItem[];
  invoices: Invoice[];
  plans: PlanConfig[];
  addons: PlanAddon[];
  banner: PromoBanner;
  tickets: SupportTicket[];
  currentUserId: string | null;
  cart: CartItem[];
  selectedNeighborhood: string;
}

const DEFAULT_STATE: KoraState = {
  cities: INITIAL_CITIES,
  selectedCityId: 'city-balsas-ma',
  guestMode: false,
  users: INITIAL_USERS,
  stores: INITIAL_STORES,
  services: INITIAL_SERVICES,
  orders: INITIAL_ORDERS,
  reviews: INITIAL_REVIEWS,
  notifications: INITIAL_NOTIFICATIONS,
  invoices: INITIAL_INVOICES,
  plans: INITIAL_PLANS,
  addons: INITIAL_ADDONS,
  banner: INITIAL_BANNER,
  tickets: INITIAL_TICKETS,
  currentUserId: 'user-cliente-1',
  cart: INITIAL_CART_ITEMS,
  selectedNeighborhood: 'Centro',
};

function loadState(): KoraState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<KoraState> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;

    const users =
      Array.isArray(parsed.users) && parsed.users.length > 0
        ? parsed.users
        : DEFAULT_STATE.users;

    const rawCities =
      Array.isArray(parsed.cities) && parsed.cities.length > 0
        ? parsed.cities
        : DEFAULT_STATE.cities;

    const cities = rawCities.map((c) => {
      const normName = c.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
      const isBalsas =
        c.id === 'city-balsas-ma' ||
        (normName === 'balsas' && c.uf.toUpperCase() === 'MA');
      return isBalsas ? { ...c, available: true } : { ...c, available: false };
    });

    const validCityId =
      typeof parsed.selectedCityId === 'string' &&
      cities.some((c) => c.id === parsed.selectedCityId && c.available)
        ? parsed.selectedCityId
        : 'city-balsas-ma';

    const normalizePlanId = (rawPlan: unknown): PlanId => {
      if (
        rawPlan === 'gratis' ||
        rawPlan === 'destaque' ||
        rawPlan === 'profissional' ||
        rawPlan === 'business'
      ) {
        return rawPlan;
      }
      if (rawPlan === 'premium') return 'profissional';
      return 'gratis';
    };

    const seedStoreById = new Map(DEFAULT_STATE.stores.map((s) => [s.id, s]));
    const rawStores = Array.isArray(parsed.stores)
      ? parsed.stores
      : DEFAULT_STATE.stores;

    const migratedStores: Store[] = rawStores.map((store) => {
      const seed = seedStoreById.get(store.id);
      const nextPlan = normalizePlanId(store.plan);
      if (seed) {
        return {
          ...store,
          name: store.id === 'store-tecnobalsas' && store.name === 'TecnoBalsas Cell' ? seed.name : store.name,
          initials: store.id === 'store-tecnobalsas' && store.initials === 'TB' ? seed.initials : store.initials,
          plan: nextPlan,
          verified:
            store.id === 'store-balsas-tech' && !store.verified
              ? seed.verified
              : store.verified,
          logoUrl: store.logoUrl ?? seed.logoUrl,
          emblemColor: store.emblemColor ?? seed.emblemColor,
          emblemIcon: store.emblemIcon ?? seed.emblemIcon,
          highlightTag: store.highlightTag !== undefined ? store.highlightTag : seed.highlightTag,
          minServiceLabel: store.minServiceLabel ?? seed.minServiceLabel,
          rating:
            store.id === 'store-balsas-tech' && store.rating === 4.7
              ? seed.rating
              : store.rating ?? seed.rating,
          reviewCount: store.reviewCount || seed.reviewCount,
        };
      }
      return { ...store, plan: nextPlan };
    });

    const inforcellSeed = seedStoreById.get('store-inforcell-balsas');
    const stores =
      inforcellSeed && !migratedStores.some((s) => s.id === inforcellSeed.id)
        ? [migratedStores[0], inforcellSeed, ...migratedStores.slice(1)].filter(Boolean)
        : migratedStores;

    const rawServices = Array.isArray(parsed.services)
      ? parsed.services
      : DEFAULT_STATE.services;
    const existingServiceIds = new Set(rawServices.map((s) => s.id));
    const missingSeedServices = DEFAULT_STATE.services.filter(
      (s) => !existingServiceIds.has(s.id) && (s.storeId === 'store-inforcell-balsas' || s.storeId === 'store-tecnobalsas')
    );
    const services = [...rawServices, ...missingSeedServices];

    const hasNewPlans =
      Array.isArray(parsed.plans) &&
      parsed.plans.some((p) => p.id === 'destaque') &&
      parsed.plans.some((p) => p.id === 'profissional') &&
      parsed.plans.some((p) => p.id === 'business');

    const plans = hasNewPlans ? parsed.plans! : DEFAULT_STATE.plans;

    const addons =
      Array.isArray(parsed.addons) && parsed.addons.length > 0
        ? parsed.addons
        : DEFAULT_STATE.addons;

    const invoices = (Array.isArray(parsed.invoices)
      ? parsed.invoices
      : DEFAULT_STATE.invoices
    ).map((inv) => ({
      ...inv,
      plan: normalizePlanId(inv.plan),
    }));

    const rawNotifications = Array.isArray(parsed.notifications)
      ? parsed.notifications
      : DEFAULT_STATE.notifications;

    const hasUpgradedNotifications = rawNotifications.some(
      (n) => n.id === 'not-4039'
    );
    const legacySeedIds = new Set(['not-1', 'not-2', 'not-3', 'not-4']);
    const notifications: NotificationItem[] = hasUpgradedNotifications
      ? rawNotifications
      : [
          ...rawNotifications.filter((n) => !legacySeedIds.has(n.id)),
          ...DEFAULT_STATE.notifications,
        ];

    const rawOrders = Array.isArray(parsed.orders)
      ? parsed.orders
      : DEFAULT_STATE.orders;
    const hasUpgradedOrders = rawOrders.some((o) => o.id === 'ord-4040');
    const existingOrderIds = new Set(rawOrders.map((o) => o.id));
    const orders: Order[] = hasUpgradedOrders
      ? rawOrders
      : [
          ...DEFAULT_STATE.orders.filter((o) => !existingOrderIds.has(o.id)),
          ...rawOrders,
        ];

    const rawCart = Array.isArray(parsed.cart) ? parsed.cart : DEFAULT_STATE.cart;
    const cart =
      !hasUpgradedOrders && rawCart.length === 0 ? DEFAULT_STATE.cart : rawCart;

    return {
      ...DEFAULT_STATE,
      ...parsed,
      cities,
      selectedCityId: validCityId,
      guestMode: Boolean(parsed.guestMode),
      users,
      stores,
      services,
      orders,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : DEFAULT_STATE.reviews,
      notifications,
      invoices,
      plans,
      addons,
      banner:
        parsed.banner && typeof parsed.banner === 'object'
          ? { ...DEFAULT_STATE.banner, ...parsed.banner }
          : DEFAULT_STATE.banner,
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : DEFAULT_STATE.tickets,
      cart,
      selectedNeighborhood:
        typeof parsed.selectedNeighborhood === 'string' &&
        parsed.selectedNeighborhood.trim()
          ? parsed.selectedNeighborhood
          : DEFAULT_STATE.selectedNeighborhood,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export interface RegisterStoreInput {
  ownerName: string;
  email: string;
  phone: string;
  password: string;
  storeName: string;
  document: string;
  whatsapp: string;
  address: string;
  neighborhood: string;
  offerings: string[];
  documents: StoreDocuments;
  hours: StoreHours;
  plan: PlanId;
}

export interface CreateServiceInput {
  name: string;
  category: ServiceCategory;
  deviceModel: string;
  price: number;
  estimatedTime: string;
  warrantyDays: number;
}

interface KoraContextValue {
  state: KoraState;
  currentUser: UserAccount | null;
  currentStore: Store | null;
  selectedCity: City | null;
  selectCity: (cityId: string) => void;
  enterGuestMode: () => void;
  exitGuestMode: () => void;
  requestPasswordReset: (email: string) => { ok: boolean; error?: string };
  login: (email: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  registerClient: (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => { ok: boolean; error?: string };
  registerStore: (input: RegisterStoreInput) => { ok: boolean; error?: string };
  setSelectedNeighborhood: (neighborhood: string) => void;
  toggleFavoriteStore: (storeId: string) => void;
  updateClientProfile: (patch: { name: string; phone: string }) => void;
  addClientAddress: (address: Omit<UserAddress, 'id'>) => void;
  removeClientAddress: (addressId: string) => void;
  addToCart: (service: ServiceItem, deviceModelOverride?: string) => void;
  addProductToCart: (product: StoreProduct) => void;
  addQuoteToCart: (input: {
    storeId: string;
    serviceName: string;
    deviceModel: string;
    price?: number;
    estimatedTime?: string;
    warrantyDays?: number;
  }) => void;
  removeFromCart: (cartItemId: string) => void;
  restoreCartItem: (item: CartItem) => void;
  checkoutCart: (input: {
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    paymentMethod: string;
    deliveryFee?: number;
    discountAmount?: number;
    couponCode?: string;
  }) => Order[];
  requestStoreQuote: (input: {
    storeId: string;
    deviceModel: string;
    description: string;
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    estimatedTotal?: number;
  }) => Order | null;
  advanceOrderStatus: (orderId: string, nextStatus: OrderStatus) => { ok: boolean; error?: string };
  confirmOrderDelivered: (orderId: string) => void;
  sendOrderQuote: (orderId: string, newTotal: number, estimatedDeliveryLabel: string, quoteNote: string) => void;
  updateOrderInternalNotes: (orderId: string, notes: string) => void;
  submitReview: (input: {
    orderId: string;
    rating: number;
    aspects: ReviewAspect[];
    comment: string;
  }) => { ok: boolean; error?: string };
  markNotificationRead: (notificationId: string) => void;
  markAllNotificationsRead: () => void;
  addNotification: (
    input: Omit<NotificationItem, 'id' | 'userId' | 'createdAt'>
  ) => NotificationItem | null;
  toggleStoreOpen: (storeId: string) => void;
  updateStoreLogo: (storeId: string, logoUrl?: string) => void;
  upgradeStorePlan: (storeId: string, plan: PlanId) => void;
  addService: (storeId: string, input: CreateServiceInput) => void;
  updateService: (serviceId: string, patch: Partial<ServiceItem>) => void;
  deleteService: (serviceId: string) => void;
  toggleServiceActive: (serviceId: string) => void;
  masterUpdateStoreStatus: (storeId: string, status: StoreStatus) => void;
  masterToggleStoreVerified: (storeId: string) => void;
  masterUpdateStoreCity: (storeId: string, city: string) => void;
  masterCreateStore: (input: {
    storeName: string;
    ownerName: string;
    email: string;
    document: string;
    whatsapp: string;
    address: string;
    neighborhood: string;
    city?: string;
    plan: PlanId;
    categoryLabel: string;
    logoUrl?: string;
  }) => { ok: boolean; error?: string };
  masterAddCity: (input: {
    name: string;
    uf: string;
    available?: boolean;
  }) => { ok: boolean; error?: string };
  masterToggleCityAvailable: (cityId: string) => { ok: boolean; error?: string };
  masterDeleteCity: (cityId: string) => { ok: boolean; error?: string };
  masterUpdatePlan: (planId: PlanId, patch: Partial<PlanConfig>) => void;
  masterUpdateAddon: (addonId: string, patch: Partial<PlanAddon>) => void;
  masterUpdateInvoiceStatus: (invoiceId: string, status: Invoice['status']) => void;
  masterCreateInvoice: (storeId: string, dueDate: string) => void;
  masterUpdateBanner: (banner: PromoBanner) => void;
  publicBanners: HomeBanner[];
  publicBannersLoaded: boolean;
  refreshPublicBanners: () => Promise<void>;
  storeRotation: PublicRotationPayload | null;
  refreshStoreRotation: (city?: string) => Promise<PublicRotationPayload | null>;
  masterAdminToken: string | null;
  masterSessionChecked: boolean;
  setMasterAdminToken: (token: string | null) => void;
  completeMasterAdminLogin: (token: string, email?: string) => void;
  createSupportTicket: (subject: string, message: string) => void;
  masterResolveTicket: (ticketId: string) => void;
  resetDemoData: () => void;
}

const KoraContext = createContext<KoraContextValue | null>(null);

export function KoraProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<KoraState>(() => loadState());
  const [publicBanners, setPublicBanners] = useState<HomeBanner[]>([]);
  const [publicBannersLoaded, setPublicBannersLoaded] = useState(false);
  const [storeRotation, setStoreRotation] = useState<PublicRotationPayload | null>(null);
  // Bearer token mantido exclusivamente em memória JS/React (nunca em localStorage/sessionStorage)
  const [masterAdminToken, setMasterAdminToken] = useState<string | null>(null);
  const [masterSessionChecked, setMasterSessionChecked] = useState(false);

  useEffect(() => {
    let active = true;
    void verifyMasterAdminSession()
      .then((res) => {
        if (!active) return;
        if (res?.ok && res.token) {
          setMasterAdminToken(res.token);
        } else {
          setMasterAdminToken(null);
        }
      })
      .finally(() => {
        if (active) setMasterSessionChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const refreshPublicBanners = useCallback(async () => {
    try {
      const list = await fetchPublicBanners();
      setPublicBanners(list);
    } catch {
      // Keep last known banners on transient network error
    } finally {
      setPublicBannersLoaded(true);
    }
  }, []);

  const refreshStoreRotation = useCallback(
    async (city?: string): Promise<PublicRotationPayload | null> => {
      try {
        const data = await fetchPublicStoreRotation(city);
        setStoreRotation(data);
        return data;
      } catch {
        return null;
      }
    },
    []
  );

  useEffect(() => {
    void refreshPublicBanners();
    void refreshStoreRotation();

    const unsubscribe = subscribeToBannerUpdates(
      (nextBanners) => {
        setPublicBanners(nextBanners);
        setPublicBannersLoaded(true);
      },
      () => {
        void refreshPublicBanners();
      }
    );

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshPublicBanners();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshPublicBanners, refreshStoreRotation]);

  useEffect(() => {
    if (!masterAdminToken) return;
    void syncAdminRotationStores(masterAdminToken, state.stores)
      .then(() => refreshStoreRotation())
      .catch(() => {
        // Ignore transient sync error; admin panel shows explicit feedback
      });
  }, [masterAdminToken, state.stores, refreshStoreRotation]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota issues
    }
  }, [state]);

  const currentUser =
    state.users.find((u) => u.id === state.currentUserId) ?? null;

  const currentStore =
    currentUser?.role === 'lojista'
      ? state.stores.find(
          (s) => s.id === currentUser.storeId || s.ownerId === currentUser.id
        ) ?? null
      : null;

  const selectedCity =
    state.cities.find((c) => c.id === state.selectedCityId && c.available) ?? null;

  const selectCity = (cityId: string) => {
    const city = state.cities.find((c) => c.id === cityId && c.available);
    if (!city) return;
    setState((prev) => ({
      ...prev,
      selectedCityId: city.id,
      users: prev.currentUserId
        ? prev.users.map((u) =>
            u.id === prev.currentUserId ? { ...u, cityId: city.id } : u
          )
        : prev.users,
    }));
  };

  const enterGuestMode = () => {
    setState((prev) => ({
      ...prev,
      currentUserId: null,
      guestMode: true,
      selectedCityId: prev.selectedCityId ?? 'city-balsas-ma',
    }));
  };

  const exitGuestMode = () => {
    setState((prev) => ({ ...prev, guestMode: false }));
  };

  const requestPasswordReset = (email: string) => {
    const normalized = email.trim().toLowerCase();
    if (!normalized || !normalized.includes('@')) {
      return { ok: false, error: 'Informe um e-mail válido.' };
    }
    const exists = state.users.some((u) => u.email.toLowerCase() === normalized);
    if (!exists) {
      return {
        ok: false,
        error: 'Nenhuma conta encontrada com este e-mail.',
      };
    }
    return { ok: true };
  };

  const login = (email: string, password: string) => {
    const normalized = email.trim().toLowerCase();
    const user = state.users.find(
      (u) => u.email.toLowerCase() === normalized && u.password === password
    );
    if (!user) {
      return { ok: false, error: 'E-mail ou senha incorretos.' };
    }
    setState((prev) => {
      const nextCityId =
        prev.selectedCityId ?? user.cityId ?? 'city-balsas-ma';
      return {
        ...prev,
        currentUserId: user.id,
        guestMode: false,
        selectedCityId: nextCityId,
        users: prev.users.map((u) =>
          u.id === user.id ? { ...u, cityId: nextCityId } : u
        ),
      };
    });
    return { ok: true };
  };

  const completeMasterAdminLogin = useCallback((token: string, email?: string) => {
    setMasterAdminToken(token);
    setMasterSessionChecked(true);
    setState((prev) => {
      const adminUser = prev.users.find((u) => u.role === 'admin');
      if (!adminUser) return prev;
      const nextCityId = prev.selectedCityId ?? adminUser.cityId ?? 'city-balsas-ma';
      const normalizedEmail = email?.trim().toLowerCase();
      return {
        ...prev,
        currentUserId: adminUser.id,
        guestMode: false,
        selectedCityId: nextCityId,
        users: normalizedEmail
          ? prev.users.map((u) =>
              u.id === adminUser.id ? { ...u, email: normalizedEmail } : u
            )
          : prev.users,
      };
    });
  }, []);

  const logout = () => {
    setMasterAdminToken(null);
    void logoutMasterAdmin();
    setState((prev) => ({ ...prev, currentUserId: null, guestMode: false }));
  };

  const registerClient = (input: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) => {
    const normalized = input.email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === normalized)) {
      return { ok: false, error: 'Já existe uma conta com este e-mail.' };
    }
    const chosenCityId = state.selectedCityId ?? 'city-balsas-ma';
    const newUser: UserAccount = {
      id: `user-${Date.now()}`,
      role: 'cliente',
      name: input.name.trim(),
      email: normalized,
      phone: input.phone.trim(),
      password: input.password,
      cityId: chosenCityId,
      favoriteStoreIds: [],
      addresses: [],
      paymentMethods: ['Pix (instantâneo)', 'Cartão na retirada/entrega'],
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      currentUserId: newUser.id,
      guestMode: false,
      selectedCityId: chosenCityId,
      cart: [],
    }));
    return { ok: true };
  };

  const registerStore = (input: RegisterStoreInput) => {
    const normalized = input.email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === normalized)) {
      return { ok: false, error: 'Já existe uma conta com este e-mail.' };
    }
    const nowIso = new Date().toISOString();
    const userId = `user-lojista-${Date.now()}`;
    const storeId = `store-${Date.now()}`;

    const newUser: UserAccount = {
      id: userId,
      role: 'lojista',
      name: input.ownerName.trim(),
      email: normalized,
      phone: input.phone.trim(),
      password: input.password,
      storeId,
      createdAt: nowIso,
    };

    const newStore: Store = {
      id: storeId,
      ownerId: userId,
      ownerName: input.ownerName.trim(),
      name: input.storeName.trim(),
      initials: getInitials(input.storeName),
      darkLogo: false,
      document: input.document.trim(),
      whatsapp: input.whatsapp.replace(/\D/g, ''),
      address: `${input.address.trim()} — ${input.neighborhood}`,
      neighborhood: input.neighborhood,
      city: selectedCity ? `${selectedCity.name} - ${selectedCity.uf}` : 'Balsas - MA',
      categoryLabel:
        input.offerings.length > 0
          ? input.offerings.join(' e ')
          : 'Assistência Técnica',
      offerings: input.offerings.length > 0 ? input.offerings : ['Reparos'],
      status: 'em_analise',
      plan: input.plan,
      verified: false,
      isOpen: false,
      freeDelivery: false,
      distanceKm: 1.9,
      etaText: '35–50 min',
      rating: null,
      reviewCount: 0,
      hours: input.hours,
      documents: input.documents,
      createdAt: nowIso,
    };

    const planCfg = state.plans.find((p) => p.id === input.plan);
    const newInvoices: Invoice[] =
      input.plan !== 'gratis' && planCfg && planCfg.monthlyPrice > 0
        ? [
            {
              id: `inv-${Date.now()}`,
              storeId,
              storeName: newStore.name,
              plan: input.plan,
              amount: planCfg.monthlyPrice,
              dueDate: '30/11',
              status: 'pendente',
            },
            ...state.invoices,
          ]
        : state.invoices;

    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      stores: [newStore, ...prev.stores],
      invoices: newInvoices,
      currentUserId: userId,
    }));

    return { ok: true };
  };

  const setSelectedNeighborhood = (neighborhood: string) => {
    setState((prev) => ({ ...prev, selectedNeighborhood: neighborhood }));
  };

  const toggleFavoriteStore = (storeId: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== currentUser.id) return u;
        const favs = u.favoriteStoreIds ?? [];
        const exists = favs.includes(storeId);
        return {
          ...u,
          favoriteStoreIds: exists
            ? favs.filter((id) => id !== storeId)
            : [...favs, storeId],
        };
      }),
    }));
  };

  const updateClientProfile = (patch: { name: string; phone: string }) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) =>
        u.id === currentUser.id
          ? { ...u, name: patch.name.trim(), phone: patch.phone.trim() }
          : u
      ),
    }));
  };

  const addClientAddress = (address: Omit<UserAddress, 'id'>) => {
    if (!currentUser) return;
    const newAddr: UserAddress = { ...address, id: `addr-${Date.now()}` };
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== currentUser.id) return u;
        const current = u.addresses ?? [];
        const updated = newAddr.isDefault
          ? current.map((a) => ({ ...a, isDefault: false }))
          : current;
        return { ...u, addresses: [...updated, newAddr] };
      }),
    }));
  };

  const removeClientAddress = (addressId: string) => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== currentUser.id) return u;
        return {
          ...u,
          addresses: (u.addresses ?? []).filter((a) => a.id !== addressId),
        };
      }),
    }));
  };

  const addToCart = (service: ServiceItem, deviceModelOverride?: string) => {
    const item: CartItem = {
      id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      storeId: service.storeId,
      serviceId: service.id,
      serviceName: service.name,
      deviceModel: deviceModelOverride?.trim() || service.deviceModel,
      price: service.price,
      estimatedTime: service.estimatedTime,
      warrantyDays: service.warrantyDays,
    };
    setState((prev) => ({ ...prev, cart: [...prev.cart, item] }));
  };

  const addProductToCart = (product: StoreProduct) => {
    const parseWarrantyDays = (label: string): number => {
      if (label.toLowerCase().includes('ano')) return 365;
      const match = label.match(/\d+/);
      return match ? Number(match[0]) : 90;
    };
    const batteryPart =
      product.condition === 'Seminovo' && product.batteryHealth
        ? ` · Bateria ${product.batteryHealth}%`
        : '';
    const specTags = product.specs
      .split('·')
      .map((s) => s.trim())
      .filter(Boolean);
    const tags = [
      product.condition,
      ...specTags,
      ...(product.condition === 'Seminovo' && product.batteryHealth
        ? [`Bateria ${product.batteryHealth}%`]
        : []),
    ];
    const item: CartItem = {
      id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      storeId: product.storeId,
      serviceId: product.id,
      serviceName: product.name,
      deviceModel: `${product.condition} · ${product.specs}${batteryPart}`,
      price: product.price,
      estimatedTime: 'Pronto em até 30 min',
      warrantyDays: parseWarrantyDays(product.warrantyLabel),
      imageUrl: product.imageUrl,
      tags,
    };
    setState((prev) => ({ ...prev, cart: [...prev.cart, item] }));
  };

  const addQuoteToCart = (input: {
    storeId: string;
    serviceName: string;
    deviceModel: string;
    price?: number;
    estimatedTime?: string;
    warrantyDays?: number;
  }) => {
    const store = state.stores.find((s) => s.id === input.storeId);
    const item: CartItem = {
      id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      storeId: input.storeId,
      serviceId: 'orcamento',
      serviceName: input.serviceName.trim() || 'Solicitação de orçamento',
      deviceModel: input.deviceModel.trim() || 'Smartphone',
      price:
        typeof input.price === 'number' && !Number.isNaN(input.price) && input.price > 0
          ? input.price
          : 0,
      estimatedTime: input.estimatedTime || store?.etaText || '30–45 min',
      warrantyDays: input.warrantyDays ?? store?.defaultWarrantyDays ?? 90,
    };
    setState((prev) => ({ ...prev, cart: [...prev.cart, item] }));
  };

  const removeFromCart = (cartItemId: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((c) => c.id !== cartItemId),
    }));
  };

  const restoreCartItem = (item: CartItem) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.some((c) => c.id === item.id) ? prev.cart : [item, ...prev.cart],
    }));
  };

  const checkoutCart = (input: {
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    paymentMethod: string;
    deliveryFee?: number;
    discountAmount?: number;
    couponCode?: string;
  }): Order[] => {
    if (!currentUser || state.cart.length === 0) return [];
    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();
    const maxCode = state.orders.reduce(
      (max, ord) => Math.max(max, Number(ord.code) || 0),
      4040
    );
    const fee = Math.max(0, input.deliveryFee ?? 0);
    const discount = Math.max(0, input.discountAmount ?? 0);

    const createdOrders: Order[] = state.cart.map((item, index) => {
      const store = state.stores.find((s) => s.id === item.storeId);
      const code = String(maxCode + 1 + index);
      const adjustedTotal =
        index === 0 && item.price > 0
          ? Math.max(0, item.price + fee - discount)
          : item.price;
      return {
        id: `ord-${Date.now()}-${index}`,
        code,
        clientId: currentUser.id,
        clientName: currentUser.name,
        clientPhone: currentUser.phone,
        storeId: item.storeId,
        storeName: store?.name ?? 'Loja ZUNET',
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        deviceModel: item.deviceModel,
        deliveryMode: input.deliveryMode,
        deliveryAddress:
          input.deliveryMode === 'entrega' ? input.deliveryAddress : undefined,
        paymentMethod: input.couponCode
          ? `${input.paymentMethod} · Cupom ${input.couponCode}`
          : input.paymentMethod,
        status: 'recebido',
        total: adjustedTotal,
        estimatedTime: item.estimatedTime,
        estimatedDeliveryLabel: `Previsão: ${item.estimatedTime}`,
        warrantyDays: item.warrantyDays,
        internalNotes: '',
        reviewed: false,
        statusHistory: [{ status: 'recebido', timestamp: nowTime }],
        createdAt: nowIso,
      };
    });

    const newNotifications: NotificationItem[] = createdOrders.map((ord, idx) => ({
      id: `not-${Date.now()}-${idx}`,
      userId: currentUser.id,
      type: 'pedido',
      title: `Pedido #${ord.code} recebido`,
      body: `${ord.storeName} recebeu seu pedido #${ord.code} (${ord.serviceName}).`,
      timeLabel: 'agora',
      read: false,
      orderId: ord.id,
      dateGroup: 'hoje',
      storeName: ord.storeName,
      itemLabel: ord.serviceName,
      orderCode: `#${ord.code}`,
      stepIndex: 0,
      statusVariant: 'received',
      pickupPin: String(1000 + ((Number(ord.code) * 73 + idx * 19) % 9000)),
      createdAt: nowIso,
    }));

    setState((prev) => ({
      ...prev,
      orders: [...createdOrders, ...prev.orders],
      notifications: [...newNotifications, ...prev.notifications],
      cart: [],
    }));

    return createdOrders;
  };

  const requestStoreQuote = (input: {
    storeId: string;
    deviceModel: string;
    description: string;
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    estimatedTotal?: number;
  }): Order | null => {
    if (!currentUser) return null;
    const store = state.stores.find((s) => s.id === input.storeId);
    if (!store) return null;

    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();
    const code = String(4030 + state.orders.length);
    const total =
      typeof input.estimatedTotal === 'number' &&
      !Number.isNaN(input.estimatedTotal) &&
      input.estimatedTotal > 0
        ? input.estimatedTotal
        : 0;

    const newOrder: Order = {
      id: `ord-${Date.now()}`,
      code,
      clientId: currentUser.id,
      clientName: currentUser.name,
      clientPhone: currentUser.phone,
      storeId: store.id,
      storeName: store.name,
      serviceId: 'orcamento',
      serviceName: input.description.trim() || 'Solicitação de orçamento',
      deviceModel: input.deviceModel.trim() || 'Smartphone',
      deliveryMode: input.deliveryMode,
      deliveryAddress:
        input.deliveryMode === 'entrega' ? input.deliveryAddress : undefined,
      paymentMethod: 'A combinar após orçamento',
      status: 'recebido',
      total,
      estimatedTime: store.etaText,
      estimatedDeliveryLabel: 'Aguardando orçamento da loja',
      warrantyDays: store.defaultWarrantyDays ?? 90,
      internalNotes: '',
      quoteNote: input.description.trim(),
      reviewed: false,
      statusHistory: [{ status: 'recebido', timestamp: nowTime }],
      createdAt: nowIso,
    };

    const newNotification: NotificationItem = {
      id: `not-${Date.now()}`,
      userId: currentUser.id,
      type: 'pedido',
      title: 'Orçamento solicitado',
      body: `${store.name} recebeu seu pedido de orçamento #${code} (${newOrder.deviceModel}).`,
      timeLabel: 'agora',
      read: false,
      orderId: newOrder.id,
      dateGroup: 'hoje',
      storeName: store.name,
      itemLabel: newOrder.deviceModel,
      orderCode: `#${code}`,
      stepIndex: 0,
      statusVariant: 'received',
      pickupPin: String(1000 + ((Number(code) * 59) % 9000)),
      createdAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      notifications: [newNotification, ...prev.notifications],
    }));

    return newOrder;
  };

  const advanceOrderStatus = (
    orderId: string,
    nextStatus: OrderStatus
  ): { ok: boolean; error?: string } => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Pedido não encontrado.' };

    if (order.status === 'entregue' || order.status === 'cancelado') {
      return { ok: false, error: 'Este pedido já foi finalizado.' };
    }

    if (nextStatus !== 'cancelado') {
      const allowed = NEXT_ORDER_STATUS[order.status]?.next;
      if (allowed !== nextStatus) {
        return {
          ok: false,
          error: 'O pedido precisa seguir a ordem das etapas sem pular.',
        };
      }
    }

    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();

    const notifCopy: Record<OrderStatus, { title: string; body: string }> = {
      recebido: {
        title: 'Pedido recebido',
        body: `${order.storeName} recebeu o pedido #${order.code}.`,
      },
      diagnostico: {
        title: 'Diagnóstico iniciado',
        body: `${order.storeName} aceitou o pedido #${order.code} (${order.serviceName}).`,
      },
      em_reparo: {
        title: 'Pedido em reparo',
        body: `O serviço ${order.serviceName} do pedido #${order.code} começou.`,
      },
      pronto: {
        title: 'Seu aparelho está pronto',
        body: `${order.storeName} finalizou ${order.serviceName}. ${
          order.deliveryMode === 'retirada'
            ? 'Retire na loja.'
            : 'Sairá para entrega em breve.'
        }`,
      },
      entregue: {
        title: 'Avalie seu pedido',
        body: `Seu pedido #${order.code} foi entregue. Conte como foi o serviço em ${order.storeName}.`,
      },
      cancelado: {
        title: 'Pedido cancelado',
        body: `O pedido #${order.code} em ${order.storeName} foi cancelado.`,
      },
    };

    const isRepairStatus =
      nextStatus === 'diagnostico' ||
      nextStatus === 'em_reparo' ||
      nextStatus === 'pronto';

    const stepIndexByStatus: Record<OrderStatus, 0 | 1 | 2> = {
      recebido: 0,
      diagnostico: 1,
      em_reparo: 1,
      pronto: 2,
      entregue: 2,
      cancelado: 0,
    };

    const statusVariantByStatus: Record<
      OrderStatus,
      'received' | 'repair' | 'ready'
    > = {
      recebido: 'received',
      diagnostico: 'repair',
      em_reparo: 'repair',
      pronto: 'ready',
      entregue: 'ready',
      cancelado: 'received',
    };

    const newNotif: NotificationItem = {
      id: `not-${Date.now()}`,
      userId: order.clientId,
      type: isRepairStatus ? 'reparo' : 'pedido',
      title: notifCopy[nextStatus].title,
      body: notifCopy[nextStatus].body,
      timeLabel: 'agora',
      read: false,
      orderId: order.id,
      dateGroup: 'hoje',
      storeName: order.storeName,
      itemLabel: order.serviceName,
      orderCode: `#${order.code}`,
      stepIndex: stepIndexByStatus[nextStatus],
      statusVariant: statusVariantByStatus[nextStatus],
      pickupPin: String(1000 + ((Number(order.code) * 41) % 9000)),
      createdAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: nextStatus,
              statusHistory: [
                ...o.statusHistory,
                { status: nextStatus, timestamp: nowTime },
              ],
            }
          : o
      ),
      notifications: [newNotif, ...prev.notifications],
    }));

    return { ok: true };
  };

  const confirmOrderDelivered = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status === 'entregue' || order.status === 'cancelado') return;
    const nowTime = formatNowTime();
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'entregue',
              estimatedDeliveryLabel: 'Recebimento confirmado',
              statusHistory: [
                ...o.statusHistory,
                { status: 'entregue', timestamp: nowTime, note: 'Confirmado pelo cliente' },
              ],
            }
          : o
      ),
    }));
  };

  const sendOrderQuote = (
    orderId: string,
    newTotal: number,
    estimatedDeliveryLabel: string,
    quoteNote: string
  ) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    const nowIso = new Date().toISOString();
    const newNotif: NotificationItem = {
      id: `not-${Date.now()}`,
      userId: order.clientId,
      type: 'pedido',
      title: 'Orçamento enviado pela loja',
      body: `${order.storeName} enviou o orçamento de R$ ${newTotal.toFixed(0)} para o pedido #${order.code}.`,
      timeLabel: 'agora',
      read: false,
      orderId: order.id,
      createdAt: nowIso,
    };
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              total: newTotal,
              estimatedDeliveryLabel: estimatedDeliveryLabel || o.estimatedDeliveryLabel,
              quoteNote,
            }
          : o
      ),
      notifications: [newNotif, ...prev.notifications],
    }));
  };

  const updateOrderInternalNotes = (orderId: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, internalNotes: notes } : o
      ),
    }));
  };

  const submitReview = (input: {
    orderId: string;
    rating: number;
    aspects: ReviewAspect[];
    comment: string;
  }): { ok: boolean; error?: string } => {
    if (!currentUser) return { ok: false, error: 'Faça login para avaliar.' };
    const order = state.orders.find((o) => o.id === input.orderId);
    if (!order) return { ok: false, error: 'Pedido não encontrado.' };
    if (order.clientId !== currentUser.id) {
      return { ok: false, error: 'Você só pode avaliar seus próprios pedidos.' };
    }
    if (order.status !== 'entregue') {
      return { ok: false, error: 'Só pedidos entregues podem ser avaliados.' };
    }
    if (order.reviewed) {
      return { ok: false, error: 'Este pedido já foi avaliado.' };
    }

    const newReview: Review = {
      id: `rev-${Date.now()}`,
      orderId: order.id,
      storeId: order.storeId,
      clientId: currentUser.id,
      clientName: currentUser.name,
      rating: input.rating,
      aspects: input.aspects,
      comment: input.comment.trim(),
      createdAt: new Date().toISOString(),
    };

    setState((prev) => {
      const updatedReviews = [newReview, ...prev.reviews];
      const updatedStores = prev.stores.map((s) => {
        if (s.id !== order.storeId) return s;
        const prevTotalPoints = (s.rating ?? 0) * s.reviewCount;
        const nextCount = s.reviewCount + 1;
        const nextRating = Number(
          ((prevTotalPoints + input.rating) / nextCount).toFixed(1)
        );
        return { ...s, rating: nextRating, reviewCount: nextCount };
      });
      return {
        ...prev,
        reviews: updatedReviews,
        stores: updatedStores,
        orders: prev.orders.map((o) =>
          o.id === order.id ? { ...o, reviewed: true } : o
        ),
      };
    });

    return { ok: true };
  };

  const markNotificationRead = (notificationId: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      ),
    }));
  };

  const markAllNotificationsRead = () => {
    if (!currentUser) return;
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === currentUser.id ? { ...n, read: true } : n
      ),
    }));
  };

  const addNotification = (
    input: Omit<NotificationItem, 'id' | 'userId' | 'createdAt'>
  ): NotificationItem | null => {
    const targetUserId = currentUser?.id ?? 'user-cliente-1';
    const created: NotificationItem = {
      ...input,
      id: `not-sim-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      userId: targetUserId,
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({
      ...prev,
      notifications: [created, ...prev.notifications],
    }));
    return created;
  };

  const toggleStoreOpen = (storeId: string) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, isOpen: !s.isOpen } : s
      ),
    }));
  };

  const upgradeStorePlan = (storeId: string, plan: PlanId) => {
    const store = state.stores.find((s) => s.id === storeId);
    const planCfg = state.plans.find((p) => p.id === plan);
    if (!store || !planCfg) return;
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) => (s.id === storeId ? { ...s, plan } : s)),
      invoices:
        plan !== 'gratis' && planCfg.monthlyPrice > 0
          ? [
              {
                id: `inv-${Date.now()}`,
                storeId,
                storeName: store.name,
                plan,
                amount: planCfg.monthlyPrice,
                dueDate: '30/11',
                status: 'pendente',
              },
              ...prev.invoices,
            ]
          : prev.invoices,
    }));
  };

  const addService = (storeId: string, input: CreateServiceInput) => {
    const newSrv: ServiceItem = {
      id: `srv-${Date.now()}`,
      storeId,
      name: input.name.trim(),
      category: input.category,
      deviceModel: input.deviceModel.trim(),
      price: input.price,
      estimatedTime: input.estimatedTime.trim(),
      warrantyDays: input.warrantyDays,
      active: true,
    };
    setState((prev) => ({ ...prev, services: [newSrv, ...prev.services] }));
  };

  const updateService = (serviceId: string, patch: Partial<ServiceItem>) => {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === serviceId ? { ...s, ...patch } : s
      ),
    }));
  };

  const deleteService = (serviceId: string) => {
    setState((prev) => ({
      ...prev,
      services: prev.services.filter((s) => s.id !== serviceId),
    }));
  };

  const toggleServiceActive = (serviceId: string) => {
    setState((prev) => ({
      ...prev,
      services: prev.services.map((s) =>
        s.id === serviceId ? { ...s, active: !s.active } : s
      ),
    }));
  };

  const masterUpdateStoreStatus = (storeId: string, status: StoreStatus) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId
          ? {
              ...s,
              status,
              isOpen: status === 'ativa' ? true : false,
            }
          : s
      ),
    }));
  };

  const updateStoreLogo = (storeId: string, logoUrl?: string) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, logoUrl: logoUrl || undefined } : s
      ),
    }));
  };

  const masterToggleStoreVerified = (storeId: string) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, verified: !s.verified } : s
      ),
    }));
  };

  const masterUpdateStoreCity = (storeId: string, city: string) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, city } : s
      ),
    }));
  };

  const masterAddCity = (input: {
    name: string;
    uf: string;
    available?: boolean;
  }) => {
    const cleanName = input.name.trim();
    const cleanUf = input.uf.trim().toUpperCase().slice(0, 2);
    if (!cleanName || cleanUf.length !== 2) {
      return { ok: false, error: 'Informe o nome da cidade e a UF (2 letras).' };
    }
    const normalize = (v: string) =>
      v
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    const exists = state.cities.some(
      (c) => normalize(c.name) === normalize(cleanName) && c.uf.toUpperCase() === cleanUf
    );
    if (exists) {
      return { ok: false, error: `${cleanName} - ${cleanUf} já está cadastrada.` };
    }
    const slug = normalize(cleanName).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const newCity: City = {
      id: `city-${slug || Date.now()}-${cleanUf.toLowerCase()}-${Date.now().toString().slice(-4)}`,
      name: cleanName,
      uf: cleanUf,
      available: input.available ?? true,
      lat: -7.5325,
      lng: -46.0356,
    };
    setState((prev) => ({
      ...prev,
      cities: [newCity, ...prev.cities],
    }));
    return { ok: true };
  };

  const masterToggleCityAvailable = (cityId: string) => {
    const target = state.cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'Cidade não encontrada.' };
    if (target.available) {
      const remainingActive = state.cities.filter((c) => c.available && c.id !== cityId);
      if (remainingActive.length === 0) {
        return { ok: false, error: 'Mantenha pelo menos uma cidade ativa no aplicativo.' };
      }
      setState((prev) => ({
        ...prev,
        cities: prev.cities.map((c) =>
          c.id === cityId ? { ...c, available: false } : c
        ),
        selectedCityId:
          prev.selectedCityId === cityId ? remainingActive[0].id : prev.selectedCityId,
      }));
      return { ok: true };
    }
    setState((prev) => ({
      ...prev,
      cities: prev.cities.map((c) =>
        c.id === cityId ? { ...c, available: true } : c
      ),
    }));
    return { ok: true };
  };

  const masterDeleteCity = (cityId: string) => {
    const target = state.cities.find((c) => c.id === cityId);
    if (!target) return { ok: false, error: 'Cidade não encontrada.' };
    const remainingActive = state.cities.filter((c) => c.available && c.id !== cityId);
    if (target.available && remainingActive.length === 0) {
      return { ok: false, error: 'Não é possível remover a única cidade ativa.' };
    }
    setState((prev) => ({
      ...prev,
      cities: prev.cities.filter((c) => c.id !== cityId),
      selectedCityId:
        prev.selectedCityId === cityId
          ? remainingActive[0]?.id ?? null
          : prev.selectedCityId,
    }));
    return { ok: true };
  };

  const masterCreateStore = (input: {
    storeName: string;
    ownerName: string;
    email: string;
    document: string;
    whatsapp: string;
    address: string;
    neighborhood: string;
    city?: string;
    plan: PlanId;
    categoryLabel: string;
    logoUrl?: string;
  }) => {
    const normalized = input.email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === normalized)) {
      return { ok: false, error: 'Este e-mail já está em uso.' };
    }
    const nowIso = new Date().toISOString();
    const userId = `user-lojista-${Date.now()}`;
    const storeId = `store-${Date.now()}`;

    const newUser: UserAccount = {
      id: userId,
      role: 'lojista',
      name: input.ownerName.trim(),
      email: normalized,
      phone: input.whatsapp.trim(),
      password: '12345678',
      storeId,
      createdAt: nowIso,
    };

    const newStore: Store = {
      id: storeId,
      ownerId: userId,
      ownerName: input.ownerName.trim(),
      name: input.storeName.trim(),
      initials: getInitials(input.storeName),
      logoUrl: input.logoUrl || undefined,
      darkLogo: false,
      document: input.document.trim(),
      whatsapp: input.whatsapp.replace(/\D/g, ''),
      address: `${input.address.trim()} — ${input.neighborhood}`,
      neighborhood: input.neighborhood,
      city: input.city?.trim() || 'Balsas - MA',
      categoryLabel: input.categoryLabel.trim() || 'Smartphones e Assistência',
      offerings: ['Reparos', 'Smartphones'],
      status: 'ativa',
      plan: input.plan,
      verified: false,
      isOpen: true,
      freeDelivery: input.plan !== 'gratis',
      distanceKm: 1.5,
      etaText: '30–45 min',
      rating: null,
      reviewCount: 0,
      hours: {
        weekdaysStart: '08:00',
        weekdaysEnd: '18:00',
        saturdayStart: '08:00',
        saturdayEnd: '12:00',
      },
      createdAt: nowIso,
    };

    setState((prev) => ({
      ...prev,
      users: [...prev.users, newUser],
      stores: [newStore, ...prev.stores],
    }));

    return { ok: true };
  };

  const masterUpdatePlan = (planId: PlanId, patch: Partial<PlanConfig>) => {
    setState((prev) => ({
      ...prev,
      plans: prev.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p)),
    }));
  };

  const masterUpdateAddon = (addonId: string, patch: Partial<PlanAddon>) => {
    setState((prev) => ({
      ...prev,
      addons: prev.addons.map((a) => (a.id === addonId ? { ...a, ...patch } : a)),
    }));
  };

  const masterUpdateInvoiceStatus = (
    invoiceId: string,
    status: Invoice['status']
  ) => {
    setState((prev) => ({
      ...prev,
      invoices: prev.invoices.map((inv) =>
        inv.id === invoiceId ? { ...inv, status } : inv
      ),
    }));
  };

  const masterCreateInvoice = (storeId: string, dueDate: string) => {
    const store = state.stores.find((s) => s.id === storeId);
    if (!store) return;
    const planCfg = state.plans.find((p) => p.id === store.plan);
    const amount = planCfg && planCfg.monthlyPrice > 0 ? planCfg.monthlyPrice : 89;
    const newInv: Invoice = {
      id: `inv-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      plan: store.plan,
      amount,
      dueDate,
      status: 'pendente',
    };
    setState((prev) => ({ ...prev, invoices: [newInv, ...prev.invoices] }));
  };

  const masterUpdateBanner = (banner: PromoBanner) => {
    setState((prev) => ({ ...prev, banner }));
  };

  const createSupportTicket = (subject: string, message: string) => {
    if (!currentUser) return;
    const ticket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      userId: currentUser.id,
      userName: currentUser.name,
      userRole: currentUser.role,
      subject: subject.trim(),
      message: message.trim(),
      status: 'aberto',
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, tickets: [ticket, ...prev.tickets] }));
  };

  const masterResolveTicket = (ticketId: string) => {
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === ticketId ? { ...t, status: 'resolvido' } : t
      ),
    }));
  };

  const resetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setState(DEFAULT_STATE);
  };

  return (
    <KoraContext.Provider
      value={{
        state,
        currentUser,
        currentStore,
        selectedCity,
        selectCity,
        enterGuestMode,
        exitGuestMode,
        requestPasswordReset,
        login,
        logout,
        registerClient,
        registerStore,
        setSelectedNeighborhood,
        toggleFavoriteStore,
        updateClientProfile,
        addClientAddress,
        removeClientAddress,
        addToCart,
        addProductToCart,
        addQuoteToCart,
        removeFromCart,
        restoreCartItem,
        checkoutCart,
        requestStoreQuote,
        advanceOrderStatus,
        confirmOrderDelivered,
        sendOrderQuote,
        updateOrderInternalNotes,
        submitReview,
        markNotificationRead,
        markAllNotificationsRead,
        addNotification,
        toggleStoreOpen,
        updateStoreLogo,
        upgradeStorePlan,
        addService,
        updateService,
        deleteService,
        toggleServiceActive,
        masterUpdateStoreStatus,
        masterToggleStoreVerified,
        masterUpdateStoreCity,
        masterCreateStore,
        masterAddCity,
        masterToggleCityAvailable,
        masterDeleteCity,
        masterUpdatePlan,
        masterUpdateAddon,
        masterUpdateInvoiceStatus,
        masterCreateInvoice,
        masterUpdateBanner,
        publicBanners,
        publicBannersLoaded,
        refreshPublicBanners,
        storeRotation,
        refreshStoreRotation,
        masterAdminToken,
        masterSessionChecked,
        setMasterAdminToken,
        completeMasterAdminLogin,
        createSupportTicket,
        masterResolveTicket,
        resetDemoData,
      }}
    >
      {children}
    </KoraContext.Provider>
  );
}

export function useKora() {
  const ctx = useContext(KoraContext);
  if (!ctx) throw new Error('useKora deve ser usado dentro de KoraProvider');
  return ctx;
}
