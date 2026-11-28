import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Clock,
  Eye,
  Film,
  Image as ImageIcon,
  Lock,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  HighlightCampaign,
  Store,
  StoreStory,
  StoryContentCategory,
} from '../../types';
import {
  computeStoreHighlightBadges,
  formatStoryRemainingTime,
  isCampaignActiveNow,
  isStoryActiveNow,
  STORY_CATEGORY_LABELS,
} from '../../utils/highlights';
import { formatBRL } from '../../utils/format';
import {
  createStoreStoryApi,
  deleteStoreStoryApi,
  fetchStoreHighlightsApi,
} from '../../services/highlightsApi';
import {
  mirrorDeleteStoryInFirestore,
  mirrorStoryToFirestore,
} from '../../services/firestoreSync';
import { useZunetTheme } from '../../context/ThemeContext';

interface StoreHighlightsSectionProps {
  store: Store;
  authToken: string | null;
}

const STORY_CATEGORIES: { id: StoryContentCategory; label: string }[] = [
  { id: 'celular', label: 'Celular' },
  { id: 'acessorio', label: 'Acessório' },
  { id: 'promocao', label: 'Promoção' },
  { id: 'servico', label: 'Serviço' },
  { id: 'oferta', label: 'Oferta' },
];

function formatDateBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function StoreHighlightsSection({
  store,
  authToken,
}: StoreHighlightsSectionProps) {
  const { theme } = useZunetTheme();
  const isDark = theme === 'escuro';

  const [stories, setStories] = useState<StoreStory[]>([]);
  const [campaigns, setCampaigns] = useState<HighlightCampaign[]>([]);
  const [totalViews, setTotalViews] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [category, setCategory] = useState<StoryContentCategory>('promocao');
  const [price, setPrice] = useState('');
  const [ctaLabel, setCtaLabel] = useState('Ver loja');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaPreviewType, setMediaPreviewType] = useState<'image' | 'video'>('image');
  const [remoteUrl, setRemoteUrl] = useState('');
  const [remoteMediaType, setRemoteMediaType] = useState<'image' | 'video'>('image');
  const [publishing, setPublishing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadStoreHighlights = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchStoreHighlightsApi(store.id, authToken);
      setStories(data.stories);
      setCampaigns(data.campaigns);
      setTotalViews(data.totalViews);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível carregar os Stories da loja.'
      );
    } finally {
      setLoading(false);
    }
  }, [store.id, authToken]);

  useEffect(() => {
    void loadStoreHighlights();
  }, [loadStoreHighlights]);

  useEffect(() => {
    return () => {
      if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
    };
  }, [mediaPreviewUrl]);

  const badges = useMemo(() => computeStoreHighlightBadges(store), [store]);
  const activeCampaign = useMemo(
    () => campaigns.find((c) => isCampaignActiveNow(c)) ?? null,
    [campaigns]
  );
  const activeStories = useMemo(
    () => stories.filter((s) => isStoryActiveNow(s)),
    [stories]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('O arquivo deve ter no máximo 20 MB.');
      return;
    }
    const isVideo = file.type.startsWith('video/');
    if (!file.type.startsWith('image/') && !isVideo) {
      setErrorMsg('Selecione uma foto (PNG, JPG, WebP) ou vídeo (MP4, MOV, WebM).');
      return;
    }
    if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
    setMediaFile(file);
    setMediaPreviewUrl(URL.createObjectURL(file));
    setMediaPreviewType(isVideo ? 'video' : 'image');
    setRemoteUrl('');
    setErrorMsg(null);
  };

  const resetComposer = () => {
    setTitle('');
    setCaption('');
    setCategory('promocao');
    setPrice('');
    setCtaLabel('Ver loja');
    setMediaFile(null);
    if (mediaPreviewUrl) URL.revokeObjectURL(mediaPreviewUrl);
    setMediaPreviewUrl(null);
    setRemoteUrl('');
    setRemoteMediaType('image');
  };

  const handlePublishStory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaFile && !remoteUrl.trim()) {
      setErrorMsg('Envie uma foto ou vídeo (ou informe uma URL HTTPS) para publicar o Story.');
      return;
    }
    setPublishing(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const parsedPrice = price.trim() ? Number(price.replace(',', '.')) : null;
      const res = await createStoreStoryApi(
        {
          storeId: store.id,
          storeName: store.name,
          title: title.trim(),
          caption: caption.trim(),
          contentCategory: category,
          price: parsedPrice !== null && Number.isFinite(parsedPrice) ? parsedPrice : null,
          ctaLabel: ctaLabel.trim() || 'Ver loja',
          mediaFile,
          mediaUrl: mediaFile ? undefined : remoteUrl.trim(),
          mediaType: mediaFile ? mediaPreviewType : remoteMediaType,
        },
        authToken
      );

      void mirrorStoryToFirestore(res.story);
      setComposerOpen(false);
      resetComposer();
      setSuccessMsg('Story publicado nos Destaques! Ele ficará visível por 24 horas.');
      await loadStoreHighlights();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao publicar Story.');
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteStory = async (story: StoreStory) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await deleteStoreStoryApi(story.id, authToken);
      void mirrorDeleteStoryInFirestore(story.id);
      setStories((prev) => prev.filter((s) => s.id !== story.id));
      setSuccessMsg('Story excluído com sucesso.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível excluir o Story.');
    }
  };

  const cardSurface = isDark
    ? 'bg-[#18181B] border-[#27272A] text-white'
    : 'bg-white border-[#EFE3E3] text-[#111111]';

  return (
    <div className="p-4 space-y-4 pb-8">
      {/* Header + Botão Publicar Story */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-[20px] font-semibold text-[var(--z-text-primary)] flex items-center gap-2">
            <Sparkles size={19} className="text-[#B01E23]" />
            Destaques &amp; Stories
          </h2>
          <p className="text-[13px] text-[var(--z-text-secondary)]">
            Divulgue celulares, acessórios, promoções e serviços por 24 horas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setComposerOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium shrink-0 shadow-sm active:scale-[0.98]"
        >
          <Plus size={16} />
          Publicar Story
        </button>
      </div>

      {/* Cartão de Status de Patrocínio (Somente leitura) + Selos Automáticos */}
      <div className={`rounded-2xl border p-4 space-y-3 ${cardSurface}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[13px] font-medium text-[var(--z-text-secondary)]">
              Status nos Destaques
            </span>
            <div className="flex items-center gap-2 flex-wrap mt-1">
              {activeCampaign ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#B01E23] text-white text-[13px] font-semibold">
                  <Sparkles size={13} />
                  Patrocinado • Posição #{activeCampaign.position}
                </span>
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#F4F4F5] text-[#52525B] text-[13px] font-medium">
                  Exibição orgânica
                </span>
              )}

              {badges.topRated && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[13px] font-medium">
                  <Star size={13} className="fill-amber-500 text-amber-500" />
                  Bem avaliada ({store.rating?.toFixed(1)})
                </span>
              )}
              {badges.isNew && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[13px] font-medium">
                  Novo
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadStoreHighlights()}
            disabled={loading}
            aria-label="Atualizar Stories"
            className="p-2 rounded-xl border border-[var(--z-border)] text-[var(--z-text-secondary)]"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>

        {activeCampaign ? (
          <div className="rounded-xl bg-[#FFF5F5] border border-[#FECDD3] px-3 py-2.5 text-[13px] text-[#881337] flex items-center justify-between gap-2 flex-wrap">
            <span>
              Campanha ativa de <strong>{formatDateBr(activeCampaign.startsAt)}</strong> até{' '}
              <strong>{formatDateBr(activeCampaign.endsAt)}</strong>
            </span>
            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[#9F1239]">
              <Lock size={12} />
              Posição gerenciada pelo Admin Master
            </span>
          </div>
        ) : (
          <p className="text-[13px] text-[var(--z-text-secondary)] flex items-center gap-1.5">
            <Lock size={13} className="shrink-0" />
            O patrocínio e a ordem nos Destaques são gerenciados exclusivamente pelo Admin Master.
          </p>
        )}
      </div>

      {/* Resumo de métricas da loja */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className={`rounded-2xl border p-3 text-center ${cardSurface}`}>
          <p className="text-[20px] font-bold text-[#B01E23]">{activeStories.length}</p>
          <p className="text-[13px] text-[var(--z-text-secondary)]">No ar (24h)</p>
        </div>
        <div className={`rounded-2xl border p-3 text-center ${cardSurface}`}>
          <p className="text-[20px] font-bold text-[var(--z-text-primary)]">{totalViews}</p>
          <p className="text-[13px] text-[var(--z-text-secondary)]">Visualizações</p>
        </div>
        <div className={`rounded-2xl border p-3 text-center ${cardSurface}`}>
          <p className="text-[20px] font-bold text-[var(--z-text-primary)]">{stories.length}</p>
          <p className="text-[13px] text-[var(--z-text-secondary)]">Últimos 30d</p>
        </div>
      </div>

      {/* Feedback */}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[14px] text-red-700 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X size={16} />
          </button>
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[14px] text-emerald-800 flex items-center justify-between gap-2">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)}>
            <X size={16} />
          </button>
        </div>
      )}

      {/* Lista de Stories da loja */}
      <div className="space-y-2.5">
        <h3 className="text-[16px] font-semibold text-[var(--z-text-primary)]">
          Minhas publicações nos Stories
        </h3>

        {stories.length === 0 ? (
          <div className={`rounded-2xl border border-dashed p-6 text-center space-y-2 ${cardSurface}`}>
            <div className="w-12 h-12 rounded-full bg-[#FFF1F2] text-[#B01E23] mx-auto flex items-center justify-center">
              <Camera size={22} />
            </div>
            <p className="text-[15px] font-semibold text-[var(--z-text-primary)]">
              Nenhum Story publicado ainda
            </p>
            <p className="text-[13px] text-[var(--z-text-secondary)]">
              Publique fotos ou vídeos curtos com promoções de celulares, acessórios e reparos.
            </p>
            <button
              type="button"
              onClick={() => setComposerOpen(true)}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B01E23] text-white text-[14px] font-medium"
            >
              <Plus size={15} />
              Criar primeiro Story
            </button>
          </div>
        ) : (
          stories.map((story) => {
            const live = isStoryActiveNow(story);
            return (
              <div
                key={story.id}
                className={`rounded-2xl border p-3 flex items-center gap-3 ${cardSurface}`}
              >
                <div className="relative w-16 h-24 rounded-xl overflow-hidden bg-black shrink-0 border border-black/10">
                  {story.mediaType === 'video' ? (
                    <video
                      src={story.mediaUrl}
                      className="w-full h-full object-cover"
                      muted
                      playsInline
                    />
                  ) : (
                    <img
                      src={story.mediaUrl}
                      alt={story.title}
                      className="w-full h-full object-cover"
                    />
                  )}
                  <span className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/60 text-white flex items-center justify-center">
                    {story.mediaType === 'video' ? <Film size={11} /> : <ImageIcon size={11} />}
                  </span>
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[12px] font-medium ${
                        live
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-zinc-100 text-zinc-600'
                      }`}
                    >
                      {live ? 'No ar' : 'Expirado'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[#FFF1F2] text-[#B01E23] text-[12px] font-medium">
                      {STORY_CATEGORY_LABELS[story.contentCategory]}
                    </span>
                  </div>

                  <p className="text-[15px] font-semibold text-[var(--z-text-primary)] truncate">
                    {story.title}
                  </p>

                  {typeof story.price === 'number' && story.price > 0 && (
                    <p className="text-[14px] font-semibold text-[#B01E23]">
                      {formatBRL(story.price)}
                    </p>
                  )}

                  <div className="flex items-center gap-3 text-[13px] text-[var(--z-text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      <Eye size={13} />
                      {story.viewsCount} {story.viewsCount === 1 ? 'view' : 'views'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={13} />
                      {formatStoryRemainingTime(story.expiresAt)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDeleteStory(story)}
                  aria-label={`Excluir Story ${story.title}`}
                  className="p-2.5 rounded-xl border border-[var(--z-border)] text-[var(--z-text-secondary)] hover:text-red-600 hover:border-red-200 shrink-0"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Modal: Publicar Novo Story */}
      {composerOpen && (
        <div className="fixed inset-0 z-[85] bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handlePublishStory}
            className={`w-full max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-2xl ${
              isDark ? 'bg-[#18181B] text-white' : 'bg-white text-[#111111]'
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-[20px] font-semibold">Novo Story nos Destaques</h3>
                <p className="text-[13px] text-[var(--z-text-secondary)]">
                  Visível por 24 horas para clientes da plataforma.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1.5 rounded-lg hover:bg-black/5"
              >
                <X size={20} />
              </button>
            </div>

            {/* Upload de foto ou vídeo */}
            <div>
              <label className="block text-[13px] font-medium mb-1.5">
                Foto ou vídeo do Story (PNG, JPG, WebP, MP4, MOV, WebM • até 20 MB)
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm"
                onChange={handleFileChange}
                className="hidden"
              />
              {mediaPreviewUrl ? (
                <div className="relative rounded-2xl overflow-hidden bg-black h-52 flex items-center justify-center">
                  {mediaPreviewType === 'video' ? (
                    <video
                      src={mediaPreviewUrl}
                      className="w-full h-full object-contain"
                      controls
                      muted
                    />
                  ) : (
                    <img
                      src={mediaPreviewUrl}
                      alt="Prévia do Story"
                      className="w-full h-full object-contain"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMediaFile(null);
                      URL.revokeObjectURL(mediaPreviewUrl);
                      setMediaPreviewUrl(null);
                    }}
                    className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[12px] font-medium"
                  >
                    Trocar mídia
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-[#D4D4D8] hover:border-[#B01E23] flex flex-col items-center justify-center gap-2 text-center transition-colors"
                >
                  <Upload size={22} className="text-[#B01E23]" />
                  <span className="text-[14px] font-medium">
                    Toque para escolher foto ou vídeo
                  </span>
                  <span className="text-[13px] text-[var(--z-text-secondary)]">
                    Formato vertical 9:16 recomendado
                  </span>
                </button>
              )}
            </div>

            {/* Alternativa URL HTTPS */}
            {!mediaFile && (
              <div className="space-y-2">
                <label className="block text-[13px] font-medium">
                  Ou informe uma URL HTTPS de foto/vídeo
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={remoteUrl}
                    onChange={(e) => setRemoteUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[var(--z-border)] bg-transparent text-[14px]"
                  />
                  <select
                    value={remoteMediaType}
                    onChange={(e) => setRemoteMediaType(e.target.value as 'image' | 'video')}
                    className="px-2.5 py-2 rounded-xl border border-[var(--z-border)] bg-transparent text-[14px]"
                  >
                    <option value="image">Foto</option>
                    <option value="video">Vídeo</option>
                  </select>
                </div>
              </div>
            )}

            {/* Categoria */}
            <div>
              <label className="block text-[13px] font-medium mb-1.5">Tipo de publicação</label>
              <div className="flex flex-wrap gap-1.5">
                {STORY_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`px-3 py-1.5 rounded-full text-[13px] font-medium border transition-colors ${
                      category === c.id
                        ? 'bg-[#B01E23] text-white border-[#B01E23]'
                        : 'border-[var(--z-border)] text-[var(--z-text-secondary)]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Título */}
            <div>
              <label className="block text-[13px] font-medium mb-1">
                Título da oferta ou novidade *
              </label>
              <input
                type="text"
                maxLength={90}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: iPhone 15 128GB lacrado com película grátis"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--z-border)] bg-transparent text-[14px]"
                required
              />
            </div>

            {/* Descrição */}
            <div>
              <label className="block text-[13px] font-medium mb-1">
                Detalhes (opcional)
              </label>
              <textarea
                rows={2}
                maxLength={280}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Ex.: Garantia de 1 ano, parcelamos em até 12x ou retirada imediata."
                className="w-full px-3.5 py-2 rounded-xl border border-[var(--z-border)] bg-transparent text-[14px]"
              />
            </div>

            {/* Preço e CTA */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium mb-1">
                  Preço (R$, opcional)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Ex.: 4299.00"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--z-border)] bg-transparent text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium mb-1">Botão de ação</label>
                <input
                  type="text"
                  maxLength={40}
                  value={ctaLabel}
                  onChange={(e) => setCtaLabel(e.target.value)}
                  placeholder="Ver loja"
                  className="w-full px-3 py-2 rounded-xl border border-[var(--z-border)] bg-transparent text-[14px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[var(--z-border)] text-[14px] font-medium"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={publishing}
                className="px-5 py-2.5 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[14px] font-medium disabled:opacity-50"
              >
                {publishing ? 'Publicando...' : 'Publicar Story'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
