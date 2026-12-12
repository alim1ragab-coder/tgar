import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Home,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { OilAnalysisRecord } from '../types/oilLab';
import {
  formatArabicDate,
  formatCurrency,
  formatNumber,
} from '../utils/calculations';

interface HistoryPageProps {
  records: OilAnalysisRecord[];
  loading: boolean;
  isSupervisor?: boolean;
  onDelete: (id: string, ownerPhone?: string) => Promise<void>;
  onNewAnalysis: () => void;
  onBackHome: () => void;
}

export function HistoryPage({
  records,
  loading,
  isSupervisor = false,
  onDelete,
  onNewAnalysis,
  onBackHome,
}: HistoryPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return records;
    return records.filter(
      (rec) =>
        rec.companyName.toLowerCase().includes(q) ||
        formatArabicDate(rec.createdAt).toLowerCase().includes(q) ||
        (isSupervisor && rec.userPhone.toLowerCase().includes(q))
    );
  }, [records, searchQuery, isSupervisor]);

  const totals = useMemo(() => {
    return filteredRecords.reduce(
      (acc, r) => ({
        count: acc.count + 1,
        quantityKg: acc.quantityKg + r.quantityKg,
        netQuantityKg: acc.netQuantityKg + r.netQuantityKg,
        netPrice: acc.netPrice + r.totalPriceAfterDiscount,
      }),
      { count: 0, quantityKg: 0, netQuantityKg: 0, netPrice: 0 }
    );
  }, [filteredRecords]);

  const handleConfirmDelete = async (id: string, ownerPhone: string) => {
    setDeletingId(id);
    try {
      await onDelete(id, ownerPhone);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Back to Home Bar + Active Tab Banner */}
      <div className="overflow-hidden rounded-2xl border-2 border-[#0F2D4A]/20 bg-[#0F2D4A] text-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
              <ClipboardList className="h-7 w-7" />
            </div>
            <div>
              <div className="text-xs font-semibold text-sky-200">
                {isSupervisor ? 'عرض شامل للمشرف (سجلات كل التجار)' : 'سجل النتائج المحفوظة'}
              </div>
              <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                {isSupervisor ? 'سجلات جميع التجار والشركات' : 'النتائج المحفوظة بالاسم والتاريخ'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onNewAnalysis}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0D5E58] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>تحليل جديد</span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-[#0F2D4A] shadow-xs transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              <ArrowRight className="h-4 w-4" />
              <Home className="h-4 w-4 text-[#0F766E]" />
              <span>الرجوع للصفحة الرئيسية</span>
            </button>
          </div>
        </div>
      </div>

      {/* Search Toolbar */}
      <div className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="relative">
          <Search className="pointer-events-none absolute right-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isSupervisor ? 'ابحث باسم الشركة أو رقم التاجر أو التاريخ...' : 'ابحث باسم الشركة أو التاريخ...'
            }
            className="min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-2.5 pr-11 pl-4 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/15"
          />
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5">
          <div className="text-sm font-bold text-slate-500">عدد العمليات</div>
          <div className="mt-1.5 font-mono-num text-3xl font-extrabold text-[#0F2D4A]">
            {totals.count}
          </div>
        </div>
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-5">
          <div className="text-sm font-bold text-slate-500">إجمالي الوزن الصافي</div>
          <div className="mt-1.5 font-mono-num text-2xl font-extrabold text-slate-900">
            {formatNumber(totals.netQuantityKg, 2)}{' '}
            <span className="text-sm font-semibold text-slate-500">كجم</span>
          </div>
        </div>
        <div className="rounded-2xl bg-[#0F766E] p-5 text-white shadow-sm">
          <div className="text-sm font-bold text-emerald-100">إجمالي الصافي بعد الخصم</div>
          <div className="mt-1.5 font-mono-num text-2xl font-extrabold">
            {formatCurrency(totals.netPrice)}{' '}
            <span className="text-sm font-semibold text-emerald-100">جنيه</span>
          </div>
        </div>
      </div>

      {/* Records List */}
      {loading ? (
        <div className="space-y-4">
          <div className="h-32 rounded-2xl border-2 border-slate-200 bg-white" />
          <div className="h-32 rounded-2xl border-2 border-slate-200 bg-white" />
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-10 text-center">
          <h2 className="text-lg font-extrabold text-slate-900">
            {searchQuery.trim() ? 'لا توجد نتائج مطابقة للبحث' : 'السجل فارغ حالياً'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            {searchQuery.trim()
              ? 'جرب البحث باسم شركة آخر أو امسح نص البحث لعرض جميع العمليات.'
              : 'ابدأ بتحليل العينة ثم احسب النقلة والسعر واحفظ العملية في السجل.'}
          </p>
          <button
            type="button"
            onClick={searchQuery.trim() ? () => setSearchQuery('') : onNewAnalysis}
            className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#0F2D4A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#091E33]"
          >
            <span>{searchQuery.trim() ? 'عرض كل السجل' : 'بدء أول تحليل'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredRecords.map((record) => {
            const isExpanded = expandedId === record.id;
            const isConfirming = confirmDeleteId === record.id;

            return (
              <article
                key={record.id}
                className="rounded-2xl border-2 border-slate-200 bg-white shadow-2xs transition-colors hover:border-slate-300"
              >
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    {/* Company & Metadata */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-extrabold text-[#0F2D4A]">
                          {record.companyName}
                        </h3>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-semibold text-slate-500 sm:text-sm">
                          {formatArabicDate(record.createdAt)}
                        </span>
                        {isSupervisor && (
                          <>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono-num text-xs font-bold text-[#0F766E] sm:text-sm">
                              التاجر: {record.userPhone}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-600 sm:text-sm">
                        <span>
                          الخصم بالطن:{' '}
                          <strong className="font-mono-num text-[#0F2D4A]">
                            {formatNumber(Math.round(record.discountPerTonKg), 0)} كجم/طن
                          </strong>
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span>
                          المخصوم:{' '}
                          <strong className="font-mono-num text-red-700">
                            {formatNumber(Math.round(record.totalDeductedKg), 0)} كجم
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Key Metrics Grid */}
                    <div className="grid grid-cols-2 gap-3 border-t-2 border-slate-100 pt-3 sm:grid-cols-4 lg:border-t-0 lg:pt-0">
                      <div>
                        <div className="text-xs font-semibold text-slate-500">وزن النقلة</div>
                        <div className="font-mono-num text-base font-bold text-slate-900">
                          {formatNumber(record.quantityKg, 1)}{' '}
                          <span className="text-xs font-normal">كجم</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-500">سعر الكيلو</div>
                        <div className="font-mono-num text-base font-bold text-slate-900">
                          {formatCurrency(record.pricePerKg)}{' '}
                          <span className="text-xs font-normal">ج.م</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-slate-500">قبل الخصم</div>
                        <div className="font-mono-num text-base font-bold text-slate-700">
                          {formatCurrency(record.totalPriceBeforeDiscount)}{' '}
                          <span className="text-xs font-normal">ج.م</span>
                        </div>
                      </div>
                      <div>
                        <div className="text-xs font-semibold text-[#0F766E]">بعد الخصم</div>
                        <div className="font-mono-num text-base font-extrabold text-[#0F766E]">
                          {formatCurrency(record.totalPriceAfterDiscount)}{' '}
                          <span className="text-xs font-normal">ج.م</span>
                        </div>
                      </div>
                    </div>

                    {/* Row Actions */}
                    <div className="flex flex-wrap items-center gap-2 border-t-2 border-slate-100 pt-3 lg:border-t-0 lg:pt-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : record.id)}
                        className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 whitespace-nowrap"
                      >
                        <span>{isExpanded ? 'إخفاء التفاصيل' : 'التفاصيل'}</span>
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={deletingId === record.id}
                            onClick={() => handleConfirmDelete(record.id, record.userPhone)}
                            className="min-h-[42px] rounded-xl bg-red-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-800 whitespace-nowrap"
                          >
                            {deletingId === record.id ? 'جاري الحذف...' : 'تأكيد الحذف'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            إلغاء
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(record.id)}
                          className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-red-200 bg-red-50/50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 whitespace-nowrap"
                          aria-label={`حذف تحليل ${record.companyName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Breakdown */}
                  {isExpanded && (
                    <div className="mt-4 grid grid-cols-2 gap-3 border-t-2 border-slate-100 pt-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
                      <div>
                        <div className="text-xs text-slate-500">نسبة الأحماض</div>
                        <div className="mt-0.5 font-mono-num font-bold text-slate-900">
                          {formatNumber(record.acidityPercent, 2)}% (زيادة{' '}
                          {formatNumber(record.acidExcess, 2)}%)
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">نسبة المياه</div>
                        <div className="mt-0.5 font-mono-num font-bold text-slate-900">
                          {formatNumber(record.moisturePercent, 2)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">نسبة الرواسب</div>
                        <div className="mt-0.5 font-mono-num font-bold text-slate-900">
                          {formatNumber(record.sedimentPercent, 2)}%
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">الخصم بالطن</div>
                        <div className="mt-0.5 font-mono-num font-bold text-[#0F2D4A]">
                          {formatNumber(Math.round(record.discountPerTonKg), 0)} كجم/طن
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">الكمية المخصومة</div>
                        <div className="mt-0.5 font-mono-num font-bold text-red-700">
                          {formatNumber(Math.round(record.totalDeductedKg), 0)} كجم
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">الوزن الصافي</div>
                        <div className="mt-0.5 font-mono-num font-bold text-[#0F766E]">
                          {formatNumber(record.netQuantityKg, 2)} كجم
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
