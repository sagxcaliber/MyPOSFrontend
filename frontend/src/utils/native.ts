import { Capacitor } from '@capacitor/core';

/**
 * True when running inside the Android/iOS app (not in a browser).
 * Set VITE_FORCE_NATIVE=true in a dev run to preview the app-only behavior in a browser.
 */
export const isNativeApp =
  Capacitor.isNativePlatform() || import.meta.env.VITE_FORCE_NATIVE === 'true';
