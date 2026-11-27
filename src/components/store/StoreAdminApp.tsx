import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  CreditCard,
  Inbox,
  Layers,
  LayoutGrid,
  List,
  Lock,
  LogOut,
  MapPin,
  Menu,
  PackageCheck,
  Phone,
  Plus,
  QrCode,
  Receipt,
  RefreshCw,
  Settings,
  ShieldCheck,
  Store as StoreIcon,
  Trash2,
  Upload,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { fetchStoreOrdersApi } from '../../services/rbacApi';
import { useKora } from '../../context/KoraContext';
import { Order, OrderStatus, ServiceCategory, ServiceItem } from '../../types';
import {
  formatBRL,
  formatBRLCents,
  formatShortDate,
  getOrderStatusStyle,
  getPlanLabel,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABEL,
  ORDER_STEPS,
  readImageAsLogoDataUrl,
} from '../../utils/format';
import { formatPhoneBR } from '../../utils/masks';
import {
  buildStorePromoWhatsAppMessage,
  buildStorePublicUrl,
  buildWhatsAppLinkWithOptionalPhone,
  triggerExternalLink,
} from '../../utils/whatsappTracking';
import { playNotificationSound } from '../../utils/notificationSounds';
import { EmptyState, MobileShell, StoreAvatar } from '../BrandUI';
import { ReviewPlaqueGenerator } from './ReviewPlaqueGenerator';
import { StoreLojaSection } from './StoreLojaSection';
import { useZunetTheme } from '../../context/ThemeContext';
import { ThemeSwitcher } from '../ThemeSwitcher';

function WhatsAppIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.15 1.6 5.95L0 24l6.33-1.66a11.84 11.84 0 0 0 5.72 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.42ZM12.06 21.8h-.01a9.85 9.85 0 0 1-5.02-1.38l-.36-.21-3.76.99 1-3.66-.23-.37a9.82 9.82 0 0 1-1.51-5.27c0-5.44 4.43-9.88 9.89-9.88 2.64 0 5.12 1.03 6.98 2.9a9.82 9.82 0 0 1 2.9 6.98c0 5.45-4.43 9.9-9.88 9.9Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.47 1.07 2.89 1.22 3.09.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

type StoreTab = 'resumo' | 'loja' | 'pedidos' | 'catalogo' | 'financeiro' | 'placa';
type CatalogFilter = 'Todos' | ServiceCategory;

const SHORT_STEP_LABEL: Record<Exclude<OrderStatus, 'cancelado'>, string> = {
  recebido: 'Recebido',
  diagnostico: 'Diagnóstico',
  em_reparo: 'Reparo',
  pronto: 'Pronto',
  entregue: 'Entregue',
};

