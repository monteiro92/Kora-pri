import React, { useState } from 'react';
import { ChevronLeft, Eye, EyeOff } from 'lucide-react';
import { BALSAS_NEIGHBORHOODS } from '../utils/seedData';
import { useKora } from '../context/KoraContext';
import { PlanId } from '../types';
import {
  formatBRLCents,
  formatCpfCnpj,
  formatPhoneBR,
  onlyDigits,
} from '../utils/format';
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
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState<string | null>(null);

  // Passo 1
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Passo 2
  const [storeName, setStoreName] = useState('');
  const [document, setDocument] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [address, setAddress] = useState('');
  const [neighborhood, setNeighborhood] = useState('Centro');
  const [offerings, setOfferings] = useState<string[]>(['Reparos']);

  // Passo 3
  const [plan, setPlan] = useState<PlanId>('gratis');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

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
      setStep((prev) => (prev - 1) as 1 | 2 | 3);
    }
  };

  const handleContinue = () => {
    setError(null);

    if (step === 1) {
      if (!ownerName.trim() || !email.trim() || !phone.trim()) {
        setError('Preencha todos os dados do responsável.');
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!normalizedEmail.includes('@') || !normalizedEmail.includes('.')) {
        setError('Informe um e-mail válido.');
        return;
      }
      if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        setError('Já existe uma conta cadastrada com este e-mail.');
        return;
      }
      if (onlyDigits(phone).length < 10) {
        setError('Informe um celular válido com DDD.');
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
      const docDigits = onlyDigits(document);
      if (docDigits.length !== 11 && docDigits.length !== 14) {
        setError('Informe um CPF válido (11 dígitos) ou CNPJ válido (14 dígitos).');
        return;
      }
      if (onlyDigits(whatsapp).length < 10) {
        setError('Informe um WhatsApp válido com DDD.');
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
        plan,
      });

      if (!res.ok) {
        setError(res.error ?? 'Não foi possível concluir o cadastro.');
        return;
      }
      onComplete();
    }
  };

  const footerNote =
    step === 1
      ? 'Você terá um painel para gerenciar pedidos e serviços.'
      : step === 2
      ? 'Depois do envio, a equipe ZUNET analisa seu cadastro.'
      : step === 3
      ? 'Você pode mudar de plano depois, no painel.'
      : null;

  return (
    <MobileShell bgClassName="bg-white">
      <div className="flex-1 min-h-0 h-full bg-white pt-[env(safe-area-inset-top)] flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-32">
        <div className="flex items-center justify-between h-[44px]">
          <button
            type="button"
            onClick={handleBack}
            aria-label="Voltar"
            className="w-[44px] h-[44px] -ml-2.5 flex items-center justify-center text-[#16181D]"
          >
            <ChevronLeft size={22} strokeWidth={2} />
          </button>
          <KoraLogo size="md" showWordmark={false} />
          <div className="w-[34px]" />
        </div>

        {/* Barra de progresso 3 passos */}
        <div className="flex gap-1.5 mt-2">
          {[1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={`flex-1 h-[5px] rounded-[3px] transition-colors ${
                idx <= step ? 'bg-[var(--brand)]' : 'bg-[#E3E4E8]'
              }`}
            />
          ))}
        </div>

        <div className="text-[12px] text-[#5F6368] font-semibold mt-2.5">
          Passo {step} de 3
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
                  inputMode="numeric"
                  maxLength={15}
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneBR(e.target.value))}
                  placeholder="(99) 99999-9999"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">Senha</span>
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 8 caracteres"
                    className="block w-full h-[48px] pl-3.5 pr-12 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-[42px] h-[42px] rounded-lg flex items-center justify-center text-[#5F6368] hover:text-[#16181D] active:bg-[#F3F4F6] transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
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
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={18}
                  value={document}
                  onChange={(e) => setDocument(formatCpfCnpj(e.target.value))}
                  placeholder="000.000.000-00 ou CNPJ"
                  className="block w-full h-[48px] mt-1.5 px-3.5 rounded-[12px] border border-[#D5D8DF] bg-white text-[15px] text-[#16181D] outline-none focus:border-[var(--brand)]"
                />
              </label>

              <label className="block">
                <span className="text-[13px] font-semibold">WhatsApp da loja</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={15}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatPhoneBR(e.target.value))}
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
              Escolha seu plano
            </h1>

            <div className="mt-3 space-y-2.5">
              {state.plans.map((pl) => {
                const selected = plan === pl.id;
                const isRecommended = Boolean(pl.recommended || pl.id === 'profissional');
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setPlan(pl.id)}
                    className={`w-full text-left bg-white rounded-[14px] p-3.5 transition-colors ${
                      selected
                        ? 'border-2 border-[var(--brand)]'
                        : 'border border-[#E3E4E8]'
                    }`}
                  >
                    <div className="flex justify-between items-center gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <strong className="text-[16px]">{pl.name}</strong>
                        {isRecommended && (
                          <span className="px-2 py-0.5 rounded-full bg-[#FDF2F3] text-[#991B1B] text-[10.5px] font-bold">
                            Recomendado
                          </span>
                        )}
                      </div>
                      <span className="text-[14px] font-bold tabular-nums shrink-0">
                        {formatBRLCents(pl.monthlyPrice)}/mês
                      </span>
                    </div>
                    <p className="text-[12.5px] text-[#4B5563] mt-1 leading-relaxed">
                      {pl.benefits.slice(0, 4).join(' · ')}.
                    </p>
                  </button>
                );
              })}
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
          {step === 3 ? 'Enviar para análise' : 'Continuar'}
        </button>
      </div>
    </MobileShell>
  );
}
