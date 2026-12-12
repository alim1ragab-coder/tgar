import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookmarkCheck,
  Building2,
  Calculator,
  Calendar,
  Check,
  FlaskConical,
  Home,
  RotateCcw,
  Scale,
  SlidersHorizontal,
} from 'lucide-react';
import { oilLabService } from '../services/apiService';
import { AnalysisInputs, CompanySettings, OilAnalysisRecord } from '../types/oilLab';
import {
  buildRecordFromInputs,
  calculateOilAnalysis,
  DEFAULT_COMPANY_SETTINGS,
  FIXED_DISCOUNT_RATE_PER_TON,
  formatNumber,
  getTodayDateInputValue,
} from '../utils/calculations';

interface AnalysisPageProps {
  userPhone: string;
  inputs: AnalysisInputs;
  onChangeInputs: (updater: AnalysisInputs | ((prev: AnalysisInputs) => AnalysisInputs)) => void;
  onRecordSaved: (record: OilAnalysisRecord) => void;
  onBackHome: () => void;
}

export function AnalysisPage({
  userPhone,
  inputs,
  onChangeInputs,
  onRecordSaved,
  onBackHome,
}: AnalysisPageProps) {
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [calculatedFlash, setCalculatedFlash] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const resultsRef = useRef<HTMLElement | null>(null);
  const saveNameInputRef = useRef<HTMLInputElement | null>(null);

  const savedProfiles = useMemo(() => oilLabService.getCompanyProfiles(), [savedNotice]);
  const knownCompanies = useMemo(() => Object.keys(savedProfiles), [savedProfiles]);

  const results = useMemo(() => calculateOilAnalysis(inputs), [inputs]);
  const effectiveDate = inputs.recordDate || getTodayDateInputValue();

  const updateField = <K extends keyof AnalysisInputs>(key: K, value: AnalysisInputs[K]) => {
    setValidationError(null);
    setSaveError(null);
    setSavedNotice(false);
    onChangeInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handleCompanyChange = (name: string) => {
    setValidationError(null);
    setSaveError(null);
    setSavedNotice(false);
    const matchedProfile = savedProfiles[name.trim()];
    onChangeInputs((prev) => ({
      ...prev,
      companyName: name,
      settings: matchedProfile
        ? {
            acidAllowance: matchedProfile.acidAllowance,
            moistureSedimentAllowance: matchedProfile.moistureSedimentAllowance,
            discountRatePerTon: FIXED_DISCOUNT_RATE_PER_TON,
          }
        : prev.settings,
    }));
  };

  const updateSetting = (key: 'acidAllowance' | 'moistureSedimentAllowance', rawValue: string) => {
    setSavedNotice(false);
    const parsed = Number.parseFloat(rawValue);
    onChangeInputs((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        discountRatePerTon: FIXED_DISCOUNT_RATE_PER_TON,
        [key]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
      } satisfies CompanySettings,
    }));
  };

  const handleResetSettings = () => {
    setSavedNotice(false);
    onChangeInputs((prev) => ({
      ...prev,
      settings: { ...DEFAULT_COMPANY_SETTINGS },
    }));
  };

  const handleClearSample = () => {
    setValidationError(null);
    setSaveError(null);
    setSavedNotice(false);
    onChangeInputs((prev) => ({
      ...prev,
      acidityPercent: '',
      emptyWeight: '',
      fullWeight: '',
      afterBoilingWeight: '',
      sedimentWeight: '',
    }));
  };

  const handleCalculate = () => {
    if (results.weightWarning) {
      setValidationError(results.weightWarning);
      return;
    }

    setValidationError(null);
    setCalculatedFlash(true);
    setTimeout(() => setCalculatedFlash(false), 650);

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSaveResult = async () => {
    if (results.weightWarning) {
      setSaveError(results.weightWarning);
      return;
    }

    const traderName = inputs.companyName.trim();
    if (!traderName) {
      setSaveError('من فضلك اكتب اسم التاجر لحفظ النتيجة باسمه في السجل.');
      saveNameInputRef.current?.focus();
      return;
    }

    setSaveError(null);
    setSaving(true);
    try {
      const normalizedInputs: AnalysisInputs = {
        ...inputs,
        companyName: traderName,
        recordDate: effectiveDate,
      };
      const record = buildRecordFromInputs(userPhone, normalizedInputs, results);
      await oilLabService.saveAnalysis(record);
      onRecordSaved(record);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Back to Home Bar + Active Tab Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#0F2D4A]/20 bg-[#0F2D4A] p-4 text-white shadow-sm sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white">
            <FlaskConical className="h-7 w-7" />
          </div>
          <div>
            <div className="text-xs font-semibold text-sky-200">قسم التحليل المعملي</div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              تحليل العينة وحساب خصم الطن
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
        {/* Left / Top Input Sections */}
        <div className="space-y-6 lg:col-span-7">
          {/* SECTION 1: Trader / Company Name & Allowances */}
          <section className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F2D4A]/10 text-[#0F2D4A]">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">بيانات التاجر ونسب السماح</h2>
                  <p className="text-xs text-slate-500 sm:text-sm">
                    حدد اسم التاجر ونسب السماح الخاصة قبل الحساب
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleResetSettings}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4 text-[#0F2D4A]" />
                <span>الافتراضي (3% · 2%)</span>
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Trader / Company Name */}
              <div>
                <label
                  htmlFor="company-name"
                  className="mb-2 block text-base font-extrabold text-slate-900"
                >
                  اسم التاجر / الشركة
                </label>
                <input
                  id="company-name"
                  type="text"
                  list="known-companies-list"
                  value={inputs.companyName}
                  onChange={(e) => handleCompanyChange(e.target.value)}
                  placeholder="اكتب اسم التاجر أو الشركة هنا..."
                  className="min-h-[50px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/20"
                />
                <datalist id="known-companies-list">
                  {knownCompanies.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              {/* Uniformly Aligned 2-Column Allowances */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 sm:p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#0F2D4A]">
                  <SlidersHorizontal className="h-4 w-4" />
                  <span>نسب السماح</span>
                </div>

                <div className="grid grid-cols-2 items-stretch gap-3">
                  <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-center">
                    <label
                      htmlFor="acid-allowance"
                      className="mb-2 flex min-h-[40px] items-center justify-center text-xs font-extrabold leading-snug text-slate-800 sm:text-sm"
                    >
                      سماح الأحماض (%)
                    </label>
                    <input
                      id="acid-allowance"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      dir="ltr"
                      value={inputs.settings.acidAllowance}
                      onChange={(e) => updateSetting('acidAllowance', e.target.value)}
                      className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-center text-lg font-extrabold text-[#0F2D4A] focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                    />
                  </div>

                  <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 text-center">
                    <label
                      htmlFor="moisture-allowance"
                      className="mb-2 flex min-h-[40px] items-center justify-center text-xs font-extrabold leading-snug text-slate-800 sm:text-sm"
                    >
                      سماح المياه والرواسب (%)
                    </label>
                    <input
                      id="moisture-allowance"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      dir="ltr"
                      value={inputs.settings.moistureSedimentAllowance}
                      onChange={(e) => updateSetting('moistureSedimentAllowance', e.target.value)}
                      className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-3 py-2 text-center text-lg font-extrabold text-[#0F2D4A] focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <p className="mt-3 text-center text-xs font-semibold text-[#0F766E] sm:text-sm">
                  الخصم التلقائي الثابت: 1 كجم/طن عن كل 0.1% زيادة فوق نسبة السماح
                </p>
              </div>
            </div>
          </section>

          {/* SECTION 2: Acidity % & Uniformly Aligned 2x2 Beaker Weights */}
          <section className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/12 text-[#0F766E]">
                  <Scale className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">الأحماض وأوزان البيكر</h2>
                  <p className="text-xs text-slate-500 sm:text-sm">
                    أدخل نسبة الأحماض وأوزان البيكر لحساب المياه والرواسب
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClearSample}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:bg-slate-100"
              >
                تفريغ القراءات
              </button>
            </div>

            {/* Acidity % */}
            <div className="mt-5">
              <label
                htmlFor="acidity-percent"
                className="mb-2 block text-base font-extrabold text-slate-900"
              >
                نسبة الأحماض (%) <span className="text-red-600">*</span>
              </label>
              <input
                id="acidity-percent"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                dir="ltr"
                placeholder="مثال: 3.5"
                value={inputs.acidityPercent}
                onChange={(e) => updateField('acidityPercent', e.target.value)}
                className="font-mono-num min-h-[54px] w-full rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 py-3 text-center text-xl font-extrabold text-[#0F2D4A] placeholder:text-slate-400 focus:border-[#0F2D4A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/20"
              />
            </div>

            {/* Strictly Uniform 2x2 Side-by-Side Beaker Weights */}
            <div className="mt-5 rounded-2xl border border-slate-200 bg-[#E6EDF5] p-3 sm:p-4">
              <div className="mb-3 text-center text-sm font-extrabold text-[#0F2D4A]">
                قراءات أوزان البيكر
              </div>
              <div className="grid grid-cols-2 items-stretch gap-3">
                {/* Empty Beaker */}
                <div className="flex h-full flex-col justify-between rounded-xl border-2 border-slate-200 bg-white p-3 text-center shadow-2xs">
                  <label
                    htmlFor="empty-weight"
                    className="mb-2 flex min-h-[44px] items-center justify-center text-sm font-extrabold leading-snug text-slate-900 sm:text-base"
                  >
                    وزن البيكر فارغ
                  </label>
                  <input
                    id="empty-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    placeholder="0"
                    value={inputs.emptyWeight}
                    onChange={(e) => updateField('emptyWeight', e.target.value)}
                    className="font-mono-num min-h-[50px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-lg font-extrabold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Full Beaker */}
                <div className="flex h-full flex-col justify-between rounded-xl border-2 border-slate-200 bg-white p-3 text-center shadow-2xs">
                  <label
                    htmlFor="full-weight"
                    className="mb-2 flex min-h-[44px] items-center justify-center text-sm font-extrabold leading-snug text-slate-900 sm:text-base"
                  >
                    وزن البيكر مليان
                  </label>
                  <input
                    id="full-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    placeholder="0"
                    value={inputs.fullWeight}
                    onChange={(e) => updateField('fullWeight', e.target.value)}
                    className="font-mono-num min-h-[50px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-lg font-extrabold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* After Boiling */}
                <div className="flex h-full flex-col justify-between rounded-xl border-2 border-slate-200 bg-white p-3 text-center shadow-2xs">
                  <label
                    htmlFor="after-boiling-weight"
                    className="mb-2 flex min-h-[44px] items-center justify-center text-sm font-extrabold leading-snug text-slate-900 sm:text-base"
                  >
                    وزن بعد الغليان
                  </label>
                  <input
                    id="after-boiling-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    placeholder="0"
                    value={inputs.afterBoilingWeight}
                    onChange={(e) => updateField('afterBoilingWeight', e.target.value)}
                    className="font-mono-num min-h-[50px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-lg font-extrabold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                  />
                </div>

                {/* Sediment Weight in Beaker */}
                <div className="flex h-full flex-col justify-between rounded-xl border-2 border-slate-200 bg-white p-3 text-center shadow-2xs">
                  <label
                    htmlFor="sediment-weight"
                    className="mb-2 flex min-h-[44px] items-center justify-center text-sm font-extrabold leading-snug text-slate-900 sm:text-base"
                  >
                    وزن الرواسب في البيكر
                  </label>
                  <input
                    id="sediment-weight"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    dir="ltr"
                    placeholder="0"
                    value={inputs.sedimentWeight}
                    onChange={(e) => updateField('sedimentWeight', e.target.value)}
                    className="font-mono-num min-h-[50px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-2 py-2.5 text-center text-lg font-extrabold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {results.weightWarning && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950">
                <AlertCircle className="h-5 w-5 shrink-0 text-amber-700" />
                <span>{results.weightWarning}</span>
              </div>
            )}

            {/* Calculate CTA */}
            <div className="mt-5">
              <button
                type="button"
                onClick={handleCalculate}
                className="flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0F2D4A] px-6 py-3.5 text-base font-extrabold text-white shadow-sm transition-colors hover:bg-[#091E33]"
              >
                <Calculator className="h-5 w-5" />
                <span>احسب النتيجة</span>
              </button>
            </div>
          </section>
        </div>

        {/* SECTION 3: Sample Results (Removed "ملخص الفحص الفوري" and "نتائج العينة والخصم بالطن") */}
        <aside
          ref={resultsRef}
          className={`overflow-hidden rounded-2xl border-2 bg-white shadow-sm transition-colors lg:sticky lg:top-16 lg:col-span-5 ${
            calculatedFlash ? 'border-[#0F766E]' : 'border-slate-200'
          }`}
        >
          <div className="space-y-5 p-4 sm:p-6">
            {/* 3 Uniformly Aligned Percentage Result Cards */}
            <div className="rounded-2xl border border-slate-200 bg-[#E6EDF5] p-3">
              <div className="grid grid-cols-3 items-stretch gap-2.5 text-center">
                <div className="flex h-full flex-col items-center justify-between rounded-xl border border-slate-200 bg-white px-2 py-3.5">
                  <div className="flex min-h-[38px] items-center justify-center text-xs font-extrabold leading-tight text-slate-700 sm:text-sm">
                    نسبة المياه
                  </div>
                  <div
                    dir="ltr"
                    className="mt-1.5 font-mono-num text-lg font-extrabold text-[#0F2D4A] sm:text-xl"
                  >
                    {formatNumber(results.moisturePercent, 2)}%
                  </div>
                </div>

                <div className="flex h-full flex-col items-center justify-between rounded-xl border border-slate-200 bg-white px-2 py-3.5">
                  <div className="flex min-h-[38px] items-center justify-center text-xs font-extrabold leading-tight text-slate-700 sm:text-sm">
                    نسبة الرواسب
                  </div>
                  <div
                    dir="ltr"
                    className="mt-1.5 font-mono-num text-lg font-extrabold text-[#0F2D4A] sm:text-xl"
                  >
                    {formatNumber(results.sedimentPercent, 2)}%
                  </div>
                </div>

                <div className="flex h-full flex-col items-center justify-between rounded-xl border border-slate-200 bg-white px-2 py-3.5">
                  <div className="flex min-h-[38px] items-center justify-center text-xs font-extrabold leading-tight text-slate-700 sm:text-sm">
                    نسبة الأحماض
                  </div>
                  <div
                    dir="ltr"
                    className="mt-1.5 font-mono-num text-lg font-extrabold text-[#0F2D4A] sm:text-xl"
                  >
                    {formatNumber(results.acidityPercent, 2)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Compact Highlighted Ton Deduction Card (Integer kg only) */}
            <div className="mx-auto max-w-xs rounded-xl bg-[#0F2D4A] px-4 py-3 text-center text-white shadow-sm">
              <div className="text-xs font-bold text-sky-200 sm:text-sm">
                الخصم بالطن (كجم / طن)
              </div>
              <div dir="ltr" className="mt-1 font-mono-num text-2xl font-extrabold tracking-tight">
                {formatNumber(Math.round(results.discountPerTonKg), 0)}{' '}
                <span className="text-sm font-bold text-sky-200">كجم</span>
              </div>
              <div className="mt-1 text-[11px] font-medium text-slate-300">
                1 كجم/طن لكل 0.1% زيادة فوق السماح
              </div>
            </div>

            {/* Excess Breakdown */}
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm">
              <div className="flex items-center justify-between py-3">
                <span className="font-medium text-slate-600">زيادة الأحماض فوق السماح</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatNumber(results.acidExcess, 2)} %
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="font-medium text-slate-600">زيادة المياه والرواسب</span>
                <span className="font-mono-num font-bold text-slate-900">
                  {formatNumber(results.moistureSedimentExcess, 2)} %
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="font-extrabold text-[#0F2D4A]">إجمالي النسب الزائدة</span>
                <span className="font-mono-num text-base font-extrabold text-[#0F2D4A]">
                  {formatNumber(results.totalExcess, 2)} %
                </span>
              </div>
            </div>

            {validationError && (
              <div className="flex items-start gap-2 rounded-xl border-2 border-red-200 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Save Result by Trader Name & Date (Replaced Share Button) */}
            <div className="space-y-3 rounded-2xl border-2 border-[#0F766E]/25 bg-emerald-50/40 p-4">
              <div className="text-sm font-extrabold text-[#0F2D4A]">
                حفظ النتيجة باسم التاجر والتاريخ
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="save-sample-trader-name"
                    className="mb-1 block text-xs font-extrabold text-slate-700"
                  >
                    اسم التاجر لحفظ النتيجة *
                  </label>
                  <input
                    ref={saveNameInputRef}
                    id="save-sample-trader-name"
                    type="text"
                    list="known-companies-list"
                    value={inputs.companyName}
                    onChange={(e) => handleCompanyChange(e.target.value)}
                    placeholder="اكتب اسم التاجر..."
                    className="min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 placeholder:text-slate-400 focus:border-[#0F766E] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="save-sample-date"
                    className="mb-1 block text-xs font-extrabold text-slate-700"
                  >
                    التاريخ
                  </label>
                  <div className="relative">
                    <Calendar className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="save-sample-date"
                      type="date"
                      dir="ltr"
                      value={effectiveDate}
                      onChange={(e) => updateField('recordDate', e.target.value)}
                      className="font-mono-num min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white py-2 pr-9 pl-3 text-center text-sm font-bold text-slate-900 focus:border-[#0F766E] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {saveError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleSaveResult}
                disabled={saving}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-base font-extrabold text-white shadow-xs transition-colors hover:bg-[#0D5E58] disabled:opacity-60"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-5 w-5 text-emerald-200" />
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
        </aside>
      </div>
    </div>
  );
}
