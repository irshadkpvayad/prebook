import React, { useEffect, useState } from 'react';
import {
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { BrandEmblem } from '../../components/public/PublicNavbar';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  resetAllSettingsToDefaults,
  saveSetting,
} from '../../services/settingsService';
import { uploadPublicAsset } from '../../services/storageService';
import type { NavLinkItem, PublicThemeColors, SiteSettings } from '../../types';

const THEME_COLOR_FIELDS: Array<{
  key: keyof PublicThemeColors;
  label: string;
}> = [
  { key: 'lightBg', label: 'Light Background' },
  { key: 'lightBgTop', label: 'Light Top Gradient' },
  { key: 'lightCard', label: 'Light Card Surface' },
  { key: 'lightBorder', label: 'Light Border' },
  { key: 'lightHeading', label: 'Light Heading / Indigo' },
  { key: 'lightSecondaryText', label: 'Light Secondary Text' },
  { key: 'lightAccent', label: 'Light Gold Accent' },
  { key: 'lightAccentHover', label: 'Light Gold Hover' },
  { key: 'lightSecondaryAccent', label: 'Light Burgundy Accent' },
  { key: 'darkBg', label: 'Dark Background' },
  { key: 'darkCard', label: 'Dark Card Surface' },
  { key: 'darkBorder', label: 'Dark Border' },
  { key: 'darkAccent', label: 'Dark Gold Accent' },
  { key: 'darkSecondaryAccent', label: 'Dark Rose Accent' },
];

