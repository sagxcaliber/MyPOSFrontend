import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file'));
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves a file for the user.
 * - Mobile app: the webview ignores blob downloads, so write the file to app cache and open the share sheet
 *   (the user can save to Drive/Files, or send via WhatsApp/email).
 * - Browser: normal download via a temporary link.
 */
export async function saveBlobAsFile(blob: Blob, filename: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    const data = await blobToBase64(blob);
    const written = await Filesystem.writeFile({ path: filename, data, directory: Directory.Cache });
    try {
      await Share.share({ title: filename, url: written.uri, dialogTitle: 'Save or share file' });
    } catch (err) {
      const msg = String((err as Error)?.message ?? err);
      if (!/cancel/i.test(msg)) throw err; // user dismissing the sheet is not an error
    }
    return;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
