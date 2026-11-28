export type UserRole = 'cliente' | 'lojista' | 'admin';

export type StoreStatus = 'ativa' | 'em_analise' | 'pausada' | 'recusada';

export type PlanId = 'gratis' | 'destaque' | 'profissional' | 'business';

export type ServiceCategory = 'Tela' | 'Bateria' | 'Reparos' | 'Acessórios' | 'iPhone' | 'Samsung';

export type OrderStatus =
  | 'recebido'
  | 'diagnostico'
  | 'em_reparo'
  | 'pronto'
  | 'entregue'
  | 'cancelado';

export type DeliveryMode = 'retirada' | 'entrega';

export type ReviewAspect =
  | 'Atendimento'
  | 'Prazo'
  | 'Qualidade do reparo'
  | 'Preço';

export interface UserAddress {
  id: string;
  label: string;
  street: string;
  neighborhood: string;
  city: string;
  isDefault: boolean;
}

export interface City {
  id: string;
  name: string;
  uf: string;
  available: boolean;
  lat: number;
  lng: number;
}

export interface UserAccount {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  phone: string;
  cpf?: string;
  neighborhood?: string;
  password: string;
  cityId?: string;
  storeId?: string;
  favoriteStoreIds?: string[];
  addresses?: UserAddress[];
  paymentMethods?: string[];
  avatarUrl?: string;
  createdAt: string;
}

export interface StoreHours {
  weekdaysStart: string;
  weekdaysEnd: string;
  saturdayStart: string;
  saturdayEnd: string;
}

export interface StoreDocuments {
  ownerDocName: string;
  addressProofName: string;
  facadePhotoName: string;
}

export interface Store {
  id: string;
  ownerId: string;
  ownerName: string;
  name: string;
  initials: string;
  logoUrl?: string;
  emblemColor?: string;
  emblemIcon?: 'zunet' | 'smartphone' | 'wrench' | 'cpu' | 'shield';
  highlightTag?: 'melhor_avaliado' | 'mais_proximo' | null;
  minServiceLabel?: string;
  accentInitial?: boolean;
  darkLogo?: boolean;
  document: string; // CNPJ ou CPF
  whatsapp: string;
  address: string;
  neighborhood: string;
  city: string;
  categoryLabel: string;
  offerings: string[];
  status: StoreStatus;
  plan: PlanId;
  verified: boolean;
  isOpen: boolean;
  freeDelivery: boolean;
  distanceKm: number;
  etaText: string;
  rating: number | null;
  reviewCount: number;
  defaultWarrantyDays?: number;
  hours: StoreHours;
  documents?: StoreDocuments;
  createdAt: string;
}

export interface ServiceItem {
  id: string;
  storeId: string;
  name: string;
  category: ServiceCategory;
  deviceModel: string;
  price: number;
  estimatedTime: string;
  warrantyDays: number;
  active: boolean;
}

export const DEFAULT_STORE_PRODUCT_CATEGORIES = [
  'Celular',
  'Fone',
  'Carregador',
  'Acessório',
] as const;

export type DefaultStoreProductCategory = (typeof DEFAULT_STORE_PRODUCT_CATEGORIES)[number];

export type StoreProductCategory = string;

export interface StoreProductCategoryItem {
  id: string;
  storeId: string;
  name: string;
  createdAt: string;
}

export interface StoreProduct {
  id: string;
  storeId: string;
  name: string;
  category: StoreProductCategory;
  specs: string;
  description?: string;
  condition: 'Novo' | 'Lacrado' | 'Seminovo';
  price: number;
  warrantyLabel: string;
  shortWarranty?: string;
  batteryHealth?: number;
  imageUrl?: string;
  stockQuantity?: number;
  inStock: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  timestamp: string;
  note?: string;
}

export interface Order {
  id: string;
  code: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  storeId: string;
  storeName: string;
  serviceId: string;
  serviceName: string;
  deviceModel: string;
  deliveryMode: DeliveryMode;
  deliveryAddress?: string;
  paymentMethod: string;
  status: OrderStatus;
  total: number;
  estimatedTime: string;
  estimatedDeliveryLabel: string;
  warrantyDays: number;
  internalNotes: string;
  quoteNote?: string;
  reviewed: boolean;
  statusHistory: OrderStatusEvent[];
  pin?: string;
  pin_expira_em?: string | null;
  cliente_id?: string;
  pinFailedAttempts?: number;
  createdAt: string;
}

export interface Review {
  id: string;
  orderId: string;
  storeId: string;
  clientId: string;
  clientName: string;
  rating: number;
  aspects: ReviewAspect[];
  comment: string;
  createdAt: string;
}

export type NotificationCategory = 'pedido' | 'reparo' | 'promocao';

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationCategory;
  title: string;
  body: string;
  timeLabel: string;
  read: boolean;
  orderId?: string;
  createdAt: string;
  dateGroup?: 'hoje' | 'ontem';
  storeName?: string;
  itemLabel?: string;
  orderCode?: string;
  stepIndex?: 0 | 1 | 2;
  statusVariant?: 'received' | 'repair' | 'ready' | 'promo';
  couponCode?: string;
  couponValidity?: string;
  pickupPin?: string;
}

export interface Invoice {
  id: string;
  storeId: string;
  storeName: string;
  plan: PlanId;
  amount: number;
  dueDate: string;
  status: 'pago' | 'pendente' | 'atrasado';
}

export interface PlanConfig {
  id: PlanId;
  name: string;
  monthlyPrice: number;
  commissionPercent: number;
  recommended?: boolean;
  tagline?: string;
  benefits: string[];
}

