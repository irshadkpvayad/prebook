import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useToast } from '../../context/ToastContext';
import { useBookings } from '../../hooks/useBookings';
import { subscribeAllCampuses } from '../../services/campusService';
import { subscribeAllDepartments } from '../../services/departmentService';
import {
  bulkDeleteStudents,
  bulkImportStudents,
  bulkUpdateStudentsDepartment,
  createStudent,
  deleteStudent,
  normalizeEnrollmentNumber,
  subscribeAllStudents,
  updateStudent,
  type BulkStudentImportOp,
} from '../../services/studentService';
import type { Campus, Department, Student } from '../../types';
import {
  buildStudentBookingStatsMap,
  exportStudentsWorkbook,
  getDepartmentKey,
  getDepartmentLabel,
  type BookingExportFilter,
  type StudentWithStats,
} from '../../utils/studentExport';

const PAGE_SIZE = 30;

const DEMO_PASTE_TEXT_NO_DEPT = [
  'Muhammed Ameen | DH2026001',
  'Salmanul Farisi | DH2026002',
  'Abdulla Hashim | DH2026003',
  'Fathima Noura | DH2026004',
].join('\n');

const DEMO_PASTE_TEXT_WITH_DEPT = [
  'Muhammed Ameen | DH2026001 | Department of Quran & Hadith',
  'Salmanul Farisi | DH2026002 | Department of Fiqh & Usul al-Fiqh',
  'Abdulla Hashim | DH2026003 | Department of Aqidah & Philosophy',
  'Fathima Noura | DH2026004 | Department of Arabic Language & Literature',
].join('\n');

interface ParsedStudentRow {
  rowNum: number;
  name: string;
  enrollmentNumber: string;
  departmentName: string;
}

interface PreviewStudentRow extends ParsedStudentRow {
  departmentId: string | null;
  status: 'new' | 'update' | 'skipped' | 'invalid';
  reason: string;
  existingId?: string;
}

