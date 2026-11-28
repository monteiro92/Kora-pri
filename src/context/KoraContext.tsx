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
  StoreProductCategoryItem,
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
import {
  createStoreCategoryApi,
  createStoreProductApi,
  deleteStoreCategoryApi,
  deleteStoreProductApi,
  fetchStoreProductsApi,
  patchStoreProductApi,
  PatchStoreProductPayload,
  updateStoreCategoryApi,
  updateStoreProductApi,
  UpsertStoreProductPayload,
} from '../services/storeProductsApi';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import {
  deleteCategoryFromFirestore,
  deleteProductFromFirestore,
  mergeOrderPreservingDetails,
  mergeStorePreservingDetails,
  saveCategoryToFirestore,
  saveOrderToFirestore,
  saveProductToFirestore,
  saveReviewToFirestore,
  saveServiceToFirestore,
  saveStoreToFirestore,
  subscribeActiveStoresFromFirestore,
  subscribeClientOrdersFromFirestore,
  subscribeUserNotificationsFromFirestore,
  syncUserProfileToFirestore,
  updateOrderStatusInFirestore,
  updateOrderTrackingInFirestore,
} from '../services/firestoreSync';
import {
  logStageWhatsAppDispatch,
  syncOrderTrackingToServer,
} from '../services/orderTrackingApi';
import {
  ClientAccountRecord,
  createAdminStoreApi,
  createOrderApi,
  createSupportTicketApi,
  fetchPublicStoresApi,
  ManagedStoreRecord,
  OperationalAdminRecord,
  registerClientApi,
  registerStoreOwnerApi,
  resolveAdminSupportTicketApi,
  toggleMasterStoreVerifyApi,
  updateMasterStoreStatusApi,
  updateStoreOrderApi,
} from '../services/rbacApi';
import { formatNowTime, getInitials, NEXT_ORDER_STATUS } from '../utils/format';
import {
  buildInitialOrderWhatsAppMessage,
  buildOrderTrackingUrl,
  buildStageChangeWhatsAppMessage,
  buildWhatsAppLinkWithOptionalPhone,
  cleanOrderCode,
  PIN_MAX_ATTEMPTS,
} from '../utils/whatsappTracking';
import {
  INITIAL_TICKER_PHRASES,
  TickerPhrase,
} from '../components/ZunetLocationTicker';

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
  tickerPhrases: TickerPhrase[];
  tickerEnabled: boolean;
  tickerIntervalMs: number;
}

const DEMO_USER_IDS = new Set([
  'user-cliente-1',
  'user-lojista-1',
  'user-lojista-2',
  'user-lojista-3',
  'user-lojista-4',
  'user-lojista-5',
  'user-lojista-6',
  'user-cliente-externo-1',
  'user-cliente-externo-2',
]);

const DEMO_STORE_IDS = new Set([
  'store-kora-centro',
  'store-inforcell-balsas',
  'store-tecnobalsas',
  'store-balsas-tech',
  'store-icell-balsas',
  'store-smartfix-pro',
]);

const DEMO_SERVICE_IDS = new Set([
  'srv-1',
  'srv-2',
  'srv-3',
  'srv-4',
  'srv-5',
  'srv-6',
  'srv-7',
  'srv-8',
  'srv-9',
  'srv-10',
  'srv-11',
  'srv-12',
  'srv-13',
  'srv-14',
  'srv-15',
  'srv-16',
  'srv-17',
]);

const DEMO_ORDER_IDS = new Set([
  'ord-4040',
  'ord-4039',
  'ord-4038',
  'ord-4037',
  'ord-4035',
  'ord-4032',
  'ord-4021',
  'ord-4018',
  'ord-3984',
  'ord-4025',
  'ord-4026',
]);

const DEMO_REVIEW_IDS = new Set(['rev-1', 'rev-2']);

const DEMO_NOTIFICATION_IDS = new Set([
  'not-4039',
  'not-4040',
  'not-4037',
  'not-4038',
  'not-1',
  'not-2',
  'not-3',
  'not-4',
]);

const DEMO_INVOICE_IDS = new Set(['inv-1', 'inv-2', 'inv-3']);

const DEMO_TICKET_IDS = new Set(['tkt-1']);

const DEMO_CART_IDS = new Set(['cart-seed-s23']);

const DEFAULT_STATE: KoraState = {
  cities: INITIAL_CITIES,
  selectedCityId: 'city-balsas-ma',
  guestMode: true,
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
  currentUserId: null,
  cart: INITIAL_CART_ITEMS,
  selectedNeighborhood: '',
  tickerPhrases: INITIAL_TICKER_PHRASES,
  tickerEnabled: true,
  tickerIntervalMs: 3500,
};

