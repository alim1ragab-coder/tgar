import { useState } from 'react';
import { Check, Copy, MessageCircle, Share2, X } from 'lucide-react';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  reportText: string;
}

export function ShareModal({ isOpen, onClose, title, reportText }: ShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback textarea copy
      const el = document.createElement('textarea');
      el.value = reportText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title,
          text: reportText,
        });
      } catch {
        // User cancelled share
      }
    }
  };

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(reportText)}`;
  const supportsNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="إغلاق"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-slate-500">معاينة التقرير الجاهز للمشاركة</p>
          <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-800 font-sans">
            {reportText}
          </pre>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F2D4A] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#091E33] whitespace-nowrap"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
            <span>{copied ? 'تم نسخ التقرير' : 'نسخ التقرير'}</span>
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#0F766E] bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0D5E58] whitespace-nowrap"
          >
            <MessageCircle className="h-4 w-4" />
            <span>إرسال عبر واتساب</span>
          </a>

          {supportsNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <Share2 className="h-4 w-4 text-[#0F2D4A]" />
              <span>مشاركة</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
