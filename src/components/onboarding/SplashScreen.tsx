import React, { useEffect } from 'react';
import { MobileShell, ZunetLogo } from '../BrandUI';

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
    <MobileShell bgClassName="bg-[#A62632]">
      <div className="flex-1 min-h-0 flex flex-col items-center justify-between px-6 py-12 text-[#FFFFFF] select-none">
        <div className="h-6" aria-hidden="true" />

        <div className="flex flex-col items-center text-center">
          <div className="scale-125 mb-3">
            <ZunetLogo size="lg" dark />
          </div>
          <p className="mt-3 text-[15px] font-medium text-[#FFFFFF]/90 tracking-[-0.1px]">
            Lojas e assistências da sua cidade
          </p>
        </div>

        <div
          className="flex items-center justify-center gap-2 pb-4"
          role="status"
          aria-label="Carregando"
        >
          <span className="w-2 h-2 rounded-full bg-[#FFFFFF]/45 animate-pulse" />
          <span className="w-7 h-2 rounded-full bg-[#FFFFFF]" />
          <span className="w-2 h-2 rounded-full bg-[#FFFFFF]/45 animate-pulse" />
        </div>
      </div>
    </MobileShell>
  );
}
