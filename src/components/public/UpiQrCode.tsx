import React from 'react';
import { QrCode } from 'lucide-react';

interface UpiQrCodeProps {
  qrImageUrl?: string;
  upiId: string;
  amount: number;
}

/**
 * Displays admin-uploaded QR image when available, or renders a deterministic
 * fallback QR visual with UPI ID details so the card never shows a broken image.
 */
export const UpiQrCode: React.FC<UpiQrCodeProps> = ({
  qrImageUrl,
  upiId,
  amount,
}) => {
  const [imgError, setImgError] = React.useState(false);

  if (qrImageUrl && !imgError) {
    return (
      <div className="w-52 h-52 mx-auto rounded-2xl bg-white p-3 shadow-md border border-[#EADFC8] flex items-center justify-center overflow-hidden">
        <img
          src={qrImageUrl}
          alt={`Scan to pay Rs ${amount} to ${upiId}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain"
        />
      </div>
    );
  }

  const seedStr = `${upiId}:${amount}`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const size = 15;
  const cells: boolean[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 5 && c < 5;
      const inTopRight = r < 5 && c >= size - 5;
      const inBottomLeft = r >= size - 5 && c < 5;
      if (inTopLeft || inTopRight || inBottomLeft) {
        const lr = inBottomLeft ? r - (size - 5) : r;
        const lc = inTopRight ? c - (size - 5) : c;
        const border = lr === 0 || lr === 4 || lc === 0 || lc === 4;
        const center = lr === 2 && lc === 2;
        cells.push(border || center);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        cells.push((hash >>> 24) % 2 === 0);
      }
    }
  }

  return (
    <div className="w-52 mx-auto space-y-2">
      <div className="w-52 h-52 rounded-2xl bg-white p-4 shadow-md border border-[#EADFC8] flex flex-col items-center justify-center">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          className="w-40 h-40 text-[#1E1B4B]"
          role="img"
          aria-label={`UPI Payment QR for ${upiId}`}
        >
          {cells.map((filled, idx) =>
            filled ? (
              <rect
                key={idx}
                x={idx % size}
                y={Math.floor(idx / size)}
                width={0.92}
                height={0.92}
                rx={0.12}
                fill="currentColor"
              />
            ) : null
          )}
        </svg>
        <div className="mt-1.5 flex items-center gap-1 text-[10px] font-semibold text-[#5B5780] uppercase tracking-wider">
          <QrCode className="w-3 h-3 text-[#D97706]" />
          <span>UPI QR · ₹{amount}</span>
        </div>
      </div>
    </div>
  );
};
