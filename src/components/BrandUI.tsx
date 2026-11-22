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
    size === 'lg' ? 'h-[34px]' : size === 'sm' ? 'h-[26px]' : 'h-[30px]';
  const wordClass =
    size === 'lg'
      ? 'text-[26px] tracking-[-0.9px]'
      : size === 'sm'
      ? 'text-[19px] tracking-[-0.6px]'
      : 'text-[21px] tracking-[-0.7px]';

  const wordColor = dark ? 'text-[#FFFFFF]' : 'text-[#09090B]';
  const markFill = dark ? '#FFFFFF' : '#A61C28';

  return (
    <span className="inline-flex items-center gap-2 select-none leading-none">
      {dark ? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="40 250 1330 950"
          className={`${iconHeightClass} w-auto shrink-0`}
          role="img"
          aria-label="ZUNET"
        >
          <g fill={markFill}>
            <path d="M430,730 L480,662 Q520,615 593,606 L1205,606 Q1250,610 1255,655 Q1255,690 1215,725 L768,1020 L1221,1022 Q1190,1070 1150,1110 Q1080,1170 990,1176 L313,1175 L838,730 Z" />
            <path
              d="M575,550 C575,380 660,297 792,297 C925,297 1005,380 1005,550"
              fill="none"
              stroke={markFill}
              strokeWidth="64"
              strokeLinecap="round"
            />
            <rect x="629" y="481" width="319" height="34" />
            <path d="M320,730 L333,730 Q350,700 375,640 Q395,590 405,560 Q420,530 470,516 L522,516 L524,480 L470,480 Q400,485 372,530 Q360,560 320,730 Z" />
            <path d="M1052,481 L1095,481 Q1160,485 1190,530 L1213,564 L1160,564 Q1140,520 1055,517 Z" />
            <path d="M1253,728 L1340,1060 Q1345,1100 1340,1110 Q1330,1150 1290,1172 Q1270,1180 1255,1180 L1075,1180 Q1130,1165 1200,1157 Q1260,1140 1275,1090 Q1285,1060 1275,1030 L1220,775 Q1245,752 1253,728 Z" />
            <rect x="190" y="768" width="366" height="60" rx="30" />
            <rect x="65" y="862" width="419" height="62" rx="31" />
            <rect x="190" y="957" width="224" height="62" rx="31" />
          </g>
        </svg>
      ) : (
        <img
          src="/assets/aistudio/logo-red_503d6ebf.svg"
          alt="ZUNET"
          className={`${iconHeightClass} w-auto shrink-0 object-contain`}
        />
      )}

      {showWordmark && (
        <span className={`inline-flex items-baseline font-extrabold ${wordClass} ${wordColor}`}>
          <span>ZUNET</span>
          <span className={dark ? 'text-[#FDF2F3]' : 'text-[#A61C28]'}>.</span>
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
    const isSvgBrand = store.logoUrl.endsWith('.svg');
    return (
      <div
        aria-label={`Logo ${store.name}`}
        className={`${dim} ${
          isSvgBrand
            ? 'bg-[#FDF2F3] border border-[#A61C28]/15 p-2'
            : 'bg-[#FFFFFF] border border-[#E4E4E7]'
        } overflow-hidden flex items-center justify-center shrink-0 select-none`}
      >
        <img
          src={store.logoUrl}
          alt={`Logo ${store.name}`}
          className={`w-full h-full ${isSvgBrand ? 'object-contain' : 'object-cover'}`}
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

export function VerifiedBadge({ tone = 'brand' }: { tone?: 'brand' | 'dark' | 'blue' }) {
  const fill = tone === 'dark' ? '#09090B' : tone === 'blue' ? '#3897F0' : '#A62632';
  return (
    <span
      title="Loja verificada"
      aria-label="Loja verificada"
      className="inline-flex items-center justify-center shrink-0"
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="select-none"
        aria-hidden="true"
      >
        <path
          d="M12 1.75L14.66 3.53L17.85 3.31L19.22 6.2L21.95 7.89L21.37 11.04L22.85 13.88L20.53 16.08L20.11 19.25L16.99 19.99L14.77 22.29L12 20.99L9.23 22.29L7.01 19.99L3.89 19.25L3.47 16.08L1.15 13.88L2.63 11.04L2.05 7.89L4.78 6.2L6.15 3.31L9.34 3.53L12 1.75Z"
          fill={fill}
        />
        <path
          d="M8.6 12.2L10.9 14.5L15.6 9.8"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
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
    <div className="fixed inset-0 sm:static sm:h-dvh w-full bg-[#FFFFFF] sm:bg-[#F8F8F9] sm:py-5 flex items-center justify-center overflow-hidden">
      <div
        className={`w-full sm:max-w-[430px] h-full sm:h-[min(880px,calc(100dvh-2.5rem))] sm:rounded-[28px] sm:border sm:border-[#E4E4E7] ${bgClassName} relative flex flex-col overflow-hidden sm:shadow-[0_16px_48px_rgba(9,9,11,0.08)]`}
      >
        {children}
      </div>
    </div>
  );
}
