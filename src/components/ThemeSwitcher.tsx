import React from 'react';
import { Check, Flame, Moon, Sun } from 'lucide-react';
import { useZunetTheme, ZunetTheme } from '../context/ThemeContext';

const THEME_OPTIONS: {
  id: ZunetTheme;
  label: string;
  shortLabel: string;
  swatchClass: string;
  cardBg: string;
  cardText: string;
  cardActiveRing: string;
  cardInactiveBorder: string;
  dotColor: string;
}[] = [
  {
    id: 'vermelho',
    label: 'Vermelho',
    shortLabel: 'Vermelho',
    swatchClass: 'bg-[#B01E23] border-[#8E1519]',
    cardBg: 'bg-[#B01E23]',
    cardText: 'text-[#FFFFFF]',
    cardActiveRing: 'ring-2 ring-offset-2 ring-[#B01E23] border-2 border-[#FFFFFF]',
    cardInactiveBorder: 'border border-[#991B1B]/40 opacity-90 hover:opacity-100',
    dotColor: '#C4161C',
  },
  {
    id: 'escuro',
    label: 'Escuro',
    shortLabel: 'Escuro',
    swatchClass: 'bg-[#111115] border-[#3F3F46]',
    cardBg: 'bg-[#111115]',
    cardText: 'text-[#F4F4F5]',
    cardActiveRing: 'ring-2 ring-offset-2 ring-[#D92D36] border-2 border-[#F4F4F5]',
    cardInactiveBorder: 'border border-[#3F3F46] opacity-90 hover:opacity-100',
    dotColor: '#18181B',
  },
  {
    id: 'claro',
    label: 'Claro',
    shortLabel: 'Claro',
    swatchClass: 'bg-[#FFFFFF] border-[#CBD5E1]',
    cardBg: 'bg-[#FFFFFF]',
    cardText: 'text-[#09090B]',
    cardActiveRing: 'ring-2 ring-offset-2 ring-[#B01E23] border-2 border-[#09090B]',
    cardInactiveBorder: 'border border-[#CBD5E1] hover:border-[#64748B]',
    dotColor: '#FFFFFF',
  },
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

  if (variant === 'compact') {
    const tone =
      surfaceTone ?? (theme === 'claro' ? 'light' : theme === 'escuro' ? 'dark' : 'red');
    const shellClass =
      tone === 'light'
        ? 'bg-[#F1F5F9] border-[#E2E8F0]'
        : tone === 'dark'
        ? 'bg-[#1A1A22] border-[#2E2E3A]'
        : 'bg-[#7F1217]/80 border-[#FFFFFF]/20';

    return (
      <div
        data-theme-static="true"
        role="radiogroup"
        aria-label="Selecionar tema global do ZUNET"
        className={`inline-flex items-center gap-1 p-1 rounded-xl border ${shellClass} ${className}`}
      >
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id;
          const activeBtnClass =
            tone === 'light'
              ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs'
              : tone === 'dark'
              ? 'bg-[#2B2B36] text-[#FFFFFF] shadow-xs'
              : 'bg-[#FFFFFF] text-[#8E1519] shadow-xs';
          const inactiveBtnClass =
            tone === 'light'
              ? 'text-[#475569] hover:text-[#09090B]'
              : tone === 'dark'
              ? 'text-[#A1A1AA] hover:text-[#FFFFFF]'
              : 'text-[#FFFFFF]/85 hover:text-[#FFFFFF]';

          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelect(opt.id)}
              className={`min-h-[34px] px-2.5 rounded-lg text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B01E23] ${
                active ? activeBtnClass : inactiveBtnClass
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full border shrink-0 ${
                  opt.id === 'vermelho'
                    ? 'bg-[#C4161C] border-[#FFFFFF]/70'
                    : opt.id === 'escuro'
                    ? 'bg-[#111115] border-[#71717A]'
                    : 'bg-[#FFFFFF] border-[#94A3B8]'
                }`}
              />
              <span>{opt.shortLabel}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'sidebar') {
    const tone =
      surfaceTone ?? (theme === 'claro' ? 'light' : theme === 'escuro' ? 'dark' : 'red');
    const labelColor =
      tone === 'light'
        ? 'text-[#52525B]'
        : tone === 'dark'
        ? 'text-[#A1A1AA]'
        : 'text-[#FFE4E6]/85';
    const trackBg =
      tone === 'light'
        ? 'bg-[#F1F5F9] border-[#E2E8F0]'
        : tone === 'dark'
        ? 'bg-[#18181F] border-[#27272F]'
        : 'bg-[#6F0F13]/75 border-[#FFFFFF]/15';

    return (
      <div data-theme-static="true" className={`space-y-2 ${className}`}>
        <div className={`text-[11px] font-bold uppercase tracking-[0.06em] px-1 ${labelColor}`}>
          {title}
        </div>
        <div
          role="radiogroup"
          aria-label={title}
          className={`grid grid-cols-3 gap-1 p-1 rounded-xl border ${trackBg}`}
        >
          {THEME_OPTIONS.map((opt) => {
            const active = theme === opt.id;
            const Icon = opt.id === 'vermelho' ? Flame : opt.id === 'escuro' ? Moon : Sun;
            const activeStyle =
              tone === 'light'
                ? 'bg-[#FFFFFF] text-[#09090B] shadow-xs border border-[#E2E8F0]'
                : tone === 'dark'
                ? 'bg-[#2A2A35] text-[#FFFFFF] shadow-xs border border-[#3F3F4D]'
                : 'bg-[#FFFFFF] text-[#8E1519] shadow-xs';
            const inactiveStyle =
              tone === 'light'
                ? 'text-[#52525B] hover:text-[#09090B]'
                : tone === 'dark'
                ? 'text-[#A1A1AA] hover:text-[#FFFFFF]'
                : 'text-[#FFFFFF]/80 hover:text-[#FFFFFF]';

            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelect(opt.id)}
                className={`min-h-[40px] px-1.5 py-1.5 rounded-lg text-[11.5px] font-bold flex flex-col items-center justify-center gap-0.5 whitespace-nowrap transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFFFFF] ${
                  active ? activeStyle : inactiveStyle
                }`}
              >
                <Icon size={14} strokeWidth={2.2} />
                <span>{opt.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // variant === 'cards'
  const cardWrapperClass = compactCards
    ? 'px-3 py-3 border-b border-[var(--z-border)] space-y-2.5'
    : 'bg-[var(--z-surface)] border border-[var(--z-border)] rounded-2xl p-4 space-y-3';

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
      <div
        data-theme-static="true"
        role="radiogroup"
        aria-label={title}
        className="grid grid-cols-3 gap-2"
      >
        {THEME_OPTIONS.map((opt) => {
          const active = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelect(opt.id)}
              className={`relative ${
                compactCards ? 'min-h-[54px] text-[12px]' : 'min-h-[62px] text-[13px]'
              } px-2 py-2 rounded-2xl font-extrabold leading-tight text-center flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B01E23] ${
                opt.cardBg
              } ${opt.cardText} ${active ? opt.cardActiveRing : opt.cardInactiveBorder}`}
            >
              <span>{opt.label}</span>
              {active && (
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center w-4 h-4 rounded-full ${
                    opt.id === 'claro'
                      ? 'bg-[#B01E23] text-[#FFFFFF]'
                      : 'bg-[#FFFFFF]/20 text-[#FFFFFF]'
                  }`}
                >
                  <Check size={10} strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
