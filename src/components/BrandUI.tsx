import React from 'react';
import { Store } from '../types';

export function KoraLogo({
  size = 'md',
  dark = false,
  allBrand = false,
  suffix,
}: {
  size?: 'sm' | 'md' | 'lg';
  dark?: boolean;
  allBrand?: boolean;
  suffix?: string;
}) {
  const sizeClass =
    size === 'lg'
      ? 'text-[30px] tracking-[-1.5px]'
      : size === 'sm'
      ? 'text-[24px] tracking-[-1.1px]'
      : 'text-[26px] tracking-[-1.2px]';

  const brandColor = dark ? 'text-[#FF6B81]' : 'text-[var(--brand)]';
  const baseColor = allBrand
    ? brandColor
    : dark
    ? 'text-white'
    : 'text-[#16181D]';

  return (
    <span className={`inline-flex items-baseline font-extrabold leading-none select-none ${sizeClass} ${baseColor}`}>
      <span className={brandColor}>k</span>
      <span>ora</span>
      <span className={brandColor}>.</span>
      {suffix && (
        <span className="ml-1.5 text-[12px] font-semibold tracking-normal text-[#B8BCC6]">
          {suffix}
        </span>
      )}
    </span>
  );
}

export function StoreAvatar({
  store,
  size = 'lg',
}: {
  store: Pick<Store, 'initials' | 'accentInitial' | 'darkLogo' | 'name'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'sm'
      ? 'w-11 h-11 rounded-[12px] text-[15px]'
      : size === 'md'
      ? 'w-12 h-12 rounded-[14px] text-[16px]'
      : 'w-[56px] h-[56px] rounded-[16px] text-[19px]';

  const colors = store.darkLogo
    ? 'bg-[#16181D] text-white'
    : 'bg-[#EEF1F6] text-[#2A3A55]';

  return (
    <div
      aria-label={`Logo ${store.name}`}
      className={`${dim} ${colors} flex items-center justify-center font-extrabold tracking-[-0.5px] shrink-0 select-none`}
    >
      {store.accentInitial && store.initials.length >= 2 ? (
        <>
          <span className="text-[var(--brand)]">{store.initials[0]}</span>
          <span>{store.initials.slice(1)}</span>
        </>
      ) : (
        store.initials
      )}
    </div>
  );
}

export function VerifiedBadge() {
  return (
    <span className="inline-flex items-center gap-[3px] h-[20px] px-2 rounded-full bg-[#E8F2FF] text-[#0B57D0] text-[11px] font-semibold shrink-0 whitespace-nowrap">
      <svg
        width="10"
        height="10"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#0B57D0"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12l5 5 9-10" />
      </svg>
      Verificada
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
    <div className="bg-white border border-[#E3E4E8] rounded-[16px] px-5 py-8 text-center flex flex-col items-center">
      {icon && (
        <div className="w-12 h-12 rounded-[14px] bg-[#F4F5F7] text-[#5F6368] flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <p className="text-[15px] font-bold text-[#16181D]">{title}</p>
      {description && (
        <p className="text-[13px] text-[#5F6368] mt-1 max-w-[260px] leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 w-full max-w-[240px]">{action}</div>}
    </div>
  );
}

export function MobileShell({
  children,
  bgClassName = 'bg-[#FAFAFB]',
}: {
  children: React.ReactNode;
  bgClassName?: string;
}) {
  return (
    <div className="h-dvh w-full bg-[#F0F1F4] sm:py-6 flex items-center justify-center overflow-hidden">
      <div
        className={`w-full sm:w-[390px] h-full sm:h-[min(844px,calc(100dvh-3rem))] sm:rounded-[28px] sm:border sm:border-[#E3E4E8] ${bgClassName} relative flex flex-col overflow-hidden sm:shadow-[0_12px_40px_rgba(22,24,29,0.08)]`}
      >
        {children}
      </div>
    </div>
  );
}
