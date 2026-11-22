export type UserRole = 'cliente' | 'lojista' | 'admin';

export type StoreStatus = 'ativa' | 'em_analise' | 'pausada' | 'recusada';

export type PlanId = 'gratis' | 'premium';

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
  password: string;
  cityId?: string;
  storeId?: string;
  favoriteStoreIds?: string[];
  addresses?: UserAddress[];
  paymentMethods?: string[];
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

export type StoreProductCategory = 'Celular' | 'Fone' | 'Carregador' | 'Acessório';

export interface StoreProduct {
  id: string;
  storeId: string;
  name: string;
  category: StoreProductCategory;
  specs: string;
  condition: 'Novo' | 'Lacrado' | 'Seminovo';
  price: number;
  warrantyLabel: string;
  shortWarranty?: string;
  batteryHealth?: number;
  imageUrl?: string;
  inStock: boolean;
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

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'pedido' | 'promocao';
  title: string;
  body: string;
  timeLabel: string;
  read: boolean;
  orderId?: string;
  createdAt: string;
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
  benefits: string[];
}

export interface PromoBanner {
  title: string;
  subtitle: string;
  ctaLabel: string;
  active: boolean;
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
}
