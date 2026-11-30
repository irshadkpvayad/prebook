import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Check, ChevronDown, Search, X } from 'lucide-react';
import type { Campus } from '../types';

interface SearchableCampusSelectProps {
  campuses: Campus[];
  value: string | null;
  onChange: (campus: Campus | null) => void;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  variant?: 'public' | 'admin';
  error?: string;
  fallbackName?: string | null;
  allowClear?: boolean;
  id?: string;
}

export const SearchableCampusSelect: React.FC<SearchableCampusSelectProps> = ({
  campuses,
  value,
  onChange,
  placeholder = 'Search and select campus...',
  emptyText = 'No campuses available',
  disabled = false,
  variant = 'public',
  error,
  fallbackName,
  allowClear = false,
  id,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedCampus = useMemo(
    () => campuses.find((c) => c.id === value) || null,
    [campuses, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return campuses;
    return campuses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.nameMl && c.nameMl.toLowerCase().includes(q))
    );
  }, [campuses, query]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const isPublic = variant === 'public';

  const triggerClass = isPublic
    ? `w-full px-4 py-2.5 rounded-xl border text-left text-sm flex items-center justify-between gap-2 transition-all ${
        error
          ? 'border-[#DC2626] bg-[#FFFBF5] dark:bg-[#0F0B24]'
          : open || selectedCampus
            ? 'border-[var(--pub-accent)] bg-[#FFFBF5] dark:bg-[#0F0B24] ring-2 ring-[#D97706]/25'
            : 'border-[#EADFC8] dark:border-[#2E2756] bg-[#FFFBF5] dark:bg-[#0F0B24] hover:border-[var(--pub-accent)]/70'
      } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`
    : `w-full px-3 py-2 rounded-lg border text-left text-sm flex items-center justify-between gap-2 transition-colors ${
        error
          ? 'border-[#DC2626] bg-white'
          : open
            ? 'border-[#0D9488] bg-white ring-2 ring-teal-500/20'
            : 'border-slate-300 bg-white hover:border-slate-400'
      } ${disabled ? 'opacity-60 cursor-not-allowed bg-slate-50' : 'cursor-pointer'}`;

  const panelClass = isPublic
    ? 'absolute z-40 mt-1.5 w-full rounded-xl bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] shadow-xl overflow-hidden'
    : 'absolute z-40 mt-1.5 w-full rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden';

  const displayLabel = selectedCampus
    ? selectedCampus.name
    : value && fallbackName
      ? `${fallbackName} (Archived)`
      : campuses.length === 0
        ? emptyText
        : placeholder;

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={triggerClass}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Building2
            className={`w-4 h-4 shrink-0 ${
              isPublic ? 'text-[var(--pub-accent)]' : 'text-[#0D9488]'
            }`}
          />
          <span
            className={`truncate ${
              selectedCampus || (value && fallbackName)
                ? isPublic
                  ? 'font-medium text-[var(--pub-heading)] dark:text-[#F5F3FF]'
                  : 'font-medium text-slate-900'
                : isPublic
                  ? 'text-[#5B5780]/70 dark:text-[#B7B2D9]/60'
                  : 'text-slate-400'
            }`}
          >
            {displayLabel}
          </span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {allowClear && value && !disabled && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear campus"
              onClick={(e) => {
                e.stopPropagation();
                onChange(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  onChange(null);
                }
              }}
              className="p-0.5 rounded hover:bg-slate-200/60 text-slate-400 hover:text-slate-700"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              open ? 'rotate-180' : ''
            } ${isPublic ? 'text-[var(--pub-muted)] dark:text-[#B7B2D9]' : 'text-slate-400'}`}
          />
        </span>
      </button>

      {open && (
        <div className={panelClass}>
          <div
            className={`p-2 border-b ${
              isPublic
                ? 'border-[#EADFC8] dark:border-[#2E2756] bg-[#FFFBF5] dark:bg-[#0F0B24]'
                : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search campus..."
                className={
                  isPublic
                    ? 'w-full pl-8 pr-3 py-1.5 rounded-lg bg-white dark:bg-[#1A1538] border border-[#EADFC8] dark:border-[#2E2756] text-xs text-[var(--pub-heading)] dark:text-[#F5F3FF] focus:outline-none focus:border-[var(--pub-accent)]'
                    : 'w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-[#0D9488]'
                }
              />
            </div>
          </div>

          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto py-1 divide-y divide-slate-100/60 dark:divide-[#2E2756]/40"
          >
            {campuses.length === 0 ? (
              <li
                className={`px-4 py-4 text-center text-xs ${
                  isPublic
                    ? 'text-[var(--pub-muted)] dark:text-[#B7B2D9]'
                    : 'text-slate-500'
                }`}
              >
                {emptyText}
              </li>
            ) : filtered.length === 0 ? (
              <li
                className={`px-4 py-4 text-center text-xs ${
                  isPublic
                    ? 'text-[var(--pub-muted)] dark:text-[#B7B2D9]'
                    : 'text-slate-500'
                }`}
              >
                No campuses match &ldquo;{query}&rdquo;
              </li>
            ) : (
              filtered.map((campus) => {
                const selected = campus.id === value;
                return (
                  <li key={campus.id} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(campus);
                        setOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 text-sm transition-colors ${
                        selected
                          ? isPublic
                            ? 'bg-[#FFF3D6] dark:bg-[#2E2756] text-[var(--pub-heading)] dark:text-[#F5F3FF] font-semibold'
                            : 'bg-teal-50 text-[#0F766E] font-semibold'
                          : isPublic
                            ? 'text-[var(--pub-heading)] dark:text-[#F5F3FF] hover:bg-[#FFFBF5] dark:hover:bg-[#0F0B24]/70'
                            : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate">{campus.name}</div>
                        {campus.nameMl && (
                          <div
                            className={`text-xs font-malayalam truncate ${
                              isPublic
                                ? 'text-[var(--pub-muted)] dark:text-[#B7B2D9]'
                                : 'text-slate-500'
                            }`}
                          >
                            {campus.nameMl}
                          </div>
                        )}
                      </div>
                      {selected && (
                        <Check
                          className={`w-4 h-4 shrink-0 ${
                            isPublic
                              ? 'text-[var(--pub-accent)]'
                              : 'text-[#0D9488]'
                          }`}
                        />
                      )}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
