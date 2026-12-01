import React, { useEffect, useState } from 'react';
import {
  Loader2,
  QrCode,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { saveSetting } from '../../services/settingsService';
import { uploadPublicAsset } from '../../services/storageService';
import type { PaymentSettings } from '../../types';
import { buildWhatsAppMessage } from '../../utils/receiptGenerator';

export const PaymentSettingsPage: React.FC = () => {
  const { payment } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState<PaymentSettings>(payment);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    setForm(payment);
  }, [payment]);

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setProgress(0);
    try {
      const url = await uploadPublicAsset(file, 'qr', setProgress);
      const updated = { ...form, qrImageUrl: url };
      setForm(updated);
      await saveSetting('payment', updated);
      showToast('QR code uploaded and published live.', 'success');
    } catch (err) {
      console.error(err);
      showToast(
        err instanceof Error ? err.message : 'Failed to upload QR image.',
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
      await saveSetting('payment', form);
      showToast('Payment settings updated.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to save payment settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const previewMsg = buildWhatsAppMessage(form.whatsappMessageTemplate, {
    bookingId: 'ALH-2026-0001',
    fullName: 'Muhammed Irshad',
    copies: 2,
    amount: 500,
  });

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Payment Settings
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Configure UPI QR image, UPI ID, and WhatsApp verification message
          </p>
        </div>
        <button
          type="submit"
          disabled={saving || uploading}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold self-start"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>Save Payment Settings</span>
        </button>
      </div>

      {/* QR Code Upload */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#0F172A]">
          UPI QR Code Image
        </h2>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
          <div className="w-40 h-40 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {form.qrImageUrl ? (
              <img
                src={form.qrImageUrl}
                alt="Uploaded Payment QR"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain p-2"
              />
            ) : (
              <div className="text-center p-3 space-y-1 text-slate-400">
                <QrCode className="w-8 h-8 mx-auto" />
                <div className="text-xs">No custom QR uploaded</div>
              </div>
            )}
          </div>

          <div className="space-y-3 flex-1">
            <p className="text-xs text-[#64748B] leading-relaxed">
              Upload your official Google Pay / PhonePe / Bank UPI QR code
              image (PNG, JPG, or WebP under 4 MB). When empty, the wizard
              shows a fallback QR placeholder with your UPI ID.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-50 text-[#0F766E] hover:bg-teal-100 text-xs font-semibold cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                <span>
                  {uploading ? `Uploading ${progress}%...` : 'Upload QR Image'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleQrUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>

              {form.qrImageUrl && (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, qrImageUrl: '' }))}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-[#DC2626] hover:bg-red-50 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove QR</span>
                </button>
              )}
            </div>
            <div>
              <input
                type="url"
                value={
                  form.qrImageUrl.startsWith('data:') ? '' : form.qrImageUrl
                }
                onChange={(e) =>
                  setForm((p) => ({ ...p, qrImageUrl: e.target.value.trim() }))
                }
                placeholder={
                  form.qrImageUrl.startsWith('data:')
                    ? 'Uploaded QR image active (or paste an HTTPS / R2 image URL to replace)'
                    : 'Or paste public QR Image URL (e.g. Cloudflare R2 / CDN https://...)'
                }
                className="w-full max-w-md px-3 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700 placeholder:text-slate-400"
              />
            </div>
          </div>
        </div>
      </div>

      {/* UPI & WhatsApp Template */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
        <h2 className="text-base font-semibold text-[#0F172A]">
          UPI &amp; WhatsApp Verification Details
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              UPI ID
            </label>
            <input
              type="text"
              value={form.upiId}
              onChange={(e) =>
                setForm((p) => ({ ...p, upiId: e.target.value }))
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Account / Merchant Name
            </label>
            <input
              type="text"
              value={form.upiName}
              onChange={(e) =>
                setForm((p) => ({ ...p, upiName: e.target.value }))
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              WhatsApp Screenshot Number (with 91)
            </label>
            <input
              type="text"
              value={form.whatsappNumber}
              onChange={(e) =>
                setForm((p) => ({ ...p, whatsappNumber: e.target.value }))
              }
              placeholder="919544568133"
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Prefilled WhatsApp Message Template
            </label>
            <textarea
              rows={6}
              value={form.whatsappMessageTemplate}
              onChange={(e) =>
                setForm((p) => ({
                  ...p,
                  whatsappMessageTemplate: e.target.value,
                }))
              }
              className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-mono-num"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Supported placeholders: {'{bookingId}'}, {'{fullName}'},{' '}
              {'{copies}'}, {'{amount}'}
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Live Message Preview
            </label>
            <pre className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-wrap font-sans leading-relaxed min-h-[132px]">
              {previewMsg}
            </pre>
          </div>
        </div>
      </div>
    </form>
  );
};
