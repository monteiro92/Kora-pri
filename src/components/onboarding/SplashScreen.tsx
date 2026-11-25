import React, { useEffect } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
  cityName?: string;
}

const OPENING_TILES = [
  {
    id: 'lojas',
    label: 'Lojas',
    posClass: 'zunet-open-tile-1',
    icon: (
      <svg
        width="38"
        height="38"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 10.5L12 4l8 6.5V20H4z" />
        <path d="M10 20v-5h4v5" />
      </svg>
    ),
  },
  {
    id: 'assistencias',
    label: 'Assistências',
    posClass: 'zunet-open-tile-2',
    icon: (
      <svg
        width="38"
        height="38"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M14.7 6.3a4 4 0 0 0 4.9 4.9L20 11.6 12.6 19a2.1 2.1 0 0 1-3-3L17 8.6z" />
        <path d="M14.7 6.3L17 4l3 3-2.3 2.3" />
      </svg>
    ),
  },
  {
    id: 'acessorios',
    label: 'Acessórios',
    posClass: 'zunet-open-tile-3',
    icon: (
      <svg
        width="38"
        height="38"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
        <rect x="3" y="14" width="4" height="6" rx="1.5" />
        <rect x="17" y="14" width="4" height="6" rx="1.5" />
      </svg>
    ),
  },
  {
    id: 'tela',
    label: 'Tela',
    posClass: 'zunet-open-tile-4',
    icon: (
      <svg
        width="38"
        height="38"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="7" y="3" width="10" height="18" rx="2.5" />
        <path d="M11 18h2" />
      </svg>
    ),
  },
  {
    id: 'bateria',
    label: 'Bateria',
    posClass: 'zunet-open-tile-5',
    icon: (
      <svg
        width="38"
        height="38"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="7" width="16" height="10" rx="2.5" />
        <path d="M21 10.5v3M11.5 9.5L9.5 12.5h3l-2 2.5" />
      </svg>
    ),
  },
];

export function SplashScreen({
  onFinish,
  durationMs = 4800,
}: SplashScreenProps) {
  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', '#7A1D1D');
    }

    const restoreThemeTimer = window.setTimeout(() => {
      if (themeMeta) {
        themeMeta.setAttribute('content', '#B91C1C');
      }
      document.documentElement.style.backgroundColor = '#B91C1C';
      document.body.style.backgroundColor = '#B91C1C';
    }, Math.max(3800, durationMs - 650));

    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      window.clearTimeout(restoreThemeTimer);
      window.clearTimeout(finishTimer);
      document.documentElement.style.backgroundColor = '#B91C1C';
      document.body.style.backgroundColor = '#B91C1C';
    };
  }, [onFinish, durationMs]);

  return (
    <div
      role="status"
      aria-label="Iniciando ZUNET"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C0A0B] select-none overflow-hidden zunet-open-overlay"
    >
      {/* Palco full-viewport com gradiente radial carmesim da abertura */}
      <div className="relative w-full h-full zunet-open-stage flex flex-col items-center justify-center overflow-hidden">
        {/* Partículas sutis cintilantes */}
        <span aria-hidden="true" className="zunet-open-dot zunet-open-dot-1" />
        <span aria-hidden="true" className="zunet-open-dot zunet-open-dot-2" />
        <span aria-hidden="true" className="zunet-open-dot zunet-open-dot-3" />
        <span aria-hidden="true" className="zunet-open-dot zunet-open-dot-4" />
        <span aria-hidden="true" className="zunet-open-dot zunet-open-dot-5" />
        <span aria-hidden="true" className="zunet-open-dot zunet-open-dot-6" />

        {/* Container centralizado mobile-first */}
        <div className="relative w-full max-w-[390px] h-full max-h-[844px] flex flex-col items-center">
          {/* Título e subtítulo da abertura */}
          <div className="zunet-open-ttl absolute left-0 right-0 top-[max(56px,9.5dvh)] px-6 text-center z-10">
            <h1 className="text-[30px] sm:text-[32px] font-extrabold tracking-[-0.02em] leading-[1.12] text-[#FFFFFF]">
              Precisou? Encontrou!
            </h1>
            <p className="mt-2 text-[15px] sm:text-[16px] leading-[1.35] text-[#FFFFFF]/88">
              Celulares, acessórios e assistências perto de você.
            </p>
          </div>

          {/* Constelação dos 5 ícones + anel de impacto + logo ZUNET. */}
          <div className="zunet-open-constellation relative w-full flex-1 mt-[72px]">
            {OPENING_TILES.map((tile) => (
              <div key={tile.id} className={`zunet-open-tile ${tile.posClass}`}>
                <div className="zunet-open-tile-icon">{tile.icon}</div>
                <span className="text-[15px] font-semibold text-[#FFFFFF] leading-none">
                  {tile.label}
                </span>
              </div>
            ))}

            {/* Anel luminoso de impacto na convergência */}
            <div aria-hidden="true" className="zunet-open-ring" />

            {/* Revelação tipográfica ZUNET. */}
            <div className="zunet-open-logo text-[52px] font-extrabold tracking-[-0.03em] leading-none text-[#FFFFFF]">
              ZUNET<span className="text-[#FFD2CC]">.</span>
            </div>
          </div>
        </div>

        {/* Transição circular suave para a tela inicial do app */}
        <div aria-hidden="true" className="zunet-open-wipe pointer-events-none" />
      </div>
    </div>
  );
}
