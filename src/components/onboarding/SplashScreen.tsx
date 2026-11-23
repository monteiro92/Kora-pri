import React, { useEffect } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
  cityName?: string;
}

export function SplashScreen({
  onFinish,
  durationMs = 3200,
}: SplashScreenProps) {
  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', '#0D0204');
    }

    const restoreThemeTimer = window.setTimeout(() => {
      if (themeMeta) {
        themeMeta.setAttribute('content', '#FFFFFF');
      }
      document.body.style.backgroundColor = '#F8F8F9';
    }, Math.max(2650, durationMs - 550));

    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      window.clearTimeout(restoreThemeTimer);
      window.clearTimeout(finishTimer);
      if (themeMeta) {
        themeMeta.setAttribute('content', '#FFFFFF');
      }
      document.body.style.backgroundColor = '#F8F8F9';
    };
  }, [onFinish, durationMs]);

  return (
    <div
      role="status"
      aria-label="Iniciando ZUNET"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D0204] select-none overflow-hidden zunet-splash-exit"
    >
      {/* Palco Full-Viewport Mobile-First */}
      <div className="relative w-full h-full zunet-splash-stage flex items-center justify-center overflow-hidden">
        {/* Halo atmosférico carmesim central */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute w-[420px] h-[420px] rounded-full zunet-splash-ambient-glow"
        />

        {/* FASE 1 (0.0s - 1.2s): 3 Ondas Orgânicas Concêntricas Translúcidas (SVG) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <svg
            viewBox="0 0 420 420"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-[390px] h-[390px] max-w-[96vw] max-h-[96vw] overflow-visible"
          >
            <defs>
              <linearGradient id="zunetWaveGradOuter" x1="40" y1="40" x2="380" y2="380" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#9E0E1D" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#FB7185" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#9E0E1D" stopOpacity="0.7" />
              </linearGradient>
              <linearGradient id="zunetWaveGradMid" x1="360" y1="60" x2="70" y2="350" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" stopOpacity="0.78" />
                <stop offset="55%" stopColor="#9E0E1D" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#FB7185" stopOpacity="0.35" />
              </linearGradient>
              <linearGradient id="zunetWaveGradInner" x1="120" y1="100" x2="300" y2="320" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#FB7185" stopOpacity="0.92" />
                <stop offset="60%" stopColor="#E11D48" stopOpacity="0.58" />
                <stop offset="100%" stopColor="#9E0E1D" stopOpacity="0.82" />
              </linearGradient>
              <filter id="zunetWaveGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Onda Orgânica 1 (Externa) */}
            <g className="origin-center zunet-wave-outer" filter="url(#zunetWaveGlow)">
              <path
                d="M212 34C298 30 378 96 384 198C390 296 312 380 210 384C112 388 38 312 34 212C30 116 122 38 212 34Z"
                fill="#9E0E1D"
                fillOpacity="0.06"
                stroke="url(#zunetWaveGradOuter)"
                strokeWidth="1.8"
              />
            </g>

            {/* Onda Orgânica 2 (Intermediária) */}
            <g className="origin-center zunet-wave-mid" filter="url(#zunetWaveGlow)">
              <path
                d="M206 78C276 74 338 128 342 204C346 278 286 340 212 342C138 344 78 286 76 210C74 134 138 82 206 78Z"
                fill="#9E0E1D"
                fillOpacity="0.09"
                stroke="url(#zunetWaveGradMid)"
                strokeWidth="1.9"
              />
            </g>

            {/* Onda Orgânica 3 (Interna) */}
            <g className="origin-center zunet-wave-inner" filter="url(#zunetWaveGlow)">
              <path
                d="M214 126C262 124 298 160 296 210C294 260 256 296 206 294C158 292 122 256 124 206C126 158 166 128 214 126Z"
                fill="#FB7185"
                fillOpacity="0.08"
                stroke="url(#zunetWaveGradInner)"
                strokeWidth="2"
              />
            </g>
          </svg>
        </div>

        {/* FASE 2 (1.2s - 1.7s): Duas faíscas de luz branca convergindo no centro exato */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          {/* Faísca 1 (Superior-Esquerda -> Centro) */}
          <span className="absolute w-2.5 h-2.5 rounded-full bg-[#FFFFFF] shadow-[0_0_16px_4px_rgba(255,255,255,0.95),0_0_28px_8px_rgba(251,113,133,0.75)] zunet-spark-left" />
          {/* Faísca 2 (Inferior-Direita -> Centro) */}
          <span className="absolute w-2.5 h-2.5 rounded-full bg-[#FFFFFF] shadow-[0_0_16px_4px_rgba(255,255,255,0.95),0_0_28px_8px_rgba(251,113,133,0.75)] zunet-spark-right" />
          {/* Clarão radial na convergência */}
          <span className="absolute w-24 h-24 rounded-full zunet-core-flash" />
        </div>

        {/* FASES 2, 3 e 4: Ícone ZUNET Branco Puro + Deslizamento Spring + Tipografia "ZUNET." */}
        <div className="relative z-10 flex items-center justify-center zunet-lockup-exit">
          <div className="inline-flex items-center gap-[12px]">
            {/* Ícone ZUNET em branco puro (começa no centro exato +77px e desliza com spring para 0px) */}
            <div className="w-[66px] h-[52px] shrink-0 zunet-badge-slide">
              <div className="relative w-full h-full flex items-center justify-center zunet-blob-reveal">
                <img
                  src="/assets/aistudio/logo-red_503d6ebf.svg"
                  alt="Ícone ZUNET"
                  className="relative z-10 w-[64px] h-[46px] object-contain brightness-0 invert zunet-icon-reveal drop-shadow-[0_6px_22px_rgba(255,255,255,0.28)]"
                />
              </div>
            </div>

            {/* Tipografia Bold Branca "ZUNET." com ponto final em vermelho coral #FF4D5E */}
            <div className="w-[140px] text-left overflow-visible zunet-wordmark-reveal">
              <div className="inline-flex items-baseline font-extrabold text-[36px] tracking-[-1.3px] leading-none">
                <span className="text-[#FFFFFF] drop-shadow-[0_4px_18px_rgba(0,0,0,0.35)]">
                  ZUNET
                </span>
                <span className="text-[#FF4D5E] zunet-dot-pop drop-shadow-[0_0_12px_rgba(255,77,94,0.65)]">
                  .
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
