import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Layers,
  MapPin,
  Minus,
  Package,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Star,
  Store as StoreIcon,
  Tag,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import { getProductThumbnail } from '../../utils/seedData';
import { CartItem, DeliveryMode, Order, OrderStatus, Store } from '../../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatBRLCents,
  formatShortDate,
} from '../../utils/format';
import { playNotificationSound } from '../../utils/notificationSounds';

type OrderFilterId = 'todos' | 'andamento' | 'concluidos';

function getOrderVisualMeta(status: OrderStatus, deliveryMode: DeliveryMode): {
  label: string;
  badgeClass: string;
  filledSteps: number;
  progressColor: string;
  progressText: string;
  isCompleted: boolean;
} {
  if (status === 'entregue') {
    return {
      label: 'Entregue',
      badgeClass: 'bg-[#ECFDF5] text-[#10B981] border border-[#A7F3D0]',
      filledSteps: 3,
      progressColor: 'bg-[#10B981]',
      progressText: 'Concluído · 100%',
      isCompleted: true,
    };
  }
  if (status === 'pronto') {
    return {
      label:
        deliveryMode === 'entrega'
          ? 'Pronto para entrega'
          : 'Pronto para retirada',
      badgeClass: 'bg-[#EFF6FF] text-[#3B82F6] border border-[#BFDBFE]',
      filledSteps: 3,
      progressColor: 'bg-[#3B82F6]',
      progressText:
        deliveryMode === 'entrega'
          ? 'Etapa 3 de 3 · Pronto para entrega'
          : 'Etapa 3 de 3 · Pronto para retirada',
      isCompleted: false,
    };
  }
  if (status === 'diagnostico' || status === 'em_reparo') {
    return {
      label: status === 'em_reparo' ? 'Em reparo' : 'Em separação',
      badgeClass: 'bg-[#EFF6FF] text-[#3B82F6] border border-[#BFDBFE]',
      filledSteps: 2,
      progressColor: 'bg-[#3B82F6]',
      progressText:
        status === 'em_reparo'
          ? 'Etapa 2 de 3 · Em preparo técnico'
          : 'Etapa 2 de 3 · Em separação',
      isCompleted: false,
    };
  }
  if (status === 'cancelado') {
    return {
      label: 'Cancelado',
      badgeClass: 'bg-[#F3F4F6] text-[#6B7280] border border-[#E5E7EB]',
      filledSteps: 0,
      progressColor: 'bg-[#D1D5DB]',
      progressText: 'Pedido cancelado',
      isCompleted: true,
    };
  }
  return {
    label: 'Novo',
    badgeClass: 'bg-[#FEF2F2] text-[#A8242C] border border-[#FECACA]',
    filledSteps: 1,
    progressColor: 'bg-[#A8242C]',
    progressText: 'Etapa 1 de 3 · Pedido recebido',
    isCompleted: false,
  };
}

interface NeighborhoodDeliveryOption {
  id: string;
  label: string;
  fee: number;
  feeLabel: string;
}

const BALSAS_DELIVERY_OPTIONS: NeighborhoodDeliveryOption[] = [
  { id: 'Centro', label: 'Centro', fee: 0, feeLabel: 'Frete Grátis' },
  { id: 'Potiguar', label: 'Potiguar', fee: 10, feeLabel: 'R$ 10' },
  { id: 'Trizidela', label: 'Trizidela', fee: 12, feeLabel: 'R$ 12' },
  { id: 'São Félix', label: 'São Félix', fee: 15, feeLabel: 'R$ 15' },
];

const PAYMENT_OPTIONS = [
  'Pix (instantâneo)',
  'Cartão de Crédito (até 12x)',
  'Dinheiro na retirada/entrega',
] as const;

const VALID_COUPONS: Record<string, { discount: number; description: string }> = {
  ZUNET10: { discount: 120, description: 'Desconto ZUNET10 (-R$ 120)' },
  ZUNET15: { discount: 150, description: 'Desconto ZUNET15 (-R$ 150)' },
};

function WhatsAppIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <path
        d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.96L0 24l6.32-1.66a11.88 11.88 0 0 0 5.74 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.79h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.75.98 1-3.66-.24-.38a9.87 9.87 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.13 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 7c0 5.45-4.44 9.88-9.89 9.88Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"
        fill="currentColor"
      />
    </svg>
  );
}

function deriveItemTags(item: CartItem): string[] {
  if (item.tags && item.tags.length > 0) return item.tags;
  return item.deviceModel
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 4);
}

