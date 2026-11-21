import React, { useEffect } from 'react';
import { MobileShell } from '../BrandUI';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
}

export function SplashScreen({
  onFinish,
  durationMs = 2000,
}: SplashScreenProps) {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onFinish();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [onFinish, durationMs]);

  return (
    <MobileShell bgClassName="bg-[var(--brand)]">
      <div className="flex-1 min-h-0 flex flex-col items-center justify-between px-6 py-12 text-white select-none">
        <div className="h-6" aria-hidden="true" />

        <div className="flex flex-col items-center text-center">
          <div className="text-[84px] font-extrabold tracking-[-4.5px] leading-none text-white">
            kora.
          </div>
          <p className="mt-4 text-[16px] font-medium text-white/95 tracking-[-0.2px]">
            Lojas e assistências da sua cidade
          </p>
        </div>

        <div
          className="flex items-center justify-center gap-2 pb-4"
          role="status"
          aria-label="Carregando"
        >
          <span className="w-2 h-2 rounded-full bg-white/45 animate-pulse" />
          <span className="w-7 h-2 rounded-full bg-white" />
          <span className="w-2 h-2 rounded-full bg-white/45 animate-pulse" />
        </div>
      </div>
    </MobileShell>
  );
}
