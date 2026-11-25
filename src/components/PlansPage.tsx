import React, { useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Building2,
  Check,
  Crown,
  Megaphone,
  PackagePlus,
  Sparkles,
  Store as StoreIcon,
  Tag,
  TrendingUp,
  UserPlus,
  X,
} from 'lucide-react';
import { useKora } from '../context/KoraContext';
import { PlanAddon, PlanConfig, PlanId } from '../types';
import { buildWhatsAppUrl, formatBRLCents } from '../utils/format';
import { ZunetLogo } from './BrandUI';

interface PlansPageProps {
  onBack: () => void;
  onStartStoreRegistration?: () => void;
  currentStoreId?: string;
}

const COMMERCIAL_WHATSAPP = '5599999000001';

function getPlanIcon(planId: PlanId) {
  switch (planId) {
    case 'gratis':
      return <StoreIcon size={20} strokeWidth={2} />;
    case 'destaque':
      return <TrendingUp size={20} strokeWidth={2} />;
    case 'profissional':
      return <Crown size={20} strokeWidth={2} />;
    case 'business':
      return <Building2 size={20} strokeWidth={2} />;
  }
}

function getAddonIcon(addonId: string) {
  switch (addonId) {
    case 'addon-verificacao':
      return <BadgeCheck size={20} strokeWidth={2} />;
    case 'addon-patrocinados':
      return <Megaphone size={20} strokeWidth={2} />;
    case 'addon-divulgacao':
      return <PackagePlus size={20} strokeWidth={2} />;
    case 'addon-usuarios':
      return <UserPlus size={20} strokeWidth={2} />;
    case 'addon-campanhas':
    default:
      return <Tag size={20} strokeWidth={2} />;
  }
}

