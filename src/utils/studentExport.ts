import * as XLSX from 'xlsx';
import { normalizeEnrollmentNumber } from '../services/studentService';
import type { Booking, Campus, Student } from '../types';

export interface StudentBookingStats {
  bookingCount: number;
  totalCopies: number;
  totalAmount: number;
  bookingIds: string[];
}

export interface StudentWithStats extends Student {
  stats: StudentBookingStats;
}

export type BookingExportFilter = 'all' | 'zero' | 'booked';

export function buildStudentBookingStatsMap(
  bookings: Booking[]
): Map<string, StudentBookingStats> {
  const map = new Map<string, StudentBookingStats>();

  for (const b of bookings) {
    if (b.paymentStatus === 'rejected') continue;
    if (!b.campusId || !b.admissionNumber) continue;
    const normEnr = normalizeEnrollmentNumber(b.admissionNumber);
    if (!normEnr) continue;

    const key = `${b.campusId}::${normEnr}`;
    const existing = map.get(key) || {
      bookingCount: 0,
      totalCopies: 0,
      totalAmount: 0,
      bookingIds: [],
    };
    existing.bookingCount += 1;
    existing.totalCopies += Number(b.copies || 0);
    existing.totalAmount += Number(b.totalAmount || 0);
    existing.bookingIds.push(b.bookingId);
    map.set(key, existing);
  }

  return map;
}

export function getDepartmentKey(departmentName: string): string {
  const clean = departmentName.trim();
  return clean ? clean.toLowerCase() : '__unassigned__';
}

export function getDepartmentLabel(departmentName: string): string {
  const clean = departmentName.trim();
  return clean || 'Unassigned';
}