export const StudentsPage: React.FC = () => {
  const { bookings } = useBookings();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [campuses, setCampuses] = useState<Campus[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  // College selector view state
  const [selectedCampusId, setSelectedCampusId] = useState<string | null>(
    searchParams.get('campusId')
  );
  const [collegeSearch, setCollegeSearch] = useState('');

  // Inside selected college workspace
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [bookingFilter, setBookingFilter] = useState<
    'all' | 'zero' | 'booked'
  >('all');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Single Add / Edit Modal
  const [editorMode, setEditorMode] = useState<'add' | 'edit' | null>(null);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [enrollmentInput, setEnrollmentInput] = useState('');
  const [deptChoice, setDeptChoice] = useState<string>(''); // departmentId or '__custom__' or ''
  const [customDeptInput, setCustomDeptInput] = useState('');
  const [editorError, setEditorError] = useState('');
  const [savingEditor, setSavingEditor] = useState(false);

  // Delete single / bulk
  const [deleteTarget, setDeleteTarget] = useState<StudentWithStats | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Bulk Change Department Modal
  const [bulkDeptOpen, setBulkDeptOpen] = useState(false);
  const [bulkDeptChoice, setBulkDeptChoice] = useState('');
  const [bulkCustomDept, setBulkCustomDept] = useState('');

  // Bulk Add Modal (Paste Text + Excel)
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkTab, setBulkTab] = useState<'paste' | 'excel'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [bulkImportDeptChoice, setBulkImportDeptChoice] = useState('');
  const [bulkImportCustomDept, setBulkImportCustomDept] = useState('');
  const [importDuplicateMode, setImportDuplicateMode] = useState<
    'skip' | 'update'
  >('skip');
  const [excelFileName, setExcelFileName] = useState('');
  const [excelError, setExcelError] = useState('');
  const [excelRawRows, setExcelRawRows] = useState<ParsedStudentRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [dragOverFile, setDragOverFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Download Data Modal
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportBookingMode, setExportBookingMode] =
    useState<BookingExportFilter>('all');
  const [exportDeptScope, setExportDeptScope] = useState<'all' | 'selected'>(
    'all'
  );
  const [exportSelectedDeptKeys, setExportSelectedDeptKeys] = useState<
    string[]
  >([]);
  const [includeDeptSheets, setIncludeDeptSheets] = useState(true);

  useEffect(() => {
    let loadedCampuses = false;
    let loadedStudents = false;
    const checkDone = () => {
      if (loadedCampuses && loadedStudents) setLoading(false);
    };

    const unsubCampuses = subscribeAllCampuses((items) => {
      setCampuses(items);
      loadedCampuses = true;
      checkDone();
    });
    const unsubDepartments = subscribeAllDepartments((items) => {
      setDepartments(items);
    });
    const unsubStudents = subscribeAllStudents((items) => {
      setStudents(items);
      loadedStudents = true;
      checkDone();
    });

    return () => {
      unsubCampuses();
      unsubDepartments();
      unsubStudents();
    };
  }, []);

  // Keep URL query param synced
  const selectCollege = (campusId: string | null) => {
    setSelectedCampusId(campusId);
    setSelectedIds([]);
    setSearch('');
    setDepartmentFilter('all');
    setBookingFilter('all');
    setPage(1);
    if (campusId) {
      setSearchParams({ campusId });
    } else {
      setSearchParams({});
    }
  };

  useEffect(() => {
    const paramId = searchParams.get('campusId');
    if (paramId && paramId !== selectedCampusId) {
      setSelectedCampusId(paramId);
    }
  }, [searchParams, selectedCampusId]);

  const bookingStatsMap = useMemo(
    () => buildStudentBookingStatsMap(bookings),
    [bookings]
  );

  const studentsWithStats = useMemo<StudentWithStats[]>(() => {
    return students.map((s) => {
      const key = `${s.campusId}::${s.enrollmentNumberNormalized}`;
      const stats = bookingStatsMap.get(key) || {
        bookingCount: 0,
        totalCopies: 0,
        totalAmount: 0,
        bookingIds: [],
      };
      return { ...s, stats };
    });
  }, [students, bookingStatsMap]);

  // Aggregate per-campus stats for College Selection view
  const collegeSummaries = useMemo(() => {
    const byCampus = new Map<
      string,
      {
        totalStudents: number;
        bookedStudents: number;
        zeroStudents: number;
        totalBookings: number;
        totalCopies: number;
        deptNames: Set<string>;
      }
    >();

    for (const s of studentsWithStats) {
      const entry = byCampus.get(s.campusId) || {
        totalStudents: 0,
        bookedStudents: 0,
        zeroStudents: 0,
        totalBookings: 0,
        totalCopies: 0,
        deptNames: new Set<string>(),
      };
      entry.totalStudents += 1;
      if (s.stats.bookingCount > 0) entry.bookedStudents += 1;
      else entry.zeroStudents += 1;
      entry.totalBookings += s.stats.bookingCount;
      entry.totalCopies += s.stats.totalCopies;
      if (s.departmentName.trim()) {
        entry.deptNames.add(s.departmentName.trim());
      }
      byCampus.set(s.campusId, entry);
    }

    const assignedDeptCounts = new Map<string, number>();
    for (const d of departments) {
      for (const cid of d.campusIds) {
        assignedDeptCounts.set(cid, (assignedDeptCounts.get(cid) || 0) + 1);
      }
    }

    return campuses.map((campus) => {
      const st = byCampus.get(campus.id);
      return {
        campus,
        totalStudents: st?.totalStudents || 0,
        bookedStudents: st?.bookedStudents || 0,
        zeroStudents: st?.zeroStudents || 0,
        totalBookings: st?.totalBookings || 0,
        totalCopies: st?.totalCopies || 0,
        deptCount: Math.max(
          assignedDeptCounts.get(campus.id) || 0,
          st?.deptNames.size || 0
        ),
      };
    });
  }, [campuses, departments, studentsWithStats]);

  const filteredColleges = useMemo(() => {
    const q = collegeSearch.trim().toLowerCase();
    if (!q) return collegeSummaries;
    return collegeSummaries.filter(
      ({ campus }) =>
        campus.name.toLowerCase().includes(q) ||
        (campus.nameMl && campus.nameMl.toLowerCase().includes(q))
    );
  }, [collegeSummaries, collegeSearch]);

  const selectedCampus = useMemo(
    () => campuses.find((c) => c.id === selectedCampusId) || null,
    [campuses, selectedCampusId]
  );

  // Departments available for the selected college (assigned first, then others)
  const campusDepartments = useMemo(() => {
    if (!selectedCampusId) return [];
    return departments.filter((d) => d.campusIds.includes(selectedCampusId));
  }, [departments, selectedCampusId]);

  const otherDepartments = useMemo(() => {
    if (!selectedCampusId) return departments;
    const assignedIds = new Set(campusDepartments.map((d) => d.id));
    return departments.filter((d) => !assignedIds.has(d.id));
  }, [departments, campusDepartments, selectedCampusId]);

  const departmentByIdMap = useMemo(() => {
    const map = new Map<string, Department>();
    for (const d of departments) map.set(d.id, d);
    return map;
  }, [departments]);

  const departmentByNameMap = useMemo(() => {
    const map = new Map<string, Department>();
    // Prefer departments assigned to the selected college first
    for (const d of otherDepartments) {
      map.set(d.name.trim().toLowerCase(), d);
    }
    for (const d of campusDepartments) {
      map.set(d.name.trim().toLowerCase(), d);
    }
    return map;
  }, [campusDepartments, otherDepartments]);

  // Students belonging to selected college
  const collegeStudents = useMemo(() => {
    if (!selectedCampusId) return [];
    return studentsWithStats.filter((s) => s.campusId === selectedCampusId);
  }, [studentsWithStats, selectedCampusId]);

  // Distinct department options present in this college's students + assigned departments
  const collegeDepartmentOptions = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number }>();

    for (const d of campusDepartments) {
      const key = getDepartmentKey(d.name);
      if (!map.has(key)) {
        map.set(key, { key, label: d.name, count: 0 });
      }
    }

    for (const s of collegeStudents) {
      const key = getDepartmentKey(s.departmentName);
      const label = getDepartmentLabel(s.departmentName);
      const existing = map.get(key) || { key, label, count: 0 };
      existing.count += 1;
      map.set(key, existing);
    }

    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
  }, [campusDepartments, collegeStudents]);

  const existingEnrollmentMap = useMemo(() => {
    const map = new Map<string, StudentWithStats>();
    for (const s of collegeStudents) {
      map.set(s.enrollmentNumberNormalized, s);
    }
    return map;
  }, [collegeStudents]);

  const collegeMetrics = useMemo(() => {
    let bookedStudents = 0;
    let zeroStudents = 0;
    let totalBookings = 0;
    let totalCopies = 0;
    for (const s of collegeStudents) {
      if (s.stats.bookingCount > 0) bookedStudents += 1;
      else zeroStudents += 1;
      totalBookings += s.stats.bookingCount;
      totalCopies += s.stats.totalCopies;
    }
    return {
      totalStudents: collegeStudents.length,
      bookedStudents,
      zeroStudents,
      totalBookings,
      totalCopies,
    };
  }, [collegeStudents]);

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return collegeStudents.filter((s) => {
      if (
        departmentFilter !== 'all' &&
        getDepartmentKey(s.departmentName) !== departmentFilter
      ) {
        return false;
      }
      if (bookingFilter === 'zero' && s.stats.bookingCount !== 0) return false;
      if (bookingFilter === 'booked' && s.stats.bookingCount === 0)
        return false;
      if (q) {
        const hay = `${s.name} ${s.enrollmentNumber} ${s.departmentName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [collegeStudents, departmentFilter, bookingFilter, search]);

  useEffect(() => {
    setPage(1);
  }, [search, departmentFilter, bookingFilter, selectedCampusId]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  const paginatedStudents = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredStudents.slice(start, start + PAGE_SIZE);
  }, [filteredStudents, safePage]);

  const allOnPageSelected =
    paginatedStudents.length > 0 &&
    paginatedStudents.every((s) => selectedIds.includes(s.id));

  const toggleSelectAllPage = () => {
    const pageIds = paginatedStudents.map((s) => s.id);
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

  // Resolve department choice helper
  const resolveDepartmentChoice = (
    choice: string,
    customName: string
  ): { departmentId: string | null; departmentName: string } => {
    if (choice === '__custom__') {
      const trimmed = customName.trim();
      const matched = departmentByNameMap.get(trimmed.toLowerCase());
      return {
        departmentId: matched ? matched.id : null,
        departmentName: matched ? matched.name : trimmed,
      };
    }
    if (choice) {
      const dept = departmentByIdMap.get(choice);
      if (dept) {
        return { departmentId: dept.id, departmentName: dept.name };
      }
    }
    return { departmentId: null, departmentName: '' };
  };

  const openAddModal = () => {
    setEditorMode('add');
    setEditingStudent(null);
    setNameInput('');
    setEnrollmentInput('');
    const filteredDeptOpt =
      departmentFilter !== 'all'
        ? collegeDepartmentOptions.find((o) => o.key === departmentFilter)
        : null;
    const filteredDeptObj = filteredDeptOpt
      ? departmentByNameMap.get(filteredDeptOpt.label.trim().toLowerCase())
      : null;

    if (filteredDeptObj) {
      setDeptChoice(filteredDeptObj.id);
      setCustomDeptInput('');
    } else if (filteredDeptOpt && filteredDeptOpt.key !== '__unassigned__') {
      setDeptChoice('__custom__');
      setCustomDeptInput(filteredDeptOpt.label);
    } else if (campusDepartments.length > 0) {
      setDeptChoice(campusDepartments[0].id);
      setCustomDeptInput('');
    } else if (departments.length > 0) {
      setDeptChoice('');
      setCustomDeptInput('');
    } else {
      setDeptChoice('__custom__');
      setCustomDeptInput('');
    }
    setEditorError('');
  };

  const openEditModal = (student: Student) => {
    setEditorMode('edit');
    setEditingStudent(student);
    setNameInput(student.name);
    setEnrollmentInput(student.enrollmentNumber);
    if (student.departmentId && departmentByIdMap.has(student.departmentId)) {
      setDeptChoice(student.departmentId);
      setCustomDeptInput('');
    } else if (student.departmentName) {
      const matched = departmentByNameMap.get(
        student.departmentName.trim().toLowerCase()
      );
      if (matched) {
        setDeptChoice(matched.id);
        setCustomDeptInput('');
      } else {
        setDeptChoice('__custom__');
        setCustomDeptInput(student.departmentName);
      }
    } else {
      setDeptChoice('');
      setCustomDeptInput('');
    }
    setEditorError('');
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCampus) return;

    const cleanName = nameInput.trim();
    const cleanEnr = enrollmentInput.trim();
    if (!cleanName) {
      setEditorError('Student name is required.');
      return;
    }
    if (cleanName.length > 200) {
      setEditorError('Student name must be 200 characters or fewer.');
      return;
    }
    if (!cleanEnr) {
      setEditorError('Enrollment number is required.');
      return;
    }
    if (cleanEnr.length > 50) {
      setEditorError('Enrollment number must be 50 characters or fewer.');
      return;
    }

    const { departmentId, departmentName } = resolveDepartmentChoice(
      deptChoice,
      customDeptInput
    );
    if (!departmentName) {
      setEditorError('Please select or enter a department.');
      return;
    }

    setSavingEditor(true);
    setEditorError('');
    try {
      if (editorMode === 'add') {
        await createStudent({
          campusId: selectedCampus.id,
          campusName: selectedCampus.name,
          name: cleanName,
          enrollmentNumber: cleanEnr,
          departmentId,
          departmentName,
        });
        showToast(`Added student "${cleanName}".`, 'success');
      } else if (editorMode === 'edit' && editingStudent) {
        await updateStudent(editingStudent, {
          campusId: selectedCampus.id,
          campusName: selectedCampus.name,
          name: cleanName,
          enrollmentNumber: cleanEnr,
          departmentId,
          departmentName,
        });
        showToast(`Updated "${cleanName}".`, 'success');
      }
      setEditorMode(null);
      setEditingStudent(null);
    } catch (err) {
      console.error(err);
      setEditorError(
        err instanceof Error ? err.message : 'Failed to save student.'
      );
    } finally {
      setSavingEditor(false);
    }
  };

  const handleDeleteSingle = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteStudent(deleteTarget.id);
      showToast(`Removed "${deleteTarget.name}".`, 'success');
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      console.error(err);
      showToast('Failed to delete student.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await bulkDeleteStudents(selectedIds);
      showToast(`Deleted ${selectedIds.length} student(s).`, 'success');
      setSelectedIds([]);
      setBulkDeleteOpen(false);
    } catch (err) {
      console.error(err);
      showToast('Bulk delete failed.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleOpenBulkDept = () => {
    if (campusDepartments.length > 0) {
      setBulkDeptChoice(campusDepartments[0].id);
      setBulkCustomDept('');
    } else {
      setBulkDeptChoice('__custom__');
      setBulkCustomDept('');
    }
    setBulkDeptOpen(true);
  };

  const handleConfirmBulkDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) return;
    const { departmentId, departmentName } = resolveDepartmentChoice(
      bulkDeptChoice,
      bulkCustomDept
    );
    if (!departmentName) {
      showToast('Please select or enter a department.', 'error');
      return;
    }
    setBulkBusy(true);
    try {
      await bulkUpdateStudentsDepartment(
        selectedIds,
        departmentId,
        departmentName
      );
      showToast(
        `Updated department to "${departmentName}" for ${selectedIds.length} student(s).`,
        'success'
      );
      setBulkDeptOpen(false);
      setSelectedIds([]);
    } catch (err) {
      console.error(err);
      showToast('Failed to update department.', 'error');
    } finally {
      setBulkBusy(false);
    }
  };

  // Bulk Add Modal helpers
  const openBulkAddModal = () => {
    setBulkTab('paste');
    setPasteText('');
    setExcelFileName('');
    setExcelError('');
    setExcelRawRows([]);
    setImportDuplicateMode('skip');

    const filteredDeptOpt =
      departmentFilter !== 'all'
        ? collegeDepartmentOptions.find((o) => o.key === departmentFilter)
        : null;
    const filteredDeptObj = filteredDeptOpt
      ? departmentByNameMap.get(filteredDeptOpt.label.trim().toLowerCase())
      : null;

    if (filteredDeptObj) {
      setBulkImportDeptChoice(filteredDeptObj.id);
      setBulkImportCustomDept('');
    } else if (filteredDeptOpt && filteredDeptOpt.key !== '__unassigned__') {
      setBulkImportDeptChoice('__custom__');
      setBulkImportCustomDept(filteredDeptOpt.label);
    } else if (campusDepartments.length > 0) {
      setBulkImportDeptChoice(campusDepartments[0].id);
      setBulkImportCustomDept('');
    } else {
      setBulkImportDeptChoice('');
      setBulkImportCustomDept('');
    }
    setBulkModalOpen(true);
  };

  const resolvedBulkImportDept = useMemo(() => {
    if (bulkImportDeptChoice === '__custom__') {
      const trimmed = bulkImportCustomDept.trim();
      const matched = departmentByNameMap.get(trimmed.toLowerCase());
      return {
        departmentId: matched ? matched.id : null,
        departmentName: matched ? matched.name : trimmed,
      };
    }
    if (bulkImportDeptChoice) {
      const dept = departmentByIdMap.get(bulkImportDeptChoice);
      if (dept) {
        return { departmentId: dept.id, departmentName: dept.name };
      }
    }
    return { departmentId: null, departmentName: '' };
  }, [
    bulkImportDeptChoice,
    bulkImportCustomDept,
    departmentByIdMap,
    departmentByNameMap,
  ]);

  const handleDownloadDemoExcel = () => {
    const hasSelectedDept = Boolean(resolvedBulkImportDept.departmentName);
    const rows = hasSelectedDept
      ? [
          {
            'Student Name': 'Muhammed Ameen',
            'Enrollment Number': 'DH2026001',
          },
          {
            'Student Name': 'Salmanul Farisi',
            'Enrollment Number': 'DH2026002',
          },
          {
            'Student Name': 'Abdulla Hashim',
            'Enrollment Number': 'DH2026003',
          },
        ]
      : [
          {
            'Student Name': 'Muhammed Ameen',
            'Enrollment Number': 'DH2026001',
            Department:
              campusDepartments[0]?.name || 'Department of Quran & Hadith',
          },
          {
            'Student Name': 'Salmanul Farisi',
            'Enrollment Number': 'DH2026002',
            Department:
              campusDepartments[1]?.name || 'Department of Fiqh & Usul al-Fiqh',
          },
          {
            'Student Name': 'Abdulla Hashim',
            'Enrollment Number': 'DH2026003',
            Department:
              campusDepartments[0]?.name || 'Department of Quran & Hadith',
          },
        ];
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'students-demo.xlsx');
  };

  const pastePreview = useMemo<PreviewStudentRow[]>(() => {
    const defaultDept = resolvedBulkImportDept;
    const lines = pasteText.split(/\r?\n/);
    const seenInInput = new Set<string>();
    const rows: PreviewStudentRow[] = [];

    lines.forEach((rawLine, idx) => {
      const trimmedLine = rawLine.trim();
      if (!trimmedLine) return;

      let parts: string[];
      if (trimmedLine.includes('|')) {
        parts = trimmedLine.split('|').map((p) => p.trim());
      } else if (trimmedLine.includes('\t')) {
        parts = trimmedLine.split('\t').map((p) => p.trim());
      } else {
        parts = trimmedLine.split(',').map((p) => p.trim());
      }

      const name = parts[0] || '';
      const enrollmentNumber = parts[1] || '';
      const rawDeptName = parts.slice(2).join(' ').trim();

      if (!name || !enrollmentNumber) {
        rows.push({
          rowNum: idx + 1,
          name: name || trimmedLine.slice(0, 40),
          enrollmentNumber,
          departmentName: rawDeptName || defaultDept.departmentName,
          departmentId: null,
          status: 'invalid',
          reason: 'Requires Name and Enrollment Number (e.g. Name | Enrollment | Department)',
        });
        return;
      }

      const resolvedDept = rawDeptName
        ? (() => {
            const m = departmentByNameMap.get(rawDeptName.toLowerCase());
            return {
              departmentId: m ? m.id : null,
              departmentName: m ? m.name : rawDeptName,
            };
          })()
        : defaultDept;

      if (!resolvedDept.departmentName) {
        rows.push({
          rowNum: idx + 1,
          name,
          enrollmentNumber,
          departmentName: '',
          departmentId: null,
          status: 'invalid',
          reason: 'Missing department (add after "|" or select a Default Department)',
        });
        return;
      }

      if (
        name.length > 200 ||
        enrollmentNumber.length > 50 ||
        resolvedDept.departmentName.length > 200
      ) {
        rows.push({
          rowNum: idx + 1,
          name: name.slice(0, 40),
          enrollmentNumber: enrollmentNumber.slice(0, 25),
          departmentName: resolvedDept.departmentName.slice(0, 40),
          departmentId: resolvedDept.departmentId,
          status: 'invalid',
          reason: 'Field exceeds maximum character length',
        });
        return;
      }

      const normEnr = normalizeEnrollmentNumber(enrollmentNumber);
      if (seenInInput.has(normEnr)) {
        rows.push({
          rowNum: idx + 1,
          name,
          enrollmentNumber,
          departmentName: resolvedDept.departmentName,
          departmentId: resolvedDept.departmentId,
          status: 'skipped',
          reason: 'Duplicate enrollment number in paste input',
        });
        return;
      }
      seenInInput.add(normEnr);

      const existing = existingEnrollmentMap.get(normEnr);
      if (existing) {
        if (importDuplicateMode === 'update') {
          rows.push({
            rowNum: idx + 1,
            name,
            enrollmentNumber,
            departmentName: resolvedDept.departmentName,
            departmentId: resolvedDept.departmentId,
            status: 'update',
            reason: 'Updates existing student name & department',
            existingId: existing.id,
          });
        } else {
          rows.push({
            rowNum: idx + 1,
            name,
            enrollmentNumber,
            departmentName: resolvedDept.departmentName,
            departmentId: resolvedDept.departmentId,
            status: 'skipped',
            reason: 'Enrollment number already exists (skipped)',
          });
        }
        return;
      }

      rows.push({
        rowNum: idx + 1,
        name,
        enrollmentNumber,
        departmentName: resolvedDept.departmentName,
        departmentId: resolvedDept.departmentId,
        status: 'new',
        reason: 'Ready to add',
      });
    });

    return rows;
  }, [
    pasteText,
    resolvedBulkImportDept,
    departmentByNameMap,
    existingEnrollmentMap,
    importDuplicateMode,
  ]);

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
        (h) => h === 'student name' || h === 'name' || h === 'full name'
      );
      const enrColIdx = headers.findIndex(
        (h) =>
          h === 'enrollment number' ||
          h === 'enrollment no' ||
          h === 'enrollment no.' ||
          h === 'enrolment number' ||
          h === 'enrolment no' ||
          h === 'enrollment' ||
          h === 'admission number' ||
          h === 'admission no' ||
          h === 'adm no' ||
          h === 'reg no' ||
          h === 'roll no'
      );
      const deptColIdx = headers.findIndex(
        (h) => h === 'department' || h === 'department name' || h === 'dept'
      );

      if (nameColIdx === -1 || enrColIdx === -1) {
        setExcelError(
          'Missing required columns: "Student Name" and "Enrollment Number". Download the demo Excel template to verify headers.'
        );
        return;
      }

      const parsed: ParsedStudentRow[] = [];
      for (let r = 1; r < matrix.length; r++) {
        const row = matrix[r];
        if (!row) continue;
        const name = String(row[nameColIdx] ?? '').trim();
        const enrollmentNumber = String(row[enrColIdx] ?? '').trim();
        const departmentName =
          deptColIdx !== -1 ? String(row[deptColIdx] ?? '').trim() : '';
        if (!name && !enrollmentNumber && !departmentName) continue;
        parsed.push({
          rowNum: r + 1,
          name,
          enrollmentNumber,
          departmentName,
        });
      }

      if (parsed.length === 0) {
        setExcelError('No student rows found beneath the header row.');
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

  const excelPreview = useMemo<PreviewStudentRow[]>(() => {
    const seen = new Set<string>();
    return excelRawRows.map((row) => {
      const rawDept = row.departmentName.trim();
      const resolvedDept = rawDept
        ? (() => {
            const matchedDept = departmentByNameMap.get(rawDept.toLowerCase());
            return {
              departmentId: matchedDept ? matchedDept.id : null,
              departmentName: matchedDept ? matchedDept.name : rawDept,
            };
          })()
        : resolvedBulkImportDept;

      if (!row.name) {
        return {
          ...row,
          departmentId: resolvedDept.departmentId,
          departmentName: resolvedDept.departmentName,
          status: 'invalid',
          reason: 'Student Name is empty',
        };
      }
      if (!row.enrollmentNumber) {
        return {
          ...row,
          departmentId: resolvedDept.departmentId,
          departmentName: resolvedDept.departmentName,
          status: 'invalid',
          reason: 'Enrollment Number is empty',
        };
      }
      if (!resolvedDept.departmentName) {
        return {
          ...row,
          departmentId: null,
          departmentName: '',
          status: 'invalid',
          reason:
            'Missing department (select a Department above or add a Department column in Excel)',
        };
      }
      if (
        row.name.length > 200 ||
        row.enrollmentNumber.length > 50 ||
        resolvedDept.departmentName.length > 200
      ) {
        return {
          ...row,
          departmentId: resolvedDept.departmentId,
          departmentName: resolvedDept.departmentName,
          status: 'invalid',
          reason: 'Exceeds character length limit',
        };
      }

      const { departmentId, departmentName } = resolvedDept;

      const normEnr = normalizeEnrollmentNumber(row.enrollmentNumber);
      if (seen.has(normEnr)) {
        return {
          ...row,
          departmentId,
          departmentName,
          status: 'skipped',
          reason: 'Duplicate enrollment number in file',
        };
      }
      seen.add(normEnr);

      const existing = existingEnrollmentMap.get(normEnr);
      if (existing) {
        if (importDuplicateMode === 'update') {
          return {
            ...row,
            departmentId,
            departmentName,
            status: 'update',
            reason: 'Updates student name & department',
            existingId: existing.id,
          };
        }
        return {
          ...row,
          departmentId,
          departmentName,
          status: 'skipped',
          reason: 'Already exists (skipped)',
        };
      }

      return {
        ...row,
        departmentId,
        departmentName,
        status: 'new',
        reason: 'Ready to add',
      };
    });
  }, [
    excelRawRows,
    resolvedBulkImportDept,
    departmentByNameMap,
    existingEnrollmentMap,
    importDuplicateMode,
  ]);

  const activePreviewRows = bulkTab === 'paste' ? pastePreview : excelPreview;

  const actionableImportOps = useMemo<BulkStudentImportOp[]>(() => {
    if (!selectedCampus) return [];
    return activePreviewRows
      .filter((r) => r.status === 'new' || r.status === 'update')
      .map((r) => ({
        mode: r.status === 'update' ? 'update' : 'create',
        existingId: r.existingId,
        campusId: selectedCampus.id,
        campusName: selectedCampus.name,
        name: r.name,
        enrollmentNumber: r.enrollmentNumber,
        departmentId: r.departmentId,
        departmentName: r.departmentName,
      }));
  }, [activePreviewRows, selectedCampus]);

  const skippedImportCount = activePreviewRows.filter(
    (r) => r.status === 'skipped' || r.status === 'invalid'
  ).length;

  const handleConfirmImport = async () => {
    if (actionableImportOps.length === 0) return;
    setImporting(true);
    try {
      await bulkImportStudents(actionableImportOps);
      const addedCount = actionableImportOps.filter(
        (o) => o.mode === 'create'
      ).length;
      const updatedCount = actionableImportOps.filter(
        (o) => o.mode === 'update'
      ).length;
      if (updatedCount > 0) {
        showToast(
          `${addedCount} added, ${updatedCount} updated, ${skippedImportCount} skipped.`,
          'success'
        );
      } else {
        showToast(
          `${addedCount} student(s) added, ${skippedImportCount} skipped.`,
          'success'
        );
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

  // Export Modal & Quick Downloads
  const openExportModal = (
    initialBookingMode: BookingExportFilter = 'all',
    initialDeptScope: 'all' | 'selected' = 'all'
  ) => {
    setExportBookingMode(initialBookingMode);
    setExportDeptScope(initialDeptScope);
    setExportSelectedDeptKeys(
      collegeDepartmentOptions
        .filter((d) => d.count > 0)
        .map((d) => d.key)
    );
    setIncludeDeptSheets(true);
    setExportModalOpen(true);
  };

  const handleQuickDownload = (mode: BookingExportFilter) => {
    if (!selectedCampus) return;
    if (collegeStudents.length === 0) {
      showToast('Add students to this college before exporting.', 'info');
      return;
    }
    const count = exportStudentsWorkbook({
      campus: selectedCampus,
      students: collegeStudents,
      bookingFilter: mode,
      selectedDepartmentKeys: null,
      includeDepartmentSheets: true,
    });
    const label =
      mode === 'zero'
        ? 'zero-booking'
        : mode === 'booked'
          ? 'booked'
          : 'all';
    showToast(`Downloaded ${count} ${label} student record(s).`, 'success');
  };

  const exportPreviewCount = useMemo(() => {
    const deptSet =
      exportDeptScope === 'selected'
        ? new Set(exportSelectedDeptKeys)
        : null;
    return collegeStudents.filter((s) => {
      if (deptSet && !deptSet.has(getDepartmentKey(s.departmentName))) {
        return false;
      }
      if (exportBookingMode === 'zero') return s.stats.bookingCount === 0;
      if (exportBookingMode === 'booked') return s.stats.bookingCount > 0;
      return true;
    }).length;
  }, [
    collegeStudents,
    exportDeptScope,
    exportSelectedDeptKeys,
    exportBookingMode,
  ]);

  const handleConfirmExportModal = () => {
    if (!selectedCampus) return;
    if (exportDeptScope === 'selected' && exportSelectedDeptKeys.length === 0) {
      showToast('Select at least one department to download.', 'error');
      return;
    }
    const count = exportStudentsWorkbook({
      campus: selectedCampus,
      students: collegeStudents,
      bookingFilter: exportBookingMode,
      selectedDepartmentKeys:
        exportDeptScope === 'selected' ? exportSelectedDeptKeys : null,
      includeDepartmentSheets: includeDeptSheets,
    });
    showToast(`Exported ${count} student record(s) to Excel.`, 'success');
    setExportModalOpen(false);
  };

  const toggleExportDeptKey = (key: string) => {
    setExportSelectedDeptKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  // Departments present among current students for Export checklist
  const exportDepartmentChecklist = useMemo(
    () => collegeDepartmentOptions.filter((d) => d.count > 0),
    [collegeDepartmentOptions]
  );

  // Loading state
  if (loading) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-[#64748B]">
        <Loader2 className="w-6 h-6 animate-spin text-[#0D9488] mx-auto mb-2" />
        Loading colleges and students...
      </div>
    );
  }

  // ============================================================================
  // VIEW 1: COLLEGE SELECTION SCREEN (when no college is selected)
  // ============================================================================
  if (!selectedCampus) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#0F172A]">Students</h1>
            <p className="text-sm text-[#64748B] mt-0.5 tabular-nums">
              Select a college to add students, track booking counts, and
              export department-wise reports
            </p>
          </div>
          <Link
            to="/admin/campuses"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 self-start transition-colors"
          >
            <Building2 className="w-4 h-4 text-[#0D9488]" />
            <span>Manage Colleges / Campuses</span>
          </Link>
        </div>

        {/* College Search */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={collegeSearch}
              onChange={(e) => setCollegeSearch(e.target.value)}
              placeholder="Search added colleges by English or Malayalam name..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
            />
          </div>
          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            {filteredColleges.length} of {campuses.length} college(s) ·{' '}
            {students.length} total students
          </span>
        </div>

        {/* College Cards Grid */}
        {campuses.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-12 text-center space-y-3">
            <Building2 className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-base font-semibold text-[#0F172A]">
              No colleges added yet
            </div>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              Add your colleges / campuses first, then return here to upload or
              manage students for each college.
            </p>
            <Link
              to="/admin/campuses"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add Colleges</span>
            </Link>
          </div>
        ) : filteredColleges.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-[#64748B]">
            No colleges match &ldquo;{collegeSearch}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredColleges.map(
              ({
                campus,
                totalStudents,
                bookedStudents,
                zeroStudents,
                totalBookings,
                deptCount,
              }) => (
                <button
                  key={campus.id}
                  type="button"
                  onClick={() => selectCollege(campus.id)}
                  className="text-left bg-white rounded-xl border border-slate-200 hover:border-[#0D9488] hover:shadow-sm p-5 transition-all flex flex-col justify-between gap-4 group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-[#0F172A] group-hover:text-[#0F766E] transition-colors leading-snug">
                        {campus.name}
                      </h2>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          campus.active ? 'text-[#16A34A]' : 'text-slate-400'
                        }`}
                      >
                        {campus.active ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    {campus.nameMl && (
                      <p className="text-xs font-malayalam text-slate-500">
                        {campus.nameMl}
                      </p>
                    )}
                    <div className="text-xs text-[#64748B] pt-1 tabular-nums">
                      {deptCount} department{deptCount === 1 ? '' : 's'}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div>
                      <div className="text-[#64748B]">Students</div>
                      <div className="font-bold text-[#0F172A] text-sm mt-0.5">
                        {totalStudents}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Booked</div>
                      <div className="font-bold text-[#16A34A] text-sm mt-0.5">
                        {bookedStudents}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#64748B]">Zero</div>
                      <div className="font-bold text-amber-600 text-sm mt-0.5">
                        {zeroStudents}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs font-semibold text-[#0D9488] pt-1">
                    <span className="tabular-nums">
                      {totalBookings} total booking{totalBookings === 1 ? '' : 's'}
                    </span>
                    <span className="group-hover:translate-x-0.5 transition-transform">
                      Open Students →
                    </span>
                  </div>
                </button>
              )
            )}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: SELECTED COLLEGE STUDENTS WORKSPACE
  // ============================================================================
  return (
    <div className="space-y-5">
      {/* Top Breadcrumb & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <button
              type="button"
              onClick={() => selectCollege(null)}
              className="inline-flex items-center gap-1 font-semibold text-[#0F766E] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All Colleges</span>
            </button>
            <span>/</span>
            <select
              value={selectedCampus.id}
              onChange={(e) => selectCollege(e.target.value)}
              aria-label="Switch selected college"
              className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-semibold text-[#0F172A] focus:outline-none focus:border-[#0D9488]"
            >
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <h1 className="text-2xl font-bold text-[#0F172A]">
            {selectedCampus.name}
          </h1>
          {selectedCampus.nameMl && (
            <p className="text-xs font-malayalam text-[#64748B]">
              {selectedCampus.nameMl}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={collegeStudents.length === 0}
            onClick={() => openExportModal('all', 'all')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-[#0D9488]" />
            <span>Download Data</span>
          </button>

          <button
            type="button"
            onClick={openBulkAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-[#0F766E] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            <span>Bulk Add (Excel / Text)</span>
          </button>

          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold transition-colors shadow-xs whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Student</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-[#64748B]">
            Total Students
          </div>
          <div className="text-2xl font-bold text-[#0F172A] mt-1 tabular-nums">
            {collegeMetrics.totalStudents}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-[#64748B]">
            Students With Bookings (1+)
          </div>
          <div className="text-2xl font-bold text-[#16A34A] mt-1 tabular-nums">
            {collegeMetrics.bookedStudents}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-[#64748B]">
            Zero Bookings (0)
          </div>
          <div className="text-2xl font-bold text-[#D97706] mt-1 tabular-nums">
            {collegeMetrics.zeroStudents}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-[#64748B]">
            Total Bookings / Copies
          </div>
          <div className="text-2xl font-bold text-[#0F766E] mt-1 tabular-nums">
            {collegeMetrics.totalBookings}{' '}
            <span className="text-sm font-medium text-[#64748B]">
              ({collegeMetrics.totalCopies} copies)
            </span>
          </div>
        </div>
      </div>

      {/* Quick Department-Based Download Bar */}
      {collegeStudents.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-semibold text-[#0F172A]">
              Quick Excel Downloads (Department-Based)
            </div>
            <p className="text-xs text-[#64748B]">
              Each workbook includes a Department Summary sheet, sorted master
              list, and individual department tabs.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleQuickDownload('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#0D9488]" />
              <span>Full Data ({collegeMetrics.totalStudents})</span>
            </button>

            <button
              type="button"
              disabled={collegeMetrics.zeroStudents === 0}
              onClick={() => handleQuickDownload('zero')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-45 text-xs font-semibold text-amber-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Zero Bookings ({collegeMetrics.zeroStudents})</span>
            </button>

            <button
              type="button"
              disabled={collegeMetrics.bookedStudents === 0}
              onClick={() => handleQuickDownload('booked')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 text-xs font-semibold text-emerald-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Has Bookings ({collegeMetrics.bookedStudents})</span>
            </button>

            <button
              type="button"
              onClick={() => openExportModal('all', 'selected')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-[#0F766E] transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Selected Departments...</span>
            </button>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student by name, enrollment no., or department..."
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
            />
          </div>

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter students by department"
            className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488] max-w-xs"
          >
            <option value="all">All Departments</option>
            {collegeDepartmentOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label} ({opt.count})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
            {(
              [
                ['all', 'All'],
                ['zero', 'Zero (0)'],
                ['booked', 'Booked (1+)'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setBookingFilter(val)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  bookingFilter === val
                    ? 'bg-white text-[#0F766E] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="text-xs font-medium text-[#64748B] tabular-nums">
            {filteredStudents.length} of {collegeStudents.length}
          </span>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[#0F766E] tabular-nums">
            {selectedIds.length} student(s) selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={handleOpenBulkDept}
              className="px-3 py-1.5 rounded-lg border border-teal-200 bg-white hover:bg-teal-100/50 text-xs font-semibold text-[#0F766E] transition-colors"
            >
              Change Department
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(true)}
              className="px-3 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-semibold text-[#DC2626] transition-colors"
            >
              Delete Selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Students Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {collegeStudents.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="text-base font-semibold text-[#0F172A]">
              No students added to {selectedCampus.name} yet
            </div>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              Add students individually or bulk import a list from Excel / CSV
              or pasted text with Name, Enrollment Number, and Department.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={openBulkAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-[#0F766E]"
              >
                <Upload className="w-4 h-4" />
                <span>Bulk Add Students</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                <span>Add First Student</span>
              </button>
            </div>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#64748B]">
            No students match the current search or filter criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-[#64748B]">
                  <th className="py-3 px-4 w-10">
                    <button
                      type="button"
                      onClick={toggleSelectAllPage}
                      aria-label={
                        allOnPageSelected
                          ? 'Deselect all on page'
                          : 'Select all on page'
                      }
                      className="text-slate-500 hover:text-[#0D9488]"
                    >
                      {allOnPageSelected ? (
                        <CheckSquare className="w-4 h-4 text-[#0D9488]" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-4">Enrollment No.</th>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Bookings</th>
                  <th className="py-3 px-4 text-right">Copies</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedStudents.map((student) => {
                  const isSelected = selectedIds.includes(student.id);
                  const count = student.stats.bookingCount;
                  return (
                    <tr
                      key={student.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-teal-50/50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => toggleSelectRow(student.id)}
                          aria-label={`Select ${student.name}`}
                          className="text-slate-400 hover:text-[#0D9488]"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#0D9488]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                        {student.enrollmentNumber}
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[#0F172A]">
                        {student.name}
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">
                        {student.departmentName || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            count > 0 ? 'text-[#16A34A]' : 'text-[#D97706]'
                          }`}
                        >
                          {count}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-600 tabular-nums whitespace-nowrap">
                        {student.stats.totalCopies}
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(student)}
                            aria-label={`Edit ${student.name}`}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-[#0D9488] hover:bg-teal-50 transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(student)}
                            aria-label={`Delete ${student.name}`}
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
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-[#64748B]">
            <span className="tabular-nums">
              Page {safePage} of {totalPages} ({filteredStudents.length}{' '}
              students)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* SINGLE ADD / EDIT STUDENT MODAL                                       */}
      {/* ===================================================================== */}
      {editorMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">
                {editorMode === 'add' ? 'Add Student' : 'Edit Student'}
              </h2>
              <button
                type="button"
                onClick={() => setEditorMode(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditor} className="p-6 space-y-4 text-sm">
              <div className="text-xs text-[#64748B]">
                College:{' '}
                <strong className="text-[#0F172A]">
                  {selectedCampus.name}
                </strong>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Student Name <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    setEditorError('');
                  }}
                  placeholder="e.g. Muhammed Ameen"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Enrollment Number <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  type="text"
                  value={enrollmentInput}
                  onChange={(e) => {
                    setEnrollmentInput(e.target.value);
                    setEditorError('');
                  }}
                  placeholder="e.g. DH2026001"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Department <span className="text-[#DC2626]">*</span>
                </label>
                <select
                  value={deptChoice}
                  onChange={(e) => {
                    setDeptChoice(e.target.value);
                    setEditorError('');
                  }}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                >
                  <option value="">Select a department...</option>
                  {campusDepartments.length > 0 && (
                    <optgroup label={`Assigned to ${selectedCampus.name}`}>
                      {campusDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherDepartments.length > 0 && (
                    <optgroup label="Other Departments">
                      {otherDepartments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <option value="__custom__">
                    Enter custom department name...
                  </option>
                </select>
              </div>

              {deptChoice === '__custom__' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Custom Department Name{' '}
                    <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="text"
                    value={customDeptInput}
                    onChange={(e) => {
                      setCustomDeptInput(e.target.value);
                      setEditorError('');
                    }}
                    placeholder="e.g. Department of Quran & Hadith"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                  />
                </div>
              )}

              {editorError && (
                <p className="text-xs text-[#DC2626] font-medium">
                  {editorError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditorMode(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEditor}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {savingEditor && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {editorMode === 'add' ? 'Add Student' : 'Save Changes'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* DELETE SINGLE STUDENT CONFIRM                                         */}
      {/* ===================================================================== */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Delete Student?"
        description={
          deleteTarget
            ? `Remove ${deleteTarget.name} (${deleteTarget.enrollmentNumber}) from ${selectedCampus.name}? Existing bookings will not be deleted.`
            : ''
        }
        confirmLabel="Delete Student"
        loading={deleting}
        onConfirm={handleDeleteSingle}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* ===================================================================== */}
      {/* BULK DELETE CONFIRM                                                   */}
      {/* ===================================================================== */}
      <ConfirmDialog
        open={bulkDeleteOpen}
        variant="danger"
        title={`Delete ${selectedIds.length} Selected Student(s)?`}
        description="Selected student records will be permanently removed from this college. Existing pre-bookings remain intact."
        confirmLabel="Delete Selected"
        loading={bulkBusy}
        onConfirm={handleBulkDeleteConfirm}
        onCancel={() => setBulkDeleteOpen(false)}
      />

      {/* ===================================================================== */}
      {/* BULK CHANGE DEPARTMENT MODAL                                          */}
      {/* ===================================================================== */}
      {bulkDeptOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#0F172A]">
                Change Department ({selectedIds.length} students)
              </h2>
              <button
                type="button"
                onClick={() => setBulkDeptOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleConfirmBulkDept}
              className="p-6 space-y-4 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Target Department
                </label>
                <select
                  value={bulkDeptChoice}
                  onChange={(e) => setBulkDeptChoice(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                >
                  {campusDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                  {otherDepartments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                  <option value="__custom__">Custom department name...</option>
                </select>
              </div>
              {bulkDeptChoice === '__custom__' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Custom Department Name
                  </label>
                  <input
                    type="text"
                    value={bulkCustomDept}
                    onChange={(e) => setBulkCustomDept(e.target.value)}
                    placeholder="Enter department name"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                  />
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBulkDeptOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkBusy}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {bulkBusy && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Update Department</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* BULK ADD MODAL (PASTE TEXT + UPLOAD EXCEL)                            */}
      {/* ===================================================================== */}
      {bulkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Bulk Add Students · {selectedCampus.name}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Paste a list or upload an Excel / CSV file with Student Name,
                  Enrollment Number, and Department.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tabs */}
            <div className="px-6 pt-3 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkTab('paste')}
                  className={`px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
                    bulkTab === 'paste'
                      ? 'border-[#0D9488] text-[#0F766E]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  Paste Text
                </button>
                <button
                  type="button"
                  onClick={() => setBulkTab('excel')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 transition-colors ${
                    bulkTab === 'excel'
                      ? 'border-[#0D9488] text-[#0F766E]'
                      : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Upload Excel / CSV</span>
                </button>
              </div>

              <div className="pb-2 flex items-center gap-2 text-xs">
                <span className="text-[#64748B]">Duplicates:</span>
                <select
                  value={importDuplicateMode}
                  onChange={(e) =>
                    setImportDuplicateMode(e.target.value as 'skip' | 'update')
                  }
                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white text-xs font-medium text-slate-700"
                >
                  <option value="skip">Skip existing</option>
                  <option value="update">Update existing</option>
                </select>
              </div>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 flex-1 text-sm">
              {/* Shared Department Selector for Bulk Import */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Select Department for Import
                    </label>
                    <select
                      value={bulkImportDeptChoice}
                      onChange={(e) => setBulkImportDeptChoice(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                    >
                      <option value="">
                        None — specify department in each row / Excel column
                      </option>
                      {campusDepartments.length > 0 && (
                        <optgroup label={`Assigned to ${selectedCampus.name}`}>
                          {campusDepartments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherDepartments.length > 0 && (
                        <optgroup label="Other Departments">
                          {otherDepartments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      <option value="__custom__">
                        Custom department name...
                      </option>
                    </select>
                  </div>
                  {bulkImportDeptChoice === '__custom__' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Custom Department Name
                      </label>
                      <input
                        type="text"
                        value={bulkImportCustomDept}
                        onChange={(e) =>
                          setBulkImportCustomDept(e.target.value)
                        }
                        placeholder="e.g. Department of Quran & Hadith"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                      />
                    </div>
                  )}
                </div>

                {resolvedBulkImportDept.departmentName ? (
                  <p className="text-xs text-[#0F766E] font-medium">
                    Department{' '}
                    <strong>{resolvedBulkImportDept.departmentName}</strong> is
                    selected — no need to include department with each student.
                  </p>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Select a department above to enter only Name and Enrollment
                    Number, or include Department per student below.
                  </p>
                )}
              </div>

              {bulkTab === 'paste' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#64748B]">
                      Format one student per line:{' '}
                      <code className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                        {resolvedBulkImportDept.departmentName
                          ? 'Name | Enrollment Number'
                          : 'Name | Enrollment Number | Department'}
                      </code>{' '}
                      (also supports Tab-copied Excel rows or commas).
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setPasteText(
                          resolvedBulkImportDept.departmentName
                            ? DEMO_PASTE_TEXT_NO_DEPT
                            : DEMO_PASTE_TEXT_WITH_DEPT
                        )
                      }
                      className="text-xs font-semibold text-[#0D9488] hover:underline"
                    >
                      Load Example Lines
                    </button>
                  </div>

                  <textarea
                    rows={6}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={
                      resolvedBulkImportDept.departmentName
                        ? DEMO_PASTE_TEXT_NO_DEPT
                        : DEMO_PASTE_TEXT_WITH_DEPT
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-[#0D9488]"
                  />
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#64748B]">
                      {resolvedBulkImportDept.departmentName ? (
                        <>
                          Required columns: <strong>Student Name</strong> and{' '}
                          <strong>Enrollment Number</strong> (Department{' '}
                          <strong>{resolvedBulkImportDept.departmentName}</strong>{' '}
                          applied automatically).
                        </>
                      ) : (
                        <>
                          Required columns: <strong>Student Name</strong>,{' '}
                          <strong>Enrollment Number</strong>, and{' '}
                          <strong>Department</strong>.
                        </>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={handleDownloadDemoExcel}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-xs font-semibold text-[#0F766E]"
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
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleExcelFile(f);
                    }}
                    onClick={() => fileInputRef.current?.click()}
                    className={`rounded-xl border-2 border-dashed p-7 text-center cursor-pointer transition-colors ${
                      dragOverFile
                        ? 'border-[#0D9488] bg-teal-50'
                        : 'border-slate-300 hover:border-[#0D9488] bg-slate-50/70'
                    }`}
                  >
                    <Upload className="w-7 h-7 text-[#0D9488] mx-auto mb-2" />
                    <div className="text-xs font-semibold text-[#0F172A]">
                      {excelFileName ||
                        'Click or drag & drop .xlsx, .xls, or .csv file here'}
                    </div>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleExcelFile(f);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </div>

                  {excelError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{excelError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Live Import Preview */}
              {activePreviewRows.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A]">
                      Preview ({activePreviewRows.length} rows)
                    </span>
                    <span className="text-[#64748B] tabular-nums">
                      {actionableImportOps.length} ready · {skippedImportCount}{' '}
                      skipped / invalid
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-[#64748B]">
                        <tr>
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Student Name</th>
                          <th className="py-2 px-3">Enrollment No.</th>
                          <th className="py-2 px-3">Department</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activePreviewRows.slice(0, 100).map((r) => (
                          <tr key={`${r.rowNum}-${r.enrollmentNumber}`}>
                            <td className="py-1.5 px-3 text-slate-400 tabular-nums">
                              {r.rowNum}
                            </td>
                            <td className="py-1.5 px-3 font-medium text-slate-800">
                              {r.name}
                            </td>
                            <td className="py-1.5 px-3 font-mono text-slate-700 tabular-nums">
                              {r.enrollmentNumber || '—'}
                            </td>
                            <td className="py-1.5 px-3 text-slate-600">
                              {r.departmentName || '—'}
                            </td>
                            <td className="py-1.5 px-3">
                              <span
                                className={`font-semibold ${
                                  r.status === 'new'
                                    ? 'text-[#16A34A]'
                                    : r.status === 'update'
                                      ? 'text-blue-600'
                                      : r.status === 'invalid'
                                        ? 'text-[#DC2626]'
                                        : 'text-amber-600'
                                }`}
                              >
                                {r.status === 'new'
                                  ? 'New'
                                  : r.status === 'update'
                                    ? 'Update'
                                    : r.reason}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs text-[#64748B] tabular-nums">
                {actionableImportOps.length} student(s) will be saved
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setBulkModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={importing || actionableImportOps.length === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  {importing && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>Import {actionableImportOps.length} Student(s)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* DOWNLOAD DEPARTMENT-BASED EXCEL REPORT MODAL                          */}
      {/* ===================================================================== */}
      {exportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold text-[#0F172A]">
                  Download Student Bookings Report
                </h2>
                <p className="text-xs text-[#64748B]">
                  {selectedCampus.name} · Department-wise Excel workbook
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm flex-1">
              {/* Booking Status Filter */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-600">
                  1. Booking Count Filter
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      {
                        key: 'all',
                        title: 'Full Data (All)',
                        desc: 'Booked & zero students',
                        count: collegeMetrics.totalStudents,
                      },
                      {
                        key: 'zero',
                        title: 'Zero Bookings (0)',
                        desc: 'Students with 0 bookings',
                        count: collegeMetrics.zeroStudents,
                      },
                      {
                        key: 'booked',
                        title: 'With Bookings (1+)',
                        desc: 'Students who booked',
                        count: collegeMetrics.bookedStudents,
                      },
                    ] as const
                  ).map((opt) => {
                    const active = exportBookingMode === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setExportBookingMode(opt.key)}
                        className={`text-left p-3 rounded-xl border transition-all ${
                          active
                            ? 'border-[#0D9488] bg-teal-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0F172A]">
                            {opt.title}
                          </span>
                          <span className="text-xs font-bold text-[#0F766E] tabular-nums">
                            {opt.count}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Department Scope */}
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-600">
                  2. Departments to Include
                </div>

                <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setExportDeptScope('all')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      exportDeptScope === 'all'
                        ? 'bg-white text-[#0F766E] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    All Departments ({exportDepartmentChecklist.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportDeptScope('selected')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      exportDeptScope === 'selected'
                        ? 'bg-white text-[#0F766E] shadow-xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    Selected Departments Only
                  </button>
                </div>

                {exportDeptScope === 'selected' && (
                  <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                    <div className="px-3.5 py-2 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-600 tabular-nums">
                        {exportSelectedDeptKeys.length} of{' '}
                        {exportDepartmentChecklist.length} selected
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExportSelectedDeptKeys(
                              exportDepartmentChecklist.map((d) => d.key)
                            )
                          }
                          className="text-[#0F766E] font-semibold hover:underline"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setExportSelectedDeptKeys([])}
                          className="text-slate-500 font-semibold hover:underline"
                        >
                          Deselect All
                        </button>
                      </div>
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                      {exportDepartmentChecklist.map((dept) => {
                        const checked = exportSelectedDeptKeys.includes(
                          dept.key
                        );
                        return (
                          <label
                            key={dept.key}
                            className={`flex items-center justify-between gap-3 px-3.5 py-2 cursor-pointer transition-colors ${
                              checked ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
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
                                onChange={() => toggleExportDeptKey(dept.key)}
                                className="sr-only"
                              />
                              <span className="text-xs font-medium text-slate-800 truncate">
                                {dept.label}
                              </span>
                            </div>
                            <span className="text-xs text-[#64748B] tabular-nums shrink-0">
                              {dept.count} students
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Department Sheet Tabs Option */}
              <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeDeptSheets}
                  onChange={(e) => setIncludeDeptSheets(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-[#0F172A]">
                    Include separate Excel sheet tab per Department
                  </div>
                  <div className="text-[#64748B] mt-0.5">
                    Creates a Department Summary sheet, a combined sorted list,
                    plus an individual worksheet for each department.
                  </div>
                </div>
              </label>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
              <span className="text-xs font-medium text-[#64748B] tabular-nums">
                {exportPreviewCount} student(s) ready to export
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setExportModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    exportDeptScope === 'selected' &&
                    exportSelectedDeptKeys.length === 0
                  }
                  onClick={handleConfirmExportModal}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Excel (.xlsx)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
