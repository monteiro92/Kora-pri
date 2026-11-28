import React from 'react';
import { ChevronRight, ShieldCheck, Sparkles, Wrench, Zap } from 'lucide-react';
import { getSafeBannerHref, isExternalBannerUrl } from '../services/bannersApi';

export interface BannerDisplayData {
  title: string;
  subtitle: string;
  ctaText: string;
  linkUrl: string;
  imageUrl: string;
  position: 1 | 2 | 3;
  updatedAt?: string;
}

const POSITION_THEME = {
  1: {
    gradient: 'from-[#991B1B] to-[#7F1D1D]',
    badge: 'Destaque ZUNET',
    glowClass: 'bg-[#FFFFFF]/20',
    iconBgClass: 'bg-[#FFFFFF]/15 backdrop-blur-md border-[#FFFFFF]/25',
    ctaClass: 'bg-[#FFFFFF] text-[#991B1B] hover:bg-[#FEF2F2]',
    Icon: Wrench,
  },
  2: {
    gradient: 'from-[#0F172A] to-[#1E293B]',
    badge: 'Oferta Especial',
    glowClass: 'bg-[#A61C28]/35',
    iconBgClass: 'bg-[#A61C28] border-[#FFFFFF]/20',
    ctaClass: 'bg-[#FFFFFF] text-[#0F172A] hover:bg-[#F3F4F6]',
    Icon: Zap,
  },
  3: {
    gradient: 'from-[#164E63] to-[#1E3A5F]',
    badge: 'Proteção ZUNET',
    glowClass: 'bg-[#38BDF8]/25',
    iconBgClass: 'bg-[#FFFFFF]/15 backdrop-blur-md border-[#FFFFFF]/25',
    ctaClass: 'bg-[#FFFFFF] text-[#164E63] hover:bg-[#F0F9FF]',
    Icon: ShieldCheck,
  },
} as const;

export function HomeBannerCard({
  banner,
  preview = false,
  onNavigate,
}: {
  banner: BannerDisplayData;
  preview?: boolean;
  onNavigate?: (linkUrl: string) => void;
}) {
  const theme = POSITION_THEME[banner.position] ?? POSITION_THEME[1];
  const ThemeIcon = theme.Icon;
  const rawImageUrl = banner.imageUrl?.trim() ?? '';
  const hasImage = rawImageUrl.length > 0;
  const resolvedImageSrc =
    hasImage &&
    rawImageUrl.startsWith('/uploads/banners/') &&
    banner.updatedAt
      ? `${rawImageUrl}?v=${encodeURIComponent(banner.updatedAt)}`
      : rawImageUrl;
  const safeHref = getSafeBannerHref(banner.linkUrl);
  const isExternal = isExternalBannerUrl(banner.linkUrl);

  const handleActivate = () => {
    if (preview) return;
    if (onNavigate) {
      onNavigate(safeHref ?? '');
    }
  };

  const content = (
    <div
      data-theme-static="true"
      className={`relative overflow-hidden w-full min-h-[144px] px-4 py-4 text-left text-[#FFFFFF] flex items-center justify-between gap-3 ${
        hasImage ? 'bg-[#111827]' : `bg-gradient-to-br ${theme.gradient}`
      }`}
    >
      {/* Imagem de fundo real (quando cadastrada via upload) */}
      {hasImage ? (
        <>
          <img
            key={resolvedImageSrc}
            src={resolvedImageSrc}
            alt={banner.title || 'Banner promocional ZUNET'}
            decoding="async"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09090B]/85 via-[#09090B]/60 to-[#09090B]/25"
          />
        </>
      ) : (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 banner-dot-pattern opacity-65"
          />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -right-8 -top-10 w-36 h-36 rounded-full blur-2xl ${theme.glowClass}`}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-7 -bottom-10 w-32 h-32 rounded-full border border-[#FFFFFF]/15 bg-[#FFFFFF]/[0.05]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-12 -bottom-14 w-44 h-44 rounded-full border border-[#FFFFFF]/10"
          />
        </>
      )}

      {/* Conteúdo textual + CTA */}
      <div className="relative z-10 min-w-0 flex-1">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFFFFF]/15 border border-[#FFFFFF]/25 text-[13px] font-semibold uppercase tracking-[0.06em] text-[#FFFFFF] backdrop-blur-xs">
          <Sparkles size={10.5} strokeWidth={2.2} className="shrink-0" />
          <span>{theme.badge}</span>
        </span>

        <div className="text-[18px] font-semibold tracking-[-0.01em] leading-snug mt-1.5 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
          {banner.title || 'Título do banner'}
        </div>

        {banner.subtitle && (
          <div className="text-[13px] mt-1 text-[#FFFFFF]/92 leading-snug line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]">
            {banner.subtitle}
          </div>
        )}

        {banner.ctaText && (
          <span
            className={`mt-2.5 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-[13px] font-semibold shadow-sm transition-all ${theme.ctaClass}`}
          >
            <span>{banner.ctaText}</span>
            <ChevronRight size={13} strokeWidth={2.5} />
          </span>
        )}
      </div>

      {/* Ícone decorativo quando não há imagem de fundo */}
      {!hasImage && (
        <div
          className={`relative z-10 w-12 h-12 rounded-2xl border shadow-[0_8px_20px_rgba(0,0,0,0.18)] flex items-center justify-center shrink-0 ${theme.iconBgClass}`}
        >
          <ThemeIcon size={21} strokeWidth={2} className="text-[#FFFFFF]" />
        </div>
      )}
    </div>
  );

  if (preview) {
    return (
      <div className="w-full rounded-2xl overflow-hidden shadow-[0_10px_24px_rgba(17,24,39,0.12)]">
        {content}
      </div>
    );
  }

  if (isExternal && safeHref) {
    return (
      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        className="block shrink-0 w-full active:opacity-95 transition-opacity"
      >
        {content}
      </a>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={handleActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      }}
      className="shrink-0 w-full active:opacity-95 transition-opacity cursor-pointer"
    >
      {content}
    </div>
  );
}
