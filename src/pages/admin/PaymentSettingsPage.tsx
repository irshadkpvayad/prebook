import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  Loader2,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  getRazorpayConfig,
  type RazorpayConfigResponse,
} from '../../services/razorpayClientService';
import { saveSetting } from '../../services/settingsService';
import { uploadPublicAsset } from '../../services/storageService';
import type { OnlineGatewayMode, PaymentSettings } from '../../types';
import { buildWhatsAppMessage } from '../../utils/receiptGenerator';

const GATEWAY_MODES: Array<{
  value: OnlineGatewayMode;
  title: string;
  desc: string;
}> = [
  {
    value: 'auto',
    title: 'Auto (Recommended)',
    desc: 'Uses Razorpay Checkout automatically when server keys are configured, or Manual UPI QR otherwise.',
  },
  {
    value: 'razorpay',
    title: 'Razorpay Checkout',
    desc: 'Always use Razorpay (UPI, Cards, Netbanking) for online payments.',
  },
  {
    value: 'upi_qr',
    title: 'Manual UPI QR Only',
    desc: 'Always display your static UPI QR code + optional UTR entry.',
  },
];

export const PaymentSettingsPage: React.FC = () => {
  const { payment } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState<PaymentSettings>(payment);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [rzpConfig, setRzpConfig] = useState<RazorpayConfigResponse | null>(
    null
  );
  const [loadingRzp, setLoadingRzp] = useState(true);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  useEffect(() => {
    setForm(payment);
  }, [payment]);

  const loadRazorpayStatus = async (force = false) => {
    setLoadingRzp(true);
    try {
      const cfg = await getRazorpayConfig(force);
      setRzpConfig(cfg);
    } finally {
      setLoadingRzp(false);
    }
  };

  useEffect(() => {
    void loadRazorpayStatus(true);
  }, []);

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

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/razorpay/webhook`
      : '/api/razorpay/webhook';

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      showToast('Could not copy URL.', 'error');
    }
  };

  const currentGatewayMode: OnlineGatewayMode = form.onlineGatewayMode || 'auto';

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Payment Settings
          </h1>
          <p className="text-sm text-[#64748B] mt-0.5">
            Configure online Razorpay gateway mode, UPI QR image, and WhatsApp verification message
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

      {/* Razorpay Gateway Configuration */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-teal-50 text-[#0F766E] flex items-center justify-center shrink-0">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Razorpay Online Gateway (/dhiu)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Controls how online payments behave on the /dhiu DH PG Campus pre-booking page (main / form stays on UPI QR &amp; Offline).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {loadingRzp ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking server...</span>
              </span>
            ) : rzpConfig?.configured ? (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-semibold ${
                  rzpConfig.mode === 'live'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {rzpConfig.mode === 'live'
                    ? 'Configured (Live Mode)'
                    : 'Configured (Test Mode)'}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-100 text-xs font-semibold text-slate-600">
                Server Keys Not Set
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadRazorpayStatus(true)}
              disabled={loadingRzp}
              aria-label="Refresh Razorpay server status"
              title="Refresh server status"
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-800 hover:bg-slate-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingRzp ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {GATEWAY_MODES.map((mode) => {
            const active = currentGatewayMode === mode.value;
            return (
              <button
                key={mode.value}
                type="button"
                onClick={() =>
                  setForm((p) => ({ ...p, onlineGatewayMode: mode.value }))
                }
                className={`text-left p-3.5 rounded-xl border transition-all ${
                  active
                    ? 'border-[#0D9488] bg-teal-50/70 ring-1 ring-[#0D9488]/30'
                    : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="text-xs font-bold text-[#0F172A]">
                  {mode.title}
                </div>
                <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed">
                  {mode.desc}
                </p>
              </button>
            );
          })}
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-700">
              Server Environment Variables (.env)
            </span>
            <span className="text-[11px] text-slate-500 font-mono-num">
              {rzpConfig?.keyId ? `Key: ${rzpConfig.keyId}` : 'RAZORPAY_KEY_ID not loaded'}
              {' · '}
              {rzpConfig?.webhookConfigured
                ? 'Webhook secret active'
                : 'Webhook secret not set'}
            </span>
          </div>
          <p className="text-slate-600 leading-relaxed">
            API secrets remain strictly on the backend server. Configure{' '}
            <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono-num">
              RAZORPAY_KEY_ID
            </code>
            ,{' '}
            <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono-num">
              RAZORPAY_KEY_SECRET
            </code>
            , and{' '}
            <code className="px-1 py-0.5 rounded bg-white border border-slate-200 font-mono-num">
              RAZORPAY_WEBHOOK_SECRET
            </code>{' '}
            in your server <code className="font-mono-num">.env</code> file.
          </p>

          <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="text-slate-600 font-medium shrink-0">
              Webhook URL:
            </span>
            <div className="flex-1 flex items-center gap-2 min-w-0">
              <code className="flex-1 truncate px-2.5 py-1.5 rounded-md bg-white border border-slate-200 font-mono-num text-[11px] text-slate-700">
                {webhookUrl}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyWebhook()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold shrink-0"
              >
                {copiedWebhook ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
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
