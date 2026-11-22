import React, { useState } from 'react';
import {
  Bell,
  Check,
  ChevronLeft,
  Clock,
  CreditCard,
  Heart,
  HelpCircle,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
} from 'lucide-react';
import { BALSAS_NEIGHBORHOODS } from '../../data/seedData';
import { useKora } from '../../context/KoraContext';
import { Order, OrderStatus, ReviewAspect, ServiceItem, Store } from '../../types';
import {
  buildWhatsAppUrl,
  formatBRL,
  formatShortDate,
  getStoreCatalogSummary,
  ORDER_HERO_TITLE,
  ORDER_STEPS,
  ORDER_TIMELINE_LABEL,
} from '../../utils/format';
import { EmptyState, StoreAvatar, VerifiedBadge } from '../BrandUI';

/* ========================= 1. STORE DETAIL ========================= */

export function StoreDetailScreen({
  store,
  onBack,
  onGoToBag,
  onRequireAuth,
}: {
  store: Store;
  onBack: () => void;
  onGoToBag: () => void;
  onRequireAuth?: (reason: string) => void;
}) {
  const { state, currentUser, toggleFavoriteStore, addToCart } = useKora();
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [deviceInput, setDeviceInput] = useState('');
  const [addedToast, setAddedToast] = useState<string | null>(null);

  const activeServices = state.services.filter(
    (s) => s.storeId === store.id && s.active
  );
  const storeReviews = state.reviews.filter((r) => r.storeId === store.id);
  const isFavorite = (currentUser?.favoriteStoreIds ?? []).includes(store.id);

  const handleConfirmAdd = () => {
    if (!currentUser) {
      onRequireAuth?.('pedir serviços e adicionar itens à sacola');
      return;
    }
    if (!selectedService) return;
    addToCart(selectedService, deviceInput.trim() || selectedService.deviceModel);
    setAddedToast(`${selectedService.name} adicionado à sacola.`);
    setSelectedService(null);
    setDeviceInput('');
    setTimeout(() => setAddedToast(null), 2600);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB] relative">
      <div className="bg-white px-4 pt-5 pb-3 border-b border-[#ECEDF0] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-1 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D] shrink-0"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px] truncate">
            {store.name}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!currentUser) {
              onRequireAuth?.('favoritar lojas');
              return;
            }
            toggleFavoriteStore(store.id);
          }}
          aria-label="Favoritar loja"
          className="w-[44px] h-[44px] -mr-2 flex items-center justify-center shrink-0"
        >
          <Heart
            size={20}
            className="text-[var(--brand)]"
            fill={isFavorite ? 'var(--brand)' : 'none'}
          />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-10">
        <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-3.5 flex gap-3">
          <StoreAvatar store={store} size="lg" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-[17px] font-extrabold text-[#16181D]">
                {store.name}
              </h1>
              {store.verified && <VerifiedBadge />}
            </div>
            <div className="text-[13px] text-[#5F6368] mt-0.5">
              <strong className="text-[#B26A00]">
                ★ {store.rating ? store.rating.toFixed(1) : 'Novo'}
              </strong>{' '}
              · {store.categoryLabel}
            </div>
            <div className="text-[12px] text-[#5F6368] mt-1 flex items-center gap-1">
              <MapPin size={13} className="shrink-0" />
              <span className="truncate">{store.address}</span>
            </div>
            <div className="text-[12px] text-[#5F6368] mt-0.5 flex items-center gap-1">
              <Clock size={13} className="shrink-0" />
              <span>
                Seg–Sex {store.hours.weekdaysStart}–{store.hours.weekdaysEnd} · Sáb{' '}
                {store.hours.saturdayStart}–{store.hours.saturdayEnd}
              </span>
            </div>
            <div className="mt-2 flex items-center gap-2 text-[12px] font-semibold">
              <span
                className={`px-2 py-0.5 rounded-[8px] ${
                  store.isOpen
                    ? 'bg-[#EAF6EE] text-[#17692F]'
                    : 'bg-[#EEF0F3] text-[#5F6368]'
                }`}
              >
                {store.isOpen ? 'Aberta agora' : 'Fechada no momento'}
              </span>
              {store.freeDelivery && (
                <span className="text-[#17692F]">Entrega grátis</span>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 mb-2 flex items-center justify-between">
          <h2 className="text-[16px] font-bold tracking-[-0.2px]">
            Serviços e catálogo
          </h2>
          <span className="text-[12px] font-semibold text-[#5F6368] tabular-nums">
            {activeServices.length}{' '}
            {activeServices.length === 1 ? 'serviço' : 'serviços'}
          </span>
        </div>

        {activeServices.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag size={22} />}
            title="Nenhum serviço disponível"
            description="Esta loja ainda não publicou serviços ativos no catálogo."
          />
        ) : (
          <div className="space-y-2.5">
            {activeServices.map((srv) => (
              <div
                key={srv.id}
                className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5"
              >
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="text-[15px] font-bold text-[#16181D]">
                      {srv.name}
                    </div>
                    <div className="text-[13px] text-[#5F6368] mt-0.5">
                      {srv.deviceModel}
                    </div>
                  </div>
                  <div className="text-[15px] font-extrabold text-[#16181D] tabular-nums shrink-0">
                    {formatBRL(srv.price)}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 mt-3">
                  <div className="flex items-center gap-1.5 flex-wrap text-[12px] font-semibold">
                    <span className="px-2 py-0.5 rounded-[8px] bg-[#F4F5F7] text-[#16181D]">
                      {srv.estimatedTime}
                    </span>
                    <span className="px-2 py-0.5 rounded-[8px] bg-[#EAF6EE] text-[#17692F]">
                      {srv.warrantyDays} dias de garantia
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        onRequireAuth?.('contratar serviços');
                        return;
                      }
                      setSelectedService(srv);
                      setDeviceInput(srv.deviceModel);
                    }}
                    className="h-[44px] px-3.5 rounded-[12px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[13px] font-bold shrink-0"
                  >
                    Adicionar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-6 mb-2">
          <h2 className="text-[16px] font-bold tracking-[-0.2px]">
            Avaliações ({storeReviews.length})
          </h2>
        </div>

        {storeReviews.length === 0 ? (
          <EmptyState
            icon={<Star size={20} />}
            title="Nenhuma avaliação ainda"
            description="As avaliações aparecem após os clientes receberem seus pedidos."
          />
        ) : (
          <div className="space-y-2.5">
            {storeReviews.map((rev) => (
              <div
                key={rev.id}
                className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-bold">{rev.clientName}</span>
                  <span className="text-[13px] font-bold text-[#B26A00] tabular-nums">
                    ★ {rev.rating.toFixed(1)}
                  </span>
                </div>
                {rev.aspects.length > 0 && (
                  <div className="text-[12px] text-[#5F6368] mt-1">
                    {rev.aspects.join(' · ')}
                  </div>
                )}
                {rev.comment && (
                  <p className="text-[13px] text-[#16181D] mt-1.5 leading-relaxed">
                    {rev.comment}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {addedToast && (
        <div className="absolute bottom-4 left-4 right-4 bg-[#16181D] text-white rounded-[14px] px-4 py-3 flex items-center justify-between shadow-lg z-30">
          <span className="text-[13px] font-semibold">{addedToast}</span>
          <button
            type="button"
            onClick={onGoToBag}
            className="h-[44px] px-3 text-[13px] font-bold text-[#FF6B81] shrink-0"
          >
            Ver sacola
          </button>
        </div>
      )}

      {selectedService && (
        <div className="absolute inset-0 bg-black/45 z-40 flex items-end">
          <div className="w-full bg-white rounded-t-[20px] p-4 pb-6 border-t border-[#E3E4E8]">
            <div className="text-[17px] font-extrabold text-[#16181D]">
              {selectedService.name}
            </div>
            <div className="text-[13px] text-[#5F6368] mt-0.5">
              {store.name} · {formatBRL(selectedService.price)} ·{' '}
              {selectedService.warrantyDays} dias de garantia
            </div>

            <label className="block mt-4">
              <span className="text-[13px] font-semibold text-[#16181D]">
                Modelo do seu aparelho
              </span>
              <input
                type="text"
                value={deviceInput}
                onChange={(e) => setDeviceInput(e.target.value)}
                placeholder="Ex.: iPhone 13 128GB"
                className="w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] outline-none focus:border-[var(--brand)]"
              />
            </label>

            <div className="flex gap-2 mt-4">
              <button
                type="button"
                onClick={() => setSelectedService(null)}
                className="flex-1 h-[48px] rounded-[12px] border border-[#D5D8DF] bg-white text-[14px] font-semibold text-[#16181D]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmAdd}
                className="flex-[1.6] h-[48px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Adicionar à sacola
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ========================= 2. TRACK ORDER ========================= */

export function TrackOrderScreen({
  order,
  onBack,
  onOpenReview,
}: {
  order: Order;
  onBack: () => void;
  onOpenReview: (orderId: string) => void;
}) {
  const { state } = useKora();
  const store = state.stores.find((s) => s.id === order.storeId);

  const currentIdx = ORDER_STEPS.indexOf(order.status);
  const whatsappUrl = buildWhatsAppUrl(
    store?.whatsapp ?? '5599991245501',
    `Olá ${order.storeName}, estou acompanhando meu pedido #${order.code} (${order.serviceName}) pelo Kora.`
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB] relative">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-28">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px]">
            Acompanhar pedido
          </div>
        </div>

        {/* Cartão de status escuro */}
        <div className="mt-3 bg-[#16181D] text-white rounded-[16px] p-4">
          <div className="text-[12px] opacity-80 font-semibold tabular-nums">
            Pedido #{order.code}
          </div>
          <div className="text-[22px] font-extrabold tracking-[-0.5px] mt-0.5 leading-snug">
            {ORDER_HERO_TITLE[order.status]}
          </div>
          <div className="text-[13px] opacity-90 mt-1">
            {order.status === 'pronto'
              ? order.deliveryMode === 'retirada'
                ? `Retire em: ${store?.address ?? 'Balsas - MA'}`
                : 'Pronto para sair para entrega'
              : order.status === 'cancelado'
              ? 'Entre em contato com a loja se precisar de ajuda.'
              : `Previsão de entrega: ${order.estimatedDeliveryLabel}`}
          </div>
        </div>

        {/* Linha do tempo */}
        {order.status === 'cancelado' ? (
          <div className="mt-2.5 bg-[#FDECEF] border border-[#F5C2CB] rounded-[14px] p-4 text-[13px] text-[#A8203A] font-medium">
            Este pedido foi cancelado. Caso tenha dúvidas, fale com a loja pelo WhatsApp abaixo.
          </div>
        ) : (
          <div className="mt-2.5 bg-white border border-[#E3E4E8] rounded-[14px] p-3.5">
            {ORDER_STEPS.map((stepStatus, idx) => {
              const isDone = idx < currentIdx || order.status === 'entregue';
              const isCurrent = idx === currentIdx && order.status !== 'entregue';
              const isLast = idx === ORDER_STEPS.length - 1;
              const event = order.statusHistory.find((h) => h.status === stepStatus);

              return (
                <div
                  key={stepStatus}
                  className="relative flex items-center gap-3 h-[38px]"
                >
                  <div
                    className={`w-[14px] h-[14px] rounded-full shrink-0 z-10 box-border ${
                      isDone
                        ? 'bg-[var(--brand)]'
                        : isCurrent
                        ? 'bg-white border-4 border-[var(--brand)]'
                        : 'bg-[#E3E4E8]'
                    }`}
                  />
                  {!isLast && (
                    <div
                      className={`absolute left-[6px] top-[24px] w-[2px] h-[24px] ${
                        idx < currentIdx ? 'bg-[var(--brand)]' : 'bg-[#E3E4E8]'
                      }`}
                    />
                  )}
                  <div
                    className={`flex-1 text-[14px] ${
                      isCurrent
                        ? 'font-bold text-[#16181D]'
                        : isDone
                        ? 'font-semibold text-[#16181D]'
                        : 'font-semibold text-[#5F6368]'
                    }`}
                  >
                    {ORDER_TIMELINE_LABEL[stepStatus as Exclude<OrderStatus, 'cancelado'>]}
                  </div>
                  <div className="text-[12px] text-[#5F6368] tabular-nums">
                    {isCurrent ? 'Agora' : event?.timestamp ?? ''}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Dados da loja */}
        <div className="mt-2.5 bg-white border border-[#E3E4E8] rounded-[14px] p-3 flex gap-3 items-center">
          {store ? (
            <StoreAvatar store={store} size="md" />
          ) : (
            <div className="w-12 h-12 rounded-[12px] bg-[#16181D] text-white flex items-center justify-center font-extrabold">
              KR
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-bold text-[#16181D] truncate">
              {order.storeName}
            </div>
            <div className="text-[12px] text-[#5F6368] mt-0.5">
              {order.serviceName} · {order.warrantyDays} dias de garantia
            </div>
            {store && (
              <div className="text-[12px] text-[#5F6368] mt-0.5 truncate">
                {store.address}
              </div>
            )}
          </div>
        </div>

        {/* Resumo do pedido */}
        <div className="mt-2.5 bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 text-[14px] space-y-2">
          <div className="flex justify-between">
            <span className="text-[#5F6368]">Aparelho</span>
            <strong className="text-[#16181D]">{order.deviceModel}</strong>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5F6368]">Modalidade</span>
            <strong className="text-[#16181D]">
              {order.deliveryMode === 'retirada' ? 'Retirada na loja' : 'Entrega'}
            </strong>
          </div>
          {order.quoteNote && (
            <div className="pt-1 text-[13px] text-[#16181D] bg-[#FAFAFB] border border-[#E3E4E8] rounded-[10px] p-2.5">
              <span className="text-[11px] font-bold text-[#5F6368] block">
                Orçamento da loja
              </span>
              {order.quoteNote}
            </div>
          )}
          <div className="flex justify-between pt-2 border-t border-[#ECEDF0] text-[15px]">
            <span className="font-bold">Total</span>
            <strong className="tabular-nums">
              {order.total > 0 ? formatBRL(order.total) : 'Sob orçamento'}
            </strong>
          </div>
        </div>

        {order.status === 'entregue' && !order.reviewed && (
          <button
            type="button"
            onClick={() => onOpenReview(order.id)}
            className="mt-3 w-full h-[48px] rounded-[14px] bg-[var(--brand)] text-white text-[15px] font-bold"
          >
            Avaliar serviço
          </button>
        )}
      </div>

      {/* Rodapé WhatsApp */}
      <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-white border-t border-[#ECEDF0]">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full h-[52px] rounded-[14px] border border-[#BFE3CB] bg-[#EAF6EE] text-[#17692F] text-[16px] font-bold flex items-center justify-center"
        >
          Falar com a loja no WhatsApp
        </a>
      </div>
    </div>
  );
}

/* ========================= 3. REVIEW ORDER ========================= */

const ASPECT_OPTIONS: ReviewAspect[] = [
  'Atendimento',
  'Prazo',
  'Qualidade do reparo',
  'Preço',
];

export function ReviewOrderScreen({
  order,
  onBack,
  onSubmitted,
}: {
  order: Order;
  onBack: () => void;
  onSubmitted: () => void;
}) {
  const { state, submitReview } = useKora();
  const store = state.stores.find((s) => s.id === order.storeId);

  const [rating, setRating] = useState(5);
  const [aspects, setAspects] = useState<ReviewAspect[]>([
    'Atendimento',
    'Qualidade do reparo',
  ]);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);

  const toggleAspect = (aspect: ReviewAspect) => {
    setAspects((prev) =>
      prev.includes(aspect) ? prev.filter((a) => a !== aspect) : [...prev, aspect]
    );
  };

  const handleSubmit = () => {
    setError(null);
    const res = submitReview({
      orderId: order.id,
      rating,
      aspects,
      comment,
    });
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível enviar a avaliação.');
      return;
    }
    onSubmitted();
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB] relative">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-28">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px]">
            Avaliar serviço
          </div>
        </div>

        <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[14px] p-3 flex gap-3 items-center">
          {store && <StoreAvatar store={store} size="md" />}
          <div>
            <div className="text-[15px] font-bold">{order.storeName}</div>
            <div className="text-[12px] text-[#5F6368] mt-0.5">
              {order.serviceName} · Pedido #{order.code}
            </div>
          </div>
        </div>

        <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-center mt-7">
          Como foi sua experiência?
        </h1>

        <div className="flex justify-center mt-3">
          {[1, 2, 3, 4, 5].map((starVal) => {
            const filled = starVal <= rating;
            return (
              <button
                key={starVal}
                type="button"
                aria-label={`${starVal} estrelas`}
                onClick={() => setRating(starVal)}
                className="w-[48px] h-[48px] flex items-center justify-center"
              >
                <Star
                  size={34}
                  strokeWidth={1.6}
                  color={filled ? '#E5A100' : '#BFC3CC'}
                  fill={filled ? '#E5A100' : 'none'}
                />
              </button>
            );
          })}
        </div>

        <div className="text-[13px] font-semibold mt-6">O que mais pesou?</div>
        <div className="flex gap-2 flex-wrap mt-2">
          {ASPECT_OPTIONS.map((item) => {
            const active = aspects.includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleAspect(item)}
                className={`h-[44px] px-4 rounded-[22px] text-[14px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#16181D] text-white'
                    : 'bg-white border border-[#D5D8DF] text-[#16181D]'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        <label className="block mt-5">
          <span className="text-[13px] font-semibold">Comentário (opcional)</span>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Conte como foi"
            className="block w-full mt-1.5 p-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] outline-none focus:border-[var(--brand)] resize-none"
          />
        </label>

        {error && (
          <div className="mt-3 rounded-[12px] bg-[#FDECEF] border border-[#F5C2CB] px-3.5 py-2.5 text-[13px] text-[#A8203A] font-medium">
            {error}
          </div>
        )}
      </div>

      <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-white border-t border-[#ECEDF0]">
        <button
          type="button"
          onClick={handleSubmit}
          className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold"
        >
          Enviar avaliação
        </button>
      </div>
    </div>
  );
}

/* ========================= 4. NOTIFICATIONS ========================= */

export function NotificationsScreen({
  onBack,
  onOpenOrder,
}: {
  onBack: () => void;
  onOpenOrder: (orderId: string) => void;
}) {
  const {
    state,
    currentUser,
    markNotificationRead,
    markAllNotificationsRead,
  } = useKora();
  const [filter, setFilter] = useState<'todas' | 'pedido' | 'promocao'>('todas');

  const userNotifications = state.notifications.filter(
    (n) => n.userId === currentUser?.id
  );
  const filtered = userNotifications.filter((n) =>
    filter === 'todas' ? true : n.type === filter
  );
  const hasUnread = userNotifications.some((n) => !n.read);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB]">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-8">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px]">
            Notificações
          </div>
        </div>

        <div className="flex gap-2 mt-1.5">
          {[
            { id: 'todas', label: 'Todas' },
            { id: 'pedido', label: 'Pedidos' },
            { id: 'promocao', label: 'Promoções' },
          ].map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as 'todas' | 'pedido' | 'promocao')}
                className={`h-[44px] px-4 rounded-[22px] text-[14px] font-semibold transition-colors ${
                  active
                    ? 'bg-[#16181D] text-white'
                    : 'bg-white border border-[#D5D8DF] text-[#16181D]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filtered.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<Bell size={20} />}
              title="Nenhuma notificação por aqui"
              description="Quando o status de um pedido mudar, avisaremos você imediatamente."
            />
          </div>
        ) : (
          <div className="mt-3 bg-white border border-[#E3E4E8] rounded-[16px] overflow-hidden">
            {filtered.map((n, idx) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  markNotificationRead(n.id);
                  if (n.orderId) onOpenOrder(n.orderId);
                }}
                className={`w-full text-left flex gap-2.5 p-3.5 transition-colors ${
                  !n.read ? 'bg-[#FFF7F8]' : 'bg-white'
                } ${idx < filtered.length - 1 ? 'border-b border-[#F0F1F4]' : ''}`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                    !n.read ? 'bg-[var(--brand)]' : 'bg-transparent'
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex justify-between gap-2">
                    <strong className="text-[14px] text-[#16181D]">
                      {n.title}
                    </strong>
                    <span className="text-[12px] text-[#5F6368] whitespace-nowrap">
                      {n.timeLabel}
                    </span>
                  </div>
                  <div className="text-[13px] text-[#3C4043] mt-0.5 leading-snug">
                    {n.body}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {hasUnread && (
          <button
            type="button"
            onClick={markAllNotificationsRead}
            className="w-full h-[48px] mt-3 text-[var(--brand)] text-[14px] font-bold"
          >
            Marcar todas como lidas
          </button>
        )}
      </div>
    </div>
  );
}

/* ========================= 5. PROFILE SUBPAGES ========================= */

export type ProfileSubView =
  | 'edit'
  | 'addresses'
  | 'payments'
  | 'favorites'
  | 'warranties'
  | 'help'
  | 'terms';

export function ProfileSubScreen({
  view,
  onBack,
  onOpenStore,
}: {
  view: ProfileSubView;
  onBack: () => void;
  onOpenStore: (storeId: string) => void;
}) {
  const {
    state,
    currentUser,
    updateClientProfile,
    addClientAddress,
    removeClientAddress,
    toggleFavoriteStore,
    createSupportTicket,
  } = useKora();

  const [editName, setEditName] = useState(currentUser?.name ?? '');
  const [editPhone, setEditPhone] = useState(currentUser?.phone ?? '');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Novo endereço
  const [addrLabel, setAddrLabel] = useState('Casa');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNeighborhood, setAddrNeighborhood] = useState('Centro');

  // Suporte
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSent, setTicketSent] = useState(false);

  const titles: Record<ProfileSubView, string> = {
    edit: 'Editar dados',
    addresses: 'Endereços',
    payments: 'Formas de pagamento',
    favorites: 'Lojas favoritas',
    warranties: 'Garantias',
    help: 'Ajuda e suporte',
    terms: 'Termos e privacidade',
  };

  const favoriteStores = state.stores.filter(
    (s) =>
      s.status === 'ativa' &&
      (currentUser?.favoriteStoreIds ?? []).includes(s.id)
  );

  const warrantyOrders = state.orders.filter(
    (o) => o.clientId === currentUser?.id && o.status === 'entregue'
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB]">
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-8">
        <div className="flex items-center h-[44px]">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <div className="text-[18px] font-extrabold tracking-[-0.4px]">
            {titles[view]}
          </div>
        </div>

        {view === 'edit' && (
          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="text-[13px] font-semibold">Nome</span>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold">Celular / WhatsApp</span>
              <input
                type="tel"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px]"
              />
            </label>
            <label className="block">
              <span className="text-[13px] font-semibold">E-mail</span>
              <input
                type="email"
                value={currentUser?.email ?? ''}
                disabled
                className="w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#E3E4E8] bg-[#F4F5F7] text-[15px] text-[#5F6368]"
              />
            </label>
            {savedMsg && (
              <div className="rounded-[12px] bg-[#EAF6EE] border border-[#BFE3CB] px-3.5 py-2.5 text-[13px] font-semibold text-[#17692F]">
                {savedMsg}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                if (!editName.trim()) return;
                updateClientProfile({ name: editName, phone: editPhone });
                setSavedMsg('Dados atualizados com sucesso.');
              }}
              className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] text-white text-[16px] font-bold"
            >
              Salvar alterações
            </button>
          </div>
        )}

        {view === 'addresses' && (
          <div className="mt-4 space-y-3">
            {(currentUser?.addresses ?? []).length === 0 ? (
              <EmptyState
                icon={<MapPin size={20} />}
                title="Nenhum endereço cadastrado"
                description="Adicione um endereço em Balsas - MA para facilitar suas entregas."
              />
            ) : (
              (currentUser?.addresses ?? []).map((addr) => (
                <div
                  key={addr.id}
                  className="bg-white border border-[#E3E4E8] rounded-[14px] p-3.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-[14px] font-bold">{addr.label}</div>
                    <div className="text-[13px] text-[#5F6368] mt-0.5">
                      {addr.street} · {addr.neighborhood} · {addr.city}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Remover endereço"
                    onClick={() => removeClientAddress(addr.id)}
                    className="w-[44px] h-[44px] flex items-center justify-center text-[#5F6368] hover:text-[#A8203A]"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              ))
            )}

            <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-4 space-y-3 mt-4">
              <div className="text-[14px] font-bold">Adicionar endereço</div>
              <input
                type="text"
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Apelido (ex.: Casa, Trabalho)"
                className="w-full h-[46px] px-3.5 rounded-[12px] border border-[#D5D8DF] text-[14px]"
              />
              <input
                type="text"
                value={addrStreet}
                onChange={(e) => setAddrStreet(e.target.value)}
                placeholder="Rua e número"
                className="w-full h-[46px] px-3.5 rounded-[12px] border border-[#D5D8DF] text-[14px]"
              />
              <select
                value={addrNeighborhood}
                onChange={(e) => setAddrNeighborhood(e.target.value)}
                className="w-full h-[46px] px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[14px]"
              >
                {BALSAS_NEIGHBORHOODS.map((b) => (
                  <option key={b} value={b}>
                    {b} — Balsas - MA
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!addrStreet.trim()) return;
                  addClientAddress({
                    label: addrLabel.trim() || 'Endereço',
                    street: addrStreet.trim(),
                    neighborhood: addrNeighborhood,
                    city: 'Balsas - MA',
                    isDefault: (currentUser?.addresses ?? []).length === 0,
                  });
                  setAddrStreet('');
                }}
                className="w-full h-[48px] rounded-[12px] bg-[#16181D] text-white text-[14px] font-bold flex items-center justify-center gap-1.5"
              >
                <Plus size={18} /> Salvar endereço
              </button>
            </div>
          </div>
        )}

        {view === 'payments' && (
          <div className="mt-4 space-y-2.5">
            {(currentUser?.paymentMethods ?? [
              'Pix (instantâneo)',
              'Cartão na retirada/entrega',
              'Dinheiro',
            ]).map((method) => (
              <div
                key={method}
                className="bg-white border border-[#E3E4E8] rounded-[14px] p-4 flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-[10px] bg-[#F4F5F7] flex items-center justify-center text-[#16181D]">
                  <CreditCard size={18} />
                </div>
                <div className="flex-1">
                  <div className="text-[14px] font-bold">{method}</div>
                  <div className="text-[12px] text-[#5F6368]">
                    Aceito em todas as lojas ativas de Balsas
                  </div>
                </div>
                <Check size={18} className="text-[#17692F]" />
              </div>
            ))}
          </div>
        )}

        {view === 'favorites' && (
          <div className="mt-4 space-y-2.5">
            {favoriteStores.length === 0 ? (
              <EmptyState
                icon={<Heart size={20} />}
                title="Nenhuma loja favorita ainda"
                description="Toque no coração de uma loja no início para salvá-la aqui."
              />
            ) : (
              favoriteStores.map((store) => {
                const summary = getStoreCatalogSummary(state.services, store.id);
                return (
                  <div
                    key={store.id}
                    className="bg-white border border-[#E3E4E8] rounded-[16px] p-3 flex gap-3 items-center"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenStore(store.id)}
                      className="flex-1 flex gap-3 items-center text-left min-w-0"
                    >
                      <StoreAvatar store={store} size="md" />
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold truncate">
                          {store.name}
                        </div>
                        <div className="text-[12px] text-[#5F6368] mt-0.5">
                          {store.neighborhood} ·{' '}
                          {summary.minPrice !== null
                            ? `a partir de ${formatBRL(summary.minPrice)}`
                            : store.categoryLabel}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label="Remover dos favoritos"
                      onClick={() => toggleFavoriteStore(store.id)}
                      className="w-[44px] h-[44px] flex items-center justify-center text-[var(--brand)] shrink-0"
                    >
                      <Heart size={20} fill="var(--brand)" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {view === 'warranties' && (
          <div className="mt-4 space-y-2.5">
            {warrantyOrders.length === 0 ? (
              <EmptyState
                icon={<ShieldCheck size={22} />}
                title="Nenhuma garantia ativa ainda"
                description="Assim que um reparo for entregue, o certificado de garantia aparece aqui."
              />
            ) : (
              warrantyOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white border border-[#E3E4E8] rounded-[16px] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[15px] font-bold">{ord.serviceName}</div>
                    <span className="px-2 py-0.5 rounded-[8px] bg-[#EAF6EE] text-[#17692F] text-[12px] font-bold">
                      {ord.warrantyDays} dias
                    </span>
                  </div>
                  <div className="text-[13px] text-[#5F6368] mt-1">
                    {ord.storeName} · {ord.deviceModel}
                  </div>
                  <div className="text-[12px] text-[#5F6368] mt-2 pt-2 border-t border-[#F0F1F4] flex justify-between">
                    <span>Pedido #{ord.code}</span>
                    <span>Emitida em {formatShortDate(ord.createdAt)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {view === 'help' && (
          <div className="mt-4 space-y-3">
            <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-4 space-y-3">
              <div className="flex items-center gap-2 text-[15px] font-bold">
                <HelpCircle size={18} className="text-[var(--brand)]" />
                <span>Enviar mensagem ao suporte Kora</span>
              </div>
              <input
                type="text"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                placeholder="Assunto"
                className="w-full h-[46px] px-3.5 rounded-[12px] border border-[#D5D8DF] text-[14px]"
              />
              <textarea
                rows={3}
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                placeholder="Descreva como podemos ajudar"
                className="w-full p-3.5 rounded-[12px] border border-[#D5D8DF] text-[14px] resize-none"
              />
              {ticketSent && (
                <div className="rounded-[12px] bg-[#EAF6EE] border border-[#BFE3CB] px-3.5 py-2.5 text-[13px] font-semibold text-[#17692F]">
                  Chamado enviado. Nossa equipe em Balsas responderá em breve.
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!ticketSubject.trim() || !ticketMessage.trim()) return;
                  createSupportTicket(ticketSubject, ticketMessage);
                  setTicketSubject('');
                  setTicketMessage('');
                  setTicketSent(true);
                }}
                className="w-full h-[48px] rounded-[12px] bg-[var(--brand)] text-white text-[14px] font-bold"
              >
                Enviar chamado
              </button>
            </div>
          </div>
        )}

        {view === 'terms' && (
          <div className="mt-4 bg-white border border-[#E3E4E8] rounded-[16px] p-4 space-y-3 text-[13px] text-[#3C4043] leading-relaxed">
            <h2 className="text-[15px] font-bold text-[#16181D]">
              Termos de uso e privacidade — Kora
            </h2>
            <p>
              O Kora conecta clientes a lojas de celulares e assistências técnicas
              verificadas em Balsas - MA. Todas as garantias informadas nos cards
              seguem o prazo cadastrado pela loja no momento do pedido.
            </p>
            <p>
              Seus dados de contato e endereço são compartilhados exclusivamente
              com a loja escolhida para a execução do reparo ou entrega.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
