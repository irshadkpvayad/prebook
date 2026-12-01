import React, { useEffect, useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  resetAllSettingsToDefaults,
  saveSetting,
} from '../../services/settingsService';
import type { FormFieldKey, PricingSettings } from '../../types';

const FIELD_ORDER: FormFieldKey[] = [
  'fullName',
  'place',
  'phone',
  'phone2',
  'address',
  'postOffice',
  'pinCode',
];

export const PricingSettingsPage: React.FC = () => {
  const { pricing } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState<PricingSettings>(pricing);
  const [saving, setSaving] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setForm(pricing);
  }, [pricing]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.enableOnlinePayment && !form.enableOfflinePayment) {
      showToast('At least one payment method must remain enabled.', 'error');
      return;
    }
    if (
      form.enableOnlinePayment &&
      !form.enablePostalDelivery &&
      !form.enableDirectPickup
    ) {
      showToast(
        'At least one delivery method must be enabled for online payments.',
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      await saveSetting('pricing', form);
      showToast('Form & pricing settings saved and synced live.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to save pricing settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmResetDefaults = async () => {
    setResetting(true);
    try {
      await resetAllSettingsToDefaults();
      showToast(
        'All site content, pricing, payment, and theme settings reset to Al-HUDA defaults.',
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

  return (
    <>
      <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Form &amp; Pricing Settings
            </h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Changes apply instantaneously on the public Al-HUDA pre-booking wizard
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
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>Save Settings</span>
            </button>
          </div>
        </div>

        {/* Pricing & Quantities */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Pricing &amp; Order Limits
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Enter the actual (cutting/strikethrough) amount first, then the discounted offer amount
              </p>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-xs tabular-nums">
              {form.regularPrice > form.prebookPrice && (
                <span className="text-slate-500 line-through">
                  Rs {form.regularPrice}
                </span>
              )}
              <span className="font-bold text-[#0F766E]">
                Rs {form.prebookPrice}
              </span>
              {form.regularPrice > form.prebookPrice && (
                <span className="text-[#16A34A] font-semibold">
                  · Save Rs {form.regularPrice - form.prebookPrice}
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Actual / Cutting Amount (Rs)
              </label>
              <input
                type="number"
                min={0}
                value={form.regularPrice}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    regularPrice: Math.max(0, Number(e.target.value)),
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 tabular-nums text-slate-600 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
              />
              <span className="block text-[11px] text-[#64748B] mt-1">
                Shown struck-through on site
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Offer / Pre-Booking Amount (Rs)
              </label>
              <input
                type="number"
                min={0}
                value={form.prebookPrice}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    prebookPrice: Math.max(0, Number(e.target.value)),
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 tabular-nums font-semibold text-[#0F766E] focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
              />
              <span className="block text-[11px] text-[#64748B] mt-1">
                Amount charged per copy
              </span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Postal Delivery Charge (Rs)
              </label>
              <input
                type="number"
                min={0}
                value={form.postalCharge}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    postalCharge: Math.max(0, Number(e.target.value)),
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Max Copies Per Booking
              </label>
              <input
                type="number"
                min={1}
                max={1000}
                value={form.maxCopies}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    maxCopies: Math.max(1, Number(e.target.value)),
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
              />
            </div>
          </div>

          {form.prebookPrice > form.regularPrice && form.regularPrice > 0 && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2">
              Note: Offer amount (Rs {form.prebookPrice}) is currently higher than the actual cutting amount (Rs {form.regularPrice}). The cutting price will stay hidden until the actual amount is greater.
            </p>
          )}
        </div>

        {/* Availability & Toggles */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Payment, Delivery &amp; Booking Status
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            {[
              {
                key: 'enableOnlinePayment' as const,
                label: 'Enable Online Payment (UPI / QR)',
              },
              {
                key: 'enableOfflinePayment' as const,
                label: 'Enable Offline Payment (Cash / Counter)',
              },
              {
                key: 'enablePostalDelivery' as const,
                label: 'Enable Postal Delivery',
              },
              {
                key: 'enableDirectPickup' as const,
                label: 'Enable Direct Pickup',
              },
            ].map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 cursor-pointer"
              >
                <span className="font-medium text-slate-800">{item.label}</span>
                <input
                  type="checkbox"
                  checked={form[item.key]}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, [item.key]: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0D9488] rounded"
                />
              </label>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-4">
            <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  Pre-booking Open
                </div>
                <div className="text-xs text-[#64748B]">
                  Turn off to temporarily pause public submissions and display a
                  closed message
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.prebookingOpen}
                onChange={(e) =>
                  setForm((p) => ({ ...p, prebookingOpen: e.target.checked }))
                }
                className="w-5 h-5 accent-[#0D9488] rounded"
              />
            </label>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                Custom &ldquo;Bookings Closed&rdquo; Message
              </label>
              <textarea
                rows={2}
                value={form.closedMessage}
                onChange={(e) =>
                  setForm((p) => ({ ...p, closedMessage: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Darul Huda Student & Campus Rules */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Darul Huda Student &amp; Campus Selection
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Control Step 2 student verification and campus requirement (edit English &amp; Malayalam text in Step Content)
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <label className="flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-800">
                  Ask &ldquo;Are you currently studying in Darul Huda Islamic University?&rdquo; question
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  Displays the Yes/No student question after Pin Code in Step 2
                </div>
              </div>
              <input
                type="checkbox"
                checked={form.askDarulHudaStudent}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    askDarulHudaStudent: e.target.checked,
                  }))
                }
                className="w-4 h-4 mt-0.5 accent-[#0D9488] rounded shrink-0"
              />
            </label>

            <label
              className={`flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 ${
                form.askDarulHudaStudent
                  ? 'cursor-pointer'
                  : 'opacity-50 cursor-not-allowed'
              }`}
            >
              <div>
                <div className="font-semibold text-slate-800">
                  Campus selection required when answer is Yes
                </div>
                <div className="text-xs text-[#64748B] mt-0.5">
                  If campus list is empty, turning this off allows continuing without a campus
                </div>
              </div>
                <input
                  type="checkbox"
                  disabled={!form.askDarulHudaStudent}
                  checked={form.requireCampusSelection}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      requireCampusSelection: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 mt-0.5 accent-[#0D9488] rounded shrink-0"
                />
              </label>

              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 ${
                  form.askDarulHudaStudent
                    ? 'cursor-pointer'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="font-semibold text-slate-800">
                    Admission / Enrollment Number required when answer is Yes
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    Requires Darul Huda students to enter their admission number (automatically shows Enrollment Number if the campus has departments)
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!form.askDarulHudaStudent}
                  checked={form.requireAdmissionNumber}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      requireAdmissionNumber: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 mt-0.5 accent-[#0D9488] rounded shrink-0"
                />
              </label>

              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 ${
                  form.askDarulHudaStudent
                    ? 'cursor-pointer'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="font-semibold text-slate-800">
                    Department selection required when campus has departments
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    Hidden automatically on campuses with no departments assigned
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!form.askDarulHudaStudent}
                  checked={form.requireDepartmentSelection}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      requireDepartmentSelection: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 mt-0.5 accent-[#0D9488] rounded shrink-0"
                />
              </label>

              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border border-slate-200 bg-slate-50/70 ${
                  form.askDarulHudaStudent
                    ? 'cursor-pointer'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <div>
                  <div className="font-semibold text-slate-800">
                    Class selection required when answer is Yes
                  </div>
                  <div className="text-xs text-[#64748B] mt-0.5">
                    Hidden automatically when a campus only has departments and no classes
                  </div>
                </div>
                <input
                  type="checkbox"
                  disabled={!form.askDarulHudaStudent}
                  checked={form.requireClassSelection}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      requireClassSelection: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 mt-0.5 accent-[#0D9488] rounded shrink-0"
                />
              </label>
            </div>
          </div>

        {/* Form Fields Editor */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Step 2 Personal Details Fields
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Customize field labels, placeholders, visibility, and required
              validation rules
            </p>
          </div>

          <div className="space-y-3">
            {FIELD_ORDER.map((key) => {
              const cfg = form.formFields[key];
              return (
                <div
                  key={key}
                  className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                >
                  <div className="md:col-span-2 flex items-center gap-3 pb-1">
                    <span className="text-xs font-mono-num font-bold text-slate-600">
                      {key}
                    </span>
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Label
                    </label>
                    <input
                      type="text"
                      value={cfg.label}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          formFields: {
                            ...p.formFields,
                            [key]: { ...cfg, label: e.target.value },
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Placeholder
                    </label>
                    <input
                      type="text"
                      value={cfg.placeholder}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          formFields: {
                            ...p.formFields,
                            [key]: { ...cfg, placeholder: e.target.value },
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <div className="md:col-span-2 flex items-center justify-end gap-4 pb-1.5 text-xs font-medium text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.enabled}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            formFields: {
                              ...p.formFields,
                              [key]: { ...cfg, enabled: e.target.checked },
                            },
                          }))
                        }
                        className="accent-[#0D9488]"
                      />
                      <span>Show</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={cfg.required}
                        disabled={!cfg.enabled}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            formFields: {
                              ...p.formFields,
                              [key]: { ...cfg, required: e.target.checked },
                            },
                          }))
                        }
                        className="accent-[#0D9488]"
                      />
                      <span>Req</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmResetOpen}
        variant="primary"
        title="Reset Content & Settings to Defaults?"
        description="This will restore all pricing (Rs 300 regular / Rs 250 pre-booking / Rs 60 postal), Step 1–4 text, payment template, and site theme colors to Al-HUDA defaults. Existing bookings will NOT be deleted."
        confirmLabel="Reset to Defaults"
        loading={resetting}
        onConfirm={handleConfirmResetDefaults}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
};
