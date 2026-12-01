import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDownAZ,
  Building2,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  GripVertical,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { useBookings } from '../../hooks/useBookings';
import { subscribeAllCampuses } from '../../services/campusService';
import {
  bulkAssignCampusesToDepartments,
  bulkDeleteDepartments,
  bulkImportDepartments,
  bulkSetDepartmentsActive,
  createDepartment,
  deleteDepartment,
  reorderDepartments,
  subscribeAllDepartments,
  updateDepartment,
  type BulkDepartmentImportOp,
} from '../../services/departmentService';
import type { Campus, Department } from '../../types';

type StatusFilter = 'all' | 'active' | 'inactive';

const DEMO_PASTE_LINES = [
  'Department of Quran & Hadith',
  'Department of Fiqh & Usul al-Fiqh',
  'Department of Aqidah & Philosophy',
  'Department of Arabic Language & Literature',
  'Department of English & Humanities',
].join('\n');

const DEMO_PASTE_ML_EXAMPLE =
  'Department of Quran & Hadith | ഖുർആൻ & ഹദീസ് ഡിപ്പാർട്ട്മെന്റ്';

interface PreviewRow {
  rowNum: number;
  name: string;
  nameMl: string;
  active: boolean;
  status: 'new' | 'update' | 'skipped' | 'invalid';
  reason: string;
  existingId?: string;
}

const PAGE_SIZE = 20;

interface CampusAssignmentChecklistProps {
  campuses: Campus[];
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
}

