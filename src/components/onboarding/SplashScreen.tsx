import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
  cityName?: string;
}

export function SplashScreen({
  onFinish,
  durationMs = 2500,
  cityName = 'Balsas',
}: SplashScreenProps) {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const fadeDelay = Math.max(400, durationMs - 380);
    const fadeTimer = window.setTimeout(() => {
      setFadingOut(true);
    }, fadeDelay);

    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(finishTimer);
    };
  }, [onFinish, durationMs]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#FFFFFF] sm:bg-[#F8F8F9] sm:py-5 transition-opacity duration-400 ease-out ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="w-full sm:max-w-[430px] h-full sm:h-[min(880px,calc(100dvh-2.5rem))] sm:rounded-[28px] sm:border sm:border-[#E4E4E7] bg-[#F9FAFB] relative flex flex-col items-center justify-center px-8 text-center select-none overflow-hidden sm:shadow-[0_16px_48px_rgba(9,9,11,0.08)]">
        {/* Ícone circular flutuante com borda suave em bordô */}
        <div className="animate-zunet-float w-[104px] h-[104px] rounded-full bg-[#FFFFFF] border-2 border-[#A61C28]/25 shadow-[0_14px_34px_rgba(166,28,40,0.12)] flex items-center justify-center p-5">
          <img
            src="/assets/aistudio/logo-red_503d6ebf.svg"
            alt="Logo ZUNET"
            className="w-full h-full object-contain"
          />
        </div>

        {/* Tipografia ZUNET. */}
        <div className="mt-6 inline-flex items-baseline font-extrabold text-[34px] tracking-[-1.2px] leading-none">
          <span className="text-[#030712]">ZUNET</span>
          <span className="text-[#A61C28]">.</span>
        </div>

        {/* Mensagem dinâmica */}
        <p className="mt-3 text-[14px] font-medium text-[#52525B] tracking-[-0.1px] max-w-[260px]">
          A procurar as melhores lojas em {cityName}...
        </p>

        {/* Barra de progresso animada em bordô (2,5s) */}
        <div
          className="mt-7 w-[210px] h-[5px] rounded-full bg-[#E4E4E7] overflow-hidden"
          role="progressbar"
          aria-label="Carregando ZUNET"
        >
          <div
            className="h-full rounded-full bg-[#A61C28] animate-zunet-progress"
            style={{ animationDuration: `${durationMs}ms` }}
          />
        </div>
      </div>
    </div>
  );
}
