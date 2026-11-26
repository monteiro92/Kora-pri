import React from 'react';
import { Cpu, ShieldCheck, Smartphone, Wrench } from 'lucide-react';
import { Store } from '../types';

export function ZunetLogo({
  size = 'md',
  dark = false,
  showWordmark = true,
  suffix,
  shimmer = false,
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  dark?: boolean;
  allBrand?: boolean;
  showWordmark?: boolean;
  suffix?: string;
  shimmer?: boolean;
}) {
  const shimmerUid = React.useId().replace(/:/g, '');
  const maskId = `zunet-logo-mask-${shimmerUid}`;
  const beamGradId = `zunet-logo-beam-${shimmerUid}`;

  const iconHeightClass =
    size === 'xl'
      ? 'h-[46px]'
      : size === 'lg'
      ? 'h-[34px]'
      : size === 'sm'
      ? 'h-[26px]'
      : 'h-[30px]';
  const wordClass =
    size === 'lg'
      ? 'text-[26px] tracking-[-0.9px]'
      : size === 'sm'
      ? 'text-[19px] tracking-[-0.6px]'
      : 'text-[21px] tracking-[-0.7px]';

  const wordColor = dark ? 'text-[#FFFFFF]' : 'text-[var(--z-ink)]';
  const markFill = dark ? '#FFFFFF' : '#A61C28';

  const logoFillColor = dark ? '#FFFFFF' : '#B01E23';

  const logoGeometry = (strokeColor: string) => (
    <>
      <path d="M430,730 L480,662 Q520,615 593,606 L1205,606 Q1250,610 1255,655 Q1255,690 1215,725 L768,1020 L1221,1022 Q1190,1070 1150,1110 Q1080,1170 990,1176 L313,1175 L838,730 Z" />
      <path
        d="M575,550 C575,380 660,297 792,297 C925,297 1005,380 1005,550"
        fill="none"
        stroke={strokeColor}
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
    </>
  );

  return (
    <span className="inline-flex items-center gap-2 select-none leading-none">
      {dark || shimmer ? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="40 240 1330 960"
          className={`${iconHeightClass} w-auto shrink-0 block ${
            shimmer ? 'zunet-logo-shimmer-svg' : ''
          }`}
          role="img"
          aria-label="ZUNET"
        >
          {shimmer && (
            <defs>
              <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="200" width="1420" height="1060">
                <g fill="#FFFFFF" fillOpacity="1" strokeOpacity="1">
                  {logoGeometry('#FFFFFF')}
                </g>
              </mask>
              <linearGradient id={beamGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="32%" stopColor="#FFF5F5" stopOpacity={dark ? '0.45' : '0.5'} />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity={dark ? '1' : '0.92'} />
                <stop offset="68%" stopColor="#FFF5F5" stopOpacity={dark ? '0.45' : '0.5'} />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>
            </defs>
          )}

          <g
            fill={logoFillColor}
            fillOpacity={shimmer && dark ? 0.72 : 1}
            strokeOpacity={shimmer && dark ? 0.72 : 1}
          >
            {logoGeometry(logoFillColor)}
          </g>

          {shimmer && (
            <g mask={`url(#${maskId})`} aria-hidden="true">
              <g className="zunet-logo-shimmer-beam">
                <rect
                  x="-320"
                  y="-120"
                  width="540"
                  height="1680"
                  fill={`url(#${beamGradId})`}
                  transform="skewX(-24)"
                />
              </g>
            </g>
          )}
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
                dark ? 'text-[#FFFFFF]/75' : 'text-[var(--z-ink-secondary)]'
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

const EMBLEM_GRADIENTS = [
  'from-[#1D4ED8] to-[#1E40AF]',
  'from-[#047857] to-[#065F46]',
  'from-[#6D28D9] to-[#5B21B6]',
  'from-[#0F766E] to-[#115E59]',
  'from-[#B45309] to-[#92400E]',
  'from-[#991B1B] to-[#7F1D1D]',
];

function getEmblemGradient(color?: string, name?: string): string {
  switch (color) {
    case '#1D4ED8':
      return 'from-[#2563EB] to-[#1D4ED8]';
    case '#047857':
      return 'from-[#10B981] to-[#047857]';
    case '#6D28D9':
      return 'from-[#7C3AED] to-[#5B21B6]';
    case '#0F766E':
      return 'from-[#14B8A6] to-[#0F766E]';
    case '#B45309':
      return 'from-[#D97706] to-[#B45309]';
    case '#991B1B':
      return 'from-[#991B1B] to-[#7F1D1D]';
    default: {
      const seed = (name ?? 'Z').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      return EMBLEM_GRADIENTS[seed % EMBLEM_GRADIENTS.length];
    }
  }
}

export function StoreAvatar({
  store,
  size = 'lg',
}: {
  store: Pick<
    Store,
    'initials' | 'accentInitial' | 'darkLogo' | 'name' | 'logoUrl' | 'emblemColor' | 'emblemIcon'
  >;
  size?: 'sm' | 'md' | 'lg' | 'card';
}) {
  const dim =
    size === 'sm'
      ? 'w-11 h-11 rounded-xl text-[14px]'
      : size === 'md'
      ? 'w-12 h-12 rounded-xl text-[15px]'
      : size === 'card'
      ? 'w-[56px] h-[56px] rounded-[14px] text-[17px]'
      : 'w-[52px] h-[52px] rounded-2xl text-[17px]';
  const iconSize = size === 'sm' ? 20 : size === 'md' ? 22 : 24;

  if (store.logoUrl) {
    const isSvgBrand = store.logoUrl.endsWith('.svg');
    return (
      <div
        aria-label={`Logo ${store.name}`}
        className={`${dim} ${
          isSvgBrand
            ? 'bg-[#FDF2F3] border border-[#991B1B]/15 p-2 shadow-xs'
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

  const gradientClass = getEmblemGradient(store.emblemColor, store.name);
  const renderIcon = () => {
    switch (store.emblemIcon) {
      case 'smartphone':
        return <Smartphone size={iconSize} strokeWidth={2} />;
      case 'wrench':
        return <Wrench size={iconSize} strokeWidth={2} />;
      case 'cpu':
        return <Cpu size={iconSize} strokeWidth={2} />;
      case 'shield':
        return <ShieldCheck size={iconSize} strokeWidth={2} />;
      default:
        return <Smartphone size={iconSize} strokeWidth={2} />;
    }
  };

  return (
    <div
      aria-label={`Logo ${store.name}`}
      className={`${dim} bg-gradient-to-br ${gradientClass} text-[#FFFFFF] flex items-center justify-center shrink-0 select-none shadow-xs`}
    >
      {renderIcon()}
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
  bgClassName = 'bg-[var(--z-canvas)]',
}: {
  children: React.ReactNode;
  bgClassName?: string;
}) {
  return (
    <div className={`w-full h-[var(--zunet-app-height,100dvh)] ${bgClassName} flex justify-center overflow-hidden transition-colors duration-200`}>
      <div
        className={`w-full max-w-[480px] h-full ${bgClassName} relative flex flex-col overflow-hidden transition-colors duration-200`}
      >
        {children}
      </div>
    </div>
  );
}
