export interface ActivityState {
  id: number;
  label: string;
  phase: 'loading' | 'success';
}

type Listener = (state: ActivityState | null) => void;

const listeners = new Set<Listener>();
const activeMap = new Map<number, string>();
let nextId = 1;
let currentSuccess: ActivityState | null = null;
let successTimer: number | null = null;

function emit() {
  if (activeMap.size > 0) {
    const entries = Array.from(activeMap.entries());
    const [latestId, latestLabel] = entries[entries.length - 1];
    const state: ActivityState = { id: latestId, label: latestLabel, phase: 'loading' };
    listeners.forEach((cb) => cb(state));
    return;
  }

  listeners.forEach((cb) => cb(currentSuccess));
}

export function subscribeActivity(cb: Listener): () => void {
  listeners.add(cb);
  if (activeMap.size > 0) {
    const entries = Array.from(activeMap.entries());
    const [latestId, latestLabel] = entries[entries.length - 1];
    cb({ id: latestId, label: latestLabel, phase: 'loading' });
  } else {
    cb(currentSuccess);
  }
  return () => {
    listeners.delete(cb);
  };
}

export async function trackActivity<T>(
  label: string,
  task: () => Promise<T>,
  successLabel?: string
): Promise<T> {
  const id = nextId++;
  if (successTimer !== null) {
    window.clearTimeout(successTimer);
    successTimer = null;
  }
  currentSuccess = null;
  activeMap.set(id, label);
  emit();

  try {
    const result = await task();
    activeMap.delete(id);
    if (activeMap.size === 0 && successLabel) {
      currentSuccess = { id, label: successLabel, phase: 'success' };
      successTimer = window.setTimeout(() => {
        currentSuccess = null;
        successTimer = null;
        emit();
      }, 1500);
    }
    emit();
    return result;
  } catch (err) {
    activeMap.delete(id);
    emit();
    throw err;
  }
}

export async function copyTextReliably(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for Android WebView / restricted contexts
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
