import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Clock,
  Lock,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useKora } from '../../context/KoraContext';
import { OrderStatus, OrderStatusEvent } from '../../types';
import {
  fetchPublicOrderMeta,
  PublicOrderMeta,
  VerifiedPublicOrder,
  verifyPublicOrderPin,
} from '../../services/orderTrackingApi';
import { formatBRL } from '../../utils/format';
import { formatPhoneBR, onlyDigits } from '../../utils/masks';
import {
  buildWhatsAppLinkWithOptionalPhone,
  cleanOrderCode,
  PIN_MAX_ATTEMPTS,
} from '../../utils/whatsappTracking';
import { MobileShell } from '../BrandUI';

function WhatsAppSvgIcon({ className = 'w-5 h-5' }: { className?: string }) {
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

const PUBLIC_TRACKING_STAGES: Array<{
  id: Exclude<OrderStatus, 'entregue' | 'cancelado'>;
  label: string;
  description: string;
}> = [
  {
    id: 'recebido',
    label: 'Pedido recebido',
    description: 'Seu pedido foi registrado pela equipe da loja.',
  },
  {
    id: 'diagnostico',
    label: 'Diagnóstico',
    description: 'Técnico avaliando o aparelho e confirmando os detalhes.',
  },
  {
    id: 'em_reparo',
    label: 'Em reparo',
    description: 'Serviço em andamento na bancada especializada.',
  },
  {
    id: 'pronto',
    label: 'Pronto para retirada',
    description: 'Testes concluídos! Aparelho pronto para você.',
  },
];

function getStageTimestamp(history: OrderStatusEvent[], status: OrderStatus): string | null {
  const match = history.find((item) => item.status === status);
  return match?.timestamp ?? null;
}

export function PublicOrderTrackingScreen({
  orderCode,
  onGoHome,
}: {
  orderCode: string;
  onGoHome: () => void;
}) {
  const { state, verifyOrderPinLocal, syncLinkedClientToOrder } = useKora();
  const normalizedCode = cleanOrderCode(orderCode);

  const localOrder = useMemo(
    () =>
      state.orders.find(
        (o) => cleanOrderCode(o.code).toLowerCase() === normalizedCode.toLowerCase()
      ),
    [state.orders, normalizedCode]
  );

  const localStore = useMemo(
    () =>
      localOrder
        ? state.stores.find((s) => s.id === localOrder.storeId) ?? state.stores[0]
        : state.stores[0],
    [state.stores, localOrder]
  );

  const [meta, setMeta] = useState<PublicOrderMeta | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [pinDigits, setPinDigits] = useState<string[]>(['', '', '', '']);
  const [whatsapp, setWhatsapp] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [expired, setExpired] = useState(false);
  const [remainingAttempts, setRemainingAttempts] = useState<number>(PIN_MAX_ATTEMPTS);
  const [verifiedOrder, setVerifiedOrder] = useState<VerifiedPublicOrder | null>(null);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([null, null, null, null]);

  useEffect(() => {
    let active = true;
    setLoadingMeta(true);
    setErrorMsg(null);
    setVerifiedOrder(null);

    void fetchPublicOrderMeta(normalizedCode).then((res) => {
      if (!active) return;
      if (res.ok && res.meta) {
        setMeta(res.meta);
        setLocked(res.meta.locked);
        setExpired(res.meta.expired);
        setRemainingAttempts(res.meta.remainingAttempts);
      } else if (localOrder) {
        const isLocalExpired =
          localOrder.status === 'entregue' ||
          localOrder.status === 'cancelado' ||
          Boolean(localOrder.pin_expira_em && Date.parse(localOrder.pin_expira_em) <= Date.now());
        const localAttempts = localOrder.pinFailedAttempts ?? 0;
        const isLocalLocked = localAttempts >= PIN_MAX_ATTEMPTS;
        setMeta({
          orderId: localOrder.id,
          orderCode: localOrder.code,
          storeId: localOrder.storeId,
          storeName: localStore?.name || localOrder.storeName,
          storeWhatsapp: localStore?.whatsapp || '',
          expired: isLocalExpired,
          locked: isLocalLocked,
          remainingAttempts: Math.max(0, PIN_MAX_ATTEMPTS - localAttempts),
          hasPin: Boolean(localOrder.pin),
        });
        setLocked(isLocalLocked);
        setExpired(isLocalExpired);
        setRemainingAttempts(Math.max(0, PIN_MAX_ATTEMPTS - localAttempts));
      } else {
        setMeta(null);
        setErrorMsg(res.error || 'Pedido não encontrado. Verifique o link enviado pela loja.');
      }
      setLoadingMeta(false);
    });

    return () => {
      active = false;
    };
  }, [normalizedCode, localOrder, localStore]);

  // Mantém a tela de status sincronizada caso o pedido avance no mesmo navegador
  useEffect(() => {
    if (!verifiedOrder || !localOrder) return;
    if (localOrder.id !== verifiedOrder.orderId) return;
    if (
      localOrder.status !== verifiedOrder.status ||
      localOrder.statusHistory.length !== verifiedOrder.statusHistory.length
    ) {
      setVerifiedOrder((prev) =>
        prev
          ? {
              ...prev,
              status: localOrder.status,
              statusHistory: localOrder.statusHistory,
              pin_expira_em: localOrder.pin_expira_em ?? prev.pin_expira_em,
            }
          : prev
      );
    }
  }, [localOrder, verifiedOrder]);

  const handleDigitChange = (index: number, rawValue: string) => {
    const digits = rawValue.replace(/\D/g, '');
    if (!digits) {
      const next = [...pinDigits];
      next[index] = '';
      setPinDigits(next);
      return;
    }

    if (digits.length > 1) {
      const next = [...pinDigits];
      for (let i = 0; i < 4; i++) {
        next[i] = digits[i] ?? next[i] ?? '';
      }
      setPinDigits(next);
      const focusIdx = Math.min(3, digits.length - 1);
      inputRefs.current[focusIdx]?.focus();
      setErrorMsg(null);
      return;
    }

    const next = [...pinDigits];
    next[index] = digits[0];
    setPinDigits(next);
    setErrorMsg(null);
    if (index < 3) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !pinDigits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleDigitPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setPinDigits(next);
    setErrorMsg(null);
    inputRefs.current[Math.min(3, pasted.length - 1)]?.focus();
  };

  const handleSubmitPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || locked || expired) return;

    const fullPin = pinDigits.join('');
    const phoneDigits = onlyDigits(whatsapp);

    if (fullPin.length !== 4) {
      setErrorMsg('Digite os 4 dígitos do PIN enviado pela loja.');
      return;
    }
    if (phoneDigits.length < 10) {
      setErrorMsg('Informe seu WhatsApp com DDD para receber avisos das etapas.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    const serverRes = await verifyPublicOrderPin({
      orderCode: normalizedCode,
      pin: fullPin,
      whatsapp: phoneDigits,
    });

    if (serverRes.ok && serverRes.order) {
      syncLinkedClientToOrder({
        orderId: serverRes.order.orderId,
        clienteId: serverRes.order.cliente_id,
        whatsapp: phoneDigits,
        clientName: serverRes.order.clientName,
        storeId: serverRes.order.storeId,
      });
      setVerifiedOrder(serverRes.order);
      setSubmitting(false);
      return;
    }

    // Se o servidor retornou erro definitivo (PIN errado, bloqueado ou expirado), respeita o servidor
    if (
      serverRes.locked ||
      serverRes.expired ||
      serverRes.remainingAttempts !== undefined
    ) {
      if (serverRes.locked) setLocked(true);
      if (serverRes.expired) setExpired(true);
      if (typeof serverRes.remainingAttempts === 'number') {
        setRemainingAttempts(serverRes.remainingAttempts);
      }
      setErrorMsg(serverRes.error || 'Não foi possível validar o PIN.');
      setSubmitting(false);
      return;
    }

    // Fallback local caso o pedido exista apenas no estado local
    const localRes = verifyOrderPinLocal(normalizedCode, fullPin, phoneDigits);
    if (localRes.ok && localRes.order) {
      setVerifiedOrder({
        orderId: localRes.order.id,
        orderCode: localRes.order.code,
        storeId: localRes.order.storeId,
        storeName: localStore?.name || localRes.order.storeName,
        storeWhatsapp: localStore?.whatsapp || '',
        clientName: localRes.order.clientName,
        clientPhone: phoneDigits,
        cliente_id: localRes.cliente_id || localRes.order.cliente_id || '',
        serviceName: localRes.order.serviceName,
        deviceModel: localRes.order.deviceModel,
        deliveryMode: localRes.order.deliveryMode,
        estimatedDeliveryLabel: localRes.order.estimatedDeliveryLabel,
        total: localRes.order.total,
        status: localRes.order.status,
        pin_expira_em: localRes.order.pin_expira_em ?? null,
        statusHistory: localRes.order.statusHistory,
        updatedAt: new Date().toISOString(),
      });
      setSubmitting(false);
      return;
    }

    if (localRes.locked) setLocked(true);
    if (localRes.expired) setExpired(true);
    if (typeof localRes.remainingAttempts === 'number') {
      setRemainingAttempts(localRes.remainingAttempts);
    }
    setErrorMsg(localRes.error || serverRes.error || 'PIN incorreto.');
    setSubmitting(false);
  };

  const storeDisplayName = verifiedOrder?.storeName || meta?.storeName || localStore?.name || 'iCenter Balsas';
  const storeWhatsappNumber = verifiedOrder?.storeWhatsapp || meta?.storeWhatsapp || localStore?.whatsapp || '';

  const talkToStoreUrl = buildWhatsAppLinkWithOptionalPhone(
    storeWhatsappNumber,
    `Olá, ${storeDisplayName}! Gostaria de falar sobre o pedido #${normalizedCode}.`
  );

  /* ===================== TELA DE STATUS DO PEDIDO ===================== */
  if (verifiedOrder) {
    const stageOrder: Array<OrderStatus> = ['recebido', 'diagnostico', 'em_reparo', 'pronto'];
    const currentIndex =
      verifiedOrder.status === 'entregue'
        ? stageOrder.length
        : stageOrder.indexOf(verifiedOrder.status);

    return (
      <MobileShell bgClassName="bg-[#F6F6F6]">
        <div
          className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F6F6F6]"
          style={{ fontFamily: "'Inter', sans-serif" }}
        >
          {/* Cabeçalho */}
          <header className="bg-white border-b border-[#E6E6E6] px-4 zunet-header-safe-top pb-3.5 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-[14px] bg-[#2A45C4] text-white flex items-center justify-center shrink-0">
                <Smartphone size={20} strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-[#444444] truncate">
                  {storeDisplayName}
                </p>
                <h1 className="text-[19px] font-bold text-[#111111] tracking-[-0.3px] tabular-nums">
                  Pedido #{verifiedOrder.orderCode}
                </h1>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DFF3E7] text-[#0B5A31] px-2.5 py-1 text-[11px] font-semibold shrink-0">
                <ShieldCheck size={13} strokeWidth={2.2} />
                Verificado
              </span>
            </div>
          </header>

          {/* Conteúdo */}
          <main className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-28 space-y-3.5">
            {/* Aviso de cliente vinculado */}
            <div className="rounded-[16px] bg-[#DFF3E7] px-3.5 py-3 flex items-center gap-2.5 text-[#0B5A31]">
              <Check size={16} strokeWidth={2.5} className="shrink-0" />
              <p className="text-[12.5px] font-medium leading-snug">
                Avisos automáticos ativados no WhatsApp{' '}
                <strong className="font-bold tabular-nums">
                  {formatPhoneBR(verifiedOrder.clientPhone)}
                </strong>
                .
              </p>
            </div>

            {/* Cartão das etapas */}
            <section className="bg-white border border-[#E6E6E6] rounded-[20px] p-4">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h2 className="text-[16px] font-bold text-[#111111]">
                  Andamento do pedido
                </h2>
                <span className="text-[12px] font-semibold text-[#444444]">
                  {verifiedOrder.status === 'entregue'
                    ? 'Entregue'
                    : verifiedOrder.status === 'cancelado'
                    ? 'Cancelado'
                    : `Etapa ${Math.max(1, currentIndex + 1)} de 4`}
                </span>
              </div>

              {verifiedOrder.status === 'cancelado' ? (
                <div className="rounded-[14px] bg-[#FBEAEC] text-[#8E1F32] px-3.5 py-3 text-[13.5px] font-semibold">
                  Este pedido foi cancelado. Caso precise de atendimento, fale com a loja.
                </div>
              ) : (
                <ol className="space-y-0">
                  {PUBLIC_TRACKING_STAGES.map((stage, idx) => {
                    const isCompleted = idx < currentIndex || verifiedOrder.status === 'entregue';
                    const isCurrent = idx === currentIndex && verifiedOrder.status !== 'entregue';
                    const isLast = idx === PUBLIC_TRACKING_STAGES.length - 1;
                    const ts = getStageTimestamp(verifiedOrder.statusHistory, stage.id);

                    return (
                      <li key={stage.id} className="flex gap-3">
                        {/* Linha vertical + marcador */}
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                              isCompleted
                                ? 'bg-[#0E7A3E] text-white'
                                : isCurrent
                                ? 'bg-[#2A45C4] text-white ring-4 ring-[#2A45C4]/15'
                                : 'bg-[#F0F0F0] text-[#444444] border border-[#E6E6E6]'
                            }`}
                          >
                            {isCompleted ? (
                              <Check size={16} strokeWidth={2.7} />
                            ) : isCurrent ? (
                              <Clock size={15} strokeWidth={2.3} />
                            ) : (
                              <span className="text-[12px] font-bold tabular-nums">{idx + 1}</span>
                            )}
                          </div>
                          {!isLast && (
                            <div
                              className={`w-[2px] flex-1 min-h-[26px] my-1 rounded-full ${
                                isCompleted ? 'bg-[#0E7A3E]' : 'bg-[#E6E6E6]'
                              }`}
                            />
                          )}
                        </div>

                        {/* Conteúdo da etapa */}
                        <div
                          className={`flex-1 pb-4 ${
                            isCurrent
                              ? 'rounded-[14px] bg-[#2A45C4]/[0.06] border border-[#2A45C4]/25 px-3 py-2.5 mb-2'
                              : 'pt-0.5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={`text-[14.5px] font-bold leading-snug ${
                                isCurrent
                                  ? 'text-[#2A45C4]'
                                  : isCompleted
                                  ? 'text-[#0B5A31]'
                                  : 'text-[#444444]'
                              }`}
                            >
                              {stage.label}
                            </p>
                            {isCurrent && (
                              <span className="text-[11px] font-bold text-[#2A45C4] bg-white border border-[#2A45C4]/25 px-2 py-0.5 rounded-full shrink-0">
                                Etapa atual
                              </span>
                            )}
                            {isCompleted && (
                              <span className="text-[11px] font-semibold text-[#0B5A31] bg-[#DFF3E7] px-2 py-0.5 rounded-full shrink-0">
                                Concluída
                              </span>
                            )}
                          </div>
                          <p className="text-[12.5px] text-[#444444] mt-1 leading-relaxed">
                            {stage.description}
                          </p>
                          {ts && (
                            <p className="text-[11.5px] font-medium text-[#444444] mt-1 tabular-nums">
                              Atualizado às {ts}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Resumo do serviço */}
            <section className="bg-white border border-[#E6E6E6] rounded-[20px] p-4 space-y-2.5 text-[14px]">
              <h2 className="text-[15px] font-bold text-[#111111] mb-1">
                Detalhes do pedido
              </h2>
              <div className="flex justify-between gap-3">
                <span className="text-[#444444]">Cliente</span>
                <strong className="text-[#111111] text-right">{verifiedOrder.clientName}</strong>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#444444]">Aparelho</span>
                <strong className="text-[#111111] text-right">{verifiedOrder.deviceModel}</strong>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#444444]">Serviço</span>
                <strong className="text-[#111111] text-right">{verifiedOrder.serviceName}</strong>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-[#444444]">Entrega</span>
                <strong className="text-[#111111] text-right">
                  {verifiedOrder.deliveryMode === 'retirada'
                    ? 'Retirada na loja'
                    : 'Entrega no endereço'}
                </strong>
              </div>
              {verifiedOrder.total > 0 && (
                <div className="flex justify-between gap-3 pt-2.5 border-t border-[#E6E6E6] text-[15px]">
                  <span className="font-bold text-[#111111]">Total</span>
                  <strong className="text-[#111111] tabular-nums">
                    {formatBRL(verifiedOrder.total)}
                  </strong>
                </div>
              )}
            </section>
          </main>

          {/* Barra inferior fixa: Falar com a loja */}
          <div className="absolute left-0 right-0 bottom-0 bg-white border-t border-[#E6E6E6] px-4 pt-3 pb-6">
            <a
              href={talkToStoreUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-[52px] rounded-[14px] bg-[#0E7A3E] hover:bg-[#0B6332] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <WhatsAppSvgIcon className="w-5 h-5 shrink-0" />
              <span>Falar com a loja</span>
            </a>
          </div>
        </div>
      </MobileShell>
    );
  }

  /* ===================== TELA DE PIN (ENTRADA PÚBLICA) ===================== */
  return (
    <MobileShell bgClassName="bg-[#F6F6F6]">
      <div
        className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#F6F6F6]"
        style={{ fontFamily: "'Inter', sans-serif" }}
      >
        <header className="bg-white border-b border-[#E6E6E6] px-4 zunet-header-safe-top pb-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[14px] bg-[#2A45C4] text-white flex items-center justify-center shrink-0">
              <Smartphone size={20} strokeWidth={2} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-semibold text-[#444444] truncate">
                {storeDisplayName}
              </p>
              <h1 className="text-[19px] font-bold text-[#111111] tracking-[-0.3px] tabular-nums">
                Pedido #{normalizedCode}
              </h1>
            </div>
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-10">
          <div className="bg-white border border-[#E6E6E6] rounded-[20px] p-5 space-y-5">
            <div className="space-y-1.5 text-center">
              <div className="w-12 h-12 rounded-[16px] bg-[#2A45C4]/10 text-[#2A45C4] flex items-center justify-center mx-auto">
                <Lock size={22} strokeWidth={2.2} />
              </div>
              <h2 className="text-[20px] font-bold text-[#111111] tracking-[-0.3px]">
                Acompanhe seu pedido
              </h2>
              <p className="text-[13.5px] text-[#444444] leading-relaxed">
                Informe o PIN de 4 dígitos enviado pela loja e seu WhatsApp para acompanhar cada etapa.
              </p>
            </div>

            {loadingMeta ? (
              <div className="py-6 text-center text-[14px] text-[#444444]">
                Carregando informações do pedido...
              </div>
            ) : expired ? (
              <div className="space-y-4">
                <div className="rounded-[14px] bg-[#FBEAEC] text-[#8E1F32] p-4 flex items-start gap-2.5 text-[13.5px]">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">PIN expirado</p>
                    <p className="mt-0.5">
                      Este pedido já foi entregue e o PIN de acompanhamento foi encerrado por segurança.
                    </p>
                  </div>
                </div>
                <a
                  href={talkToStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-[52px] rounded-[14px] bg-[#0E7A3E] hover:bg-[#0B6332] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <WhatsAppSvgIcon className="w-5 h-5 shrink-0" />
                  <span>Falar com a loja</span>
                </a>
              </div>
            ) : locked ? (
              <div className="space-y-4">
                <div className="rounded-[14px] bg-[#FBEAEC] text-[#8E1F32] p-4 flex items-start gap-2.5 text-[13.5px]">
                  <AlertCircle size={18} className="shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Acesso bloqueado</p>
                    <p className="mt-0.5">
                      O PIN foi bloqueado após 5 tentativas incorretas. Fale com a loja para confirmar seu pedido.
                    </p>
                  </div>
                </div>
                <a
                  href={talkToStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full h-[52px] rounded-[14px] bg-[#0E7A3E] hover:bg-[#0B6332] text-white text-[15px] font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <WhatsAppSvgIcon className="w-5 h-5 shrink-0" />
                  <span>Falar com a loja</span>
                </a>
              </div>
            ) : (
              <form onSubmit={handleSubmitPin} className="space-y-5">
                {/* 4 campos de 1 dígito */}
                <div>
                  <span className="block text-[13px] font-semibold text-[#111111] text-center mb-2.5">
                    PIN de 4 dígitos
                  </span>
                  <div className="flex items-center justify-center gap-2.5">
                    {pinDigits.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        autoComplete={index === 0 ? 'one-time-code' : 'off'}
                        aria-label={`Dígito ${index + 1} do PIN`}
                        value={digit}
                        onChange={(e) => handleDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(index, e)}
                        onPaste={handleDigitPaste}
                        className="w-[58px] h-[60px] rounded-[14px] border border-[#D5D8DF] bg-[#FAFAFB] text-center text-[24px] font-bold text-[#111111] tabular-nums outline-none focus:border-[#2A45C4] focus:bg-white focus:ring-2 focus:ring-[#2A45C4]/15 transition-all"
                      />
                    ))}
                  </div>
                </div>

                {/* Campo WhatsApp com máscara */}
                <label className="block">
                  <span className="block text-[13px] font-semibold text-[#111111] mb-1.5">
                    Seu WhatsApp (para receber avisos)
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={whatsapp}
                    onChange={(e) => {
                      setWhatsapp(formatPhoneBR(e.target.value));
                      setErrorMsg(null);
                    }}
                    placeholder="(99) 99999-9999"
                    className="w-full h-[50px] px-3.5 rounded-[14px] border border-[#D5D8DF] bg-white text-[15px] text-[#111111] placeholder:text-[#767676] outline-none focus:border-[#2A45C4] focus:ring-2 focus:ring-[#2A45C4]/15 transition-all"
                  />
                </label>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-[12px] bg-[#FBEAEC] text-[#8E1F32] px-3.5 py-2.5 text-[13px] font-semibold flex items-start gap-2"
                  >
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {remainingAttempts < PIN_MAX_ATTEMPTS && remainingAttempts > 0 && !errorMsg && (
                  <p className="text-[12px] text-center text-[#444444]">
                    Tentativas restantes: <strong>{remainingAttempts}</strong> de {PIN_MAX_ATTEMPTS}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !meta}
                  className="w-full h-[52px] rounded-[14px] bg-[#2A45C4] hover:bg-[#2238A4] disabled:opacity-50 text-white text-[15px] font-bold transition-colors"
                >
                  {submitting ? 'Verificando...' : 'Ver meu pedido'}
                </button>
              </form>
            )}

            <div className="pt-2 border-t border-[#E6E6E6] text-center">
              <button
                type="button"
                onClick={onGoHome}
                className="text-[13px] font-semibold text-[#444444] hover:text-[#111111] py-1"
              >
                Voltar para o início
              </button>
            </div>
          </div>
        </main>
      </div>
    </MobileShell>
  );
}
