import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Shield,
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
import { KoraLogo, MobileShell } from './BrandUI';

export type AuthPortalHint = 'geral' | 'cliente' | 'loja' | 'mestre';

interface AuthScreenProps {
  portalHint?: AuthPortalHint;
  activeOtherRoleLabel?: string | null;
  onBackToActiveRole?: () => void;
  onStartStoreRegistration: () => void;
  onNavigatePortal?: (path: string) => void;
  onChangeCity?: () => void;
  onContinueAsGuest?: () => void;
}

export function AuthScreen({
  portalHint = 'geral',
  activeOtherRoleLabel = null,
  onBackToActiveRole,
  onStartStoreRegistration,
  onNavigatePortal,
  onChangeCity,
  onContinueAsGuest,
}: AuthScreenProps) {
  const {
    state,
    selectedCity,
    login,
    completeMasterAdminLogin,
    registerClient,
    requestPasswordReset,
    enterGuestMode,
  } = useKora();

  const [view, setView] = useState<'login' | 'signup' | 'reset'>('login');

  // Campos
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(
    portalHint === 'mestre'
      ? 'kaciomt@gmail.com'
      : portalHint === 'loja'
      ? 'lojista@zunet.com.br'
      : ''
  );
  const [password, setPassword] = useState(
    portalHint === 'loja' ? '12345678' : ''
  );
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('');
  const [masterAuthStatus, setMasterAuthStatus] = useState<MasterAuthStatus | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Erros por campo + erro geral
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Redefinição de senha
  const [resetEmail, setResetEmail] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  // Exemplos recolhíveis
  const [showDemoAccounts, setShowDemoAccounts] = useState(
    portalHint === 'mestre' || portalHint === 'loja'
  );

  const isMestrePortal = portalHint === 'mestre';
  const isLojaPortal = portalHint === 'loja';
  const isClientEntry = !isMestrePortal && !isLojaPortal;

  const authorizedMasterEmails = masterAuthStatus?.authorizedEmails?.length
    ? masterAuthStatus.authorizedEmails.map((e) => e.toLowerCase())
    : ['kaciomt@gmail.com', 'admin@zunet.com.br'];
  const primaryMasterEmail = authorizedMasterEmails[0] ?? 'kaciomt@gmail.com';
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
            err instanceof Error ? err.message : 'Credenciais MASTER ADMIN inválidas.'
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
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      setNameError('Informe seu nome completo.');
      hasError = true;
    }

    if (!trimmedEmail) {
      setEmailError('Informe seu e-mail.');
      hasError = true;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailError('Digite um e-mail válido.');
      hasError = true;
    }

    if (!trimmedPhone || trimmedPhone.replace(/\D/g, '').length < 10) {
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
      email: trimmedEmail,
      phone: trimmedPhone,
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

  const quickLogin = (demoEmail: string, targetPath: string) => {
    clearErrors();
    setEmail(demoEmail);
    setPassword('12345678');
    const res = login(demoEmail, '12345678');
    if (!res.ok) {
      setFormError(res.error ?? 'Não foi possível entrar nesta conta.');
      return;
    }
    if (onNavigatePortal) {
      onNavigatePortal(targetPath);
    }
  };

  const handleGuestClick = () => {
    enterGuestMode();
    if (onContinueAsGuest) {
      onContinueAsGuest();
    } else if (onNavigatePortal) {
      onNavigatePortal('/');
    }
  };

  const cityLabel = selectedCity
    ? `${selectedCity.name} - ${selectedCity.uf}`
    : 'Balsas - MA';

  return (
    <MobileShell>
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-[#FAFAFB]">
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pt-5 pb-8">
          {/* Topo com logo pequeno e cidade escolhida */}
          <div className="flex items-center justify-between min-h-[44px]">
            <KoraLogo
              size="sm"
              suffix={
                isMestrePortal ? 'mestre' : isLojaPortal ? 'loja' : undefined
              }
            />
            {isClientEntry && onChangeCity ? (
              <button
                type="button"
                onClick={onChangeCity}
                className="h-[44px] px-3 rounded-[22px] border border-[#E3E4E8] bg-white flex items-center gap-1.5 text-[13px] font-semibold text-[#16181D]"
              >
                <MapPin size={14} className="text-[var(--brand)] shrink-0" />
                <span>{cityLabel}</span>
              </button>
            ) : (
              <span className="text-[12px] font-semibold text-[#5F6368]">
                {cityLabel}
              </span>
            )}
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
                100% gratuito para clientes, sem mensalidade ou taxa de cadastro. Busque lojas, peça orçamentos e fale direto com assistências.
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
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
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
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPasswordError(null);
                      }}
                      placeholder="Mínimo de 8 caracteres"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        passwordError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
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
                      type="password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setPasswordError(null);
                        setFormError(null);
                      }}
                      placeholder="Digite sua senha"
                      className={`w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border bg-white text-[15px] text-[#16181D] outline-none ${
                        passwordError
                          ? 'border-[#C42A44]'
                          : 'border-[#D5D8DF] focus:border-[var(--brand)]'
                      }`}
                    />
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
                          type="password"
                          value={confirmMasterPassword}
                          onChange={(e) => {
                            setConfirmMasterPassword(e.target.value);
                            setPasswordError(null);
                            setFormError(null);
                          }}
                          placeholder="Repita a senha escolhida"
                          className="w-full h-[48px] pl-10 pr-3.5 rounded-[12px] border border-[#D5D8DF] focus:border-[var(--brand)] bg-white text-[15px] text-[#16181D] outline-none"
                        />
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

              {/* Contas de exemplo claramente marcadas */}
              <div className="mt-4 shrink-0 bg-white border border-[#E3E4E8] rounded-[14px] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDemoAccounts((v) => !v)}
                  className="w-full min-h-[46px] px-3.5 flex items-center justify-between text-left"
                >
                  <span className="text-[12px] font-bold text-[#5F6368]">
                    Contas de exemplo (senha: 12345678)
                  </span>
                  <ChevronDown
                    size={16}
                    className={`text-[#5F6368] transition-transform ${
                      showDemoAccounts ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showDemoAccounts && (
                  <div className="px-3 pb-3 space-y-2 border-t border-[#E4E4E7] pt-2.5">
                    <button
                      type="button"
                      onClick={() => quickLogin('cliente@zunet.com.br', '/')}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                        isClientEntry
                          ? 'border-[#09090B] bg-[#09090B] text-[#FFFFFF]'
                          : 'border-[#E4E4E7] bg-[#F8F8F9] text-[#09090B]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold truncate">
                          Cliente · Mariana Costa (exemplo)
                        </div>
                        <div
                          className={`text-[12px] truncate ${
                            isClientEntry ? 'text-[#FFFFFF]/75' : 'text-[#52525B]'
                          }`}
                        >
                          cliente@zunet.com.br
                        </div>
                      </div>
                      <ArrowRight size={16} className="shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => quickLogin('lojista@zunet.com.br', '/loja')}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                        isLojaPortal
                          ? 'border-[#09090B] bg-[#09090B] text-[#FFFFFF]'
                          : 'border-[#E4E4E7] bg-[#F8F8F9] text-[#09090B]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-bold truncate">
                          Lojista · ZUNET Centro (/loja)
                        </div>
                        <div
                          className={`text-[12px] truncate ${
                            isLojaPortal ? 'text-[#FFFFFF]/75' : 'text-[#52525B]'
                          }`}
                        >
                          lojista@zunet.com.br
                        </div>
                      </div>
                      <ArrowRight size={16} className="shrink-0" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clearErrors();
                        setEmail(primaryMasterEmail);
                        setPassword('');
                        setConfirmMasterPassword('');
                        const input = document.getElementById('login-password');
                        if (input instanceof HTMLInputElement) input.focus();
                      }}
                      className={`w-full min-h-[46px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors ${
                        isMestrePortal
                          ? 'border-[#09090B] bg-[#09090B] text-[#FFFFFF]'
                          : 'border-[#E4E4E7] bg-[#F8F8F9] text-[#09090B]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Shield
                          size={16}
                          className={
                            isMestrePortal ? 'text-[#FDF2F3]' : 'text-[#A62632]'
                          }
                        />
                        <div className="min-w-0">
                          <div className="text-[13px] font-bold truncate">
                            Admin mestre (/mestre · /admin)
                          </div>
                          <div
                            className={`text-[12px] truncate ${
                              isMestrePortal ? 'text-[#FFFFFF]/75' : 'text-[#52525B]'
                            }`}
                          >
                            {primaryMasterEmail} · senha do servidor
                          </div>
                        </div>
                      </div>
                      <ArrowRight size={16} className="shrink-0" />
                    </button>
                  </div>
                )}
              </div>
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
