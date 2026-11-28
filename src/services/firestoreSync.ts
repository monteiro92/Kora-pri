import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  NotificationItem,
  Order,
  OrderStatus,
  PlanId,
  Review,
  ServiceItem,
  Store,
  StoreProduct,
  StoreProductCategoryItem,
  StoreStatus,
} from '../types';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

function sanitizeId(raw: string, maxLen = 128, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
  if (cleaned.length > 0 && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}`.slice(0, maxLen);
}

function clampString(raw: unknown, maxLen: number, fallback = ''): string {
  const str = typeof raw === 'string' ? raw.trim() : fallback;
  return str.slice(0, maxLen);
}

function clampNumber(raw: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback;
  return Math.min(max, Math.max(min, n));
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

export interface SyncedUserProfile {
  uid: string;
  displayName: string;
  role: 'cliente' | 'lojista' | 'admin';
  cityId: string;
  storeId?: string;
  email: string;
  phone: string;
  neighborhood?: string;
}

export async function syncUserProfileToFirestore(
  firebaseUser: FirebaseUser,
  overrides?: { displayName?: string; phone?: string; cityId?: string; neighborhood?: string }
): Promise<SyncedUserProfile> {
  const uid = sanitizeId(firebaseUser.uid, 128, 'usr');
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  const displayName = clampString(
    overrides?.displayName || firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Cliente Kora',
    100,
    'Cliente Kora'
  );
  const cityId = sanitizeId(overrides?.cityId || 'city-balsas-ma', 64, 'city-balsas-ma');
  const email = clampString(firebaseUser.email || '', 160, 'cliente@kora.app');
  const phone = clampString(overrides?.phone ?? firebaseUser.phoneNumber ?? '', 32, '');
  const neighborhood = clampString(overrides?.neighborhood ?? '', 80, '');

  let existingRole: 'cliente' | 'lojista' | 'admin' = 'cliente';
  let existingStoreId: string | undefined;

  try {
    const existingSnap = await getDoc(doc(db, 'users', uid));
    if (existingSnap.exists()) {
      const data = existingSnap.data();
      if (data.role === 'cliente' || data.role === 'lojista' || data.role === 'admin') {
        existingRole = data.role;
      }
      if (typeof data.storeId === 'string' && data.storeId.trim()) {
        existingStoreId = data.storeId;
      }
      await updateDoc(doc(db, 'users', uid), {
        displayName,
        cityId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid), {
        uid,
        displayName,
        role: 'cliente',
        cityId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (privSnap.exists()) {
      await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
        email,
        phone,
        neighborhood,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'private', 'info'), {
        uid,
        email,
        phone,
        neighborhood,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return {
    uid,
    displayName,
    role: existingRole,
    cityId,
    storeId: existingStoreId,
    email,
    phone,
    neighborhood,
  };
}

export async function loadUserProfileFromFirestore(uidRaw: string): Promise<SyncedUserProfile | null> {
  const uid = sanitizeId(uidRaw, 128, 'usr');
  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;

  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const pub = snap.data();

    let email = auth.currentUser?.email ?? '';
    let phone = '';
    let neighborhood = 'Centro';
    try {
      const privSnap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
      if (privSnap.exists()) {
        const priv = privSnap.data();
        email = typeof priv.email === 'string' ? priv.email : email;
        phone = typeof priv.phone === 'string' ? priv.phone : '';
        neighborhood = typeof priv.neighborhood === 'string' ? priv.neighborhood : 'Centro';
      }
    } catch (privErr) {
      handleFirestoreError(privErr, OperationType.GET, privatePath);
    }

    return {
      uid,
      displayName: typeof pub.displayName === 'string' ? pub.displayName : 'Cliente Kora',
      role:
        pub.role === 'admin' || pub.role === 'lojista' || pub.role === 'cliente'
          ? pub.role
          : 'cliente',
      cityId: typeof pub.cityId === 'string' ? pub.cityId : 'city-balsas-ma',
      storeId: typeof pub.storeId === 'string' ? pub.storeId : undefined,
      email,
      phone,
      neighborhood,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export function subscribeActiveStoresFromFirestore(
  onData: (stores: Store[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'stores';
  const q = query(collection(db, path), where('status', '==', 'ativa'));
  return onSnapshot(
    q,
    (snapshot) => {
      const mapped: Store[] = snapshot.docs.map((d) => {
        const data = d.data();
        const plan: PlanId =
          data.plan === 'destaque' || data.plan === 'profissional' || data.plan === 'business'
            ? data.plan
            : 'gratis';
        const status: StoreStatus =
          data.status === 'ativa' ||
          data.status === 'em_analise' ||
          data.status === 'pausada' ||
          data.status === 'recusada'
            ? data.status
            : 'ativa';
        return {
          id: d.id,
          ownerId: String(data.ownerId ?? ''),
          ownerName: String(data.ownerName ?? ''),
          name: String(data.name ?? ''),
          initials: String(data.initials ?? 'KR'),
          document: '',
          whatsapp: '',
          address: '',
          neighborhood: String(data.neighborhood ?? 'Centro'),
          city: String(data.city ?? 'Balsas - MA'),
          categoryLabel: String(data.categoryLabel ?? 'Assistência técnica'),
          offerings: ['Assistência técnica'],
          status,
          plan,
          verified: Boolean(data.verified),
          isOpen: Boolean(data.isOpen),
          freeDelivery: Boolean(data.freeDelivery),
          distanceKm: typeof data.distanceKm === 'number' ? data.distanceKm : 1.0,
          etaText: String(data.etaText ?? '40 min'),
          rating: typeof data.rating === 'number' ? data.rating : null,
          reviewCount: typeof data.reviewCount === 'number' ? data.reviewCount : 0,
          hours: {
            weekdaysStart: '08:00',
            weekdaysEnd: '18:00',
            saturdayStart: '08:00',
            saturdayEnd: '13:00',
          },
          createdAt: timestampToIso(data.createdAt),
        };
      });
      onData(mapped);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

/**
 * Mescla dados públicos do Firestore em uma loja local sem sobrescrever campos
 * privados/locais (document, whatsapp, address, offerings, hours, rating) com strings vazias.
 */
export function mergeStorePreservingDetails(local: Store, remote: Store): Store {
  return {
    ...local,
    ...remote,
    ownerId: remote.ownerId || local.ownerId,
    ownerName: remote.ownerName || local.ownerName,
    name: remote.name || local.name,
    initials: remote.initials || local.initials,
    document: remote.document || local.document,
    whatsapp: remote.whatsapp || local.whatsapp,
    address: remote.address || local.address,
    neighborhood: remote.neighborhood || local.neighborhood,
    city: remote.city || local.city,
    categoryLabel: remote.categoryLabel || local.categoryLabel,
    offerings: local.offerings.length > 0 ? local.offerings : remote.offerings,
    hours: local.hours ?? remote.hours,
    rating: remote.rating !== null ? remote.rating : local.rating,
    reviewCount: Math.max(local.reviewCount, remote.reviewCount),
  };
}

/**
 * Mescla atualizações remotas de pedidos preservando histórico de status,
 * telefone do cliente, endereço de entrega, observações e dados de rastreio.
 */
export function mergeOrderPreservingDetails(local: Order, remote: Order): Order {
  const mergedHistory =
    local.statusHistory.length >= remote.statusHistory.length
      ? local.statusHistory.some((h) => h.status === remote.status)
        ? local.statusHistory
        : [...local.statusHistory, { status: remote.status, timestamp: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }]
      : remote.statusHistory;

  return {
    ...local,
    ...remote,
    clientPhone: remote.clientPhone || local.clientPhone,
    deliveryAddress: remote.deliveryAddress || local.deliveryAddress,
    quoteNote: remote.quoteNote || local.quoteNote,
    estimatedDeliveryLabel: local.estimatedDeliveryLabel || remote.estimatedDeliveryLabel,
    internalNotes: remote.internalNotes || local.internalNotes,
    pin: remote.pin || local.pin,
    pin_expira_em: remote.pin_expira_em !== undefined ? remote.pin_expira_em : local.pin_expira_em,
    cliente_id: remote.cliente_id || local.cliente_id,
    reviewed: Boolean(local.reviewed || remote.reviewed),
    statusHistory: mergedHistory,
  };
}

export function subscribeClientOrdersFromFirestore(
  clientUidRaw: string,
  onData: (orders: Order[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const clientUid = sanitizeId(clientUidRaw, 128, 'usr');
  const path = 'orders';
  const q = query(collection(db, path), where('clientId', '==', clientUid));
  return onSnapshot(
    q,
    (snapshot) => {
      const mapped: Order[] = snapshot.docs.map((d) => {
        const data = d.data();
        const status: OrderStatus =
          data.status === 'diagnostico' ||
          data.status === 'em_reparo' ||
          data.status === 'pronto' ||
          data.status === 'entregue' ||
          data.status === 'cancelado'
            ? data.status
            : 'recebido';
        const createdIso = timestampToIso(data.createdAt);
        return {
          id: d.id,
          code: String(data.code ?? `#${d.id.slice(-4)}`),
          clientId: String(data.clientId ?? clientUid),
          clientName: String(data.clientName ?? 'Cliente'),
          clientPhone: '',
          storeId: String(data.storeId ?? ''),
          storeName: String(data.storeName ?? 'Loja Kora'),
          serviceId: String(data.serviceId ?? ''),
          serviceName: String(data.serviceName ?? 'Serviço'),
          deviceModel: String(data.deviceModel ?? 'Aparelho'),
          deliveryMode: data.deliveryMode === 'entrega' ? 'entrega' : 'retirada',
          paymentMethod: String(data.paymentMethod ?? 'Pix'),
          status,
          total: typeof data.total === 'number' ? data.total : 0,
          estimatedTime: String(data.estimatedTime ?? '1 hora'),
          estimatedDeliveryLabel: 'Hoje',
          warrantyDays: typeof data.warrantyDays === 'number' ? data.warrantyDays : 90,
          internalNotes: String(data.internalNotes ?? ''),
          reviewed: Boolean(data.reviewed),
          pin: typeof data.pin === 'string' ? data.pin : undefined,
          pin_expira_em:
            typeof data.pin_expira_em === 'string' || data.pin_expira_em === null
              ? data.pin_expira_em
              : undefined,
          cliente_id: typeof data.cliente_id === 'string' ? data.cliente_id : undefined,
          statusHistory: [{ status, timestamp: createdIso }],
          createdAt: createdIso,
        };
      });
      onData(mapped);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}

