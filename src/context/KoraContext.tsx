import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  INITIAL_BANNER,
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
} from '../data/seedData';
import {
  CartItem,
  City,
  DeliveryMode,
  Invoice,
  NotificationItem,
  Order,
  OrderStatus,
  PlanConfig,
  PlanId,
  PromoBanner,
  Review,
  ReviewAspect,
  ServiceCategory,
  ServiceItem,
  Store,
  StoreDocuments,
  StoreHours,
  StoreStatus,
  SupportTicket,
  UserAccount,
  UserAddress,
} from '../types';
import { formatNowTime, getInitials, NEXT_ORDER_STATUS } from '../utils/format';

const STORAGE_KEY = 'kora_balsas_state_v3';
const LEGACY_STORAGE_KEY = 'kora_balsas_state_v2';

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
  banner: PromoBanner;
  tickets: SupportTicket[];
  currentUserId: string | null;
  cart: CartItem[];
  selectedNeighborhood: string;
}

const DEFAULT_STATE: KoraState = {
  cities: INITIAL_CITIES,
  selectedCityId: null,
  guestMode: false,
  users: INITIAL_USERS,
  stores: INITIAL_STORES,
  services: INITIAL_SERVICES,
  orders: INITIAL_ORDERS,
  reviews: INITIAL_REVIEWS,
  notifications: INITIAL_NOTIFICATIONS,
  invoices: INITIAL_INVOICES,
  plans: INITIAL_PLANS,
  banner: INITIAL_BANNER,
  tickets: INITIAL_TICKETS,
  currentUserId: null,
  cart: [],
  selectedNeighborhood: 'Centro',
};

