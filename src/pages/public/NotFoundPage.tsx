import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="flex-1 flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full rounded-2xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-xl p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#FFF3D6] dark:bg-[#2E2756] border border-[#D97706]/40 flex items-center justify-center mx-auto text-[var(--pub-accent)]">
          <Compass className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-widest text-[var(--pub-secondary)] dark:text-[#FB7185]">
            404 · Page Not Found
          </div>
          <h1 className="text-2xl font-bold font-serif-display text-[var(--pub-heading)] dark:text-[#F5F3FF]">
            Page could not be found
          </h1>
          <p className="text-sm text-[var(--pub-muted)] dark:text-[#B7B2D9] leading-relaxed">
            The link you followed may be outdated or the page does not exist.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[var(--pub-accent)] hover:bg-[var(--pub-accent-hover)] text-white text-sm font-semibold transition-colors shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Go to Al-HUDA Pre-booking</span>
        </Link>
      </div>
    </div>
  );
};