function makeSafeSheetName(raw: string, usedNames: Set<string>): string {
  // Excel sheet names must be <= 31 chars and cannot include : \ / ? * [ ]
  const cleaned = raw.replace(/[:\\/?*[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const base = (cleaned || 'Sheet').slice(0, 31);
  if (!usedNames.has(base.toLowerCase())) {
    usedNames.add(base.toLowerCase());
    return base;
  }
  let counter = 2;
  while (counter < 1000) {
    const suffix = ` (${counter})`;
    const candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    if (!usedNames.has(candidate.toLowerCase())) {
      usedNames.add(candidate.toLowerCase());
      return candidate;
    }
    counter += 1;
  }
  return `Sheet_${Date.now()}`.slice(0, 31);
}

export interface ExportStudentsWorkbookOptions {
  campus: Campus;
  students: StudentWithStats[];
  bookingFilter: BookingExportFilter;
  selectedDepartmentKeys: string[] | null; // null = all departments
  includeDepartmentSheets: boolean;
}

export function exportStudentsWorkbook({
  campus,
  students,
  bookingFilter,
  selectedDepartmentKeys,
  includeDepartmentSheets,
}: ExportStudentsWorkbookOptions): number {
  const deptKeySet =
    selectedDepartmentKeys && selectedDepartmentKeys.length > 0
      ? new Set(selectedDepartmentKeys)
      : null;

  const deptFiltered = deptKeySet
    ? students.filter((s) => deptKeySet.has(getDepartmentKey(s.departmentName)))
    : students;

  const finalStudents = deptFiltered.filter((s) => {
    if (bookingFilter === 'zero') return s.stats.bookingCount === 0;
    if (bookingFilter === 'booked') return s.stats.bookingCount > 0;
    return true;
  });

  // Sort by Department -> Enrollment No -> Name
  const sorted = [...finalStudents].sort((a, b) => {
    const deptCmp = getDepartmentLabel(a.departmentName).localeCompare(
      getDepartmentLabel(b.departmentName)
    );
    if (deptCmp !== 0) return deptCmp;
    const enrCmp = a.enrollmentNumber.localeCompare(
      b.enrollmentNumber,
      undefined,
      { numeric: true, sensitivity: 'base' }
    );
    if (enrCmp !== 0) return enrCmp;
    return a.name.localeCompare(b.name);
  });

  // Build department summary from deptFiltered (so summary reflects both booked & zero in those departments)
  // AND include filtered counts!
  const summaryMap = new Map<
    string,
    {
      label: string;
      totalStudents: number;
      bookedStudents: number;
      zeroStudents: number;
      totalBookings: number;
      totalCopies: number;
      totalAmount: number;
      exportedCount: number;
    }
  >();

  for (const s of deptFiltered) {
    const key = getDepartmentKey(s.departmentName);
    const label = getDepartmentLabel(s.departmentName);
    const row = summaryMap.get(key) || {
      label,
      totalStudents: 0,
      bookedStudents: 0,
      zeroStudents: 0,
      totalBookings: 0,
      totalCopies: 0,
      totalAmount: 0,
      exportedCount: 0,
    };
    row.totalStudents += 1;
    if (s.stats.bookingCount > 0) row.bookedStudents += 1;
    else row.zeroStudents += 1;
    row.totalBookings += s.stats.bookingCount;
    row.totalCopies += s.stats.totalCopies;
    row.totalAmount += s.stats.totalAmount;
    summaryMap.set(key, row);
  }

  for (const s of sorted) {
    const key = getDepartmentKey(s.departmentName);
    const row = summaryMap.get(key);
    if (row) row.exportedCount += 1;
  }

  const sortedSummaryRows = Array.from(summaryMap.values()).sort((a, b) =>
    a.label.localeCompare(b.label)
  );

  const summarySheetData: Array<Record<string, string | number>> =
    sortedSummaryRows.map((r) => ({
      Department: r.label,
      'Total Students': r.totalStudents,
      'Booked Students (1+)': r.bookedStudents,
      'Zero Bookings (0)': r.zeroStudents,
      'Exported Rows': r.exportedCount,
      'Total Bookings': r.totalBookings,
      'Total Copies': r.totalCopies,
      'Total Amount (Rs)': r.totalAmount,
    }));

  if (sortedSummaryRows.length > 0) {
    summarySheetData.push({
      Department: 'TOTAL',
      'Total Students': sortedSummaryRows.reduce(
        (acc, r) => acc + r.totalStudents,
        0
      ),
      'Booked Students (1+)': sortedSummaryRows.reduce(
        (acc, r) => acc + r.bookedStudents,
        0
      ),
      'Zero Bookings (0)': sortedSummaryRows.reduce(
        (acc, r) => acc + r.zeroStudents,
        0
      ),
      'Exported Rows': sortedSummaryRows.reduce(
        (acc, r) => acc + r.exportedCount,
        0
      ),
      'Total Bookings': sortedSummaryRows.reduce(
        (acc, r) => acc + r.totalBookings,
        0
      ),
      'Total Copies': sortedSummaryRows.reduce(
        (acc, r) => acc + r.totalCopies,
        0
      ),
      'Total Amount (Rs)': sortedSummaryRows.reduce(
        (acc, r) => acc + r.totalAmount,
        0
      ),
    });
  }

  const toStudentRow = (s: StudentWithStats, idx: number) => ({
    'Sl No.': idx + 1,
    Department: getDepartmentLabel(s.departmentName),
    'Enrollment Number': s.enrollmentNumber,
    'Student Name': s.name,
    'College / Campus': campus.name,
    'Bookings Count': s.stats.bookingCount,
    'Total Copies': s.stats.totalCopies,
    'Total Amount (Rs)': s.stats.totalAmount,
    'Booking Status':
      s.stats.bookingCount > 0 ? 'Has Bookings' : 'Zero Bookings',
    'Booking IDs': s.stats.bookingIds.join(', '),
  });

  const wb = XLSX.utils.book_new();
  const usedSheetNames = new Set<string>();

  const summaryName = makeSafeSheetName('Department Summary', usedSheetNames);
  const summaryWs = XLSX.utils.json_to_sheet(summarySheetData);
  XLSX.utils.book_append_sheet(wb, summaryWs, summaryName);

  const masterLabel =
    bookingFilter === 'zero'
      ? 'Zero Bookings'
      : bookingFilter === 'booked'
        ? 'With Bookings'
        : 'All Students';
  const masterName = makeSafeSheetName(masterLabel, usedSheetNames);
  const masterRows = sorted.map(toStudentRow);
  const masterWs = XLSX.utils.json_to_sheet(
    masterRows.length > 0
      ? masterRows
      : [
          {
            'Sl No.': '',
            Department: 'No matching students found',
            'Enrollment Number': '',
            'Student Name': '',
            'College / Campus': campus.name,
            'Bookings Count': 0,
            'Total Copies': 0,
            'Total Amount (Rs)': 0,
            'Booking Status': '',
            'Booking IDs': '',
          },
        ]
  );
  XLSX.utils.book_append_sheet(wb, masterWs, masterName);

  if (includeDepartmentSheets) {
    const byDept = new Map<string, { label: string; items: StudentWithStats[] }>();
    for (const s of sorted) {
      const key = getDepartmentKey(s.departmentName);
      const label = getDepartmentLabel(s.departmentName);
      const entry = byDept.get(key) || { label, items: [] };
      entry.items.push(s);
      byDept.set(key, entry);
    }

    const sortedDepts = Array.from(byDept.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );

    for (const dept of sortedDepts) {
      const sheetName = makeSafeSheetName(dept.label, usedSheetNames);
      const deptRows = dept.items.map(toStudentRow);
      const ws = XLSX.utils.json_to_sheet(deptRows);
      XLSX.utils.book_append_sheet(wb, ws, sheetName);
    }
  }

  const slugCampus = campus.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const filterSlug =
    bookingFilter === 'zero'
      ? 'zero-bookings'
      : bookingFilter === 'booked'
        ? 'with-bookings'
        : 'full-data';
  const datePart = new Date().toISOString().slice(0, 10);

  XLSX.writeFile(
    wb,
    `${slugCampus || 'college'}-students-${filterSlug}-${datePart}.xlsx`
  );

  return sorted.length;
}
