import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  Calculator,
  Calendar,
  Check,
  Home,
  Scale,
  Truck,
} from 'lucide-react';
import { oilLabService } from '../services/apiService';
import {
  AnalysisInputs,
  AnalysisResults,
  FreightInputs,
  OilAnalysisRecord,
} from '../types/oilLab';
import {
  buildRecordTimestampFromDate,
  calculateFreightPrice,
  formatCurrency,
  formatNumber,
  getTodayDateInputValue,
  parseNum,
} from '../utils/calculations';

interface FreightCalculatorPageProps {
  userPhone: string;
  freightInputs: FreightInputs;
  onChangeFreightInputs: (
    updater: FreightInputs | ((prev: FreightInputs) => FreightInputs)
  ) => void;
  sampleInputs: AnalysisInputs;
  sampleResults: AnalysisResults;
  onRecordSaved: (record: OilAnalysisRecord) => void;
  onBackHome: () => void;
}

export function FreightCalculatorPage({
  userPhone,
  freightInputs,
  onChangeFreightInputs,
  sampleInputs,
  sampleResults,
  onRecordSaved,
  onBackHome,
}: FreightCalculatorPageProps) {
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [calculatedFlash, setCalculatedFlash] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);
  const traderNameInputRef = useRef<HTMLInputElement | null>(null);

  const savedProfiles = useMemo(() => oilLabService.getCompanyProfiles(), [saveSuccess]);
  const knownCompanies = useMemo(() => Object.keys(savedProfiles), [savedProfiles]);

  const freightResults = useMemo(() => calculateFreightPrice(freightInputs), [freightInputs]);
  const effectiveDate = freightInputs.recordDate || getTodayDateInputValue();

  const updateField = <K extends keyof FreightInputs>(key: K, value: FreightInputs[K]) => {
    setErrorMsg(null);
    setSaveSuccess(false);
    onChangeFreightInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleCalculateResult = () => {
    if (freightResults.shipmentWeightKg <= 0) {
      setErrorMsg('يرجى إدخال وزن النقلة بالكيلو أولاً.');
      return;
    }
    setErrorMsg(null);
    setCalculatedFlash(true);
    setTimeout(() => setCalculatedFlash(false), 650);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSave = async () => {
    if (freightResults.shipmentWeightKg <= 0) {
      setErrorMsg('يرجى إدخال وزن النقلة بالكيلو أولاً.');
      return;
    }

    const traderName = freightInputs.companyName.trim();
    if (!traderName) {
      setErrorMsg('من فضلك اكتب اسم التاجر لحفظ نتيجة النقلة باسمه في السجل.');
      traderNameInputRef.current?.focus();
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const record: OilAnalysisRecord = {
        id: `ANL-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        userPhone,
        companyName: traderName,
        createdAt: buildRecordTimestampFromDate(effectiveDate),
        settings: { ...sampleInputs.settings },
        acidityPercent: sampleResults.acidityPercent,
        emptyWeight: parseNum(sampleInputs.emptyWeight),
        fullWeight: parseNum(sampleInputs.fullWeight),
        afterBoilingWeight: parseNum(sampleInputs.afterBoilingWeight),
        sedimentWeight: parseNum(sampleInputs.sedimentWeight),
        moisturePercent: sampleResults.moisturePercent,
        sedimentPercent: sampleResults.sedimentPercent,
        quantityKg: freightResults.shipmentWeightKg,
        pricePerKg: freightResults.pricePerKg,
        acidExcess: sampleResults.acidExcess,
        moistureSedimentExcess: sampleResults.moistureSedimentExcess,
        totalExcess: sampleResults.totalExcess,
        discountPerTonKg: freightResults.tonDeductionKg,
        totalDeductedKg: freightResults.totalDeductedKg,
        netQuantityKg: freightResults.netWeightKg,
        totalPriceBeforeDiscount: freightResults.totalPriceBeforeDiscount,
        totalPriceAfterDiscount: freightResults.totalPriceAfterDiscount,
      };

      await oilLabService.saveAnalysis(record);
      onRecordSaved(record);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Back to Home Bar + Active Tab Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#0F766E]/25 bg-[#0F766E] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
            <Truck className="h-7 w-7" />
          </div>
          <div>
            <div className="text-xs font-semibold text-emerald-100">قسم النقلات والأسعار</div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              حساب وزن النقلة والخصم والسعر
            </h1>
          </div>
        </div>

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

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* SECTION 1: Shipment Inputs */}
        <section className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:p-6 lg:col-span-6">
          <div className="flex items-center gap-2.5 border-b-2 border-slate-100 pb-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/12 text-[#0F766E]">
              <Scale className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">بيانات النقلة والسعر</h2>
              <p className="text-xs text-slate-500 sm:text-sm">
                أدخل وزن النقلة وسعر الكيلو والخصم بالطن
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-5">
            {/* Weight & Price Uniformly Aligned Side-by-Side */}
            <div className="grid grid-cols-2 items-stretch gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
              <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-center">
                <label
                  htmlFor="shipment-weight-kg"
                  className="mb-2 flex min-h-[40px] items-center justify-center text-sm font-extrabold leading-snug text-slate-900 sm:text-base"
                >
                  وزن النقلة (كجم)
                </label>
                <input
                  id="shipment-weight-kg"
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0"
                  dir="ltr"
                  placeholder="0"
                  value={freightInputs.shipmentWeightKg}
                  onChange={(e) => updateField('shipmentWeightKg', e.target.value)}
                  className="font-mono-num min-h-[52px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-xl font-extrabold text-[#0F2D4A] placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-center">
                <label
                  htmlFor="freight-price-per-kg"
                  className="mb-2 flex min-h-[40px] items-center justify-center text-sm font-extrabold leading-snug text-slate-900 sm:text-base"
                >
                  سعر الكيلو (جنيه)
                </label>
                <input
                  id="freight-price-per-kg"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  dir="ltr"
                  placeholder="0.00"
                  value={freightInputs.pricePerKg}
                  onChange={(e) => updateField('pricePerKg', e.target.value)}
                  className="font-mono-num min-h-[52px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-xl font-extrabold text-[#0F766E] placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Ton Deduction Input */}
            <div className="rounded-2xl border-2 border-[#0F2D4A]/20 bg-[#E6EDF5] p-4">
              <label
                htmlFor="ton-deduction-kg"
                className="mb-2 block text-center text-base font-extrabold text-[#0F2D4A]"
              >
                خصم كام كيلو في الطن (كجم/طن)
              </label>
              <input
                id="ton-deduction-kg"
                type="number"
                inputMode="decimal"
                step="0.1"
                min="0"
                dir="ltr"
                placeholder="0"
                value={freightInputs.tonDeductionKg}
                onChange={(e) => updateField('tonDeductionKg', e.target.value)}
                className="font-mono-num min-h-[56px] w-full rounded-xl border-2 border-[#0F2D4A]/30 bg-white px-4 py-3 text-center text-2xl font-extrabold text-[#0F2D4A] placeholder:text-slate-400 focus:border-[#0F2D4A] focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/20"
              />
            </div>

            {/* Calculate Result CTA */}
            <button
              type="button"
              onClick={handleCalculateResult}
              className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0F766E] px-6 py-3.5 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-[#0D5E58]"
            >
              <Calculator className="h-5 w-5" />
              <span>احسب النتيجة</span>
            </button>
          </div>
        </section>

        {/* SECTION 2: Freight & Financial Results + Save by Trader Name & Date */}
        <section
          ref={resultsRef}
          className={`rounded-2xl border-2 bg-white p-4 shadow-sm transition-colors sm:p-6 lg:col-span-6 ${
            calculatedFlash ? 'border-[#0F766E]' : 'border-slate-200'
          }`}
        >
          <div className="space-y-4">
            {/* Deducted Weight & Net Weight Uniformly Aligned Side by Side */}
            <div className="grid grid-cols-2 items-stretch gap-3">
              <div className="flex h-full flex-col justify-between rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-center">
                <div className="flex min-h-[36px] items-center justify-center text-xs font-extrabold leading-tight text-amber-900">
                  الكمية المخصومة من الوزنة
                </div>
                <div className="mt-1.5 font-mono-num text-xl font-extrabold text-red-700 sm:text-2xl">
                  {formatNumber(Math.round(freightResults.totalDeductedKg), 0)}
                </div>
                <div className="mt-0.5 text-xs font-bold text-amber-800">كيلو جرام</div>
              </div>

              <div className="flex h-full flex-col justify-between rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3 text-center">
                <div className="flex min-h-[36px] items-center justify-center text-xs font-extrabold leading-tight text-emerald-900">
                  الوزن الصافي بعد الخصم
                </div>
                <div className="mt-1.5 font-mono-num text-xl font-extrabold text-emerald-800 sm:text-2xl">
                  {formatNumber(Math.round(freightResults.netWeightKg), 0)}
                </div>
                <div className="mt-0.5 text-xs font-bold text-emerald-800">كيلو جرام</div>
              </div>
            </div>

            {/* Total Price Before Discount */}
            <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 text-center">
              <div className="text-sm font-extrabold text-slate-600 sm:text-base">
                إجمالي السعر قبل الخصم
              </div>
              <div className="mt-1.5 font-mono-num text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {formatCurrency(freightResults.totalPriceBeforeDiscount)}{' '}
                <span className="text-base font-bold text-slate-500">جنيه</span>
              </div>
            </div>

            {/* Total Price After Discount */}
            <div className="rounded-2xl bg-[#0F766E] p-5 text-center text-white shadow-sm">
              <div className="text-base font-extrabold text-emerald-100">
                إجمالي السعر بعد الخصم
              </div>
              <div className="mt-1.5 font-mono-num text-3xl font-extrabold tracking-tight sm:text-4xl">
                {formatCurrency(freightResults.totalPriceAfterDiscount)}{' '}
                <span className="text-lg font-bold text-emerald-100">جنيه</span>
              </div>
              <div className="mt-2 text-xs font-semibold text-emerald-100 sm:text-sm">
                قيمة الخصم المالي: {formatCurrency(freightResults.discountValueEgp)} جنيه
              </div>
            </div>

            {/* Save Result by Trader Name & Date (Replaced Share Button) */}
            <div className="space-y-3 rounded-2xl border-2 border-[#0F2D4A]/20 bg-slate-50 p-4">
              <div className="text-sm font-extrabold text-[#0F2D4A]">
                حفظ نتيجة النقلة باسم التاجر والتاريخ
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="freight-company-name"
                    className="mb-1 block text-xs font-extrabold text-slate-700"
                  >
                    اسم التاجر لحفظ النتيجة *
                  </label>
                  <input
                    ref={traderNameInputRef}
                    id="freight-company-name"
                    type="text"
                    list="freight-companies-list"
                    value={freightInputs.companyName}
                    onChange={(e) => updateField('companyName', e.target.value)}
                    placeholder="اكتب اسم التاجر..."
                    className="min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none"
                  />
                  <datalist id="freight-companies-list">
                    {knownCompanies.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="freight-record-date"
                    className="mb-1 block text-xs font-extrabold text-slate-700"
                  >
                    التاريخ
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="freight-record-date"
                      type="date"
                      dir="ltr"
                      value={effectiveDate}
                      onChange={(e) => updateField('recordDate', e.target.value)}
                      className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white py-2 pr-9 pl-3 text-center text-sm font-bold text-slate-900 focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F2D4A] px-5 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#091E33] disabled:opacity-50"
              >
                {saveSuccess ? (
                  <>
                    <Check className="h-5 w-5 text-emerald-300" />
                    <span>تم حفظ النتيجة باسم التاجر والتاريخ</span>
                  </>
                ) : (
                  <>
                    <BookmarkCheck className="h-5 w-5" />
                    <span>{saving ? 'جاري الحفظ...' : 'حفظ النتيجة في السجل'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
