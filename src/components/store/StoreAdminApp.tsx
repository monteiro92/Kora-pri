import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Inbox,
  Layers,
  LayoutGrid,
  List,
  LogOut,
  PackageCheck,
  Plus,
  QrCode,
  Receipt,
  Store as StoreIcon,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import { Order, OrderStatus, ServiceCategory, ServiceItem } from '../../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatBRLCents,
  getOrderStatusStyle,
  getPlanLabel,
  NEXT_ORDER_STATUS,
  ORDER_STATUS_LABEL,
  ORDER_STEPS,
  readImageAsLogoDataUrl,
} from '../../utils/format';
import { formatPhoneBR } from '../../utils/masks';
import { EmptyState, MobileShell, StoreAvatar } from '../BrandUI';
import { ReviewPlaqueGenerator } from './ReviewPlaqueGenerator';
import { StoreLojaSection } from './StoreLojaSection';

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
    advanceOrderStatus,
    sendOrderQuote,
    updateOrderInternalNotes,
    addService,
    updateService,
    deleteService,
    toggleServiceActive,
    upgradeStorePlan,
  } = useKora();

  const handleLogout = onLogout ?? logout;

  const [tab, setTab] = useState<StoreTab>('resumo');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'todos'>('recebido');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>('Todos');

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
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    setTimeout(() => setFeedbackToast(null), 2600);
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
        ? state.orders.filter((o) => o.storeId === currentStore.id)
        : [],
    [state.orders, currentStore]
  );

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
    const whatsappClientUrl = buildWhatsAppUrl(
      selectedOrder.clientPhone,
      `Olá ${selectedOrder.clientName}, aqui é da ${currentStore.name} sobre o pedido #${selectedOrder.code} (${selectedOrder.serviceName}).`
    );

    return (
      <MobileShell>
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB] relative">
          <div className="bg-white px-4 zunet-header-safe-top pb-3.5 border-b border-[#ECEDF0] flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedOrderId(null)}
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

            {/* Cliente + WhatsApp */}
            <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 flex items-center justify-between gap-2">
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
              <a
                href={whatsappClientUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-[44px] px-3.5 rounded-[12px] border border-[#BFE3CB] bg-[#EAF6EE] text-[#17692F] text-[13px] font-bold flex items-center justify-center shrink-0"
              >
                WhatsApp
              </a>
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
                  onClick={() => {
                    advanceOrderStatus(selectedOrder.id, 'cancelado');
                    showToast('Pedido cancelado e cliente notificado.');
                  }}
                  className="flex-1 h-[52px] rounded-[14px] border border-[#D5D8DF] bg-white text-[15px] font-semibold text-[#16181D]"
                >
                  Cancelar
                </button>
                {nextAction && (
                  <button
                    type="button"
                    onClick={() => {
                      advanceOrderStatus(selectedOrder.id, nextAction.next);
                      showToast(
                        `Status atualizado para "${ORDER_STATUS_LABEL[nextAction.next]}" e cliente notificado.`
                      );
                    }}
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
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="bg-white px-4 zunet-header-safe-top pb-3.5 border-b border-[#ECEDF0] shrink-0">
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
                  <div className="text-[12px] text-[#5F6368] font-semibold">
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
                    : currentStore.status === 'pausada'
                    ? 'Pausada'
                    : currentStore.isOpen
                    ? 'Loja aberta'
                    : 'Loja fechada'}
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sair da conta da loja"
                  title="Sair"
                  className="h-[40px] px-2.5 rounded-[12px] border border-[#E3E4E8] bg-white hover:bg-[#FDECEF] hover:border-[#F5C2CB] text-[#16181D] hover:text-[#A8203A] text-[12.5px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <LogOut size={15} strokeWidth={2.1} className="shrink-0" />
                  <span>Sair</span>
                </button>
              </div>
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

            {currentStore.status === 'pausada' && (
              <div className="mb-3 rounded-[14px] bg-[#FDECEF] border border-[#F5C2CB] p-3.5 text-[13px] text-[#A8203A]">
                <strong className="block text-[14px]">Loja pausada</strong>
                Sua loja está oculta no app do cliente no momento.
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
                        onClick={() => setSelectedOrderId(ord.id)}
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
                            onClick={() => {
                              advanceOrderStatus(ord.id, 'diagnostico');
                              showToast(
                                `Pedido #${ord.code} aceito e cliente notificado.`
                              );
                            }}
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
        aria-label="Navegação do painel da loja"
        className="shrink-0 w-full h-[76px] pb-[env(safe-area-inset-bottom)] bg-white border-t border-[#ECEDF0] flex px-1 pt-1.5 z-30 shadow-[0_-2px_10px_rgba(22,24,29,0.04)]"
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
                  ? 'font-bold text-[var(--brand)]'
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

      {feedbackToast && (
        <div className="absolute top-20 left-4 right-4 bg-[#16181D] text-white text-[13px] font-semibold rounded-[12px] px-3.5 py-2.5 shadow-lg z-30">
          {feedbackToast}
        </div>
      )}
    </MobileShell>
  );
}