const CampusAssignmentChecklist: React.FC<CampusAssignmentChecklistProps> = ({
  campuses,
  selectedIds,
  onChange,
}) => {
  const [campusSearch, setCampusSearch] = useState('');

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allCampusIds = useMemo(() => campuses.map((c) => c.id), [campuses]);

  const filteredCampuses = useMemo(() => {
    const q = campusSearch.trim().toLowerCase();
    if (!q) return campuses;
    return campuses.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.nameMl && c.nameMl.toLowerCase().includes(q))
    );
  }, [campuses, campusSearch]);

  const handleToggleCampus = (campusId: string) => {
    if (selectedSet.has(campusId)) {
      onChange(selectedIds.filter((id) => id !== campusId));
    } else {
      onChange([...selectedIds, campusId]);
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-600 tabular-nums">
          Assign to Campuses ({selectedIds.length} of {campuses.length} selected)
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={campuses.length === 0 || selectedIds.length === campuses.length}
            onClick={() => onChange(allCampusIds)}
            className="px-2.5 py-1 rounded-md border border-teal-200 bg-teal-50 hover:bg-teal-100 disabled:opacity-45 text-xs font-semibold text-[#0F766E] transition-colors"
          >
            Select All
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => onChange([])}
            className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-xs font-semibold text-slate-600 transition-colors"
          >
            Deselect All
          </button>
        </div>
      </div>

      {campuses.length === 0 ? (
        <div className="p-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-center space-y-1.5">
          <p className="text-xs font-medium text-slate-600">
            No campuses exist yet.
          </p>
          <Link
            to="/admin/campuses"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] hover:underline"
          >
            <Building2 className="w-3.5 h-3.5" />
            <span>Add Campuses first</span>
          </Link>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
          {campuses.length > 5 && (
            <div className="p-2 border-b border-slate-200 bg-slate-50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={campusSearch}
                  onChange={(e) => setCampusSearch(e.target.value)}
                  placeholder="Filter campuses..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0D9488]"
                />
              </div>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
            {filteredCampuses.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                No campuses match &ldquo;{campusSearch}&rdquo;
              </div>
            ) : (
              filteredCampuses.map((campus) => {
                const checked = selectedSet.has(campus.id);
                return (
                  <label
                    key={campus.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                      checked ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#0D9488] border-[#0D9488] text-white'
                            : 'bg-white border-slate-300'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleCampus(campus.id)}
                        className="sr-only"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-800 truncate">
                          {campus.name}
                        </div>
                        {campus.nameMl && (
                          <div className="text-[11px] font-malayalam text-slate-500 truncate">
                            {campus.nameMl}
                          </div>
                        )}
                      </div>
                    </div>
                    {!campus.active && (
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold shrink-0">
                        Inactive
                      </span>
                    )}
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export const DepartmentsPage: React.FC = () => {
  const { bookings } = useBookings();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [departments, setDepartments] = useState<Department[]>([]);
  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [campusFilter, setCampusFilter] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [sortingAZ, setSortingAZ] = useState(false);

  // Add / Edit Modal
  const [editorMode, setEditorMode] = useState<'add' | 'edit' | null>(null);
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(
    null
  );
  const [nameInput, setNameInput] = useState('');
  const [nameMlInput, setNameMlInput] = useState('');
  const [activeInput, setActiveInput] = useState(true);
  const [assignedCampusIds, setAssignedCampusIds] = useState<string[]>([]);
  const [syncBookingsName, setSyncBookingsName] = useState(true);
  const [editorError, setEditorError] = useState('');
  const [savingEditor, setSavingEditor] = useState(false);

  // Delete Modal
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Bulk Assign Campuses & Bulk Delete
  const [bulkAssignOpen, setBulkAssignOpen] = useState(false);
  const [bulkCampusIds, setBulkCampusIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Bulk Add Modal (Paste Text + Upload Excel)
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkTab, setBulkTab] = useState<'paste' | 'excel'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [bulkImportCampusIds, setBulkImportCampusIds] = useState<string[]>([]);
  const [excelMode, setExcelMode] = useState<'skip' | 'update'>('skip');
  const [excelFileName, setExcelFileName] = useState('');
  const [excelError, setExcelError] = useState('');
  const [excelRawRows, setExcelRawRows] = useState<
    Array<{ rowNum: number; name: string; nameMl: string; active: boolean }>
  >([]);
  const [importing, setImporting] = useState(false);
  const [dragOverFile, setDragOverFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const paramCampus = searchParams.get('campusId');
    if (paramCampus) {
      setCampusFilter(paramCampus);
    }
  }, [searchParams]);

  useEffect(() => {
    const unsubDepartments = subscribeAllDepartments((items) => {
      setDepartments(items);
      setLoading(false);
    });
    const unsubCampuses = subscribeAllCampuses((items) => {
      setCampuses(items);
    });
    return () => {
      unsubDepartments();
      unsubCampuses();
    };
  }, []);

  const campusMap = useMemo(() => {
    const map = new Map<string, Campus>();
    for (const c of campuses) map.set(c.id, c);
    return map;
  }, [campuses]);

  const bookingsCountByDepartment = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of bookings) {
      if (b.departmentId) {
        map.set(b.departmentId, (map.get(b.departmentId) || 0) + 1);
      }
    }
    return map;
  }, [bookings]);

  const existingNameMap = useMemo(() => {
    const map = new Map<string, Department>();
    for (const dept of departments) {
      map.set(dept.name.trim().toLowerCase(), dept);
    }
    return map;
  }, [departments]);

  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((dept) => {
      if (statusFilter === 'active' && !dept.active) return false;
      if (statusFilter === 'inactive' && dept.active) return false;
      if (campusFilter === 'unassigned') {
        const validAssigned = dept.campusIds.filter((cid) => campusMap.has(cid));
        if (validAssigned.length > 0) return false;
      } else if (campusFilter !== 'all') {
        if (!dept.campusIds.includes(campusFilter)) return false;
      }
      if (q) {
        const hay = `${dept.name} ${dept.nameMl || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [departments, search, statusFilter, campusFilter, campusMap]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDepartments.length / PAGE_SIZE)
  );
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, campusFilter]);

  const paginatedDepartments = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredDepartments.slice(start, start + PAGE_SIZE);
  }, [filteredDepartments, safePage]);

  const canDragReorder =
    search.trim() === '' && statusFilter === 'all' && campusFilter === 'all';

  const allOnPageSelected =
    paginatedDepartments.length > 0 &&
    paginatedDepartments.every((d) => selectedIds.includes(d.id));

  const toggleSelectAllPage = () => {
    const pageIds = paginatedDepartments.map((d) => d.id);
    if (allOnPageSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const openAddModal = () => {
    setEditorMode('add');
    setEditingDepartment(null);
    setNameInput('');
    setNameMlInput('');
    setActiveInput(true);
    setAssignedCampusIds(campuses.map((c) => c.id));
    setSyncBookingsName(true);
    setEditorError('');
  };

  const openEditModal = (dept: Department) => {
    setEditorMode('edit');
    setEditingDepartment(dept);
    setNameInput(dept.name);
    setNameMlInput(dept.nameMl || '');
    setActiveInput(dept.active);
    setAssignedCampusIds(dept.campusIds.filter((cid) => campusMap.has(cid)));
    setSyncBookingsName(true);
    setEditorError('');
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setEditorError('Department name is required.');
      return;
    }
    if (trimmed.length > 200) {
      setEditorError('Department name must be 200 characters or fewer.');
      return;
    }
    const dup = existingNameMap.get(trimmed.toLowerCase());
    if (dup && dup.id !== editingDepartment?.id) {
      setEditorError(`"${dup.name}" already exists.`);
      return;
    }

    setSavingEditor(true);
    try {
      if (editorMode === 'add') {
        const nextOrder =
          departments.length > 0
            ? Math.max(...departments.map((d) => d.order ?? 0)) + 1
            : 0;
        await createDepartment({
          name: trimmed,
          nameMl: nameMlInput.trim(),
          campusIds: assignedCampusIds,
          active: activeInput,
          order: nextOrder,
        });
        showToast(`Added "${trimmed}".`, 'success');
      } else if (editorMode === 'edit' && editingDepartment) {
        const nameChanged = trimmed !== editingDepartment.name;
        await updateDepartment(
          editingDepartment.id,
          {
            name: trimmed,
            nameMl: nameMlInput.trim(),
            campusIds: assignedCampusIds,
            active: activeInput,
          },
          { syncBookingsName: nameChanged && syncBookingsName }
        );
        showToast(`Updated "${trimmed}".`, 'success');
      }
      setEditorMode(null);
      setEditingDepartment(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to save department.', 'error');
    } finally {
      setSavingEditor(false);
    }
  };

  const handleToggleActive = async (dept: Department) => {
    try {
      await updateDepartment(dept.id, { active: !dept.active });
      showToast(
        `${dept.name} marked ${!dept.active ? 'active' : 'inactive'}.`,
        'success'
      );
    } catch (err) {
      console.error(err);
      showToast('Failed to update department status.', 'error');
    }
  };

  const handleDropReorder = async (targetId: string) => {
    if (!draggedId || draggedId === targetId || !canDragReorder) {
      setDraggedId(null);
      return;
    }
    const currentOrder = departments.map((d) => d.id);
    const fromIdx = currentOrder.indexOf(draggedId);
    const toIdx = currentOrder.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggedId(null);
      return;
    }
    const nextOrder = [...currentOrder];
    const [moved] = nextOrder.splice(fromIdx, 1);
    nextOrder.splice(toIdx, 0, moved);
    setDraggedId(null);

    try {
      await reorderDepartments(nextOrder);
      showToast('Department order saved.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to reorder departments.', 'error');
    }
  };

  const handleSortAZ = async () => {
    if (departments.length < 2) return;
    setSortingAZ(true);
    try {
      const sortedIds = [...departments]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((d) => d.id);
      await reorderDepartments(sortedIds);
      showToast('Departments sorted alphabetically (A–Z).', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to sort departments.', 'error');
    } finally {
      setSortingAZ(false);
    }
  };

  const handleDeactivateInstead = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await updateDepartment(deleteTarget.id, { active: false });
      showToast(`"${deleteTarget.name}" deactivated.`, 'success');
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to deactivate department.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteAnyway = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteDepartment(deleteTarget.id);
      showToast(`Deleted "${deleteTarget.name}".`, 'success');
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete department.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkActive = async (active: boolean) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkSetDepartmentsActive(selectedIds, active);
      showToast(
        `${selectedIds.length} department(s) ${active ? 'activated' : 'deactivated'}.`,
        'success'
      );
      setSelectedIds([]);
    } catch (err) {
      console.error(err);
      showToast('Bulk update failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleOpenBulkAssign = () => {
    setBulkCampusIds(campuses.map((c) => c.id));
    setBulkAssignOpen(true);
  };

  const handleConfirmBulkAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkAssignCampusesToDepartments(selectedIds, bulkCampusIds);
      showToast(
        `Assigned ${bulkCampusIds.length} campus(es) to ${selectedIds.length} department(s).`,
        'success'
      );
      setBulkAssignOpen(false);
      setSelectedIds([]);
    } catch (err) {
      console.error(err);
      showToast('Failed to assign campuses.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkDeleteDepartments(selectedIds);
      showToast(`Deleted ${selectedIds.length} department(s).`, 'success');
      setSelectedIds([]);
      setBulkDeleteOpen(false);
    } catch (err) {
      console.error(err);
      showToast('Bulk delete failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const openBulkAddModal = () => {
    setBulkImportCampusIds(campuses.map((c) => c.id));
    setBulkTab('paste');
    setBulkModalOpen(true);
  };

  const handleExportDepartments = () => {
    const rows = departments.map((dept) => ({
      'Department Name': dept.name,
      'Malayalam Name (optional)': dept.nameMl || '',
      'Active (Yes/No)': dept.active ? 'Yes' : 'No',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Departments');
    XLSX.writeFile(
      wb,
      `al-huda-departments-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const handleDownloadDemoExcel = () => {
    const rows = [
      {
        'Department Name': 'Department of Quran & Hadith',
        'Malayalam Name (optional)': 'ഖുർആൻ & ഹദീസ് ഡിപ്പാർട്ട്മെന്റ്',
        'Active (Yes/No)': 'Yes',
      },
      {
        'Department Name': 'Department of Fiqh & Usul al-Fiqh',
        'Malayalam Name (optional)': 'ഫിഖ്ഹ് ഡിപ്പാർട്ട്മെന്റ്',
        'Active (Yes/No)': 'Yes',
      },
      {
        'Department Name': 'Department of Arabic Language & Literature',
        'Malayalam Name (optional)': 'അറബിക് ഡിപ്പാർട്ട്മെന്റ്',
        'Active (Yes/No)': 'Yes',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Departments');
    XLSX.writeFile(wb, 'department-demo.xlsx');
  };

  const pastePreview = useMemo<PreviewRow[]>(() => {
    const lines = pasteText.split(/\r?\n/);
    const seen = new Set<string>();
    const rows: PreviewRow[] = [];

    lines.forEach((rawLine, idx) => {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine) return;

      const pipeIndex = trimmedLine.indexOf('|');
      const name =
        pipeIndex >= 0 ? trimmedLine.slice(0, pipeIndex).trim() : trimmedLine;
      const nameMl =
        pipeIndex >= 0 ? trimmedLine.slice(pipeIndex + 1).trim() : '';

      if (!name) {
        rows.push({
          rowNum: idx + 1,
          name: trimmedLine,
          nameMl,
          active: true,
          status: 'invalid',
          reason: 'Missing English department name before "|"',
        });
        return;
      }

      if (name.length > 200 || nameMl.length > 200) {
        rows.push({
          rowNum: idx + 1,
          name: name.slice(0, 40) + '...',
          nameMl,
          active: true,
          status: 'invalid',
          reason: 'Exceeds 200 character limit',
        });
        return;
      }

      const norm = name.toLowerCase();
      if (seen.has(norm)) {
        rows.push({
          rowNum: idx + 1,
          name,
          nameMl,
          active: true,
          status: 'skipped',
          reason: 'Duplicate line in paste input',
        });
        return;
      }
      seen.add(norm);

      if (existingNameMap.has(norm)) {
        rows.push({
          rowNum: idx + 1,
          name,
          nameMl,
          active: true,
          status: 'skipped',
          reason: 'Already exists in departments',
        });
        return;
      }

      rows.push({
        rowNum: idx + 1,
        name,
        nameMl,
        active: true,
        status: 'new',
        reason: 'Ready to add',
      });
    });

    return rows;
  }, [pasteText, existingNameMap]);

  const handleExcelFile = async (file: File) => {
    setExcelError('');
    setExcelFileName(file.name);
    setExcelRawRows([]);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheetName = wb.SheetNames[0];
      if (!firstSheetName) {
        setExcelError('The uploaded workbook has no sheets.');
        return;
      }
      const sheet = wb.Sheets[firstSheetName];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        defval: '',
      });

      if (matrix.length === 0) {
        setExcelError('The uploaded file is empty.');
        return;
      }

      const headers = matrix[0].map((cell) =>
        String(cell ?? '')
          .trim()
          .toLowerCase()
      );
      const nameColIdx = headers.findIndex(
        (h) => h === 'department name' || h === 'department' || h === 'name'
      );
      if (nameColIdx === -1) {
        setExcelError(
          'Missing required column "Department Name". Download the demo Excel template to verify column headers.'
        );
        return;
      }

      const mlColIdx = headers.findIndex(
        (h) =>
          h === 'malayalam name (optional)' ||
          h === 'malayalam name' ||
          h === 'name ml' ||
          h === 'malayalam'
      );
      const activeColIdx = headers.findIndex(
        (h) =>
          h === 'active (yes/no)' || h === 'active' || h === 'status'
      );

      const parsed: Array<{
        rowNum: number;
        name: string;
        nameMl: string;
        active: boolean;
      }> = [];

      for (let r = 1; r < matrix.length; r++) {
        const row = matrix[r];
        if (!row) continue;
        const name = String(row[nameColIdx] ?? '').trim();
        const nameMl = mlColIdx >= 0 ? String(row[mlColIdx] ?? '').trim() : '';
        const rawActive =
          activeColIdx >= 0
            ? String(row[activeColIdx] ?? '')
                .trim()
                .toLowerCase()
            : 'yes';

        if (!name && !nameMl) continue;

        const isInactive =
          rawActive === 'no' ||
          rawActive === 'false' ||
          rawActive === '0' ||
          rawActive === 'inactive';

        parsed.push({
          rowNum: r + 1,
          name,
          nameMl,
          active: !isInactive,
        });
      }

      if (parsed.length === 0) {
        setExcelError('No data rows found beneath the header row.');
        return;
      }

      setExcelRawRows(parsed);
    } catch (err) {
      console.error(err);
      setExcelError(
        'Could not parse file. Please upload a valid .xlsx, .xls, or .csv file.'
      );
    }
  };

  const excelPreview = useMemo<PreviewRow[]>(() => {
    const seen = new Set<string>();
    return excelRawRows.map((row) => {
      if (!row.name) {
        return {
          ...row,
          status: 'invalid',
          reason: 'Department Name is empty',
        };
      }
      if (row.name.length > 200 || row.nameMl.length > 200) {
        return {
          ...row,
          status: 'invalid',
          reason: 'Exceeds 200 character limit',
        };
      }
      const norm = row.name.toLowerCase();
      if (seen.has(norm)) {
        return {
          ...row,
          status: 'skipped',
          reason: 'Duplicate row in file',
        };
      }
      seen.add(norm);

      const existing = existingNameMap.get(norm);
      if (existing) {
        if (excelMode === 'update') {
          return {
            ...row,
            status: 'update',
            reason: 'Updates Malayalam name, campuses & active status',
            existingId: existing.id,
          };
        }
        return {
          ...row,
          status: 'skipped',
          reason: 'Already exists (skipped)',
        };
      }

      return {
        ...row,
        status: 'new',
        reason: 'Ready to add',
      };
    });
  }, [excelRawRows, existingNameMap, excelMode]);

  const activePreviewRows = bulkTab === 'paste' ? pastePreview : excelPreview;
  const actionableOps = useMemo<BulkDepartmentImportOp[]>(() => {
    return activePreviewRows
      .filter((r) => r.status === 'new' || r.status === 'update')
      .map((r) => ({
        mode: r.status === 'update' ? 'update' : 'create',
        id: r.existingId,
        name: r.name,
        nameMl: r.nameMl,
        campusIds: bulkImportCampusIds,
        active: r.active,
      }));
  }, [activePreviewRows, bulkImportCampusIds]);

  const skippedCount = activePreviewRows.filter(
    (r) => r.status === 'skipped' || r.status === 'invalid'
  ).length;

  const handleConfirmImport = async () => {
    if (actionableOps.length === 0) return;
    setImporting(true);
    try {
      const nextOrder =
        departments.length > 0
          ? Math.max(...departments.map((d) => d.order ?? 0)) + 1
          : 0;
      await bulkImportDepartments(actionableOps, nextOrder);
      const addedCount = actionableOps.filter((o) => o.mode === 'create').length;
      const updatedCount = actionableOps.filter((o) => o.mode === 'update').length;
      if (updatedCount > 0) {
        showToast(
          `${addedCount} added, ${updatedCount} updated, ${skippedCount} skipped.`,
          'success'
        );
      } else {
        showToast(`${addedCount} added, ${skippedCount} skipped.`, 'success');
      }
      setBulkModalOpen(false);
      setPasteText('');
      setExcelRawRows([]);
      setExcelFileName('');
      setExcelError('');
    } catch (err) {
      console.error(err);
      showToast('Bulk import failed. Please try again.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const activeTotal = departments.filter((d) => d.active).length;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0F172A]">Departments</h1>
          <p className="text-sm text-[#64748B] mt-0.5 tabular-nums">
            {departments.length} total · {activeTotal} active ·{' '}
            {departments.length - activeTotal} inactive
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={sortingAZ || departments.length < 2}
            onClick={handleSortAZ}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            {sortingAZ ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
            ) : (
              <ArrowDownAZ className="w-4 h-4 text-slate-500" />
            )}
            <span>Sort A–Z</span>
          </button>

          <button
            type="button"
            disabled={departments.length === 0}
            onClick={handleExportDepartments}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Download className="w-4 h-4 text-slate-500" />
            <span>Export departments</span>
          </button>

          <button
            type="button"
            onClick={openBulkAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-[#0F766E] transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>Bulk Add</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Add Department</span>
          </button>
        </div>
      </div>

      {/* Info Banner */}
      <div className="rounded-xl border border-teal-200/80 bg-teal-50/60 px-4 py-3 text-xs text-[#0F766E] leading-relaxed">
        Campuses with assigned departments automatically show{' '}
        <strong>Enrollment Number</strong> instead of{' '}
        <strong>Admission Number</strong> on the public form. Campuses that
        have departments and no assigned classes automatically hide the Class
        selector.
      </div>

      {/* Search, Campus Filter & Status Filter */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search department by English or Malayalam name..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
            />
          </div>

          <select
            value={campusFilter}
            onChange={(e) => setCampusFilter(e.target.value)}
            aria-label="Filter departments by campus"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488] max-w-xs"
          >
            <option value="all">All Campuses</option>
            <option value="unassigned">Unassigned (No Campus)</option>
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-3 py-1 rounded-md text-xs font-semibold capitalize transition-colors ${
                  statusFilter === status
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            Showing {filteredDepartments.length} of {departments.length}
          </span>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[#0F766E] tabular-nums">
            {selectedIds.length} department(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleOpenBulkAssign}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E]"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Assign Campuses</span>
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkActive(true)}
              className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs font-semibold text-[#16A34A] hover:bg-green-50"
            >
              Bulk Activate
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => handleBulkActive(false)}
              className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 text-xs font-semibold text-amber-700 hover:bg-amber-50"
            >
              Bulk Deactivate
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-white border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
            >
              Bulk Delete
            </button>
          </div>
        </div>
      )}

      {/* Departments Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="h-11 bg-slate-100 rounded-lg animate-pulse"
              />
            ))}
          </div>
        ) : filteredDepartments.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#0D9488] flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              {departments.length === 0
                ? 'No departments added yet'
                : 'No departments match your current filter'}
            </p>
            <p className="text-xs text-[#64748B]">
              {departments.length === 0
                ? 'Add departments individually or use Bulk Add to import from text or Excel.'
                : 'Try clearing the search query or switching filters.'}
            </p>
            {departments.length === 0 && (
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] text-white text-xs font-semibold hover:bg-[#0F766E]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Department</span>
                </button>
                <button
                  type="button"
                  onClick={openBulkAddModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  <Upload className="w-4 h-4" />
                  <span>Bulk Add</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {!canDragReorder && (
              <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                Drag-and-drop reordering is available when viewing &ldquo;All Campuses&rdquo; and &ldquo;All&rdquo; statuses with an empty search box.
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs font-semibold text-[#64748B] border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <button
                        type="button"
                        onClick={toggleSelectAllPage}
                        aria-label="Select all departments on page"
                        className="text-slate-500 hover:text-[#0D9488]"
                      >
                        {allOnPageSelected ? (
                          <CheckSquare className="w-4 h-4 text-[#0D9488]" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>
                    </th>
                    <th className="px-2 py-3 w-10">Order</th>
                    <th className="px-4 py-3">Department Name</th>
                    <th className="px-4 py-3">Malayalam Name</th>
                    <th className="px-4 py-3">Assigned Campuses</th>
                    <th className="px-4 py-3">Active</th>
                    <th className="px-4 py-3 text-right">Bookings</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedDepartments.map((dept) => {
                    const isSelected = selectedIds.includes(dept.id);
                    const count = bookingsCountByDepartment.get(dept.id) || 0;
                    const validAssignedCampuses = dept.campusIds
                      .map((cid) => campusMap.get(cid))
                      .filter((c): c is Campus => Boolean(c));
                    const isAllAssigned =
                      campuses.length > 0 &&
                      validAssignedCampuses.length === campuses.length;

                    return (
                      <tr
                        key={dept.id}
                        draggable={canDragReorder}
                        onDragStart={() =>
                          canDragReorder && setDraggedId(dept.id)
                        }
                        onDragOver={(e) => {
                          if (canDragReorder) e.preventDefault();
                        }}
                        onDrop={() => handleDropReorder(dept.id)}
                        className={`transition-colors ${
                          draggedId === dept.id
                            ? 'bg-teal-50/70'
                            : isSelected
                              ? 'bg-teal-50/40'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => toggleSelectRow(dept.id)}
                            aria-label={`Select ${dept.name}`}
                            className="text-slate-400 hover:text-[#0D9488]"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4 text-[#0D9488]" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="px-2 py-3">
                          <span
                            title={
                              canDragReorder
                                ? 'Drag row to reorder'
                                : 'Clear filter to reorder'
                            }
                            className={`inline-flex items-center gap-1 text-slate-400 ${
                              canDragReorder
                                ? 'cursor-grab hover:text-slate-700'
                                : 'opacity-35 cursor-not-allowed'
                            }`}
                          >
                            <GripVertical className="w-4 h-4" />
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {dept.name}
                        </td>
                        <td className="px-4 py-3 font-malayalam text-slate-600">
                          {dept.nameMl || (
                            <span className="text-slate-400 font-sans text-xs">
                              —
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => openEditModal(dept)}
                            title="Click to change assigned campuses"
                            className="inline-flex flex-wrap items-center gap-1.5 text-left group"
                          >
                            {validAssignedCampuses.length === 0 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold group-hover:bg-amber-100">
                                Unassigned
                              </span>
                            ) : isAllAssigned ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[#0F766E] text-xs font-semibold group-hover:bg-teal-100">
                                All Campuses ({validAssignedCampuses.length})
                              </span>
                            ) : (
                              <>
                                {validAssignedCampuses.slice(0, 2).map((c) => (
                                  <span
                                    key={c.id}
                                    className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium max-w-[160px] truncate"
                                  >
                                    {c.name}
                                  </span>
                                ))}
                                {validAssignedCampuses.length > 2 && (
                                  <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[#0F766E] text-xs font-semibold tabular-nums">
                                    +{validAssignedCampuses.length - 2} more
                                  </span>
                                )}
                              </>
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={dept.active}
                            onClick={() => handleToggleActive(dept)}
                            className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors ${
                              dept.active
                                ? 'bg-green-50 border-green-200 text-[#16A34A] hover:bg-green-100'
                                : 'bg-slate-100 border-slate-200 text-slate-500 hover:bg-slate-200'
                            }`}
                          >
                            <span>{dept.active ? 'Active' : 'Inactive'}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {count > 0 ? (
                            <Link
                              to={`/admin/bookings?student=yes&departmentId=${encodeURIComponent(
                                dept.id
                              )}`}
                              className="font-semibold text-[#0F766E] hover:underline"
                            >
                              {count}
                            </Link>
                          ) : (
                            <span className="text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(dept)}
                              aria-label={`Edit ${dept.name}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#0F766E] hover:bg-teal-50 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(dept)}
                              aria-label={`Delete ${dept.name}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-red-50 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex items-center justify-between text-xs text-slate-600">
                <span className="tabular-nums">
                  Page {safePage} of {totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add / Edit Department Modal */}
      {editorMode && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditor}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h2 className="text-lg font-bold text-[#0F172A]">
                {editorMode === 'add' ? 'Add Department' : 'Edit Department'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Department Name *
                </label>
                <input
                  type="text"
                  required
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setEditorError('');
                  }}
                  placeholder="e.g. Department of Quran & Hadith"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  Malayalam Name (Optional)
                </label>
                <input
                  type="text"
                  value={nameMlInput}
                  onChange={(e) => setNameMlInput(e.target.value)}
                  placeholder="e.g. ഖുർആൻ & ഹദീസ് ഡിപ്പാർട്ട്മെന്റ്"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-malayalam focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                />
              </div>

              <CampusAssignmentChecklist
                campuses={campuses}
                selectedIds={assignedCampusIds}
                onChange={setAssignedCampusIds}
              />

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
                <span className="text-sm font-medium text-slate-800">
                  Active (visible in public wizard)
                </span>
                <input
                  type="checkbox"
                  checked={activeInput}
                  onChange={(e) => setActiveInput(e.target.checked)}
                  className="w-4 h-4 accent-[#0D9488] rounded"
                />
              </label>

              {editorMode === 'edit' &&
                editingDepartment &&
                nameInput.trim() !== editingDepartment.name && (
                  <label className="flex items-start gap-2.5 p-3.5 rounded-lg border border-teal-200 bg-teal-50/70 cursor-pointer text-xs text-[#0F766E]">
                    <input
                      type="checkbox"
                      checked={syncBookingsName}
                      onChange={(e) => setSyncBookingsName(e.target.checked)}
                      className="w-4 h-4 mt-0.5 accent-[#0D9488] rounded shrink-0"
                    />
                    <span>
                      Also update department name in existing bookings (
                      {bookingsCountByDepartment.get(editingDepartment.id) || 0}{' '}
                      recorded)
                    </span>
                  </label>
                )}

              {editorError && (
                <p className="text-xs font-medium text-[#DC2626]">
                  {editorError}
                </p>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEditor}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {savingEditor && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {editorMode === 'add' ? 'Add Department' : 'Save Changes'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Assign Campuses Modal */}
      {bulkAssignOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBulkAssign}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Assign Campuses to {selectedIds.length} Department(s)
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Replaces the assigned campus list for all selected departments
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkAssignOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              <CampusAssignmentChecklist
                campuses={campuses}
                selectedIds={bulkCampusIds}
                onChange={setBulkCampusIds}
              />
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setBulkAssignOpen(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={bulkBusy}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-sm font-semibold"
              >
                {bulkBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Apply Assignment</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Department Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 text-[#DC2626] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#0F172A]">
                  Delete &ldquo;{deleteTarget.name}&rdquo;?
                </h3>
                {(bookingsCountByDepartment.get(deleteTarget.id) || 0) > 0 ? (
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    <strong>
                      {bookingsCountByDepartment.get(deleteTarget.id)} booking(s)
                    </strong>{' '}
                    reference this department. Deactivating hides it from new
                    pre-bookings while preserving clean records, or you can
                    delete anyway (existing bookings will still keep the
                    department name snapshot).
                  </p>
                ) : (
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    This department has no bookings yet. You can permanently
                    delete it or deactivate it for later use.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              {deleteTarget.active && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeactivateInstead}
                  className="px-3.5 py-2 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800"
                >
                  Deactivate Instead
                </button>
              )}
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAnyway}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Delete Anyway</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${selectedIds.length} selected department(s)?`}
        description="Existing bookings will retain their stored department name snapshot, but these departments will be removed from future selection."
        confirmLabel="Delete Selected"
        variant="danger"
        loading={bulkBusy}
        onCancel={() => setBulkDeleteOpen(false)}
        onConfirm={handleBulkDeleteConfirm}
      />

      {/* Bulk Add Modal (Paste Text + Upload Excel) */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
              <div>
                <h2 className="text-lg font-bold text-[#0F172A]">
                  Bulk Add Departments
                </h2>
                <p className="text-xs text-[#64748B]">
                  Paste a list or upload an Excel / CSV spreadsheet with live
                  preview and campus assignment
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                aria-label="Close bulk add modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 border-b border-slate-200 flex items-center gap-2 bg-slate-50/70 shrink-0">
              <button
                type="button"
                onClick={() => setBulkTab('paste')}
                className={`px-4 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                  bulkTab === 'paste'
                    ? 'border-[#0D9488] text-[#0F766E] bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Paste Text
              </button>
              <button
                type="button"
                onClick={() => setBulkTab('excel')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                  bulkTab === 'excel'
                    ? 'border-[#0D9488] text-[#0F766E] bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Upload Excel</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-sm">
              {bulkTab === 'paste' ? (
                <>
                  {/* Demo Text Box */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                        Demo Text
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPasteText(DEMO_PASTE_LINES)}
                          className="px-2.5 py-1 rounded-md bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
                        >
                          Use demo text
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                DEMO_PASTE_LINES
                              );
                              showToast('Demo text copied!', 'success');
                            } catch {
                              showToast('Could not copy automatically.', 'info');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy demo</span>
                        </button>
                      </div>
                    </div>
                    <pre className="text-xs font-mono bg-white border border-slate-200 rounded-lg p-3 text-slate-700 overflow-x-auto leading-relaxed">
                      {DEMO_PASTE_LINES}
                    </pre>
                    <p className="text-xs text-slate-500">
                      Optional Malayalam name format:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-malayalam text-slate-700">
                        {DEMO_PASTE_ML_EXAMPLE}
                      </code>
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      Enter one department per line
                    </label>
                    <textarea
                      rows={5}
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      placeholder="Department of Quran & Hadith&#10;Department of Fiqh | ഫിഖ്ഹ് ഡിപ്പാർട്ട്മെന്റ്"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-malayalam focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <div>
                      <div className="text-xs font-semibold text-slate-800">
                        Need a spreadsheet template?
                      </div>
                      <div className="text-xs text-slate-500">
                        Includes columns: Department Name, Malayalam Name
                        (optional), Active (Yes/No)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadDemoExcel}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-teal-300 text-xs font-semibold text-[#0F766E]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Demo Excel</span>
                    </button>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverFile(true);
                    }}
                    onDragLeave={() => setDragOverFile(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverFile(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) handleExcelFile(file);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`rounded-xl border-2 border-dashed p-8 text-center cursor-pointer transition-colors ${
                      dragOverFile
                        ? 'border-[#0D9488] bg-teal-50/70'
                        : 'border-slate-300 hover:border-[#0D9488] bg-slate-50/40'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleExcelFile(file);
                        e.target.value = '';
                      }}
                    />
                    <Upload className="w-8 h-8 text-[#0D9488] mx-auto mb-2" />
                    <div className="text-sm font-semibold text-slate-800">
                      {excelFileName
                        ? `Loaded: ${excelFileName}`
                        : 'Drag and drop an Excel or CSV file here, or click to browse'}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      Supports .xlsx, .xls, and .csv files
                    </div>
                  </div>

                  {excelError && (
                    <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-[#DC2626]">
                      {excelError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer text-xs ${
                        excelMode === 'skip'
                          ? 'border-[#0D9488] bg-teal-50/60 text-[#0F766E]'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={excelMode === 'skip'}
                        onChange={() => setExcelMode('skip')}
                        className="mt-0.5 accent-[#0D9488]"
                      />
                      <div>
                        <div className="font-semibold">
                          Skip existing departments
                        </div>
                        <div className="text-[11px] opacity-80">
                          Default: keep existing departments untouched
                        </div>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer text-xs ${
                        excelMode === 'update'
                          ? 'border-[#0D9488] bg-teal-50/60 text-[#0F766E]'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={excelMode === 'update'}
                        onChange={(e) =>
                          setExcelMode(e.target.checked ? 'update' : 'skip')
                        }
                        className="mt-0.5 accent-[#0D9488]"
                      />
                      <div>
                        <div className="font-semibold">
                          Update existing departments&apos; Malayalam name,
                          campuses and active status
                        </div>
                        <div className="text-[11px] opacity-80">
                          Matches by Department Name (case-insensitive)
                        </div>
                      </div>
                    </label>
                  </div>
                </>
              )}

              <div className="pt-1 border-t border-slate-200">
                <CampusAssignmentChecklist
                  campuses={campuses}
                  selectedIds={bulkImportCampusIds}
                  onChange={setBulkImportCampusIds}
                />
              </div>

              {activePreviewRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                    <span>Preview ({activePreviewRows.length} row(s))</span>
                    <span className="tabular-nums">
                      {actionableOps.length} ready · {skippedCount}{' '}
                      skipped/invalid
                    </span>
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-slate-50 text-slate-500 border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Department Name</th>
                          <th className="px-3 py-2">Malayalam Name</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activePreviewRows.map((row, idx) => (
                          <tr key={`${row.rowNum}-${idx}`}>
                            <td className="px-3 py-2 tabular-nums text-slate-400">
                              {row.rowNum}
                            </td>
                            <td className="px-3 py-2 font-medium text-slate-900">
                              {row.name || '—'}
                            </td>
                            <td className="px-3 py-2 font-malayalam text-slate-600">
                              {row.nameMl || '—'}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`inline-flex px-2 py-0.5 rounded border font-semibold capitalize ${
                                  row.status === 'new'
                                    ? 'bg-green-50 border-green-200 text-[#16A34A]'
                                    : row.status === 'update'
                                      ? 'bg-teal-50 border-teal-200 text-[#0F766E]'
                                      : row.status === 'skipped'
                                        ? 'bg-amber-50 border-amber-200 text-amber-700'
                                        : 'bg-red-50 border-red-200 text-[#DC2626]'
                                }`}
                              >
                                {row.status === 'skipped'
                                  ? 'Duplicate / Skipped'
                                  : row.status}
                              </span>
                            </td>
                            <td className="px-3 py-2 text-slate-500">
                              {row.reason}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-slate-500 tabular-nums">
                {actionableOps.length} department(s) will be saved
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-200/70"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing || actionableOps.length === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-sm font-semibold"
                >
                  {importing && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Confirm Import ({actionableOps.length})</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
