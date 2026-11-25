/** Payment QR plumbing for Punal Flex Billing.

 * The app never generates or redraws a payment QR. The owner uploads a real
 * payment QR image through Business Settings; the app only stores it, renders
 * it with a quiet zone, and includes it in preview/PDF/JPG/print.
 */

export const MAX_PAYMENT_QR_BYTES = 6 * 1024 * 1024;
export const MAX_PAYMENT_QR_DATA_URL_CHARS = 700_000;

export interface PaymentQrSettings {
  /** True only after the owner has uploaded a QR image. */
  enabled: boolean;
  /** Data URL of the uploaded image (PNG preferred, then JPEG). */
  imageDataUrl: string;
  /** One short line printed under the QR, e.g. "Scan & pay with any UPI app". */
  footerMessage: string;
}

export const emptyPaymentQrSettings: PaymentQrSettings = {
  enabled: false,
  imageDataUrl: '',
  footerMessage: 'Scan & pay with your payment app',
};

/** Absolute src for <img> and iframe-based printing. */
export function paymentQrSrc(value: string): string {
  const raw = (value || '').trim();
  if (!raw) return '';
  if (/^(data:|https?:|blob:)/i.test(raw)) return raw;
  if (typeof document !== 'undefined') {
    try {
      return new URL(raw, document.baseURI).href;
    } catch {
      return raw;
    }
  }
  return raw;
}

/** Best-effort absolute URL for iframe-printed HTML, where relative URLs fail. */
export function paymentQrAbsoluteUrl(value: string): string {
  const src = paymentQrSrc(value);
  if (!src) return '';
  if (/^(data:|https?:|blob:)/i.test(src)) return src;
  if (typeof window !== 'undefined') {
    try {
      return new URL(src, window.location.origin).href;
    } catch {
      return src;
    }
  }
  return src;
}

/** Read an uploaded QR image into a durable data URL, resized with a white matte. */
export async function readPaymentQrFile(file: File): Promise<string> {
  const type = (file.type || '').toLowerCase();
  if (!type.startsWith('image/')) {
    throw new Error('Choose an image file for the payment QR.');
  }
  if (!/\.(png|jpe?g|webp)$/i.test(file.name) && !type.includes('png') && !type.includes('jpeg') && !type.includes('webp')) {
    throw new Error('Please choose a PNG, JPG or WebP image of your payment QR.');
  }
  if (file.size > MAX_PAYMENT_QR_BYTES) {
    throw new Error('The QR image is too large. Choose one under 6 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('That file is not a readable image.'));
    i.src = dataUrl;
  });

  if (!img.naturalWidth || !img.naturalHeight) {
    throw new Error('That file is not a readable image.');
  }

  const maxEdge = 900;
  const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot process the image.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  let result = canvas.toDataURL('image/png');
  if (result.length > MAX_PAYMENT_QR_DATA_URL_CHARS) {
    result = canvas.toDataURL('image/jpeg', 0.9);
  }
  if (result.length > MAX_PAYMENT_QR_DATA_URL_CHARS) {
    throw new Error('The processed QR image is too large to store. Upload a tighter crop of the QR code.');
  }
  return result;
}
