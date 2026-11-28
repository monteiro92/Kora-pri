import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pause,
  Play,
  Star,
  Store as StoreIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { HighlightCampaign, HighlightStoreEntry, Store, StoreStory } from '../../types';
import {
  buildHighlightStoreEntries,
  formatStoryRelativeTime,
  STORY_CATEGORY_LABELS,
} from '../../utils/highlights';
import { formatBRL } from '../../utils/format';
import {
  fetchPublicHighlightsApi,
  getOrCreateHighlightsViewerKey,
  loadCachedViewedStoryIds,
  recordStoryViewApi,
  saveCachedViewedStoryIds,
} from '../../services/highlightsApi';
import {
  mirrorStoryViewInFirestore,
  subscribeActiveHighlightCampaignsFromFirestore,
  subscribeActiveStoriesFromFirestore,
} from '../../services/firestoreSync';
import { useZunetTheme } from '../../context/ThemeContext';
import icenterAvatar from '../../assets/images/icenter_store_avatar_1795882910200.jpg';
import techfixAvatar from '../../assets/images/techfix_store_avatar_1795882911549.jpg';
import smartcellAvatar from '../../assets/images/smartcell_store_avatar_1795882912764.jpg';
import pointmobileAvatar from '../../assets/images/pointmobile_store_avatar_1795882912660.jpg';

const DEMO_STORE_AVATAR_PHOTOS: Record<string, string> = {
  'demo-store-1': icenterAvatar,
  'demo-store-2': techfixAvatar,
  'demo-store-3': smartcellAvatar,
  'demo-store-4': pointmobileAvatar,
};

function resolveHighlightAvatarUrl(store: Store): string | undefined {
  if (store.logoUrl && store.logoUrl.trim()) return store.logoUrl;
  return DEMO_STORE_AVATAR_PHOTOS[store.id];
}

interface HighlightsCarouselProps {
  stores: Store[];
  currentUserId?: string | null;
  authToken?: string | null;
  onOpenStore: (storeId: string) => void;
}

const IMAGE_STORY_DURATION_MS = 6000;

