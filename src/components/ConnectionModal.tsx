import { useState } from 'react';
import { Check, Copy, Database, X } from 'lucide-react';
import { getConnectionConfig, saveConnectionConfig } from '../services/apiService';
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from '../services/appsScriptTemplate';
import { copyTextReliably } from '../utils/activityBus';

interface ConnectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfigSaved?: () => void;
  isAdmin?: boolean;
}

export function ConnectionModal({
  isOpen,
  onClose,
  onConfigSaved,
  isAdmin = false,
}: ConnectionModalProps) {
  const initial = getConnectionConfig();
  const [mode, setMode] = useState<'local' | 'apps_script'>(initial.mode);
  const [url, setUrl] = useState(initial.appsScriptUrl);
  const [copiedCode, setCopiedCode] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = url.trim();
    saveConnectionConfig({
      mode: mode === 'apps_script' && cleanUrl ? 'apps_script' : 'local',
      appsScriptUrl: cleanUrl,
    });
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onConfigSaved?.();
      onClose();
    }, 900);
  };

  const handleCopyScript = async () => {
    const ok = await copyTextReliably(GOOGLE_APPS_SCRIPT_TEMPLATE);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Database className="h-5 w-5 text-[#0F2D4A]" />
            <h3 className="text-base font-extrabold text-slate-900">
              إعدادات الربط مع Google Sheets / Apps Script
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-5">
          <div>
            <label className="mb-2 block text-sm font-bold text-slate-900">وضع التشغيل الحالي</label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('local')}
                className={`rounded-xl border-2 p-3.5 text-right transition-colors ${
                  mode === 'local'
                    ? 'border-[#0F2D4A] bg-slate-50 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold">الوضع المحلي التجريبي</div>
                <div className="mt-1 text-xs text-slate-500">
                  يعمل فوراً أثناء المعاينة ويحفظ المستخدمين والتحاليل والدعم على المتصفح.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('apps_script')}
                className={`rounded-xl border-2 p-3.5 text-right transition-colors ${
                  mode === 'apps_script'
                    ? 'border-[#0F766E] bg-emerald-50/40 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-sm font-bold">الربط السحابي (Google Apps Script)</div>
                <div className="mt-1 text-xs text-slate-500">
                  يرسل ويستقبل المستخدمين والأجهزة والتحاليل عبر Google Sheets.
                </div>
              </button>
            </div>
          </div>

          {mode === 'apps_script' && (
            <div>
              <label htmlFor="apps-script-url" className="mb-1.5 block text-sm font-bold text-slate-900">
                رابط Web App من Google Apps Script
              </label>
              <input
                id="apps-script-url"
                type="url"
                dir="ltr"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="w-full rounded-xl border-2 border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm text-slate-900 focus:border-[#0F2D4A] focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/15"
              />
            </div>
          )}

          {isAdmin && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-slate-900">
                  كود Google Apps Script الجاهز للنسخ (Code.gs)
                </span>
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
              </div>
              <p className="mt-2 text-[11px] font-semibold leading-5 text-slate-600">
                من داخل Google Sheets افتح: Extensions (الإضافات) ← Apps Script ← استبدل الكود بالكامل بهذا الكود واحفظ ← ثم Deploy ← Manage deployments ← تعديل ✏️ ← New version ← Deploy (سيستمر نفس الرابط بدون تغيير).
              </p>
              <pre
                dir="ltr"
                className="mt-3 max-h-52 select-all overflow-auto rounded-lg border border-slate-200 bg-slate-900 p-3 text-left text-[11px] leading-5 text-slate-100 font-mono"
              >
                {GOOGLE_APPS_SCRIPT_TEMPLATE}
              </pre>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#0F2D4A] px-5 py-2 text-sm font-bold text-white hover:bg-[#091E33]"
            >
              {savedNotice ? 'تم الحفظ' : 'حفظ الإعدادات'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