export interface PlanAddon {
  id: string;
  name: string;
  description: string;
  price: number;
  billingCycle: string;
  active: boolean;
}

export interface PromoBanner {
  title: string;
  subtitle: string;
  ctaLabel: string;
  active: boolean;
}

export interface HomeBanner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  linkUrl: string;
  imageUrl: string;
  active: boolean;
  position: 1 | 2 | 3;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  subject: string;
  message: string;
  status: 'aberto' | 'resolvido';
  createdAt: string;
}

export interface CartItem {
  id: string;
  storeId: string;
  serviceId: string;
  serviceName: string;
  deviceModel: string;
  price: number;
  estimatedTime: string;
  warrantyDays: number;
  imageUrl?: string;
  tags?: string[];
}

export type StorePlanStatus = 'ativo' | 'expirado' | 'suspenso';

export interface RotationSettings {
  premiumEnabled: boolean;
  freeEnabled: boolean;
  intervalSeconds: number;
  updatedAt: string;
}

export interface RotationStoreRecord {
  id: string;
  name: string;
  city: string;
  neighborhood: string;
  plan: PlanId;
  status: StoreStatus;
  planStatus: StorePlanStatus;
  rotationSuspended: boolean;
  category: 'premium' | 'free' | 'ineligible';
  ineligibleReason: string | null;
  impressions: number;
  leadImpressions: number;
  sharePercent: number;
  lastShownAt: string | null;
  lastLeadAt: string | null;
}

export interface PublicRotationPayload {
  settings: RotationSettings;
  cycleIndex: number;
  serverTime: string;
  nextRotationAt: string;
  premiumStoreIds: string[];
  freeStoreIds: string[];
}

export interface AdminRotationPayload {
  settings: RotationSettings;
  cycleIndex: number;
  nextRotationAt: string;
  premiumOrderIds: string[];
  freeOrderIds: string[];
  summary: {
    premiumCount: number;
    freeCount: number;
    ineligibleCount: number;
    totalPremiumImpressions: number;
    totalFreeImpressions: number;
  };
  stores: RotationStoreRecord[];
}

export type StoryMediaType = 'image' | 'video';

export type StoryContentCategory =
  | 'celular'
  | 'acessorio'
  | 'promocao'
  | 'servico'
  | 'oferta';

export interface StoreStory {
  id: string;
  storeId: string;
  ownerId: string;
  storeName: string;
  mediaType: StoryMediaType;
  mediaUrl: string;
  contentCategory: StoryContentCategory;
  title: string;
  caption: string;
  price: number | null;
  ctaLabel: string;
  viewsCount: number;
  active: boolean;
  createdAt: string;
  expiresAt: string;
}

export type HighlightCampaignStatus = 'ativa' | 'pausada' | 'encerrada';
export type HighlightPaymentStatus = 'pago' | 'pendente' | 'isento';

export interface HighlightCampaign {
  id: string;
  storeId: string;
  storeName: string;
  position: number;
  priority: number;
  status: HighlightCampaignStatus;
  startsAt: string;
  endsAt: string;
  periodDays: number;
  price: number;
  paymentStatus: HighlightPaymentStatus;
  paymentAmount: number;
  paymentMethod: string;
  paidAt: string | null;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface HighlightPricingTier {
  id: string;
  label: string;
  positionMin: number;
  positionMax: number;
  periodDays: number;
  price: number;
  active: boolean;
  updatedAt: string;
}

export interface HighlightAuditRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface StoreHighlightBadges {
  topRated: boolean; // rating >= 4.8
  isNew: boolean; // registered < 30 days
}

export interface HighlightStoreEntry {
  store: Store;
  stories: StoreStory[];
  activeStoriesCount: number;
  hasUnseenStories: boolean;
  isSponsored: boolean;
  campaign: HighlightCampaign | null;
  badges: StoreHighlightBadges;
}

export type CouponPackageId = 'pack_1' | 'pack_2' | 'pack_3';

export interface CouponPackageOption {
  id: CouponPackageId;
  coupons: number;
  label: string;
  price: number;
  unitPrice: number;
  savings: number;
}

export interface StoreCouponPurchase {
  id: string;
  storeId: string;
  idempotencyKey: string;
  qty1: number;
  qty2: number;
  qty3: number;
  totalCoupons: number;
  totalPrice: number;
  totalSavings: number;
  paymentMethod: string;
  status: 'confirmado' | 'estornado';
  createdAt: string;
}

export interface StoreCouponWallet {
  storeId: string;
  balance: number;
  totalPurchased: number;
  totalSpent: number;
  updatedAt: string;
}

export interface StoreBadgesStatus {
  topRated: boolean;
  topRatedRating: number | null;
  isNew: boolean;
  daysSinceCreated: number;
  sponsored: boolean;
  activeCampaign: HighlightCampaign | null;
}

export interface StoreManagementSnapshot {
  store: {
    id: string;
    name: string;
    ownerName: string;
    whatsapp: string;
    address: string;
    neighborhood: string;
    city: string;
    categoryLabel: string;
    etaText: string;
    freeDelivery: boolean;
    isOpen: boolean;
    logoUrl?: string;
    status: StoreStatus;
    plan: PlanId;
    verified: boolean;
    createdAt: string;
    updatedAt: string;
  };
  badges: StoreBadgesStatus;
  wallet: StoreCouponWallet;
  packages: CouponPackageOption[];
  purchases: StoreCouponPurchase[];
  serverTime: string;
}
