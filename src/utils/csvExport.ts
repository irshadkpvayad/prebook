import type { Booking } from '../types';
import { formatDateTime } from './dateUtils';

function escapeCsv(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportBookingsToCsv(
  bookings: Booking[],
  filename = `al-huda-bookings-${new Date().toISOString().slice(0, 10)}.csv`
): void {
  const headers = [
    'Booking ID',
    'Full Name',
    'Place',
    'Phone',
    'Phone 2',
    'Address',
    'Post Office',
    'PIN Code',
    'Darul Huda Student',
    'Campus',
    'Admission / Enrollment Number',
    'Department',
    'Class',
    'Copies',
    'Regular Price',
    'Pre-booking Price',
    'Saved Amount',
    'Delivery Method',
    'Delivery Charge',
    'Payment Method',
    'Total Amount',
    'Payment Status',
    'Delivery Status',
    'Notes',
    'Created At',
  ];

  const rows = bookings.map((b) => {
    const reg = Number(b.regularPrice ?? 300);
    const saved = Math.max(0, reg - Number(b.pricePerCopy || 0)) * Number(b.copies || 1);
    const studentLabel =
      b.isDarulHudaStudent === true
        ? 'Yes'
        : b.isDarulHudaStudent === false
          ? 'No'
          : 'Not specified';
    return [
      b.bookingId,
      b.fullName,
      b.place,
      b.phone,
      b.phone2 || '',
      b.address,
      b.postOffice,
      b.pinCode,
      studentLabel,
      b.isDarulHudaStudent ? b.campusName || '' : '',
      b.isDarulHudaStudent ? b.admissionNumber || '' : '',
      b.isDarulHudaStudent ? b.departmentName || '' : '',
      b.isDarulHudaStudent ? b.className || '' : '',
      b.copies,
      reg,
      b.pricePerCopy,
      saved,
      b.deliveryMethod,
      b.deliveryCharge,
      b.paymentMethod,
      b.totalAmount,
      b.paymentStatus,
      b.deliveryStatus,
      b.notes || '',
      formatDateTime(b.createdAt),
    ];
  });

  const csvContent =
    '\uFEFF' +
    [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