export function PlansPage({
  onBack,
  onStartStoreRegistration,
  currentStoreId,
}: PlansPageProps) {
  const { state, currentUser, upgradeStorePlan } = useKora();

  const activeStore =
    (currentStoreId
      ? state.stores.find((s) => s.id === currentStoreId)
      : currentUser?.storeId
      ? state.stores.find((s) => s.id === currentUser.storeId)
      : null) ?? null;

  const [selectedPlanModal, setSelectedPlanModal] = useState<PlanConfig | null>(null);
  const [selectedAddonModal, setSelectedAddonModal] = useState<PlanAddon | null>(null);
  const [contractedAddons, setContractedAddons] = useState<string[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  };

  const handlePlanCTA = (plan: PlanConfig) => {
    if (activeStore) {
      if (activeStore.plan === plan.id) {
        showToast(`Sua loja já está no plano ${plan.name}.`);
        return;
      }
      upgradeStorePlan(activeStore.id, plan.id);
      showToast(`Plano atualizado para ${plan.name} (${formatBRLCents(plan.monthlyPrice)}/mês).`);
      return;
    }
    setSelectedPlanModal(plan);
  };

  const handleConfirmAddon = (addon: PlanAddon) => {
    if (!contractedAddons.includes(addon.id)) {
      setContractedAddons((prev) => [...prev, addon.id]);
    }
    setSelectedAddonModal(null);
    showToast(`Solicitação do adicional "${addon.name}" registrada.`);
  };

  const visibleAddons = state.addons.filter((a) => a.active);

  return (
    <div className="min-h-dvh w-full bg-white text-[#111827] flex flex-col">
      {/* Cabeçalho fixo responsivo */}
      <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-md border-b border-[#E5E7EB] pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Voltar"
              className="w-10 h-10 -ml-1 rounded-xl border border-[#E5E7EB] bg-[#FFFFFF] hover:bg-[#F3F4F6] text-[#111827] flex items-center justify-center transition-colors shrink-0"
            >
              <ArrowLeft size={19} strokeWidth={2.2} />
            </button>
            <ZunetLogo size="sm" suffix="Planos" />
          </div>

          {activeStore ? (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#F3F4F6] text-[12.5px] font-semibold text-[#374151]">
              <StoreIcon size={14} className="text-[#991B1B]" />
              <span className="truncate max-w-[180px]">{activeStore.name}</span>
            </div>
          ) : (
            onStartStoreRegistration && (
              <button
                type="button"
                onClick={onStartStoreRegistration}
                className="h-10 px-4 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] text-[13px] font-bold transition-colors shrink-0"
              >
                Cadastrar loja
              </button>
            )
          )}
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* Hero / Cabeçalho da página */}
        <section className="max-w-3xl mx-auto text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF2F3] border border-[#991B1B]/15 text-[#991B1B] text-[12px] font-bold tracking-wide uppercase">
            <Sparkles size={13} strokeWidth={2.2} />
            Planos e Assinaturas ZUNET
          </span>
          <h1 className="mt-3 text-[28px] sm:text-[36px] lg:text-[40px] font-extrabold tracking-[-0.8px] text-[#111827] leading-tight">
            Escolha o plano ideal para sua loja crescer na ZUNET
          </h1>
          <p className="mt-3 text-[15px] sm:text-[16px] text-[#4B5563] leading-relaxed">
            Estrutura comercial transparente e cumulativa para assistências técnicas e lojas de celulares. Comece grátis e evolua conforme a sua operação cresce.
          </p>
        </section>

        {/* Grade responsiva dos 4 planos */}
        <section aria-label="Planos de assinatura" className="mt-10 sm:mt-12">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
            {state.plans.map((plan) => {
              const isRecommended = Boolean(plan.recommended || plan.id === 'profissional');
              const isCurrent = activeStore?.plan === plan.id;

              return (
                <article
                  key={plan.id}
                  className={`relative rounded-2xl p-6 flex flex-col justify-between transition-all ${
                    isRecommended
                      ? 'bg-[#FFFFFF] border-2 border-[#991B1B] shadow-[0_18px_40px_rgba(153,27,27,0.12)] xl:-translate-y-1'
                      : 'bg-[#FFFFFF] border border-[#E5E7EB] shadow-xs hover:border-[#D1D5DB]'
                  }`}
                >
                  {isRecommended && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#991B1B] text-[#FFFFFF] text-[11px] font-extrabold uppercase tracking-wider shadow-sm whitespace-nowrap">
                        <Crown size={12} strokeWidth={2.4} />
                        Recomendado
                      </span>
                    </div>
                  )}

                  <div>
                    {/* Cabeçalho do cartão */}
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                          isRecommended
                            ? 'bg-[#991B1B] text-[#FFFFFF]'
                            : 'bg-[#FDF2F3] text-[#991B1B]'
                        }`}
                      >
                        {getPlanIcon(plan.id)}
                      </div>
                      {isCurrent && (
                        <span className="px-2.5 py-1 rounded-full bg-[#111827] text-[#FFFFFF] text-[11px] font-bold">
                          Plano atual
                        </span>
                      )}
                    </div>

                    <h2 className="mt-4 text-[20px] font-extrabold text-[#111827] tracking-[-0.4px]">
                      Plano {plan.name}
                    </h2>
                    {plan.tagline && (
                      <p className="mt-1 text-[13px] text-[#4B5563] leading-snug min-h-[36px]">
                        {plan.tagline}
                      </p>
                    )}

                    {/* Preço */}
                    <div className="mt-5 pb-5 border-b border-[#F3F4F6]">
                      <div className="flex items-baseline gap-1">
                        <span className="text-[30px] font-extrabold tracking-[-0.8px] text-[#111827] tabular-nums">
                          {formatBRLCents(plan.monthlyPrice)}
                        </span>
                        <span className="text-[13.5px] font-semibold text-[#4B5563]">
                          /mês
                        </span>
                      </div>
                    </div>

                    {/* Lista de benefícios cumulativos */}
                    <ul className="mt-5 space-y-2.5">
                      {plan.benefits.map((benefit, idx) => {
                        const isCumulativeIntro = idx === 0 && benefit.toLowerCase().startsWith('tudo do plano');
                        return (
                          <li
                            key={benefit}
                            className="flex items-start gap-2.5 text-[13.5px] leading-snug"
                          >
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                                isRecommended
                                  ? 'bg-[#FDF2F3] text-[#991B1B]'
                                  : 'bg-[#F3F4F6] text-[#111827]'
                              }`}
                            >
                              <Check size={12.5} strokeWidth={2.7} />
                            </span>
                            <span
                              className={
                                isCumulativeIntro
                                  ? 'font-bold text-[#111827]'
                                  : 'text-[#374151] font-medium'
                              }
                            >
                              {benefit}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {/* Botão de contratação */}
                  <div className="mt-7 pt-2">
                    <button
                      type="button"
                      onClick={() => handlePlanCTA(plan)}
                      className={`w-full h-[46px] rounded-xl text-[14px] font-bold transition-all active:scale-[0.99] ${
                        isCurrent
                          ? 'bg-[#F3F4F6] text-[#4B5563] border border-[#E5E7EB]'
                          : isRecommended
                          ? 'bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] shadow-sm'
                          : plan.id === 'gratis'
                          ? 'bg-[#111827] hover:bg-[#1F2937] text-[#FFFFFF]'
                          : 'bg-[#FFFFFF] hover:bg-[#FDF2F3] text-[#991B1B] border-2 border-[#991B1B]'
                      }`}
                    >
                      {isCurrent
                        ? 'Plano ativo'
                        : plan.id === 'gratis'
                        ? 'Começar Grátis'
                        : `Contratar ${plan.name}`}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Seção separada: Adicionais independentes */}
        <section
          aria-label="Adicionais disponíveis"
          className="mt-14 sm:mt-16 pt-10 border-t border-[#E5E7EB]"
        >
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#991B1B]">
              Contratação independente
            </span>
            <h2 className="mt-1.5 text-[24px] sm:text-[28px] font-extrabold tracking-[-0.5px] text-[#111827]">
              Adicionais opcionais
            </h2>
            <p className="mt-1.5 text-[14.5px] text-[#4B5563] leading-relaxed">
              Contrate recursos extras separadamente quando precisar, sem alterar o seu plano atual. Nenhum adicional é obrigatório.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleAddons.map((addon) => {
              const isContracted = contractedAddons.includes(addon.id);
              return (
                <div
                  key={addon.id}
                  className="bg-[#FFFFFF] border border-[#E5E7EB] rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs hover:border-[#D1D5DB] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#FDF2F3] text-[#991B1B] flex items-center justify-center shrink-0">
                        {getAddonIcon(addon.id)}
                      </div>
                      <div className="text-right">
                        <div className="text-[18px] font-extrabold text-[#111827] tabular-nums leading-none">
                          {formatBRLCents(addon.price)}
                        </div>
                        <div className="text-[11.5px] font-medium text-[#4B5563] mt-1">
                          por {addon.billingCycle}
                        </div>
                      </div>
                    </div>

                    <h3 className="mt-3.5 text-[16px] font-bold text-[#111827]">
                      {addon.name}
                    </h3>
                    <p className="mt-1 text-[13px] text-[#4B5563] leading-relaxed">
                      {addon.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedAddonModal(addon)}
                    className={`w-full h-[42px] rounded-xl text-[13.5px] font-bold transition-colors ${
                      isContracted
                        ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                        : 'bg-[#FFFFFF] hover:bg-[#111827] text-[#111827] hover:text-[#FFFFFF] border border-[#D1D5DB]'
                    }`}
                  >
                    {isContracted ? 'Solicitado ✓' : 'Contratar adicional'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Nota de transparência comercial */}
        <footer className="mt-10 rounded-2xl bg-[#FFFFFF] border border-[#E5E7EB] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-[13px] text-[#4B5563] leading-relaxed">
            <strong className="text-[#111827]">Nota comercial:</strong> os valores apresentados são sugestões comerciais e podem ser ajustados pelo administrador da plataforma ZUNET a qualquer momento.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="h-10 px-4 rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] hover:bg-[#F3F4F6] text-[13px] font-semibold text-[#111827] shrink-0"
          >
            Voltar ao aplicativo
          </button>
        </footer>
      </main>

      {/* Modal de contratação de plano (visitante / cliente) */}
      {selectedPlanModal && (
        <div
          onClick={() => setSelectedPlanModal(null)}
          className="fixed inset-0 bg-[#111827]/55 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[440px] bg-[#FFFFFF] rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(24px+env(safe-area-inset-bottom))] sm:pb-6 border border-[#E5E7EB] shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  Assinatura ZUNET
                </span>
                <h3 className="text-[20px] font-extrabold text-[#111827] mt-0.5">
                  Plano {selectedPlanModal.name}
                </h3>
                <p className="text-[14px] font-bold text-[#374151] tabular-nums mt-0.5">
                  {formatBRLCents(selectedPlanModal.monthlyPrice)}/mês
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setSelectedPlanModal(null)}
                className="w-10 h-10 -mr-2 -mt-1 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#4B5563]"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
              Para ativar o plano <strong>{selectedPlanModal.name}</strong>, cadastre sua loja na ZUNET ou fale diretamente com nosso time comercial pelo WhatsApp.
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              {onStartStoreRegistration && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPlanModal(null);
                    onStartStoreRegistration();
                  }}
                  className="w-full h-[48px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] text-[14.5px] font-bold transition-colors"
                >
                  Cadastrar minha loja agora
                </button>
              )}
              <a
                href={buildWhatsAppUrl(
                  COMMERCIAL_WHATSAPP,
                  `Olá equipe ZUNET! Tenho interesse em contratar o Plano ${selectedPlanModal.name} (${formatBRLCents(selectedPlanModal.monthlyPrice)}/mês) para minha loja.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setSelectedPlanModal(null)}
                className="w-full h-[46px] rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] hover:bg-[#F9FAFB] text-[#111827] text-[14px] font-bold flex items-center justify-center"
              >
                Falar com comercial no WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal de contratação de adicional independente */}
      {selectedAddonModal && (
        <div
          onClick={() => setSelectedAddonModal(null)}
          className="fixed inset-0 bg-[#111827]/55 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[440px] bg-[#FFFFFF] rounded-t-3xl sm:rounded-2xl p-6 pb-[calc(24px+env(safe-area-inset-bottom))] sm:pb-6 border border-[#E5E7EB] shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#991B1B]">
                  Adicional independente
                </span>
                <h3 className="text-[19px] font-extrabold text-[#111827] mt-0.5">
                  {selectedAddonModal.name}
                </h3>
                <p className="text-[14px] font-bold text-[#374151] tabular-nums mt-0.5">
                  {formatBRLCents(selectedAddonModal.price)} / {selectedAddonModal.billingCycle}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar"
                onClick={() => setSelectedAddonModal(null)}
                className="w-10 h-10 -mr-2 -mt-1 rounded-full hover:bg-[#F3F4F6] flex items-center justify-center text-[#4B5563]"
              >
                <X size={20} />
              </button>
            </div>

            <p className="text-[13.5px] text-[#4B5563] leading-relaxed">
              {selectedAddonModal.description}
            </p>

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleConfirmAddon(selectedAddonModal)}
                className="w-full h-[48px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-[#FFFFFF] text-[14.5px] font-bold transition-colors"
              >
                Confirmar contratação avulsa
              </button>
              <a
                href={buildWhatsAppUrl(
                  COMMERCIAL_WHATSAPP,
                  `Olá equipe ZUNET! Gostaria de contratar o adicional "${selectedAddonModal.name}" (${formatBRLCents(selectedAddonModal.price)} / ${selectedAddonModal.billingCycle}).`
                )}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setSelectedAddonModal(null)}
                className="w-full h-[46px] rounded-xl border border-[#D1D5DB] bg-[#FFFFFF] hover:bg-[#F9FAFB] text-[#111827] text-[14px] font-bold flex items-center justify-center"
              >
                Solicitar pelo WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] bg-[#111827] text-[#FFFFFF] text-[13.5px] font-semibold px-4 py-3 rounded-xl shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