export function SacolaScreen({
  bagSubTab,
  setBagSubTab,
  clientOrders,
  activeStores,
  cityName,
  isGuest,
  onBackHome,
  onGoToAuth,
  onReviewOrder,
  onShowToast,
}: {
  bagSubTab: 'itens' | 'pedidos';
  setBagSubTab: (next: 'itens' | 'pedidos') => void;
  clientOrders: Order[];
  activeStores: Store[];
  cityName: string;
  isGuest: boolean;
  onBackHome: () => void;
  onGoToAuth: () => void;
  onOpenOrder?: (orderId: string) => void;
  onReviewOrder: (orderId: string) => void;
  onShowToast: (msg: string) => void;
}) {
  const {
    state,
    currentUser,
    storeProducts,
    removeFromCart,
    restoreCartItem,
    checkoutCart,
    confirmOrderDelivered,
  } = useKora();

  const [soundMuted, setSoundMuted] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('retirada');
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string>('Centro');
  const [paymentMethod, setPaymentMethod] = useState<string>(PAYMENT_OPTIONS[0]);
  const [paymentPickerOpen, setPaymentPickerOpen] = useState(false);
  const [itemQuantities, setItemQuantities] = useState<Record<string, number>>({});
  const [couponOpen, setCouponOpen] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [lastRemovedItem, setLastRemovedItem] = useState<CartItem | null>(null);
  const [whatsappSheetOpen, setWhatsappSheetOpen] = useState(false);
  const [orderFilter, setOrderFilter] = useState<OrderFilterId>('todos');
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);

  const getItemQty = (itemId: string) => Math.max(1, itemQuantities[itemId] ?? 1);

  const handleAdjustQty = (item: CartItem, delta: number) => {
    const current = getItemQty(item.id);
    const next = current + delta;
    if (next <= 0) {
      handleRemoveItem(item);
      return;
    }
    setItemQuantities((prev) => ({ ...prev, [item.id]: next }));
    playNotificationSound('tap', soundMuted);
  };

  const totalItemUnits = useMemo(
    () => state.cart.reduce((acc, item) => acc + Math.max(1, itemQuantities[item.id] ?? 1), 0),
    [state.cart, itemQuantities]
  );

  const trackingOrder = useMemo(
    () => clientOrders.find((o) => o.id === trackingOrderId) ?? null,
    [clientOrders, trackingOrderId]
  );

  const orderCounts = useMemo(() => {
    let andamento = 0;
    let concluidos = 0;
    for (const ord of clientOrders) {
      if (ord.status === 'entregue') {
        concluidos += 1;
      } else if (ord.status !== 'cancelado') {
        andamento += 1;
      }
    }
    return { todos: clientOrders.length, andamento, concluidos };
  }, [clientOrders]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'andamento') {
      return clientOrders.filter(
        (o) => o.status !== 'entregue' && o.status !== 'cancelado'
      );
    }
    if (orderFilter === 'concluidos') {
      return clientOrders.filter((o) => o.status === 'entregue');
    }
    return clientOrders;
  }, [clientOrders, orderFilter]);

  const selectedDeliveryOption = useMemo(
    () =>
      BALSAS_DELIVERY_OPTIONS.find((opt) => opt.id === selectedNeighborhood) ??
      BALSAS_DELIVERY_OPTIONS[0],
    [selectedNeighborhood]
  );

  const subtotal = useMemo(
    () =>
      state.cart.reduce(
        (acc, item) => acc + item.price * Math.max(1, itemQuantities[item.id] ?? 1),
        0
      ),
    [state.cart, itemQuantities]
  );

  const deliveryFee =
    deliveryMode === 'entrega' ? selectedDeliveryOption.fee : 0;

  const couponDiscount =
    appliedCoupon && subtotal > 0
      ? Math.min(VALID_COUPONS[appliedCoupon]?.discount ?? 0, subtotal)
      : 0;

  const finalTotal = Math.max(0, subtotal + deliveryFee - couponDiscount);

  const primaryStore = useMemo(
    () =>
      state.stores.find((s) => s.id === state.cart[0]?.storeId) ??
      activeStores[0] ??
      state.stores[0],
    [state.stores, state.cart, activeStores]
  );

  const whatsappMessage = useMemo(() => {
    const storeName = primaryStore?.name ?? 'Loja selecionada';
    const storeNeighborhood = primaryStore?.neighborhood ?? 'Centro';

    const lines: string[] = [
      `👋 *Olá,* ${storeName}!`,
      '',
      '📲 Vim pela ZUNET e quero confirmar meu pedido:',
      '',
    ];

    if (state.cart.length === 1) {
      const item = state.cart[0];
      const qty = Math.max(1, itemQuantities[item.id] ?? 1);
      const qtyPrefix = qty > 1 ? `${qty}x ` : '';
      const modelSuffix = item.deviceModel ? ` (${item.deviceModel})` : '';
      const priceLabel =
        item.price > 0 ? formatBRLCents(item.price * qty) : 'Sob orçamento';

      lines.push(
        `🔧 *Produto/Serviço:* ${qtyPrefix}${item.serviceName}${modelSuffix}`,
        '',
        `💰 *Valor:* ${priceLabel}`
      );
    } else {
      const itemLines = state.cart.map((item) => {
        const qty = Math.max(1, itemQuantities[item.id] ?? 1);
        const priceLabel =
          item.price > 0 ? formatBRLCents(item.price * qty) : 'Sob orçamento';
        const qtyPrefix = qty > 1 ? `${qty}x ` : '';
        const modelSuffix = item.deviceModel ? ` (${item.deviceModel})` : '';
        return `• ${qtyPrefix}${item.serviceName}${modelSuffix} — ${priceLabel}`;
      });

      lines.push(
        '🔧 *Produtos/Serviços:*',
        ...itemLines,
        '',
        `💰 *Valor:* ${subtotal > 0 ? formatBRLCents(subtotal) : 'Sob orçamento'}`
      );
    }

    lines.push('');

    if (deliveryMode === 'retirada') {
      lines.push(
        '🏪 *Recebimento:* Retirar na loja',
        `📍 Local: ${storeName} — ${storeNeighborhood}, ${cityName} - MA`
      );
    } else {
      lines.push(
        `🚚 *Recebimento:* Entrega (${selectedDeliveryOption.feeLabel})`,
        `📍 Local: ${selectedDeliveryOption.label}, ${cityName} - MA`
      );
    }

    lines.push('', `💳 *Pagamento:* ${paymentMethod}`);

    if (appliedCoupon && couponDiscount > 0) {
      lines.push(
        '',
        `🏷️ *Cupom:* ${appliedCoupon} (-${formatBRLCents(couponDiscount)})`
      );
    }

    lines.push(
      '',
      `🧾 *Total: ${subtotal > 0 ? formatBRLCents(finalTotal) : 'Sob orçamento'}*`,
      '',
      '✅ Aguardo a confirmação do pedido. Obrigado!'
    );

    return lines.join('\n');
  }, [
    state.cart,
    itemQuantities,
    primaryStore?.name,
    primaryStore?.neighborhood,
    deliveryMode,
    selectedDeliveryOption.label,
    selectedDeliveryOption.feeLabel,
    cityName,
    paymentMethod,
    appliedCoupon,
    couponDiscount,
    subtotal,
    finalTotal,
  ]);

  const whatsappUrl = useMemo(
    () =>
      buildWhatsAppUrl(
        primaryStore?.whatsapp ?? '5599981103344',
        whatsappMessage
      ),
    [primaryStore?.whatsapp, whatsappMessage]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (trackingOrderId) {
        playNotificationSound('tap', soundMuted);
        setTrackingOrderId(null);
      } else if (whatsappSheetOpen) {
        playNotificationSound('tap', soundMuted);
        setWhatsappSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [whatsappSheetOpen, trackingOrderId, soundMuted]);

  const buildOrderWhatsAppUrl = (ord: Order) => {
    const store = state.stores.find((s) => s.id === ord.storeId);
    const phone = store?.whatsapp ?? '5599991245501';
    const msg = [
      `Olá, ${ord.storeName}! Estou acompanhando meu pedido #${ord.code} pela ZUNET:`,
      `• Item: ${ord.serviceName}`,
      `• Valor: ${ord.total > 0 ? formatBRL(ord.total) : 'Sob orçamento'}`,
      `Gostaria de uma atualização sobre o andamento.`,
    ].join('\n');
    return buildWhatsAppUrl(phone, msg);
  };

  const handleToggleSound = () => {
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    if (!nextMuted) {
      playNotificationSound('tap', false);
    }
  };

  const handleSwitchSubTab = (next: 'itens' | 'pedidos') => {
    setBagSubTab(next);
    playNotificationSound('tap', soundMuted);
  };

  const handleRemoveItem = (item: CartItem) => {
    setLastRemovedItem(item);
    removeFromCart(item.id);
    playNotificationSound('tap', soundMuted);
  };

  const handleRestoreItem = () => {
    if (!lastRemovedItem) return;
    restoreCartItem(lastRemovedItem);
    setLastRemovedItem(null);
    playNotificationSound('success', soundMuted);
  };

  const handleSelectDeliveryMode = (mode: DeliveryMode) => {
    setDeliveryMode(mode);
    playNotificationSound('tap', soundMuted);
  };

  const handleSelectNeighborhood = (id: string) => {
    setSelectedNeighborhood(id);
    playNotificationSound('tap', soundMuted);
  };

  const handleApplyCoupon = (rawCode?: string) => {
    const normalized = (rawCode ?? couponInput).trim().toUpperCase();
    if (!normalized) {
      setCouponError('Digite um código de cupom.');
      return;
    }
    if (!VALID_COUPONS[normalized]) {
      setCouponError('Cupom inválido. Experimente ZUNET10.');
      playNotificationSound('tap', soundMuted);
      return;
    }
    setAppliedCoupon(normalized);
    setCouponInput(normalized);
    setCouponError(null);
    setCouponOpen(false);
    playNotificationSound('success', soundMuted);
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError(null);
    playNotificationSound('tap', soundMuted);
  };

  const handleOpenWhatsAppSheet = () => {
    playNotificationSound('pop', soundMuted);
    setWhatsappSheetOpen(true);
  };

  const handleConfirmWhatsAppOrder = (openedWhatsApp = true) => {
    playNotificationSound('success', soundMuted);
    if (state.cart.length > 0) {
      checkoutCart({
        deliveryMode,
        deliveryAddress:
          deliveryMode === 'entrega'
            ? `${selectedDeliveryOption.label} — ${cityName} - MA`
            : undefined,
        paymentMethod,
        deliveryFee,
        discountAmount: couponDiscount,
        couponCode: appliedCoupon ?? undefined,
      });
      setAppliedCoupon(null);
      setCouponInput('');
      setLastRemovedItem(null);
      setWhatsappSheetOpen(false);
      setBagSubTab('pedidos');
      onShowToast(
        openedWhatsApp
          ? 'Pedido registrado e enviado à loja! Abrindo WhatsApp...'
          : 'Pedido registrado em Meus pedidos e enviado à loja.'
      );
    } else if (openedWhatsApp) {
      setWhatsappSheetOpen(false);
      onShowToast('Abrindo WhatsApp da loja para confirmar seu pedido...');
    } else {
      setWhatsappSheetOpen(false);
      onGoToAuth();
    }
  };

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F9FA]">
      {/* Cabeçalho Fixo + Controle Segmentado */}
      <header className="shrink-0 bg-[#FFFFFF] border-b border-[#E5E7EB] px-4 zunet-header-safe-top pb-3 z-10">
        <div className="flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                playNotificationSound('tap', soundMuted);
                onBackHome();
              }}
              aria-label="Voltar ao início"
              className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center rounded-full text-[#111111] hover:bg-[#F3F4F6] active:scale-95 transition-all shrink-0"
            >
              <ChevronLeft size={22} strokeWidth={2.2} />
            </button>
            <h1 className="text-[19px] font-extrabold tracking-[-0.45px] text-[#111111] truncate">
              Sacola
            </h1>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundMuted ? 'Ativar som' : 'Mutar som'}
            title={
              soundMuted
                ? 'Som mutado — toque para ativar'
                : 'Som ativo — toque para mutar'
            }
            className={`w-[40px] h-[40px] rounded-xl border flex items-center justify-center transition-all active:scale-95 shrink-0 ${
              soundMuted
                ? 'bg-[#F3F4F6] border-[#E5E7EB] text-[#6B7280]'
                : 'bg-[#FFFFFF] border-[#E5E7EB] text-[#111111] hover:bg-[#F8F9FA]'
            }`}
          >
            {soundMuted ? (
              <VolumeX size={17} strokeWidth={2} />
            ) : (
              <Volume2 size={17} strokeWidth={2} />
            )}
          </button>
        </div>

        {/* Abas Segmentadas Pill */}
        <div
          role="tablist"
          aria-label="Seções da Sacola"
          className="flex gap-1 bg-[#F1F5F9] border border-[#E2E8F0] rounded-full p-1 mt-2.5"
        >
          <button
            role="tab"
            aria-selected={bagSubTab === 'itens'}
            type="button"
            onClick={() => handleSwitchSubTab('itens')}
            className={`flex-1 h-[42px] rounded-full text-[13.5px] transition-all tabular-nums inline-flex items-center justify-center gap-1.5 ${
              bagSubTab === 'itens'
                ? 'bg-[#09090B] text-[#FFFFFF] font-bold shadow-[0_2px_6px_rgba(9,9,11,0.18)]'
                : 'text-[#475569] font-semibold hover:text-[#09090B]'
            }`}
          >
            <ShoppingBag size={15} strokeWidth={2.2} className="shrink-0" />
            <span>Itens ({totalItemUnits})</span>
          </button>
          <button
            role="tab"
            aria-selected={bagSubTab === 'pedidos'}
            type="button"
            onClick={() => handleSwitchSubTab('pedidos')}
            className={`flex-1 h-[42px] rounded-full text-[13.5px] transition-all tabular-nums inline-flex items-center justify-center gap-1.5 ${
              bagSubTab === 'pedidos'
                ? 'bg-[#09090B] text-[#FFFFFF] font-bold shadow-[0_2px_6px_rgba(9,9,11,0.18)]'
                : 'text-[#475569] font-semibold hover:text-[#09090B]'
            }`}
          >
            <Package size={15} strokeWidth={2.2} className="shrink-0" />
            <span>Meus pedidos ({clientOrders.length})</span>
          </button>
        </div>
      </header>

      {/* Conteúdo Rolável */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-8">
        {bagSubTab === 'itens' ? (
          state.cart.length === 0 ? (
            <div className="mt-4 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 text-center">
              <div className="w-12 h-12 rounded-2xl bg-[#F3F4F6] text-[#111111] mx-auto flex items-center justify-center">
                <ShoppingBag size={21} strokeWidth={2} />
              </div>
              <h2 className="text-[16px] font-extrabold text-[#111111] mt-3.5">
                Sua sacola está vazia
              </h2>
              <p className="text-[13px] text-[#6B7280] mt-1 max-w-[280px] mx-auto leading-relaxed">
                {lastRemovedItem
                  ? `Você removeu ${lastRemovedItem.serviceName}. Deseja restaurar ou explorar outras ofertas em ${cityName}?`
                  : `Escolha um aparelho, acessório ou reparo nas lojas verificadas de ${cityName}.`}
              </p>

              <div className="mt-5 space-y-2.5">
                {lastRemovedItem && (
                  <button
                    type="button"
                    onClick={handleRestoreItem}
                    className="w-full h-[48px] rounded-xl bg-[#111111] hover:bg-[#262626] text-[#FFFFFF] text-[14px] font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                  >
                    <RotateCcw size={16} strokeWidth={2.2} />
                    <span>Restaurar {lastRemovedItem.serviceName}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playNotificationSound('tap', soundMuted);
                    onBackHome();
                  }}
                  className={`w-full h-[46px] rounded-xl text-[14px] font-bold active:scale-[0.98] transition-all ${
                    lastRemovedItem
                      ? 'bg-[#FFFFFF] border border-[#E5E7EB] text-[#111111] hover:bg-[#F8F9FA]'
                      : 'bg-[#A8242C] hover:bg-[#8E1D24] text-[#FFFFFF]'
                  }`}
                >
                  Explorar lojas
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Cards dos Produtos na Sacola */}
              {state.cart.map((item) => {
                const store = state.stores.find((s) => s.id === item.storeId);
                const tags = deriveItemTags(item);
                const ratingLabel = (store?.rating ?? 4.8).toFixed(1);
                const qty = getItemQty(item.id);
                const itemSubtotal = item.price * qty;

                return (
                  <article
                    key={item.id}
                    className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-[24px] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                  >
                    <div className="flex items-start gap-3.5">
                      {/* Miniatura visual do aparelho */}
                      <div className="w-[74px] h-[88px] rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] overflow-hidden shrink-0 flex items-center justify-center p-1.5">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.serviceName}
                            className="w-full h-full object-cover rounded-xl"
                          />
                        ) : (
                          <div className="w-[46px] h-[68px] rounded-[12px] bg-[#0F172A] p-[3px] shadow-xs flex flex-col">
                            <div className="w-full h-full rounded-[9px] bg-gradient-to-br from-[#60A5FA] via-[#4F46E5] to-[#1E3A8A] p-1.5 flex flex-col justify-start">
                              <div className="w-1.5 h-1.5 rounded-full bg-white/75 mb-1" />
                              <div className="w-1.5 h-1.5 rounded-full bg-white/55 mb-1" />
                              <div className="w-1.5 h-1.5 rounded-full bg-white/40" />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="text-[16.5px] font-extrabold text-[#09090B] leading-snug tracking-[-0.25px]">
                            {item.serviceName}
                          </h2>
                          <button
                            type="button"
                            aria-label={`Remover ${item.serviceName}`}
                            onClick={() => handleRemoveItem(item)}
                            className="w-[38px] h-[38px] -mr-2 -mt-1.5 rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#B91C1C] hover:bg-[#FEF2F2] active:scale-95 transition-all shrink-0"
                          >
                            <Trash2 size={18} strokeWidth={1.9} />
                          </button>
                        </div>

                        {/* Loja + Avaliação + Verificada */}
                        <div className="flex items-center gap-1.5 flex-wrap text-[13px] mt-0.5">
                          <span className="font-semibold text-[#475569]">
                            {store?.name ?? 'Loja selecionada'}
                          </span>
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#09090B] tabular-nums">
                            <span>{ratingLabel}</span>
                            <Star size={12.5} className="fill-[#09090B] text-[#09090B]" />
                          </span>
                          <span className="text-[#CBD5E1]">•</span>
                          <span className="inline-flex items-center gap-1 text-[#059669] font-bold">
                            <CheckCircle2 size={14} strokeWidth={2.3} />
                            <span>Verificada</span>
                          </span>
                        </div>

                        {/* Tags escaneáveis */}
                        {tags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-2.5">
                            {tags.map((tag) => (
                              <span
                                key={tag}
                                className="px-2.5 py-1 rounded-lg bg-[#F1F5F9] text-[#334155] text-[11.5px] font-semibold"
                              >
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Preço + Garantia + Stepper de Quantidade */}
                    <div className="mt-4 pt-3.5 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[21px] font-extrabold text-[#09090B] tracking-[-0.4px] tabular-nums leading-none">
                          {itemSubtotal > 0 ? formatBRL(itemSubtotal) : 'Sob orçamento'}
                        </div>
                        <span className="inline-flex items-center gap-1.5 mt-2 px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#047857] text-[12px] font-bold">
                          <ShieldCheck size={14} strokeWidth={2.3} />
                          <span>{item.warrantyDays} dias de garantia</span>
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Diminuir quantidade de ${item.serviceName}`}
                          onClick={() => handleAdjustQty(item, -1)}
                          className="w-[36px] h-[36px] rounded-xl bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#09090B] flex items-center justify-center shadow-xs active:scale-95 transition-all"
                        >
                          <Minus size={15} strokeWidth={2.5} />
                        </button>
                        <span className="min-w-[28px] text-center text-[15px] font-extrabold text-[#09090B] tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Aumentar quantidade de ${item.serviceName}`}
                          onClick={() => handleAdjustQty(item, 1)}
                          className="w-[36px] h-[36px] rounded-xl bg-[#FFFFFF] hover:bg-[#F1F5F9] text-[#09090B] flex items-center justify-center shadow-xs active:scale-95 transition-all"
                        >
                          <Plus size={15} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Card de Recebimento, Pagamento, Cupom e Resumo */}
              <section className="bg-[#FFFFFF] border border-[#E2E8F0] rounded-[24px] p-4 space-y-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
                {/* Recebimento */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15.5px] font-extrabold text-[#09090B]">
                      Recebimento
                    </h3>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[12px] font-bold tabular-nums ${
                        deliveryFee === 0
                          ? 'bg-[#ECFDF5] text-[#047857]'
                          : 'bg-[#F1F5F9] text-[#334155]'
                      }`}
                    >
                      {deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectDeliveryMode('retirada')}
                      className={`min-h-[58px] px-3 py-2 rounded-2xl text-[13.5px] font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                        deliveryMode === 'retirada'
                          ? 'bg-[#09090B] text-[#FFFFFF] shadow-[0_4px_12px_rgba(9,9,11,0.18)]'
                          : 'bg-[#FFFFFF] border border-[#E2E8F0] text-[#09090B] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <StoreIcon size={17} strokeWidth={2.1} className="shrink-0" />
                      <span className="leading-tight">Retirar na loja</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectDeliveryMode('entrega')}
                      className={`min-h-[58px] px-3 py-2 rounded-2xl text-[13.5px] font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                        deliveryMode === 'entrega'
                          ? 'bg-[#09090B] text-[#FFFFFF] shadow-[0_4px_12px_rgba(9,9,11,0.18)]'
                          : 'bg-[#FFFFFF] border border-[#E2E8F0] text-[#09090B] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <Truck size={17} strokeWidth={2.1} className="shrink-0" />
                      <span className="leading-tight text-left">Entrega em {cityName}</span>
                    </button>
                  </div>

                  {deliveryMode === 'retirada' ? (
                    <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl px-3.5 py-3 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FFFFFF] border border-[#E2E8F0] flex items-center justify-center text-[#09090B] shrink-0">
                        <MapPin size={18} strokeWidth={2.1} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[14px] font-extrabold text-[#09090B] truncate">
                          {primaryStore?.neighborhood ?? 'Centro'}, {cityName} – MA
                        </div>
                        <div className="text-[12.5px] text-[#64748B] flex items-center gap-1.5 mt-0.5 truncate">
                          <Clock size={13} className="shrink-0" />
                          <span className="truncate">
                            Pronto em até 30 min · {primaryStore?.name ?? 'Loja parceira'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-[12px] font-semibold text-[#64748B]">
                        Selecione o bairro de entrega em {cityName}:
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {BALSAS_DELIVERY_OPTIONS.map((opt) => {
                          const active = selectedNeighborhood === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleSelectNeighborhood(opt.id)}
                              className={`min-h-[48px] px-3 py-2 rounded-2xl border text-left transition-all active:scale-[0.98] ${
                                active
                                  ? 'bg-[#09090B]/[0.04] border-[#09090B] ring-1 ring-[#09090B]'
                                  : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#CBD5E1]'
                              }`}
                            >
                              <div className="text-[13px] font-bold text-[#09090B]">
                                {opt.label}
                              </div>
                              <div
                                className={`text-[11.5px] font-semibold tabular-nums ${
                                  opt.fee === 0 ? 'text-[#059669]' : 'text-[#64748B]'
                                }`}
                              >
                                {opt.feeLabel}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Pagamento */}
                <div className="pt-3.5 border-t border-[#F1F5F9] space-y-2.5">
                  <h3 className="text-[15.5px] font-extrabold text-[#09090B]">
                    Pagamento
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setPaymentPickerOpen((prev) => !prev);
                      playNotificationSound('tap', soundMuted);
                    }}
                    className="w-full min-h-[52px] px-3.5 py-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] flex items-center justify-between gap-2 text-left transition-colors"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {paymentMethod.startsWith('Pix') ? (
                        <span className="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#047857] text-[11px] font-extrabold tracking-wide shrink-0">
                          PIX
                        </span>
                      ) : (
                        <CreditCard size={17} className="text-[#09090B] shrink-0" />
                      )}
                      <span className="text-[14px] font-bold text-[#09090B] truncate">
                        {paymentMethod}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#475569] shrink-0">
                      <span>Trocar</span>
                      <ChevronDown
                        size={16}
                        className={`transition-transform ${paymentPickerOpen ? 'rotate-180' : ''}`}
                      />
                    </span>
                  </button>

                  {paymentPickerOpen && (
                    <div className="space-y-1.5 pt-0.5">
                      {PAYMENT_OPTIONS.map((opt) => {
                        const active = paymentMethod === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => {
                              setPaymentMethod(opt);
                              setPaymentPickerOpen(false);
                              playNotificationSound('tap', soundMuted);
                            }}
                            className={`w-full min-h-[44px] px-3.5 rounded-xl border text-left text-[13.5px] font-semibold flex items-center justify-between transition-colors ${
                              active
                                ? 'bg-[#FFF5F5] border-[#B91C1C] text-[#B91C1C]'
                                : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#09090B]'
                            }`}
                          >
                            <span>{opt}</span>
                            {active && <Check size={16} strokeWidth={2.5} />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Cupom de Desconto */}
                <div className="border-t border-[#F1F5F9] pt-3.5">
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between gap-2 bg-[#ECFDF5] border border-[#A7F3D0] rounded-2xl px-3.5 py-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Tag size={15} className="text-[#059669] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[12.5px] font-bold text-[#065F46] truncate">
                            Cupom {appliedCoupon} aplicado
                          </div>
                          <div className="text-[11.5px] font-semibold text-[#059669] tabular-nums">
                            -{formatBRL(couponDiscount)} no total
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="h-[34px] px-2.5 rounded-lg text-[12px] font-bold text-[#065F46] hover:bg-[#D1FAE5] transition-colors shrink-0"
                      >
                        Remover
                      </button>
                    </div>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setCouponOpen((prev) => !prev);
                          playNotificationSound('tap', soundMuted);
                        }}
                        className="w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] transition-colors"
                      >
                        <span className="flex items-center gap-2 text-[13px] font-bold text-[#09090B]">
                          <Tag size={15} className="text-[#059669]" />
                          <span>Adicionar cupom de desconto</span>
                        </span>
                        <ChevronRight
                          size={16}
                          className={`text-[#64748B] transition-transform ${
                            couponOpen ? 'rotate-90' : ''
                          }`}
                        />
                      </button>

                      {couponOpen && (
                        <div className="mt-2.5 space-y-2">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={couponInput}
                              onChange={(e) => {
                                setCouponInput(e.target.value.toUpperCase());
                                setCouponError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleApplyCoupon();
                                }
                              }}
                              placeholder="Digite o código (ex: ZUNET10)"
                              aria-label="Código do cupom"
                              className="flex-1 min-w-0 h-[44px] px-3 rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[14px] font-semibold text-[#09090B] uppercase outline-none focus:border-[#09090B]"
                            />
                            <button
                              type="button"
                              onClick={() => handleApplyCoupon()}
                              className="h-[44px] px-4 rounded-xl bg-[#09090B] hover:bg-[#27272A] text-[#FFFFFF] text-[13px] font-bold shrink-0 active:scale-95 transition-all"
                            >
                              Aplicar
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2 bg-[#F8FAFC] border border-dashed border-[#CBD5E1] rounded-xl px-3 py-2">
                            <span className="text-[12px] text-[#64748B]">
                              Cupom disponível:{' '}
                              <strong className="font-bold text-[#09090B]">ZUNET10</strong> (-R$ 120)
                            </span>
                            <button
                              type="button"
                              onClick={() => handleApplyCoupon('ZUNET10')}
                              className="h-[30px] px-2.5 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#059669] text-[12px] font-bold transition-colors shrink-0"
                            >
                              Aplicar ZUNET10
                            </button>
                          </div>

                          {couponError && (
                            <p className="text-[12px] font-semibold text-[#B91C1C]">
                              {couponError}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Resumo Financeiro */}
                <div className="border-t border-[#E2E8F0] pt-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[13.5px]">
                    <span className="text-[#64748B]">Subtotal</span>
                    <span className="font-semibold text-[#09090B] tabular-nums">
                      {subtotal > 0 ? formatBRL(subtotal) : 'Sob orçamento'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[13.5px]">
                    <span className="text-[#64748B]">
                      {deliveryMode === 'retirada'
                        ? 'Retirada na loja'
                        : `Entrega (${selectedDeliveryOption.label})`}
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        deliveryFee === 0 ? 'text-[#059669]' : 'text-[#09090B]'
                      }`}
                    >
                      {deliveryFee === 0 ? 'Grátis' : formatBRL(deliveryFee)}
                    </span>
                  </div>

                  {couponDiscount > 0 && (
                    <div className="flex items-center justify-between text-[13.5px]">
                      <span className="text-[#059669] font-medium">
                        Desconto cupom ({appliedCoupon})
                      </span>
                      <span className="font-bold text-[#059669] tabular-nums">
                        -{formatBRL(couponDiscount)}
                      </span>
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between">
                    <span className="text-[15.5px] font-bold text-[#09090B]">Total</span>
                    <strong className="text-[20px] font-extrabold text-[#09090B] tracking-[-0.4px] tabular-nums">
                      {subtotal > 0 ? formatBRL(finalTotal) : 'Sob orçamento'}
                    </strong>
                  </div>
                </div>
              </section>
            </div>
          )
        ) : isGuest ? (
          <div className="mt-4 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F3F4F6] text-[#111111] mx-auto flex items-center justify-center">
              <ShoppingBag size={21} />
            </div>
            <h2 className="text-[15.5px] font-bold text-[#111111] mt-3.5">
              Entre para acompanhar seus pedidos
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-1 leading-relaxed">
              Faça login ou crie uma conta gratuita na ZUNET para acompanhar suas compras e reparos.
            </p>
            <button
              type="button"
              onClick={onGoToAuth}
              className="w-full h-[46px] mt-4 rounded-xl bg-[#A8242C] hover:bg-[#8E1D24] text-[#FFFFFF] text-[14px] font-bold"
            >
              Entrar ou criar conta
            </button>
          </div>
        ) : clientOrders.length === 0 ? (
          <div className="mt-4 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F3F4F6] text-[#111111] mx-auto flex items-center justify-center">
              <ShoppingBag size={21} />
            </div>
            <h2 className="text-[15.5px] font-bold text-[#111111] mt-3.5">
              Nenhum pedido ainda
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-1 leading-relaxed">
              Seus pedidos e reparos aparecerão aqui com atualização em tempo real.
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="w-full h-[46px] mt-4 rounded-xl bg-[#111111] text-[#FFFFFF] text-[14px] font-bold"
            >
              Explorar lojas
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {/* Filtros Rápidos de Status */}
            <div
              role="tablist"
              aria-label="Filtrar pedidos por status"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
            >
              {(
                [
                  { id: 'todos', label: 'Todos', count: orderCounts.todos },
                  {
                    id: 'andamento',
                    label: 'Em andamento',
                    count: orderCounts.andamento,
                  },
                  {
                    id: 'concluidos',
                    label: 'Concluídos',
                    count: orderCounts.concluidos,
                  },
                ] as const
              ).map((pill) => {
                const active = orderFilter === pill.id;
                const PillIcon =
                  pill.id === 'todos'
                    ? Layers
                    : pill.id === 'andamento'
                    ? Clock
                    : CheckCircle2;
                const iconColorClass = active
                  ? 'text-[#FFFFFF]'
                  : pill.id === 'andamento'
                  ? 'text-[#3B82F6]'
                  : pill.id === 'concluidos'
                  ? 'text-[#10B981]'
                  : 'text-[#6B7280]';
                return (
                  <button
                    key={pill.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => {
                      setOrderFilter(pill.id);
                      playNotificationSound('tap', soundMuted);
                    }}
                    className={`h-[36px] px-3.5 rounded-full text-[12.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-95 tabular-nums ${
                      active
                        ? 'bg-[#111111] text-[#FFFFFF] shadow-[0_2px_6px_rgba(17,17,17,0.16)]'
                        : 'bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] hover:border-[#D1D5DB]'
                    }`}
                  >
                    <PillIcon
                      size={13.5}
                      strokeWidth={2.2}
                      className={`shrink-0 ${iconColorClass}`}
                    />
                    <span>{pill.label}</span>
                    <span className={active ? 'text-white/80' : 'text-[#6B7280]'}>
                      ({pill.count})
                    </span>
                  </button>
                );
              })}
            </div>

            {filteredOrders.length === 0 ? (
              <div className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-6 text-center">
                <div className="w-11 h-11 rounded-2xl bg-[#F3F4F6] text-[#111111] mx-auto flex items-center justify-center">
                  <ShoppingBag size={19} />
                </div>
                <p className="text-[14px] font-bold text-[#111111] mt-3">
                  Nenhum pedido neste filtro
                </p>
                <p className="text-[12.5px] text-[#6B7280] mt-1">
                  Toque em &ldquo;Todos&rdquo; para visualizar o histórico completo.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((ord) => {
                  const meta = getOrderVisualMeta(ord.status, ord.deliveryMode);
                  const liveProductImg = storeProducts.find((p) => p.id === ord.serviceId)?.imageUrl;
                  const thumb = liveProductImg || getProductThumbnail(ord.serviceId, ord.serviceName);
                  const isRepair =
                    ord.serviceName.toLowerCase().includes('troca') ||
                    ord.serviceName.toLowerCase().includes('reparo');
                  const orderWaUrl = buildOrderWhatsAppUrl(ord);

                  return (
                    <article
                      key={ord.id}
                      className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-4 shadow-[0_1px_2px_rgba(17,17,17,0.03)]"
                    >
                      <div className="flex items-start gap-3">
                        {/* Miniatura visual do produto */}
                        <div className="w-[64px] h-[64px] rounded-xl bg-[#F3F4F6] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                          {thumb ? (
                            <img
                              src={thumb}
                              alt={ord.serviceName}
                              className="w-full h-full object-cover"
                            />
                          ) : isRepair ? (
                            <Wrench
                              size={24}
                              strokeWidth={1.8}
                              className="text-[#3B82F6]"
                            />
                          ) : (
                            <Smartphone
                              size={24}
                              strokeWidth={1.8}
                              className="text-[#111111]"
                            />
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-extrabold text-[#6B7280] tabular-nums">
                              #{ord.code}
                            </span>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>

                          <h3 className="text-[15px] font-extrabold text-[#111111] leading-snug truncate mt-0.5">
                            {ord.serviceName}
                          </h3>

                          <div className="text-[12.5px] text-[#6B7280] mt-1 flex items-center gap-1.5 flex-wrap tabular-nums">
                            <span className="font-semibold text-[#111111]">
                              {ord.storeName}
                            </span>
                            <span>·</span>
                            <span className="font-extrabold text-[#111111]">
                              {ord.total > 0
                                ? formatBRL(ord.total)
                                : 'Sob orçamento'}
                            </span>
                            <span>·</span>
                            <span>{formatShortDate(ord.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Mini-barra de progresso visual de 3 etapas */}
                      <div className="mt-3.5 pt-3 border-t border-[#F3F4F6]">
                        <div className="flex items-center justify-between text-[11.5px] mb-1.5">
                          <span className="font-semibold text-[#6B7280]">
                            {meta.progressText}
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              meta.isCompleted
                                ? 'text-[#10B981]'
                                : 'text-[#111111]'
                            }`}
                          >
                            {meta.isCompleted
                              ? '100%'
                              : `${Math.round((meta.filledSteps / 3) * 100)}%`}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {[1, 2, 3].map((step) => (
                            <div
                              key={step}
                              className={`h-[5px] rounded-full transition-colors ${
                                step <= meta.filledSteps
                                  ? meta.progressColor
                                  : 'bg-[#E5E7EB]'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      {/* Dois botões de ação na base do card */}
                      <div className="mt-3.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            playNotificationSound('pop', soundMuted);
                            setTrackingOrderId(ord.id);
                          }}
                          className="flex-1 h-[42px] px-4 rounded-xl bg-[#111111] hover:bg-[#262626] text-[#FFFFFF] text-[13px] font-bold active:scale-[0.98] transition-all"
                        >
                          Acompanhar
                        </button>

                        <a
                          href={orderWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            playNotificationSound('tap', soundMuted);
                            onShowToast(
                              `Abrindo WhatsApp com ${ord.storeName} (Pedido #${ord.code})...`
                            );
                          }}
                          className="h-[42px] px-3.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#059669] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all shrink-0"
                        >
                          <WhatsAppIcon size={15} />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Barra Fixa de Finalização (matching mockup "Finalizar pedido via Pix · R$ X") */}
      {bagSubTab === 'itens' && state.cart.length > 0 && (
        <div className="shrink-0 px-3.5 pt-2.5 pb-[32px] bg-[var(--z-surface)] border-t border-[var(--z-border)] z-20">
          <button
            type="button"
            onClick={handleOpenWhatsAppSheet}
            className="w-full h-[46px] rounded-[14px] bg-[#B01E23] hover:bg-[#8E1519] active:scale-[0.985] text-[#FFFFFF] px-4 flex items-center justify-between gap-2 shadow-[0_4px_12px_rgba(176,30,35,0.22)] transition-all"
          >
            <span className="text-[13.5px] font-bold tracking-[-0.1px] truncate">
              {paymentMethod.startsWith('Pix')
                ? 'Finalizar pedido via Pix'
                : paymentMethod.startsWith('Cartão')
                ? 'Finalizar pedido no Cartão'
                : 'Finalizar pedido'}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-black/22 text-[#FFFFFF] text-[12.5px] font-extrabold tabular-nums shrink-0">
              {subtotal > 0 ? formatBRL(finalTotal) : 'Orçamento'}
            </span>
          </button>
        </div>
      )}

      {/* Bottom-Sheet de Confirmação WhatsApp */}
      {whatsappSheetOpen && (
        <div
          className="absolute inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[2px] zunet-overlay-enter"
          onClick={() => {
            playNotificationSound('tap', soundMuted);
            setWhatsappSheetOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar compra no WhatsApp"
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FFFFFF] rounded-t-[28px] px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(17,17,17,0.2)] max-h-[88%] overflow-y-auto zunet-sheet-enter"
          >
            <div className="w-10 h-1.5 rounded-full bg-[#D1D5DB] mx-auto mb-4" />

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#ECFDF5] text-[#10B981] flex items-center justify-center shrink-0">
                  <WhatsAppIcon size={22} />
                </div>
                <div>
                  <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#10B981]">
                    Confirmação rápida
                  </div>
                  <h2 className="text-[17px] font-extrabold text-[#111111] tracking-[-0.3px]">
                    Enviar pedido para {primaryStore?.name ?? 'Loja selecionada'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar confirmação"
                onClick={() => {
                  playNotificationSound('tap', soundMuted);
                  setWhatsappSheetOpen(false);
                }}
                className="w-9 h-9 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111111] flex items-center justify-center shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Prévia da Mensagem Formatada */}
            <div className="mt-4 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-4">
              <div className="text-[11.5px] font-bold uppercase tracking-[0.06em] text-[#6B7280] mb-2">
                Resumo da mensagem
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[13px] text-[#111111] leading-relaxed">
                {whatsappMessage}
              </pre>
            </div>

            {/* Resumo Rápido do Valor */}
            <div className="mt-3 flex items-center justify-between px-1 text-[14px]">
              <span className="text-[#6B7280] font-medium">
                Valor total a confirmar
              </span>
              <strong className="text-[18px] font-extrabold text-[#111111] tabular-nums">
                {subtotal > 0 ? formatBRL(finalTotal) : 'Sob orçamento'}
              </strong>
            </div>

            <div className="mt-4 space-y-2.5">
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleConfirmWhatsAppOrder(true)}
                className="w-full h-[52px] rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.985] text-[#FFFFFF] text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(16,185,129,0.26)] transition-all"
              >
                <WhatsAppIcon size={19} />
                <span>Abrir WhatsApp agora</span>
              </a>

              <button
                type="button"
                onClick={() => handleConfirmWhatsAppOrder(false)}
                className="w-full h-[44px] rounded-xl bg-[#FFFFFF] hover:bg-[#F8F9FA] border border-[#E5E7EB] text-[#111111] text-[13.5px] font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all"
              >
                <Check size={15} strokeWidth={2.4} className="text-[#10B981]" />
                <span>
                  {isGuest
                    ? 'Entrar para registrar em Meus pedidos'
                    : `Registrar em Meus pedidos (${clientOrders.length + 1})`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Sheet de Acompanhamento de Pedido (sem QR Code / sem PIN) */}
      {trackingOrder && (() => {
        const meta = getOrderVisualMeta(
          trackingOrder.status,
          trackingOrder.deliveryMode
        );
        const liveTrackingImg = storeProducts.find((p) => p.id === trackingOrder.serviceId)?.imageUrl;
        const thumb =
          liveTrackingImg ||
          getProductThumbnail(
            trackingOrder.serviceId,
            trackingOrder.serviceName
          );
        const waUrl = buildOrderWhatsAppUrl(trackingOrder);
        const isDelivered = trackingOrder.status === 'entregue';
        const isInProgress =
          trackingOrder.status !== 'entregue' &&
          trackingOrder.status !== 'cancelado';

        const receivedTime =
          trackingOrder.statusHistory.find((h) => h.status === 'recebido')
            ?.timestamp ?? formatShortDate(trackingOrder.createdAt);
        const prepTime =
          trackingOrder.statusHistory.find(
            (h) => h.status === 'diagnostico' || h.status === 'em_reparo'
          )?.timestamp;
        const readyTime =
          trackingOrder.statusHistory.find(
            (h) => h.status === 'pronto' || h.status === 'entregue'
          )?.timestamp;

        const verticalSteps = [
          {
            title: 'Pedido recebido',
            subtitle: `${trackingOrder.storeName} confirmou o recebimento`,
            time: receivedTime,
            reached: meta.filledSteps >= 1,
            completed: meta.filledSteps >= 2 || isDelivered,
          },
          {
            title: 'Em separação / preparo',
            subtitle: 'Conferência técnica, limpeza e testes finais',
            time: prepTime ?? (meta.filledSteps >= 2 ? 'Em andamento' : 'Aguardando'),
            reached: meta.filledSteps >= 2,
            completed: meta.filledSteps >= 3 || isDelivered,
          },
          {
            title: isDelivered
              ? 'Entregue e confirmado'
              : trackingOrder.deliveryMode === 'entrega'
              ? 'Pronto para entrega'
              : 'Pronto para retirada na loja',
            subtitle: isDelivered
              ? 'Recebimento confirmado com garantia ativa'
              : trackingOrder.deliveryMode === 'entrega'
              ? `Envio para ${trackingOrder.deliveryAddress ?? `${cityName} - MA`}`
              : `Disponível no balcão da ${trackingOrder.storeName}`,
            time: readyTime ?? 'Em breve',
            reached: meta.filledSteps >= 3,
            completed: isDelivered,
          },
        ];

        return (
          <div
            className="absolute inset-0 z-50 flex flex-col justify-end bg-black/45 backdrop-blur-[2px] zunet-overlay-enter"
            onClick={() => {
              playNotificationSound('tap', soundMuted);
              setTrackingOrderId(null);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Acompanhar pedido #${trackingOrder.code}`}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#FFFFFF] rounded-t-[28px] px-5 pt-2.5 pb-[max(24px,env(safe-area-inset-bottom))] shadow-[0_-12px_40px_rgba(17,17,17,0.2)] max-h-[88%] overflow-y-auto zunet-sheet-enter"
            >
              <div className="w-10 h-1.5 rounded-full bg-[#D1D5DB] mx-auto mb-4" />

              {/* Cabeçalho do Bottom-Sheet */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[13px] font-extrabold text-[#6B7280] tabular-nums">
                      Pedido #{trackingOrder.code}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                  </div>
                  <h2 className="text-[17.5px] font-extrabold text-[#111111] tracking-[-0.3px] mt-1 leading-snug">
                    {trackingOrder.serviceName}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Fechar acompanhamento"
                  onClick={() => {
                    playNotificationSound('tap', soundMuted);
                    setTrackingOrderId(null);
                  }}
                  className="w-9 h-9 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111111] flex items-center justify-center shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Card resumo do item */}
              <div className="mt-3.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl p-3 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-[#FFFFFF] border border-[#E5E7EB] overflow-hidden shrink-0 flex items-center justify-center">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={trackingOrder.serviceName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Smartphone size={20} className="text-[#111111]" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-bold text-[#111111] truncate">
                    {trackingOrder.storeName}
                  </div>
                  <div className="text-[12px] text-[#6B7280] truncate">
                    {trackingOrder.deviceModel}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[15px] font-extrabold text-[#111111] tabular-nums">
                    {trackingOrder.total > 0
                      ? formatBRL(trackingOrder.total)
                      : 'Orçamento'}
                  </div>
                  <div className="text-[11px] text-[#6B7280] tabular-nums">
                    {formatShortDate(trackingOrder.createdAt)}
                  </div>
                </div>
              </div>

              {/* Linha do Tempo Vertical (Stepper) */}
              <div className="mt-4 bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3.5">
                  <span className="text-[12.5px] font-bold text-[#111111]">
                    Andamento do pedido
                  </span>
                  <span
                    className={`text-[12px] font-bold tabular-nums ${
                      isDelivered ? 'text-[#10B981]' : 'text-[#3B82F6]'
                    }`}
                  >
                    {isDelivered
                      ? '100% concluído'
                      : `Etapa ${meta.filledSteps} de 3`}
                  </span>
                </div>

                <div className="space-y-0">
                  {verticalSteps.map((step, idx) => {
                    const isLast = idx === verticalSteps.length - 1;
                    const circleClass = step.completed
                      ? 'bg-[#10B981] text-[#FFFFFF]'
                      : step.reached
                      ? 'bg-[#3B82F6] text-[#FFFFFF] ring-4 ring-[#3B82F6]/15'
                      : 'bg-[#E5E7EB] text-[#6B7280]';
                    const lineClass = step.completed
                      ? 'bg-[#10B981]'
                      : 'bg-[#E5E7EB]';

                    return (
                      <div key={step.title} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-colors ${circleClass}`}
                          >
                            {step.completed ? (
                              <Check size={13} strokeWidth={2.8} />
                            ) : (
                              idx + 1
                            )}
                          </div>
                          {!isLast && (
                            <div
                              className={`w-[2px] flex-1 min-h-[26px] my-1 rounded-full ${lineClass}`}
                            />
                          )}
                        </div>

                        <div className={`flex-1 min-w-0 ${isLast ? 'pb-0' : 'pb-3.5'}`}>
                          <div className="flex items-baseline justify-between gap-2">
                            <span
                              className={`text-[13.5px] leading-snug ${
                                step.reached
                                  ? 'font-bold text-[#111111]'
                                  : 'font-semibold text-[#6B7280]'
                              }`}
                            >
                              {step.title}
                            </span>
                            <span className="text-[11.5px] text-[#6B7280] font-medium whitespace-nowrap tabular-nums">
                              {step.time}
                            </span>
                          </div>
                          <p className="text-[12px] text-[#6B7280] mt-0.5 leading-snug">
                            {step.subtitle}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Resumo de Entrega e Pagamento */}
              <div className="mt-3.5 bg-[#F8F9FA] border border-[#E5E7EB] rounded-2xl divide-y divide-[#E5E7EB]">
                <div className="flex items-center justify-between px-3.5 py-2.5 text-[12.5px] gap-3">
                  <span className="text-[#6B7280] inline-flex items-center gap-1.5 shrink-0">
                    <Truck size={14} />
                    <span>Recebimento</span>
                  </span>
                  <span className="font-bold text-[#111111] text-right truncate">
                    {trackingOrder.deliveryMode === 'entrega'
                      ? trackingOrder.deliveryAddress ?? `Entrega em ${cityName}`
                      : 'Retirada na loja'}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 text-[12.5px] gap-3">
                  <span className="text-[#6B7280] inline-flex items-center gap-1.5 shrink-0">
                    <CreditCard size={14} />
                    <span>Pagamento</span>
                  </span>
                  <span className="font-bold text-[#111111] text-right truncate">
                    {trackingOrder.paymentMethod}
                  </span>
                </div>
                <div className="flex items-center justify-between px-3.5 py-2.5 text-[12.5px] gap-3">
                  <span className="text-[#6B7280] inline-flex items-center gap-1.5 shrink-0">
                    <ShieldCheck size={14} className="text-[#10B981]" />
                    <span>Garantia</span>
                  </span>
                  <span className="font-bold text-[#059669]">
                    {trackingOrder.warrantyDays} dias
                  </span>
                </div>
              </div>

              {/* Botões de Ação */}
              <div className="mt-4 space-y-2.5">
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    playNotificationSound('tap', soundMuted);
                    onShowToast(
                      `Redirecionando para o WhatsApp da ${trackingOrder.storeName}...`
                    );
                  }}
                  className="w-full h-[48px] rounded-xl bg-[#10B981] hover:bg-[#059669] active:scale-[0.985] text-[#FFFFFF] text-[14.5px] font-bold flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(16,185,129,0.24)] transition-all"
                >
                  <WhatsAppIcon size={18} />
                  <span>Falar com a loja no WhatsApp</span>
                </a>

                {isInProgress ? (
                  <button
                    type="button"
                    onClick={() => {
                      confirmOrderDelivered(trackingOrder.id);
                      playNotificationSound('success', soundMuted);
                      onShowToast(
                        `Recebimento do pedido #${trackingOrder.code} confirmado!`
                      );
                    }}
                    className="w-full h-[48px] rounded-xl bg-[#111111] hover:bg-[#262626] active:scale-[0.985] text-[#FFFFFF] text-[14.5px] font-bold flex items-center justify-center gap-2 transition-all"
                  >
                    <CheckCircle2 size={18} strokeWidth={2.2} />
                    <span>Confirmar recebimento</span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#065F46]">
                      <CheckCircle2 size={16} className="text-[#10B981]" />
                      <span>Pedido entregue e concluído</span>
                    </span>
                    {!trackingOrder.reviewed && (
                      <button
                        type="button"
                        onClick={() => {
                          const id = trackingOrder.id;
                          playNotificationSound('tap', soundMuted);
                          setTrackingOrderId(null);
                          onReviewOrder(id);
                        }}
                        className="text-[12px] font-extrabold text-[#065F46] underline underline-offset-2 shrink-0"
                      >
                        Avaliar
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