export function HighlightsCarousel({
  stores,
  currentUserId,
  authToken,
  onOpenStore,
}: HighlightsCarouselProps) {
  const { theme } = useZunetTheme();
  const isDark = theme === 'escuro';

  const viewerKey = useMemo(() => getOrCreateHighlightsViewerKey(currentUserId), [currentUserId]);

  const [apiStories, setApiStories] = useState<StoreStory[]>([]);
  const [firestoreStories, setFirestoreStories] = useState<StoreStory[]>([]);
  const [apiCampaigns, setApiCampaigns] = useState<HighlightCampaign[]>([]);
  const [firestoreCampaigns, setFirestoreCampaigns] = useState<HighlightCampaign[]>([]);
  const [viewedIds, setViewedIds] = useState<Set<string>>(() => new Set(loadCachedViewedStoryIds()));
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Fullscreen Stories viewer state
  const [viewerStoreId, setViewerStoreId] = useState<string | null>(null);
  const [storyIndex, setStoryIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const recordedViewsRef = useRef<Set<string>>(new Set());

  const loadHighlights = useCallback(async () => {
    try {
      const data = await fetchPublicHighlightsApi(viewerKey);
      setApiStories(data.stories);
      setApiCampaigns(data.campaigns);
      if (data.viewedStoryIds.length > 0) {
        setViewedIds((prev) => {
          const next = new Set(prev);
          data.viewedStoryIds.forEach((id) => next.add(id));
          saveCachedViewedStoryIds(next);
          return next;
        });
      }
    } catch {
      // Preserve last known state on transient network error
    }
  }, [viewerKey]);

  useEffect(() => {
    void loadHighlights();
    const poll = window.setInterval(() => {
      setNowTick(Date.now());
      if (document.visibilityState === 'visible') {
        void loadHighlights();
      }
    }, 20000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setNowTick(Date.now());
        void loadHighlights();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    const unsubStories = subscribeActiveStoriesFromFirestore(
      (list) => setFirestoreStories(list),
      () => {}
    );
    const unsubCampaigns = subscribeActiveHighlightCampaignsFromFirestore(
      (list) => setFirestoreCampaigns(list),
      () => {}
    );

    return () => {
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      unsubStories();
      unsubCampaigns();
    };
  }, [loadHighlights]);

  // Merge API (authoritative Express/SQLite) + Firestore streams without duplicates
  const mergedStories = useMemo(() => {
    const byId = new Map<string, StoreStory>();
    for (const s of firestoreStories) byId.set(s.id, s);
    for (const s of apiStories) byId.set(s.id, s);
    return Array.from(byId.values());
  }, [apiStories, firestoreStories]);

  const mergedCampaigns = useMemo(() => {
    const byId = new Map<string, HighlightCampaign>();
    for (const c of firestoreCampaigns) byId.set(c.id, c);
    for (const c of apiCampaigns) byId.set(c.id, c);
    return Array.from(byId.values());
  }, [apiCampaigns, firestoreCampaigns]);

  const entries: HighlightStoreEntry[] = useMemo(
    () =>
      buildHighlightStoreEntries({
        stores,
        stories: mergedStories,
        campaigns: mergedCampaigns,
        viewedStoryIds: viewedIds,
        nowMs: nowTick,
      }),
    [stores, mergedStories, mergedCampaigns, viewedIds, nowTick]
  );

  // Stores that have active stories (for continuous next/prev navigation inside fullscreen viewer)
  const storyEnabledEntries = useMemo(
    () => entries.filter((e) => e.stories.length > 0),
    [entries]
  );

  const activeEntryIndex = useMemo(
    () => (viewerStoreId ? storyEnabledEntries.findIndex((e) => e.store.id === viewerStoreId) : -1),
    [storyEnabledEntries, viewerStoreId]
  );

  const activeEntry = activeEntryIndex >= 0 ? storyEnabledEntries[activeEntryIndex] : null;
  const activeStory =
    activeEntry && activeEntry.stories[storyIndex] ? activeEntry.stories[storyIndex] : null;

  const markStoryViewed = useCallback(
    (story: StoreStory) => {
      setViewedIds((prev) => {
        if (prev.has(story.id)) return prev;
        const next = new Set(prev);
        next.add(story.id);
        saveCachedViewedStoryIds(next);
        return next;
      });

      if (recordedViewsRef.current.has(story.id)) return;
      recordedViewsRef.current.add(story.id);

      void recordStoryViewApi(story.id, viewerKey, authToken)
        .then((res) => {
          setApiStories((prev) =>
            prev.map((item) =>
              item.id === story.id ? { ...item, viewsCount: res.viewsCount } : item
            )
          );
        })
        .catch(() => {});

      void mirrorStoryViewInFirestore(story);
    },
    [viewerKey, authToken]
  );

  const handleCloseViewer = useCallback(() => {
    setViewerStoreId(null);
    setStoryIndex(0);
    setPaused(false);
    setProgress(0);
  }, []);

  const handleNextStory = useCallback(() => {
    if (!activeEntry) {
      handleCloseViewer();
      return;
    }
    if (storyIndex + 1 < activeEntry.stories.length) {
      setStoryIndex((i) => i + 1);
      setProgress(0);
      return;
    }
    if (activeEntryIndex + 1 < storyEnabledEntries.length) {
      const nextStore = storyEnabledEntries[activeEntryIndex + 1];
      setViewerStoreId(nextStore.store.id);
      setStoryIndex(0);
      setProgress(0);
      return;
    }
    handleCloseViewer();
  }, [activeEntry, activeEntryIndex, storyEnabledEntries, storyIndex, handleCloseViewer]);

  const handlePrevStory = useCallback(() => {
    if (!activeEntry) return;
    if (storyIndex > 0) {
      setStoryIndex((i) => i - 1);
      setProgress(0);
      return;
    }
    if (activeEntryIndex > 0) {
      const prevStore = storyEnabledEntries[activeEntryIndex - 1];
      setViewerStoreId(prevStore.store.id);
      setStoryIndex(Math.max(0, prevStore.stories.length - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [activeEntry, activeEntryIndex, storyEnabledEntries, storyIndex]);

  // Register view whenever a story becomes active in the fullscreen viewer
  useEffect(() => {
    if (activeStory) {
      markStoryViewed(activeStory);
    }
  }, [activeStory, markStoryViewed]);

  // Auto-advance timer for image stories
  useEffect(() => {
    if (!activeStory || paused || activeStory.mediaType === 'video') return;
    setProgress(0);
    const stepMs = 50;
    let elapsed = 0;
    const timer = window.setInterval(() => {
      elapsed += stepMs;
      const pct = Math.min(100, (elapsed / IMAGE_STORY_DURATION_MS) * 100);
      setProgress(pct);
      if (elapsed >= IMAGE_STORY_DURATION_MS) {
        window.clearInterval(timer);
        handleNextStory();
      }
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [activeStory, paused, handleNextStory]);

  // Sync video playback with pause/mute state
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !activeStory || activeStory.mediaType !== 'video') return;
    vid.muted = muted;
    if (paused) {
      vid.pause();
    } else {
      void vid.play().catch(() => {});
    }
  }, [activeStory, paused, muted]);

  // Keyboard navigation while fullscreen viewer is open
  useEffect(() => {
    if (!viewerStoreId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseViewer();
      else if (e.key === 'ArrowRight') handleNextStory();
      else if (e.key === 'ArrowLeft') handlePrevStory();
      else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewerStoreId, handleCloseViewer, handleNextStory, handlePrevStory]);

  const handleOpenStoreCircle = (entry: HighlightStoreEntry) => {
    if (entry.stories.length > 0) {
      const firstUnseenIdx = entry.stories.findIndex((s) => !viewedIds.has(s.id));
      setViewerStoreId(entry.store.id);
      setStoryIndex(firstUnseenIdx >= 0 ? firstUnseenIdx : 0);
      setPaused(false);
      setProgress(0);
      return;
    }
    onOpenStore(entry.store.id);
  };

  if (entries.length === 0) return null;

  return (
    <section className="pt-2 pb-1" aria-label="Destaques de lojas">
      <div className="px-4 flex items-center justify-between mb-2.5">
        <h2 className="text-[18px] font-semibold tracking-tight text-[var(--z-text-primary)]">
          Destaques
        </h2>
        <span className="hidden text-[13px] font-normal text-[var(--z-text-secondary)]">
          {entries.length} {entries.length === 1 ? 'loja' : 'lojas'}
        </span>
      </div>

      <div className="flex items-start gap-3.5 px-4 overflow-x-auto no-scrollbar pb-1">
        {entries.map((entry) => {
          const { store, hasUnseenStories, isSponsored, badges, activeStoriesCount } = entry;
          const ringClass = hasUnseenStories
            ? 'bg-gradient-to-tr from-[#B01E23] via-[#D92D20] to-[#F04438]'
            : isDark
            ? 'bg-[#3F3F46]'
            : 'bg-[#D4D4D8]';

          return (
            <button
              key={store.id}
              type="button"
              onClick={() => handleOpenStoreCircle(entry)}
              className="flex-none w-[86px] flex flex-col items-center text-center group focus:outline-none"
              aria-label={`Ver destaque de ${store.name}${isSponsored ? ' (Patrocinado)' : ''}`}
            >
              {/* Avatar circular com anel vermelho (novo) ou cinza (visualizado) */}
              <div className="relative">
                <div
                  className={`w-[74px] h-[74px] rounded-full p-[3px] transition-transform duration-150 group-active:scale-95 ${ringClass}`}
                >
                  <div
                    className={`w-full h-full rounded-full p-[2.5px] ${
                      isDark ? 'bg-[#121215]' : 'bg-white'
                    }`}
                  >
                    {resolveHighlightAvatarUrl(store) ? (
                      <img
                        src={resolveHighlightAvatarUrl(store)}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full rounded-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div
                        className={`w-full h-full rounded-full flex items-center justify-center text-[16px] font-semibold ${
                          hasUnseenStories
                            ? 'bg-[#FFF1F2] text-[#B01E23]'
                            : isDark
                            ? 'bg-[#27272A] text-[#E4E4E7]'
                            : 'bg-[#F4F4F5] text-[#3F3F46]'
                        }`}
                      >
                        {store.initials || store.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Selo automático: Bem avaliada (nota >= 4,8) */}
                {badges.topRated && (
                  <span
                    title={`Bem avaliada (${store.rating?.toFixed(1)})`}
                    className="absolute -top-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#FEF3C7] border-2 border-white text-[#D97706] flex items-center justify-center shadow-sm"
                  >
                    <Star size={12} className="fill-[#F59E0B] text-[#D97706]" />
                  </span>
                )}

                {/* Selo automático: Novo (< 30 dias) */}
                {badges.isNew && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-full bg-[#15803D] text-white text-[11px] font-semibold leading-none border-2 border-white shadow-sm whitespace-nowrap">
                    Novo
                  </span>
                )}

                {/* Indicador discreto de múltiplos Stories ativos */}
                {activeStoriesCount > 1 && !badges.isNew && (
                  <span className="absolute -bottom-0.5 right-0.5 px-1.5 py-0.5 rounded-full bg-[#B01E23] text-white text-[11px] font-semibold leading-none border-2 border-white">
                    {activeStoriesCount}
                  </span>
                )}
              </div>

              {/* Nome da loja limitado a duas linhas */}
              <span className="mt-2 w-full text-[13px] font-medium leading-[1.25] text-[var(--z-text-primary)] line-clamp-2 break-words">
                {store.name}
              </span>

              {/* Etiqueta visível Patrocinado */}
              {isSponsored && (
                <span className="mt-1 inline-block px-1.5 py-0.5 rounded bg-[#B01E23]/10 text-[#B01E23] text-[11px] font-semibold leading-none">
                  Patrocinado
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Visualizador de Stories em Tela Cheia */}
      {activeEntry && activeStory && (
        <div
          className="fixed inset-0 z-[95] bg-[#09090B] text-white flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={`Stories de ${activeEntry.store.name}`}
        >
          <div className="relative w-full h-full max-w-[460px] mx-auto flex flex-col bg-[#09090B] overflow-hidden sm:h-[94vh] sm:rounded-3xl sm:border sm:border-white/10">
            {/* Mídia principal (foto ou vídeo) */}
            <div className="absolute inset-0 bg-black flex items-center justify-center">
              {activeStory.mediaType === 'video' ? (
                <video
                  key={activeStory.id}
                  ref={videoRef}
                  src={activeStory.mediaUrl}
                  className="w-full h-full object-cover"
                  autoPlay
                  playsInline
                  muted={muted}
                  onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (v.duration && Number.isFinite(v.duration)) {
                      setProgress(Math.min(100, (v.currentTime / v.duration) * 100));
                    }
                  }}
                  onEnded={handleNextStory}
                />
              ) : (
                <img
                  key={activeStory.id}
                  src={activeStory.mediaUrl}
                  alt={activeStory.title}
                  className="w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/85 pointer-events-none" />
            </div>

            {/* Barras de progresso + cabeçalho da loja */}
            <div className="relative z-20 px-3.5 pt-3.5 pb-2">
              <div className="flex items-center gap-1.5 mb-3">
                {activeEntry.stories.map((st, idx) => {
                  const widthPct =
                    idx < storyIndex ? 100 : idx === storyIndex ? progress : 0;
                  return (
                    <div
                      key={st.id}
                      className="flex-1 h-[3px] rounded-full bg-white/30 overflow-hidden"
                    >
                      <div
                        className="h-full bg-white transition-[width] duration-75"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleCloseViewer();
                    onOpenStore(activeEntry.store.id);
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-left"
                >
                  <div className="w-10 h-10 rounded-full overflow-hidden border border-white/30 bg-[#18181B] flex items-center justify-center shrink-0">
                    {resolveHighlightAvatarUrl(activeEntry.store) ? (
                      <img
                        src={resolveHighlightAvatarUrl(activeEntry.store)}
                        alt={activeEntry.store.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-[14px] font-semibold text-white">
                        {activeEntry.store.initials}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[15px] font-semibold text-white truncate max-w-[170px]">
                        {activeEntry.store.name}
                      </span>
                      <span className="text-[13px] font-normal text-white/75">
                        {formatStoryRelativeTime(activeStory.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      {activeEntry.isSponsored && (
                        <span className="px-1.5 py-0.5 rounded bg-[#B01E23] text-white text-[12px] font-medium leading-none">
                          Patrocinado
                        </span>
                      )}
                      {activeEntry.badges.topRated && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 text-[12px] font-medium leading-none">
                          <Star size={11} className="fill-amber-400 text-amber-300" />
                          Bem avaliada ({activeEntry.store.rating?.toFixed(1)})
                        </span>
                      )}
                      {activeEntry.badges.isNew && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[12px] font-medium leading-none">
                          Novo
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeStory.mediaType === 'video' && (
                    <button
                      type="button"
                      onClick={() => setMuted((m) => !m)}
                      className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white"
                      aria-label={muted ? 'Ativar som' : 'Silenciar vídeo'}
                    >
                      {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPaused((p) => !p)}
                    className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white"
                    aria-label={paused ? 'Retomar Story' : 'Pausar Story'}
                  >
                    {paused ? <Play size={18} /> : <Pause size={18} />}
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseViewer}
                    className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/65 flex items-center justify-center text-white"
                    aria-label="Fechar Stories"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
            </div>

            {/* Zonas de toque esquerda/direita para avançar ou voltar */}
            <div className="relative z-10 flex-1 flex">
              <button
                type="button"
                onClick={handlePrevStory}
                aria-label="Story anterior"
                className="w-1/3 h-full flex items-center justify-start pl-2 opacity-0 hover:opacity-100 transition-opacity focus:outline-none"
              >
                <span className="w-9 h-9 rounded-full bg-black/40 flex items-center justify-center">
                  <ChevronLeft size={20} />
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? 'Retomar reprodução' : 'Pausar reprodução'}
                className="w-1/3 h-full focus:outline-none"
              />
              <button
                type="button"
                onClick={handleNextStory}
                aria-label="Próximo Story"
                className="w-1/3 h-full flex items-center justify-end pr-2 opacity-0 hover:opacity-100 transition-opacity focus:outline-none"
              >
                <span className="w-9 h-9 rounded-full bg-black/40 flex items-center justify-center">
                  <ChevronRight size={20} />
                </span>
              </button>
            </div>

            {/* Rodapé do Story: categoria, título, descrição, preço, visualizações e CTA */}
            <div className="relative z-20 px-4 pb-5 pt-3 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-sm text-[13px] font-medium text-white">
                  {STORY_CATEGORY_LABELS[activeStory.contentCategory] || 'Promoção'}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[13px] font-normal text-white/85">
                  <Eye size={14} />
                  {activeStory.viewsCount} {activeStory.viewsCount === 1 ? 'visualização' : 'visualizações'}
                </span>
              </div>

              <div>
                <h3 className="text-[20px] font-semibold leading-snug text-white">
                  {activeStory.title}
                </h3>
                {activeStory.caption && (
                  <p className="mt-1 text-[14px] font-normal leading-relaxed text-white/85 line-clamp-3">
                    {activeStory.caption}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                {typeof activeStory.price === 'number' && activeStory.price > 0 ? (
                  <div>
                    <span className="block text-[13px] text-white/75">Oferta no Story</span>
                    <span className="text-[22px] font-bold text-white">
                      {formatBRL(activeStory.price)}
                    </span>
                  </div>
                ) : (
                  <div className="text-[13px] text-white/80">
                    {activeEntry.store.neighborhood} • {activeEntry.store.city}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    handleCloseViewer();
                    onOpenStore(activeEntry.store.id);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#B01E23] hover:bg-[#96191D] text-white text-[15px] font-medium shadow-lg transition-colors active:scale-[0.98]"
                >
                  <StoreIcon size={17} />
                  {activeStory.ctaLabel || 'Ver loja'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
