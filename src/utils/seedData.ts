import {
  CartItem,
  City,
  Invoice,
  NotificationItem,
  Order,
  PlanAddon,
  PlanConfig,
  PromoBanner,
  Review,
  ServiceItem,
  Store,
  StoreProduct,
  SupportTicket,
  UserAccount,
} from '../types';

export const INITIAL_CITIES: City[] = [
  {
    id: 'city-balsas-ma',
    name: 'Balsas',
    uf: 'MA',
    available: true,
    lat: -7.5325,
    lng: -46.0356,
  },
];

export const BALSAS_NEIGHBORHOODS = [
  'Centro',
  'Fátima',
  'Potosi',
  'Bacaba',
  'São Félix',
  'Trizidela',
  'Cajueiro',
  'Catumbi',
];

export const INITIAL_PLANS: PlanConfig[] = [
  {
    id: 'gratis',
    name: 'Grátis',
    monthlyPrice: 0,
    commissionPercent: 8,
    tagline: 'Para começar sua presença comercial na ZUNET.',
    benefits: [
      'Perfil comercial',
      'Cadastro limitado de produtos e serviços',
      'Fotos e descrição',
      'Localização da loja',
      'Recebimento de contatos',
    ],
  },
  {
    id: 'destaque',
    name: 'Destaque',
    monthlyPrice: 29.9,
    commissionPercent: 7,
    tagline: 'Mais visibilidade para atrair clientes em Balsas.',
    benefits: [
      'Tudo do plano Grátis',
      'Destaque no aplicativo',
      'Mais produtos cadastrados',
      'Cupons e promoções',
      'Estatísticas básicas',
      'WhatsApp em destaque',
    ],
  },
  {
    id: 'profissional',
    name: 'Profissional',
    monthlyPrice: 59.9,
    commissionPercent: 5,
    recommended: true,
    tagline: 'Ideal para assistências em crescimento com equipe.',
    benefits: [
      'Tudo do plano Destaque',
      'Relatórios avançados',
      'Vários usuários',
      'Gerador de Display QR Code',
      'Catálogo compartilhável',
      'Histórico de clientes',
    ],
  },
  {
    id: 'business',
    name: 'Business',
    monthlyPrice: 99.9,
    commissionPercent: 4,
    tagline: 'Estrutura completa para redes e múltiplas unidades.',
    benefits: [
      'Tudo do plano Profissional',
      'Múltiplas unidades',
      'Usuários adicionais',
      'Permissões por funcionário',
      'Relatórios por unidade',
      'Suporte prioritário',
      'Displays QR Code personalizados e ilimitados',
    ],
  },
];

export const INITIAL_ADDONS: PlanAddon[] = [
  {
    id: 'addon-verificacao',
    name: 'Selo de verificação',
    description: 'Destaque de loja verificada no perfil e nos resultados da busca.',
    price: 19.9,
    billingCycle: 'mês',
    active: true,
  },
  {
    id: 'addon-patrocinados',
    name: 'Anúncios patrocinados',
    description: 'Posições patrocinadas no topo das buscas e categorias selecionadas.',
    price: 39.9,
    billingCycle: 'campanha',
    active: true,
  },
  {
    id: 'addon-divulgacao',
    name: 'Pacotes extras de divulgação',
    description: 'Impulsionamento adicional de vitrine e ofertas dentro do aplicativo.',
    price: 24.9,
    billingCycle: 'pacote',
    active: true,
  },
  {
    id: 'addon-usuarios',
    name: 'Usuários adicionais',
    description: 'Adicione novos acessos para atendentes e técnicos sem mudar de plano.',
    price: 14.9,
    billingCycle: 'mês',
    active: true,
  },
  {
    id: 'addon-campanhas',
    name: 'Campanhas promocionais',
    description: 'Destaque temporário para datas sazonais e ações promocionais da loja.',
    price: 29.9,
    billingCycle: 'campanha',
    active: true,
  },
];

export const INITIAL_BANNER: PromoBanner = {
  title: '',
  subtitle: '',
  ctaLabel: '',
  active: false,
};

export const INITIAL_USERS: UserAccount[] = [
  {
    id: 'user-admin-1',
    role: 'admin',
    name: 'Coordenação ZUNET',
    email: 'admin@zunet.com.br',
    phone: '(99) 99900-0001',
    password: '',
    createdAt: '2026-08-01T08:00:00Z',
  },
];

export const INITIAL_STORES: Store[] = [];

export const INITIAL_SERVICES: ServiceItem[] = [];

export const INITIAL_CART_ITEMS: CartItem[] = [];

export const INITIAL_ORDERS: Order[] = [];

export const INITIAL_REVIEWS: Review[] = [];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [];

export const INITIAL_INVOICES: Invoice[] = [];

export const INITIAL_TICKETS: SupportTicket[] = [];

export const INITIAL_STORE_PRODUCTS: StoreProduct[] = [];

export function getProductsForStore(_storeId: string): StoreProduct[] {
  return [];
}

export function getProductThumbnail(
  _serviceId: string,
  _serviceName?: string
): string | undefined {
  return undefined;
}