export const SiteContentPage: React.FC = () => {
  const { site } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState<SiteSettings>(site);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setForm(site);
  }, [site]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setProgress(0);
    try {
      const url = await uploadPublicAsset(file, 'logo', setProgress);
      const updated = { ...form, logoUrl: url };
      setForm(updated);
      await saveSetting('site', updated);
      showToast('Association logo uploaded and published live.', 'success');
    } catch (err) {
      console.error(err);
      showToast(
        err instanceof Error ? err.message : 'Logo upload failed.',
        'error'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSetting('site', form);
      showToast('Site content and theme colors updated live.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to save site content.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmResetDefaults = async () => {
    setResetting(true);
    try {
      await resetAllSettingsToDefaults();
      showToast(
        'All site content, theme colors, pricing, and payment settings reset to Al-HUDA defaults.',
        'success'
      );
      setConfirmResetOpen(false);
    } catch (err) {
      console.error(err);
      showToast('Failed to reset settings to defaults.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const updateLinkList = (
    key: 'navLinks' | 'footerNavLinks' | 'footerResourceLinks',
    idx: number,
    patch: Partial<NavLinkItem>
  ) => {
    setForm((p) => {
      const next = [...p[key]];
      next[idx] = { ...next[idx], ...patch };
      return { ...p, [key]: next };
    });
  };

  const addLinkItem = (
    key: 'navLinks' | 'footerNavLinks' | 'footerResourceLinks'
  ) => {
    setForm((p) => ({
      ...p,
      [key]: [...p[key], { label: 'New Link', href: '/' }],
    }));
  };

  const removeLinkItem = (
    key: 'navLinks' | 'footerNavLinks' | 'footerResourceLinks',
    idx: number
  ) => {
    setForm((p) => ({
      ...p,
      [key]: p[key].filter((_, i) => i !== idx),
    }));
  };

  const updateThemeColor = (key: keyof PublicThemeColors, value: string) => {
    setForm((p) => ({
      ...p,
      themeColors: {
        ...p.themeColors,
        [key]: value,
      },
    }));
  };

  return (
    <>
      <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Site Content, Branding &amp; Theme Colors
            </h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Customize public navbar, footer columns, logo, social links, and Royal Indigo &amp; Gold colors
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset content to defaults</span>
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Save Site Content</span>
            </button>
          </div>
        </div>

        {/* Brand & Logo */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5 text-sm">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Brand Identity &amp; Logo
          </h2>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <BrandEmblem logoUrl={form.logoUrl} size="md" />
            <div className="flex-1 space-y-2.5 w-full">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-50 text-[#0F766E] hover:bg-teal-100 text-xs font-semibold cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>
                    {uploading ? `Uploading ${progress}%...` : 'Upload Logo'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
                {form.logoUrl && (
                  <button
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, logoUrl: '' }))}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Use Default Emblem</span>
                  </button>
                )}
              </div>
              <div>
                <input
                  type="url"
                  value={form.logoUrl.startsWith('data:') ? '' : form.logoUrl}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, logoUrl: e.target.value.trim() }))
                  }
                  placeholder={
                    form.logoUrl.startsWith('data:')
                      ? 'Uploaded logo active (or paste an HTTPS / R2 image URL to replace)'
                      : 'Or paste public Logo URL (e.g. Cloudflare R2 / CDN https://...)'
                  }
                  className="w-full max-w-md px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 placeholder:text-slate-400"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Brand Name
              </label>
              <input
                type="text"
                value={form.brandName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, brandName: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Footer Brand Subtitle
              </label>
              <input
                type="text"
                value={form.brandSubtitle}
                onChange={(e) =>
                  setForm((p) => ({ ...p, brandSubtitle: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Navbar CTA Label
              </label>
              <input
                type="text"
                value={form.joinUsLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, joinUsLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Navbar CTA URL
              </label>
              <input
                type="text"
                value={form.joinUsUrl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, joinUsUrl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Footer Association Description
              </label>
              <textarea
                rows={2}
                value={form.footerDescription}
                onChange={(e) =>
                  setForm((p) => ({ ...p, footerDescription: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Public Theme Colors */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#0D9488]" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Public Site Theme Colors (Royal Indigo &amp; Gold)
            </h2>
          </div>
          <p className="text-xs text-[#64748B]">
            Customize the light and dark palette used on the public landing page and 4-step wizard.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {THEME_COLOR_FIELDS.map(({ key, label }) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-slate-200 bg-slate-50/60"
              >
                <label className="text-xs font-medium text-slate-700 truncate">
                  {label}
                </label>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="color"
                    value={form.themeColors[key]}
                    onChange={(e) => updateThemeColor(key, e.target.value)}
                    aria-label={label}
                    className="w-7 h-7 rounded border border-slate-300 cursor-pointer bg-transparent p-0"
                  />
                  <input
                    type="text"
                    value={form.themeColors[key]}
                    onChange={(e) => updateThemeColor(key, e.target.value)}
                    className="w-20 px-2 py-1 rounded border border-slate-300 bg-white font-mono-num text-[11px] uppercase"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Link Groups */}
        {(
          [
            ['navLinks', 'Navbar Center Links'],
            ['footerNavLinks', 'Footer Navigation Column'],
            ['footerResourceLinks', 'Footer Resources Column'],
          ] as const
        ).map(([listKey, title]) => (
          <div
            key={listKey}
            className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0F172A]">
                {title}
              </h2>
              <button
                type="button"
                onClick={() => addLinkItem(listKey)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 text-[#0F766E] hover:bg-teal-100 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Link</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {form[listKey].map((item, idx) => (
                <div
                  key={`${listKey}-${idx}`}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                >
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) =>
                      updateLinkList(listKey, idx, { label: e.target.value })
                    }
                    placeholder="Label"
                    className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300"
                  />
                  <input
                    type="text"
                    value={item.href}
                    onChange={(e) =>
                      updateLinkList(listKey, idx, { href: e.target.value })
                    }
                    placeholder="Path or URL (e.g. /#core)"
                    className="sm:col-span-6 px-3 py-2 rounded-lg border border-slate-300 font-mono-num text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => removeLinkItem(listKey, idx)}
                    aria-label="Remove link"
                    className="sm:col-span-1 p-2 rounded-lg text-[#DC2626] hover:bg-red-50 justify-self-end"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Contact, Socials & Copyright */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Contact Details, Social Links &amp; Attribution
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Address
              </label>
              <input
                type="text"
                value={form.contactAddress}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactAddress: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Contact Email
              </label>
              <input
                type="email"
                value={form.contactEmail}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactEmail: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Contact Phone
              </label>
              <input
                type="text"
                value={form.contactPhone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contactPhone: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Instagram URL
              </label>
              <input
                type="url"
                value={form.socialLinks.instagram}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    socialLinks: {
                      ...p.socialLinks,
                      instagram: e.target.value,
                    },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Facebook URL
              </label>
              <input
                type="url"
                value={form.socialLinks.facebook}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    socialLinks: {
                      ...p.socialLinks,
                      facebook: e.target.value,
                    },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                YouTube URL
              </label>
              <input
                type="url"
                value={form.socialLinks.youtube}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    socialLinks: { ...p.socialLinks, youtube: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                &ldquo;Made with love by&rdquo; Credit
              </label>
              <input
                type="text"
                value={form.madeWithLoveText}
                onChange={(e) =>
                  setForm((p) => ({ ...p, madeWithLoveText: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Copyright Text
              </label>
              <input
                type="text"
                value={form.copyrightText}
                onChange={(e) =>
                  setForm((p) => ({ ...p, copyrightText: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmResetOpen}
        variant="primary"
        title="Reset Content & Settings to Defaults?"
        description="This will restore all site branding, theme colors, navigation links, step content, pricing, and payment defaults to Al-HUDA defaults. Existing bookings will NOT be deleted."
        confirmLabel="Reset to Defaults"
        loading={resetting}
        onConfirm={handleConfirmResetDefaults}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
};
