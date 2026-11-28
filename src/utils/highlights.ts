import {
  HighlightCampaign,
  HighlightStoreEntry,
  Store,
  StoreHighlightBadges,
  StoreStory,
  StoryContentCategory,
} from '../types';

export const STORY_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const NEW_STORE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const TOP_RATED_THRESHOLD = 4.8;

export const STORY_CATEGORY_LABELS: Record<StoryContentCategory, string> = {
  celular: 'Celular',
  acessorio: 'Acessório',
  promocao: 'Promoção',
  servico: 'Serviço',
  oferta: 'Oferta',
};

export function isStoryActiveNow(story: StoreStory, nowMs = Date.now()): boolean {
  if (!story.active) return false;
  const expiresMs = Date.parse(story.expiresAt);
  if (Number.isNaN(expiresMs)) return false;
  return expiresMs > nowMs;
}

export function isCampaignActiveNow(
  campaign: HighlightCampaign,
  nowMs = Date.now()
): boolean {
  if (campaign.status !== 'ativa') return false;
  const startsMs = Date.parse(campaign.startsAt);
  const endsMs = Date.parse(campaign.endsAt);
  if (Number.isNaN(startsMs) || Number.isNaN(endsMs)) return false;
  return startsMs <= nowMs && nowMs <= endsMs;
}

export function computeStoreHighlightBadges(
  store: Pick<Store, 'rating' | 'createdAt'>,
  nowMs = Date.now()
): StoreHighlightBadges {
  const topRated =
    typeof store.rating === 'number' &&
    Number.isFinite(store.rating) &&
    store.rating >= TOP_RATED_THRESHOLD;

  const createdMs = Date.parse(store.createdAt);
  const isNew =
    !Number.isNaN(createdMs) &&
    createdMs <= nowMs &&
    nowMs - createdMs < NEW_STORE_WINDOW_MS;

  return { topRated, isNew };
}

export function formatStoryRelativeTime(iso: string, nowMs = Date.now()): string {
  const createdMs = Date.parse(iso);
  if (Number.isNaN(createdMs)) return 'agora';
  const diffMin = Math.max(0, Math.floor((nowMs - createdMs) / 60000));
  if (diffMin < 1) return 'agora';
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  return 'expirado';
}

export function formatStoryRemainingTime(expiresAt: string, nowMs = Date.now()): string {
  const expiresMs = Date.parse(expiresAt);
  if (Number.isNaN(expiresMs) || expiresMs <= nowMs) return 'Expirado';
  const diffMin = Math.max(1, Math.ceil((expiresMs - nowMs) / 60000));
  if (diffMin < 60) return `Expira em ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `Expira em ${hours}h ${mins}min` : `Expira em ${hours}h`;
}

export function buildHighlightStoreEntries(params: {
  stores: Store[];
  stories: StoreStory[];
  campaigns: HighlightCampaign[];
  viewedStoryIds: ReadonlySet<string>;
  nowMs?: number;
}): HighlightStoreEntry[] {
  const nowMs = params.nowMs ?? Date.now();

  // Deduplicate active stores strictly by ID
  const uniqueStores = new Map<string, Store>();
  for (const store of params.stores) {
    if (store.status !== 'ativa') continue;
    if (!uniqueStores.has(store.id)) {
      uniqueStores.set(store.id, store);
    }
  }

  // Group non-expired active stories by storeId (newest first or chronological inside viewer)
  const storiesByStore = new Map<string, StoreStory[]>();
  const seenStoryIds = new Set<string>();
  for (const story of params.stories) {
    if (seenStoryIds.has(story.id)) continue;
    seenStoryIds.add(story.id);
    if (!isStoryActiveNow(story, nowMs)) continue;
    const list = storiesByStore.get(story.storeId) ?? [];
    list.push(story);
    storiesByStore.set(story.storeId, list);
  }
  for (const list of storiesByStore.values()) {
    list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  // Pick the highest-priority currently active campaign per storeId
  const activeCampaignByStore = new Map<string, HighlightCampaign>();
  for (const camp of params.campaigns) {
    if (!isCampaignActiveNow(camp, nowMs)) continue;
    const existing = activeCampaignByStore.get(camp.storeId);
    if (
      !existing ||
      camp.position < existing.position ||
      (camp.position === existing.position && camp.priority > existing.priority)
    ) {
      activeCampaignByStore.set(camp.storeId, camp);
    }
  }

  const entries: HighlightStoreEntry[] = [];
  for (const store of uniqueStores.values()) {
    const storeStories = storiesByStore.get(store.id) ?? [];
    const campaign = activeCampaignByStore.get(store.id) ?? null;
    const hasUnseenStories = storeStories.some(
      (s) => !params.viewedStoryIds.has(s.id)
    );
    const badges = computeStoreHighlightBadges(store, nowMs);

    entries.push({
      store,
      stories: storeStories,
      activeStoriesCount: storeStories.length,
      hasUnseenStories,
      isSponsored: Boolean(campaign),
      campaign,
      badges,
    });
  }

  // Ordering rule:
  // 1) Sponsored stores first (ordered by position ASC, priority DESC)
  // 2) Then stores with unseen stories, then stores with viewed stories, then remaining active stores
  entries.sort((a, b) => {
    if (a.isSponsored && b.isSponsored) {
      const posDiff = (a.campaign?.position ?? 999) - (b.campaign?.position ?? 999);
      if (posDiff !== 0) return posDiff;
      const prioDiff = (b.campaign?.priority ?? 0) - (a.campaign?.priority ?? 0);
      if (prioDiff !== 0) return prioDiff;
      return a.store.name.localeCompare(b.store.name, 'pt-BR');
    }
    if (a.isSponsored !== b.isSponsored) return a.isSponsored ? -1 : 1;

    if (a.hasUnseenStories !== b.hasUnseenStories) {
      return a.hasUnseenStories ? -1 : 1;
    }
    if ((a.activeStoriesCount > 0) !== (b.activeStoriesCount > 0)) {
      return a.activeStoriesCount > 0 ? -1 : 1;
    }
    const latestA = a.stories.length > 0 ? Date.parse(a.stories[a.stories.length - 1].createdAt) : 0;
    const latestB = b.stories.length > 0 ? Date.parse(b.stories[b.stories.length - 1].createdAt) : 0;
    if (latestA !== latestB) return latestB - latestA;

    const ratingA = a.store.rating ?? 0;
    const ratingB = b.store.rating ?? 0;
    if (ratingA !== ratingB) return ratingB - ratingA;

    return a.store.name.localeCompare(b.store.name, 'pt-BR');
  });

  return entries;
}
