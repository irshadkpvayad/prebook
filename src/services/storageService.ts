import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../lib/firebase';

const MAX_INLINE_DATA_URL_LENGTH = 350_000;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = objectUrl;
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/png' | 'image/jpeg',
  quality: number
): string {
  try {
    return canvas.toDataURL(mimeType, quality);
  } catch {
    return '';
  }
}

export async function optimizeImageToDataUrl(
  file: File,
  folder: 'qr' | 'logo'
): Promise<string> {
  const img = await loadImageFromFile(file);
  const srcWidth = img.naturalWidth || img.width || 512;
  const srcHeight = img.naturalHeight || img.height || 512;

  const initialMaxDim = folder === 'logo' ? 512 : 800;
  const dimensionSteps = [initialMaxDim, 384, 256, 192];
  const qualitySteps = [0.88, 0.76, 0.62];

  for (const maxDim of dimensionSteps) {
    const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight));
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not supported in this browser.');
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Prefer WebP (supports transparency and small size), then PNG
    for (const q of qualitySteps) {
      const webpUrl = encodeCanvas(canvas, 'image/webp', q);
      if (
        webpUrl.startsWith('data:image/webp;base64,') &&
        webpUrl.length <= MAX_INLINE_DATA_URL_LENGTH
      ) {
        return webpUrl;
      }
    }

    const pngUrl = encodeCanvas(canvas, 'image/png', 1);
    if (
      pngUrl.startsWith('data:image/png;base64,') &&
      pngUrl.length <= MAX_INLINE_DATA_URL_LENGTH
    ) {
      return pngUrl;
    }
  }

  throw new Error(
    'Image is too complex to optimize. Please choose a smaller PNG, WebP, or JPG file.'
  );
}

function tryFirebaseStorageUpload(
  file: File,
  folder: 'qr' | 'logo',
  onProgress?: (percent: number) => void
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storageRef = ref(storage, `public/${folder}/${Date.now()}_${safeName}`);

  // Prevent Firebase Storage from hanging for 10 minutes on unprovisioned/CORS buckets
  storage.maxUploadRetryTime = 2500;
  storage.maxOperationRetryTime = 2500;

  return new Promise((resolve, reject) => {
    let settled = false;
    let hasTransferredBytes = false;

    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
    });

    const stallTimer = window.setTimeout(() => {
      if (!settled && !hasTransferredBytes) {
        settled = true;
        try {
          uploadTask.cancel();
        } catch {
          // ignore cancel errors
        }
        reject(new Error('Storage upload timed out at 0%.'));
      }
    }, 3000);

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (settled) return;
        if (snapshot.bytesTransferred > 0) {
          hasTransferredBytes = true;
          window.clearTimeout(stallTimer);
        }
        if (onProgress && snapshot.totalBytes > 0) {
          const pct = Math.max(
            15,
            Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
          );
          onProgress(pct);
        }
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        reject(error);
      },
      async () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          onProgress?.(100);
          resolve(url);
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

export async function uploadPublicAsset(
  file: File,
  folder: 'qr' | 'logo',
  onProgress?: (percent: number) => void
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please upload an image file (PNG, JPG, WebP, or SVG).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image size must be under 5 MB.');
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in as an administrator to upload images.');
  }

  onProgress?.(15);

  try {
    return await tryFirebaseStorageUpload(file, folder, onProgress);
  } catch {
    // Fallback when Firebase Storage bucket is not provisioned or CORS-blocked:
    // optimize & compress client-side so the asset saves directly into Firestore.
    onProgress?.(65);
    const dataUrl = await optimizeImageToDataUrl(file, folder);
    onProgress?.(100);
    return dataUrl;
  }
}
