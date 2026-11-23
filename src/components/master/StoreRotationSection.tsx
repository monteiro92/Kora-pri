import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Loader2,
  Lock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Store as StoreIcon,
} from 'lucide-react';
import {
  AdminRotationPayload,
  RotationStoreRecord,
  Store,
  StorePlanStatus,
} from '../../types';
import {
  ApiError,
  fetchMasterAuthStatus,
  loginMasterAdmin,
  MasterAuthStatus,
  setupMasterAdminPassword,
} from '../../services/bannersApi';
import {
  fetchAdminStoreRotation,
  resetAdminRotationImpressions,
  syncAdminRotationStores,
  updateAdminRotationSettings,
  updateAdminRotationStore,
} from '../../services/rotationApi';
import { getPlanLabel } from '../../utils/format';

interface StoreRotationSectionProps {
  currentUserRole?: string;
  currentUserEmail?: string;
  masterToken: string | null;
  onMasterTokenChange: (token: string | null) => void;
  appStores: Store[];
  onPublicRotationChanged: () => Promise<void> | void;
}

type TableFilter = 'todas' | 'premium' | 'free' | 'ineligible';

const INTERVAL_PRESETS = [10, 15, 30, 60] as const;

export function StoreRotationSection({
  currentUserRole,
  currentUserEmail,
  masterToken,
  onMasterTokenChange,
  appStores,
  onPublicRotationChanged,
}: StoreRotationSectionProps) {
  const [authStatus, setAuthStatus] = useState<MasterAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [authPasswordConfirm, setAuthPasswordConfirm] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [data, setData] = useState<AdminRotationPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyStoreId, setBusyStoreId] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form de configurações
  const [premiumEnabled, setPremiumEnabled] = useState(true);
  const [freeEnabled, setFreeEnabled] = useState(true);
  const [intervalInput, setIntervalInput] = useState('15');
  const [filterTab, setFilterTab] = useState<TableFilter>('todas');

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  const applyPayload = useCallback((payload: AdminRotationPayload) => {
    setData(payload);
    setPremiumEnabled(payload.settings.premiumEnabled);
    setFreeEnabled(payload.settings.freeEnabled);
    setIntervalInput(String(payload.settings.intervalSeconds));
  }, []);

  const loadAuthStatus = useCallback(async () => {
    try {
      const status = await fetchMasterAuthStatus();
      setAuthStatus(status);
    } catch {
      setAuthStatus({
        setupRequired: false,
        email: 'admin@zunet.com.br',
        source: 'unconfigured',
      });
    }
  }, []);

  const loadRotationData = useCallback(
    async (token: string, shouldSyncStores = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = shouldSyncStores
          ? await syncAdminRotationStores(token, appStores)
          : await fetchAdminStoreRotation(token);
        applyPayload(res);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          onMasterTokenChange(null);
          setAuthError('Sessão MASTER ADMIN expirada. Autentique-se novamente.');
        } else {
          setError(
            err instanceof Error
              ? err.message
              : 'Erro ao carregar configurações de rodízio.'
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [appStores, applyPayload, onMasterTokenChange]
  );

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (masterToken && currentUserRole === 'admin') {
      void loadRotationData(masterToken, true);
    }
  }, [masterToken, currentUserRole, loadRotationData]);

  const filteredStores = useMemo(() => {
    const list = data?.stores ?? [];
    if (filterTab === 'todas') return list;
    return list.filter((s) => s.category === filterTab);
  }, [data?.stores, filterTab]);

  const storeById = useMemo(() => {
    const map = new Map<string, RotationStoreRecord>();
    for (const st of data?.stores ?? []) {
      map.set(st.id, st);
    }
    return map;
  }, [data?.stores]);

  // Controle extra de acesso no frontend (além da validação obrigatória no backend)
  if (currentUserRole !== 'admin') {
    return (
      <div className="bg-white border border-[#E3E4E8] rounded-2xl p-6 text-center max-w-[520px]">
        <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#991B1B] mx-auto flex items-center justify-center">
          <Lock size={22} />
        </div>
        <h2 className="text-[18px] font-extrabold text-[#111827] mt-3">
          Acesso restrito ao MASTER ADMIN
        </h2>
        <p className="text-[13.5px] text-[#4B5563] mt-1">
          Somente administradores autenticados com permissão MASTER ADMIN podem configurar
          o rodízio de lojas da página inicial.
        </p>
      </div>
    );
  }

  const handleMasterAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authStatus?.setupRequired) {
      if (authPassword.length < 8) {
        setAuthError('Defina uma senha com pelo menos 8 caracteres.');
        return;
      }
      if (authPassword !== authPasswordConfirm) {
        setAuthError('As senhas digitadas não coincidem.');
        return;
      }
      setAuthLoading(true);
      try {
        const res = await setupMasterAdminPassword(authPassword);
        onMasterTokenChange(res.token);
        setAuthPassword('');
        setAuthPasswordConfirm('');
        await loadAuthStatus();
        showTempFeedback('Senha MASTER ADMIN configurada com segurança no servidor.');
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Não foi possível configurar a senha.'
        );
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    if (!authPassword) {
      setAuthError('Informe a senha do MASTER ADMIN.');
      return;
    }

    setAuthLoading(true);
    try {
      const targetEmail = authStatus?.email || currentUserEmail || 'admin@zunet.com.br';
      const res = await loginMasterAdmin(targetEmail, authPassword);
      onMasterTokenChange(res.token);
      setAuthPassword('');
    } catch (err) {
      if (err instanceof ApiError && err.setupRequired) {
        await loadAuthStatus();
      }
      setAuthError(err instanceof Error ? err.message : 'Credenciais inválidas.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterToken) return;
    setError(null);

    const parsedInterval = Number.parseInt(intervalInput, 10);
    if (!Number.isInteger(parsedInterval) || parsedInterval < 5 || parsedInterval > 3600) {
      setError('Informe um intervalo inteiro entre 5 e 3600 segundos.');
      return;
    }

    setSavingSettings(true);
    try {
      const updated = await updateAdminRotationSettings(masterToken, {
        premiumEnabled,
        freeEnabled,
        intervalSeconds: parsedInterval,
      });
      applyPayload(updated);
      await onPublicRotationChanged();
      showTempFeedback('Configurações do rodízio salvas e sincronizadas com a página inicial.');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao salvar configurações.');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleStoreSuspended = async (store: RotationStoreRecord) => {
    if (!masterToken) return;
    setBusyStoreId(store.id);
    setError(null);
    try {
      const updated = await updateAdminRotationStore(masterToken, store.id, {
        rotationSuspended: !store.rotationSuspended,
      });
      applyPayload(updated);
      await onPublicRotationChanged();
      showTempFeedback(
        !store.rotationSuspended
          ? `${store.name} foi suspensa do rodízio.`
          : `${store.name} foi reativada no rodízio.`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar loja.');
      }
    } finally {
      setBusyStoreId(null);
    }
  };

  const handleChangePlanStatus = async (
    store: RotationStoreRecord,
    nextStatus: StorePlanStatus
  ) => {
    if (!masterToken) return;
    setBusyStoreId(store.id);
    setError(null);
    try {
      const updated = await updateAdminRotationStore(masterToken, store.id, {
        planStatus: nextStatus,
      });
      applyPayload(updated);
      await onPublicRotationChanged();
      showTempFeedback(
        `Situação do plano de ${store.name} atualizada para "${nextStatus}".`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar situação do plano.');
      }
    } finally {
      setBusyStoreId(null);
    }
  };

  const handleResetImpressions = async () => {
    if (!masterToken) return;
    setResetting(true);
    setError(null);
    try {
      const updated = await resetAdminRotationImpressions(masterToken);
      applyPayload(updated);
      setConfirmReset(false);
      await onPublicRotationChanged();
      showTempFeedback('Contadores de impressões zerados com sucesso.');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao zerar impressões.');
      }
    } finally {
      setResetting(false);
    }
  };

  // Gate de autenticação MASTER ADMIN (compartilhado com Gerenciar Banners)
  if (!masterToken) {
    const isSetup = Boolean(authStatus?.setupRequired);
    return (
      <div className="space-y-4 max-w-[540px]">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#16181D]">
            Rodízio de Lojas
          </h1>
          <p className="text-[13.5px] text-[#5F6368] mt-0.5">
            Controle das filas independentes de Lojas Premium e Lojas disponíveis na página inicial.
          </p>
        </div>

        <form
          onSubmit={handleMasterAuthSubmit}
          className="bg-white border border-[#E3E4E8] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(17,24,39,0.04)]"
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-[16px] font-extrabold text-[#111827]">
                {isSetup
                  ? 'Configurar senha do MASTER ADMIN'
                  : 'Verificação MASTER ADMIN no servidor'}
              </h2>
              <p className="text-[13px] text-[#4B5563] mt-0.5 leading-relaxed">
                {isSetup
                  ? 'Defina a senha administrativa inicial para proteger o gerenciamento de rodízio e banners no backend.'
                  : 'Confirme a senha MASTER ADMIN para desbloquear as configurações e métricas do rodízio.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] px-3.5 py-2.5 text-[12.5px] text-[#374151]">
            Conta administrativa:{' '}
            <strong className="text-[#111827]">
              {authStatus?.email ?? 'admin@zunet.com.br'}
            </strong>
          </div>

          <label className="block">
            <span className="text-[12.5px] font-bold text-[#374151]">
              {isSetup ? 'Nova senha MASTER ADMIN (mín. 8 caracteres)' : 'Senha MASTER ADMIN'}
            </span>
            <input
              type="password"
              required
              autoComplete={isSetup ? 'new-password' : 'current-password'}
              value={authPassword}
              onChange={(e) => {
                setAuthPassword(e.target.value);
                setAuthError(null);
              }}
              placeholder="Digite sua senha administrativa"
              className="w-full h-[44px] mt-1.5 px-3.5 rounded-xl border border-[#D1D5DB] text-[14px] text-[#111827] outline-none focus:border-[#991B1B]"
            />
          </label>

          {isSetup && (
            <label className="block">
              <span className="text-[12.5px] font-bold text-[#374151]">
                Confirmar senha MASTER ADMIN
              </span>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={authPasswordConfirm}
                onChange={(e) => {
                  setAuthPasswordConfirm(e.target.value);
                  setAuthError(null);
                }}
                placeholder="Repita a senha"
                className="w-full h-[44px] mt-1.5 px-3.5 rounded-xl border border-[#D1D5DB] text-[14px] text-[#111827] outline-none focus:border-[#991B1B]"
              />
            </label>
          )}

          {authError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[13px] font-semibold text-[#991B1B]">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full h-[46px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-60 text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            {authLoading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                <span>Verificando...</span>
              </>
            ) : (
              <>
                <Lock size={15} />
                <span>
                  {isSetup ? 'Salvar senha e acessar rodízio' : 'Autenticar MASTER ADMIN'}
                </span>
              </>
            )}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#16181D]">
            Rodízio de Lojas
          </h1>
          <p className="text-[13.5px] text-[#5F6368] mt-0.5">
            Distribuição justa e independente para Lojas Premium e Lojas disponíveis (Free) na tela inicial.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadRotationData(masterToken, true)}
            className="h-[42px] px-3.5 rounded-xl border border-[#E3E4E8] bg-white hover:bg-[#FAFAFB] text-[13px] font-bold text-[#374151] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar métricas</span>
          </button>

          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-2.5 h-[42px]">
              <span className="text-[12px] font-bold text-[#991B1B]">Zerar contadores?</span>
              <button
                type="button"
                disabled={resetting}
                onClick={() => void handleResetImpressions()}
                className="px-2.5 py-1 rounded-lg bg-[#991B1B] text-white text-[12px] font-bold"
              >
                {resetting ? '...' : 'Confirmar'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 rounded-lg text-[12px] font-semibold text-[#4B5563]"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="h-[42px] px-3.5 rounded-xl border border-[#E3E4E8] bg-white hover:bg-[#FAFAFB] text-[13px] font-semibold text-[#4B5563] inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw size={14} />
              <span>Zerar impressões</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-[13px] font-semibold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[13px] font-semibold text-[#991B1B]">
          {error}
        </div>
      )}

      {/* KPIs de participação e impressões */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
          <div className="text-[12px] text-[#5F6368] font-semibold flex items-center gap-1.5">
            <Crown size={14} className="text-[#991B1B]" />
            <span>Participantes Premium</span>
          </div>
          <div className="text-[28px] font-extrabold text-[#111827] mt-1 tabular-nums">
            {data?.summary.premiumCount ?? 0}
          </div>
          <div className="text-[11.5px] text-[#5F6368] mt-0.5">
            {data?.settings.premiumEnabled ? 'Rodízio automático ativo' : 'Ordem fixa (rodízio pausado)'}
          </div>
        </div>

        <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
          <div className="text-[12px] text-[#5F6368] font-semibold flex items-center gap-1.5">
            <StoreIcon size={14} className="text-[#374151]" />
            <span>Participantes Free</span>
          </div>
          <div className="text-[28px] font-extrabold text-[#111827] mt-1 tabular-nums">
            {data?.summary.freeCount ?? 0}
          </div>
          <div className="text-[11.5px] text-[#5F6368] mt-0.5">
            {data?.settings.freeEnabled ? 'Rodízio automático ativo' : 'Ordem fixa (rodízio pausado)'}
          </div>
        </div>

        <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
          <div className="text-[12px] text-[#5F6368] font-semibold">
            Impressões Premium
          </div>
          <div className="text-[28px] font-extrabold text-[#991B1B] mt-1 tabular-nums">
            {data?.summary.totalPremiumImpressions ?? 0}
          </div>
          <div className="text-[11.5px] text-[#5F6368] mt-0.5">
            Exibições registradas na 1ª seção
          </div>
        </div>

        <div className="bg-white border border-[#E3E4E8] rounded-[14px] p-4">
          <div className="text-[12px] text-[#5F6368] font-semibold">
            Impressões Free
          </div>
          <div className="text-[28px] font-extrabold text-[#111827] mt-1 tabular-nums">
            {data?.summary.totalFreeImpressions ?? 0}
          </div>
          <div className="text-[11.5px] text-[#5F6368] mt-0.5">
            Exibições registradas na 2ª seção
          </div>
        </div>
      </div>

      {/* Painel de Configurações + Prévia da Ordem Atual */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-4">
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-extrabold text-[#111827]">
                Configurações do rodízio
              </h2>
              <p className="text-[12.5px] text-[#5F6368] mt-0.5">
                Ative ou pause cada fila de forma independente e defina o intervalo de alternância.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPremiumEnabled((prev) => !prev)}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                premiumEnabled
                  ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                  : 'bg-[#FAFAFB] border-[#E3E4E8]'
              }`}
            >
              <div>
                <div className="text-[13.5px] font-bold text-[#111827]">
                  Rodízio Premium
                </div>
                <div className="text-[12px] text-[#4B5563] mt-0.5">
                  {premiumEnabled ? 'Alternância automática ativa' : 'Rodízio desativado'}
                </div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                  premiumEnabled
                    ? 'bg-[#991B1B] text-white'
                    : 'bg-[#E5E7EB] text-[#374151]'
                }`}
              >
                {premiumEnabled ? 'Ativo' : 'Off'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFreeEnabled((prev) => !prev)}
              className={`p-3.5 rounded-xl border text-left transition-all flex items-start justify-between gap-3 ${
                freeEnabled
                  ? 'bg-[#ECFDF5] border-[#A7F3D0]'
                  : 'bg-[#FAFAFB] border-[#E3E4E8]'
              }`}
            >
              <div>
                <div className="text-[13.5px] font-bold text-[#111827]">
                  Rodízio Free
                </div>
                <div className="text-[12px] text-[#4B5563] mt-0.5">
                  {freeEnabled ? 'Alternância automática ativa' : 'Rodízio desativado'}
                </div>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                  freeEnabled
                    ? 'bg-[#065F46] text-white'
                    : 'bg-[#E5E7EB] text-[#374151]'
                }`}
              >
                {freeEnabled ? 'Ativo' : 'Off'}
              </span>
            </button>
          </div>

          <div className="space-y-2">
            <label className="block">
              <span className="text-[12.5px] font-bold text-[#374151] inline-flex items-center gap-1.5">
                <Clock size={14} className="text-[#991B1B]" />
                <span>Intervalo de alternância (segundos)</span>
              </span>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={3600}
                  step={1}
                  required
                  value={intervalInput}
                  onChange={(e) => setIntervalInput(e.target.value)}
                  className="w-[120px] h-[42px] px-3 rounded-xl border border-[#D1D5DB] text-[14px] font-bold text-[#111827] tabular-nums outline-none focus:border-[#991B1B]"
                />
                <div className="flex flex-wrap gap-1.5">
                  {INTERVAL_PRESETS.map((sec) => {
                    const active = Number(intervalInput) === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setIntervalInput(String(sec))}
                        className={`h-[36px] px-3 rounded-lg text-[12px] font-bold transition-colors ${
                          active
                            ? 'bg-[#16181D] text-white'
                            : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
                        }`}
                      >
                        {sec}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </label>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="h-[44px] px-5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-60 text-white text-[13.5px] font-bold inline-flex items-center gap-2 transition-colors"
            >
              {savingSettings && <Loader2 size={15} className="animate-spin" />}
              <span>Salvar configurações</span>
            </button>
          </div>
        </form>

        {/* Ordem Atual das Filas */}
        <div className="bg-white border border-[#E3E4E8] rounded-[16px] p-5 space-y-4">
          <div>
            <h2 className="text-[16px] font-extrabold text-[#111827]">
              Filas independentes agora
            </h2>
            <p className="text-[12.5px] text-[#5F6368] mt-0.5">
              Ordem ativa entregue pelo servidor para a tela inicial (ciclo #{data?.cycleIndex ?? 0}).
            </p>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-[#FCA5A5]/60 bg-[#FEF2F2]/60 p-3">
              <div className="text-[12px] font-extrabold text-[#991B1B] uppercase tracking-[0.03em] mb-2">
                1ª Seção — Lojas Premium ({data?.premiumOrderIds.length ?? 0})
              </div>
              {!data || data.premiumOrderIds.length === 0 ? (
                <div className="text-[12.5px] text-[#5F6368]">
                  Nenhuma loja Premium elegível (seção oculta na tela inicial).
                </div>
              ) : (
                <ol className="space-y-1.5">
                  {data.premiumOrderIds.map((id, idx) => {
                    const st = storeById.get(id);
                    return (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-2 text-[13px] bg-white rounded-lg px-2.5 py-1.5 border border-[#F3F4F6]"
                      >
                        <span className="font-bold text-[#111827] truncate">
                          {idx + 1}º · {st?.name ?? id}
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#991B1B] tabular-nums shrink-0">
                          {st?.impressions ?? 0} imp.
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
              <div className="text-[12px] font-extrabold text-[#374151] uppercase tracking-[0.03em] mb-2">
                2ª Seção — Lojas disponíveis / Free ({data?.freeOrderIds.length ?? 0})
              </div>
              {!data || data.freeOrderIds.length === 0 ? (
                <div className="text-[12.5px] text-[#5F6368]">
                  Nenhuma loja Free elegível (seção oculta na tela inicial).
                </div>
              ) : (
                <ol className="space-y-1.5">
                  {data.freeOrderIds.map((id, idx) => {
                    const st = storeById.get(id);
                    return (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-2 text-[13px] bg-white rounded-lg px-2.5 py-1.5 border border-[#F3F4F6]"
                      >
                        <span className="font-bold text-[#111827] truncate">
                          {idx + 1}º · {st?.name ?? id}
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#4B5563] tabular-nums shrink-0">
                          {st?.impressions ?? 0} imp.
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabela de Lojas Participantes e Distribuição de Impressões */}
      <div className="bg-white border border-[#E3E4E8] rounded-[16px] overflow-hidden">
        <div className="p-4 border-b border-[#E3E4E8] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[16px] font-extrabold text-[#111827]">
              Lojas participantes e distribuição de impressões
            </h2>
            <p className="text-[12.5px] text-[#5F6368] mt-0.5">
              Planos expirados ou suspensos perdem automaticamente o destaque Premium.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'todas', label: `Todas (${data?.stores.length ?? 0})` },
                { id: 'premium', label: `Premium (${data?.summary.premiumCount ?? 0})` },
                { id: 'free', label: `Free (${data?.summary.freeCount ?? 0})` },
                {
                  id: 'ineligible',
                  label: `Fora do rodízio (${data?.summary.ineligibleCount ?? 0})`,
                },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilterTab(item.id)}
                className={`h-[34px] px-3 rounded-lg text-[12px] font-bold transition-colors ${
                  filterTab === item.id
                    ? 'bg-[#16181D] text-white'
                    : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[860px]">
            <div className="grid grid-cols-[2fr_1fr_1.15fr_1.15fr_1.35fr_1.15fr] px-4 py-3 text-[12px] font-bold text-[#5F6368] bg-[#FAFAFB] border-b border-[#E3E4E8]">
              <div>Loja</div>
              <div>Plano</div>
              <div>Situação do plano</div>
              <div>Fila no rodízio</div>
              <div>Impressões e divisão</div>
              <div>Controle</div>
            </div>

            {filteredStores.length === 0 ? (
              <div className="p-8 text-center text-[13.5px] text-[#5F6368]">
                Nenhuma loja encontrada neste filtro.
              </div>
            ) : (
              filteredStores.map((st, idx) => {
                const isBusy = busyStoreId === st.id;
                const barWidthClass =
                  st.sharePercent >= 80
                    ? 'w-full'
                    : st.sharePercent >= 60
                    ? 'w-4/5'
                    : st.sharePercent >= 45
                    ? 'w-1/2'
                    : st.sharePercent >= 25
                    ? 'w-1/3'
                    : st.sharePercent > 0
                    ? 'w-1/6'
                    : 'w-0';

                return (
                  <div
                    key={st.id}
                    className={`grid grid-cols-[2fr_1fr_1.15fr_1.15fr_1.35fr_1.15fr] px-4 py-3 items-center text-[13.5px] ${
                      idx < filteredStores.length - 1 ? 'border-b border-[#F0F1F4]' : ''
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <div className="font-bold text-[#111827] truncate">{st.name}</div>
                      <div className="text-[12px] text-[#5F6368] truncate">
                        {st.neighborhood} · {st.city}
                      </div>
                    </div>

                    <div>
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[11.5px] font-bold ${
                          st.plan === 'profissional' || st.plan === 'business'
                            ? 'bg-[#16181D] text-white'
                            : st.plan === 'destaque'
                            ? 'bg-[#FEF2F2] text-[#991B1B]'
                            : 'bg-[#EEF0F3] text-[#374151]'
                        }`}
                      >
                        {getPlanLabel(st.plan)}
                      </span>
                    </div>

                    <div className="pr-2">
                      <select
                        aria-label={`Situação do plano de ${st.name}`}
                        disabled={isBusy}
                        value={st.planStatus}
                        onChange={(e) =>
                          void handleChangePlanStatus(st, e.target.value as StorePlanStatus)
                        }
                        className={`h-[34px] px-2.5 rounded-lg border text-[12px] font-bold bg-white outline-none ${
                          st.planStatus === 'ativo'
                            ? 'border-[#A7F3D0] text-[#065F46]'
                            : st.planStatus === 'expirado'
                            ? 'border-[#FDE68A] text-[#92400E]'
                            : 'border-[#FECACA] text-[#991B1B]'
                        }`}
                      >
                        <option value="ativo">Ativo</option>
                        <option value="expirado">Expirado</option>
                        <option value="suspenso">Suspenso</option>
                      </select>
                    </div>

                    <div className="pr-2">
                      {st.category === 'premium' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[11.5px] font-bold">
                          <Crown size={12} />
                          <span>Lojas Premium</span>
                        </span>
                      ) : st.category === 'free' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11.5px] font-bold">
                          <span>Lojas disponíveis</span>
                        </span>
                      ) : (
                        <div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F3F4F6] text-[#4B5563] text-[11px] font-bold">
                            Fora do rodízio
                          </span>
                          {st.ineligibleReason && (
                            <div className="text-[11px] text-[#6B7280] mt-0.5">
                              {st.ineligibleReason}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="pr-3 tabular-nums">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-extrabold text-[#111827]">
                          {st.impressions} imp.
                        </span>
                        <span className="text-[11.5px] font-semibold text-[#5F6368]">
                          {st.category !== 'ineligible' ? `${st.sharePercent}%` : '—'}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${barWidthClass} ${
                            st.category === 'premium' ? 'bg-[#991B1B]' : 'bg-[#374151]'
                          }`}
                        />
                      </div>
                      <div className="text-[11px] text-[#6B7280] mt-0.5">
                        1º lugar: {st.leadImpressions}x
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleStoreSuspended(st)}
                        className={`h-[36px] px-3 rounded-xl border text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                          st.rotationSuspended
                            ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5]'
                            : 'border-[#E3E4E8] bg-white text-[#374151] hover:border-[#FCA5A5] hover:text-[#991B1B]'
                        }`}
                      >
                        {st.rotationSuspended ? (
                          <>
                            <PlayCircle size={14} />
                            <span>Reativar</span>
                          </>
                        ) : (
                          <>
                            <PauseCircle size={14} />
                            <span>Suspender</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
