import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Package,
  Percent,
  Store as StoreIcon,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import { NotificationCategory, NotificationItem } from '../../types';
import { playNotificationSound } from '../../utils/notificationSounds';

type FilterTabId = 'todas' | NotificationCategory;

function deriveOrderCode(n: NotificationItem): string {
  if (n.orderCode) return n.orderCode;
  const match = `${n.title} ${n.body}`.match(/#\d{3,6}/);
  return match ? match[0] : '#4039';
}

function deriveStoreName(n: NotificationItem): string {
  if (n.storeName) return n.storeName;
  if (n.body.toLowerCase().includes('zunet centro')) return 'ZUNET Centro';
  return 'ZUNET Centro';
}

function deriveItemLabel(n: NotificationItem): string {
  if (n.itemLabel) return n.itemLabel;
  const parenMatch = n.body.match(/\(([^)]+)\)/);
  if (parenMatch) return parenMatch[1];
  if (n.body.toLowerCase().includes('troca de bateria')) return 'Troca de bateria';
  if (n.body.toLowerCase().includes('troca de tela')) return 'Troca de tela';
  return n.title;
}

function deriveStepIndex(n: NotificationItem): 0 | 1 | 2 {
  if (typeof n.stepIndex === 'number') return n.stepIndex;
  const text = `${n.title} ${n.body}`.toLowerCase();
  if (text.includes('pronto') || text.includes('finalizou') || text.includes('entregue')) {
    return 2;
  }
  if (text.includes('reparo') || text.includes('começou') || text.includes('separação')) {
    return 1;
  }
  return 0;
}

function deriveStatusVariant(
  n: NotificationItem
): 'received' | 'repair' | 'ready' | 'promo' {
  if (n.statusVariant) return n.statusVariant;
  if (n.type === 'promocao') return 'promo';
  const text = `${n.title} ${n.body}`.toLowerCase();
  if (text.includes('pronto') || text.includes('finalizou')) return 'ready';
  if (n.type === 'reparo' || text.includes('reparo') || text.includes('troca de tela')) {
    return 'repair';
  }
  return 'received';
}

function deriveDateGroup(n: NotificationItem): 'hoje' | 'ontem' {
  if (n.dateGroup) return n.dateGroup;
  const label = n.timeLabel.trim().toLowerCase();
  if (label === 'ontem' || /^\d{1,2}\/\d{1,2}/.test(label)) return 'ontem';
  return 'hoje';
}

/**
 * Formata números de pedido (#XXXX), nomes de produtos entre parênteses
 * e termos-chave de serviços/promoções em negrito via nós React seguros.
 */
