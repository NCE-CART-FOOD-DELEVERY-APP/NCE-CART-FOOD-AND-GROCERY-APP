import { getDownloadURL, ref as storageRef, uploadString } from 'firebase/storage';
import { storage } from '../lib/firebase';

export interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeKB: number;
}

export interface UploadedImageResult {
  url: string;
  width: number;
  height: number;
  sizeKB: number;
  storedInCloud: boolean;
}

export const MAX_BANNER_IMAGE_CHARS = 250_000;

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
      reject(new Error('Could not read the selected image file. Please try another JPG, PNG, or WebP poster.'));
    };
    img.src = objectUrl;
  });
}

function renderCompressedDataUrl(
  img: HTMLImageElement,
  maxWidth: number,
  maxHeight: number,
  quality: number
): { dataUrl: string; width: number; height: number } {
  const scale = Math.min(1, maxWidth / Math.max(1, img.naturalWidth), maxHeight / Math.max(1, img.naturalHeight));
  const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image optimization.');
  }

  // Fill white backing so transparent PNG posters render cleanly on light hero surfaces
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Encode as JPEG (universally supported across all browsers and compact for photos/posters)
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return { dataUrl, width: targetWidth, height: targetHeight };
}

/**
 * Compresses a gallery image file client-side so it fits safely within Firestore banner limits
 * while staying sharp on the Home hero carousel.
 */
export async function compressPosterFileForBanner(
  file: File,
  maxChars: number = MAX_BANNER_IMAGE_CHARS
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select an image file (JPG, PNG, or WebP) from your gallery.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Selected file is larger than 15 MB. Please choose a smaller poster image.');
  }

  const img = await loadImageFromFile(file);

  const attempts: Array<{ maxW: number; maxH: number; quality: number }> = [
    { maxW: 1080, maxH: 608, quality: 0.82 },
    { maxW: 960, maxH: 540, quality: 0.74 },
    { maxW: 840, maxH: 472, quality: 0.66 },
    { maxW: 720, maxH: 405, quality: 0.56 },
    { maxW: 640, maxH: 360, quality: 0.48 },
  ];

  for (const attempt of attempts) {
    const result = renderCompressedDataUrl(img, attempt.maxW, attempt.maxH, attempt.quality);
    if (result.dataUrl.length <= maxChars) {
      return {
        dataUrl: result.dataUrl,
        width: result.width,
        height: result.height,
        sizeKB: Math.max(1, Math.round((result.dataUrl.length * 3) / 4 / 1024)),
      };
    }
  }

  throw new Error('Poster image could not be compressed small enough. Please choose a simpler JPG or PNG.');
}

export const MAX_PRODUCT_IMAGE_CHARS = 120_000;

/**
 * Compresses a product/dish photo client-side so multiple images fit comfortably within Firestore product & cart limits.
 */
export async function compressProductImageFile(
  file: File,
  maxChars: number = MAX_PRODUCT_IMAGE_CHARS
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select an image file (JPG, PNG, or WebP) from your gallery.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Selected file is larger than 15 MB. Please choose a smaller image.');
  }

  const img = await loadImageFromFile(file);

  const attempts: Array<{ maxW: number; maxH: number; quality: number }> = [
    { maxW: 800, maxH: 800, quality: 0.84 },
    { maxW: 720, maxH: 720, quality: 0.76 },
    { maxW: 640, maxH: 640, quality: 0.68 },
    { maxW: 540, maxH: 540, quality: 0.58 },
    { maxW: 440, maxH: 440, quality: 0.48 },
  ];

  for (const attempt of attempts) {
    const result = renderCompressedDataUrl(img, attempt.maxW, attempt.maxH, attempt.quality);
    if (result.dataUrl.length <= maxChars) {
      return {
        dataUrl: result.dataUrl,
        width: result.width,
        height: result.height,
        sizeKB: Math.max(1, Math.round((result.dataUrl.length * 3) / 4 / 1024)),
      };
    }
  }

  throw new Error('Product image could not be compressed small enough. Please choose a simpler JPG or PNG.');
}

/**
 * Compresses an uploaded image and stores it in Firebase Storage when configured,
 * falling back transparently to the compressed inline data URL so admin/shop uploads always succeed.
 */
export async function uploadMarketplaceImage(
  file: File,
  folder: 'products' | 'banners' | 'kyc',
  kind: 'product' | 'banner' = 'product'
): Promise<UploadedImageResult> {
  const compressed =
    kind === 'banner'
      ? await compressPosterFileForBanner(file)
      : await compressProductImageFile(file);

  const safeSlug = file.name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 40) || 'image.jpg';
  const objectPath = `nce-cart/${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeSlug}.jpg`;

  try {
    const ref = storageRef(storage, objectPath);
    const uploadTask = (async () => {
      await uploadString(ref, compressed.dataUrl, 'data_url', {
        contentType: 'image/jpeg',
        cacheControl: 'public,max-age=31536000',
      });
      return getDownloadURL(ref);
    })();

    const cloudUrl = await Promise.race<string>([
      uploadTask,
      new Promise<string>((_, reject) => {
        window.setTimeout(() => reject(new Error('Cloud upload timeout')), 6000);
      }),
    ]);

    if (cloudUrl && cloudUrl.length <= 2000) {
      return {
        url: cloudUrl,
        width: compressed.width,
        height: compressed.height,
        sizeKB: compressed.sizeKB,
        storedInCloud: true,
      };
    }
  } catch {
    // Fallback to compact JPEG data URL if Firebase Storage bucket/CORS is unavailable
  }

  return {
    url: compressed.dataUrl,
    width: compressed.width,
    height: compressed.height,
    sizeKB: compressed.sizeKB,
    storedInCloud: false,
  };
}

