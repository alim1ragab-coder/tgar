import {
  AnalysisInputs,
  AnalysisResults,
  CompanySettings,
  FreightInputs,
  FreightResults,
  OilAnalysisRecord,
} from '../types/oilLab';

// قاعدة ثابتة: لكل 0.1% زيادة فوق نسبة السماح يخصم 1 كجم في الطن (أي 10 كجم لكل 1%)
export const FIXED_DISCOUNT_RATE_PER_TON = 10;

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  acidAllowance: 3,
  moistureSedimentAllowance: 2,
  discountRatePerTon: FIXED_DISCOUNT_RATE_PER_TON,
};

export function normalizeArabicDigits(input: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternArabic = '۰۱۲۳۴۵۶۷۸۹';
  return input
    .replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String(easternArabic.indexOf(d)));
}

export function normalizePhoneNumber(phone: string): string {
  const digits = normalizeArabicDigits(String(phone || '')).replace(/[^\d+]/g, '').trim();
  const withoutCountry = digits.replace(/^\+?20(?=1[0125]\d{8}$)/, '0');
  if (/^1[0125]\d{8}$/.test(withoutCountry)) {
    return `0${withoutCountry}`;
  }
  return withoutCountry.replace(/^\+/, '');
}

export function parseNum(value: string | number): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  const normalized = normalizeArabicDigits(value).replace(/,/g, '.').trim();
  if (!normalized) return 0;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function calculateOilAnalysis(inputs: AnalysisInputs): AnalysisResults {
  const rawAcidityInput = Math.max(0, parseNum(inputs.acidityPercent));
  const acidityMode = inputs.acidityMode ?? 'syringe';
  const acidityPercent = acidityMode === 'syringe' ? rawAcidityInput / 2 : rawAcidityInput;
  const emptyWeight = Math.max(0, parseNum(inputs.emptyWeight));
  const fullWeight = Math.max(0, parseNum(inputs.fullWeight));
  const afterBoilingWeight = Math.max(0, parseNum(inputs.afterBoilingWeight));
  const rawSedimentWithBeaker = Math.max(0, parseNum(inputs.sedimentWeight));
  const quantityKg = Math.max(0, parseNum(inputs.quantityKg));
  const pricePerKg = Math.max(0, parseNum(inputs.pricePerKg));

  const acidAllowance = Math.max(0, inputs.settings.acidAllowance);
  const moistureSedimentAllowance = Math.max(0, inputs.settings.moistureSedimentAllowance);

  let weightWarning: string | null = null;
  let sampleWeightBeforeBoiling = 0;
  let moistureWeight = 0;
  let sedimentWeight = 0;
  let moisturePercent = 0;
  let sedimentPercent = 0;

  const hasWeightEntries =
    inputs.emptyWeight.trim() !== '' ||
    inputs.fullWeight.trim() !== '' ||
    inputs.afterBoilingWeight.trim() !== '' ||
    inputs.sedimentWeight.trim() !== '';

  if (hasWeightEntries) {
    const hasEmpty = inputs.emptyWeight.trim() !== '';
    const hasFull = inputs.fullWeight.trim() !== '';
    const hasAfterBoiling = inputs.afterBoilingWeight.trim() !== '';
    const hasSediment = inputs.sedimentWeight.trim() !== '';

    if (hasEmpty && hasFull && fullWeight <= emptyWeight) {
      weightWarning =
        'خطأ في التحليل: وزن البيكر مليان يجب أن يكون أكبر من وزن البيكر فارغ، راجع الأرقام تاني.';
    } else if (hasAfterBoiling && hasFull && afterBoilingWeight > fullWeight) {
      weightWarning =
        'خطأ في التحليل: الوزن بعد الغليان أعلى من وزن البيكر مليان، راجع الأرقام تاني.';
    } else if (hasAfterBoiling && hasEmpty && afterBoilingWeight < emptyWeight) {
      weightWarning =
        'خطأ في التحليل: الوزن بعد الغليان أقل من وزن البيكر فارغ، راجع الأرقام تاني.';
    } else if (hasSediment && hasEmpty && rawSedimentWithBeaker < emptyWeight) {
      weightWarning =
        'خطأ في التحليل: وزن الرواسب أقل من وزن البيكر فاضي، راجع الأرقام تاني.';
    } else if ((hasAfterBoiling || hasSediment) && (!hasEmpty || !hasFull)) {
      weightWarning =
        'خطأ في التحليل: أدخل وزن البيكر فارغ ووزن البيكر مليان أولاً، راجع الأرقام تاني.';
    } else if (hasEmpty && hasFull && fullWeight > emptyWeight) {
      sampleWeightBeforeBoiling = fullWeight - emptyWeight;

      if (hasAfterBoiling) {
        moistureWeight = Math.max(0, fullWeight - afterBoilingWeight);
        moisturePercent = Math.min(
          100,
          Math.max(0, (moistureWeight / sampleWeightBeforeBoiling) * 100)
        );
      }

      if (hasSediment) {
        // خانة وزن الرواسب يُكتب فيها وزن البيكر + الرواسب معاً، لذلك نطرح وزن البيكر فارغ أولاً
        sedimentWeight = Math.max(0, rawSedimentWithBeaker - emptyWeight);
        sedimentPercent = Math.min(
          100,
          Math.max(0, (sedimentWeight / sampleWeightBeforeBoiling) * 100)
        );
      }
    }
  }

  const acidExcess = Math.max(0, acidityPercent - acidAllowance);
  const moistureSedimentTotal = moisturePercent + sedimentPercent;
  const moistureSedimentExcess = Math.max(0, moistureSedimentTotal - moistureSedimentAllowance);
  const totalExcess = acidExcess + moistureSedimentExcess;

  // لكل 0.1% زيادة يخصم 1 كيلو في الطن
  const discountPerTonKg = totalExcess * FIXED_DISCOUNT_RATE_PER_TON;
  const totalDeductedKg = (quantityKg / 1000) * discountPerTonKg;
  const netQuantityKg = Math.max(0, quantityKg - totalDeductedKg);

  const totalPriceBeforeDiscount = quantityKg * pricePerKg;
  const totalPriceAfterDiscount = netQuantityKg * pricePerKg;
  const discountValueEgp = Math.max(0, totalPriceBeforeDiscount - totalPriceAfterDiscount);

  const isValid =
    inputs.companyName.trim().length > 0 &&
    quantityKg > 0 &&
    pricePerKg >= 0 &&
    weightWarning === null;

  return {
    sampleWeightBeforeBoiling,
    moistureWeight,
    sedimentWeight,
    moisturePercent,
    sedimentPercent,
    acidityPercent,
    acidExcess,
    moistureSedimentTotal,
    moistureSedimentExcess,
    totalExcess,
    discountPerTonKg,
    totalDeductedKg,
    netQuantityKg,
    totalPriceBeforeDiscount,
    totalPriceAfterDiscount,
    discountValueEgp,
    weightWarning,
    isValid,
  };
}

