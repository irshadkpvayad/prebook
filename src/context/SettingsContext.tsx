import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_CONTENT,
  DEFAULT_PAYMENT,
  DEFAULT_PRICING,
  DEFAULT_SITE,
} from '../config/defaults';
import { subscribeSetting } from '../services/settingsService';
import type {
  ContentSettings,
  PaymentSettings,
  PricingSettings,
  SiteSettings,
} from '../types';

export type PublicTheme = 'light' | 'dark';

interface SettingsContextValue {
  pricing: PricingSettings;
  content: ContentSettings;
  payment: PaymentSettings;
  site: SiteSettings;
  loading: boolean;
  publicTheme: PublicTheme;
  togglePublicTheme: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export const SettingsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [pricing, setPricing] = useState<PricingSettings>(DEFAULT_PRICING);
  const [content, setContent] = useState<ContentSettings>(DEFAULT_CONTENT);
  const [payment, setPayment] = useState<PaymentSettings>(DEFAULT_PAYMENT);
  const [site, setSite] = useState<SiteSettings>(DEFAULT_SITE);
  const [loadedFlags, setLoadedFlags] = useState({
    pricing: false,
    content: false,
    payment: false,
    site: false,
  });

  const [publicTheme, setPublicTheme] = useState<PublicTheme>(() => {
    try {
      const saved = localStorage.getItem('alhuda_public_theme');
      return saved === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const togglePublicTheme = () => {
    setPublicTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem('alhuda_public_theme', next);
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    const unsubPricing = subscribeSetting<PricingSettings>(
      'pricing',
      DEFAULT_PRICING,
      (data) => {
        setPricing(data);
        setLoadedFlags((f) => ({ ...f, pricing: true }));
      }
    );
    const unsubContent = subscribeSetting<ContentSettings>(
      'content',
      DEFAULT_CONTENT,
      (data) => {
        setContent(data);
        setLoadedFlags((f) => ({ ...f, content: true }));
      }
    );
    const unsubPayment = subscribeSetting<PaymentSettings>(
      'payment',
      DEFAULT_PAYMENT,
      (data) => {
        setPayment(data);
        setLoadedFlags((f) => ({ ...f, payment: true }));
      }
    );
    const unsubSite = subscribeSetting<SiteSettings>(
      'site',
      DEFAULT_SITE,
      (data) => {
        setSite(data);
        setLoadedFlags((f) => ({ ...f, site: true }));
      }
    );

    return () => {
      unsubPricing();
      unsubContent();
      unsubPayment();
      unsubSite();
    };
  }, []);

  const loading =
    !loadedFlags.pricing ||
    !loadedFlags.content ||
    !loadedFlags.payment ||
    !loadedFlags.site;

  const value = useMemo(
    () => ({
      pricing,
      content,
      payment,
      site,
      loading,
      publicTheme,
      togglePublicTheme,
    }),
    [pricing, content, payment, site, loading, publicTheme]
  );

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  );
};

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within SettingsProvider');
  }
  return ctx;
}