function loadState(): KoraState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<KoraState> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;

    // Preserva usuários reais e contas administrativas; remove apenas contas DEMO conhecidas
    const rawUsers = Array.isArray(parsed.users) ? parsed.users : [];
    const cleanedUsers = rawUsers.filter((u) => u && !DEMO_USER_IDS.has(u.id));
    const hasAdminAccount = cleanedUsers.some((u) => u.role === 'admin');
    const users = hasAdminAccount
      ? cleanedUsers
      : [...cleanedUsers, ...DEFAULT_STATE.users];

    const LEGACY_SEED_CITY_IDS = new Set([
      'city-imperatriz-ma',
      'city-sao-luis-ma',
      'city-carolina-ma',
      'city-riachao-ma',
      'city-caxias-ma',
    ]);

    const rawCities =
      Array.isArray(parsed.cities) && parsed.cities.length > 0
        ? parsed.cities.filter((c) => c && !LEGACY_SEED_CITY_IDS.has(c.id))
        : DEFAULT_STATE.cities;

    const normalizedCities = rawCities.map((c) => {
      const normName = c.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
      const isBalsas =
        c.id === 'city-balsas-ma' ||
        (normName === 'balsas' && c.uf.toUpperCase() === 'MA');
      return isBalsas ? { ...c, available: true } : { ...c, available: Boolean(c.available) };
    });

    const hasBalsas = normalizedCities.some((c) => c.id === 'city-balsas-ma');
    const cities = hasBalsas
      ? normalizedCities
      : [...DEFAULT_STATE.cities, ...normalizedCities];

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

    // Preserva lojas reais cadastradas; ativa lojas de demonstração quando vazio
    const rawStores = Array.isArray(parsed.stores) ? parsed.stores : [];
    const cleanedStores: Store[] = rawStores
      .filter((s) => s && !DEMO_STORE_IDS.has(s.id))
      .map((store) => ({
        ...store,
        plan: normalizePlanId(store.plan),
      }));
    const stores: Store[] =
      cleanedStores.length > 0 ? cleanedStores : DEFAULT_STATE.stores;

    // Preserva serviços reais; carrega serviços de demonstração quando vazio
    const rawServices = Array.isArray(parsed.services) ? parsed.services : [];
    const cleanedServices: ServiceItem[] = rawServices.filter(
      (s) => s && !DEMO_SERVICE_IDS.has(s.id) && !DEMO_STORE_IDS.has(s.storeId)
    );
    const services: ServiceItem[] =
      cleanedServices.length > 0 ? cleanedServices : DEFAULT_STATE.services;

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

    const rawInvoices = Array.isArray(parsed.invoices) ? parsed.invoices : [];
    const invoices = rawInvoices
      .filter((inv) => inv && !DEMO_INVOICE_IDS.has(inv.id) && !DEMO_STORE_IDS.has(inv.storeId))
      .map((inv) => ({
        ...inv,
        plan: normalizePlanId(inv.plan),
      }));

    const rawNotifications = Array.isArray(parsed.notifications)
      ? parsed.notifications
      : [];
    const notifications: NotificationItem[] = rawNotifications.filter(
      (n) =>
        n &&
        !DEMO_NOTIFICATION_IDS.has(n.id) &&
        !DEMO_USER_IDS.has(n.userId) &&
        !(n.orderId && DEMO_ORDER_IDS.has(n.orderId))
    );

    const rawOrders = Array.isArray(parsed.orders) ? parsed.orders : [];
    const orders: Order[] = rawOrders.filter(
      (o) =>
        o &&
        !DEMO_ORDER_IDS.has(o.id) &&
        !DEMO_STORE_IDS.has(o.storeId) &&
        !DEMO_USER_IDS.has(o.clientId)
    );

    const rawReviews = Array.isArray(parsed.reviews) ? parsed.reviews : [];
    const cleanedReviews: Review[] = rawReviews.filter(
      (r) =>
        r &&
        !DEMO_REVIEW_IDS.has(r.id) &&
        !DEMO_STORE_IDS.has(r.storeId) &&
        !DEMO_USER_IDS.has(r.clientId)
    );
    const reviews: Review[] =
      cleanedReviews.length > 0 ? cleanedReviews : DEFAULT_STATE.reviews;

    const rawTickets = Array.isArray(parsed.tickets) ? parsed.tickets : [];
    const tickets: SupportTicket[] = rawTickets.filter(
      (t) => t && !DEMO_TICKET_IDS.has(t.id) && !DEMO_USER_IDS.has(t.userId)
    );

    const rawCart = Array.isArray(parsed.cart) ? parsed.cart : [];
    const cart: CartItem[] = rawCart.filter(
      (c) => c && !DEMO_CART_IDS.has(c.id) && !DEMO_STORE_IDS.has(c.storeId)
    );

    const parsedCurrentUserId =
      typeof parsed.currentUserId === 'string' &&
      !DEMO_USER_IDS.has(parsed.currentUserId) &&
      users.some((u) => u.id === parsed.currentUserId)
        ? parsed.currentUserId
        : null;

    const guestMode = parsedCurrentUserId ? false : true;

    const isDemoPromoBanner =
      parsed.banner?.title === 'Receba hoje, entrega grátis' &&
      parsed.banner?.subtitle === 'Nas lojas participantes ou retire fácil';

    return {
      ...DEFAULT_STATE,
      ...parsed,
      cities,
      selectedCityId: validCityId,
      currentUserId: parsedCurrentUserId,
      guestMode,
      users,
      stores,
      services,
      orders,
      reviews,
      notifications,
      invoices,
      plans,
      addons,
      banner:
        parsed.banner && typeof parsed.banner === 'object' && !isDemoPromoBanner
          ? { ...DEFAULT_STATE.banner, ...parsed.banner }
          : DEFAULT_STATE.banner,
      tickets,
      cart,
      selectedNeighborhood:
        typeof parsed.selectedNeighborhood === 'string' &&
        parsed.selectedNeighborhood.trim()
          ? parsed.selectedNeighborhood
          : DEFAULT_STATE.selectedNeighborhood,
      tickerPhrases: Array.isArray(parsed.tickerPhrases)
        ? parsed.tickerPhrases
        : DEFAULT_STATE.tickerPhrases,
      tickerEnabled:
        typeof parsed.tickerEnabled === 'boolean'
          ? parsed.tickerEnabled
          : DEFAULT_STATE.tickerEnabled,
      tickerIntervalMs:
        typeof parsed.tickerIntervalMs === 'number' && parsed.tickerIntervalMs >= 1000
          ? parsed.tickerIntervalMs
          : DEFAULT_STATE.tickerIntervalMs,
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
  documents?: StoreDocuments;
  hours?: StoreHours;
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
  loginWithGoogle: () => Promise<{ ok: boolean; error?: string }>;
  firebaseUser: FirebaseUser | null;
  firebaseAuthReady: boolean;
  logout: () => void;
  registerClient: (input: {
    name: string;
    email: string;
    phone: string;
    cpf?: string;
    neighborhood?: string;
    password: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  completeClientLogin: (account: ClientAccountRecord) => void;
  registerStore: (input: RegisterStoreInput) => { ok: boolean; error?: string };
  setSelectedNeighborhood: (neighborhood: string) => void;
  toggleFavoriteStore: (storeId: string) => void;
  clientAvatarUrl?: string;
  updateClientAvatar: (avatarUrl?: string) => void;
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
  advanceOrderStatus: (
    orderId: string,
    nextStatus: OrderStatus
  ) => {
    ok: boolean;
    error?: string;
    whatsappUrl?: string;
    whatsappMessage?: string;
    clientPhone?: string;
  };
  ensureOrderPin: (orderId: string) => {
    ok: boolean;
    error?: string;
    pin?: string;
    trackingUrl?: string;
    whatsappMessage?: string;
    whatsappUrl?: string;
  };
  verifyOrderPinLocal: (
    orderCode: string,
    pin: string,
    whatsapp: string
  ) => {
    ok: boolean;
    error?: string;
    order?: Order;
    cliente_id?: string;
    expired?: boolean;
    locked?: boolean;
    remainingAttempts?: number;
  };
  syncLinkedClientToOrder: (params: {
    orderId: string;
    clienteId: string;
    whatsapp: string;
    clientName: string;
    storeId: string;
  }) => void;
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
  updateStoreProfile: (
    storeId: string,
    patch: Partial<
      Pick<
        Store,
        | 'name'
        | 'whatsapp'
        | 'address'
        | 'neighborhood'
        | 'categoryLabel'
        | 'freeDelivery'
        | 'hours'
        | 'etaText'
      >
    >
  ) => void;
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
  masterUpdateTickerPhrases: (phrases: TickerPhrase[]) => void;
  masterToggleTickerEnabled: (enabled: boolean) => void;
  masterUpdateTickerInterval: (intervalMs: number) => void;
  publicBanners: HomeBanner[];
  publicBannersLoaded: boolean;
  refreshPublicBanners: () => Promise<void>;
  storeRotation: PublicRotationPayload | null;
  refreshStoreRotation: (city?: string) => Promise<PublicRotationPayload | null>;
  storeProducts: StoreProduct[];
  storeCategories: StoreProductCategoryItem[];
  storeProductsLoaded: boolean;
  getProductsForStoreLive: (
    storeId: string,
    options?: { includeOutOfStock?: boolean }
  ) => StoreProduct[];
  refreshStoreProducts: () => Promise<void>;
  createStoreProduct: (
    payload: UpsertStoreProductPayload
  ) => Promise<{ ok: boolean; product?: StoreProduct; error?: string }>;
  updateStoreProduct: (
    productId: string,
    payload: UpsertStoreProductPayload
  ) => Promise<{ ok: boolean; product?: StoreProduct; error?: string }>;
  patchStoreProduct: (
    productId: string,
    payload: PatchStoreProductPayload
  ) => Promise<{ ok: boolean; product?: StoreProduct; error?: string }>;
  deleteStoreProduct: (
    productId: string,
    storeId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  addStoreCategory: (
    storeId: string,
    name: string
  ) => Promise<{ ok: boolean; category?: StoreProductCategoryItem; error?: string }>;
  updateStoreCategory: (
    categoryId: string,
    storeId: string,
    name: string
  ) => Promise<{ ok: boolean; category?: StoreProductCategoryItem; error?: string }>;
  deleteStoreCategory: (
    categoryId: string,
    storeId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  masterAdminToken: string | null;
  masterSessionChecked: boolean;
  setMasterAdminToken: (token: string | null) => void;
  completeMasterAdminLogin: (token: string, email?: string) => void;
  operationalAdminToken: string | null;
  operationalAdmin: OperationalAdminRecord | null;
  completeOperationalAdminLogin: (
    token: string,
    admin: OperationalAdminRecord
  ) => void;
  storeOwnerToken: string | null;
  completeStoreOwnerLogin: (token: string, store: ManagedStoreRecord) => void;
  syncManagedStoresIntoState: (managedStores: ManagedStoreRecord[]) => void;
  syncServerOrdersIntoState: (serverOrders: Order[]) => void;
  syncServerTicketsIntoState: (serverTickets: SupportTicket[]) => void;
  refreshPublicStores: () => Promise<void>;
  completeDemoLogin: (
    role: 'cliente' | 'lojista' | 'admin',
    options?: {
      masterToken?: string;
      storeToken?: string;
      storeId?: string;
      email?: string;
    }
  ) => void;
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
  const [storeProducts, setStoreProducts] = useState<StoreProduct[]>([]);
  const [storeCategories, setStoreCategories] = useState<StoreProductCategoryItem[]>([]);
  const [storeProductsLoaded, setStoreProductsLoaded] = useState(false);
  // Bearer tokens mantidos exclusivamente em memória JS/React (nunca em localStorage/sessionStorage)
  const [masterAdminToken, setMasterAdminToken] = useState<string | null>(null);
  const [masterSessionChecked, setMasterSessionChecked] = useState(false);
  const [operationalAdminToken, setOperationalAdminToken] = useState<string | null>(null);
  const [operationalAdmin, setOperationalAdmin] = useState<OperationalAdminRecord | null>(null);
  const [storeOwnerToken, setStoreOwnerToken] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [guestAvatarUrl, setGuestAvatarUrl] = useState<string | undefined>(() => {
    try {
      const saved = localStorage.getItem('zunet_guest_avatar_v1');
      return saved && saved.startsWith('data:image/') ? saved : undefined;
    } catch {
      return undefined;
    }
  });

  const activeAuthToken = masterAdminToken || operationalAdminToken || storeOwnerToken;

  // Obtém o token de autenticação efetivo (sessão HMAC ativa ou Firebase ID Token)
  const getEffectiveAuthToken = useCallback(async (): Promise<string | null> => {
    if (activeAuthToken) return activeAuthToken;
    if (firebaseUser) {
      try {
        return await firebaseUser.getIdToken();
      } catch (err) {
        console.error('[KoraContext] Falha ao obter Firebase ID Token:', err);
        return null;
      }
    }
    return null;
  }, [activeAuthToken, firebaseUser]);

  const upsertFirebaseUserIntoState = useCallback(
    (
      fbUser: FirebaseUser,
      synced?: { displayName?: string; phone?: string; cityId?: string; role?: 'cliente' | 'lojista' | 'admin'; storeId?: string }
    ) => {
      const uid = fbUser.uid;
      const email = (fbUser.email ?? `${uid}@google.local`).trim().toLowerCase();
      const name = (synced?.displayName || fbUser.displayName || email.split('@')[0] || 'Cliente Kora').trim();
      const phone = (synced?.phone ?? fbUser.phoneNumber ?? '').trim();
      const chosenCityId = synced?.cityId || 'city-balsas-ma';

      setState((prev) => {
        const existingByUid = prev.users.find((u) => u.id === uid);
        const existingByEmail = prev.users.find((u) => u.email.toLowerCase() === email);
        const matched = existingByUid ?? existingByEmail;

        if (matched) {
          return {
            ...prev,
            currentUserId: matched.id,
            guestMode: false,
            selectedCityId: prev.selectedCityId ?? matched.cityId ?? chosenCityId,
            users: prev.users.map((u) =>
              u.id === matched.id
                ? {
                    ...u,
                    name: name || u.name,
                    phone: phone || u.phone,
                    cityId: u.cityId ?? chosenCityId,
                  }
                : u
            ),
          };
        }

        const newUser: UserAccount = {
          id: uid,
          role: synced?.role ?? 'cliente',
          name,
          email,
          phone,
          password: '',
          cityId: chosenCityId,
          storeId: synced?.storeId,
          favoriteStoreIds: [],
          addresses: [],
          paymentMethods: ['Pix (instantâneo)', 'Cartão na retirada/entrega'],
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          users: [...prev.users, newUser],
          currentUserId: newUser.id,
          guestMode: false,
          selectedCityId: chosenCityId,
        };
      });
    },
    []
  );

  // Firebase Auth listener + real-time profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseAuthReady(true);
      if (fbUser) {
        void syncUserProfileToFirestore(fbUser)
          .then((synced) => {
            upsertFirebaseUserIntoState(fbUser, synced);
          })
          .catch((err) => {
            console.warn('[KoraContext] Perfil sincronizado com fallback local:', err);
            upsertFirebaseUserIntoState(fbUser);
          });
      }
    });
    return () => unsub();
  }, [upsertFirebaseUserIntoState]);

  // Firestore real-time listeners (ativos após inicialização de auth, com mesclagem não-destrutiva)
  useEffect(() => {
    if (!firebaseAuthReady) return;
    const unsubStores = subscribeActiveStoresFromFirestore(
      (remoteStores) => {
        if (remoteStores.length === 0) return;
        setState((prev) => {
          const byId = new Map<string, Store>();
          for (const localStore of prev.stores) {
            byId.set(localStore.id, localStore);
          }
          for (const remote of remoteStores) {
            const existing = byId.get(remote.id);
            byId.set(
              remote.id,
              existing ? mergeStorePreservingDetails(existing, remote) : remote
            );
          }
          return { ...prev, stores: Array.from(byId.values()) };
        });
      },
      (err) => {
        console.warn('[KoraContext] Falha na escuta em tempo real de lojas (Firestore):', err);
      }
    );
    return () => unsubStores();
  }, [firebaseAuthReady]);

  useEffect(() => {
    if (!firebaseAuthReady || !firebaseUser) return;
    const unsubOrders = subscribeClientOrdersFromFirestore(
      firebaseUser.uid,
      (remoteOrders) => {
        if (remoteOrders.length === 0) return;
        setState((prev) => {
          const byId = new Map(prev.orders.map((o) => [o.id, o]));
          for (const remote of remoteOrders) {
            const existing = byId.get(remote.id);
            byId.set(
              remote.id,
              existing ? mergeOrderPreservingDetails(existing, remote) : remote
            );
          }
          return { ...prev, orders: Array.from(byId.values()) };
        });
      },
      (err) => {
        console.warn('[KoraContext] Falha na escuta em tempo real de pedidos (Firestore):', err);
      }
    );
    const unsubNotifs = subscribeUserNotificationsFromFirestore(
      firebaseUser.uid,
      (remoteNotifs) => {
        if (remoteNotifs.length === 0) return;
        setState((prev) => {
          const byId = new Map(prev.notifications.map((n) => [n.id, n]));
          for (const rn of remoteNotifs) {
            const existing = byId.get(rn.id);
            byId.set(rn.id, existing ? { ...existing, ...rn } : rn);
          }
          return { ...prev, notifications: Array.from(byId.values()) };
        });
      },
      (err) => {
        console.warn('[KoraContext] Falha na escuta em tempo real de notificações (Firestore):', err);
      }
    );
    return () => {
      unsubOrders();
      unsubNotifs();
    };
  }, [firebaseAuthReady, firebaseUser]);

  const hydrateStoreProducts = useCallback((list: StoreProduct[]): StoreProduct[] => {
    const seen = new Set<string>();
    const deduped: StoreProduct[] = [];
    for (const item of list) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      deduped.push({
        ...item,
        description: item.description || item.specs || '',
        specs: item.specs || item.description || '',
        stockQuantity:
          typeof item.stockQuantity === 'number'
            ? Math.max(0, item.stockQuantity)
            : item.inStock
            ? 1
            : 0,
        imageUrl: item.imageUrl || undefined,
      });
    }
    return deduped;
  }, []);

  const refreshStoreProducts = useCallback(async () => {
    try {
      const token = await getEffectiveAuthToken();
      const data = await fetchStoreProductsApi(undefined, true, token);
      if (Array.isArray(data.products)) {
        setStoreProducts(hydrateStoreProducts(data.products));
      }
      if (Array.isArray(data.categories)) {
        const seenCat = new Set<string>();
        setStoreCategories(
          data.categories.filter((c) => {
            if (!c?.id || seenCat.has(c.id)) return false;
            seenCat.add(c.id);
            return true;
          })
        );
      }
    } catch (err) {
      console.error('[KoraContext] Erro ao carregar produtos reais do servidor:', err);
    } finally {
      setStoreProductsLoaded(true);
    }
  }, [hydrateStoreProducts, getEffectiveAuthToken]);

  // Retorna exclusivamente produtos reais cadastrados (nunca injeta produtos fictícios como reais)
  const getProductsForStoreLive = useCallback(
    (storeId: string, options?: { includeOutOfStock?: boolean }): StoreProduct[] => {
      const includeOutOfStock = Boolean(options?.includeOutOfStock);
      return storeProducts.filter((p) => {
        if (p.storeId !== storeId) return false;
        if (includeOutOfStock) return true;
        return p.inStock && (p.stockQuantity ?? 1) > 0;
      });
    },
    [storeProducts]
  );

  const createStoreProduct = useCallback(
    async (payload: UpsertStoreProductPayload) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await createStoreProductApi(payload, token);
        setStoreProducts(hydrateStoreProducts(res.products));
        setStoreCategories(res.categories);
        if (firebaseUser && res.product) {
          void saveProductToFirestore(res.product, firebaseUser.uid).catch((syncErr) => {
            console.warn('[KoraContext] Produto salvo no backend; falha no espelhamento Firestore:', syncErr);
          });
        }
        return { ok: true, product: res.product };
      } catch (err) {
        console.error('[KoraContext] Falha ao cadastrar produto:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível cadastrar o produto.',
        };
      }
    },
    [hydrateStoreProducts, getEffectiveAuthToken, firebaseUser]
  );

  const updateStoreProduct = useCallback(
    async (productId: string, payload: UpsertStoreProductPayload) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await updateStoreProductApi(productId, payload, token);
        setStoreProducts(hydrateStoreProducts(res.products));
        setStoreCategories(res.categories);
        if (firebaseUser && res.product) {
          void saveProductToFirestore(res.product, firebaseUser.uid).catch((syncErr) => {
            console.warn('[KoraContext] Produto atualizado no backend; falha no espelhamento Firestore:', syncErr);
          });
        }
        return { ok: true, product: res.product };
      } catch (err) {
        console.error('[KoraContext] Falha ao atualizar produto:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível atualizar o produto.',
        };
      }
    },
    [hydrateStoreProducts, getEffectiveAuthToken, firebaseUser]
  );

  const patchStoreProduct = useCallback(
    async (productId: string, payload: PatchStoreProductPayload) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await patchStoreProductApi(productId, payload, token);
        setStoreProducts(hydrateStoreProducts(res.products));
        setStoreCategories(res.categories);
        if (firebaseUser && res.product) {
          void saveProductToFirestore(res.product, firebaseUser.uid).catch((syncErr) => {
            console.warn('[KoraContext] Produto ajustado no backend; falha no espelhamento Firestore:', syncErr);
          });
        }
        return { ok: true, product: res.product };
      } catch (err) {
        console.error('[KoraContext] Falha ao ajustar produto:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível atualizar o produto.',
        };
      }
    },
    [hydrateStoreProducts, getEffectiveAuthToken, firebaseUser]
  );

  const deleteStoreProduct = useCallback(
    async (productId: string, storeId: string) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await deleteStoreProductApi(productId, storeId, token);
        setStoreProducts(hydrateStoreProducts(res.products));
        setStoreCategories(res.categories);
        if (firebaseUser) {
          void deleteProductFromFirestore(storeId, productId).catch((syncErr) => {
            console.warn('[KoraContext] Produto excluído no backend; falha ao remover no Firestore:', syncErr);
          });
        }
        return { ok: true };
      } catch (err) {
        console.error('[KoraContext] Falha ao excluir produto:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível excluir o produto.',
        };
      }
    },
    [hydrateStoreProducts, getEffectiveAuthToken, firebaseUser]
  );

  const addStoreCategory = useCallback(
    async (storeId: string, name: string) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await createStoreCategoryApi(storeId, name, token);
        setStoreCategories(res.categories);
        if (firebaseUser && res.category) {
          void saveCategoryToFirestore(res.category, firebaseUser.uid).catch((syncErr) => {
            console.warn('[KoraContext] Categoria salva no backend; falha no espelhamento Firestore:', syncErr);
          });
        }
        return { ok: true, category: res.category };
      } catch (err) {
        console.error('[KoraContext] Falha ao criar categoria:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível criar a categoria.',
        };
      }
    },
    [getEffectiveAuthToken, firebaseUser]
  );

  const updateStoreCategory = useCallback(
    async (categoryId: string, storeId: string, name: string) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await updateStoreCategoryApi(categoryId, storeId, name, token);
        setStoreProducts(hydrateStoreProducts(res.products));
        setStoreCategories(res.categories);
        if (firebaseUser && res.category) {
          void saveCategoryToFirestore(res.category, firebaseUser.uid).catch((syncErr) => {
            console.warn('[KoraContext] Categoria atualizada no backend; falha no espelhamento Firestore:', syncErr);
          });
        }
        return { ok: true, category: res.category };
      } catch (err) {
        console.error('[KoraContext] Falha ao atualizar categoria:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível atualizar a categoria.',
        };
      }
    },
    [hydrateStoreProducts, getEffectiveAuthToken, firebaseUser]
  );

  const deleteStoreCategory = useCallback(
    async (categoryId: string, storeId: string) => {
      try {
        const token = await getEffectiveAuthToken();
        const res = await deleteStoreCategoryApi(categoryId, storeId, token);
        setStoreProducts(hydrateStoreProducts(res.products));
        setStoreCategories(res.categories);
        if (firebaseUser) {
          void deleteCategoryFromFirestore(storeId, categoryId).catch((syncErr) => {
            console.warn('[KoraContext] Categoria excluída no backend; falha ao remover no Firestore:', syncErr);
          });
        }
        return { ok: true };
      } catch (err) {
        console.error('[KoraContext] Falha ao excluir categoria:', err);
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Não foi possível excluir a categoria.',
        };
      }
    },
    [hydrateStoreProducts, getEffectiveAuthToken, firebaseUser]
  );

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

  const refreshPublicStores = useCallback(async () => {
    try {
      const res = await fetchPublicStoresApi();
      if (!Array.isArray(res.stores) || res.stores.length === 0) return;
      setState((prev) => {
        const byId = new Map(prev.stores.map((s) => [s.id, s]));
        for (const ms of res.stores) {
          const existing = byId.get(ms.id);
          const mappedStatus = (
            ['ativa', 'em_analise', 'pausada', 'recusada'].includes(ms.status)
              ? ms.status
              : 'ativa'
          ) as StoreStatus;
          if (existing) {
            byId.set(ms.id, {
              ...existing,
              name: ms.name || existing.name,
              initials: ms.name ? getInitials(ms.name) : existing.initials,
              ownerName: ms.ownerName || existing.ownerName,
              whatsapp: ms.whatsapp || existing.whatsapp,
              address: ms.address || existing.address,
              neighborhood: ms.neighborhood || existing.neighborhood,
              city: ms.city || existing.city,
              categoryLabel: ms.categoryLabel || existing.categoryLabel,
              logoUrl: ms.logoUrl !== undefined ? ms.logoUrl : existing.logoUrl,
              etaText: ms.etaText || existing.etaText,
              freeDelivery:
                typeof ms.freeDelivery === 'boolean' ? ms.freeDelivery : existing.freeDelivery,
              status: mappedStatus,
              verified: Boolean(ms.verified),
              isOpen:
                mappedStatus === 'ativa'
                  ? typeof ms.isOpen === 'boolean'
                    ? ms.isOpen
                    : existing.isOpen
                  : false,
              plan: (ms.plan as PlanId) || existing.plan,
            });
          } else {
            byId.set(ms.id, {
              id: ms.id,
              ownerId: `owner-${ms.id}`,
              ownerName: ms.ownerName || 'Responsável',
              name: ms.name,
              initials: getInitials(ms.name),
              logoUrl: ms.logoUrl || undefined,
              darkLogo: false,
              document: ms.document || '00.000.000/0001-00',
              whatsapp: ms.whatsapp || '',
              address: ms.address || 'Centro',
              neighborhood: ms.neighborhood || 'Centro',
              city: ms.city || 'Balsas - MA',
              categoryLabel: ms.categoryLabel || 'Smartphones e Assistência',
              offerings: ['Reparos', 'Smartphones'],
              status: mappedStatus,
              plan: (ms.plan as PlanId) || 'gratis',
              verified: Boolean(ms.verified),
              isOpen: mappedStatus === 'ativa' ? (ms.isOpen ?? true) : false,
              freeDelivery:
                typeof ms.freeDelivery === 'boolean' ? ms.freeDelivery : ms.plan !== 'gratis',
              distanceKm: 1.8,
              etaText: ms.etaText || '30–45 min',
              rating: null,
              reviewCount: 0,
              hours: {
                weekdaysStart: '08:00',
                weekdaysEnd: '18:00',
                saturdayStart: '08:00',
                saturdayEnd: '12:00',
              },
              createdAt: ms.createdAt || new Date().toISOString(),
            });
          }
        }
        return {
          ...prev,
          stores: Array.from(byId.values()),
        };
      });
    } catch {
      // Keep local stores on transient network error
    }
  }, []);

  useEffect(() => {
    void refreshPublicBanners();
    void refreshStoreRotation();
    void refreshStoreProducts();
    void refreshPublicStores();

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
        void refreshStoreProducts();
        void refreshPublicStores();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshPublicBanners, refreshStoreRotation, refreshStoreProducts, refreshPublicStores]);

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
      // Nunca persistir senhas em texto plano no localStorage do navegador
      const sanitizedState: KoraState = {
        ...state,
        users: state.users.map((u) => ({ ...u, password: '' })),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizedState));
    } catch {
      // ignore storage quota issues
    }
  }, [state]);

  useEffect(() => {
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        const parsed = JSON.parse(e.newValue) as Partial<KoraState>;
        if (!parsed || typeof parsed !== 'object') return;
        setState((prev) => {
          const mergeById = <T extends { id: string }>(current: T[], incoming?: T[]): T[] => {
            if (!Array.isArray(incoming)) return current;
            const map = new Map(current.map((item) => [item.id, item]));
            for (const item of incoming) {
              if (item && item.id) {
                const existing = map.get(item.id);
                map.set(item.id, existing ? { ...existing, ...item } : item);
              }
            }
            return Array.from(map.values());
          };

          const mergedOrders = mergeById(prev.orders, parsed.orders).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          const mergedTickets = mergeById(prev.tickets, parsed.tickets).sort((a, b) =>
            (b.createdAt || '').localeCompare(a.createdAt || '')
          );
          const mergedStores = mergeById(prev.stores, parsed.stores);
          const mergedNotifications = mergeById(prev.notifications, parsed.notifications).sort(
            (a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')
          );

          return {
            ...prev,
            stores: mergedStores,
            orders: mergedOrders,
            tickets: mergedTickets,
            notifications: mergedNotifications,
            tickerPhrases: Array.isArray(parsed.tickerPhrases)
              ? parsed.tickerPhrases
              : prev.tickerPhrases,
            tickerEnabled:
              typeof parsed.tickerEnabled === 'boolean'
                ? parsed.tickerEnabled
                : prev.tickerEnabled,
            tickerIntervalMs:
              typeof parsed.tickerIntervalMs === 'number' && parsed.tickerIntervalMs >= 1000
                ? parsed.tickerIntervalMs
                : prev.tickerIntervalMs,
          };
        });
      } catch {
        // ignore invalid storage payload
      }
    };
    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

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

  const completeOperationalAdminLogin = useCallback(
    (token: string, admin: OperationalAdminRecord) => {
      setMasterAdminToken(null);
      setStoreOwnerToken(null);
      setOperationalAdminToken(token);
      setOperationalAdmin(admin);
      setState((prev) => ({
        ...prev,
        currentUserId: null,
        guestMode: false,
      }));
    },
    []
  );

  const syncManagedStoresIntoState = useCallback(
    (managedStores: ManagedStoreRecord[]) => {
      if (!Array.isArray(managedStores) || managedStores.length === 0) return;
      setState((prev) => {
        const byId = new Map(prev.stores.map((s) => [s.id, s]));
        for (const ms of managedStores) {
          const existing = byId.get(ms.id);
          const mappedStatus = (
            ['ativa', 'em_analise', 'pausada', 'recusada'].includes(ms.status)
              ? ms.status
              : 'em_analise'
          ) as StoreStatus;
          if (existing) {
            byId.set(ms.id, {
              ...existing,
              name: ms.name || existing.name,
              ownerName: ms.ownerName || existing.ownerName,
              status: mappedStatus,
              verified: Boolean(ms.verified),
              isOpen: mappedStatus === 'ativa' ? existing.isOpen : false,
              plan: (ms.plan as PlanId) || existing.plan,
            });
          } else {
            byId.set(ms.id, {
              id: ms.id,
              ownerId: `owner-${ms.id}`,
              ownerName: ms.ownerName || 'Responsável',
              name: ms.name,
              initials: getInitials(ms.name),
              darkLogo: false,
              document: ms.document || '00.000.000/0001-00',
              whatsapp: ms.whatsapp || '',
              address: ms.address || 'Centro',
              neighborhood: ms.neighborhood || 'Centro',
              city: ms.city || 'Balsas - MA',
              categoryLabel: ms.categoryLabel || 'Smartphones e Assistência',
              offerings: ['Reparos', 'Smartphones'],
              status: mappedStatus,
              plan: (ms.plan as PlanId) || 'gratis',
              verified: Boolean(ms.verified),
              isOpen: mappedStatus === 'ativa',
              freeDelivery: ms.plan !== 'gratis',
              distanceKm: 1.8,
              etaText: '30–45 min',
              rating: null,
              reviewCount: 0,
              hours: {
                weekdaysStart: '08:00',
                weekdaysEnd: '18:00',
                saturdayStart: '08:00',
                saturdayEnd: '12:00',
              },
              createdAt: ms.createdAt || new Date().toISOString(),
            });
          }
        }
        return {
          ...prev,
          stores: Array.from(byId.values()),
        };
      });
    },
    []
  );

  const syncServerOrdersIntoState = useCallback((serverOrders: Order[]) => {
    if (!Array.isArray(serverOrders)) return;
    setState((prev) => {
      const byId = new Map(prev.orders.map((o) => [o.id, o]));
      for (const remote of serverOrders) {
        if (!remote || !remote.id) continue;
        const existing = byId.get(remote.id);
        byId.set(
          remote.id,
          existing
            ? {
                ...existing,
                ...remote,
                pin: remote.pin ?? existing.pin,
                pin_expira_em: remote.pin_expira_em ?? existing.pin_expira_em,
                cliente_id: remote.cliente_id ?? existing.cliente_id,
                reviewed: existing.reviewed || remote.reviewed,
              }
            : remote
        );
      }
      const nextOrders = Array.from(byId.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      return { ...prev, orders: nextOrders };
    });
  }, []);

  const syncServerTicketsIntoState = useCallback((serverTickets: SupportTicket[]) => {
    if (!Array.isArray(serverTickets)) return;
    setState((prev) => {
      const byId = new Map(prev.tickets.map((t) => [t.id, t]));
      for (const remote of serverTickets) {
        if (!remote || !remote.id) continue;
        const existing = byId.get(remote.id);
        byId.set(remote.id, existing ? { ...existing, ...remote } : remote);
      }
      const nextTickets = Array.from(byId.values()).sort((a, b) =>
        (b.createdAt || '').localeCompare(a.createdAt || '')
      );
      return { ...prev, tickets: nextTickets };
    });
  }, []);

  const completeStoreOwnerLogin = useCallback(
    (token: string, store: ManagedStoreRecord) => {
      setMasterAdminToken(null);
      setOperationalAdminToken(null);
      setOperationalAdmin(null);
      setStoreOwnerToken(token);
      syncManagedStoresIntoState([store]);
      const userId = `owner-${store.id}`;
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const nextCityId = prev.selectedCityId ?? 'city-balsas-ma';
        const existing = prev.users.find((u) => u.id === userId);
        const ownerAccount: UserAccount = existing
          ? {
              ...existing,
              role: 'lojista',
              name: store.ownerName || existing.name,
              email: store.ownerEmail || existing.email,
              storeId: store.id,
              cityId: nextCityId,
            }
          : {
              id: userId,
              role: 'lojista',
              name: store.ownerName || store.name,
              email: store.ownerEmail,
              phone: store.whatsapp || '',
              password: '',
              storeId: store.id,
              cityId: nextCityId,
              createdAt: nowIso,
            };
        return {
          ...prev,
          currentUserId: userId,
          guestMode: false,
          selectedCityId: nextCityId,
          users: existing
            ? prev.users.map((u) => (u.id === userId ? ownerAccount : u))
            : [...prev.users, ownerAccount],
        };
      });
    },
    [syncManagedStoresIntoState]
  );

  const completeDemoLogin = useCallback(
    (
      role: 'cliente' | 'lojista' | 'admin',
      options?: {
        masterToken?: string;
        storeToken?: string;
        storeId?: string;
        email?: string;
      }
    ) => {
      setOperationalAdminToken(null);
      setOperationalAdmin(null);
      if (role === 'admin') {
        setStoreOwnerToken(null);
        if (options?.masterToken) {
          completeMasterAdminLogin(options.masterToken, options.email);
        }
        return;
      }

      const nowIso = new Date().toISOString();

      if (role === 'lojista') {
        setMasterAdminToken(null);
        setStoreOwnerToken(options?.storeToken ?? null);
        setState((prev) => {
          const preferredId = options?.storeId || 'demo-store-1';
          const targetStore =
            prev.stores.find((s) => s.id === preferredId) ??
            prev.stores.find((s) => s.status === 'ativa') ??
            prev.stores[0];
          const storeId = targetStore?.id ?? preferredId;
          const userId = 'demo-owner-1';
          const nextCityId = prev.selectedCityId ?? 'city-balsas-ma';
          const existing = prev.users.find((u) => u.id === userId);
          const demoOwner: UserAccount = existing
            ? {
                ...existing,
                role: 'lojista',
                storeId,
                cityId: nextCityId,
              }
            : {
                id: userId,
                role: 'lojista',
                name: targetStore?.ownerName || 'Rafael Mendes',
                email: 'loja.demo@zunet.com.br',
                phone: targetStore?.whatsapp || '(99) 98412-3301',
                password: '',
                storeId,
                cityId: nextCityId,
                createdAt: nowIso,
              };

          return {
            ...prev,
            currentUserId: userId,
            guestMode: false,
            selectedCityId: nextCityId,
            users: existing
              ? prev.users.map((u) => (u.id === userId ? demoOwner : u))
              : [...prev.users, demoOwner],
          };
        });
        return;
      }

      setMasterAdminToken(null);
      setStoreOwnerToken(null);

      setState((prev) => {
        const userId = 'demo-cliente-1';
        const nextCityId = prev.selectedCityId ?? 'city-balsas-ma';
        const existing = prev.users.find((u) => u.id === userId);
        const demoClient: UserAccount = existing
          ? {
              ...existing,
              role: 'cliente',
              cityId: nextCityId,
            }
          : {
              id: userId,
              role: 'cliente',
              name: 'Ana Souza',
              email: 'cliente.demo@zunet.com.br',
              phone: '(99) 99123-4567',
              neighborhood: 'Centro',
              password: '',
              cityId: nextCityId,
              favoriteStoreIds: ['demo-store-1'],
              addresses: [
                {
                  id: 'addr-demo-1',
                  label: 'Casa',
                  street: 'Rua Coelho Neto, 345',
                  neighborhood: 'Centro',
                  city: 'Balsas - MA',
                  isDefault: true,
                },
              ],
              createdAt: nowIso,
            };

        return {
          ...prev,
          currentUserId: userId,
          guestMode: false,
          selectedCityId: nextCityId,
          users: existing
            ? prev.users.map((u) => (u.id === userId ? demoClient : u))
            : [...prev.users, demoClient],
        };
      });
    },
    [completeMasterAdminLogin]
  );

  const loginWithGoogle = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const fbUser = result.user;
      try {
        const synced = await syncUserProfileToFirestore(fbUser, {
          cityId: state.selectedCityId ?? 'city-balsas-ma',
        });
        upsertFirebaseUserIntoState(fbUser, synced);
      } catch {
        upsertFirebaseUserIntoState(fbUser);
      }
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false, error: 'Login com Google cancelado.' };
      }
      if (code === 'auth/popup-blocked') {
        return {
          ok: false,
          error: 'Pop-up bloqueado pelo navegador. Libere pop-ups para entrar com Google.',
        };
      }
      if (code === 'auth/unauthorized-domain') {
        const currentHost =
          typeof window !== 'undefined' && window.location?.hostname
            ? window.location.hostname
            : 'este domínio';
        return {
          ok: false,
          error: `Domínio não autorizado no Firebase Auth (${currentHost}). Autorize este domínio no Firebase Console ou entre com e-mail e senha.`,
        };
      }
      if (code === 'auth/network-request-failed') {
        return {
          ok: false,
          error: 'Sem conexão com o serviço do Google. Verifique sua internet e tente novamente.',
        };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Não foi possível entrar com o Google.',
      };
    }
  }, [state.selectedCityId, upsertFirebaseUserIntoState]);

  const logout = () => {
    setMasterAdminToken(null);
    setOperationalAdminToken(null);
    setOperationalAdmin(null);
    setStoreOwnerToken(null);
    void logoutMasterAdmin();
    void signOut(auth).catch(() => {
      // ignore firebase signout error
    });
    setState((prev) => ({ ...prev, currentUserId: null, guestMode: false }));
  };

  const completeClientLogin = useCallback((account: ClientAccountRecord) => {
    setMasterAdminToken(null);
    setOperationalAdminToken(null);
    setOperationalAdmin(null);
    setStoreOwnerToken(null);
    const normalizedEmail = account.email.trim().toLowerCase();
    setState((prev) => {
      const chosenCityId = account.cityId || prev.selectedCityId || 'city-balsas-ma';
      const existing = prev.users.find(
        (u) =>
          u.id === account.id ||
          (u.role === 'cliente' && u.email.toLowerCase() === normalizedEmail)
      );
      const syncedUser: UserAccount = existing
        ? {
            ...existing,
            id: account.id,
            role: 'cliente',
            name: account.name || existing.name,
            email: normalizedEmail,
            phone: account.phone || existing.phone,
            neighborhood: account.neighborhood || existing.neighborhood,
            password: '',
            cityId: chosenCityId,
          }
        : {
            id: account.id,
            role: 'cliente',
            name: account.name,
            email: normalizedEmail,
            phone: account.phone || '',
            neighborhood: account.neighborhood || undefined,
            password: '',
            cityId: chosenCityId,
            favoriteStoreIds: [],
            addresses: [],
            paymentMethods: ['Pix (instantâneo)', 'Cartão na retirada/entrega'],
            createdAt: account.createdAt || new Date().toISOString(),
          };
      const remainingUsers = prev.users.filter(
        (u) =>
          u.id !== account.id &&
          !(u.role === 'cliente' && u.email.toLowerCase() === normalizedEmail)
      );
      return {
        ...prev,
        users: [...remainingUsers, syncedUser],
        currentUserId: syncedUser.id,
        guestMode: false,
        selectedCityId: chosenCityId,
        selectedNeighborhood: account.neighborhood || prev.selectedNeighborhood,
      };
    });
  }, []);

  // Cadastro automático de clientes em Balsas - MA com persistência segura no servidor (scrypt).
  const registerClient = async (input: {
    name: string;
    email: string;
    phone: string;
    cpf?: string;
    neighborhood?: string;
    password: string;
  }): Promise<{ ok: boolean; error?: string }> => {
    const normalized = input.email.trim().toLowerCase();
    const balsasCity = state.cities.find((c) => c.id === 'city-balsas-ma' && c.available);
    const chosenCityId = balsasCity?.id ?? state.selectedCityId ?? 'city-balsas-ma';
    const trimmedNeighborhood = input.neighborhood?.trim() ?? '';

    try {
      const res = await registerClientApi({
        name: input.name.trim(),
        email: normalized,
        phone: input.phone.trim(),
        neighborhood: trimmedNeighborhood,
        cityId: chosenCityId,
        password: input.password,
      });
      completeClientLogin(res.user);
      setState((prev) => ({ ...prev, cart: [] }));
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Não foi possível criar a conta. Tente novamente.',
      };
    }
  };

  const registerStore = (input: RegisterStoreInput) => {
    const normalized = input.email.trim().toLowerCase();
    const existingWithPassword = state.users.find(
      (u) => u.email.toLowerCase() === normalized && Boolean(u.password)
    );
    if (existingWithPassword) {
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
      hours: input.hours ?? {
        weekdaysStart: '08:00',
        weekdaysEnd: '18:00',
        saturdayStart: '08:00',
        saturdayEnd: '12:00',
      },
      ...(input.documents ? { documents: input.documents } : {}),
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
      guestMode: false,
    }));

    // Persiste a nova loja imediatamente no backend SQLite para chegar em ADMIN, MASTER e LOJA
    void registerStoreOwnerApi({
      storeId,
      storeName: newStore.name,
      ownerName: newStore.ownerName,
      email: normalized,
      password: input.password,
      document: newStore.document,
      whatsapp: newStore.whatsapp,
      address: newStore.address,
      neighborhood: newStore.neighborhood,
      city: newStore.city,
      categoryLabel: newStore.categoryLabel,
      plan: newStore.plan,
    })
      .then((res) => {
        if (res?.ok && res.token) {
          setStoreOwnerToken(res.token);
        }
        if (res?.store) {
          syncManagedStoresIntoState([res.store]);
        }
      })
      .catch((err) => {
        console.error('[KoraContext] Erro ao registrar loja no backend:', err);
      });

    if (firebaseUser) {
      void saveStoreToFirestore(newStore, firebaseUser.uid).catch((err) => {
        console.error('[KoraContext] Erro ao persistir loja no Firestore:', err);
      });
    }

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

  const clientAvatarUrl = currentUser
    ? currentUser.avatarUrl || firebaseUser?.photoURL || undefined
    : guestAvatarUrl;

  const updateClientAvatar = (avatarUrl?: string) => {
    const safeUrl =
      avatarUrl && (avatarUrl.startsWith('data:image/') || avatarUrl.startsWith('https://'))
        ? avatarUrl
        : undefined;
    if (currentUser) {
      setState((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === currentUser.id ? { ...u, avatarUrl: safeUrl } : u
        ),
      }));
      return;
    }
    setGuestAvatarUrl(safeUrl);
    try {
      if (safeUrl) {
        localStorage.setItem('zunet_guest_avatar_v1', safeUrl);
      } else {
        localStorage.removeItem('zunet_guest_avatar_v1');
      }
    } catch {
      // Ignore storage quota errors
    }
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
    if (firebaseUser) {
      void syncUserProfileToFirestore(firebaseUser, {
        displayName: patch.name.trim(),
        phone: patch.phone.trim(),
        cityId: state.selectedCityId ?? 'city-balsas-ma',
      }).catch(() => {
        // Error already logged in structured JSON format by handleFirestoreError
      });
    }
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
    if (state.cart.length === 0) return [];
    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();
    const maxCode = state.orders.reduce(
      (max, ord) => Math.max(max, Number(ord.code) || 0),
      4040
    );
    const fee = Math.max(0, input.deliveryFee ?? 0);
    const discount = Math.max(0, input.discountAmount ?? 0);
    const resolvedClientId = currentUser?.id ?? 'guest';
    const resolvedClientName = currentUser?.name ?? 'Cliente visitante';
    const resolvedClientPhone = currentUser?.phone ?? '';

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
        clientId: resolvedClientId,
        clientName: resolvedClientName,
        clientPhone: resolvedClientPhone,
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

    const newNotifications: NotificationItem[] = createdOrders.flatMap((ord, idx) => {
      const targetStore = state.stores.find((s) => s.id === ord.storeId);
      const clientNotif: NotificationItem = {
        id: `not-${Date.now()}-${idx}`,
        userId: resolvedClientId,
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
      };
      if (targetStore?.ownerId && targetStore.ownerId !== resolvedClientId) {
        const storeNotif: NotificationItem = {
          ...clientNotif,
          id: `not-store-${Date.now()}-${idx}`,
          userId: targetStore.ownerId,
          title: `Novo pedido #${ord.code}`,
          body: `${ord.clientName} solicitou ${ord.serviceName} (${ord.deviceModel}).`,
        };
        return [clientNotif, storeNotif];
      }
      return [clientNotif];
    });

    setState((prev) => ({
      ...prev,
      orders: [...createdOrders, ...prev.orders],
      notifications: [...newNotifications, ...prev.notifications],
      cart: [],
    }));

    // Persiste todos os pedidos no backend SQLite para entrega imediata aos painéis LOJA, ADMIN e MASTER
    for (const ord of createdOrders) {
      void createOrderApi(ord).catch((err) => {
        console.error('[KoraContext] Erro ao persistir pedido no backend:', err);
      });
    }

    if (firebaseUser) {
      for (const ord of createdOrders) {
        const targetStore = state.stores.find((s) => s.id === ord.storeId);
        void saveOrderToFirestore(ord, firebaseUser.uid, targetStore?.ownerId ?? firebaseUser.uid).catch(
          (err) => {
            console.error('[KoraContext] Erro ao persistir pedido no Firestore:', err);
          }
        );
      }
    }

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
    const store = state.stores.find((s) => s.id === input.storeId);
    if (!store) return null;

    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();
    const maxCode = state.orders.reduce(
      (max, ord) => Math.max(max, Number(ord.code) || 0),
      4040
    );
    const code = String(maxCode + 1);
    const total =
      typeof input.estimatedTotal === 'number' &&
      !Number.isNaN(input.estimatedTotal) &&
      input.estimatedTotal > 0
        ? input.estimatedTotal
        : 0;
    const resolvedClientId = currentUser?.id ?? 'guest';
    const resolvedClientName = currentUser?.name ?? 'Cliente visitante';
    const resolvedClientPhone = currentUser?.phone ?? '';

    const newOrder: Order = {
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code,
      clientId: resolvedClientId,
      clientName: resolvedClientName,
      clientPhone: resolvedClientPhone,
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
      id: `not-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      userId: resolvedClientId,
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

    const notificationsToAdd: NotificationItem[] = [newNotification];
    if (store.ownerId && store.ownerId !== resolvedClientId) {
      notificationsToAdd.push({
        ...newNotification,
        id: `not-store-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        userId: store.ownerId,
        title: `Novo orçamento #${code}`,
        body: `${resolvedClientName} pediu orçamento para ${newOrder.deviceModel} (${newOrder.serviceName}).`,
      });
    }

    setState((prev) => ({
      ...prev,
      orders: [newOrder, ...prev.orders],
      notifications: [...notificationsToAdd, ...prev.notifications],
    }));

    // Persiste o orçamento no backend SQLite para entrega imediata aos painéis LOJA, ADMIN e MASTER
    void createOrderApi(newOrder).catch((err) => {
      console.error('[KoraContext] Erro ao persistir orçamento no backend:', err);
    });

    if (firebaseUser) {
      void saveOrderToFirestore(newOrder, firebaseUser.uid, store.ownerId || firebaseUser.uid).catch(
        (err) => {
          console.error('[KoraContext] Erro ao persistir orçamento no Firestore:', err);
        }
      );
    }

    return newOrder;
  };

  const generateUniqueLocalPin = (excludeOrderId?: string): string => {
    const usedPins = new Set(
      state.orders
        .filter((o) => o.id !== excludeOrderId && o.pin)
        .map((o) => o.pin as string)
    );
    for (let i = 0; i < 80; i++) {
      const candidate = String(Math.floor(Math.random() * 10000)).padStart(4, '0');
      if (!usedPins.has(candidate)) return candidate;
    }
    return String(1000 + Math.floor(Math.random() * 9000));
  };

  const ensureOrderPin = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Pedido não encontrado.' };
    if (order.status === 'entregue' || order.status === 'cancelado') {
      return { ok: false, error: 'PIN indisponível para pedidos finalizados.' };
    }

    const store = state.stores.find((s) => s.id === order.storeId);
    const pin = order.pin && /^\d{4}$/.test(order.pin) ? order.pin : generateUniqueLocalPin(order.id);
    const updatedOrder: Order = {
      ...order,
      pin,
      pin_expira_em: order.pin_expira_em ?? null,
    };

    if (order.pin !== pin) {
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
      }));
    }

    void syncOrderTrackingToServer({
      order: updatedOrder,
      storeWhatsapp: store?.whatsapp ?? '',
      authToken: activeAuthToken,
    }).then((res) => {
      if (res.ok && res.pin && res.pin !== pin) {
        setState((prev) => ({
          ...prev,
          orders: prev.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  pin: res.pin,
                  pin_expira_em: res.pin_expira_em ?? o.pin_expira_em ?? null,
                  cliente_id: res.cliente_id ?? o.cliente_id,
                }
              : o
          ),
        }));
      }
    });

    if (firebaseUser) {
      void updateOrderTrackingInFirestore(orderId, {
        pin,
        pin_expira_em: updatedOrder.pin_expira_em ?? null,
        cliente_id: updatedOrder.cliente_id,
      }).catch(() => {});
    }

    const trackingUrl = buildOrderTrackingUrl(order.code);
    const whatsappMessage = buildInitialOrderWhatsAppMessage({
      clientName: order.clientName,
      storeName: store?.name || order.storeName,
      trackingUrl,
      pin,
      orderCode: order.code,
      deviceModel: order.deviceModel,
      status: order.status,
      storeNeighborhood: store?.neighborhood,
      storeCity: store?.city,
    });
    const whatsappUrl = buildWhatsAppLinkWithOptionalPhone(order.clientPhone, whatsappMessage);

    return {
      ok: true,
      pin,
      trackingUrl,
      whatsappMessage,
      whatsappUrl,
    };
  };

  const syncLinkedClientToOrder = (params: {
    orderId: string;
    clienteId: string;
    whatsapp: string;
    clientName: string;
    storeId: string;
  }) => {
    const cleanWhatsapp = params.whatsapp.replace(/\D/g, '');
    const nowIso = new Date().toISOString();
    setState((prev) => {
      const existingUser = prev.users.find(
        (u) =>
          u.id === params.clienteId ||
          (u.role === 'cliente' && u.phone.replace(/\D/g, '') === cleanWhatsapp && cleanWhatsapp.length >= 10)
      );
      const resolvedClientId = existingUser ? existingUser.id : params.clienteId;
      const nextUsers = existingUser
        ? prev.users.map((u) =>
            u.id === existingUser.id
              ? { ...u, phone: cleanWhatsapp || u.phone, storeId: u.storeId || params.storeId }
              : u
          )
        : [
            ...prev.users,
            {
              id: resolvedClientId,
              role: 'cliente' as const,
              name: params.clientName || 'Cliente',
              email: `${cleanWhatsapp || resolvedClientId}@whatsapp.zunet.local`,
              phone: cleanWhatsapp,
              password: '',
              storeId: params.storeId,
              createdAt: nowIso,
            },
          ];

      return {
        ...prev,
        users: nextUsers,
        orders: prev.orders.map((o) =>
          o.id === params.orderId
            ? {
                ...o,
                cliente_id: resolvedClientId,
                clientPhone: cleanWhatsapp || o.clientPhone,
                pinFailedAttempts: 0,
              }
            : o
        ),
      };
    });

    if (firebaseUser) {
      void updateOrderTrackingInFirestore(params.orderId, {
        cliente_id: params.clienteId,
      }).catch(() => {});
    }
  };

  const verifyOrderPinLocal = (orderCode: string, pin: string, whatsapp: string) => {
    const cleanCode = cleanOrderCode(orderCode).toLowerCase();
    const cleanPin = pin.replace(/\D/g, '');
    const cleanWhatsapp = whatsapp.replace(/\D/g, '');

    if (!/^\d{4}$/.test(cleanPin)) {
      return { ok: false, error: 'Informe os 4 dígitos do PIN enviado pela loja.' };
    }
    if (cleanWhatsapp.length < 10 || cleanWhatsapp.length > 13) {
      return {
        ok: false,
        error: 'Informe um número de WhatsApp válido com DDD para receber avisos.',
      };
    }

    const order = state.orders.find((o) => cleanOrderCode(o.code).toLowerCase() === cleanCode);
    if (!order) {
      return { ok: false, error: 'Pedido não encontrado. Verifique o link enviado pela loja.' };
    }

    const isExpired =
      order.status === 'entregue' ||
      order.status === 'cancelado' ||
      Boolean(order.pin_expira_em && Date.parse(order.pin_expira_em) <= Date.now());
    if (isExpired) {
      return {
        ok: false,
        expired: true,
        error: 'Este PIN expirou porque o pedido já foi entregue.',
      };
    }

    const currentAttempts = order.pinFailedAttempts ?? 0;
    if (currentAttempts >= PIN_MAX_ATTEMPTS) {
      return {
        ok: false,
        locked: true,
        remainingAttempts: 0,
        error: 'PIN bloqueado após 5 tentativas incorretas. Fale com a loja para continuar.',
      };
    }

    if (!order.pin || order.pin !== cleanPin) {
      const nextAttempts = currentAttempts + 1;
      const remaining = Math.max(0, PIN_MAX_ATTEMPTS - nextAttempts);
      setState((prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === order.id ? { ...o, pinFailedAttempts: nextAttempts } : o
        ),
      }));
      if (nextAttempts >= PIN_MAX_ATTEMPTS) {
        return {
          ok: false,
          locked: true,
          remainingAttempts: 0,
          error: 'PIN bloqueado após 5 tentativas incorretas. Fale com a loja para obter ajuda.',
        };
      }
      return {
        ok: false,
        locked: false,
        remainingAttempts: remaining,
        error: `PIN incorreto. Você ainda tem ${remaining} ${remaining === 1 ? 'tentativa' : 'tentativas'}.`,
      };
    }

    const existingUser = state.users.find(
      (u) => u.role === 'cliente' && u.phone.replace(/\D/g, '') === cleanWhatsapp
    );
    const clienteId = existingUser?.id ?? `cli-${Date.now()}`;

    syncLinkedClientToOrder({
      orderId: order.id,
      clienteId,
      whatsapp: cleanWhatsapp,
      clientName: order.clientName,
      storeId: order.storeId,
    });

    const updatedOrder: Order = {
      ...order,
      cliente_id: clienteId,
      clientPhone: cleanWhatsapp,
      pinFailedAttempts: 0,
    };

    return {
      ok: true,
      order: updatedOrder,
      cliente_id: clienteId,
    };
  };

  const advanceOrderStatus = (
    orderId: string,
    nextStatus: OrderStatus
  ): {
    ok: boolean;
    error?: string;
    whatsappUrl?: string;
    whatsappMessage?: string;
    clientPhone?: string;
  } => {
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
    const store = state.stores.find((s) => s.id === order.storeId);
    const resolvedPin =
      order.pin && /^\d{4}$/.test(order.pin) ? order.pin : generateUniqueLocalPin(order.id);
    const resolvedPinExpiraEm =
      nextStatus === 'entregue' || nextStatus === 'cancelado'
        ? nowIso
        : order.pin_expira_em ?? null;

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
      pickupPin: resolvedPin,
      createdAt: nowIso,
    };

    const updatedOrder: Order = {
      ...order,
      status: nextStatus,
      pin: resolvedPin,
      pin_expira_em: resolvedPinExpiraEm,
      statusHistory: [
        ...order.statusHistory,
        { status: nextStatus, timestamp: nowTime },
      ],
    };

    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
      notifications: [newNotif, ...prev.notifications],
    }));

    const trackingUrl = buildOrderTrackingUrl(order.code);
    const whatsappMessage = buildStageChangeWhatsAppMessage({
      clientName: order.clientName,
      storeName: store?.name || order.storeName,
      orderCode: order.code,
      deviceModel: order.deviceModel,
      nextStatus,
      trackingUrl,
      pin: nextStatus === 'entregue' || nextStatus === 'cancelado' ? undefined : resolvedPin,
      storeNeighborhood: store?.neighborhood,
      storeCity: store?.city,
    });
    const whatsappUrl = buildWhatsAppLinkWithOptionalPhone(order.clientPhone, whatsappMessage);

    void getEffectiveAuthToken().then((token) => {
      if (token) {
        void updateStoreOrderApi(token, order.storeId, order.id, {
          status: nextStatus,
          statusHistory: updatedOrder.statusHistory,
        }).catch((err) => {
          console.error('[KoraContext] Erro ao atualizar status do pedido no backend:', err);
        });
      }

      void syncOrderTrackingToServer({
        order: updatedOrder,
        storeWhatsapp: store?.whatsapp ?? '',
        authToken: token,
      }).then(() =>
        logStageWhatsAppDispatch({
          orderCode: order.code,
          stage: nextStatus,
          phone: order.clientPhone,
          message: whatsappMessage,
          authToken: token,
        })
      );
    });

    if (firebaseUser) {
      void updateOrderStatusInFirestore(
        orderId,
        nextStatus,
        order.internalNotes,
        resolvedPinExpiraEm
      ).catch((err) => {
        console.error('[KoraContext] Erro ao atualizar status do pedido no Firestore:', err);
      });
    }

    return {
      ok: true,
      whatsappUrl,
      whatsappMessage,
      clientPhone: order.clientPhone,
    };
  };

  const confirmOrderDelivered = (orderId: string) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order || order.status === 'entregue' || order.status === 'cancelado') return;
    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();
    const store = state.stores.find((s) => s.id === order.storeId);
    const updatedOrder: Order = {
      ...order,
      status: 'entregue',
      pin_expira_em: nowIso,
      estimatedDeliveryLabel: 'Recebimento confirmado',
      statusHistory: [
        ...order.statusHistory,
        { status: 'entregue', timestamp: nowTime, note: 'Confirmado pelo cliente' },
      ],
    };
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    }));
    void syncOrderTrackingToServer({
      order: updatedOrder,
      storeWhatsapp: store?.whatsapp ?? '',
      authToken: activeAuthToken,
    });
    if (firebaseUser) {
      void updateOrderStatusInFirestore(orderId, 'entregue', order.internalNotes, nowIso).catch(
        () => {}
      );
    }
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
    void getEffectiveAuthToken().then((token) => {
      if (token) {
        void updateStoreOrderApi(token, order.storeId, order.id, {
          total: newTotal,
          estimatedDeliveryLabel: estimatedDeliveryLabel || order.estimatedDeliveryLabel,
          quoteNote,
        }).catch((err) => {
          console.error('[KoraContext] Erro ao enviar orçamento no backend:', err);
        });
      }
    });
  };

  const updateOrderInternalNotes = (orderId: string, notes: string) => {
    const targetOrder = state.orders.find((o) => o.id === orderId);
    setState((prev) => ({
      ...prev,
      orders: prev.orders.map((o) =>
        o.id === orderId ? { ...o, internalNotes: notes } : o
      ),
    }));
    if (targetOrder) {
      void getEffectiveAuthToken().then((token) => {
        if (token) {
          void updateStoreOrderApi(token, targetOrder.storeId, targetOrder.id, {
            internalNotes: notes,
          }).catch((err) => {
            console.error('[KoraContext] Erro ao salvar notas internas do pedido:', err);
          });
        }
      });
    }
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

    if (firebaseUser) {
      void saveReviewToFirestore(newReview, firebaseUser.uid).catch((err) => {
        console.error('[KoraContext] Erro ao persistir avaliação no Firestore:', err);
      });
    }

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
    if (firebaseUser) {
      void saveServiceToFirestore(newSrv, firebaseUser.uid).catch((err) => {
        console.error('[KoraContext] Erro ao persistir serviço no Firestore:', err);
      });
    }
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
    if (masterAdminToken) {
      void updateMasterStoreStatusApi(masterAdminToken, storeId, status)
        .then(() => refreshStoreProducts())
        .catch(() => {
          // Keep optimistic UI state if store is not registered in managed_stores
        });
    }
  };

  const updateStoreLogo = (storeId: string, logoUrl?: string) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, logoUrl: logoUrl || undefined } : s
      ),
    }));
  };

  const updateStoreProfile = (
    storeId: string,
    patch: Partial<
      Pick<
        Store,
        | 'name'
        | 'whatsapp'
        | 'address'
        | 'neighborhood'
        | 'categoryLabel'
        | 'freeDelivery'
        | 'hours'
        | 'etaText'
      >
    >
  ) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId
          ? {
              ...s,
              ...patch,
              initials: patch.name ? getInitials(patch.name) : s.initials,
            }
          : s
      ),
    }));
  };

  const masterToggleStoreVerified = (storeId: string) => {
    const current = state.stores.find((s) => s.id === storeId);
    const nextVerified = current ? !current.verified : true;
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, verified: !s.verified } : s
      ),
    }));
    if (masterAdminToken) {
      void toggleMasterStoreVerifyApi(masterAdminToken, storeId, nextVerified).catch(
        () => {}
      );
    }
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

    if (masterAdminToken) {
      void createAdminStoreApi(masterAdminToken, {
        storeId,
        storeName: newStore.name,
        ownerName: newStore.ownerName,
        ownerEmail: normalized,
        ownerPassword: newUser.password,
        document: newStore.document,
        whatsapp: newStore.whatsapp,
        address: newStore.address,
        neighborhood: newStore.neighborhood,
        city: newStore.city,
        categoryLabel: newStore.categoryLabel,
        plan: newStore.plan,
        status: 'ativa',
      })
        .then((res) => {
          if (res?.store) {
            syncManagedStoresIntoState([res.store]);
          }
        })
        .catch(() => {
          // Keep optimistic local state if backend request fails
        });
    }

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

  const masterUpdateTickerPhrases = (tickerPhrases: TickerPhrase[]) => {
    setState((prev) => ({ ...prev, tickerPhrases }));
  };

  const masterToggleTickerEnabled = (tickerEnabled: boolean) => {
    setState((prev) => ({ ...prev, tickerEnabled }));
  };

  const masterUpdateTickerInterval = (tickerIntervalMs: number) => {
    setState((prev) => ({ ...prev, tickerIntervalMs }));
  };

  const createSupportTicket = (subject: string, message: string) => {
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();
    if (!cleanSubject || !cleanMessage) return;
    const ticket: SupportTicket = {
      id: `tkt-${Date.now()}`,
      userId: currentUser?.id ?? 'guest',
      userName: currentUser?.name ?? 'Visitante ZUNET',
      userRole: currentUser?.role ?? 'cliente',
      subject: cleanSubject,
      message: cleanMessage,
      status: 'aberto',
      createdAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, tickets: [ticket, ...prev.tickets] }));
    void createSupportTicketApi(ticket).catch(() => {
      // Keep local ticket if backend request fails
    });
  };

  const masterResolveTicket = (ticketId: string) => {
    setState((prev) => ({
      ...prev,
      tickets: prev.tickets.map((t) =>
        t.id === ticketId ? { ...t, status: 'resolvido' } : t
      ),
    }));
    const adminToken = operationalAdminToken || masterAdminToken;
    if (adminToken) {
      void resolveAdminSupportTicketApi(adminToken, ticketId).catch(() => {});
    }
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
        loginWithGoogle,
        firebaseUser,
        firebaseAuthReady,
        logout,
        registerClient,
        completeClientLogin,
        registerStore,
        setSelectedNeighborhood,
        toggleFavoriteStore,
        clientAvatarUrl,
        updateClientAvatar,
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
        ensureOrderPin,
        verifyOrderPinLocal,
        syncLinkedClientToOrder,
        confirmOrderDelivered,
        sendOrderQuote,
        updateOrderInternalNotes,
        submitReview,
        markNotificationRead,
        markAllNotificationsRead,
        addNotification,
        toggleStoreOpen,
        updateStoreLogo,
        updateStoreProfile,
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
        masterUpdateTickerPhrases,
        masterToggleTickerEnabled,
        masterUpdateTickerInterval,
        publicBanners,
        publicBannersLoaded,
        refreshPublicBanners,
        storeRotation,
        refreshStoreRotation,
        storeProducts,
        storeCategories,
        storeProductsLoaded,
        getProductsForStoreLive,
        refreshStoreProducts,
        createStoreProduct,
        updateStoreProduct,
        patchStoreProduct,
        deleteStoreProduct,
        addStoreCategory,
        updateStoreCategory,
        deleteStoreCategory,
        masterAdminToken,
        masterSessionChecked,
        setMasterAdminToken,
        completeMasterAdminLogin,
        operationalAdminToken,
        operationalAdmin,
        completeOperationalAdminLogin,
        storeOwnerToken,
        completeStoreOwnerLogin,
        syncManagedStoresIntoState,
        syncServerOrdersIntoState,
        syncServerTicketsIntoState,
        refreshPublicStores,
        completeDemoLogin,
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
