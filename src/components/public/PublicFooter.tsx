import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Facebook,
  Heart,
  Instagram,
  Mail,
  MapPin,
  Phone,
  Youtube,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { BrandEmblem } from './PublicNavbar';

export const PublicFooter: React.FC = () => {
  const { site } = useSettings();
  const navigate = useNavigate();

  const resolveHref = (href: string) => {
    if (href === '/prebook') return '/';
    return href;
  };

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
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
    <footer className="relative border-t border-[#EADFC8] dark:border-[#2E2756] bg-[#FFF4E0]/60 dark:bg-[#0A071A] text-[var(--pub-muted)] dark:text-[#B7B2D9] no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Column 1: Brand */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <BrandEmblem logoUrl={site.logoUrl} size="md" />
              <div>
                <div className="text-base font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF] leading-tight">
                  {site.brandName}
                </div>
                <div className="text-[11px] font-semibold tracking-wider text-[var(--pub-secondary)] dark:text-[#FB7185]">
                  {site.brandSubtitle}
                </div>
              </div>
            </div>
            <p className="text-sm leading-relaxed">{site.footerDescription}</p>
            <div className="flex items-center gap-2 pt-1">
              {site.socialLinks.instagram && (
                <a
                  href={site.socialLinks.instagram}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="p-2 rounded-lg bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] hover:text-[var(--pub-accent)] transition-colors"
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
                  className="p-2 rounded-lg bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] hover:text-[var(--pub-accent)] transition-colors"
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
                  className="p-2 rounded-lg bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] hover:text-[var(--pub-accent)] transition-colors"
                >
                  <Youtube className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          {/* Column 2: Navigation */}
          <div>
            <h3 className="text-sm font-semibold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF] mb-4">
              Navigation
            </h3>
            <ul className="space-y-2.5 text-sm">
              {site.footerNavLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    to={resolveHref(link.href)}
                    onClick={(e) => handleLinkClick(e, link.href)}
                    className="hover:text-[var(--pub-accent)] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Resources */}
          <div>
            <h3 className="text-sm font-semibold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF] mb-4">
              Resources
            </h3>
            <ul className="space-y-2.5 text-sm">
              {site.footerResourceLinks.map((link) => (
                <li key={link.label}>
                  <Link
                    to={resolveHref(link.href)}
                    onClick={(e) => handleLinkClick(e, link.href)}
                    className="hover:text-[var(--pub-accent)] transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact Us */}
          <div>
            <h3 className="text-sm font-semibold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF] mb-4">
              Contact Us
            </h3>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[var(--pub-accent)] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{site.contactAddress}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[var(--pub-accent)] shrink-0" />
                <a
                  href={`mailto:${site.contactEmail}`}
                  className="hover:text-[var(--pub-accent)] transition-colors break-all"
                >
                  {site.contactEmail}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[var(--pub-accent)] shrink-0" />
                <a
                  href={`tel:${site.contactPhone.replace(/\s+/g, '')}`}
                  className="hover:text-[var(--pub-accent)] transition-colors tabular-nums"
                >
                  {site.contactPhone}
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-[#EADFC8] dark:border-[#2E2756] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-4">
            <span>{site.copyrightText}</span>
            <Link
              to="/admin"
              className="opacity-75 hover:opacity-100 hover:text-[var(--pub-accent)] transition-colors"
            >
              Admin
            </Link>
          </div>
          <div className="flex items-center gap-1.5">
            <span>Made with</span>
            <Heart className="w-3.5 h-3.5 text-[#7C1D3F] dark:text-[#FB7185] fill-[#7C1D3F] dark:fill-[#FB7185]" />
            <span>by {site.madeWithLoveText}</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
