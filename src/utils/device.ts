const DEVICE_ID_STORAGE_KEY = 'oil_lab_device_id_v1';

interface NativeAndroidBridge {
  getDeviceId?: () => string;
  getAndroidId?: () => string;
}

interface CordovaDevice {
  uuid?: string;
  model?: string;
  platform?: string;
}

declare global {
  interface Window {
    AndroidBridge?: NativeAndroidBridge;
    Android?: NativeAndroidBridge;
    device?: CordovaDevice;
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }
}

function readNativeAndroidId(): string | null {
  if (typeof window === 'undefined') return null;

  try {
    // 1. Custom Android WebView @JavascriptInterface bridge (APK WebView wrapper)
    const bridgeId =
      window.AndroidBridge?.getDeviceId?.() ||
      window.AndroidBridge?.getAndroidId?.() ||
      window.Android?.getDeviceId?.() ||
      window.Android?.getAndroidId?.();
    if (bridgeId && bridgeId.trim().length >= 6) {
      return `AND-${bridgeId.trim().toUpperCase()}`;
    }

    // 2. Cordova / Ionic / Capacitor global device.uuid
    if (window.device?.uuid && window.device.uuid.trim().length >= 6) {
      return `AND-${window.device.uuid.trim().toUpperCase()}`;
    }

    // 3. Native APK WebView query parameter (?deviceId=...)
    const params = new URLSearchParams(window.location.search);
    const urlDeviceId = params.get('deviceId') || params.get('androidId');
    if (urlDeviceId && urlDeviceId.trim().length >= 6) {
      return `AND-${urlDeviceId.trim().toUpperCase()}`;
    }
  } catch {
    // Ignore bridge access errors
  }

  return null;
}

function readCookieDeviceId(): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const match = document.cookie.match(/(?:^|;\s*)oil_lab_did=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

function writeCookieDeviceId(id: string): void {
  if (typeof document === 'undefined') return;
  try {
    const expires = new Date(Date.now() + 3650 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `oil_lab_did=${encodeURIComponent(id)}; expires=${expires}; path=/; SameSite=Lax`;
  } catch {
    // Ignore cookie errors
  }
}

export function getOrCreateDeviceId(): string {
  // Always prioritize hardware/native Android ID when running inside an APK
  const nativeId = readNativeAndroidId();
  if (nativeId) {
    try {
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, nativeId);
      writeCookieDeviceId(nativeId);
    } catch {
      // Ignore storage errors
    }
    return nativeId;
  }

  try {
    const fromStorage = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (fromStorage && fromStorage.trim().length >= 8) {
      writeCookieDeviceId(fromStorage);
      return fromStorage;
    }

    const fromCookie = readCookieDeviceId();
    if (fromCookie && fromCookie.trim().length >= 8) {
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, fromCookie);
      return fromCookie;
    }

    const rawUuid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const compact = rawUuid.replace(/-/g, '').slice(0, 12).toUpperCase();
    const formatted = `OIL-${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8, 12)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, formatted);
    writeCookieDeviceId(formatted);
    return formatted;
  } catch {
    return 'OIL-TEMP-DEVICE-0001';
  }
}

export function getDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'متصفح الويب';
  if (typeof window !== 'undefined' && (window.AndroidBridge || window.Android || window.Capacitor?.isNativePlatform?.())) {
    return 'Android APK';
  }
  const ua = navigator.userAgent;
  let os = 'جهاز غير محدد';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg/i.test(ua)) browser = 'Edge';
  else if (/Chrome/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';
  else if (/Firefox/i.test(ua)) browser = 'Firefox';

  return `${browser} · ${os}`;
}
