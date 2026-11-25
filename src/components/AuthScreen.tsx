import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Store as StoreIcon,
  User,
} from 'lucide-react';
import { useKora } from '../context/KoraContext';
import {
  ApiError,
  fetchMasterAuthStatus,
  loginMasterAdmin,
  MasterAuthStatus,
  setupMasterAdminPassword,
} from '../services/bannersApi';
import { formatCpf, formatPhone, isValidCpfDigits } from '../utils/format';
import { KoraLogo, MobileShell } from './BrandUI';

export type AuthPortalHint = 'geral' | 'cliente' | 'loja' | 'mestre';

interface AuthScreenProps {
  portalHint?: AuthPortalHint;
  initialView?: 'login' | 'signup';
  activeOtherRoleLabel?: string | null;
  onBackToActiveRole?: () => void;
  onStartStoreRegistration: () => void;
  onNavigatePortal?: (path: string) => void;
  onChangeCity?: () => void;
  onContinueAsGuest?: () => void;
}

export function AuthScreen({
  portalHint = 'geral',
  initialView = 'login',
  activeOtherRoleLabel = null,
  onBackToActiveRole,
  onStartStoreRegistration,
  onNavigatePortal,
  onChangeCity,
  onContinueAsGuest,
}: AuthScreenProps) {
  const {
    state,
    currentUser,
    selectedCity,
    login,
    loginWithGoogle,
    completeMasterAdminLogin,
    registerClient,
    requestPasswordReset,
    enterGuestMode,
  } = useKora();

  const [view, setView] = useState<'login' | 'signup' | 'reset'>(initialView);

  // Campos
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(
    portalHint === 'mestre' ? 'kaciomt@gmail.com' : ''
  );
  const [password, setPassword] = useState('');
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showConfirmMasterPassword, setShowConfirmMasterPassword] = useState(false);
  const [masterAuthStatus, setMasterAuthStatus] = useState<MasterAuthStatus | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Erros por campo + erro geral
  const [nameError, setNameError] = useState<string | null>(null);
  const [cpfError, setCpfError] = useState<string | null>(null);
  const [neighborhoodError, setNeighborhoodError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Redefinição de senha
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const isMestrePortal = portalHint === 'mestre';
  const isLojaPortal = portalHint === 'loja';
  const isClientEntry = !isMestrePortal && !isLojaPortal;

  const authorizedMasterEmails = masterAuthStatus?.authorizedEmails?.length
    ? masterAuthStatus.authorizedEmails.map((e) => e.toLowerCase())
    : ['kaciomt@gmail.com', 'admin@zunet.com.br'];
  const normalizedEmailInput = email.trim().toLowerCase();
  const isAuthorizedMasterInput = authorizedMasterEmails.includes(normalizedEmailInput);
  const isEnteringMasterAccount = isMestrePortal || isAuthorizedMasterInput;
  const isMasterFirstSetup = Boolean(
    isEnteringMasterAccount && isAuthorizedMasterInput && masterAuthStatus?.setupRequired
  );

  useEffect(() => {
    let active = true;
    const queryEmail = isAuthorizedMasterInput ? normalizedEmailInput : undefined;
    void fetchMasterAuthStatus(queryEmail)
      .then((status) => {
        if (active) setMasterAuthStatus(status);
      })
      .catch(() => {
        // Keep defaults if status check is unavailable
      });
    return () => {
      active = false;
    };
  }, [isAuthorizedMasterInput, normalizedEmailInput]);

  const clearErrors = () => {
    setNameError(null);
    setCpfError(null);
    setNeighborhoodError(null);
    setPhoneError(null);
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    let hasError = false;
    const trimmedEmail = email.trim();
    const normalized = trimmedEmail.toLowerCase();

    if (!trimmedEmail) {
      setEmailError('Informe seu e-mail.');
      hasError = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError('Digite um e-mail válido.');
      hasError = true;
    }

    if (!password) {
      setPasswordError('Informe sua senha.');
      hasError = true;
    } else if (password.length < 8) {
      setPasswordError('A senha deve ter pelo menos 8 caracteres.');
      hasError = true;
    }

    if (hasError) return;

    // Autenticação principal unificada do MASTER ADMIN direto no servidor
    if (isMestrePortal || authorizedMasterEmails.includes(normalized)) {
      if (!authorizedMasterEmails.includes(normalized)) {
        setFormError('Esta conta não tem permissão de Admin mestre.');
        return;
      }

      if (masterAuthStatus?.setupRequired && masterAuthStatus.email === normalized) {
        if (password !== confirmMasterPassword) {
          setPasswordError('As senhas digitadas não coincidem.');
          return;
        }
        setSubmitting(true);
        try {
          const res = await setupMasterAdminPassword(password, normalized);
          completeMasterAdminLogin(res.token, res.email);
          setMasterAuthStatus({
            setupRequired: false,
            email: res.email,
            authorizedEmails: authorizedMasterEmails,
            source: 'db',
          });
          setPassword('');
          setConfirmMasterPassword('');
          if (onNavigatePortal) onNavigatePortal('/mestre');
        } catch (err) {
          setFormError(
            err instanceof Error
              ? err.message
              : 'Não foi possível configurar a senha MASTER ADMIN.'
          );
        } finally {
          setSubmitting(false);
        }
        return;
      }

      setSubmitting(true);
      try {
        const res = await loginMasterAdmin(normalized, password);
        completeMasterAdminLogin(res.token, res.email);
        setPassword('');
        if (onNavigatePortal) onNavigatePortal('/mestre');
      } catch (err) {
        if (err instanceof ApiError && err.setupRequired) {
          const refreshed = await fetchMasterAuthStatus(normalized).catch(() => null);
          if (refreshed) setMasterAuthStatus(refreshed);
          setFormError(
            'Primeiro acesso MASTER ADMIN: confirme a senha escolhida abaixo para ativar sua conta.'
          );
        } else {
          setFormError(
            err instanceof Error ? err.message : 'Senha incorreta.'
          );
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const matched = state.users.find(
      (u) => u.email.toLowerCase() === normalized && u.password === password
    );

    if (!matched) {
      const emailExists = state.users.some(
        (u) => u.email.toLowerCase() === normalized
      );
      if (!emailExists) {
        setEmailError('Não encontramos uma conta com este e-mail.');
      } else {
        setPasswordError('Senha incorreta. Tente novamente ou redefina sua senha.');
      }
      return;
    }

    if (isLojaPortal && matched.role !== 'lojista') {
      setFormError('Esta conta não pertence a um lojista.');
      return;
    }

    const res = login(trimmedEmail, password);
    if (!res.ok) {
      setFormError(res.error ?? 'Não foi possível entrar.');
      return;
    }

    if (onNavigatePortal) {
      if (matched.role === 'lojista') onNavigatePortal('/loja');
      else onNavigatePortal('/');
    }
  };

  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    clearErrors();

    let hasError = false;
    const trimmedName = name.trim();
    const formattedCpf = formatCpf(cpf);
    const trimmedNeighborhood = neighborhood.trim();
    const trimmedEmail = email.trim();
    const formattedPhone = formatPhone(phone);

    if (!trimmedName) {
      setNameError('Informe seu nome completo.');
      hasError = true;
    }

    if (!isValidCpfDigits(formattedCpf)) {
      setCpfError('Informe um CPF válido com 11 dígitos.');
      hasError = true;
    }

    if (!trimmedNeighborhood) {
      setNeighborhoodError('Informe o seu bairro.');
      hasError = true;
    }

    if (!trimmedEmail) {
      setEmailError('Informe seu e-mail.');
      hasError = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError('Digite um e-mail válido.');
      hasError = true;
    }

    if (!formattedPhone || formattedPhone.replace(/\D/g, '').length < 10) {
      setPhoneError('Informe um celular válido com DDD.');
      hasError = true;
    }

    if (!password) {
      setPasswordError('Crie uma senha de acesso.');
      hasError = true;
    } else if (password.length < 8) {
      setPasswordError('A senha deve ter no mínimo 8 caracteres.');
      hasError = true;
    }

    if (hasError) return;

    const res = registerClient({
      name: trimmedName,
      cpf: formattedCpf,
      neighborhood: trimmedNeighborhood,
      email: trimmedEmail,
      phone: formattedPhone,
      password,
    });

    if (!res.ok) {
      setEmailError(res.error ?? 'Não foi possível criar a conta.');
      return;
    }

    if (onNavigatePortal) onNavigatePortal('/');
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);

    const target = resetEmail.trim();
    if (!target || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setResetError('Digite um e-mail válido para receber as instruções.');
      return;
    }

    const res = requestPasswordReset(target);
    if (!res.ok) {
      setResetError(res.error ?? 'Não foi possível enviar o link.');
      return;
    }

    setResetSuccess(
      `Enviamos as instruções de redefinição para ${target}. Verifique sua caixa de entrada.`
    );
  };


  const handleGuestClick = () => {
    enterGuestMode();
    if (onContinueAsGuest) {
      onContinueAsGuest();
    } else if (onNavigatePortal) {
      onNavigatePortal('/');
    }
  };

  const handleGoHome = () => {
    if (currentUser?.role === 'cliente') {
      if (onContinueAsGuest) {
        onContinueAsGuest();
      } else if (onNavigatePortal) {
        onNavigatePortal('/');
      }
      return;
    }
    handleGuestClick();
  };

  const handleGoogleLogin = async () => {
    clearErrors();
    setSubmitting(true);
    try {
      const res = await loginWithGoogle();
      if (!res.ok) {
        if (res.error) setFormError(res.error);
        return;
      }
      if (onNavigatePortal) {
        onNavigatePortal('/');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const cityLabel = selectedCity
    ? `${selectedCity.name} - ${selectedCity.uf}`
    : 'Balsas - MA';

  return (
    <MobileShell bgClassName="bg-white">
      <div className="flex-1 min-h-dvh flex flex-col overflow-hidden bg-white pt-[env(safe-area-inset-top)]">
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-4 pb-8">
          {/* Topo com logo pequeno, cidade escolhida e botão Início */}
          <div className="flex items-center justify-between gap-2 min-h-[44px]">
            <KoraLogo
              size="sm"
              suffix={
                isMestrePortal ? 'mestre' : isLojaPortal ? 'loja' : undefined
              }
            />
            <div className="flex items-center gap-1.5 shrink-0">
              {isClientEntry && onChangeCity ? (
                <button
                  type="button"
                  onClick={onChangeCity}
                  className="h-[40px] px-3 rounded-full border border-[#E3E4E8] bg-white hover:bg-[#F8F8F9] flex items-center gap-1.5 text-[12.5px] font-semibold text-[#16181D] transition-colors"
                >
                  <MapPin size={14} className="text-[var(--brand)] shrink-0" />
                  <span>{cityLabel}</span>
                </button>
              ) : (
                <span className="text-[12px] font-semibold text-[#5F6368] px-1">
                  {cityLabel}
                </span>
              )}
              <button
                type="button"
                onClick={handleGoHome}
                aria-label="Ir para o início do app"
                className="h-[40px] px-3 rounded-full border border-[#E3E4E8] bg-white hover:bg-[#F8F8F9] flex items-center gap-1.5 text-[12.5px] font-semibold text-[#16181D] transition-colors shrink-0"
              >
                <Home size={14} className="text-[var(--brand)] shrink-0" />
                <span>Início</span>
              </button>
            </div>
          </div>

          {activeOtherRoleLabel && onBackToActiveRole && (
            <button
              type="button"
              onClick={onBackToActiveRole}
              className="mt-3 h-[44px] px-3 rounded-[12px] border border-[#E3E4E8] bg-white text-[13px] font-semibold text-[#16181D] inline-flex items-center gap-2"
            >
              <ArrowLeft size={16} />
              <span>Voltar para {activeOtherRoleLabel}</span>
            </button>
          )}

          {/* ===================== MODO: ESQUECI MINHA SENHA ===================== */}
          {view === 'reset' && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setView('login');
                  setResetError(null);
                  setResetSuccess(null);
                }}
                className="h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-[14px] font-semibold text-[#5F6368]"
              >
                <ArrowLeft size={18} />
                <span>Voltar para entrar</span>
              </button>

              <h1 className="text-[24px] font-extrabold tracking-[-0.6px] text-[#16181D] mt-2 leading-tight">
                Redefinir senha
              </h1>
              <p className="text-[14px] text-[#5F6368] mt-1 leading-relaxed">
                Informe o e-mail da sua conta para enviarmos o link de redefinição.
              </p>

              <form onSubmit={handleResetSubmit} className="mt-5 space-y-3" noValidate>
                <div className="block">
                  <label
                    htmlFor="reset-email"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    E-mail
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="reset-email"
                      type="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        setResetError(null);
                      }}
                      placeholder="voce@email.com"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        resetError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {resetError && (
                    <p className="mt-1.5 text-[12px] font-medium text-[#A8203A]">
                      {resetError}
                    </p>
                  )}
                </div>

                {resetSuccess && (
                  <div className="rounded-xl bg-[#FDF2F3] border border-[#A62632]/25 px-3.5 py-3 text-[13px] font-medium text-[#A62632] leading-relaxed">
                    {resetSuccess}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold transition-colors"
                >
                  Enviar link de redefinição
                </button>
              </form>
            </div>
          )}

          {/* ===================== MODO: CRIAR CONTA ===================== */}
          {view === 'signup' && (
            <div className="mt-3">
              <button
                type="button"
                onClick={() => {
                  clearErrors();
                  setView('login');
                }}
                className="h-[44px] -ml-2 px-2 flex items-center gap-1.5 text-[14px] font-semibold text-[#5F6368]"
              >
                <ArrowLeft size={18} />
                <span>Voltar para entrar</span>
              </button>

              <h1 className="text-[24px] font-extrabold tracking-[-0.6px] text-[#16181D] mt-1 leading-tight">
                Criar conta gratuita
              </h1>
              <p className="text-[14px] text-[#4B5563] mt-1 leading-relaxed">
                Cadastro automático para clientes em {cityLabel}, sem aprovação manual, mesmo com 0 lojas cadastradas.
              </p>

              <form onSubmit={handleSignupSubmit} className="mt-4 space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="signup-name"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    Nome
                  </label>
                  <div className="relative mt-1.5">
                    <User
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="signup-name"
                      type="text"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setNameError(null);
                      }}
                      placeholder="Seu nome completo"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        nameError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {nameError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {nameError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    E-mail
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="signup-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailError(null);
                      }}
                      placeholder="voce@email.com"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        emailError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {emailError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {emailError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-cpf"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    CPF
                  </label>
                  <div className="relative mt-1.5">
                    <CreditCard
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="signup-cpf"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={14}
                      value={cpf}
                      onChange={(e) => {
                        setCpf(formatCpf(e.target.value));
                        setCpfError(null);
                      }}
                      placeholder="000.000.000-00"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        cpfError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {cpfError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {cpfError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-neighborhood"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    Bairro
                  </label>
                  <div className="relative mt-1.5">
                    <MapPin
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="signup-neighborhood"
                      type="text"
                      required
                      autoComplete="off"
                      autoCorrect="off"
                      spellCheck={false}
                      value={neighborhood}
                      onChange={(e) => {
                        setNeighborhood(e.target.value);
                        setNeighborhoodError(null);
                      }}
                      placeholder="Digite o seu bairro"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        neighborhoodError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {neighborhoodError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {neighborhoodError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-phone"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    Celular
                  </label>
                  <div className="relative mt-1.5">
                    <Phone
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="signup-phone"
                      type="tel"
                      inputMode="numeric"
                      maxLength={15}
                      value={phone}
                      onChange={(e) => {
                        setPhone(formatPhone(e.target.value));
                        setPhoneError(null);
                      }}
                      placeholder="(99) 99999-9999"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        phoneError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {phoneError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {phoneError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    Senha
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="signup-password"
                      type={showSignupPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPasswordError(null);
                      }}
                      placeholder="Mínimo de 8 caracteres"
                      className={`w-full h-[48px] pl-10 pr-12 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        passwordError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPassword((prev) => !prev)}
                      aria-label={showSignupPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-pressed={showSignupPassword}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-[42px] h-[42px] rounded-lg flex items-center justify-center text-[#5F6368] hover:text-[#16181D] active:bg-[#F3F4F6] transition-colors"
                    >
                      {showSignupPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {passwordError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {passwordError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-[16px] font-bold transition-colors mt-1"
                >
                  Criar conta gratuita
                </button>
              </form>
            </div>
          )}

          {/* ===================== MODO: ENTRAR ===================== */}
          {view === 'login' && (
            <>
              <h1 className="text-[24px] font-extrabold tracking-[-0.6px] text-[#16181D] mt-4 leading-tight">
                {isMestrePortal
                  ? 'Acesso Admin mestre'
                  : isLojaPortal
                  ? 'Acesso Painel da loja'
                  : 'Entre ou crie sua conta'}
              </h1>
              <p className="text-[14px] text-[#4B5563] mt-1 leading-relaxed">
                {isMestrePortal
                  ? 'Entre com e-mail e senha de administrador mestre para gerenciar lojas, aprovações e cobranças.'
                  : isLojaPortal
                  ? 'Entre com e-mail e senha da sua loja para gerenciar pedidos e catálogo.'
                  : 'Acesso 100% gratuito para clientes, sem mensalidade ou taxas. Busque lojas, peça orçamentos e acompanhe reparos.'}
              </p>

              <form onSubmit={handleLoginSubmit} className="mt-5 space-y-3" noValidate>
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    E-mail
                  </label>
                  <div className="relative mt-1.5">
                    <Mail
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setEmailError(null);
                        setFormError(null);
                      }}
                      placeholder="voce@email.com"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        emailError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                  </div>
                  {emailError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {emailError}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-[13px] font-semibold text-[#16181D]"
                  >
                    Senha
                  </label>
                  <div className="relative mt-1.5">
                    <Lock
                      size={18}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                    />
                    <input
                      id="login-password"
                      type={showLoginPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPasswordError(null);
                        setFormError(null);
                      }}
                      placeholder="Digite sua senha"
                      className={`w-full h-[48px] pl-10 pr-12 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        passwordError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword((prev) => !prev)}
                      aria-label={showLoginPassword ? 'Ocultar senha' : 'Mostrar senha'}
                      aria-pressed={showLoginPassword}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-[42px] h-[42px] rounded-lg flex items-center justify-center text-[#5F6368] hover:text-[#16181D] active:bg-[#F3F4F6] transition-colors"
                    >
                      {showLoginPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {passwordError && (
                    <p className="mt-1 text-[12px] font-medium text-[#A8203A]">
                      {passwordError}
                    </p>
                  )}
                </div>

                {isMasterFirstSetup && (
                  <div className="space-y-3">
                    <div className="rounded-[12px] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[12.5px] font-medium text-[#991B1B] leading-relaxed">
                      Primeiro acesso MASTER ADMIN: defina sua senha de administrador (mín. 8 caracteres) para liberar acesso direto a todos os módulos, incluindo Banners e Rodízio de Lojas.
                    </div>
                    <div>
                      <label
                        htmlFor="login-confirm-master-password"
                        className="block text-[13px] font-semibold text-[#16181D]"
                      >
                        Confirmar senha MASTER ADMIN
                      </label>
                      <div className="relative mt-1.5">
                        <Lock
                          size={18}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5F6368]"
                        />
                        <input
                          id="login-confirm-master-password"
                          type={showConfirmMasterPassword ? 'text' : 'password'}
                          value={confirmMasterPassword}
                          onChange={(e) => {
                            setConfirmMasterPassword(e.target.value);
                            setPasswordError(null);
                            setFormError(null);
                          }}
                          placeholder="Repita a senha escolhida"
                          className="w-full h-[48px] pl-10 pr-12 rounded-[12px] border border-[#D5D8DF] focus:border-[var(--brand)] bg-white text-[15px] text-[#16181D] outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmMasterPassword((prev) => !prev)}
                          aria-label={showConfirmMasterPassword ? 'Ocultar senha' : 'Mostrar senha'}
                          aria-pressed={showConfirmMasterPassword}
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-[42px] h-[42px] rounded-lg flex items-center justify-center text-[#5F6368] hover:text-[#16181D] active:bg-[#F3F4F6] transition-colors"
                        >
                          {showConfirmMasterPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end -mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setResetEmail(email);
                      setResetError(null);
                      setResetSuccess(null);
                      setView('reset');
                    }}
                    className="min-h-[44px] px-1 text-[13px] font-semibold text-[var(--brand)] hover:underline"
                  >
                    Esqueci minha senha
                  </button>
                </div>

                {formError && (
                  <div className="rounded-[12px] bg-[#FDECEF] border border-[#F5C2CB] px-3.5 py-2.5 text-[13px] font-medium text-[#A8203A]">
                    {formError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-[52px] rounded-[14px] bg-[var(--brand)] hover:bg-[var(--brand-hover)] disabled:opacity-60 text-white text-[16px] font-bold transition-colors inline-flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 size={18} className="animate-spin" />}
                  <span>
                    {isMasterFirstSetup
                      ? 'Definir senha e entrar no Admin mestre'
                      : isMestrePortal
                      ? 'Entrar no Admin mestre'
                      : isLojaPortal
                      ? 'Entrar no Painel da loja'
                      : 'Entrar'}
                  </span>
                </button>
              </form>

              {isClientEntry && (
                <>
                  {/* Separador "ou" */}
                  <div className="flex items-center gap-3 my-4">
                    <div className="flex-1 h-px bg-[#E3E4E8]" />
                    <span className="text-[12px] font-semibold text-[#5F6368]">
                      ou
                    </span>
                    <div className="flex-1 h-px bg-[#E3E4E8]" />
                  </div>

                  {/* Login com Google (Firebase Auth) */}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleGoogleLogin}
                    className="w-full h-[50px] mb-2.5 rounded-[14px] border border-[#D5D8DF] bg-white hover:bg-[#F8F8F9] disabled:opacity-60 text-[#16181D] text-[15px] font-bold transition-colors flex items-center justify-center gap-2.5"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                      />
                    </svg>
                    <span>Continuar com Google</span>
                  </button>

                  {/* Botão secundário Criar conta */}
                  <button
                    type="button"
                    onClick={() => {
                      clearErrors();
                      setView('signup');
                    }}
                    className="w-full h-[50px] rounded-[14px] border border-[#D5D8DF] bg-white hover:bg-[#FAFAFB] text-[#16181D] text-[15px] font-bold transition-colors"
                  >
                    Criar conta
                  </button>

                  {/* Botão de texto Continuar sem conta */}
                  <button
                    type="button"
                    onClick={handleGuestClick}
                    className="w-full min-h-[46px] mt-1.5 text-[14px] font-semibold text-[#5F6368] hover:text-[#16181D] transition-colors"
                  >
                    Continuar sem conta
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {/* Rodapé fixo: Tem uma loja? Quero vender na ZUNET */}
        <div className="shrink-0 w-full px-4 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-[#FFFFFF] border-t border-[#E4E4E7] flex items-center justify-center">
          <button
            type="button"
            onClick={onStartStoreRegistration}
            className="min-h-[44px] px-3 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-[#52525B] hover:text-[#09090B]"
          >
            <StoreIcon size={16} className="text-[#A62632] shrink-0" />
            <span>
              Tem uma loja?{' '}
              <strong className="text-[#A62632] font-bold">
                Quero vender na ZUNET
              </strong>
            </span>
          </button>
        </div>
      </div>
    </MobileShell>
  );
}
