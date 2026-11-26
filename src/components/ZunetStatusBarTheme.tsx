import { useEffect } from 'react';
import { applyZunetThemeToDocument, useZunetTheme, ZunetTheme } from '../context/ThemeContext';

export type ZunetHeaderTheme = ZunetTheme;

interface StatusBarThemeProps {
  isCrimsonHeader?: boolean;
  headerTheme?: ZunetHeaderTheme;
}

export function ZunetStatusBarTheme({ headerTheme }: StatusBarThemeProps) {
  const { theme } = useZunetTheme();
  const resolvedTheme: ZunetTheme = headerTheme ?? theme;

  useEffect(() => {
    applyZunetThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  return null;
}
