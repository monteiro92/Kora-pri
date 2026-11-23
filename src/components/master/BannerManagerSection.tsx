import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { HomeBanner } from '../../types';
import {
  ApiError,
  createAdminBanner,
  deleteAdminBanner,
  fetchAdminBanners,
  fetchMasterAuthStatus,
  loginMasterAdmin,
  MasterAuthStatus,
  notifyBannerTabsUpdated,
  setupMasterAdminPassword,
  toggleAdminBannerStatus,
  updateAdminBanner,
} from '../../services/bannersApi';
import { HomeBannerCard } from '../HomeBannerCard';

interface BannerManagerSectionProps {
  currentUserRole?: string;
  currentUserEmail?: string;
  masterToken: string | null;
  onMasterTokenChange: (token: string | null) => void;
  onPublicBannersChanged: () => Promise<void> | void;
}

const LINK_PRESETS = [
  { label: 'Lojas (#lojas)', value: '#lojas' },
  { label: 'Entrega grátis', value: '#entrega-gratis' },
  { label: 'Troca de tela', value: '#tela' },
  { label: 'Bateria', value: '#bateria' },
  { label: 'Acessórios', value: '#acessorios' },
  { label: 'Planos (/planos)', value: '/planos' },
];

export function BannerManagerSection({
  currentUserRole,
  currentUserEmail,
  masterToken,
  onMasterTokenChange,
  onPublicBannersChanged,
}: BannerManagerSectionProps) {
  const [authStatus, setAuthStatus] = useState<MasterAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authPassword, setAuthPassword] = useState('');
  const [authPasswordConfirm, setAuthPasswordConfirm] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [banners, setBanners] = useState<HomeBanner[]>([]);
  const [maxBanners, setMaxBanners] = useState(3);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal de criação / edição
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<HomeBanner | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [ctaText, setCtaText] = useState('Ver lojas');
  const [linkUrl, setLinkUrl] = useState('#lojas');
  const [position, setPosition] = useState<1 | 2 | 3>(1);
  const [active, setActive] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string>('');
  const [removeImage, setRemoveImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Confirmação inline de exclusão e toggle
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyBannerId, setBusyBannerId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showTempFeedback = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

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

  const loadBanners = useCallback(
    async (token: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetchAdminBanners(token);
        setBanners(res.banners);
        setMaxBanners(res.maxBanners ?? 3);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          onMasterTokenChange(null);
          setAuthError('Sessão MASTER ADMIN expirada. Autentique-se novamente.');
        } else {
          setError(err instanceof Error ? err.message : 'Erro ao carregar banners.');
        }
      } finally {
        setLoading(false);
      }
    },
    [onMasterTokenChange]
  );

  useEffect(() => {
    void loadAuthStatus();
  }, [loadAuthStatus]);

  useEffect(() => {
    if (masterToken && currentUserRole === 'admin') {
      void loadBanners(masterToken);
    }
  }, [masterToken, currentUserRole, loadBanners]);

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
    };
  }, [previewObjectUrl]);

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
          Somente administradores autenticados com permissão MASTER ADMIN podem gerenciar os
          banners da página inicial.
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

  const resetModalImage = () => {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl('');
    }
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openCreateModal = (preferredPosition?: 1 | 2 | 3) => {
    resetModalImage();
    const usedPositions = new Set(banners.map((b) => b.position));
    const nextPos: 1 | 2 | 3 =
      preferredPosition ??
      (!usedPositions.has(1) ? 1 : !usedPositions.has(2) ? 2 : 3);
    setEditingBanner(null);
    setTitle('');
    setSubtitle('');
    setCtaText('Ver lojas');
    setLinkUrl('#lojas');
    setPosition(nextPos);
    setActive(true);
    setRemoveImage(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (banner: HomeBanner) => {
    resetModalImage();
    setEditingBanner(banner);
    setTitle(banner.title);
    setSubtitle(banner.subtitle);
    setCtaText(banner.ctaText);
    setLinkUrl(banner.linkUrl);
    setPosition(banner.position);
    setActive(banner.active);
    setRemoveImage(false);
    setFormError(null);
    setModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setFormError('Formato não suportado. Envie uma imagem PNG, JPG ou WebP.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFormError('A imagem ultrapassa o limite máximo de 5 MB.');
      e.target.value = '';
      return;
    }

    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    setFormError(null);
    setSelectedFile(file);
    setRemoveImage(false);
    setPreviewObjectUrl(URL.createObjectURL(file));
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterToken) return;
    setFormError(null);

    const trimmedTitle = title.trim();
    if (trimmedTitle.length < 2) {
      setFormError('Informe um título principal com pelo menos 2 caracteres.');
      return;
    }

    const fd = new FormData();
    fd.append('title', trimmedTitle);
    fd.append('subtitle', subtitle.trim());
    fd.append('ctaText', ctaText.trim());
    fd.append('linkUrl', linkUrl.trim());
    fd.append('position', String(position));
    fd.append('active', String(active));
    if (removeImage) {
      fd.append('removeImage', 'true');
    }
    if (selectedFile) {
      fd.append('image', selectedFile);
    }

    setSaving(true);
    try {
      const res = editingBanner
        ? await updateAdminBanner(masterToken, editingBanner.id, fd)
        : await createAdminBanner(masterToken, fd);

      setBanners(res.banners);
      setModalOpen(false);
      resetModalImage();
      notifyBannerTabsUpdated(
        res.banners.filter((b) => b.active).sort((a, b) => a.position - b.position)
      );
      await onPublicBannersChanged();
      showTempFeedback(
        editingBanner
          ? `Banner ${res.banner.position} atualizado e sincronizado com a página inicial.`
          : `Banner ${res.banner.position} cadastrado e salvo no banco de dados.`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
        setModalOpen(false);
        setAuthError('Sessão expirada. Faça autenticação MASTER ADMIN novamente.');
      } else {
        setFormError(err instanceof Error ? err.message : 'Erro ao salvar banner.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (banner: HomeBanner) => {
    if (!masterToken) return;
    setBusyBannerId(banner.id);
    setError(null);
    try {
      const res = await toggleAdminBannerStatus(masterToken, banner.id, !banner.active);
      setBanners(res.banners);
      notifyBannerTabsUpdated(
        res.banners.filter((b) => b.active).sort((a, b) => a.position - b.position)
      );
      await onPublicBannersChanged();
      showTempFeedback(
        res.banner.active
          ? `Banner ${res.banner.position} ativado na página inicial.`
          : `Banner ${res.banner.position} desativado e ocultado da página inicial.`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao alterar status do banner.');
      }
    } finally {
      setBusyBannerId(null);
    }
  };

  const handleDeleteBanner = async (banner: HomeBanner) => {
    if (!masterToken) return;
    setBusyBannerId(banner.id);
    setError(null);
    try {
      const res = await deleteAdminBanner(masterToken, banner.id);
      setBanners(res.banners);
      setConfirmDeleteId(null);
      notifyBannerTabsUpdated(
        res.banners.filter((b) => b.active).sort((a, b) => a.position - b.position)
      );
      await onPublicBannersChanged();
      showTempFeedback(`Banner ${banner.position} excluído permanentemente.`);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        onMasterTokenChange(null);
      } else {
        setError(err instanceof Error ? err.message : 'Erro ao excluir banner.');
      }
    } finally {
      setBusyBannerId(null);
    }
  };

  // Tela de autenticação no servidor (MASTER ADMIN)
  if (!masterToken) {
    const isFirstSetup = Boolean(authStatus?.setupRequired);
    return (
      <div className="space-y-4 max-w-[540px]">
        <div>
          <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#111827]">
            Gerenciar Banners
          </h1>
          <p className="text-[13.5px] text-[#4B5563] mt-1">
            Validação de segurança no servidor exclusiva para MASTER ADMIN.
          </p>
        </div>

        <form
          onSubmit={handleMasterAuthSubmit}
          className="bg-white border border-[#E5E7EB] rounded-2xl p-5 shadow-xs space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#FEF2F2] text-[#991B1B] flex items-center justify-center shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-[#111827]">
                {isFirstSetup
                  ? 'Configurar senha de servidor MASTER ADMIN'
                  : 'Confirmar acesso MASTER ADMIN'}
              </h2>
              <p className="text-[13px] text-[#4B5563] mt-0.5 leading-relaxed">
                {isFirstSetup
                  ? 'Defina a senha segura do administrador no backend para habilitar o gerenciamento persistente de banners e upload de imagens.'
                  : `Autentique a conta ${authStatus?.email ?? 'admin@zunet.com.br'} no servidor para cadastrar, editar ou excluir banners.`}
              </p>
            </div>
          </div>

          <label className="block">
            <span className="text-[13px] font-semibold text-[#111827]">
              {isFirstSetup ? 'Nova senha MASTER ADMIN (mín. 8 caracteres)' : 'Senha MASTER ADMIN'}
            </span>
            <input
              type="password"
              required
              minLength={8}
              value={authPassword}
              onChange={(e) => {
                setAuthPassword(e.target.value);
                setAuthError(null);
              }}
              placeholder="Digite sua senha de administrador"
              className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] text-[14px] text-[#111827] outline-none"
            />
          </label>

          {isFirstSetup && (
            <label className="block">
              <span className="text-[13px] font-semibold text-[#111827]">
                Confirmar senha MASTER ADMIN
              </span>
              <input
                type="password"
                required
                minLength={8}
                value={authPasswordConfirm}
                onChange={(e) => {
                  setAuthPasswordConfirm(e.target.value);
                  setAuthError(null);
                }}
                placeholder="Repita a senha escolhida"
                className="w-full h-[46px] mt-1.5 px-3.5 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] text-[14px] text-[#111827] outline-none"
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
            {authLoading && <Loader2 size={16} className="animate-spin" />}
            <span>
              {isFirstSetup
                ? 'Salvar senha e acessar Gerenciar Banners'
                : 'Autenticar e gerenciar banners'}
            </span>
          </button>
        </form>
      </div>
    );
  }

  const activeCount = banners.filter((b) => b.active).length;
  const canCreateMore = banners.length < maxBanners;
  const currentModalPreviewImage = removeImage
    ? ''
    : previewObjectUrl || editingBanner?.imageUrl || '';

  return (
    <div className="space-y-5">
      {/* Cabeçalho da seção */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-[22px] font-extrabold tracking-[-0.5px] text-[#111827]">
              Gerenciar Banners
            </h1>
            <span className="px-2.5 py-1 rounded-full bg-[#F3F4F6] border border-[#E5E7EB] text-[12px] font-bold text-[#374151] tabular-nums">
              {banners.length} / {maxBanners} cadastrados
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[12px] font-bold text-[#065F46] tabular-nums">
              {activeCount} {activeCount === 1 ? 'ativo na home' : 'ativos na home'}
            </span>
          </div>
          <p className="text-[13.5px] text-[#4B5563] mt-1">
            Cadastre, organize a ordem (1, 2 e 3), envie imagens reais e controle a publicação dos
            banners promocionais da tela inicial.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadBanners(masterToken)}
            disabled={loading}
            title="Atualizar lista do banco de dados"
            className="h-[44px] px-3.5 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Atualizar</span>
          </button>

          <button
            type="button"
            disabled={!canCreateMore}
            onClick={() => openCreateModal()}
            className="h-[44px] px-4 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] disabled:cursor-not-allowed text-white text-[13.5px] font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
          >
            <Plus size={16} />
            <span>{canCreateMore ? 'Novo banner' : 'Limite de 3 atingido'}</span>
          </button>
        </div>
      </div>

      {/* Feedbacks */}
      {feedback && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-[13.5px] font-semibold text-[#065F46] flex items-center gap-2">
          <CheckCircle2 size={17} className="shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-[13.5px] font-semibold text-[#991B1B]">
          {error}
        </div>
      )}

      {/* Os 3 espaços fixos de banners (Banner 1, Banner 2 e Banner 3) */}
      {loading && banners.length === 0 ? (
        <div className="bg-white border border-[#E5E7EB] rounded-2xl p-10 text-center text-[#4B5563] flex flex-col items-center gap-2">
          <Loader2 size={24} className="animate-spin text-[#991B1B]" />
          <span className="text-[14px] font-semibold">Carregando banners do banco de dados...</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {([1, 2, 3] as const).map((slotPos) => {
            const banner = banners.find((b) => b.position === slotPos) ?? null;

            if (!banner) {
              return (
                <article
                  key={`slot-${slotPos}`}
                  className="bg-white border-2 border-dashed border-[#D1D5DB] rounded-2xl p-6 flex flex-col items-center justify-center text-center min-h-[296px] gap-3"
                >
                  <div className="w-12 h-12 rounded-2xl bg-[#F3F4F6] text-[#4B5563] flex items-center justify-center">
                    <ImageIcon size={22} />
                  </div>
                  <div>
                    <div className="text-[15px] font-extrabold text-[#111827]">
                      Banner {slotPos} — Espaço livre
                    </div>
                    <p className="text-[12.5px] text-[#4B5563] mt-1 max-w-[230px]">
                      Espaços vazios ficam ocultos automaticamente na tela inicial.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canCreateMore}
                    onClick={() => openCreateModal(slotPos)}
                    className="h-[40px] px-4 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-50 text-white text-[13px] font-bold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus size={15} />
                    <span>Adicionar Banner {slotPos}</span>
                  </button>
                </article>
              );
            }

            const isBusy = busyBannerId === banner.id;
            const confirmingDelete = confirmDeleteId === banner.id;
            const thumbSrc =
              banner.imageUrl && banner.imageUrl.startsWith('/uploads/banners/') && banner.updatedAt
                ? `${banner.imageUrl}?v=${encodeURIComponent(banner.updatedAt)}`
                : banner.imageUrl;

            return (
              <article
                key={banner.id}
                className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(17,24,39,0.05)] flex flex-col justify-between"
              >
                <div>
                  {/* Miniatura da imagem / arte do banner */}
                  <div className="relative h-[136px] bg-[#111827] overflow-hidden border-b border-[#F3F4F6]">
                    {thumbSrc ? (
                      <>
                        <img
                          key={thumbSrc}
                          src={thumbSrc}
                          alt={banner.title}
                          className="w-full h-full object-cover"
                        />
                        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#09090B]/70 via-transparent to-[#09090B]/25" />
                      </>
                    ) : (
                      <div
                        className={`w-full h-full flex flex-col items-center justify-center text-white/85 px-4 text-center bg-gradient-to-br ${
                          banner.position === 1
                            ? 'from-[#991B1B] to-[#7F1D1D]'
                            : banner.position === 2
                            ? 'from-[#0F172A] to-[#1E293B]'
                            : 'from-[#164E63] to-[#1E3A5F]'
                        }`}
                      >
                        <ImageIcon size={22} className="opacity-80 mb-1" />
                        <span className="text-[11.5px] font-semibold">
                          Arte padrão ZUNET (sem foto enviada)
                        </span>
                      </div>
                    )}

                    {/* Badges superiores: Identificação + Status */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-[#09090B]/80 backdrop-blur-xs text-white text-[11.5px] font-bold">
                        Banner {banner.position}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11.5px] font-bold ${
                          banner.active
                            ? 'bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0]'
                            : 'bg-[#F3F4F6] text-[#374151] border border-[#D1D5DB]'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            banner.active ? 'bg-[#10B981]' : 'bg-[#6B7280]'
                          }`}
                        />
                        {banner.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                  </div>

                  {/* Detalhes do banner */}
                  <div className="p-4 space-y-2">
                    <h2 className="text-[15.5px] font-extrabold text-[#111827] leading-snug line-clamp-2">
                      {banner.title}
                    </h2>
                    {banner.subtitle && (
                      <p className="text-[13px] text-[#4B5563] leading-relaxed line-clamp-2">
                        {banner.subtitle}
                      </p>
                    )}

                    <div className="pt-1.5 flex flex-wrap items-center gap-2 text-[12px]">
                      {banner.ctaText && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#991B1B] font-semibold">
                          CTA: {banner.ctaText}
                        </span>
                      )}
                      {banner.linkUrl && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F3F4F6] text-[#374151] font-medium max-w-full truncate">
                          <Link2 size={11.5} className="shrink-0" />
                          <span className="truncate">{banner.linkUrl}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Rodapé de ações */}
                <div className="px-4 py-3 border-t border-[#F3F4F6] bg-[#FAFAFB]">
                  {confirmingDelete ? (
                    <div className="space-y-2">
                      <p className="text-[12.5px] font-semibold text-[#991B1B]">
                        Confirmar exclusão do Banner {banner.position}?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteBanner(banner)}
                          className="flex-1 h-[38px] rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] text-white text-[12.5px] font-bold inline-flex items-center justify-center gap-1"
                        >
                          {isBusy && <Loader2 size={14} className="animate-spin" />}
                          <span>Sim, excluir</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="h-[38px] px-3 rounded-xl border border-[#D1D5DB] bg-white text-[#374151] text-[12.5px] font-semibold"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openEditModal(banner)}
                        className="flex-1 min-w-[92px] h-[38px] px-3 rounded-xl border border-[#D1D5DB] bg-white hover:bg-[#F3F4F6] text-[#111827] text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Edit3 size={14} />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleStatus(banner)}
                        className={`flex-1 min-w-[106px] h-[38px] px-3 rounded-xl text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                          banner.active
                            ? 'border border-[#FDE68A] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#92400E]'
                            : 'border border-[#A7F3D0] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#065F46]'
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : banner.active ? (
                          <EyeOff size={14} />
                        ) : (
                          <Eye size={14} />
                        )}
                        <span>{banner.active ? 'Desativar' : 'Ativar'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(banner.id)}
                        aria-label={`Excluir Banner ${banner.position}`}
                        className="h-[38px] w-[38px] rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] inline-flex items-center justify-center shrink-0 transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Nota sobre comportamento automático na página inicial */}
      <div className="rounded-2xl bg-white border border-[#E5E7EB] p-4 flex flex-wrap items-center justify-between gap-3 text-[13px] text-[#4B5563]">
        <div>
          <strong className="text-[#111827]">Sincronização em tempo real:</strong> apenas banners
          com status <strong className="text-[#065F46]">Ativo</strong> aparecem no carrossel da
          página inicial, respeitando a ordem 1 → 2 → 3. Se nenhum estiver ativo, a seção é ocultada
          automaticamente.
        </div>
        <button
          type="button"
          onClick={() => onMasterTokenChange(null)}
          className="text-[12.5px] font-semibold text-[#991B1B] hover:underline shrink-0"
        >
          Bloquear sessão de banners
        </button>
      </div>

      {/* ===================== MODAL CRIAR / EDITAR BANNER ===================== */}
      {modalOpen && (
        <div
          onClick={() => !saving && setModalOpen(false)}
          className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveBanner}
            className="w-full max-w-[680px] bg-white rounded-2xl border border-[#E5E7EB] shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            {/* Header Modal */}
            <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs px-5 py-4 border-b border-[#F3F4F6] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[18px] font-extrabold text-[#111827]">
                  {editingBanner
                    ? `Editar Banner ${editingBanner.position}`
                    : `Novo Banner (Posição ${position})`}
                </h2>
                <p className="text-[12.5px] text-[#4B5563]">
                  A pré-visualização abaixo mostra exatamente como o banner aparecerá na página
                  inicial.
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setModalOpen(false)}
                aria-label="Fechar"
                className="w-10 h-10 rounded-xl hover:bg-[#F3F4F6] text-[#4B5563] flex items-center justify-center shrink-0"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* PRÉ-VISUALIZAÇÃO EM TEMPO REAL */}
              <div className="rounded-2xl bg-[#F9FAFB] border border-[#E5E7EB] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold uppercase tracking-[0.05em] text-[#4B5563]">
                    Pré-visualização em tempo real (Home)
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      active
                        ? 'bg-[#ECFDF5] text-[#065F46]'
                        : 'bg-[#F3F4F6] text-[#4B5563]'
                    }`}
                  >
                    {active ? `Ativo · Posição ${position}` : `Inativo · Posição ${position}`}
                  </span>
                </div>

                <div className="max-w-[398px] mx-auto">
                  <HomeBannerCard
                    preview
                    banner={{
                      title: title.trim() || 'Título principal do banner',
                      subtitle:
                        subtitle.trim() ||
                        'Texto complementar exibido abaixo do título principal',
                      ctaText: ctaText.trim(),
                      linkUrl: linkUrl.trim(),
                      imageUrl: currentModalPreviewImage,
                      position,
                    }}
                  />
                </div>
              </div>

              {/* UPLOAD REAL DE IMAGEM */}
              <div className="space-y-2">
                <span className="block text-[13px] font-bold text-[#111827]">
                  Imagem do banner (PNG, JPG ou WebP · máx. 5 MB)
                </span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="h-[44px] px-4 rounded-xl border border-[#D1D5DB] bg-white hover:bg-[#F9FAFB] text-[#111827] text-[13px] font-bold inline-flex items-center gap-2 cursor-pointer transition-colors">
                    <Upload size={15} className="text-[#991B1B]" />
                    <span>
                      {currentModalPreviewImage ? 'Substituir imagem' : 'Enviar imagem do banner'}
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>

                  {currentModalPreviewImage && (
                    <button
                      type="button"
                      onClick={() => {
                        resetModalImage();
                        setRemoveImage(true);
                      }}
                      className="h-[44px] px-3.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#991B1B] text-[12.5px] font-bold transition-colors"
                    >
                      Remover imagem
                    </button>
                  )}

                  {selectedFile && (
                    <span className="text-[12px] font-medium text-[#065F46]">
                      Selecionado: {selectedFile.name}
                    </span>
                  )}
                </div>
              </div>

              {/* CAMPOS DO BANNER */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block sm:col-span-2">
                  <span className="text-[13px] font-bold text-[#111827]">
                    Título principal *
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Diagnóstico Grátis em Balsas"
                    className="w-full h-[46px] mt-1 px-3.5 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] text-[14px] text-[#111827] outline-none"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-[13px] font-bold text-[#111827]">
                    Texto complementar
                  </span>
                  <textarea
                    rows={2}
                    maxLength={240}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Ex.: Orçamento rápido sem compromisso nas lojas parceiras"
                    className="w-full mt-1 p-3 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] text-[14px] text-[#111827] outline-none resize-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[13px] font-bold text-[#111827]">
                    Texto do botão (CTA)
                  </span>
                  <input
                    type="text"
                    maxLength={40}
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder="Ex.: Ver lojas"
                    className="w-full h-[46px] mt-1 px-3.5 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] text-[14px] text-[#111827] outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[13px] font-bold text-[#111827]">
                    Posição de exibição
                  </span>
                  <select
                    value={position}
                    onChange={(e) => setPosition(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full h-[46px] mt-1 px-3.5 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] bg-white text-[14px] text-[#111827] outline-none"
                  >
                    <option value={1}>Posição 1 (Primeiro slide)</option>
                    <option value={2}>Posição 2 (Segundo slide)</option>
                    <option value={3}>Posição 3 (Terceiro slide)</option>
                  </select>
                </label>

                <div className="sm:col-span-2 space-y-2">
                  <label className="block">
                    <span className="text-[13px] font-bold text-[#111827]">
                      Link de destino
                    </span>
                    <input
                      type="text"
                      maxLength={300}
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                      placeholder="Ex.: #lojas, /planos ou https://..."
                      className="w-full h-[46px] mt-1 px-3.5 rounded-xl border border-[#D1D5DB] focus:border-[#991B1B] text-[14px] text-[#111827] outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {LINK_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setLinkUrl(preset.value)}
                        className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition-colors ${
                          linkUrl === preset.value
                            ? 'bg-[#111827] border-[#111827] text-white'
                            : 'bg-[#F9FAFB] border-[#E5E7EB] text-[#374151] hover:border-[#9CA3AF]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* STATUS ATIVO / INATIVO */}
              <div className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFB] px-4 py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="text-[13.5px] font-bold text-[#111827]">
                    Status de publicação
                  </div>
                  <div className="text-[12px] text-[#4B5563]">
                    {active
                      ? 'Banner visível imediatamente no carrossel da página inicial.'
                      : 'Banner salvo como rascunho inativo (oculto na página inicial).'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  onClick={() => setActive((prev) => !prev)}
                  className={`h-[36px] px-4 rounded-full text-[12.5px] font-bold transition-colors shrink-0 ${
                    active
                      ? 'bg-[#065F46] text-white'
                      : 'bg-[#E5E7EB] text-[#374151]'
                  }`}
                >
                  {active ? 'Ativo' : 'Inativo'}
                </button>
              </div>

              {formError && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-[13px] font-semibold text-[#991B1B]">
                  {formError}
                </div>
              )}

              {/* AÇÕES DO MODAL */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#F3F4F6]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setModalOpen(false)}
                  className="h-[44px] px-4 rounded-xl border border-[#D1D5DB] bg-white text-[#374151] text-[13.5px] font-semibold"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-[44px] px-5 rounded-xl bg-[#991B1B] hover:bg-[#7F1D1D] disabled:opacity-60 text-white text-[13.5px] font-bold inline-flex items-center gap-2 transition-colors"
                >
                  {saving && <Loader2 size={15} className="animate-spin" />}
                  <span>{editingBanner ? 'Salvar alterações' : 'Publicar banner'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