export function StoreAdminApp({
  onLogout,
  onOpenPlans,
}: {
  onLogout?: () => void;
  onOpenPlans?: () => void;
}) {
  const {
    state,
    currentStore,
    logout,
    toggleStoreOpen,
    updateStoreLogo,
    updateStoreProfile,
    advanceOrderStatus,
    ensureOrderPin,
    sendOrderQuote,
    updateOrderInternalNotes,
    addService,
    updateService,
    deleteService,
    toggleServiceActive,
    upgradeStorePlan,
    storeOwnerToken,
    masterAdminToken,
    syncServerOrdersIntoState,
  } = useKora();

  const handleLogout = onLogout ?? logout;
  const { theme } = useZunetTheme();
  const isRedTheme = theme === 'vermelho';
  const isDarkTheme = theme === 'escuro';

  const [tab, setTab] = useState<StoreTab>('resumo');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'todos'>('recebido');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('Todos');

  // Prévia de envio no WhatsApp com PIN + aviso automático por etapa
  const [whatsappPreview, setWhatsappPreview] = useState<{
    orderId: string;
    pin: string;
    trackingUrl: string;
    message: string;
    whatsappUrl: string;
  } | null>(null);
  const [stageWhatsappAlert, setStageWhatsappAlert] = useState<{
    orderId: string;
    message: string;
    whatsappUrl: string;
    stageLabel: string;
  } | null>(null);

  // Modais
  const [quoteOrder, setQuoteOrder] = useState<Order | null>(null);
  const [quotePrice, setQuotePrice] = useState('');
  const [quoteEta, setQuoteEta] = useState('');
  const [quoteNote, setQuoteNote] = useState('');

  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [srvName, setSrvName] = useState('');
  const [srvCategory, setSrvCategory] = useState<ServiceCategory>('Tela');
  const [srvModel, setSrvModel] = useState('');
  const [srvPrice, setSrvPrice] = useState('');
  const [srvEta, setSrvEta] = useState('');
  const [srvWarranty, setSrvWarranty] = useState('90');

  const [premiumModalOpen, setPremiumModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profName, setProfName] = useState('');
  const [profWhatsapp, setProfWhatsapp] = useState('');
  const [profAddress, setProfAddress] = useState('');
  const [profNeighborhood, setProfNeighborhood] = useState('');
  const [profCategory, setProfCategory] = useState('');
  const [profFreeDelivery, setProfFreeDelivery] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [syncingOrders, setSyncingOrders] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'nao_lidas' | 'todas'>('nao_lidas');
  const [readOrderIds, setReadOrderIds] = useState<string[]>([]);
  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const lastStoreIdRef = useRef<string | null>(null);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 3200);
  };

  const storeApiToken = storeOwnerToken || masterAdminToken;

  const refreshStoreOrdersFromServer = useCallback(
    async (silent = true) => {
      if (!currentStore || !storeApiToken) return;
      if (!silent) setSyncingOrders(true);
      try {
        const res = await fetchStoreOrdersApi(storeApiToken, currentStore.id);
        if (Array.isArray(res.orders)) {
          syncServerOrdersIntoState(res.orders);
        }
        if (!silent) {
          showToast('Pedidos da loja atualizados.');
        }
      } catch {
        if (!silent) {
          showToast('Não foi possível sincronizar pedidos agora.');
        }
      } finally {
        if (!silent) setSyncingOrders(false);
      }
    },
    [currentStore, storeApiToken, syncServerOrdersIntoState]
  );

  useEffect(() => {
    if (!currentStore || !storeApiToken) return;
    void refreshStoreOrdersFromServer(true);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshStoreOrdersFromServer(true);
      }
    }, 5000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshStoreOrdersFromServer(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentStore, storeApiToken, refreshStoreOrdersFromServer]);

  const persistReadOrderIds = useCallback(
    (nextIds: string[]) => {
      if (!currentStore) return;
      try {
        localStorage.setItem(
          `zunet_store_owner_read_orders_${currentStore.id}`,
          JSON.stringify(nextIds)
        );
      } catch {
        // Ignore storage quota errors
      }
    },
    [currentStore]
  );

  const markOrderNotificationRead = useCallback(
    (orderId: string) => {
      setReadOrderIds((prev) => {
        if (prev.includes(orderId)) return prev;
        const next = [...prev, orderId];
        persistReadOrderIds(next);
        return next;
      });
    },
    [persistReadOrderIds]
  );

  const handleAdvanceWithWhatsApp = (orderId: string, nextStatus: OrderStatus) => {
    const res = advanceOrderStatus(orderId, nextStatus);
    if (!res.ok) {
      showToast(res.error || 'Não foi possível atualizar o pedido.');
      return;
    }
    markOrderNotificationRead(orderId);
    const stageLabel = ORDER_STATUS_LABEL[nextStatus];
    if (res.whatsappUrl && res.whatsappMessage) {
      setStageWhatsappAlert({
        orderId,
        message: res.whatsappMessage,
        whatsappUrl: res.whatsappUrl,
        stageLabel,
      });
      triggerExternalLink(res.whatsappUrl);
    }
    if (nextStatus === 'entregue' || nextStatus === 'cancelado') {
      setWhatsappPreview(null);
    }
    showToast(`Status atualizado para "${stageLabel}" e aviso disparado no WhatsApp.`);
  };

  const handleStoreLogoUpload = async (
    storeId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await readImageAsLogoDataUrl(file);
      updateStoreLogo(storeId, dataUrl);
      showToast('Foto da logo da loja atualizada.');
    } catch {
      showToast('Não foi possível carregar a imagem.');
    }
  };

  // Lojista só enxerga os dados da própria loja
  const storeOrders = useMemo(
    () =>
      currentStore
        ? state.orders
            .filter((o) => o.storeId === currentStore.id)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        : [],
    [state.orders, currentStore]
  );

  // Carrega notificações lidas da loja e detecta novos pedidos recebidos em tempo real
  useEffect(() => {
    if (!currentStore) return;
    if (lastStoreIdRef.current !== currentStore.id) {
      lastStoreIdRef.current = currentStore.id;
      knownOrderIdsRef.current = new Set(storeOrders.map((o) => o.id));
      try {
        const raw = localStorage.getItem(
          `zunet_store_owner_read_orders_${currentStore.id}`
        );
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setReadOrderIds(parsed.filter((id): id is string => typeof id === 'string'));
            return;
          }
        }
      } catch {
        // Ignore parse error
      }
      // Primeira abertura: mantém pedidos novos ('recebido') como não lidos e marca antigos já encerrados como lidos
      const initialRead = storeOrders
        .filter((o) => o.status !== 'recebido')
        .map((o) => o.id);
      setReadOrderIds(initialRead);
      return;
    }

    const prevKnown = knownOrderIdsRef.current;
    if (!prevKnown) {
      knownOrderIdsRef.current = new Set(storeOrders.map((o) => o.id));
      return;
    }

    const newlyArrived = storeOrders.filter((o) => !prevKnown.has(o.id));
    if (newlyArrived.length > 0) {
      newlyArrived.forEach((o) => prevKnown.add(o.id));
      const newest = newlyArrived[0];
      playNotificationSound('notify', false);
      showToast(
        newlyArrived.length === 1
          ? `Novo pedido #${newest.code} de ${newest.clientName} (${newest.serviceName})`
          : `${newlyArrived.length} novos pedidos recebidos na loja!`
      );
      setReadOrderIds((prev) => {
        const arrivedIds = new Set(newlyArrived.map((o) => o.id));
        const filtered = prev.filter((id) => !arrivedIds.has(id));
        if (filtered.length !== prev.length) {
          persistReadOrderIds(filtered);
        }
        return filtered;
      });
    }
  }, [currentStore, storeOrders, persistReadOrderIds]);

  const readOrderIdSet = useMemo(() => new Set(readOrderIds), [readOrderIds]);

  const unreadNotificationOrders = useMemo(
    () =>
      storeOrders.filter(
        (o) => !readOrderIdSet.has(o.id) && o.status !== 'cancelado'
      ),
    [storeOrders, readOrderIdSet]
  );

  const unreadNotificationsCount = unreadNotificationOrders.length;

  const latestUnreadOrder = useMemo(
    () =>
      unreadNotificationOrders.find((o) => o.status === 'recebido') ??
      unreadNotificationOrders[0] ??
      null,
    [unreadNotificationOrders]
  );

  const filteredNotificationOrders = useMemo(
    () =>
      notifFilter === 'nao_lidas' ? unreadNotificationOrders : storeOrders,
    [notifFilter, unreadNotificationOrders, storeOrders]
  );

  const markAllOrderNotificationsRead = useCallback(() => {
    const allIds = storeOrders.map((o) => o.id);
    setReadOrderIds(allIds);
    persistReadOrderIds(allIds);
  }, [storeOrders, persistReadOrderIds]);

  const storeServices = useMemo(
    () =>
      currentStore
        ? state.services.filter((s) => s.storeId === currentStore.id)
        : [],
    [state.services, currentStore]
  );

  const storeInvoices = useMemo(
    () =>
      currentStore
        ? state.invoices.filter((i) => i.storeId === currentStore.id)
        : [],
    [state.invoices, currentStore]
  );

  if (!currentStore) {
    return (
      <MobileShell>
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <EmptyState
            title="Nenhuma loja vinculada"
            description="Entre novamente com uma conta de lojista válida."
            action={
              <button
                type="button"
                onClick={handleLogout}
                className="w-full h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Voltar ao login
              </button>
            }
          />
        </div>
      </MobileShell>
    );
  }

  // Bloqueio imediato quando a loja foi suspensa (pausada) ou recusada pelo MASTER
  if (currentStore.status === 'pausada' || currentStore.status === 'recusada') {
    const isRejected = currentStore.status === 'recusada';
    return (
      <MobileShell>
        <div className="flex-1 flex flex-col items-center justify-center p-6 bg-[#FAFAFB]">
          <div className="w-full max-w-[350px] bg-white border border-[#F5C2CB] rounded-[20px] p-6 text-center space-y-3.5 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-[#FDECEF] text-[#A8203A] mx-auto flex items-center justify-center">
              <Lock size={24} />
            </div>
            <h1 className="text-[19px] font-extrabold text-[#16181D]">
              {isRejected ? 'Cadastro de loja recusado' : 'Acesso da loja suspenso'}
            </h1>
            <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
              {isRejected
                ? `O cadastro de "${currentStore.name}" foi recusado na moderação da ZUNET. Entre em contato com o suporte para revisar os dados.`
                : `A loja "${currentStore.name}" foi suspensa temporariamente pelo Admin Mestre. Seus produtos ficam ocultos no marketplace e a operação do painel permanece bloqueada até a reativação.`}
            </p>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full h-[46px] rounded-[12px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[14px] font-bold transition-colors"
            >
              Sair da conta
            </button>
          </div>
        </div>
      </MobileShell>
    );
  }

  const openProfileModal = () => {
    setProfName(currentStore.name);
    setProfWhatsapp(currentStore.whatsapp);
    setProfAddress(currentStore.address);
    setProfNeighborhood(currentStore.neighborhood);
    setProfCategory(currentStore.categoryLabel);
    setProfFreeDelivery(currentStore.freeDelivery);
    setProfileModalOpen(true);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profName.trim()) {
      showToast('Informe o nome da loja.');
      return;
    }
    updateStoreProfile(currentStore.id, {
      name: profName.trim(),
      whatsapp: profWhatsapp.replace(/\D/g, '') || currentStore.whatsapp,
      address: profAddress.trim() || currentStore.address,
      neighborhood: profNeighborhood.trim() || currentStore.neighborhood,
      categoryLabel: profCategory.trim() || currentStore.categoryLabel,
      freeDelivery: profFreeDelivery,
    });
    setProfileModalOpen(false);
    showToast('Perfil comercial da loja atualizado.');
  };

  const activePlan = state.plans.find((p) => p.id === currentStore.plan);
  const recommendedPlan =
    state.plans.find((p) => p.id === 'profissional') ?? state.plans[2] ?? state.plans[0];

  const todayPrefix = new Date().toISOString().slice(0, 10);
  const ordersToday = storeOrders.filter(
    (o) =>
      o.createdAt.startsWith(todayPrefix) || o.createdAt.startsWith('2026-11-21')
  );
  const revenueToday = ordersToday
    .filter((o) => o.status !== 'cancelado')
    .reduce((acc, o) => acc + o.total, 0);
  const inRepairCount = storeOrders.filter(
    (o) => o.status === 'em_reparo' || o.status === 'diagnostico'
  ).length;
  const newCount = storeOrders.filter((o) => o.status === 'recebido').length;

  const filteredOrders =
    statusFilter === 'todos'
      ? storeOrders
      : storeOrders.filter((o) => o.status === statusFilter);

  const filteredServices =
    catalogFilter === 'Todos'
      ? storeServices
      : storeServices.filter((s) => s.category === catalogFilter);

  const selectedOrder = selectedOrderId
    ? storeOrders.find((o) => o.id === selectedOrderId) ?? null
    : null;

  const openNewServiceModal = () => {
    setEditingService(null);
    setSrvName('');
    setSrvCategory('Tela');
    setSrvModel('');
    setSrvPrice('');
    setSrvEta('2 horas');
    setSrvWarranty('90');
    setServiceModalOpen(true);
  };

  const openEditServiceModal = (srv: ServiceItem) => {
    setEditingService(srv);
    setSrvName(srv.name);
    setSrvCategory(srv.category);
    setSrvModel(srv.deviceModel);
    setSrvPrice(String(srv.price));
    setSrvEta(srv.estimatedTime);
    setSrvWarranty(String(srv.warrantyDays));
    setServiceModalOpen(true);
  };

  const handleSaveService = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(srvPrice.replace(',', '.'));
    const numericWarranty = Number(srvWarranty) || 0;
    if (!srvName.trim() || !srvModel.trim() || Number.isNaN(numericPrice) || numericPrice <= 0) {
      showToast('Preencha nome, aparelho e um preço válido maior que zero.');
      return;
    }

    if (editingService) {
      updateService(editingService.id, {
        name: srvName.trim(),
        category: srvCategory,
        deviceModel: srvModel.trim(),
        price: numericPrice,
        estimatedTime: srvEta.trim() || '2 horas',
        warrantyDays: numericWarranty,
      });
      showToast('Serviço atualizado no catálogo.');
    } else {
      addService(currentStore.id, {
        name: srvName.trim(),
        category: srvCategory,
        deviceModel: srvModel.trim(),
        price: numericPrice,
        estimatedTime: srvEta.trim() || '2 horas',
        warrantyDays: numericWarranty,
      });
      showToast('Novo serviço adicionado ao catálogo.');
    }
    setServiceModalOpen(false);
  };

  /* ===================== DETALHE DO PEDIDO ===================== */
  if (selectedOrder) {
    const stepIndex = ORDER_STEPS.indexOf(selectedOrder.status);
    const nextAction = NEXT_ORDER_STATUS[selectedOrder.status];
    const activePreview =
      whatsappPreview && whatsappPreview.orderId === selectedOrder.id
        ? whatsappPreview
        : null;
    const activeStageAlert =
      stageWhatsappAlert && stageWhatsappAlert.orderId === selectedOrder.id
        ? stageWhatsappAlert
        : null;
    const isOrderTerminal =
      selectedOrder.status === 'entregue' || selectedOrder.status === 'cancelado';

    const handlePrepareOrderWhatsApp = () => {
      const res = ensureOrderPin(selectedOrder.id);
      if (!res.ok || !res.pin || !res.whatsappMessage || !res.whatsappUrl || !res.trackingUrl) {
        showToast(res.error || 'Não foi possível gerar o PIN do pedido.');
        return;
      }
      setWhatsappPreview({
        orderId: selectedOrder.id,
        pin: res.pin,
        trackingUrl: res.trackingUrl,
        message: res.whatsappMessage,
        whatsappUrl: res.whatsappUrl,
      });
    };

    return (
      <MobileShell>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB] relative">
          <div className="bg-white px-4 zunet-header-safe-top pb-3.5 border-b border-[#ECEDF0] flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedOrderId(null);
                setWhatsappPreview(null);
              }}
              aria-label="Voltar"
              className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
            >
              <ChevronLeft size={22} strokeWidth={2} />
            </button>
            <div className="min-w-0">
              <div className="text-[12px] text-[#5F6368] font-semibold truncate">
                {selectedOrder.serviceName}
              </div>
              <div className="text-[20px] font-extrabold tracking-[-0.5px] tabular-nums">
                Pedido #{selectedOrder.code}
              </div>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-28 space-y-2.5">
            {/* Andamento horizontal */}
            <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-bold">Andamento</span>
                <span className="text-[12px] font-semibold text-[#5F6368]">
                  {ORDER_STATUS_LABEL[selectedOrder.status]}
                </span>
              </div>

              {selectedOrder.status === 'cancelado' ? (
                <div className="mt-3 text-[13px] font-semibold text-[#A8203A] bg-[#FDECEF] rounded-[10px] p-2.5">
                  Pedido cancelado
                </div>
              ) : (
                <div className="flex justify-between mt-3 text-[11px] font-semibold text-center">
                  {ORDER_STEPS.map((st, idx) => {
                    const done =
                      idx < stepIndex || selectedOrder.status === 'entregue';
                    const current =
                      idx === stepIndex && selectedOrder.status !== 'entregue';
                    return (
                      <div
                        key={st}
                        className={`flex-1 ${
                          current
                            ? 'text-[var(--brand)] font-bold'
                            : done
                            ? 'text-[#16181D]'
                            : 'text-[#5F6368]'
                        }`}
                      >
                        <div
                          className={`w-[14px] h-[14px] rounded-full mx-auto mb-1.5 box-border ${
                            done
                              ? 'bg-[var(--brand)]'
                              : current
                              ? 'bg-white border-4 border-[var(--brand)]'
                              : 'bg-[#E3E4E8]'
                          }`}
                        />
                        {SHORT_STEP_LABEL[st as Exclude<OrderStatus, 'cancelado'>]}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Cliente + Envio de acompanhamento no WhatsApp */}
            <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[15px] font-bold truncate">
                    {selectedOrder.clientName}
                  </div>
                  {selectedOrder.clientPhone && (
                    <div className="text-[12.5px] font-medium text-[#374151] mt-0.5 tabular-nums">
                      {formatPhoneBR(selectedOrder.clientPhone)}
                    </div>
                  )}
                  <div className="text-[13px] text-[#5F6368] mt-0.5 truncate">
                    {selectedOrder.deliveryMode === 'retirada'
                      ? 'Retirada na loja'
                      : selectedOrder.deliveryAddress ?? 'Entrega em Balsas'}
                  </div>
                </div>
                {selectedOrder.pin && (
                  <div className="text-right shrink-0">
                    <span className="inline-block text-[11px] font-bold uppercase tracking-[0.04em] text-[#5F6368]">
                      PIN
                    </span>
                    <div className="text-[15px] font-extrabold text-[#16181D] tabular-nums">
                      {selectedOrder.pin}
                    </div>
                  </div>
                )}
              </div>

              {selectedOrder.cliente_id && (
                <div className="text-[12px] font-semibold text-[#0B5A31] bg-[#DFF3E7] rounded-[10px] px-2.5 py-1.5">
                  Cliente vinculado à loja via WhatsApp
                </div>
              )}

              {!isOrderTerminal ? (
                <button
                  type="button"
                  onClick={handlePrepareOrderWhatsApp}
                  className="w-full h-[52px] rounded-[14px] bg-[#0E7A3E] hover:bg-[#0B6332] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <WhatsAppIcon className="w-5 h-5 shrink-0" />
                  <span>Enviar no WhatsApp</span>
                </button>
              ) : (
                <div className="text-[12.5px] font-semibold text-[#5F6368] bg-[#F3F4F6] rounded-[10px] px-3 py-2">
                  PIN de acompanhamento expirado na finalização do pedido.
                </div>
              )}

              {/* Prévia da mensagem em balão (#DFF3E7) antes de enviar */}
              {activePreview && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-[12px] font-semibold text-[#374151]">
                    <span>Prévia da mensagem</span>
                    <span className="tabular-nums text-[#0B5A31]">
                      PIN {activePreview.pin} · expira na entrega
                    </span>
                  </div>
                  <div className="rounded-[16px] rounded-tl-[4px] bg-[#DFF3E7] px-3.5 py-3 text-[13.5px] text-[#0B5A31] leading-relaxed break-words whitespace-pre-wrap">
                    {activePreview.message}
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={activePreview.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 h-[48px] rounded-[14px] bg-[#0E7A3E] hover:bg-[#0B6332] text-white text-[14px] font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <WhatsAppIcon className="w-4 h-4 shrink-0" />
                      <span>Abrir WhatsApp</span>
                    </a>
                    <a
                      href={activePreview.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-[48px] px-3.5 rounded-[14px] border border-[#D5D8DF] bg-white text-[#16181D] text-[13px] font-semibold flex items-center justify-center shrink-0"
                    >
                      Ver link
                    </a>
                  </div>
                </div>
              )}

              {/* Aviso automático disparado ao mudar de etapa */}
              {activeStageAlert && (
                <div className="rounded-[14px] bg-[#DFF3E7] p-3 space-y-2 border border-[#BFE3CB]">
                  <div className="flex items-center justify-between gap-2 text-[12px] font-bold text-[#0B5A31]">
                    <span>Aviso automático · {activeStageAlert.stageLabel}</span>
                    <button
                      type="button"
                      onClick={() => setStageWhatsappAlert(null)}
                      className="text-[11px] font-semibold underline"
                    >
                      Fechar
                    </button>
                  </div>
                  <p className="text-[12.5px] text-[#0B5A31] leading-relaxed break-words whitespace-pre-wrap">
                    {activeStageAlert.message}
                  </p>
                  <a
                    href={activeStageAlert.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#0E7A3E] underline"
                  >
                    <WhatsAppIcon className="w-3.5 h-3.5" />
                    <span>Abrir mensagem no WhatsApp</span>
                  </a>
                </div>
              )}
            </div>

            {/* Resumo técnico */}
            <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 text-[14px] space-y-2.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#5F6368]">Aparelho</span>
                <strong className="text-right">{selectedOrder.deviceModel}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5F6368]">Serviço</span>
                <strong className="text-right">{selectedOrder.serviceName}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5F6368]">Prazo</span>
                <strong className="text-right">{selectedOrder.estimatedTime}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#5F6368]">Garantia</span>
                <strong className="text-right text-[#17692F]">
                  {selectedOrder.warrantyDays} dias
                </strong>
              </div>
              <div className="flex justify-between pt-3 border-t border-[#ECEDF0] text-[16px]">
                <span className="font-bold">Total</span>
                <strong className="tabular-nums">
                  {formatBRL(selectedOrder.total)}
                </strong>
              </div>
            </div>

            {/* Observações internas */}
            <label className="block">
              <span className="text-[13px] font-semibold">Observações internas</span>
              <input
                type="text"
                value={selectedOrder.internalNotes}
                onChange={(e) =>
                  updateOrderInternalNotes(selectedOrder.id, e.target.value)
                }
                placeholder="Ex.: cliente pediu urgência"
                className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] outline-none focus:border-[var(--brand)]"
              />
            </label>
          </div>

          {/* Rodapé ações */}
          {selectedOrder.status !== 'entregue' &&
            selectedOrder.status !== 'cancelado' && (
              <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-white border-t border-[#ECEDF0] flex gap-2">
                <button
                  type="button"
                  onClick={() => handleAdvanceWithWhatsApp(selectedOrder.id, 'cancelado')}
                  className="flex-1 h-[52px] rounded-[14px] border border-[#D5D8DF] bg-white text-[15px] font-semibold text-[#16181D]"
                >
                  Cancelar
                </button>
                {nextAction && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceWithWhatsApp(selectedOrder.id, nextAction.next)}
                    className="flex-[2] h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold"
                  >
                    {nextAction.label}
                  </button>
                )}
              </div>
            )}

          {feedbackToast && (
            <div className="absolute top-20 left-4 right-4 bg-[#16181D] text-white text-[13px] font-semibold rounded-[12px] px-3.5 py-2.5 shadow-lg z-30">
              {feedbackToast}
            </div>
          )}
        </div>
      </MobileShell>
    );
  }

  const totalMonthRevenue = storeOrders
    .filter((o) => o.status !== 'cancelado')
    .reduce((acc, o) => acc + o.total, 0);
  const commissionRate = activePlan?.commissionPercent ?? 8;
  const commissionAmount = (totalMonthRevenue * commissionRate) / 100;
  const netRevenue = totalMonthRevenue - commissionAmount;

  return (
    <MobileShell>
      {/* ===================== ABA RESUMO ===================== */}
      {tab === 'resumo' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[var(--z-canvas)]">
          <div
            data-theme-static="true"
            className={`px-4 zunet-header-safe-top pb-3.5 border-b shrink-0 transition-colors duration-200 ${
              isRedTheme
                ? 'bg-[#B01E23] text-[#FFFFFF] border-[#FFFFFF]/15'
                : isDarkTheme
                ? 'bg-[#111115] text-[#F4F4F5] border-[#27272F]'
                : 'bg-[#FFFFFF] text-[#09090B] border-[#E4E4E7]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 min-h-[44px]">
              <div className="flex items-center gap-2.5 min-w-0">
                <label
                  title="Alterar foto da logo da loja"
                  className="relative cursor-pointer shrink-0 group"
                >
                  <StoreAvatar store={currentStore} size="sm" />
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#A62632] text-white flex items-center justify-center ring-2 ring-white">
                    <Camera size={11} strokeWidth={2.2} />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleStoreLogoUpload(currentStore.id, e)}
                    className="hidden"
                  />
                </label>
                <div className="min-w-0">
                  <div
                    className={`text-[12px] font-semibold ${
                      isRedTheme
                        ? 'text-[#FFFFFF]/85'
                        : isDarkTheme
                        ? 'text-[#A1A1AA]'
                        : 'text-[#5F6368]'
                    }`}
                  >
                    Painel da loja
                  </div>
                  <div className="text-[19px] font-extrabold tracking-[-0.5px] truncate">
                    {currentStore.name}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={currentStore.status !== 'ativa'}
                  onClick={() => toggleStoreOpen(currentStore.id)}
                  className={`h-[40px] px-3 rounded-[20px] text-[13px] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap border ${
                    currentStore.status !== 'ativa'
                      ? 'bg-[#FFF1D6] border-[#F0D8A0] text-[#8A5300]'
                      : currentStore.isOpen
                      ? 'bg-[#EAF6EE] border-[#BFE3CB] text-[#17692F]'
                      : 'bg-[#F4F5F7] border-[#E3E4E8] text-[#5F6368]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      currentStore.status !== 'ativa'
                        ? 'bg-[#8A5300]'
                        : currentStore.isOpen
                        ? 'bg-[#1B9A47]'
                        : 'bg-[#5F6368]'
                    }`}
                  />
                  {currentStore.status === 'em_analise'
                    ? 'Em análise'
                    : currentStore.isOpen
                    ? 'Aberta'
                    : 'Fechada'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playNotificationSound('tap', false);
                    setNotificationsOpen(true);
                  }}
                  aria-label="Notificações de pedidos"
                  title="Notificações de pedidos"
                  className={`relative h-[40px] w-[40px] rounded-[12px] border inline-flex items-center justify-center shrink-0 transition-colors ${
                    isRedTheme
                      ? 'border-[#FFFFFF]/25 bg-[#FFFFFF]/12 hover:bg-[#FFFFFF]/20 text-[#FFFFFF]'
                      : isDarkTheme
                      ? 'border-[#2E2E3A] bg-[#1A1A22] hover:bg-[#272731] text-[#F4F4F5]'
                      : 'border-[#E3E4E8] bg-white hover:bg-[#F3F4F6] text-[#16181D]'
                  }`}
                >
                  <Bell size={16} strokeWidth={2.1} />
                  {unreadNotificationsCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[19px] h-[19px] px-1 rounded-full bg-[#B01E23] text-[#FFFFFF] text-[10.5px] font-extrabold leading-none flex items-center justify-center ring-2 ring-white tabular-nums">
                      {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                    </span>
                  )}
                </button>
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      playNotificationSound('tap', false);
                      setHeaderMenuOpen((prev) => !prev);
                    }}
                    aria-label="Menu de ações da loja"
                    aria-expanded={headerMenuOpen}
                    aria-haspopup="menu"
                    title="Menu"
                    className={`h-[40px] w-[40px] rounded-[12px] border inline-flex items-center justify-center shrink-0 transition-colors ${
                      isRedTheme
                        ? 'border-[#FFFFFF]/25 bg-[#FFFFFF]/12 hover:bg-[#FFFFFF]/20 text-[#FFFFFF]'
                        : isDarkTheme
                        ? 'border-[#2E2E3A] bg-[#1A1A22] hover:bg-[#272731] text-[#F4F4F5]'
                        : 'border-[#E3E4E8] bg-white hover:bg-[#F3F4F6] text-[#16181D]'
                    }`}
                  >
                    {headerMenuOpen ? (
                      <X size={17} strokeWidth={2.2} />
                    ) : (
                      <Menu size={17} strokeWidth={2.2} />
                    )}
                  </button>

                  {headerMenuOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setHeaderMenuOpen(false)}
                        aria-hidden="true"
                      />
                      <div
                        role="menu"
                        aria-label="Opções da loja"
                        className={`absolute right-0 mt-2 w-[212px] rounded-[16px] border p-1.5 shadow-xl z-50 ${
                          isDarkTheme
                            ? 'bg-[#18181F] border-[#2E2E3A] text-[#F4F4F5]'
                            : 'bg-white border-[#E4E4E7] text-[#16181D]'
                        }`}
                      >
                        <button
                          type="button"
                          role="menuitem"
                          disabled={syncingOrders}
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            void refreshStoreOrdersFromServer(false);
                          }}
                          className={`w-full h-[42px] px-3 rounded-[11px] text-[13.5px] font-semibold flex items-center gap-2.5 transition-colors disabled:opacity-60 ${
                            isDarkTheme
                              ? 'hover:bg-[#272731] text-[#F4F4F5]'
                              : 'hover:bg-[#F4F4F5] text-[#16181D]'
                          }`}
                        >
                          <RefreshCw
                            size={15}
                            strokeWidth={2.1}
                            className={`shrink-0 ${syncingOrders ? 'animate-spin' : ''}`}
                          />
                          <span>Atualizar pedidos</span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            openProfileModal();
                          }}
                          className={`w-full h-[42px] px-3 rounded-[11px] text-[13.5px] font-semibold flex items-center gap-2.5 transition-colors ${
                            isDarkTheme
                              ? 'hover:bg-[#272731] text-[#F4F4F5]'
                              : 'hover:bg-[#F4F4F5] text-[#16181D]'
                          }`}
                        >
                          <Settings size={15} strokeWidth={2.1} className="shrink-0" />
                          <span>Configurações</span>
                        </button>
                        <div
                          className={`my-1 h-px ${
                            isDarkTheme ? 'bg-[#27272F]' : 'bg-[#ECEDF0]'
                          }`}
                        />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setHeaderMenuOpen(false);
                            handleLogout();
                          }}
                          className={`w-full h-[42px] px-3 rounded-[11px] text-[13.5px] font-bold flex items-center gap-2.5 transition-colors ${
                            isDarkTheme
                              ? 'text-[#FCA5A5] hover:bg-[#2B1318]'
                              : 'text-[#A8203A] hover:bg-[#FDECEF]'
                          }`}
                        >
                          <LogOut size={15} strokeWidth={2.1} className="shrink-0" />
                          <span>Sair da conta</span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-center">
              <ThemeSwitcher
                variant="compact"
                surfaceTone={isRedTheme ? 'red' : isDarkTheme ? 'dark' : 'light'}
                onThemeChange={(next) =>
                  showToast(
                    `Tema alterado para ${
                      next === 'vermelho' ? 'Vermelho' : next === 'escuro' ? 'Escuro' : 'Claro'
                    }.`
                  )
                }
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-6">
            {currentStore.status === 'em_analise' && (
              <div className="mb-3 rounded-[14px] bg-[#FFF6E0] border border-[#F0D8A0] p-3.5 text-[13px] text-[#8A5300]">
                <strong className="block text-[14px]">Cadastro em análise</strong>
                Sua loja já pode montar o catálogo, mas só aparece no app do cliente
                depois de aprovada pelo admin mestre.
              </div>
            )}

            {/* Notificação ao vivo de pedido completo para o proprietário */}
            {latestUnreadOrder && (
              <div className="mb-3.5 rounded-[16px] border border-[#F2C6CB] bg-white shadow-[0_6px_20px_rgba(166,38,50,0.08)] overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#FDF2F3] border-b border-[#F2C6CB] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-full bg-[#B01E23] text-white flex items-center justify-center shrink-0">
                      <Bell size={14} strokeWidth={2.3} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-extrabold text-[#8E1519] truncate">
                        Nova notificação · Pedido #{latestUnreadOrder.code}
                      </div>
                      <div className="text-[11px] font-semibold text-[#A62632]">
                        {ORDER_STATUS_LABEL[latestUnreadOrder.status]} ·{' '}
                        {formatShortDate(latestUnreadOrder.createdAt)}
                        {latestUnreadOrder.statusHistory[0]?.timestamp
                          ? ` às ${latestUnreadOrder.statusHistory[0].timestamp}`
                          : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {unreadNotificationsCount > 1 && (
                      <button
                        type="button"
                        onClick={() => setNotificationsOpen(true)}
                        className="h-[28px] px-2 rounded-lg bg-white border border-[#F2C6CB] text-[11px] font-extrabold text-[#A62632] tabular-nums"
                      >
                        +{unreadNotificationsCount - 1}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => markOrderNotificationRead(latestUnreadOrder.id)}
                      aria-label="Marcar notificação como lida"
                      title="Marcar como lida"
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8E1519] hover:bg-[#F9DDE0]"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 space-y-2 text-[12.5px] text-[#16181D]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[14px] font-extrabold text-[#16181D] leading-snug">
                        {latestUnreadOrder.serviceName}
                      </div>
                      <div className="text-[12px] font-semibold text-[#5F6368] mt-0.5">
                        Aparelho: <span className="text-[#16181D]">{latestUnreadOrder.deviceModel}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[15px] font-extrabold text-[#B01E23] tabular-nums">
                        {latestUnreadOrder.total > 0
                          ? formatBRLCents(latestUnreadOrder.total)
                          : 'Sob orçamento'}
                      </div>
                      {latestUnreadOrder.pin && (
                        <div className="text-[11px] font-bold text-[#5F6368] tabular-nums">
                          PIN {latestUnreadOrder.pin}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 pt-1.5 border-t border-[#ECEDF0] text-[12px]">
                    <div className="flex items-center gap-1.5 text-[#374151]">
                      <User size={13} className="text-[#A62632] shrink-0" />
                      <span className="font-bold text-[#16181D]">{latestUnreadOrder.clientName}</span>
                      {latestUnreadOrder.clientPhone && (
                        <span className="text-[#5F6368] tabular-nums">
                          · {formatPhoneBR(latestUnreadOrder.clientPhone)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[#374151]">
                      <MapPin size={13} className="text-[#A62632] shrink-0" />
                      <span>
                        {latestUnreadOrder.deliveryMode === 'retirada'
                          ? `Retirar na loja (${currentStore.name} — ${currentStore.neighborhood})`
                          : `Entrega: ${latestUnreadOrder.deliveryAddress || currentStore.city}`}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#374151]">
                      <CreditCard size={13} className="text-[#A62632] shrink-0" />
                      <span>Pagamento: {latestUnreadOrder.paymentMethod}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-[#374151]">
                      <ShieldCheck size={13} className="text-[#A62632] shrink-0" />
                      <span>
                        {latestUnreadOrder.warrantyDays} dias de garantia ·{' '}
                        {latestUnreadOrder.estimatedDeliveryLabel}
                      </span>
                    </div>
                    {latestUnreadOrder.quoteNote && (
                      <div className="rounded-[10px] bg-[#F8F9FA] border border-[#E5E7EB] px-2.5 py-1.5 text-[12px] text-[#374151]">
                        <strong className="text-[#16181D]">Obs. do cliente:</strong>{' '}
                        {latestUnreadOrder.quoteNote}
                      </div>
                    )}
                  </div>

                  <div className="flex gap-2 pt-1.5">
                    {latestUnreadOrder.status === 'recebido' && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAdvanceWithWhatsApp(latestUnreadOrder.id, 'diagnostico')
                        }
                        className="flex-1 h-[40px] rounded-[11px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[13px] font-bold transition-colors"
                      >
                        Aceitar pedido
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        markOrderNotificationRead(latestUnreadOrder.id);
                        setSelectedOrderId(latestUnreadOrder.id);
                      }}
                      className="flex-1 h-[40px] rounded-[11px] border border-[#D5D8DF] bg-white hover:bg-[#FAFAFB] text-[#16181D] text-[13px] font-bold transition-colors"
                    >
                      Ver pedido completo
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(true)}
                      className="h-[40px] px-3 rounded-[11px] border border-[#E3E4E8] bg-[#FAFAFB] text-[#5F6368] hover:text-[#16181D] text-[12.5px] font-bold shrink-0"
                    >
                      Todas
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 4 indicadores */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3">
                <div className="text-[12px] text-[#5F6368] font-semibold">
                  Pedidos hoje
                </div>
                <div className="text-[26px] font-extrabold mt-1 tabular-nums">
                  {ordersToday.length}
                </div>
              </div>
              <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3">
                <div className="text-[12px] text-[#5F6368] font-semibold">
                  Faturamento hoje
                </div>
                <div className="text-[24px] font-extrabold mt-1 tabular-nums truncate">
                  {formatBRL(revenueToday)}
                </div>
              </div>
              <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3">
                <div className="text-[12px] text-[#5F6368] font-semibold">
                  Em reparo
                </div>
                <div className="text-[26px] font-extrabold mt-1 tabular-nums">
                  {inRepairCount}
                </div>
              </div>
              <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3">
                <div className="text-[12px] text-[#5F6368] font-semibold">
                  Avaliação
                </div>
                <div className="text-[26px] font-extrabold mt-1 text-[#B26A00] tabular-nums">
                  {currentStore.rating ? `★ ${currentStore.rating.toFixed(1)}` : '—'}
                </div>
              </div>
            </div>

            {/* Abas de pedidos por status */}
            <div className="flex gap-2 mt-4 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'recebido', label: `Novos · ${newCount}`, icon: Inbox },
                  { id: 'diagnostico', label: 'Diagnóstico', icon: ClipboardList },
                  { id: 'em_reparo', label: 'Em reparo', icon: Wrench },
                  { id: 'pronto', label: 'Prontos', icon: CheckCircle2 },
                  { id: 'entregue', label: 'Entregues', icon: PackageCheck },
                ] as const
              ).map((st) => {
                const active = statusFilter === st.id;
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`h-[44px] px-4 rounded-[22px] text-[14px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#16181D] text-white'
                        : 'bg-white border border-[#E3E4E8] text-[#16181D]'
                    }`}
                  >
                    <Icon size={15} strokeWidth={2.1} className="shrink-0" />
                    <span>{st.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Lista de pedidos filtrados */}
            <div className="mt-3 space-y-2.5">
              {filteredOrders.length === 0 ? (
                <EmptyState
                  title="Nenhum pedido nesta etapa"
                  description="Novos pedidos dos clientes de Balsas aparecerão aqui."
                  action={
                    <a
                      href={buildWhatsAppLinkWithOptionalPhone(
                        undefined,
                        buildStorePromoWhatsAppMessage({
                          storeName: currentStore.name,
                          storeUrl: buildStorePublicUrl(currentStore.id),
                        })
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-[46px] px-4 rounded-[14px] border border-[#D5D8DF] bg-white hover:bg-[#F6F6F6] text-[#16181D] text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <WhatsAppIcon className="w-4 h-4 text-[#0E7A3E] shrink-0" />
                      <span>Divulgar minha loja no WhatsApp</span>
                    </a>
                  }
                />
              ) : (
                filteredOrders.map((ord) => {
                  const badge = getOrderStatusStyle(ord.status);
                  return (
                    <div
                      key={ord.id}
                      className="bg-white border border-[#E3E4E8] rounded-[14px] p-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          markOrderNotificationRead(ord.id);
                          setSelectedOrderId(ord.id);
                        }}
                        className="w-full text-left"
                      >
                        <div className="flex justify-between items-center gap-2">
                          <div className="text-[15px] font-bold truncate tabular-nums">
                            Pedido #{ord.code} · {ord.serviceName}
                          </div>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-[8px] shrink-0 ${badge.bg} ${badge.text}`}
                          >
                            {ORDER_STATUS_LABEL[ord.status]}
                          </span>
                        </div>
                        <div className="text-[13px] text-[#5F6368] mt-1 truncate">
                          {ord.clientName} · {ord.deviceModel} ·{' '}
                          {ord.deliveryMode === 'retirada' ? 'Retirada' : 'Entrega'}
                        </div>
                      </button>

                      {ord.status === 'recebido' && (
                        <div className="flex gap-2 mt-2.5">
                          <button
                            type="button"
                            onClick={() => handleAdvanceWithWhatsApp(ord.id, 'diagnostico')}
                            className="flex-1 h-[44px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
                          >
                            Aceitar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuoteOrder(ord);
                              setQuotePrice(String(ord.total));
                              setQuoteEta(ord.estimatedDeliveryLabel);
                              setQuoteNote(ord.quoteNote ?? '');
                            }}
                            className="flex-1 h-[44px] rounded-[12px] border border-[#E3E4E8] bg-white text-[#16181D] text-[14px] font-semibold"
                          >
                            Enviar orçamento
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Faixa convite ao Premium */}
            {currentStore.plan === 'gratis' && (
              <div className="mt-3 rounded-[14px] bg-[#16181D] text-white px-3.5 py-3 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[14px] font-bold">Premium</div>
                  <div className="text-[12px] opacity-85 mt-0.5">
                    Destaque no app, cupons e relatórios
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPremiumModalOpen(true)}
                  className="h-[44px] px-3.5 rounded-[12px] bg-white text-[#16181D] text-[13px] font-bold shrink-0"
                >
                  Conhecer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== ABA PEDIDOS ===================== */}
      {tab === 'pedidos' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="bg-white px-4 zunet-header-safe-top pb-3.5 border-b border-[#ECEDF0] shrink-0">
            <div className="text-[12px] text-[#5F6368] font-semibold">
              {currentStore.name}
            </div>
            <div className="text-[20px] font-extrabold tracking-[-0.5px]">
              Todos os pedidos
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-6">
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
              {(
                [
                  { id: 'todos', label: 'Todos', icon: Layers },
                  { id: 'recebido', label: 'Novos', icon: Inbox },
                  { id: 'diagnostico', label: 'Diagnóstico', icon: ClipboardList },
                  { id: 'em_reparo', label: 'Em reparo', icon: Wrench },
                  { id: 'pronto', label: 'Prontos', icon: CheckCircle2 },
                  { id: 'entregue', label: 'Entregues', icon: PackageCheck },
                ] as const
              ).map((st) => {
                const Icon = st.icon;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setStatusFilter(st.id)}
                    className={`h-[44px] px-4 rounded-[22px] text-[14px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                      statusFilter === st.id
                        ? 'bg-[#16181D] text-white'
                        : 'bg-white border border-[#E3E4E8] text-[#16181D]'
                    }`}
                  >
                    <Icon size={15} strokeWidth={2.1} className="shrink-0" />
                    <span>{st.label}</span>
                  </button>
                );
              })}
            </div>

            {filteredOrders.length === 0 ? (
              <EmptyState
                title="Nenhum pedido ainda"
                description="Quando um cliente contratar um serviço da sua loja, ele aparecerá aqui."
              />
            ) : (
              <div className="space-y-2.5">
                {filteredOrders.map((ord) => {
                  const badge = getOrderStatusStyle(ord.status);
                  return (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => setSelectedOrderId(ord.id)}
                      className="w-full text-left bg-white border border-[#E3E4E8] rounded-[14px] p-3.5"
                    >
                      <div className="flex justify-between items-center gap-2">
                        <div className="text-[15px] font-bold truncate tabular-nums">
                          #{ord.code} · {ord.serviceName}
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-[8px] shrink-0 ${badge.bg} ${badge.text}`}
                        >
                          {ORDER_STATUS_LABEL[ord.status]}
                        </span>
                      </div>
                      <div className="text-[13px] text-[#5F6368] mt-1">
                        {ord.clientName} · {ord.deviceModel}
                      </div>
                      <div className="text-[13px] font-bold text-[#16181D] mt-1.5 tabular-nums">
                        {formatBRL(ord.total)} · {ord.warrantyDays} dias de garantia
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================== ABA CATÁLOGO ===================== */}
      {tab === 'catalogo' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="bg-white px-4 zunet-header-safe-top pb-3.5 border-b border-[#ECEDF0] shrink-0">
            <div className="flex items-center justify-between gap-2 h-[44px]">
              <div className="min-w-0">
                <div className="text-[12px] text-[#5F6368] font-semibold truncate">
                  {currentStore.name}
                </div>
                <div className="text-[20px] font-extrabold tracking-[-0.5px]">
                  Catálogo de serviços
                </div>
              </div>
              <button
                type="button"
                onClick={openNewServiceModal}
                className="h-[44px] px-3.5 rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold shrink-0"
              >
                + Novo
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-6">
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {(
                ['Todos', 'Tela', 'Bateria', 'Reparos', 'Acessórios', 'iPhone', 'Samsung'] as const
              ).map((cat) => {
                const active = catalogFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCatalogFilter(cat)}
                    className={`h-[44px] px-4 rounded-[22px] text-[14px] font-semibold whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#16181D] text-white'
                        : 'bg-white border border-[#E3E4E8] text-[#16181D]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              {filteredServices.length === 0 ? (
                <div className="col-span-2">
                  <EmptyState
                    title="Nenhum serviço cadastrado"
                    description="Adicione serviços por modelo de aparelho para aparecerem no app do cliente."
                    action={
                      <button
                        type="button"
                        onClick={openNewServiceModal}
                        className="w-full h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold flex items-center justify-center gap-1.5"
                      >
                        <Plus size={18} /> Cadastrar serviço
                      </button>
                    }
                  />
                </div>
              ) : (
                filteredServices.map((srv) => (
                  <article
                    key={srv.id}
                    className="min-w-0 bg-white rounded-[16px] p-3 border border-[#E3E4E8] shadow-[0_1px_3px_rgba(22,24,29,0.05)] flex flex-col justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex items-start justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => openEditServiceModal(srv)}
                          className="text-left min-w-0 flex-1"
                        >
                          <h3 className="text-[14px] leading-tight font-bold text-[#16181D] line-clamp-2">
                            {srv.name}
                          </h3>
                          <p className="text-[11px] text-[#5F6368] mt-1 line-clamp-2">
                            {srv.deviceModel}
                          </p>
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={srv.active}
                          aria-label={`Alternar ${srv.name}`}
                          onClick={() => toggleServiceActive(srv.id)}
                          className="w-[36px] h-[36px] -mt-1 -mr-1 flex items-center justify-center shrink-0"
                        >
                          <span
                            className={`w-[32px] h-[19px] rounded-full relative transition-colors block ${
                              srv.active ? 'bg-[#1B9A47]' : 'bg-[#C5C8CF]'
                            }`}
                          >
                            <span
                              className={`absolute top-[2px] w-[15px] h-[15px] rounded-full bg-white transition-all ${
                                srv.active ? 'right-[2px]' : 'left-[2px]'
                              }`}
                            />
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5 mt-2.5">
                        <span className="text-[10px] leading-4 bg-[#F4F5F7] text-[#5F6368] px-2 py-0.5 rounded-full">
                          {srv.estimatedTime}
                        </span>
                        <span className="text-[10px] leading-4 bg-[#EAF6EE] text-[#17692F] px-2 py-0.5 rounded-full font-semibold">
                          {srv.warrantyDays} dias de garantia
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-[#F0F1F4] flex flex-col gap-2">
                      <span className="text-[16px] font-extrabold text-[#16181D] tabular-nums">
                        {formatBRL(srv.price)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEditServiceModal(srv)}
                        className="w-full min-h-[36px] bg-[#B91C3C] text-white text-[12px] font-semibold py-2 rounded-[11px]"
                      >
                        Editar serviço
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================== ABA FINANCEIRO ===================== */}
      {tab === 'financeiro' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="bg-white px-4 zunet-header-safe-top pb-3.5 border-b border-[#ECEDF0] shrink-0">
            <div className="text-[12px] text-[#5F6368] font-semibold">
              {currentStore.name}
            </div>
            <div className="text-[20px] font-extrabold tracking-[-0.5px]">
              Financeiro
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-3.5 pb-6 space-y-3">
            <div className="bg-[#16181D] text-white rounded-[16px] p-4">
              <div className="text-[12px] opacity-80 font-semibold">
                Receita líquida estimada (mês)
              </div>
              <div className="text-[28px] font-extrabold mt-1 tabular-nums">
                {formatBRL(netRevenue)}
              </div>
              <div className="flex gap-4 mt-3 pt-3 border-t border-white/15 text-[12px]">
                <div>
                  <div className="opacity-75">Bruto</div>
                  <div className="font-bold tabular-nums mt-0.5">
                    {formatBRL(totalMonthRevenue)}
                  </div>
                </div>
                <div>
                  <div className="opacity-75">Comissão ({commissionRate}%)</div>
                  <div className="font-bold tabular-nums mt-0.5">
                    - {formatBRL(commissionAmount)}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <StoreAvatar store={currentStore} size="md" />
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#16181D]">
                      Foto / Logo da loja
                    </div>
                    <div className="text-[12px] text-[#5F6368]">
                      Exibida para os clientes no app ZUNET
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <label className="flex-1 h-[42px] px-3.5 rounded-[12px] bg-[var(--brand)] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload size={15} />
                  <span>{currentStore.logoUrl ? 'Trocar foto da logo' : 'Adicionar foto da logo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleStoreLogoUpload(currentStore.id, e)}
                    className="hidden"
                  />
                </label>
                {currentStore.logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      updateStoreLogo(currentStore.id, undefined);
                      showToast('Foto da logo removida.');
                    }}
                    className="h-[42px] px-3 rounded-[12px] border border-[#E3E4E8] bg-white text-[#5F6368] text-[13px] font-semibold flex items-center justify-center gap-1 shrink-0"
                  >
                    <Trash2 size={14} />
                    <span>Remover</span>
                  </button>
                )}
              </div>
            </div>

            <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-[12px] text-[#5F6368] font-semibold">
                  Seu plano atual
                </div>
                <div className="text-[16px] font-extrabold mt-0.5">
                  {activePlan?.name ?? getPlanLabel(currentStore.plan)} ·{' '}
                  {formatBRLCents(activePlan?.monthlyPrice ?? 0)}/mês
                </div>
                <div className="text-[12px] text-[#5F6368] mt-0.5">
                  Comissão de {commissionRate}% por pedido
                </div>
              </div>
              <button
                type="button"
                onClick={() => (onOpenPlans ? onOpenPlans() : setPremiumModalOpen(true))}
                className="h-[44px] px-3.5 rounded-[12px] bg-[var(--brand)] text-white text-[13px] font-bold shrink-0"
              >
                Ver planos
              </button>
            </div>

            <div>
              <div className="text-[14px] font-bold mb-2">
                Cobranças da loja
              </div>
              {storeInvoices.length === 0 ? (
                <EmptyState
                  title="Nenhuma cobrança registrada"
                  description="As faturas do seu plano ou comissões aparecerão aqui."
                />
              ) : (
                <div className="bg-white border border-[#E3E4E8] rounded-[14px] overflow-hidden">
                  {storeInvoices.map((inv, idx) => (
                    <div
                      key={inv.id}
                      className={`px-3.5 py-3 flex items-center justify-between text-[14px] ${
                        idx > 0 ? 'border-t border-[#F0F1F4]' : ''
                      }`}
                    >
                      <div>
                        <div className="font-bold capitalize">
                          Plano {inv.plan} · {formatBRL(inv.amount)}
                        </div>
                        <div className="text-[12px] text-[#5F6368]">
                          Vencimento {inv.dueDate}
                        </div>
                      </div>
                      <span
                        className={`text-[13px] font-bold ${
                          inv.status === 'pago'
                            ? 'text-[#17692F]'
                            : inv.status === 'atrasado'
                            ? 'text-[#A8203A]'
                            : 'text-[#8A5300]'
                        }`}
                      >
                        {inv.status === 'pago'
                          ? 'Pago'
                          : inv.status === 'atrasado'
                          ? 'Atrasado'
                          : 'Pendente'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="w-full h-[48px] rounded-[14px] border border-[#E3E4E8] bg-white text-[#A8203A] text-[15px] font-bold flex items-center justify-center gap-2"
            >
              <LogOut size={18} /> Sair da conta da loja
            </button>
          </div>
        </div>
      )}

      {/* ===================== ABA LOJA ===================== */}
      {tab === 'loja' && (
        <StoreLojaSection
          store={currentStore}
          storeOrders={storeOrders}
          onSelectOrder={(orderId) => setSelectedOrderId(orderId)}
          onAdvanceStatus={(ord, nextStatus) => {
            const res = advanceOrderStatus(ord.id, nextStatus);
            if (!res.ok) {
              showToast(res.error ?? 'Não foi possível avançar o pedido.');
            } else {
              showToast(`Pedido #${ord.code} movido para ${ORDER_STATUS_LABEL[nextStatus]}.`);
            }
          }}
          onOpenQuoteModal={(ord) => {
            setQuoteOrder(ord);
            setQuotePrice(ord.total > 0 ? String(ord.total) : '');
            setQuoteEta(ord.estimatedDeliveryLabel || 'Hoje, até 18:00');
            setQuoteNote(ord.quoteNote ?? '');
          }}
          onFeedback={showToast}
        />
      )}

      {/* ===================== ABA PLACA QR ===================== */}
      {tab === 'placa' && (
        <ReviewPlaqueGenerator store={currentStore} onFeedback={showToast} />
      )}

      {/* ===================== MENU INFERIOR LOJISTA ===================== */}
      <nav
        data-theme-static="true"
        aria-label="Navegação do painel da loja"
        className={`shrink-0 w-full h-[76px] pb-[env(safe-area-inset-bottom)] border-t flex px-1 pt-1.5 z-30 transition-colors duration-200 ${
          isDarkTheme
            ? 'bg-[#111115] border-[#27272F]'
            : 'bg-[#FFFFFF] border-[#E4E4E7] shadow-[0_-2px_10px_rgba(22,24,29,0.04)]'
        }`}
      >
        {(
          [
            { id: 'resumo', label: 'Resumo', icon: <LayoutGrid size={20} /> },
            { id: 'loja', label: 'Loja', icon: <StoreIcon size={20} /> },
            { id: 'pedidos', label: 'Pedidos', icon: <Receipt size={20} /> },
            { id: 'catalogo', label: 'Catálogo', icon: <List size={20} /> },
            { id: 'financeiro', label: 'Financeiro', icon: <BarChart3 size={20} /> },
            { id: 'placa', label: 'Placa QR', icon: <QrCode size={20} /> },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex-1 min-w-0 h-[54px] flex flex-col items-center justify-center gap-1 text-[10.5px] whitespace-nowrap ${
                active
                  ? isDarkTheme
                    ? 'font-bold text-[#F87171]'
                    : 'font-bold text-[#B01E23]'
                  : isDarkTheme
                  ? 'font-semibold text-[#A1A1AA]'
                  : 'font-semibold text-[#5F6368]'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ===================== MODAL ENVIAR ORÇAMENTO ===================== */}
      {quoteOrder && (
        <div className="absolute inset-0 bg-black/45 z-40 flex items-end">
          <div className="w-full bg-white rounded-t-[20px] p-4 pb-6 space-y-3">
            <div className="text-[17px] font-extrabold">
              Enviar orçamento · #{quoteOrder.code}
            </div>
            <label className="block">
              <span className="text-[13px] font-semibold">Valor total (R$)</span>
              <input
                type="number"
                value={quotePrice}
                onChange={(e) => setQuotePrice(e.target.value)}
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold">Previsão de entrega</span>
              <input
                type="text"
                value={quoteEta}
                onChange={(e) => setQuoteEta(e.target.value)}
                placeholder="Ex.: Hoje, até 17:30"
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold">Detalhes para o cliente</span>
              <input
                type="text"
                value={quoteNote}
                onChange={(e) => setQuoteNote(e.target.value)}
                placeholder="Ex.: Peça original com garantia de 90 dias"
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px]"
              />
            </label>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuoteOrder(null)}
                className="flex-1 h-[48px] rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = Number(quotePrice.replace(',', '.'));
                  if (Number.isNaN(val) || val <= 0) {
                    showToast('Informe um valor de orçamento válido maior que zero.');
                    return;
                  }
                  sendOrderQuote(quoteOrder.id, val, quoteEta, quoteNote);
                  setQuoteOrder(null);
                  showToast('Orçamento enviado ao cliente.');
                }}
                className="flex-[1.5] h-[48px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Enviar orçamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL NOVO / EDITAR SERVIÇO ===================== */}
      {serviceModalOpen && (
        <div className="absolute inset-0 bg-black/45 z-40 flex items-end">
          <form
            onSubmit={handleSaveService}
            className="w-full bg-white rounded-t-[20px] p-4 pb-6 space-y-3 max-h-[85%] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="text-[17px] font-extrabold">
                {editingService ? 'Editar serviço' : 'Novo serviço'}
              </div>
              {editingService && (
                <button
                  type="button"
                  onClick={() => {
                    deleteService(editingService.id);
                    setServiceModalOpen(false);
                    showToast('Serviço removido.');
                  }}
                  aria-label="Excluir serviço"
                  className="w-[44px] h-[44px] flex items-center justify-center text-[#A8203A]"
                >
                  <Trash2 size={18} />
                </button>
              )}
            </div>

            <label className="block">
              <span className="text-[13px] font-semibold">Nome do serviço</span>
              <input
                type="text"
                required
                value={srvName}
                onChange={(e) => setSrvName(e.target.value)}
                placeholder="Ex.: Troca de tela"
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px]"
              />
            </label>

            <label className="block">
              <span className="text-[13px] font-semibold">Categoria</span>
              <select
                value={srvCategory}
                onChange={(e) => setSrvCategory(e.target.value as ServiceCategory)}
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px]"
              >
                {(['Tela', 'Bateria', 'Reparos', 'Acessórios', 'iPhone', 'Samsung'] as const).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  )
                )}
              </select>
            </label>

            <label className="block">
              <span className="text-[13px] font-semibold">
                Marca e modelo do aparelho
              </span>
              <input
                type="text"
                required
                value={srvModel}
                onChange={(e) => setSrvModel(e.target.value)}
                placeholder="Ex.: iPhone 14 / Galaxy S23"
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[13px] font-semibold">Preço (R$)</span>
                <input
                  type="number"
                  required
                  min={1}
                  value={srvPrice}
                  onChange={(e) => setSrvPrice(e.target.value)}
                  placeholder="250"
                  className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px] tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Garantia (dias)</span>
                <input
                  type="number"
                  required
                  min={0}
                  value={srvWarranty}
                  onChange={(e) => setSrvWarranty(e.target.value)}
                  placeholder="90"
                  className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px] tabular-nums"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[13px] font-semibold">Prazo médio</span>
              <input
                type="text"
                required
                value={srvEta}
                onChange={(e) => setSrvEta(e.target.value)}
                placeholder="Ex.: 2 horas"
                className="w-full h-[46px] mt-1 px-3.5 rounded-[12px] border border-[#D5D8DF] text-[15px]"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setServiceModalOpen(false)}
                className="flex-1 h-[48px] rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-[1.5] h-[48px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL PLANOS ===================== */}
      {premiumModalOpen && (
        <div className="absolute inset-0 bg-black/45 z-40 flex items-end">
          <div className="w-full bg-white rounded-t-[20px] p-4 pb-6 space-y-3">
            <div className="text-[18px] font-extrabold">
              Plano {recommendedPlan?.name ?? 'Profissional'} ·{' '}
              {formatBRLCents(recommendedPlan?.monthlyPrice ?? 59.9)}/mês
            </div>
            <p className="text-[13px] text-[#4B5563] leading-relaxed">
              Tudo do plano Destaque, relatórios avançados, vários usuários, gerador de Display QR Code, catálogo compartilhável e histórico de clientes.
            </p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPremiumModalOpen(false)}
                className="flex-1 h-[48px] rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Agora não
              </button>
              <button
                type="button"
                onClick={() => {
                  upgradeStorePlan(currentStore.id, 'profissional');
                  setPremiumModalOpen(false);
                  showToast('Plano atualizado para Profissional.');
                }}
                className="flex-[1.6] h-[48px] rounded-[12px] bg-[#991B1B] text-white text-[14px] font-bold"
              >
                Ativar Profissional
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================== MODAL PERFIL / CONFIGURAÇÕES DA LOJA ===================== */}
      {profileModalOpen && (
        <div className="absolute inset-0 bg-black/45 z-40 flex items-end">
          <form
            onSubmit={handleSaveProfile}
            className="w-full bg-white rounded-t-[20px] p-4 pb-6 space-y-3 max-h-[88%] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <div className="text-[17px] font-extrabold text-[#16181D]">
                Perfil comercial e configurações
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setProfileModalOpen(false)}
                className="w-[36px] h-[36px] rounded-full hover:bg-[#F3F4F6] flex items-center justify-center"
              >
                <X size={18} />
              </button>
            </div>

            <label className="block">
              <span className="text-[12px] font-bold text-[#5F6368]">Nome da loja</span>
              <input
                type="text"
                required
                value={profName}
                onChange={(e) => setProfName(e.target.value)}
                className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
              />
            </label>

            <label className="block">
              <span className="text-[12px] font-bold text-[#5F6368]">WhatsApp de atendimento</span>
              <input
                type="text"
                value={profWhatsapp}
                onChange={(e) => setProfWhatsapp(e.target.value)}
                className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
              />
            </label>

            <label className="block">
              <span className="text-[12px] font-bold text-[#5F6368]">Endereço</span>
              <input
                type="text"
                value={profAddress}
                onChange={(e) => setProfAddress(e.target.value)}
                className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[12px] font-bold text-[#5F6368]">Bairro</span>
                <input
                  type="text"
                  value={profNeighborhood}
                  onChange={(e) => setProfNeighborhood(e.target.value)}
                  className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>
              <label className="block">
                <span className="text-[12px] font-bold text-[#5F6368]">Especialidade</span>
                <input
                  type="text"
                  value={profCategory}
                  onChange={(e) => setProfCategory(e.target.value)}
                  className="w-full h-[44px] mt-1 px-3 rounded-[10px] border border-[#D5D8DF] text-[14px]"
                />
              </label>
            </div>

            <label className="flex items-center gap-2.5 text-[13.5px] font-semibold text-[#16181D] pt-1">
              <input
                type="checkbox"
                checked={profFreeDelivery}
                onChange={(e) => setProfFreeDelivery(e.target.checked)}
              />
              <span>Oferecer entrega grátis na cidade</span>
            </label>

            <div className="pt-1">
              <ThemeSwitcher
                variant="cards"
                compactCards
                title="Tema global do aplicativo"
                className="px-0 py-2 border-b-0"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                className="flex-1 h-[46px] rounded-[12px] border border-[#D5D8DF] text-[14px] font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-[1.5] h-[46px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Salvar perfil
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Central de Notificações de Pedidos Completos (Admin Proprietário) */}
      {notificationsOpen && (
        <div
          className="absolute inset-0 bg-[#16181D]/55 z-50 flex items-end justify-center p-2.5"
          onClick={() => setNotificationsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Notificações de pedidos da loja"
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-[20px] max-h-[88%] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-4 pt-4 pb-3 border-b border-[#ECEDF0] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-[12px] bg-[#FDF2F3] text-[#B01E23] flex items-center justify-center shrink-0">
                  <Bell size={18} strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[16px] font-extrabold text-[#16181D] leading-tight">
                    Notificações de pedidos
                  </h2>
                  <p className="text-[12px] text-[#5F6368] truncate">
                    {unreadNotificationsCount > 0
                      ? `${unreadNotificationsCount} pedido(s) aguardando leitura`
                      : 'Todos os pedidos foram visualizados'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                aria-label="Fechar notificações"
                className="w-9 h-9 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#16181D] flex items-center justify-center shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-4 py-2.5 border-b border-[#ECEDF0] flex items-center justify-between gap-2 shrink-0 bg-[#FAFAFB]">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setNotifFilter('nao_lidas')}
                  className={`h-[34px] px-3 rounded-[10px] text-[12.5px] font-bold transition-colors ${
                    notifFilter === 'nao_lidas'
                      ? 'bg-[#16181D] text-white'
                      : 'bg-white border border-[#E3E4E8] text-[#5F6368]'
                  }`}
                >
                  Não lidas ({unreadNotificationsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setNotifFilter('todas')}
                  className={`h-[34px] px-3 rounded-[10px] text-[12.5px] font-bold transition-colors ${
                    notifFilter === 'todas'
                      ? 'bg-[#16181D] text-white'
                      : 'bg-white border border-[#E3E4E8] text-[#5F6368]'
                  }`}
                >
                  Todas ({storeOrders.length})
                </button>
              </div>
              {unreadNotificationsCount > 0 && (
                <button
                  type="button"
                  onClick={markAllOrderNotificationsRead}
                  className="text-[12px] font-bold text-[#A62632] hover:underline shrink-0"
                >
                  Marcar lidas
                </button>
              )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 bg-[#FAFAFB]">
              {filteredNotificationOrders.length === 0 ? (
                <div className="rounded-[14px] border border-[#E3E4E8] bg-white p-6 text-center">
                  <div className="text-[14px] font-bold text-[#16181D]">
                    {notifFilter === 'nao_lidas'
                      ? 'Nenhuma notificação pendente'
                      : 'Nenhum pedido recebido ainda'}
                  </div>
                  <p className="text-[12.5px] text-[#5F6368] mt-1">
                    Quando um cliente fizer um pedido ou orçamento para {currentStore.name}, o pedido completo aparecerá aqui.
                  </p>
                </div>
              ) : (
                filteredNotificationOrders.map((ord) => {
                  const isUnread = !readOrderIdSet.has(ord.id);
                  const badge = getOrderStatusStyle(ord.status);
                  return (
                    <div
                      key={ord.id}
                      className={`rounded-[14px] border bg-white p-3.5 space-y-2.5 transition-colors ${
                        isUnread
                          ? 'border-[#F2C6CB] shadow-[0_2px_12px_rgba(176,30,35,0.08)]'
                          : 'border-[#E3E4E8]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {isUnread && (
                              <span
                                className="w-2 h-2 rounded-full bg-[#B01E23] shrink-0"
                                aria-label="Não lida"
                              />
                            )}
                            <span className="text-[14px] font-extrabold text-[#16181D] tabular-nums">
                              Pedido #{ord.code}
                            </span>
                            <span
                              className={`text-[10.5px] font-bold px-2 py-0.5 rounded-[7px] ${badge.bg} ${badge.text}`}
                            >
                              {ORDER_STATUS_LABEL[ord.status]}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#5F6368] mt-0.5">
                            {formatShortDate(ord.createdAt)}
                            {ord.statusHistory[0]?.timestamp
                              ? ` · ${ord.statusHistory[0].timestamp}`
                              : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[14.5px] font-extrabold text-[#B01E23] tabular-nums">
                            {ord.total > 0 ? formatBRLCents(ord.total) : 'Sob orçamento'}
                          </div>
                          {ord.pin && (
                            <div className="text-[11px] font-bold text-[#5F6368] tabular-nums">
                              PIN {ord.pin}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="rounded-[11px] bg-[#FAFAFB] border border-[#ECEDF0] p-2.5 space-y-1.5 text-[12px] text-[#374151]">
                        <div>
                          <span className="font-bold text-[#16181D]">Produto/Serviço:</span>{' '}
                          {ord.serviceName}
                        </div>
                        <div>
                          <span className="font-bold text-[#16181D]">Aparelho:</span>{' '}
                          {ord.deviceModel}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <User size={12} className="text-[#A62632] shrink-0" />
                          <span className="font-bold text-[#16181D]">{ord.clientName}</span>
                          {ord.clientPhone && (
                            <span className="inline-flex items-center gap-1 text-[#5F6368] tabular-nums">
                              <Phone size={11} className="shrink-0" />
                              {formatPhoneBR(ord.clientPhone)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-start gap-1.5">
                          <MapPin size={12} className="text-[#A62632] shrink-0 mt-0.5" />
                          <span>
                            {ord.deliveryMode === 'retirada'
                              ? `Retirar na loja (${currentStore.name} — ${currentStore.neighborhood})`
                              : `Entrega: ${ord.deliveryAddress || currentStore.city}`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CreditCard size={12} className="text-[#A62632] shrink-0" />
                          <span>Pagamento: {ord.paymentMethod}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck size={12} className="text-[#A62632] shrink-0" />
                          <span>
                            {ord.warrantyDays} dias de garantia · {ord.estimatedDeliveryLabel}
                          </span>
                        </div>
                        {ord.quoteNote && (
                          <div className="pt-1 border-t border-[#E5E7EB]">
                            <span className="font-bold text-[#16181D]">Observação:</span>{' '}
                            {ord.quoteNote}
                          </div>
                        )}
                      </div>

                      <div className="flex gap-2">
                        {ord.status === 'recebido' && (
                          <button
                            type="button"
                            onClick={() => {
                              setNotificationsOpen(false);
                              handleAdvanceWithWhatsApp(ord.id, 'diagnostico');
                            }}
                            className="flex-1 h-[38px] rounded-[10px] bg-[var(--brand)] text-white text-[12.5px] font-bold"
                          >
                            Aceitar pedido
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            markOrderNotificationRead(ord.id);
                            setNotificationsOpen(false);
                            setSelectedOrderId(ord.id);
                          }}
                          className="flex-1 h-[38px] rounded-[10px] border border-[#D5D8DF] bg-white text-[#16181D] text-[12.5px] font-bold"
                        >
                          Abrir pedido
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {feedbackToast && (
        <div className="absolute top-20 left-4 right-4 bg-[#16181D] text-white text-[13px] font-semibold rounded-[12px] px-3.5 py-2.5 shadow-lg z-30">
          {feedbackToast}
        </div>
      )}
    </MobileShell>
  );
}
