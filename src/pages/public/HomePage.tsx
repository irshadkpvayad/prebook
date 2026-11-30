import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { formatCurrency } from '../../utils/dateUtils';

export const HomePage: React.FC = () => {
  const { pricing, site, content } = useSettings();
  const savingsPerCopy = Math.max(0, pricing.regularPrice - pricing.prebookPrice);

  return (
    <div className="flex-1">
      {/* Hero Section */}
      <section className="relative overflow-hidden py-16 sm:py-24 px-4 sm:px-6">
        <div
          className="pointer-events-none absolute inset-x-0 -top-20 h-80 bg-radial from-amber-500/15 via-transparent to-transparent blur-3xl"
          aria-hidden="true"
        />
        <div className="max-w-5xl mx-auto text-center space-y-7 relative">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--pub-secondary)] dark:text-[#FB7185]">
            <span>{site.brandName}</span>
            <span aria-hidden="true">·</span>
            <span>{content.prebookOfferBadge}</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-serif-display tracking-tight text-[var(--pub-heading)] dark:text-[#F5F3FF] max-w-3xl mx-auto leading-[1.12] [text-wrap:balance]">
            {content.wizardTitle || 'Al-HUDA Pre-booking'}
          </h1>

          <p className="text-base sm:text-lg text-[var(--pub-muted)] dark:text-[#B7B2D9] max-w-2xl mx-auto leading-relaxed">
            {site.footerDescription}
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] text-white font-semibold text-base shadow-lg shadow-amber-900/15 transition-all hover:-translate-y-0.5 whitespace-nowrap"
            >
              <span>Pre-book Your Copy</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#contact"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full border border-[#EADFC8] dark:border-[#2E2756] bg-white/80 dark:bg-[#1A1538]/80 text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:border-[var(--pub-accent)] text-sm font-medium transition-colors whitespace-nowrap"
            >
              <span>Contact Union Office</span>
            </a>
          </div>

          {/* 3-Column Edition Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl mx-auto pt-8">
            <div className="rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-sm p-5 text-left">
              <div className="flex items-center gap-2 text-[var(--pub-secondary)] dark:text-[#FB7185] text-sm font-semibold">
                <BookOpen className="w-4 h-4" />
                <span>Pre-booking Price</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
                <span className="text-2xl font-bold text-[var(--pub-accent)]">
                  {formatCurrency(pricing.prebookPrice)}
                </span>
                {pricing.regularPrice > pricing.prebookPrice && (
                  <span className="text-sm text-[var(--pub-muted)] line-through">
                    {formatCurrency(pricing.regularPrice)}
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs font-medium text-[#15803D] dark:text-emerald-400">
                {savingsPerCopy > 0
                  ? `Save Rs ${savingsPerCopy} per copy`
                  : 'Per printed copy'}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-sm p-5 text-left">
              <div className="flex items-center gap-2 text-[var(--pub-secondary)] dark:text-[#FB7185] text-sm font-semibold">
                <Truck className="w-4 h-4" />
                <span>Delivery Options</span>
              </div>
              <div className="mt-2 text-2xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                Postal &amp; Pickup
              </div>
              <div className="mt-1 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] tabular-nums">
                Postal +{formatCurrency(pricing.postalCharge)}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-sm p-5 text-left">
              <div className="flex items-center gap-2 text-[var(--pub-secondary)] dark:text-[#FB7185] text-sm font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Payment Modes</span>
              </div>
              <div className="mt-2 text-2xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                UPI &amp; Stall
              </div>
              <div className="mt-1 text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                Instant ALH Booking ID receipt
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core & Heritage Section */}
      <section
        id="core"
        className="py-16 px-4 sm:px-6 border-t border-[#EADFC8] dark:border-[#2E2756]"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
              {site.brandName}
            </h2>
            <p className="text-[var(--pub-muted)] dark:text-[#B7B2D9] leading-relaxed">
              {site.footerDescription}
            </p>
            <div className="pt-2">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--pub-accent)] hover:underline"
              >
                <span>Reserve your Al-HUDA edition</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div
            id="subwings"
            className="rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-sm p-6 space-y-5"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF3D6] dark:bg-[#2E2756] border border-[#D97706]/30 flex items-center justify-center text-[var(--pub-accent)]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                  Active Sub Wings
                </h3>
                <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9]">
                  Student-led academic &amp; editorial initiatives
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div
                id="blog"
                className="p-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756]"
              >
                <div className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                  Al-HUDA Editorial
                </div>
                <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] mt-1">
                  Annual publication and literary journals
                </p>
              </div>
              <div
                id="events"
                className="p-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756]"
              >
                <div className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                  Media Wing
                </div>
                <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] mt-1">
                  Digital outreach, archives, and broadcasts
                </p>
              </div>
              <div
                id="gallery"
                className="p-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756]"
              >
                <div className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                  Cultural Forum
                </div>
                <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] mt-1">
                  Seminars, campus conferences, and arts
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FFFBF5] dark:bg-[#0F0B24]/70 border border-[#EADFC8] dark:border-[#2E2756]">
                <div className="font-semibold text-[var(--pub-heading)] dark:text-[#F5F3FF]">
                  Student Welfare
                </div>
                <p className="text-xs text-[var(--pub-muted)] dark:text-[#B7B2D9] mt-1">
                  Community assistance and academic support
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section
        id="contact"
        className="py-14 px-4 sm:px-6 border-t border-[#EADFC8] dark:border-[#2E2756]"
      >
        <div className="max-w-5xl mx-auto rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-sm p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
              Need help with your pre-booking?
            </h2>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9] pt-1">
              <span className="inline-flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[var(--pub-accent)] shrink-0" />
                <span>{site.contactAddress}</span>
              </span>
              <a
                href={`mailto:${site.contactEmail}`}
                className="inline-flex items-center gap-2 hover:text-[var(--pub-accent)]"
              >
                <Mail className="w-4 h-4 text-[var(--pub-accent)] shrink-0" />
                <span>{site.contactEmail}</span>
              </a>
              <a
                href={`tel:${site.contactPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-2 hover:text-[var(--pub-accent)] tabular-nums"
              >
                <Phone className="w-4 h-4 text-[var(--pub-accent)] shrink-0" />
                <span>{site.contactPhone}</span>
              </a>
            </div>
          </div>

          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          >
            <Calendar className="w-4 h-4" />
            <span>Open Pre-booking Form</span>
          </Link>
        </div>
      </section>
    </div>
  );
};
