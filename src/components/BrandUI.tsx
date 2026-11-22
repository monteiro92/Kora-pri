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
  const iconDim = size === 'lg' ? 36 : size === 'sm' ? 28 : 32;
  const wordClass =
    size === 'lg'
      ? 'text-[26px] tracking-[-0.9px]'
      : size === 'sm'
      ? 'text-[19px] tracking-[-0.6px]'
      : 'text-[21px] tracking-[-0.7px]';

  const bagColor = dark ? '#FFFFFF' : '#A62632';
  const zStrokeColor = dark ? '#A62632' : '#FFFFFF';
  const wordColor = dark ? 'text-[#FFFFFF]' : 'text-[#09090B]';

  return (
    <span className="inline-flex items-center gap-2 select-none leading-none">
      {/* Logótipo minimalista em formato de sacola formando a letra "Z" */}
      <svg
        width={iconDim}
        height={iconDim}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Alça da sacola */}
        <path
          d="M12.5 11.5V9C12.5 6.1 14.9 3.75 18 3.75C21.1 3.75 23.5 6.1 23.5 9V11.5"
          stroke={bagColor}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        {/* Corpo da sacola */}
        <rect
          x="5"
          y="10.5"
          width="26"
          height="22"
          rx="6"
          fill={bagColor}
        />
        {/* Letra Z geométrica recortada no centro da sacola */}
        <path
          d="M12.75 16.75H23.25L12.75 26.25H23.25"
          stroke={zStrokeColor}
          strokeWidth="2.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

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
  store: Pick<Store, 'initials' | 'accentInitial' | 'darkLogo' | 'name'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim =
    size === 'sm'
      ? 'w-11 h-11 rounded-xl text-[14px]'
      : size === 'md'
      ? 'w-12 h-12 rounded-xl text-[15px]'
      : 'w-[52px] h-[52px] rounded-2xl text-[17px]';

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
        src="/assets/aistudio/qualidade_441eb07f.png"
        alt="Verificada"
        className="w-[18px] h-[18px] object-contain select-none"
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