function RichNotificationBody({ body }: { body: string }) {
  const regex =
    /(#\d{3,6}|\([^)]+\)|troca de bateria|troca de tela|10% em acessórios)/gi;
  const parts = body.split(regex);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (part.startsWith('(') && part.endsWith(')') && part.length > 2) {
          const inner = part.slice(1, -1);
          return (
            <React.Fragment key={idx}>
              (
              <strong className="font-semibold text-[#111111]">{inner}</strong>
              )
            </React.Fragment>
          );
        }
        const isHighlighted =
          /^#\d{3,6}$/.test(part) ||
          /^(troca de bateria|troca de tela|10% em acessórios)$/i.test(part);
        if (isHighlighted) {
          return (
            <strong key={idx} className="font-semibold text-[#111111]">
              {part}
            </strong>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

export function NotificationsScreen({
  onBack,
  onOpenOrder,
  onUseCoupon,
}: {
  onBack: () => void;
  onOpenOrder: (orderId: string) => void;
  onUseCoupon?: (storeName: string, couponCode: string) => void;
}) {
  const {
    state,
    currentUser,
    markNotificationRead,
    markAllNotificationsRead,
  } = useKora();

  const [filter, setFilter] = useState<FilterTabId>('todas');
  const [soundMuted, setSoundMuted] = useState(false);
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);
  const [copiedCoupon, setCopiedCoupon] = useState(false);

  const targetUserId = currentUser?.id ?? 'user-cliente-1';

  const userNotifications = useMemo(
    () => state.notifications.filter((n) => n.userId === targetUserId),
    [state.notifications, targetUserId]
  );

  const selectedNotif = useMemo(
    () => userNotifications.find((n) => n.id === selectedNotifId) ?? null,
    [userNotifications, selectedNotifId]
  );

  const unreadCounts = useMemo(() => {
    const counts = { todas: 0, pedido: 0, reparo: 0, promocao: 0 };
    for (const n of userNotifications) {
      if (!n.read) {
        counts.todas += 1;
        if (n.type === 'pedido') counts.pedido += 1;
        else if (n.type === 'reparo') counts.reparo += 1;
        else if (n.type === 'promocao') counts.promocao += 1;
      }
    }
    return counts;
  }, [userNotifications]);

  const filtered = useMemo(
    () =>
      userNotifications.filter((n) =>
        filter === 'todas' ? true : n.type === filter
      ),
    [userNotifications, filter]
  );

  const grouped = useMemo(() => {
    const hoje: NotificationItem[] = [];
    const ontem: NotificationItem[] = [];
    for (const item of filtered) {
      if (deriveDateGroup(item) === 'ontem') {
        ontem.push(item);
      } else {
        hoje.push(item);
      }
    }
    return { hoje, ontem };
  }, [filtered]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedNotifId) {
        setSelectedNotifId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedNotifId]);

  const handleToggleSound = () => {
    const nextMuted = !soundMuted;
    setSoundMuted(nextMuted);
    if (!nextMuted) {
      playNotificationSound('tap', false);
    }
  };

  const handleSelectFilter = (next: FilterTabId) => {
    setFilter((prev) => (prev === next ? 'todas' : next));
    playNotificationSound('tap', soundMuted);
  };

  const handleMarkAllRead = () => {
    markAllNotificationsRead();
    playNotificationSound('success', soundMuted);
  };

  const handleOpenNotification = (notif: NotificationItem) => {
    if (!notif.read) {
      markNotificationRead(notif.id);
    }
    setCopiedCoupon(false);
    setSelectedNotifId(notif.id);
    playNotificationSound('pop', soundMuted);
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      }
    } catch {
      // Fallback visual feedback even in restricted iframe clipboard contexts
    }
    setCopiedCoupon(true);
    playNotificationSound('success', soundMuted);
    window.setTimeout(() => {
      setCopiedCoupon(false);
    }, 2000);
  };

  const handleUseCoupon = (notif: NotificationItem) => {
    playNotificationSound('tap', soundMuted);
    const storeName = deriveStoreName(notif);
    const couponCode = notif.couponCode || 'ZUNET10';
    setSelectedNotifId(null);
    if (onUseCoupon) {
      onUseCoupon(storeName, couponCode);
    } else {
      onBack();
    }
  };

  const renderCategoryIcon = (notif: NotificationItem, size: 'sm' | 'md' = 'sm') => {
    const variant = deriveStatusVariant(notif);
    const box = size === 'md' ? 'w-11 h-11 rounded-2xl' : 'w-10 h-10 rounded-xl';
    const iconSize = size === 'md' ? 20 : 18;

    if (variant === 'ready') {
      return (
        <div
          className={`${box} bg-[#ECFDF5] text-[#10B981] flex items-center justify-center shrink-0`}
        >
          <CheckCircle2 size={iconSize} strokeWidth={2.1} />
        </div>
      );
    }
    if (variant === 'repair') {
      return (
        <div
          className={`${box} bg-[#EFF6FF] text-[#3B82F6] flex items-center justify-center shrink-0`}
        >
          <Wrench size={iconSize} strokeWidth={2.1} />
        </div>
      );
    }
    if (variant === 'promo') {
      return (
        <div
          className={`${box} bg-[#111111]/[0.06] text-[#111111] flex items-center justify-center shrink-0`}
        >
          <Percent size={iconSize} strokeWidth={2.2} />
        </div>
      );
    }
    return (
      <div
        className={`${box} bg-[#F3F4F6] text-[#111111] flex items-center justify-center shrink-0`}
      >
        <Package size={iconSize} strokeWidth={2} />
      </div>
    );
  };

  const renderUnreadDotColor = (notif: NotificationItem) => {
    const variant = deriveStatusVariant(notif);
    if (variant === 'ready') return 'bg-[#10B981]';
    if (variant === 'repair') return 'bg-[#3B82F6]';
    return 'bg-[#111111]';
  };

  const renderNotificationCard = (notif: NotificationItem) => {
    const unread = !notif.read;
    return (
      <button
        key={notif.id}
        type="button"
        onClick={() => handleOpenNotification(notif)}
        className={`w-full text-left flex items-center gap-3 p-3.5 rounded-2xl border transition-all active:scale-[0.985] ${
          unread
            ? 'bg-[#FFFFFF] border-[#E5E7EB] shadow-[0_2px_8px_rgba(17,17,17,0.04)]'
            : 'bg-[#FFFFFF]/80 border-[#ECEEF2] hover:bg-[#FFFFFF]'
        }`}
      >
        <div className="relative shrink-0">
          {renderCategoryIcon(notif)}
          {unread && (
            <span
              aria-label="Não lida"
              className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#FFFFFF] ${renderUnreadDotColor(
                notif
              )}`}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <h3
              className={`text-[14px] leading-snug truncate ${
                unread
                  ? 'font-bold text-[#111111]'
                  : 'font-semibold text-[#374151]'
              }`}
            >
              {notif.title}
            </h3>
            <span
              className={`text-[11.5px] whitespace-nowrap shrink-0 tabular-nums ${
                unread
                  ? 'font-semibold text-[#111111]'
                  : 'font-medium text-[#6B7280]'
              }`}
            >
              {notif.timeLabel}
            </span>
          </div>
          <p className="text-[13px] text-[#6B7280] mt-0.5 leading-[1.42] line-clamp-2">
            <RichNotificationBody body={notif.body} />
          </p>
        </div>

        <ChevronRight
          size={17}
          strokeWidth={2}
          className="text-[#9CA3AF] shrink-0"
        />
      </button>
    );
  };

  const filterTabs: { id: FilterTabId; label: string; unread: number }[] = [
    { id: 'reparo', label: 'Reparos', unread: unreadCounts.reparo },
    { id: 'promocao', label: 'Promoções', unread: unreadCounts.promocao },
  ];

  const hasLinkedOrder =
    selectedNotif?.orderId &&
    state.orders.some((o) => o.id === selectedNotif.orderId);

  return (
    <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F8F9FA]">

      {/* Cabeçalho Fixo Minimalista */}
      <header className="shrink-0 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-[#ECEEF2] px-4 pt-3.5 pb-3 z-10">
        <div className="flex items-center justify-between gap-2 min-h-[44px]">
          <div className="flex items-center gap-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                playNotificationSound('tap', soundMuted);
                onBack();
              }}
              aria-label="Voltar"
              className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center rounded-full text-[#111111] hover:bg-[#F3F4F6] active:scale-95 transition-all shrink-0"
            >
              <ChevronLeft size={22} strokeWidth={2.2} />
            </button>
            <h1 className="text-[19px] font-extrabold tracking-[-0.45px] text-[#111111] truncate">
              Notificações
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-label={soundMuted ? 'Ativar som' : 'Mutar som'}
              title={soundMuted ? 'Som mutado — toque para ativar' : 'Som ativo — toque para mutar'}
              className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center transition-all active:scale-95 ${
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
        </div>

        {/* Ação rápida: somente quando houver notificações não lidas */}
        {unreadCounts.todas > 0 && (
          <div className="flex items-center justify-between mt-1.5 pl-0.5">
            <span className="text-[12px] text-[#6B7280] font-medium tabular-nums">
              {unreadCounts.todas}{' '}
              {unreadCounts.todas === 1 ? 'não lida' : 'não lidas'}
            </span>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#111111] hover:text-[#374151] py-1 px-1.5 -mr-1.5 rounded-lg active:scale-95 transition-all"
            >
              <CheckCheck size={15} strokeWidth={2.2} className="text-[#10B981]" />
              <span>Marcar todas como lidas</span>
            </button>
          </div>
        )}

        {/* Abas de Filtro Dinâmicas */}
        <div
          role="tablist"
          aria-label="Filtrar notificações"
          className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-0.5"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => handleSelectFilter(tab.id)}
                className={`h-[36px] px-3.5 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all active:scale-95 tabular-nums ${
                  active
                    ? 'bg-[#111111] text-[#FFFFFF] shadow-[0_2px_6px_rgba(17,17,17,0.16)]'
                    : 'bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] hover:border-[#D1D5DB]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.unread > 0 && (
                  <span
                    className={`text-[11.5px] font-bold ${
                      active ? 'text-white/85' : 'text-[#6B7280]'
                    }`}
                  >
                    ({tab.unread})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Lista Agrupada por Data (Hoje / Ontem) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-8 space-y-5">
        {filtered.length === 0 ? (
          <div className="mt-6 bg-[#FFFFFF] border border-[#ECEEF2] rounded-2xl p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#F3F4F6] text-[#111111] mx-auto flex items-center justify-center">
              <Bell size={20} strokeWidth={2} />
            </div>
            <h2 className="text-[15px] font-bold text-[#111111] mt-3.5">
              Nenhuma notificação nesta aba
            </h2>
            <p className="text-[13px] text-[#6B7280] mt-1 max-w-[260px] mx-auto leading-relaxed">
              Quando houver atualizações de pedidos, reparos ou cupons, elas aparecerão aqui.
            </p>
          </div>
        ) : (
          <>
            {grouped.hoje.length > 0 && (
              <section aria-label="Notificações de hoje">
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <h2 className="text-[12px] font-bold uppercase tracking-[0.07em] text-[#6B7280]">
                    Hoje
                  </h2>
                  <span className="text-[11.5px] font-medium text-[#9CA3AF] tabular-nums">
                    {grouped.hoje.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {grouped.hoje.map(renderNotificationCard)}
                </div>
              </section>
            )}

            {grouped.ontem.length > 0 && (
              <section aria-label="Notificações de ontem">
                <div className="flex items-center justify-between px-1 mb-2.5">
                  <h2 className="text-[12px] font-bold uppercase tracking-[0.07em] text-[#6B7280]">
                    Ontem
                  </h2>
                  <span className="text-[11.5px] font-medium text-[#9CA3AF] tabular-nums">
                    {grouped.ontem.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {grouped.ontem.map(renderNotificationCard)}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Bottom-Sheet de Detalhes da Notificação */}
      {selectedNotif && (
        <div
          className="absolute inset-0 z-40 flex flex-col justify-end bg-black/45 backdrop-blur-[2px] zunet-overlay-enter"
          onClick={() => setSelectedNotifId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedNotif.title}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FFFFFF] rounded-t-[28px] px-5 pt-2.5 pb-6 shadow-[0_-12px_40px_rgba(17,17,17,0.18)] max-h-[86%] overflow-y-auto zunet-sheet-enter"
          >
            {/* Grab handle */}
            <div className="w-10 h-1.5 rounded-full bg-[#D1D5DB] mx-auto mb-4" />

            {/* Header do sheet */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {renderCategoryIcon(selectedNotif, 'md')}
                <div className="min-w-0">
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#6B7280]">
                    {selectedNotif.type === 'promocao'
                      ? 'Cupom exclusivo'
                      : selectedNotif.type === 'reparo'
                      ? 'Assistência técnica'
                      : 'Acompanhamento de pedido'}
                  </div>
                  <h2 className="text-[17px] font-extrabold text-[#111111] tracking-[-0.3px] leading-snug">
                    {selectedNotif.title}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fechar detalhes"
                onClick={() => setSelectedNotifId(null)}
                className="w-9 h-9 rounded-full bg-[#F3F4F6] hover:bg-[#E5E7EB] text-[#111111] flex items-center justify-center shrink-0 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-[14px] text-[#6B7280] mt-3 leading-relaxed">
              <RichNotificationBody body={selectedNotif.body} />
            </p>

            {/* Conteúdo: PEDIDO ou REPARO */}
            {selectedNotif.type !== 'promocao' ? (
              <div className="mt-5 space-y-4">
                {/* Timeline Stepper Visual */}
                {(() => {
                  const stepIdx = deriveStepIndex(selectedNotif);
                  const variant = deriveStatusVariant(selectedNotif);
                  const isRepair = selectedNotif.type === 'reparo';
                  const steps = isRepair
                    ? ['Recebido', 'Em bancada', 'Pronto']
                    : ['Recebido', 'Em separação', 'Pronto / Entrega'];

                  const accentBg =
                    variant === 'ready'
                      ? 'bg-[#10B981]'
                      : variant === 'repair'
                      ? 'bg-[#3B82F6]'
                      : 'bg-[#111111]';

                  const accentText =
                    variant === 'ready'
                      ? 'text-[#10B981]'
                      : variant === 'repair'
                      ? 'text-[#3B82F6]'
                      : 'text-[#111111]';

                  return (
                    <div className="bg-[#F8F9FA] border border-[#ECEEF2] rounded-2xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[12px] font-bold text-[#111111]">
                          Status em tempo real
                        </span>
                        <span className={`text-[12px] font-bold ${accentText}`}>
                          {steps[stepIdx]}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 items-start">
                        {steps.map((label, i) => {
                          const completed = i < stepIdx;
                          const active = i === stepIdx;
                          const reached = i <= stepIdx;

                          return (
                            <div key={label} className="flex flex-col items-center text-center">
                              <div className="w-full flex items-center">
                                <div
                                  className={`h-[3px] flex-1 rounded-full ${
                                    i === 0
                                      ? 'bg-transparent'
                                      : reached
                                      ? accentBg
                                      : 'bg-[#E5E7EB]'
                                  }`}
                                />
                                <div
                                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 transition-colors ${
                                    reached
                                      ? `${accentBg} text-[#FFFFFF]`
                                      : 'bg-[#E5E7EB] text-[#6B7280]'
                                  } ${active ? 'ring-4 ring-[#111111]/10' : ''}`}
                                >
                                  {completed || (active && stepIdx === 2) ? (
                                    <Check size={13} strokeWidth={2.8} />
                                  ) : (
                                    i + 1
                                  )}
                                </div>
                                <div
                                  className={`h-[3px] flex-1 rounded-full ${
                                    i === steps.length - 1
                                      ? 'bg-transparent'
                                      : i < stepIdx
                                      ? accentBg
                                      : 'bg-[#E5E7EB]'
                                  }`}
                                />
                              </div>
                              <span
                                className={`text-[11px] mt-2 leading-tight ${
                                  reached
                                    ? 'font-bold text-[#111111]'
                                    : 'font-medium text-[#6B7280]'
                                }`}
                              >
                                {label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Resumo do Pedido/Reparo */}
                <div className="bg-[#FFFFFF] border border-[#ECEEF2] rounded-2xl divide-y divide-[#ECEEF2]">
                  <div className="flex items-center justify-between px-4 py-3 text-[13px]">
                    <span className="text-[#6B7280] flex items-center gap-1.5">
                      <StoreIcon size={14} className="text-[#6B7280]" />
                      Loja parceira
                    </span>
                    <span className="font-bold text-[#111111]">
                      {deriveStoreName(selectedNotif)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3 text-[13px] gap-3">
                    <span className="text-[#6B7280] shrink-0">Item / Serviço</span>
                    <span className="font-bold text-[#111111] text-right truncate">
                      {deriveItemLabel(selectedNotif)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-4 py-3 text-[13px]">
                    <span className="text-[#6B7280]">Código</span>
                    <span className="font-bold text-[#111111] tabular-nums">
                      {deriveOrderCode(selectedNotif)}
                    </span>
                  </div>
                </div>

                {/* Botão de Ação */}
                {hasLinkedOrder && selectedNotif.orderId && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const ordId = selectedNotif.orderId!;
                        playNotificationSound('tap', soundMuted);
                        setSelectedNotifId(null);
                        onOpenOrder(ordId);
                      }}
                      className="w-full h-[44px] rounded-xl bg-[#FFFFFF] hover:bg-[#F8F9FA] border border-[#E5E7EB] text-[#111111] text-[13.5px] font-semibold active:scale-[0.98] transition-all"
                    >
                      Acompanhar pedido completo
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* Conteúdo: PROMOÇÃO / CUPOM */
              <div className="mt-5 space-y-4">
                <div className="bg-[#F8F9FA] border-2 border-dashed border-[#D1D5DB] rounded-2xl p-4">
                  <div className="flex items-center justify-between text-[12px] text-[#6B7280]">
                    <span className="font-semibold text-[#111111]">
                      {deriveStoreName(selectedNotif)}
                    </span>
                    <span>
                      Válido até {selectedNotif.couponValidity || '30/11'}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3 bg-[#FFFFFF] border border-[#ECEEF2] rounded-xl px-3.5 py-3">
                    <div>
                      <div className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[#6B7280]">
                        Código do cupom
                      </div>
                      <div className="text-[22px] font-black tracking-[0.08em] text-[#111111] font-mono leading-tight mt-0.5">
                        {selectedNotif.couponCode || 'ZUNET10'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopyCoupon(selectedNotif.couponCode || 'ZUNET10')
                      }
                      className={`h-[40px] px-3.5 rounded-xl text-[13px] font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 shrink-0 ${
                        copiedCoupon
                          ? 'bg-[#10B981] text-[#FFFFFF]'
                          : 'bg-[#111111] text-[#FFFFFF] hover:bg-[#262626]'
                      }`}
                    >
                      {copiedCoupon ? (
                        <>
                          <Check size={15} strokeWidth={2.6} />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} strokeWidth={2.2} />
                          <span>Copiar código</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-[12px] text-[#6B7280] mt-3 leading-relaxed">
                    Aplique na compra de cabos, carregadores, fones e películas na loja{' '}
                    <strong className="font-semibold text-[#111111]">
                      {deriveStoreName(selectedNotif)}
                    </strong>
                    .
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleUseCoupon(selectedNotif)}
                  className="w-full h-[50px] rounded-xl bg-[#111111] hover:bg-[#262626] text-[#FFFFFF] text-[14.5px] font-bold flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(17,17,17,0.16)] active:scale-[0.98] transition-all"
                >
                  <span>Usar cupom agora</span>
                  <ChevronRight size={17} strokeWidth={2.4} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
