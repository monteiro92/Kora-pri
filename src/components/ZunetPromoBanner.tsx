import React from 'react';
import { Smartphone } from 'lucide-react';

export interface ZunetPromoBannerProps {
  onClick?: () => void;
  className?: string;
}

export function ZunetPromoBanner({ onClick, className = '' }: ZunetPromoBannerProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-theme-static="true"
      aria-label="ZUNET Acessórios e Peças — Tudo para o seu celular perto de você"
      className={`group relative w-full overflow-hidden rounded-[20px] zunet-promo-banner-bg px-4 py-3.5 sm:px-5 sm:py-4 text-left text-white flex items-center justify-between gap-3 transition-[transform,filter,box-shadow] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-0.5 hover:brightness-[1.06] active:scale-[0.985] active:brightness-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/85 focus-visible:ring-offset-2 focus-visible:ring-offset-[#991b1b] select-none ${className}`}
    >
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

      {/* Conteúdo à esquerda: Tag glassmorphism + Título em linha única */}
      <div className="relative z-10 min-w-0 flex-1 flex flex-col items-start gap-2">
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/[0.16] backdrop-blur-md border border-white/[0.22] text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.08em] leading-none text-white whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
          ZUNET • ACESSÓRIOS &amp; PEÇAS
        </span>

        <span className="block w-full text-white font-extrabold text-[clamp(12px,3.35vw,17px)] sm:text-[17px] leading-[1.2] tracking-[-0.025em] whitespace-nowrap truncate drop-shadow-[0_1px_2px_rgba(127,29,29,0.35)]">
          Tudo para o seu celular perto de você
        </span>
      </div>

      {/* Container de ícone glassmorphism à direita com animação suave */}
      <div
        aria-hidden="true"
        className="relative z-10 w-12 h-12 sm:w-14 sm:h-14 shrink-0 rounded-[16px] bg-white/[0.16] backdrop-blur-md border border-white/[0.24] flex items-center justify-center zunet-promo-icon-float transition-transform duration-200 group-hover:scale-105"
      >
        <Smartphone
          className="w-6 h-6 sm:w-7 sm:h-7 text-white drop-shadow-[0_2px_6px_rgba(127,29,29,0.35)]"
          strokeWidth={1.9}
        />
      </div>
    </button>
  );
}
