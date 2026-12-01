import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import {
  resetAllSettingsToDefaults,
  saveSetting,
} from '../../services/settingsService';
import type { ContentSettings, WizardInstruction } from '../../types';

export const StepContentPage: React.FC = () => {
  const { content } = useSettings();
  const { showToast } = useToast();
  const [form, setForm] = useState<ContentSettings>(content);
  const [saving, setSaving] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [newPhone, setNewPhone] = useState('');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  useEffect(() => {
    setForm(content);
  }, [content]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveSetting('content', form);
      showToast('Wizard content saved and updated live.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to save step content.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmResetDefaults = async () => {
    setResetting(true);
    try {
      await resetAllSettingsToDefaults();
      showToast(
        'All content, pricing, payment, and site defaults restored without affecting bookings.',
        'success'
      );
      setConfirmResetOpen(false);
    } catch (err) {
      console.error(err);
      showToast('Failed to reset content to defaults.', 'error');
    } finally {
      setResetting(false);
    }
  };

  const addInstruction = () => {
    const newInst: WizardInstruction = {
      id: `inst-${Date.now()}`,
      textMl: '',
      textEn: '',
      type: 'text',
    };
    setForm((p) => ({
      ...p,
      instructions: [...p.instructions, newInst],
    }));
  };

  const updateInstruction = (
    idx: number,
    patch: Partial<WizardInstruction>
  ) => {
    setForm((p) => {
      const next = [...p.instructions];
      next[idx] = { ...next[idx], ...patch };
      return { ...p, instructions: next };
    });
  };

  const removeInstruction = (idx: number) => {
    setForm((p) => ({
      ...p,
      instructions: p.instructions.filter((_, i) => i !== idx),
    }));
  };

  const moveInstruction = (from: number, to: number) => {
    if (to < 0 || to >= form.instructions.length || from === to) return;
    setForm((p) => {
      const next = [...p.instructions];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...p, instructions: next };
    });
  };

  const addPhone = () => {
    const cleaned = newPhone.trim();
    if (!cleaned) return;
    setForm((p) => ({
      ...p,
      contactPhones: [...p.contactPhones, cleaned],
    }));
    setNewPhone('');
  };

  return (
    <>
      <form onSubmit={handleSave} className="space-y-6 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">
              Step Content Editor
            </h1>
            <p className="text-sm text-[#64748B] mt-0.5">
              Edit English and Malayalam text across all 4 steps of the Al-HUDA wizard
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
              <span>Save Content</span>
            </button>
          </div>
        </div>

        {/* Welcome, Header & Price Labels */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Header, Welcome Screen &amp; Pricing Labels
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Wizard Title
              </label>
              <input
                type="text"
                value={form.wizardTitle}
                onChange={(e) =>
                  setForm((p) => ({ ...p, wizardTitle: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Pre-booking Offer Badge
              </label>
              <input
                type="text"
                value={form.prebookOfferBadge}
                onChange={(e) =>
                  setForm((p) => ({ ...p, prebookOfferBadge: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Regular Price Label (Strikethrough Row)
              </label>
              <input
                type="text"
                value={form.regularPriceLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, regularPriceLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Pre-booking Price Label
              </label>
              <input
                type="text"
                value={form.prebookPriceLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, prebookPriceLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Welcome Title (English)
              </label>
              <input
                type="text"
                value={form.welcomeTitle}
                onChange={(e) =>
                  setForm((p) => ({ ...p, welcomeTitle: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Welcome Title (Malayalam)
              </label>
              <input
                type="text"
                value={form.welcomeTitleMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, welcomeTitleMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Welcome Subtitle (English)
              </label>
              <input
                type="text"
                value={form.welcomeSubtitle}
                onChange={(e) =>
                  setForm((p) => ({ ...p, welcomeSubtitle: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Welcome Subtitle (Malayalam)
              </label>
              <input
                type="text"
                value={form.welcomeSubtitleMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, welcomeSubtitleMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>
          </div>
        </div>

        {/* Instructions Drag-and-Drop List */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Step 1 Instructions (Drag to Reorder)
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Drag rows using the handle or use the arrow buttons to reorder
              </p>
            </div>
            <button
              type="button"
              onClick={addInstruction}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-50 text-[#0F766E] hover:bg-teal-100 text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Add Instruction</span>
            </button>
          </div>

          <div className="space-y-3">
            {form.instructions.map((inst, idx) => (
              <div
                key={inst.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) {
                    moveInstruction(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                className={`p-4 rounded-xl border bg-slate-50/70 space-y-3 transition-colors ${
                  dragIdx === idx
                    ? 'border-[#0D9488] bg-teal-50/40'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="cursor-grab text-slate-400 hover:text-slate-600"
                      title="Drag to reorder"
                    >
                      <GripVertical className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-teal-100 text-[#0F766E] tabular-nums">
                      #{idx + 1}
                    </span>
                    <select
                      value={inst.type}
                      onChange={(e) =>
                        updateInstruction(idx, {
                          type: e.target.value as WizardInstruction['type'],
                        })
                      }
                      className="px-2.5 py-1 rounded-md border border-slate-300 bg-white text-xs font-medium"
                    >
                      <option value="text">Standard Text</option>
                      <option value="whatsapp">Include WhatsApp Group Link</option>
                      <option value="phones">Include Phone Numbers</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveInstruction(idx, idx - 1)}
                      disabled={idx === 0}
                      aria-label="Move up"
                      className="p-1.5 rounded text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveInstruction(idx, idx + 1)}
                      disabled={idx === form.instructions.length - 1}
                      aria-label="Move down"
                      className="p-1.5 rounded text-slate-500 hover:bg-slate-200 disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeInstruction(idx)}
                      aria-label="Remove instruction"
                      className="p-1.5 rounded text-[#DC2626] hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Malayalam Text
                    </label>
                    <textarea
                      rows={2}
                      value={inst.textMl}
                      onChange={(e) =>
                        updateInstruction(idx, { textMl: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-malayalam text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      English Helper Text (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={inst.textEn}
                      onChange={(e) =>
                        updateInstruction(idx, { textEn: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* WhatsApp & Contact Numbers */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
          <h2 className="text-base font-semibold text-[#0F172A]">
            WhatsApp Group &amp; Contact Phones
          </h2>
          <p className="text-xs text-[#64748B]">
            Leave WhatsApp Group URL blank to hide the group link button on Step 1.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                WhatsApp Group URL (Optional)
              </label>
              <input
                type="url"
                value={form.whatsappGroupUrl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, whatsappGroupUrl: e.target.value }))
                }
                placeholder="https://chat.whatsapp.com/..."
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                WhatsApp Link Label
              </label>
              <input
                type="text"
                value={form.whatsappGroupLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, whatsappGroupLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              Contact Phone Numbers (Shown in Step 1 &amp; Step 4 Assistance)
            </label>
            <div className="flex flex-wrap gap-2">
              {form.contactPhones.map((phone, i) => (
                <div
                  key={`${phone}-${i}`}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-800 tabular-nums"
                >
                  <span>{phone}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        contactPhones: p.contactPhones.filter(
                          (_, idx) => idx !== i
                        ),
                      }))
                    }
                    className="text-[#DC2626] hover:text-red-700"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-2 max-w-xs pt-1">
              <input
                type="text"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+91 9544568133"
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 text-sm tabular-nums"
              />
              <button
                type="button"
                onClick={addPhone}
                className="px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
              >
                Add
              </button>
            </div>
          </div>
        </div>

        {/* Step 2 Darul Huda Student & Campus Labels */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Step 2: Darul Huda Student &amp; Campus Labels
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Customize the English and Malayalam labels for the student question, Yes/No choices, and campus selector
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Student Question (English)
              </label>
              <input
                type="text"
                value={form.studentQuestionEn}
                onChange={(e) =>
                  setForm((p) => ({ ...p, studentQuestionEn: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Student Question (Malayalam)
              </label>
              <input
                type="text"
                value={form.studentQuestionMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, studentQuestionMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Yes Option (English)
              </label>
              <input
                type="text"
                value={form.studentYesLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, studentYesLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Yes Option (Malayalam)
              </label>
              <input
                type="text"
                value={form.studentYesLabelMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, studentYesLabelMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No Option (English)
              </label>
              <input
                type="text"
                value={form.studentNoLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, studentNoLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                No Option (Malayalam)
              </label>
              <input
                type="text"
                value={form.studentNoLabelMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, studentNoLabelMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Campus Dropdown Label (English)
              </label>
              <input
                type="text"
                value={form.campusSelectLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, campusSelectLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Campus Dropdown Label (Malayalam)
              </label>
              <input
                type="text"
                value={form.campusSelectLabelMl}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    campusSelectLabelMl: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Campus Dropdown Placeholder
              </label>
              <input
                type="text"
                value={form.campusSelectPlaceholder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    campusSelectPlaceholder: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Admission Number Label (English)
              </label>
              <input
                type="text"
                value={form.admissionNumberLabel}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    admissionNumberLabel: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Admission Number Label (Malayalam)
              </label>
              <input
                type="text"
                value={form.admissionNumberLabelMl}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    admissionNumberLabelMl: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Admission Number Placeholder
              </label>
              <input
                type="text"
                value={form.admissionNumberPlaceholder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    admissionNumberPlaceholder: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Enrollment Number Label (English — shown when campus has departments)
              </label>
              <input
                type="text"
                value={form.enrollmentNumberLabel}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    enrollmentNumberLabel: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Enrollment Number Label (Malayalam)
              </label>
              <input
                type="text"
                value={form.enrollmentNumberLabelMl}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    enrollmentNumberLabelMl: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Enrollment Number Placeholder
              </label>
              <input
                type="text"
                value={form.enrollmentNumberPlaceholder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    enrollmentNumberPlaceholder: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Department Dropdown Label (English)
              </label>
              <input
                type="text"
                value={form.departmentSelectLabel}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    departmentSelectLabel: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Department Dropdown Label (Malayalam)
              </label>
              <input
                type="text"
                value={form.departmentSelectLabelMl}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    departmentSelectLabelMl: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Department Dropdown Placeholder
              </label>
              <input
                type="text"
                value={form.departmentSelectPlaceholder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    departmentSelectPlaceholder: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Class Dropdown Label (English)
              </label>
              <input
                type="text"
                value={form.classSelectLabel}
                onChange={(e) =>
                  setForm((p) => ({ ...p, classSelectLabel: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Class Dropdown Label (Malayalam)
              </label>
              <input
                type="text"
                value={form.classSelectLabelMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, classSelectLabelMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Class Dropdown Placeholder
              </label>
              <input
                type="text"
                value={form.classSelectPlaceholder}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    classSelectPlaceholder: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
          </div>
        </div>

        {/* Step 3 & 4 Copy, Delivery Descriptions & Button Labels */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4 text-sm">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Step 3 &amp; 4 Notices, Delivery Options &amp; Button Labels
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Postal Delivery Description
              </label>
              <input
                type="text"
                value={form.postalDeliveryDescription}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    postalDeliveryDescription: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Direct Pickup Description
              </label>
              <input
                type="text"
                value={form.directPickupDescription}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    directPickupDescription: e.target.value,
                  }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Offline Payment Info (English)
              </label>
              <textarea
                rows={3}
                value={form.offlineInfoEn}
                onChange={(e) =>
                  setForm((p) => ({ ...p, offlineInfoEn: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Offline Payment Info (Malayalam)
              </label>
              <textarea
                rows={3}
                value={form.offlineInfoMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, offlineInfoMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Step 3 Offline Summary Note (use {'{amount}'})
              </label>
              <input
                type="text"
                value={form.offlineNoticeText}
                onChange={(e) =>
                  setForm((p) => ({ ...p, offlineNoticeText: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Online Important Notice (English)
              </label>
              <textarea
                rows={2}
                value={form.importantNotice}
                onChange={(e) =>
                  setForm((p) => ({ ...p, importantNotice: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Online Important Notice (Malayalam)
              </label>
              <textarea
                rows={2}
                value={form.importantNoticeMl}
                onChange={(e) =>
                  setForm((p) => ({ ...p, importantNoticeMl: e.target.value }))
                }
                className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(
              [
                ['back', 'Back Button'],
                ['continue', 'Continue Button'],
                ['confirm', 'Confirm Button'],
                ['shareScreenshot', 'WhatsApp Button'],
                ['downloadReceipt', 'Receipt Button'],
              ] as const
            ).map(([key, label]) => (
              <div key={key}>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  {label}
                </label>
                <input
                  type="text"
                  value={form.buttonLabels[key]}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      buttonLabels: { ...p.buttonLabels, [key]: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmResetOpen}
        variant="primary"
        title="Reset Content & Settings to Defaults?"
        description="This will restore all step text, Malayalam instructions, phone numbers, pricing, payment defaults, and site branding to the Al-HUDA defaults. Existing bookings will NOT be deleted."
        confirmLabel="Reset to Defaults"
        loading={resetting}
        onConfirm={handleConfirmResetDefaults}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </>
  );
};
