import React, { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useSettings } from '../../context/SettingsContext';
import { PublicFooter } from './PublicFooter';
import { PublicNavbar } from './PublicNavbar';

export const PublicLayout: React.FC = () => {
  const { publicTheme, site } = useSettings();

  const colors = site.themeColors;
  const isDark = publicTheme === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    return () => {
      root.classList.remove('dark');
    };
  }, [isDark]);

  const cssVars = {
    '--pub-bg': isDark ? colors.darkBg : colors.lightBg,
    '--pub-card': isDark ? colors.darkCard : colors.lightCard,
    '--pub-border': isDark ? colors.darkBorder : colors.lightBorder,
    '--pub-heading': isDark ? '#F5F3FF' : colors.lightHeading,
    '--pub-muted': isDark ? '#B7B2D9' : colors.lightSecondaryText,
    '--pub-accent': isDark ? colors.darkAccent : colors.lightAccent,
    '--pub-accent-hover': isDark ? '#D97706' : colors.lightAccentHover,
    '--pub-secondary': isDark
      ? colors.darkSecondaryAccent
      : colors.lightSecondaryAccent,
  } as React.CSSProperties;

  return (
    <div
      style={{
        ...cssVars,
        background: isDark
          ? colors.darkBg
          : `linear-gradient(180deg, ${colors.lightBgTop} 0%, ${colors.lightBg} 320px, ${colors.lightBg} 100%)`,
      }}
      className="min-h-screen flex flex-col relative text-[var(--pub-heading)] transition-colors duration-200"
    >
      {/* Subtle Islamic geometric background pattern */}
      <div
        className="pointer-events-none fixed inset-0 islamic-geo-pattern opacity-70"
        aria-hidden="true"
      />
      <div className="relative z-10 flex-1 flex flex-col">
        <PublicNavbar />
        <main className="flex-1 flex flex-col">
          <Outlet />
        </main>
        <PublicFooter />
      </div>
    </div>
  );
};
