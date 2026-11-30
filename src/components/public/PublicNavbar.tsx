import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Facebook,
  Instagram,
  Menu,
  Moon,
  Sun,
  X,
  Youtube,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';

export const BrandEmblem: React.FC<{ logoUrl?: string; size?: 'sm' | 'md' }> = ({
  logoUrl,
  size = 'sm',
}) => {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt="Association logo"
        referrerPolicy="no-referrer"
        className={`${dim} rounded-full object-cover border border-[#EADFC8] dark:border-[#2E2756] bg-white dark:bg-[#1A1538] shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-full bg-gradient-to-br from-[#D97706] to-[#7C1D3F] flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 36 36"
        className="w-5 h-5"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M18 4L21.5 11.5L29 12.5L23.5 18L25 25.5L18 21.8L11 25.5L12.5 18L7 12.5L14.5 11.5L18 4Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="16.5" r="2.8" fill="currentColor" />
      </svg>
    </div>
  );
};

export const PublicNavbar: React.FC = () => {
  const { site, publicTheme, togglePublicTheme } = useSettings();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const resolveHref = (href: string) => {
    if (href === '/prebook') return '/';
    return href;
  };

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    setMobileOpen(false);
    if (href.startsWith('/#')) {
      e.preventDefault();
      const targetId = href.slice(2);
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      } else {
        navigate('/home');
        setTimeout(() => {
          document
            .getElementById(targetId)
            ?.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    }
  };

  return (
    <header className="sticky top-3 z-40 px-4 sm:px-6 no-print">
      <div className="max-w-6xl mx-auto">
        <div
          className="flex items-center justify-between gap-4 px-4 sm:px-5 py-2.5 rounded-full backdrop-blur-xl border shadow-md shadow-amber-950/5 dark:shadow-black/40 transition-colors bg-[#FFFFFF]/90 border-[#EADFC8] dark:bg-[#1A1538]/90 dark:border-[#2E2756]"
        >
          {/* Left: Logo + Brand */}
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pub-accent)] rounded-full pr-2"
          >
            <BrandEmblem logoUrl={site.logoUrl} />
            <span className="font-serif-display font-bold text-sm sm:text-base tracking-tight text-[var(--pub-heading)] dark:text-[#F5F3FF] whitespace-nowrap">
              {site.brandName}
            </span>
          </Link>

          {/* Center: Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--pub-muted)] dark:text-[#B7B2D9]"
          >
            {site.navLinks.map((item) =>
              item.href.startsWith('http') ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-[var(--pub-accent)] transition-colors whitespace-nowrap shrink-0"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  to={resolveHref(item.href)}
                  onClick={(e) => handleNavClick(e, item.href)}
                  className="hover:text-[var(--pub-accent)] transition-colors whitespace-nowrap shrink-0"
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>

          {/* Right: Socials + CTA + Theme Toggle */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden lg:flex items-center gap-1 text-[var(--pub-muted)] dark:text-[#B7B2D9]">
              {site.socialLinks.instagram && (
                <a
                  href={site.socialLinks.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="p-2 rounded-full hover:bg-amber-50 dark:hover:bg-[#2E2756]/60 hover:text-[var(--pub-secondary)] transition-colors"
                >
                  <Instagram className="w-4 h-4" />
                </a>
              )}
              {site.socialLinks.facebook && (
                <a
                  href={site.socialLinks.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                  className="p-2 rounded-full hover:bg-amber-50 dark:hover:bg-[#2E2756]/60 hover:text-[var(--pub-secondary)] transition-colors"
                >
                  <Facebook className="w-4 h-4" />
                </a>
              )}
              {site.socialLinks.youtube && (
                <a
                  href={site.socialLinks.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="YouTube"
                  className="p-2 rounded-full hover:bg-amber-50 dark:hover:bg-[#2E2756]/60 hover:text-[var(--pub-secondary)] transition-colors"
                >
                  <Youtube className="w-4 h-4" />
                </a>
              )}
            </div>

            <Link
              to={resolveHref(site.joinUsUrl || '/')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 shadow-sm"
            >
              <span>{site.joinUsLabel || 'Pre-book Now'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>

            <button
              type="button"
              onClick={togglePublicTheme}
              aria-label={
                publicTheme === 'dark'
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
              }
              className="p-2 rounded-full border border-[#EADFC8] dark:border-[#2E2756] bg-[#FFFBF5] dark:bg-[#0F0B24] text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] transition-colors"
            >
              {publicTheme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-full text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:bg-amber-50 dark:hover:bg-[#2E2756]/60 transition-colors"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown */}
        {mobileOpen && (
          <div className="md:hidden mt-2 p-4 rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-xl space-y-3">
            <nav className="flex flex-col gap-1">
              {site.navLinks.map((item) => (
                <Link
                  key={item.label}
                  to={resolveHref(item.href)}
                  onClick={(e) => handleNavClick(e, item.href)}
                  className="px-3 py-2.5 rounded-xl text-sm font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:bg-[#FFF3D6] dark:hover:bg-[#2E2756]/50"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="pt-2 border-t border-[#EADFC8] dark:border-[#2E2756] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                {site.socialLinks.instagram && (
                  <a
                    href={site.socialLinks.instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-[#2E2756]"
                    aria-label="Instagram"
                  >
                    <Instagram className="w-4 h-4" />
                  </a>
                )}
                {site.socialLinks.facebook && (
                  <a
                    href={site.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-[#2E2756]"
                    aria-label="Facebook"
                  >
                    <Facebook className="w-4 h-4" />
                  </a>
                )}
                {site.socialLinks.youtube && (
                  <a
                    href={site.socialLinks.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-lg hover:bg-amber-50 dark:hover:bg-[#2E2756]"
                    aria-label="YouTube"
                  >
                    <Youtube className="w-4 h-4" />
                  </a>
                )}
              </div>
              <Link
                to={resolveHref(site.joinUsUrl || '/')}
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--pub-accent)] text-white text-sm font-semibold"
              >
                <span>{site.joinUsLabel || 'Pre-book Now'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