export function calculateFreightPrice(inputs: FreightInputs): FreightResults {
  const shipmentWeightKg = Math.max(0, parseNum(inputs.shipmentWeightKg));
  const pricePerKg = Math.max(0, parseNum(inputs.pricePerKg));
  const tonDeductionKg = Math.max(0, parseNum(inputs.tonDeductionKg));

  const totalDeductedKg = (shipmentWeightKg / 1000) * tonDeductionKg;
  const netWeightKg = Math.max(0, shipmentWeightKg - totalDeductedKg);

  const totalPriceBeforeDiscount = shipmentWeightKg * pricePerKg;
  const totalPriceAfterDiscount = netWeightKg * pricePerKg;
  const discountValueEgp = Math.max(0, totalPriceBeforeDiscount - totalPriceAfterDiscount);

  return {
    shipmentWeightKg,
    pricePerKg,
    tonDeductionKg,
    totalDeductedKg,
    netWeightKg,
    totalPriceBeforeDiscount,
    totalPriceAfterDiscount,
    discountValueEgp,
    isValid: shipmentWeightKg > 0,
  };
}

export function formatNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '0';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return '0.00';
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function getTodayDateInputValue(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildRecordTimestampFromDate(dateStr?: string): string {
  const clean = (dateStr || '').trim();
  const today = getTodayDateInputValue();
  if (!clean || clean === today) {
    return new Date().toISOString();
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (!match) {
    return new Date().toISOString();
  }
  const now = new Date();
  const constructed = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    now.getHours(),
    now.getMinutes(),
    now.getSeconds()
  );
  return Number.isNaN(constructed.getTime()) ? new Date().toISOString() : constructed.toISOString();
}

export function formatArabicDate(isoString: string): string {
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return isoString;
  }
}

