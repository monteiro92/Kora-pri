import React from 'react';
import { ShieldCheck, Smartphone, Zap } from 'lucide-react';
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
    bgClass: 'zunet-promo-banner-bg',
    defaultTag: 'ZUNET • ACESSÓRIOS & PEÇAS',
    Icon: Smartphone,
  },
  2: {
    bgClass: 'bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#09090B]',
    defaultTag: 'ZUNET • OFERTA ESPECIAL',
    Icon: Zap,
  },
  3: {
    bgClass: 'bg-gradient-to-br from-[#164E63] via-[#1E3A5F] to-[#0F172A]',
    defaultTag: 'ZUNET • PROTEÇÃO & SERVIÇOS',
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
  const topTag = banner.ctaText?.trim() || theme.defaultTag;
  const trimmedSubtitle = banner.subtitle?.trim() || '';
  const trimmedTitle = banner.title?.trim() || 'Tudo para o seu celular perto de você';

  const handleActivate = () => {
    if (preview) return;
    if (onNavigate) {
      onNavigate(safeHref ?? '');
    }
  };

  const content = (
    <div
      data-theme-static="true"
      className={`group relative overflow-hidden w-full px-4 py-3.5 sm:px-5 sm:py-4 text-left text-white flex items-center justify-between gap-3 transition-[transform,filter] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        hasImage ? 'bg-[#111827] min-h-[104px]' : theme.bgClass
      } ${!preview ? 'hover:brightness-[1.06] active:scale-[0.99]' : ''}`}
    >
      {/* Imagem de fundo real (quando cadastrada pelo Admin Master) */}
      {hasImage ? (
        <>
          <img
            key={resolvedImageSrc}
            src={resolvedImageSrc}
            alt={trimmedTitle}
            decoding="async"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 w-full h-full object-cover"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#09090B]/85 via-[#09090B]/58 to-[#09090B]/25"
          />
        </>
      ) : (
        <>
          {/* Brilho sutil de profundidade no canto superior esquerdo */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -left-10 w-40 h-40 rounded-full bg-white/[0.08] blur-2xl"
          />

          {/* Reflexo diagonal contínuo (shimmer) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-[44%] zunet-promo-shimmer-beam"
          />
        </>
      )}

      {/* Conteúdo à esquerda: Tag glassmorphism + Título + Complemento opcional */}
      <div className="relative z-10 min-w-0 flex-1 flex flex-col items-start gap-2">
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/[0.16] backdrop-blur-md border border-white/[0.22] text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] leading-none text-white whitespace-nowrap max-w-full truncate shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
          {topTag}
        </span>

        <div
          className={`w-full text-white font-extrabold tracking-[-0.025em] drop-shadow-[0_1px_2px_rgba(0,0,0,0.32)] ${
            trimmedSubtitle
              ? 'text-[16px] sm:text-[18px] leading-[1.2] line-clamp-2'
              : 'text-[clamp(12px,3.35vw,17px)] sm:text-[17px] leading-[1.2] whitespace-nowrap truncate'
          }`}
        >
          {trimmedTitle}
        </div>

        {trimmedSubtitle && (
          <div className="text-[13px] text-white/90 font-normal leading-snug line-clamp-2 drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)] -mt-0.5">
            {trimmedSubtitle}
          </div>
        )}
      </div>

      {/* Container de ícone glassmorphism à direita com animação suave */}
      {!hasImage && (
        <div
          aria-hidden="true"
          className="relative z-10 w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-[16px] bg-white/[0.16] backdrop-blur-md border border-white/[0.24] flex items-center justify-center zunet-promo-icon-float transition-transform duration-200 group-hover:scale-105"
        >
          <ThemeIcon
            className="w-6 h-6 sm:w-7 sm:h-7 text-white drop-shadow-[0_2px_6px_rgba(127,29,29,0.35)]"
            strokeWidth={1.9}
          />
        </div>
      )}
    </div>
  );

  if (preview) {
    return (
      <div className="w-full rounded-[20px] overflow-hidden shadow-[0_10px_25px_-5px_rgba(185,28,28,0.35)]">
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
        className="block shrink-0 w-full transition-transform duration-200 hover:-translate-y-0.5"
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
      className="shrink-0 w-full cursor-pointer transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85"
    >
      {content}
    </div>
  );
}