export async function saveStoreToFirestore(store: Store, ownerUidRaw: string): Promise<void> {
  const storeId = sanitizeId(store.id, 128, 'store');
  const ownerId = sanitizeId(ownerUidRaw, 128, 'usr');
  const storePath = `stores/${storeId}`;
  const privatePath = `stores/${storeId}/private/contact`;

  try {
    await setDoc(doc(db, 'stores', storeId), {
      id: storeId,
      ownerId,
      ownerName: clampString(store.ownerName, 100, 'Responsável'),
      name: clampString(store.name, 100, 'Loja Kora'),
      initials: clampString(store.initials, 4, 'KR'),
      neighborhood: clampString(store.neighborhood, 80, 'Centro'),
      city: clampString(store.city, 80, 'Balsas - MA'),
      categoryLabel: clampString(store.categoryLabel, 120, 'Assistência técnica'),
      status: 'em_analise',
      plan: 'gratis',
      verified: false,
      isOpen: Boolean(store.isOpen),
      freeDelivery: Boolean(store.freeDelivery),
      distanceKm: clampNumber(store.distanceKm, 0, 500, 1),
      etaText: clampString(store.etaText, 40, '40 min'),
      reviewCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, storePath);
  }

  try {
    await setDoc(doc(db, 'stores', storeId, 'private', 'contact'), {
      ownerId,
      document: clampString(store.document || '00000000000', 32, '00000000000'),
      whatsapp: clampString(store.whatsapp || '99999999999', 32, '99999999999'),
      address: clampString(store.address || 'Centro, Balsas - MA', 180, 'Centro, Balsas - MA'),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, privatePath);
  }
}

export async function saveServiceToFirestore(service: ServiceItem, ownerUidRaw: string): Promise<void> {
  const storeId = sanitizeId(service.storeId, 128, 'store');
  const serviceId = sanitizeId(service.id, 128, 'srv');
  const ownerId = sanitizeId(ownerUidRaw, 128, 'usr');
  const path = `stores/${storeId}/services/${serviceId}`;

  try {
    await setDoc(doc(db, 'stores', storeId, 'services', serviceId), {
      id: serviceId,
      storeId,
      ownerId,
      name: clampString(service.name, 120, 'Serviço'),
      category: service.category,
      deviceModel: clampString(service.deviceModel, 100, 'Smartphone'),
      price: clampNumber(service.price, 0, 100000, 0),
      estimatedTime: clampString(service.estimatedTime, 40, '1h'),
      warrantyDays: clampNumber(service.warrantyDays, 0, 3650, 90),
      active: Boolean(service.active),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveOrderToFirestore(
  order: Order,
  clientUidRaw: string,
  storeOwnerUidRaw: string
): Promise<void> {
  const orderId = sanitizeId(order.id, 128, 'ord');
  const clientId = sanitizeId(clientUidRaw, 128, 'usr');
  const storeId = sanitizeId(order.storeId, 128, 'store');
  const storeOwnerId = sanitizeId(storeOwnerUidRaw, 128, 'usr');
  const serviceId = sanitizeId(order.serviceId, 128, 'srv');
  const path = `orders/${orderId}`;

  try {
    const payload: Record<string, unknown> = {
      id: orderId,
      code: clampString(order.code, 24, '#0001'),
      clientId,
      clientName: clampString(order.clientName, 100, 'Cliente'),
      storeId,
      storeOwnerId,
      storeName: clampString(order.storeName, 100, 'Loja Kora'),
      serviceId,
      serviceName: clampString(order.serviceName, 140, 'Serviço'),
      deviceModel: clampString(order.deviceModel, 100, 'Smartphone'),
      deliveryMode: order.deliveryMode === 'entrega' ? 'entrega' : 'retirada',
      paymentMethod: clampString(order.paymentMethod, 60, 'Pix'),
      status: 'recebido',
      total: clampNumber(order.total, 0, 200000, 0),
      estimatedTime: clampString(order.estimatedTime, 40, '1h'),
      warrantyDays: clampNumber(order.warrantyDays, 0, 3650, 90),
      internalNotes: clampString(order.internalNotes, 500, ''),
      reviewed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (order.pin && /^\d{4}$/.test(order.pin)) {
      payload.pin = order.pin;
    }
    if (order.pin_expira_em !== undefined) {
      payload.pin_expira_em = order.pin_expira_em ? clampString(order.pin_expira_em, 64, '') : null;
    }
    if (order.cliente_id) {
      payload.cliente_id = sanitizeId(order.cliente_id, 128, 'cli');
    }
    await setDoc(doc(db, 'orders', orderId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOrderStatusInFirestore(
  orderIdRaw: string,
  status: OrderStatus,
  internalNotes: string,
  pinExpiraEm?: string | null
): Promise<void> {
  const orderId = sanitizeId(orderIdRaw, 128, 'ord');
  const path = `orders/${orderId}`;
  try {
    const patch: Record<string, unknown> = {
      status,
      internalNotes: clampString(internalNotes, 500, ''),
      updatedAt: serverTimestamp(),
    };
    if (pinExpiraEm !== undefined) {
      patch.pin_expira_em = pinExpiraEm ? clampString(pinExpiraEm, 64, '') : null;
    }
    await updateDoc(doc(db, 'orders', orderId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateOrderTrackingInFirestore(
  orderIdRaw: string,
  fields: { pin?: string; pin_expira_em?: string | null; cliente_id?: string }
): Promise<void> {
  const orderId = sanitizeId(orderIdRaw, 128, 'ord');
  const path = `orders/${orderId}`;
  try {
    const patch: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (fields.pin && /^\d{4}$/.test(fields.pin)) {
      patch.pin = fields.pin;
    }
    if (fields.pin_expira_em !== undefined) {
      patch.pin_expira_em = fields.pin_expira_em ? clampString(fields.pin_expira_em, 64, '') : null;
    }
    if (fields.cliente_id) {
      patch.cliente_id = sanitizeId(fields.cliente_id, 128, 'cli');
    }
    await updateDoc(doc(db, 'orders', orderId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveReviewToFirestore(review: Review, clientUidRaw: string): Promise<void> {
  const reviewId = sanitizeId(review.id, 128, 'rev');
  const orderId = sanitizeId(review.orderId, 128, 'ord');
  const storeId = sanitizeId(review.storeId, 128, 'store');
  const clientId = sanitizeId(clientUidRaw, 128, 'usr');
  const path = `reviews/${reviewId}`;

  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      id: reviewId,
      orderId,
      storeId,
      clientId,
      clientName: clampString(review.clientName, 100, 'Cliente'),
      rating: clampNumber(review.rating, 1, 5, 5),
      comment: clampString(review.comment, 500, ''),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveProductToFirestore(
  product: StoreProduct,
  ownerUidRaw: string
): Promise<void> {
  const storeId = sanitizeId(product.storeId, 128, 'store');
  const productId = sanitizeId(product.id, 128, 'prod');
  const ownerId = sanitizeId(ownerUidRaw, 128, 'usr');
  const path = `stores/${storeId}/products/${productId}`;
  const ref = doc(db, 'stores', storeId, 'products', productId);

  const condition =
    product.condition === 'Lacrado' || product.condition === 'Seminovo' ? product.condition : 'Novo';
  const baseFields: Record<string, unknown> = {
    name: clampString(product.name, 120, 'Produto'),
    category: clampString(product.category, 60, 'Acessório'),
    specs: clampString(product.specs || product.description || '', 160, ''),
    description: clampString(product.description || product.specs || '', 600, ''),
    condition,
    price: clampNumber(product.price, 0, 200000, 0),
    warrantyLabel: clampString(product.warrantyLabel, 80, '90 dias de garantia'),
    imageUrl: clampString(product.imageUrl || '', 500, ''),
    stockQuantity: clampNumber(product.stockQuantity ?? (product.inStock ? 1 : 0), 0, 100000, 0),
    inStock: Boolean(product.inStock),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, baseFields);
    } else {
      await setDoc(ref, {
        id: productId,
        storeId,
        ownerId,
        ...baseFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteProductFromFirestore(
  storeIdRaw: string,
  productIdRaw: string
): Promise<void> {
  const storeId = sanitizeId(storeIdRaw, 128, 'store');
  const productId = sanitizeId(productIdRaw, 128, 'prod');
  const path = `stores/${storeId}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCategoryToFirestore(
  category: StoreProductCategoryItem,
  ownerUidRaw: string
): Promise<void> {
  const storeId = sanitizeId(category.storeId, 128, 'store');
  const categoryId = sanitizeId(category.id, 128, 'cat');
  const ownerId = sanitizeId(ownerUidRaw, 128, 'usr');
  const path = `stores/${storeId}/categories/${categoryId}`;
  const ref = doc(db, 'stores', storeId, 'categories', categoryId);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: clampString(category.name, 40, 'Acessório'),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: categoryId,
        storeId,
        ownerId,
        name: clampString(category.name, 40, 'Acessório'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCategoryFromFirestore(
  storeIdRaw: string,
  categoryIdRaw: string
): Promise<void> {
  const storeId = sanitizeId(storeIdRaw, 128, 'store');
  const categoryId = sanitizeId(categoryIdRaw, 128, 'cat');
  const path = `stores/${storeId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'stores', storeId, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveNotificationToFirestore(
  notification: NotificationItem,
  userUidRaw: string
): Promise<void> {
  const userId = sanitizeId(userUidRaw, 128, 'usr');
  const notificationId = sanitizeId(notification.id, 128, 'not');
  const path = `users/${userId}/notifications/${notificationId}`;
  const type =
    notification.type === 'pedido' ||
    notification.type === 'promocao' ||
    notification.type === 'reparo'
      ? notification.type
      : 'pedido';

  try {
    await setDoc(doc(db, 'users', userId, 'notifications', notificationId), {
      id: notificationId,
      userId,
      type,
      title: clampString(notification.title, 120, 'Notificação'),
      body: clampString(notification.body, 400, ''),
      read: Boolean(notification.read),
      ...(notification.orderId ? { orderId: sanitizeId(notification.orderId, 128, 'ord') } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserNotificationsFromFirestore(
  userUidRaw: string,
  onData: (notifications: NotificationItem[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const userId = sanitizeId(userUidRaw, 128, 'usr');
  const path = `users/${userId}/notifications`;
  return onSnapshot(
    collection(db, 'users', userId, 'notifications'),
    (snapshot) => {
      const mapped: NotificationItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const type: NotificationItem['type'] =
          data.type === 'pedido' || data.type === 'promocao' || data.type === 'reparo'
            ? data.type
            : 'pedido';
        return {
          id: d.id,
          userId,
          type,
          title: String(data.title ?? 'Notificação'),
          body: String(data.body ?? ''),
          timeLabel: 'recente',
          read: Boolean(data.read),
          orderId: typeof data.orderId === 'string' ? data.orderId : undefined,
          createdAt: timestampToIso(data.createdAt),
        };
      });
      onData(mapped);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    }
  );
}