export function buildShareReportText(record: {
  companyName: string;
  createdAt?: string;
  settings: CompanySettings;
  acidityPercent: number;
  moisturePercent: number;
  sedimentPercent: number;
  acidExcess: number;
  moistureSedimentExcess: number;
  totalExcess: number;
  discountPerTonKg: number;
  quantityKg: number;
  totalDeductedKg: number;
  netQuantityKg: number;
  pricePerKg: number;
  totalPriceBeforeDiscount: number;
  totalPriceAfterDiscount: number;
}): string {
  const dateLine = record.createdAt ? `التاريخ: ${formatArabicDate(record.createdAt)}` : null;
  return [
    `إدارة حسابات التجار — تقرير تحليل وحساب النقلة`,
    `الشركة: ${record.companyName}`,
    dateLine,
    `--- نسب السماح والخصم التلقائي ---`,
    `سماح الأحماض: ${formatNumber(record.settings.acidAllowance)}%`,
    `سماح المياه والرواسب: ${formatNumber(record.settings.moistureSedimentAllowance)}%`,
    `قاعدة الخصم: 1 كجم/طن لكل 0.1% زيادة`,
    `--- نتائج تحليل العينة ---`,
    `الأحماض: ${formatNumber(record.acidityPercent)}% (الزيادة: ${formatNumber(record.acidExcess)}%)`,
    `المياه: ${formatNumber(record.moisturePercent)}% | الرواسب: ${formatNumber(record.sedimentPercent)}% (الزيادة: ${formatNumber(record.moistureSedimentExcess)}%)`,
    `إجمالي الزيادة: ${formatNumber(record.totalExcess)}%`,
    `الخصم بالطن: ${formatNumber(record.discountPerTonKg)} كجم/طن`,
    `--- وزن النقلة والحساب المالي ---`,
    `وزن النقلة قبل الخصم: ${formatNumber(record.quantityKg)} كجم`,
    `الكمية المخصومة: ${formatNumber(record.totalDeductedKg)} كجم`,
    `الوزن الصافي بعد الخصم: ${formatNumber(record.netQuantityKg)} كجم`,
    `سعر الكيلو: ${formatCurrency(record.pricePerKg)} ج.م`,
    `الإجمالي قبل الخصم: ${formatCurrency(record.totalPriceBeforeDiscount)} ج.م`,
    `الإجمالي الصافي بعد الخصم: ${formatCurrency(record.totalPriceAfterDiscount)} ج.م`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildFreightShareReportText(params: {
  companyName: string;
  shipmentWeightKg: number;
  pricePerKg: number;
  tonDeductionKg: number;
  totalDeductedKg: number;
  netWeightKg: number;
  totalPriceBeforeDiscount: number;
  totalPriceAfterDiscount: number;
}): string {
  return [
    `إدارة حسابات التجار — حساب النقلة والسعر`,
    params.companyName.trim() ? `الشركة / التاجر: ${params.companyName.trim()}` : null,
    `التاريخ: ${formatArabicDate(new Date().toISOString())}`,
    `--- تفاصيل النقلة ---`,
    `وزن النقلة: ${formatNumber(params.shipmentWeightKg)} كجم`,
    `الخصم بالطن: ${formatNumber(params.tonDeductionKg)} كجم/طن`,
    `الكمية المخصومة من الوزنة: ${formatNumber(params.totalDeductedKg)} كجم`,
    `الوزن الصافي بعد الخصم: ${formatNumber(params.netWeightKg)} كجم`,
    `سعر الكيلو: ${formatCurrency(params.pricePerKg)} ج.م`,
    `إجمالي السعر قبل الخصم: ${formatCurrency(params.totalPriceBeforeDiscount)} ج.م`,
    `إجمالي السعر بعد الخصم: ${formatCurrency(params.totalPriceAfterDiscount)} ج.م`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildRecordFromInputs(
  userPhone: string,
  inputs: AnalysisInputs,
  results: AnalysisResults
): OilAnalysisRecord {
  return {
    id: `ANL-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    userPhone,
    companyName: inputs.companyName.trim(),
    createdAt: buildRecordTimestampFromDate(inputs.recordDate),
    settings: { ...inputs.settings },
    acidityPercent: results.acidityPercent,
    emptyWeight: parseNum(inputs.emptyWeight),
    fullWeight: parseNum(inputs.fullWeight),
    afterBoilingWeight: parseNum(inputs.afterBoilingWeight),
    sedimentWeight: parseNum(inputs.sedimentWeight),
    moisturePercent: results.moisturePercent,
    sedimentPercent: results.sedimentPercent,
    quantityKg: parseNum(inputs.quantityKg),
    pricePerKg: parseNum(inputs.pricePerKg),
    acidExcess: results.acidExcess,
    moistureSedimentExcess: results.moistureSedimentExcess,
    totalExcess: results.totalExcess,
    discountPerTonKg: results.discountPerTonKg,
    totalDeductedKg: results.totalDeductedKg,
    netQuantityKg: results.netQuantityKg,
    totalPriceBeforeDiscount: results.totalPriceBeforeDiscount,
    totalPriceAfterDiscount: results.totalPriceAfterDiscount,
  };
}
