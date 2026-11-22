import React, { useState } from 'react';
import { Check, ChevronLeft, Upload } from 'lucide-react';
import { BALSAS_NEIGHBORHOODS } from '../data/seedData';
import { useKora } from '../context/KoraContext';
import { PlanId } from '../types';
import { formatBRL } from '../utils/format';
import { KoraLogo, MobileShell } from './BrandUI';

interface StoreRegistrationProps {
  onBack: () => void;
  onComplete: () => void;
}

const OFFERING_OPTIONS = ['Reparos', 'Smartphones', 'Acessórios'];

export function StoreRegistration({
  onBack,
  onComplete,
}: StoreRegistrationProps) {
  const { state, registerStore } = useKora();
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [error, setError] = useState<string | null>(null);

  // Passo 1
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');

  // Passo 2
  const [storeName, setStoreName] = useState('');
  const [document, setDocument] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('Centro');
  const [offerings, setOfferings] = useState<string[]>(['Reparos']);

  // Passo 3
  const [ownerDocName, setOwnerDocName] = useState('');
  const [addressProofName, setAddressProofName] = useState('');
  const [facadePhotoName, setFacadePhotoName] = useState('');
  const [weekdaysStart, setWeekdaysStart] = useState('08:00');
  const [weekdaysEnd, setWeekdaysEnd] = useState('18:00');
  const [saturdayStart, setSaturdayStart] = useState('08:00');
  const [saturdayEnd, setSaturdayEnd] = useState('12:00');

  // Passo 4
  const [plan, setPlan] = useState<PlanId>('gratis');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const freePlan = state.plans.find((p) => p.id === 'gratis');
  const premiumPlan = state.plans.find((p) => p.id === 'premium');

  const toggleOffering = (item: string) => {
    setOfferings((prev) =>
      prev.includes(item) ? prev.filter((o) => o !== item) : [...prev, item]
    );
  };

  const handleBack = () => {
    setError(null);
    if (step === 1) {
      onBack();
    } else {
      setStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
    }
  };

  const handleContinue = () => {
    setError(null);

    if (step === 1) {
      if (!ownerName.trim() || !email.trim() || !phone.trim()) {
        setError('Preencha todos os dados do responsável.');
        return;
      }
      if (!email.includes('@')) {
        setError('Informe um e-mail válido.');
        return;
      }
      if (password.length < 8) {
        setError('A senha precisa ter no mínimo 8 caracteres.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!storeName.trim() || !document.trim() || !whatsapp.trim() || !address.trim()) {
        setError('Preencha os dados obrigatórios da loja.');
        return;
      }
      if (offerings.length === 0) {
        setError('Selecione ao menos uma categoria oferecida pela loja.');
        return;
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      if (!ownerDocName || !addressProofName || !facadePhotoName) {
        setError('Envie os 3 documentos solicitados para prosseguir.');
        return;
      }
      setStep(4);
      return;
    }

    if (step === 4) {
      if (!acceptedTerms) {
        setError('Aceite os termos de uso e a política de comissão.');
        return;
      }
      const res = registerStore({
        ownerName,
        email,
        phone,
        password,
        storeName,
        document,
        whatsapp,
        address,
        neighborhood,
        offerings,
        documents: {
          ownerDocName,
          addressProofName,
          facadePhotoName,
        },
        hours: {
          weekdaysStart,
          weekdaysEnd,
          saturdayStart,
          saturdayEnd,
        },
        plan,
      });

      if (!res.ok) {
        setError(res.error ?? 'Não foi possível concluir o cadastro.');
        return;
      }
      onComplete();
    }
  };

  const handleFileChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    setter: (name: string) => void
  ) => {
    const file = e.target.files?.[0];
    if (file) {
      setter(file.name);
      setError(null);
    }
  };

  const footerNote =
    step === 1
      ? 'Você terá um painel para gerenciar pedidos e serviços.'
      : step === 2
      ? 'Depois do envio, a equipe ZUNET analisa seu cadastro.'
      : step === 4
      ? 'Você pode mudar de plano depois, no painel.'
      : null;

  return (
    <MobileShell>
      <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-32">
        <div className="flex items-center justify-between h-[44px]">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <KoraLogo size="md" />
          <div className="w-[34px]" />
        </div>

        {/* Barra de progresso 4 passos */}
        <div className="flex gap-1.5 mt-2">
          {[1, 2, 3, 4].map((idx) => (
            <span
              key={idx}
              className={`flex-1 h-[5px] rounded-[3px] transition-colors ${
                idx <= step ? 'bg-[var(--brand)]' : 'bg-[#E3E4E8]'
              }`}
            />
          ))}
        </div>

        <div className="text-[12px] text-[#5F6368] font-semibold mt-2.5">
          Passo {step} de 4
        </div>

        {step === 1 && (
          <>
            <h1 className="text-[24px] font-extrabold tracking-[-0.6px] mt-0.5">
              Crie sua conta
            </h1>

            <div className="mt-3 space-y-3">
              <label className="block">
                <span className="text-[13px] font-semibold">Nome do responsável</span>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Nome completo"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">E-mail</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@email.com"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Celular</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="(99) 99999-9999"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Senha</span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="text-[24px] font-extrabold tracking-[-0.6px] mt-0.5">
              Dados da sua loja
            </h1>

            <div className="mt-3 space-y-3">
              <label className="block">
                <span className="text-[13px] font-semibold">Nome da loja</span>
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Ex.: Balsas Cell Assistência"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">CNPJ ou CPF</span>
                <input
                  type="text"
                  value={document}
                  onChange={(e) => setDocument(e.target.value)}
                  placeholder="Somente números"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">WhatsApp da loja</span>
                <input
                  type="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="(99) 99999-9999"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <div className="grid grid-cols-1 gap-3">
                <label className="block">
                  <span className="text-[13px] font-semibold">Endereço</span>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rua e número"
                    className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                  />
                </label>

                <label className="block">
                  <span className="text-[13px] font-semibold">Bairro (Balsas - MA)</span>
                  <select
                    value={neighborhood}
                    onChange={(e) => setNeighborhood(e.target.value)}
                    className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                  >
                    {BALSAS_NEIGHBORHOODS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="pt-1">
                <div className="text-[13px] font-semibold">O que a loja oferece</div>
                <div className="flex gap-2 mt-2 flex-wrap">
                  {OFFERING_OPTIONS.map((item) => {
                    const active = offerings.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleOffering(item)}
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
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1 className="text-[24px] font-extrabold tracking-[-0.6px] mt-0.5">
              Documentos e horário
            </h1>

            <div className="mt-3 space-y-2.5">
              {[
                {
                  label: 'Documento do responsável',
                  sub: 'RG ou CNH',
                  value: ownerDocName,
                  setter: setOwnerDocName,
                  fallbackName: 'documento-responsavel.pdf',
                },
                {
                  label: 'Comprovante de endereço',
                  sub: 'Da loja',
                  value: addressProofName,
                  setter: setAddressProofName,
                  fallbackName: 'comprovante-endereco-loja.pdf',
                },
                {
                  label: 'Foto da fachada',
                  sub: 'Ajuda o cliente a encontrar você',
                  value: facadePhotoName,
                  setter: setFacadePhotoName,
                  fallbackName: 'fachada-loja.jpg',
                },
              ].map((docItem) => (
                <div
                  key={docItem.label}
                  className={`flex items-center justify-between gap-3 bg-[#FFFFFF] rounded-2xl px-3.5 py-3 border ${
                    docItem.value
                      ? 'border-[#A62632] bg-[#FDF2F3]'
                      : 'border-dashed border-[#E4E4E7]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#09090B]">
                      {docItem.label}
                    </div>
                    <div className="text-[12px] text-[#52525B] mt-0.5 truncate">
                      {docItem.value ? docItem.value : docItem.sub}
                    </div>
                  </div>
                  <label className="h-[44px] px-3.5 rounded-xl border border-[#E4E4E7] bg-[#FFFFFF] text-[13px] font-semibold text-[#09090B] flex items-center gap-1.5 cursor-pointer shrink-0">
                    {docItem.value ? (
                      <>
                        <Check size={16} className="text-[#A62632]" />
                        <span className="text-[#A62632]">Enviado</span>
                      </>
                    ) : (
                      <>
                        <Upload size={15} />
                        <span>Enviar</span>
                      </>
                    )}
                    <input
                      type="file"
                      className="sr-only"
                      onChange={(e) => handleFileChange(e, docItem.setter)}
                    />
                  </label>
                </div>
              ))}
            </div>

            <div className="text-[13px] font-semibold mt-4">
              Horário de funcionamento
            </div>

            <div className="flex gap-2 mt-2 items-center text-[14px]">
              <span className="w-[82px] font-semibold shrink-0">Seg a sex</span>
              <input
                type="time"
                value={weekdaysStart}
                onChange={(e) => setWeekdaysStart(e.target.value)}
                className="flex-1 min-w-0 h-[44px] rounded-[10px] border border-[#D5D8DF] bg-white px-2.5 text-[14px] tabular-nums"
              />
              <span className="text-[#5F6368]">às</span>
              <input
                type="time"
                value={weekdaysEnd}
                onChange={(e) => setWeekdaysEnd(e.target.value)}
                className="flex-1 min-w-0 h-[44px] rounded-[10px] border border-[#D5D8DF] bg-white px-2.5 text-[14px] tabular-nums"
              />
            </div>

            <div className="flex gap-2 mt-2 items-center text-[14px]">
              <span className="w-[82px] font-semibold shrink-0">Sábado</span>
              <input
                type="time"
                value={saturdayStart}
                onChange={(e) => setSaturdayStart(e.target.value)}
                className="flex-1 min-w-0 h-[44px] rounded-[10px] border border-[#D5D8DF] bg-white px-2.5 text-[14px] tabular-nums"
              />
              <span className="text-[#5F6368]">às</span>
              <input
                type="time"
                value={saturdayEnd}
                onChange={(e) => setSaturdayEnd(e.target.value)}
                className="flex-1 min-w-0 h-[44px] rounded-[10px] border border-[#D5D8DF] bg-white px-2.5 text-[14px] tabular-nums"
              />
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h1 className="text-[24px] font-extrabold tracking-[-0.6px] mt-0.5">
              Escolha seu plano
            </h1>

            <div className="mt-3 space-y-2.5">
              <button
                type="button"
                onClick={() => setPlan('gratis')}
                className={`w-full text-left bg-white rounded-[14px] p-3.5 transition-colors ${
                  plan === 'gratis'
                    ? 'border-2 border-[var(--brand)]'
                    : 'border border-[#E3E4E8]'
                }`}
              >
                <div className="flex justify-between items-center">
                  <strong className="text-[16px]">Grátis</strong>
                  <span className="text-[14px] font-bold tabular-nums">R$ 0</span>
                </div>
                <p className="text-[13px] text-[#5F6368] mt-1 leading-relaxed">
                  Perfil, catálogo, pedidos e relatórios básicos. Comissão de{' '}
                  {freePlan?.commissionPercent ?? 8}% por pedido.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPlan('premium')}
                className={`w-full text-left bg-white rounded-[14px] p-3.5 transition-colors ${
                  plan === 'premium'
                    ? 'border-2 border-[var(--brand)]'
                    : 'border border-[#E3E4E8]'
                }`}
              >
                <div className="flex justify-between items-center">
                  <strong className="text-[16px]">Premium</strong>
                  <span className="text-[14px] font-bold tabular-nums">
                    {formatBRL(premiumPlan?.monthlyPrice ?? 149)}/mês
                  </span>
                </div>
                <p className="text-[13px] text-[#5F6368] mt-1 leading-relaxed">
                  Destaque no app, cupons, relatórios avançados, orçamento por foto e vários usuários. Comissão de{' '}
                  {premiumPlan?.commissionPercent ?? 5}% por pedido.
                </p>
              </button>
            </div>

            <label className="flex items-center gap-3 mt-4 min-h-[44px] text-[13px] text-[#16181D] cursor-pointer">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="w-[22px] h-[22px] rounded accent-[var(--brand)] shrink-0"
              />
              <span>Li e aceito os termos de uso e a política de comissão.</span>
            </label>
          </>
        )}

        {error && (
          <div className="mt-4 rounded-[12px] bg-[#FDECEF] border border-[#F5C2CB] px-3.5 py-2.5 text-[13px] font-medium text-[#A8203A]">
            {error}
          </div>
        )}
      </div>

      {/* Rodapé fixo */}
      <div className="absolute left-0 right-0 bottom-0 px-4 pt-3 pb-6 bg-white border-t border-[#ECEDF0]">
        {footerNote && (
          <div className="text-[12px] text-[#5F6368] mb-2 text-center">
            {footerNote}
          </div>
        )}
        <button
          type="button"
          onClick={handleContinue}
          className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold transition-colors"
        >
          {step === 4 ? 'Enviar para análise' : 'Continuar'}
        </button>
      </div>
    </MobileShell>
  );
}
