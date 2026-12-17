import type { PaymentSettings } from '../types';

export interface ReceiptData {
  bookingId: string;
  fullName: string;
  place: string;
  phone: string;
  phone2?: string;
  address: string;
  postOffice: string;
  pinCode: string;
  copies: number;
  pricePerCopy: number;
  regularPrice: number;
  deliveryMethod: 'postal' | 'pickup';
  deliveryCharge: number;
  paymentMethod: 'online' | 'offline';
  totalAmount: number;
  isDarulHudaStudent?: boolean | null;
  campusName?: string | null;
  admissionNumber?: string | null;
  departmentName?: string | null;
  hasDepartments?: boolean;
  className?: string | null;
  createdAtText: string;
  brandName?: string;
  contactAddress?: string;
}

export function buildWhatsAppMessage(
  template: string,
  vars: {
    bookingId: string;
    fullName: string;
    copies: number;
    amount: number;
  }
): string {
  return template
    .replace(/\{bookingId\}/g, vars.bookingId)
    .replace(/\{fullName\}/g, vars.fullName)
    .replace(/\{copies\}/g, String(vars.copies))
    .replace(/\{amount\}/g, String(vars.amount));
}

export function buildWhatsAppUrl(
  payment: PaymentSettings,
  vars: {
    bookingId: string;
    fullName: string;
    copies: number;
    amount: number;
  }
): string {
  const digits = payment.whatsappNumber.replace(/[^\d]/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const text = encodeURIComponent(
    buildWhatsAppMessage(payment.whatsappMessageTemplate, vars)
  );
  return `https://wa.me/${phone}?text=${text}`;
}

let activeReceiptDownload = false;
let lastReceiptDownloadKey = '';
let lastReceiptDownloadAt = 0;

export function downloadBookingReceiptPng(data: ReceiptData): void {
  const now = Date.now();
  const downloadKey = String(data.bookingId || 'receipt');
  if (
    activeReceiptDownload ||
    (downloadKey === lastReceiptDownloadKey &&
      now - lastReceiptDownloadAt < 2000)
  ) {
    return;
  }
  activeReceiptDownload = true;
  lastReceiptDownloadKey = downloadKey;
  lastReceiptDownloadAt = now;

  try {
    const width = 920;

  const rows: Array<[string, string]> = [
    ['Full Name', data.fullName],
    ['Place', data.place],
    ['Phone', data.phone2 ? `${data.phone} / ${data.phone2}` : data.phone],
    ['Post Office & PIN', `${data.postOffice} - ${data.pinCode}`],
    ['Address', data.address],
    ...(typeof data.isDarulHudaStudent === 'boolean'
      ? [
          [
            'Darul Huda Student',
            data.isDarulHudaStudent ? 'Yes' : 'No',
          ] as [string, string],
          ...(data.isDarulHudaStudent && data.campusName
            ? [['Campus', data.campusName] as [string, string]]
            : []),
          ...(data.isDarulHudaStudent && data.admissionNumber
            ? [
                [
                  data.hasDepartments || data.departmentName
                    ? 'Enrollment No.'
                    : 'Admission No.',
                  data.admissionNumber,
                ] as [string, string],
              ]
            : []),
          ...(data.isDarulHudaStudent && data.departmentName
            ? [['Department', data.departmentName] as [string, string]]
            : []),
          ...(data.isDarulHudaStudent && data.className
            ? [['Class', data.className] as [string, string]]
            : []),
        ]
      : []),
    [
      'Payment Method',
      data.paymentMethod === 'online'
        ? 'Online Payment (UPI / GPay / PhonePe)'
        : 'Offline Payment (Al-HUDA Stall / Office)',
    ],
    [
      'Delivery Method',
      data.deliveryMethod === 'postal'
        ? 'Postal Delivery'
        : 'Direct Pickup (Al-HUDA Stall / Union Office)',
    ],
  ];

  // Measure wrapped row heights so canvas never overflows or clips
  const measureCanvas = document.createElement('canvas');
  const measureCtx = measureCanvas.getContext('2d');
  let estimatedRowsHeight = 0;
  if (measureCtx) {
    measureCtx.font = '600 16px Inter, sans-serif';
    for (const [, value] of rows) {
      const lines = wrapText(measureCtx, value, width - 360);
      estimatedRowsHeight += Math.max(42, lines.length * 24 + 18);
    }
  } else {
    estimatedRowsHeight = rows.length * 52;
  }

  const height = Math.max(1260, 352 + estimatedRowsHeight + 340);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    activeReceiptDownload = false;
    return;
  }

  const savedPerCopy = Math.max(0, data.regularPrice - data.pricePerCopy);
  const totalSaved = savedPerCopy * data.copies;

  // Warm Ivory Royal Indigo & Gold Canvas
  ctx.fillStyle = '#FFFBF5';
  ctx.fillRect(0, 0, width, height);

  // Card
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 40, 40, width - 80, height - 80, 24);
  ctx.fill();

  ctx.strokeStyle = '#EADFC8';
  ctx.lineWidth = 2;
  roundRect(ctx, 40, 40, width - 80, height - 80, 24);
  ctx.stroke();

  // Top Gold accent bar
  ctx.fillStyle = '#D97706';
  roundRectTop(ctx, 40, 40, width - 80, 12, 24);
  ctx.fill();

  // Brand header
  ctx.fillStyle = '#7C1D3F';
  ctx.font = '700 15px Inter, sans-serif';
  ctx.fillText(
    (data.brandName || 'DARUL HUDA STUDENTS UNION').toUpperCase(),
    80,
    106
  );

  ctx.fillStyle = '#1E1B4B';
  ctx.font = '700 32px Georgia, serif';
  ctx.fillText('Al-HUDA Pre-booking Receipt', 80, 148);

  ctx.fillStyle = '#5B5780';
  ctx.font = '400 16px Inter, sans-serif';
  ctx.fillText(`Issued: ${data.createdAtText}`, 80, 182);

  // Booking ID badge area
  ctx.fillStyle = '#FFF3D6';
  roundRect(ctx, 80, 212, width - 160, 92, 16);
  ctx.fill();
  ctx.strokeStyle = '#D9770688';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 80, 212, width - 160, 92, 16);
  ctx.stroke();

  ctx.fillStyle = '#5B5780';
  ctx.font = '600 13px Inter, sans-serif';
  ctx.fillText('BOOKING REFERENCE ID', 108, 244);

  ctx.fillStyle = '#1E1B4B';
  ctx.font = '700 28px monospace';
  ctx.fillText(data.bookingId, 108, 282);

  if (savedPerCopy > 0) {
    ctx.fillStyle = '#15803D';
    ctx.font = '700 16px Inter, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(
      `You saved Rs ${savedPerCopy} per copy (Total Rs ${totalSaved})`,
      width - 108,
      274
    );
    ctx.textAlign = 'left';
  }

  // Customer details section
  let y = 352;

  for (const [label, value] of rows) {
    ctx.fillStyle = '#5B5780';
    ctx.font = '500 15px Inter, sans-serif';
    ctx.fillText(label, 80, y);

    ctx.fillStyle = '#1E1B4B';
    ctx.font = '600 16px Inter, sans-serif';
    const lines = wrapText(ctx, value, width - 360);
    lines.forEach((line, idx) => {
      ctx.fillText(line, 280, y + idx * 24);
    });

    y += Math.max(42, lines.length * 24 + 18);

    ctx.strokeStyle = '#EADFC8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(80, y - 16);
    ctx.lineTo(width - 80, y - 16);
    ctx.stroke();
  }

  // Price breakdown card
  y += 12;
  ctx.fillStyle = '#FFFBF5';
  roundRect(ctx, 80, y, width - 160, 194, 16);
  ctx.fill();
  ctx.strokeStyle = '#EADFC8';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 80, y, width - 160, 194, 16);
  ctx.stroke();

  ctx.fillStyle = '#5B5780';
  ctx.font = '500 16px Inter, sans-serif';
  ctx.fillText(
    `Pre-booking Copies (${data.copies} × Rs ${data.pricePerCopy})`,
    108,
    y + 44
  );
  ctx.fillStyle = '#1E1B4B';
  ctx.textAlign = 'right';
  ctx.fillText(
    `Rs ${data.copies * data.pricePerCopy}`,
    width - 108,
    y + 44
  );
  ctx.textAlign = 'left';

  if (savedPerCopy > 0) {
    ctx.fillStyle = '#15803D';
    ctx.font = '600 15px Inter, sans-serif';
    ctx.fillText(
      `Pre-booking Discount (Regular Rs ${data.regularPrice}/copy)`,
      108,
      y + 78
    );
    ctx.textAlign = 'right';
    ctx.fillText(`- Rs ${totalSaved} saved`, width - 108, y + 78);
    ctx.textAlign = 'left';
  }

  if (data.deliveryCharge > 0) {
    ctx.fillStyle = '#5B5780';
    ctx.font = '500 16px Inter, sans-serif';
    ctx.fillText('Postal Delivery Charge', 108, y + 112);
    ctx.fillStyle = '#1E1B4B';
    ctx.textAlign = 'right';
    ctx.fillText(`Rs ${data.deliveryCharge}`, width - 108, y + 112);
    ctx.textAlign = 'left';
  }

  ctx.strokeStyle = '#EADFC8';
  ctx.beginPath();
  ctx.moveTo(108, y + 132);
  ctx.lineTo(width - 108, y + 132);
  ctx.stroke();

  ctx.fillStyle = '#1E1B4B';
  ctx.font = '700 20px Inter, sans-serif';
  ctx.fillText('Total Payable', 108, y + 168);
  ctx.fillStyle = '#D97706';
  ctx.font = '700 26px Inter, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Rs ${data.totalAmount}`, width - 108, y + 168);
  ctx.textAlign = 'left';

  // Footer note
  ctx.fillStyle = '#5B5780';
  ctx.font = '400 14px Inter, sans-serif';
  ctx.fillText(
    data.contactAddress || 'Darul Huda Students Union · Al-HUDA Pre-booking',
    80,
    height - 76
  );

  const filename = `${data.bookingId}_receipt.png`;

  const triggerBlobDownload = (href: string, revokeAfter: boolean) => {
    const link = document.createElement('a');
    link.download = filename;
    link.href = href;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    if (revokeAfter) {
      window.setTimeout(() => URL.revokeObjectURL(href), 10000);
    }
  };

  if (typeof canvas.toBlob === 'function') {
    canvas.toBlob((blob) => {
      try {
        if (blob) {
          const objectUrl = URL.createObjectURL(blob);
          triggerBlobDownload(objectUrl, true);
        } else {
          triggerBlobDownload(canvas.toDataURL('image/png'), false);
        }
      } finally {
        activeReceiptDownload = false;
      }
    }, 'image/png');
    return;
  }

  triggerBlobDownload(canvas.toDataURL('image/png'), false);
  activeReceiptDownload = false;
  } catch (err) {
    activeReceiptDownload = false;
    throw err;
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function roundRectTop(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : ['-'];
}
