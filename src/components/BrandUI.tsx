import React from 'react';
import { Store } from '../types';

export function ZunetLogo({
  size = 'md',
  dark = false,
  showWordmark = true,
  suffix,
}: {
  size?: 'sm' | 'md' | 'lg';
  dark?: boolean;
  allBrand?: boolean;
  showWordmark?: boolean;
  suffix?: string;
}) {
  const iconHeightClass =
    size === 'lg' ? 'h-[36px]' : size === 'sm' ? 'h-[28px]' : 'h-[32px]';
  const wordClass =
    size === 'lg'
      ? 'text-[26px] tracking-[-0.9px]'
      : size === 'sm'
      ? 'text-[19px] tracking-[-0.6px]'
      : 'text-[21px] tracking-[-0.7px]';

  const wordColor = dark ? 'text-[#FFFFFF]' : 'text-[#09090B]';

  return (
    <span className="inline-flex items-center gap-2 select-none leading-none">
      <img
        src="/assets/aistudio/logo-red_503d6ebf.svg"
        alt="ZUNET"
        className={`${iconHeightClass} w-auto object-contain shrink-0 ${
          dark ? 'brightness-0 invert' : ''
        }`}
      />

      {showWordmark && (
        <span className={`inline-flex items-baseline font-extrabold ${wordClass} ${wordColor}`}>
          <span>ZUNET</span>
          <span className={dark ? 'text-[#FDF2F3]' : 'text-[#A62632]'}>.</span>
          {suffix && (
            <span
              className={`ml-1.5 text-[11px] font-bold uppercase tracking-[0.06em] ${
                dark ? 'text-[#FFFFFF]/70' : 'text-[#52525B]'
              }`}
            >
              {suffix}
            </span>
          )}
        </span>
      )}
    </span>
  );
}

// Alias para compatibilidade com portais internos
export const KoraLogo = ZunetLogo;

export function StoreAvatar({
  store,
  size = 'lg',
}: {
  store: Pick<Store, 'initials' | 'accentInitial' | 'darkLogo' | 'name' | 'logoUrl'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'sm'
      ? 'w-11 h-11 rounded-xl text-[14px]'
      : size === 'md'
      ? 'w-12 h-12 rounded-xl text-[15px]'
      : 'w-[52px] h-[52px] rounded-2xl text-[17px]';

  if (store.logoUrl) {
    return (
      <div
        aria-label={`Logo ${store.name}`}
        className={`${dim} bg-[#FFFFFF] border border-[#E4E4E7] overflow-hidden flex items-center justify-center shrink-0 select-none`}
      >
        <img
          src={store.logoUrl}
          alt={`Logo ${store.name}`}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-label={`Logo ${store.name}`}
      className={`${dim} bg-[#09090B] text-[#FFFFFF] flex items-center justify-center font-extrabold tracking-[-0.4px] shrink-0 select-none`}
    >
      {store.initials.toUpperCase()}
    </div>
  );
}

export function VerifiedBadge() {
  return (
    <span
      title="Verificada"
      className="inline-flex items-center justify-center shrink-0"
    >
      <img
        src="/assets/aistudio/verificado_33616cc4.png"
        alt="Verificada"
        className="w-[14px] h-[14px] object-contain select-none"
      />
    </span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-[#FFFFFF] border border-[#E4E4E7] rounded-2xl px-5 py-8 text-center flex flex-col items-center">
      {icon && (
        <div className="w-12 h-12 rounded-2xl bg-[#FDF2F3] text-[#A62632] flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-[15px] font-bold text-[#09090B]">{title}</p>
      {description && (
        <p className="text-[13px] text-[#52525B] mt-1 max-w-[260px] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 w-full max-w-[240px]">{action}</div>}
    </div>
  );
}

export function MobileShell({
  children,
  bgClassName = 'bg-[#F8F8F9]',
}: {
  children: React.ReactNode;
  bgClassName?: string;
}) {
  return (
    <div className="h-dvh w-full bg-[#F8F8F9] sm:py-5 flex items-center justify-center overflow-hidden">
      <div
        className={`w-full max-w-[430px] h-full sm:h-[min(880px,calc(100dvh-2.5rem))] sm:rounded-[28px] sm:border sm:border-[#E4E4E7] ${bgClassName} relative flex flex-col overflow-hidden sm:shadow-[0_16px_48px_rgba(9,9,11,0.08)]`}
      >
        {children}
      </div>
    </div>
  );
}
