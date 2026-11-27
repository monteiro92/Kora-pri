import React from 'react';
import { Flame, Moon, Sun } from 'lucide-react';
import { useZunetTheme, ZunetTheme } from '../context/ThemeContext';

const THEME_OPTIONS: {
  id: ZunetTheme;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'vermelho', label: 'Vermelho', shortLabel: 'Vermelho' },
  { id: 'escuro', label: 'Escuro', shortLabel: 'Escuro' },
  { id: 'claro', label: 'Claro', shortLabel: 'Claro' },
];

interface ThemeSwitcherProps {
  variant?: 'cards' | 'sidebar' | 'compact';
  compactCards?: boolean;
  onThemeChange?: (next: ZunetTheme) => void;
  title?: string;
  surfaceTone?: 'light' | 'dark' | 'red';
  className?: string;
}

export function ThemeSwitcher({
  variant = 'cards',
  compactCards = false,
  onThemeChange,
  title = 'Tema do aplicativo',
  surfaceTone,
  className = '',
}: ThemeSwitcherProps) {
  const { theme, setTheme } = useZunetTheme();

  const handleSelect = (next: ZunetTheme) => {
    setTheme(next);
    onThemeChange?.(next);
  };

  const renderSegmentedTrack = (opts: {
    tone: 'light' | 'dark' | 'red';
    compact?: boolean;
    extraClassName?: string;
  }) => {
    const { tone, compact = false, extraClassName = '' } = opts;

    const trackBg =
      tone === 'light'
        ? 'bg-[#F1F5F9] border-[#E2E8F0]'
        : tone === 'dark'
        ? 'bg-[#18181F] border-[#27272F]'
        : 'bg-[#8E1519] border-[#FFFFFF]/20';

    const activeStyle =
      tone === 'light'
        ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs border border-[#E2E8F0]'
        : tone === 'dark'
        ? 'bg-[#2A2A35] text-[#FFFFFF] shadow-xs border border-[#3F3F4D]'
        : 'bg-[#FFFFFF] text-[#B01E23] shadow-xs border border-transparent';

    const inactiveStyle =
      tone === 'light'
        ? 'text-[#52525B] hover:text-[#09090B] border border-transparent'
        : tone === 'dark'
        ? 'text-[#A1A1AA] hover:text-[#FFFFFF] border border-transparent'
        : 'text-[#FFFFFF]/85 hover:text-[#FFFFFF] border border-transparent';

    return (
      <div
        data-theme-static="true"
        role="radiogroup"
        aria-label={title}
        className={`grid grid-cols-3 gap-1 p-1 rounded-2xl border ${trackBg} ${extraClassName}`}
      >
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id;
          const Icon = opt.id === 'vermelho' ? Flame : opt.id === 'escuro' ? Moon : Sun;

          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelect(opt.id)}
              className={`${
                compact
                  ? 'min-h-[42px] px-2 py-1.5 text-[11.5px]'
                  : 'min-h-[48px] px-2.5 py-2 text-[12.5px]'
              } rounded-xl font-bold flex flex-col items-center justify-center gap-0.5 whitespace-nowrap transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B01E23] ${
                active ? activeStyle : inactiveStyle
              }`}
            >
              <Icon size={compact ? 14 : 15} strokeWidth={2.1} />
              <span>{opt.shortLabel}</span>
            </button>
          );
        })}
      </div>
    );
  };

  if (variant === 'compact') {
    const tone =
      surfaceTone ?? (theme === 'claro' ? 'light' : theme === 'escuro' ? 'dark' : 'red');

    return renderSegmentedTrack({
      tone,
      compact: true,
      extraClassName: `w-full max-w-[290px] ${className}`,
    });
  }

  if (variant === 'sidebar') {
    const tone =
      surfaceTone ?? (theme === 'claro' ? 'light' : theme === 'escuro' ? 'dark' : 'red');
    const labelColor =
      tone === 'light'
        ? 'text-[#52525B]'
        : tone === 'dark'
        ? 'text-[#A1A1AA]'
        : 'text-[#FFFFFF]/85';

    return (
      <div data-theme-static="true" className={`space-y-2 ${className}`}>
        <div className={`text-[11px] font-bold uppercase tracking-[0.06em] px-1 ${labelColor}`}>
          {title}
        </div>
        {renderSegmentedTrack({ tone, compact: true, extraClassName: 'w-full' })}
      </div>
    );
  }

  // variant === 'cards' (usado em Perfil, Menu lateral do cliente e Configurações)
  const cardWrapperClass = compactCards
    ? 'px-3 py-3 border-b border-[var(--z-border)] space-y-2.5'
    : 'bg-[var(--z-surface)] border border-[var(--z-border)] rounded-2xl p-4 space-y-3';
  const cardsTone = surfaceTone ?? (theme === 'escuro' ? 'dark' : 'light');

  return (
    <div className={`${cardWrapperClass} ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11.5px] font-extrabold uppercase tracking-[0.06em] text-[var(--z-ink-secondary)]">
          {title}
        </div>
        <span className="text-[11.5px] font-semibold text-[var(--z-ink-muted)]">
          {theme === 'vermelho' ? 'Vermelho' : theme === 'escuro' ? 'Escuro' : 'Claro'}
        </span>
      </div>
      {renderSegmentedTrack({
        tone: cardsTone,
        compact: compactCards,
        extraClassName: 'w-full',
      })}
    </div>
  );
}