function loadState(): KoraState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Carry over user's saved city and session from v2 while loading updated v3 store catalog
      const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const legacy = JSON.parse(legacyRaw) as Partial<KoraState> | null;
        if (legacy && typeof legacy === 'object') {
          const validCityId =
            typeof legacy.selectedCityId === 'string' &&
            DEFAULT_STATE.cities.some(
              (c) => c.id === legacy.selectedCityId && c.available
            )
              ? legacy.selectedCityId
              : null;
          const validUserId =
            typeof legacy.currentUserId === 'string' &&
            DEFAULT_STATE.users.some((u) => u.id === legacy.currentUserId)
              ? legacy.currentUserId
              : null;
          return {
            ...DEFAULT_STATE,
            selectedCityId: validCityId,
            currentUserId: validUserId,
            guestMode: Boolean(legacy.guestMode),
            selectedNeighborhood:
              typeof legacy.selectedNeighborhood === 'string' &&
              legacy.selectedNeighborhood.trim()
                ? legacy.selectedNeighborhood
                : DEFAULT_STATE.selectedNeighborhood,
          };
        }
      }
      return DEFAULT_STATE;
    }
    const parsed = JSON.parse(raw) as Partial<KoraState> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;

    const users =
      Array.isArray(parsed.users) && parsed.users.length > 0
        ? parsed.users
        : DEFAULT_STATE.users;

    const cities =
      Array.isArray(parsed.cities) && parsed.cities.length > 0
        ? parsed.cities
        : DEFAULT_STATE.cities;

    const validCityId =
      typeof parsed.selectedCityId === 'string' &&
      cities.some((c) => c.id === parsed.selectedCityId && c.available)
        ? parsed.selectedCityId
        : null;

    return {
      ...DEFAULT_STATE,
      ...parsed,
      cities,
      selectedCityId: validCityId,
      guestMode: Boolean(parsed.guestMode),
      users,
      stores: Array.isArray(parsed.stores) ? parsed.stores : DEFAULT_STATE.stores,
      services: Array.isArray(parsed.services)
        ? parsed.services
        : DEFAULT_STATE.services,
      orders: Array.isArray(parsed.orders) ? parsed.orders : DEFAULT_STATE.orders,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : DEFAULT_STATE.reviews,
      notifications: Array.isArray(parsed.notifications)
        ? parsed.notifications
        : DEFAULT_STATE.notifications,
      invoices: Array.isArray(parsed.invoices)
        ? parsed.invoices
        : DEFAULT_STATE.invoices,
      plans:
        Array.isArray(parsed.plans) && parsed.plans.length > 0
          ? parsed.plans
          : DEFAULT_STATE.plans,
      banner:
        parsed.banner && typeof parsed.banner === 'object'
          ? { ...DEFAULT_STATE.banner, ...parsed.banner }
          : DEFAULT_STATE.banner,
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : DEFAULT_STATE.tickets,
      cart: Array.isArray(parsed.cart) ? parsed.cart : DEFAULT_STATE.cart,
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
  removeFromCart: (cartItemId: string) => void;
  checkoutCart: (input: {
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    paymentMethod: string;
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
  toggleStoreOpen: (storeId: string) => void;
  upgradeStorePlan: (storeId: string, plan: PlanId) => void;
  addService: (storeId: string, input: CreateServiceInput) => void;
  updateService: (serviceId: string, patch: Partial<ServiceItem>) => void;
  deleteService: (serviceId: string) => void;
  toggleServiceActive: (serviceId: string) => void;
  masterUpdateStoreStatus: (storeId: string, status: StoreStatus) => void;
  masterToggleStoreVerified: (storeId: string) => void;
  masterCreateStore: (input: {
    storeName: string;
    ownerName: string;
    email: string;
    document: string;
    whatsapp: string;
    address: string;
    neighborhood: string;
    plan: PlanId;
    categoryLabel: string;
  }) => { ok: boolean; error?: string };
  masterUpdatePlan: (planId: PlanId, patch: Partial<PlanConfig>) => void;
  masterUpdateInvoiceStatus: (invoiceId: string, status: Invoice['status']) => void;
  masterCreateInvoice: (storeId: string, dueDate: string) => void;
  masterUpdateBanner: (banner: PromoBanner) => void;
  createSupportTicket: (subject: string, message: string) => void;
  masterResolveTicket: (ticketId: string) => void;
  resetDemoData: () => void;
}

const KoraContext = createContext<KoraContextValue | null>(null);

export function KoraProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<KoraState>(() => loadState());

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

  const logout = () => {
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
      city: 'Balsas - MA',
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
      input.plan === 'premium' && planCfg
        ? [
            {
              id: `inv-${Date.now()}`,
              storeId,
              storeName: newStore.name,
              plan: 'premium',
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

  const removeFromCart = (cartItemId: string) => {
    setState((prev) => ({
      ...prev,
      cart: prev.cart.filter((c) => c.id !== cartItemId),
    }));
  };

  const checkoutCart = (input: {
    deliveryMode: DeliveryMode;
    deliveryAddress?: string;
    paymentMethod: string;
  }): Order[] => {
    if (!currentUser || state.cart.length === 0) return [];
    const nowTime = formatNowTime();
    const nowIso = new Date().toISOString();

    const createdOrders: Order[] = state.cart.map((item, index) => {
      const store = state.stores.find((s) => s.id === item.storeId);
      const code = String(4030 + state.orders.length + index);
      return {
        id: `ord-${Date.now()}-${index}`,
        code,
        clientId: currentUser.id,
        clientName: currentUser.name,
        clientPhone: currentUser.phone,
        storeId: item.storeId,
        storeName: store?.name ?? 'Loja Kora',
        serviceId: item.serviceId,
        serviceName: item.serviceName,
        deviceModel: item.deviceModel,
        deliveryMode: input.deliveryMode,
        deliveryAddress:
          input.deliveryMode === 'entrega' ? input.deliveryAddress : undefined,
        paymentMethod: input.paymentMethod,
        status: 'recebido',
        total: item.price,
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
      title: 'Pedido recebido',
      body: `${ord.storeName} recebeu seu pedido #${ord.code} (${ord.serviceName}).`,
      timeLabel: 'agora',
      read: false,
      orderId: ord.id,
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

    const newNotif: NotificationItem = {
      id: `not-${Date.now()}`,
      userId: order.clientId,
      type: 'pedido',
      title: notifCopy[nextStatus].title,
      body: notifCopy[nextStatus].body,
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
        plan === 'premium'
          ? [
              {
                id: `inv-${Date.now()}`,
                storeId,
                storeName: store.name,
                plan: 'premium',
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

  const masterToggleStoreVerified = (storeId: string) => {
    setState((prev) => ({
      ...prev,
      stores: prev.stores.map((s) =>
        s.id === storeId ? { ...s, verified: !s.verified } : s
      ),
    }));
  };

  const masterCreateStore = (input: {
    storeName: string;
    ownerName: string;
    email: string;
    document: string;
    whatsapp: string;
    address: string;
    neighborhood: string;
    plan: PlanId;
    categoryLabel: string;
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
      darkLogo: false,
      document: input.document.trim(),
      whatsapp: input.whatsapp.replace(/\D/g, ''),
      address: `${input.address.trim()} — ${input.neighborhood}`,
      neighborhood: input.neighborhood,
      city: 'Balsas - MA',
      categoryLabel: input.categoryLabel.trim() || 'Smartphones e Assistência',
      offerings: ['Reparos', 'Smartphones'],
      status: 'ativa',
      plan: input.plan,
      verified: false,
      isOpen: true,
      freeDelivery: input.plan === 'premium',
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
        removeFromCart,
        checkoutCart,
        requestStoreQuote,
        advanceOrderStatus,
        sendOrderQuote,
        updateOrderInternalNotes,
        submitReview,
        markNotificationRead,
        markAllNotificationsRead,
        toggleStoreOpen,
        upgradeStorePlan,
        addService,
        updateService,
        deleteService,
        toggleServiceActive,
        masterUpdateStoreStatus,
        masterToggleStoreVerified,
        masterCreateStore,
        masterUpdatePlan,
        masterUpdateInvoiceStatus,
        masterCreateInvoice,
        masterUpdateBanner,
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
