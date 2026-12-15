export interface CompanySettings {
  acidAllowance: number; // الافتراضي 3%
  moistureSedimentAllowance: number; // الافتراضي 2%
  discountRatePerTon: number; // ثابت: 10 كيلو/طن (1 كجم لكل 0.1% زيادة)
}

export type AcidityInputMode = 'syringe' | 'percent';

export interface AnalysisInputs {
  companyName: string;
  settings: CompanySettings;
  acidityMode?: AcidityInputMode; // الافتراضي: 'syringe' (بالسرنجة)
  acidityPercent: string; // قراءة الأحماض (بالسرنجة أو %)
  emptyWeight: string; // وزن البيكر فارغ
  fullWeight: string; // وزن البيكر مليان
  afterBoilingWeight: string; // وزن البيكر بعد الغليان
  sedimentWeight: string; // وزن الرواسب في البيكر
  quantityKg: string; // الكمية بالكيلو
  pricePerKg: string; // سعر الكيلو بالجنيه
  recordDate?: string; // تاريخ الحفظ (YYYY-MM-DD)
  notes?: string;
}

export interface FreightInputs {
  companyName: string;
  shipmentWeightKg: string; // وزن النقلة بالكيلو
  pricePerKg: string; // سعر الكيلو بالجنيه
  tonDeductionKg: string; // خصم كام كيلو في الطن
  recordDate?: string; // تاريخ الحفظ (YYYY-MM-DD)
}

export interface FreightResults {
  shipmentWeightKg: number;
  pricePerKg: number;
  tonDeductionKg: number;
  totalDeductedKg: number;
  netWeightKg: number;
  totalPriceBeforeDiscount: number;
  totalPriceAfterDiscount: number;
  discountValueEgp: number;
  isValid: boolean;
}

export interface AnalysisResults {
  sampleWeightBeforeBoiling: number;
  moistureWeight: number;
  sedimentWeight: number;
  moisturePercent: number;
  sedimentPercent: number;
  acidityPercent: number;
  acidExcess: number;
  moistureSedimentTotal: number;
  moistureSedimentExcess: number;
  totalExcess: number;
  discountPerTonKg: number;
  totalDeductedKg: number;
  netQuantityKg: number;
  totalPriceBeforeDiscount: number;
  totalPriceAfterDiscount: number;
  discountValueEgp: number;
  weightWarning: string | null;
  isValid: boolean;
}

export interface OilAnalysisRecord {
  id: string;
  userPhone: string;
  companyName: string;
  createdAt: string;
  settings: CompanySettings;
  acidityPercent: number;
  emptyWeight: number;
  fullWeight: number;
  afterBoilingWeight: number;
  sedimentWeight?: number;
  moisturePercent: number;
  sedimentPercent: number;
  quantityKg: number;
  pricePerKg: number;
  acidExcess: number;
  moistureSedimentExcess: number;
  totalExcess: number;
  discountPerTonKg: number;
  totalDeductedKg: number;
  netQuantityKg: number;
  totalPriceBeforeDiscount: number;
  totalPriceAfterDiscount: number;
}

export type UserAccountStatus = 'trial' | 'active' | 'lifetime' | 'expired' | 'suspended';

export type AdminSubscriptionType = 'trial' | 'active' | 'lifetime';

export interface UserAccount {
  phone: string;
  traderName?: string;
  deviceId: string;
  deviceLabel: string;
  status: UserAccountStatus;
  createdAt: string;
  trialEndsAt: string;
  subscriptionEndsAt?: string;
  isSupervisor?: boolean;
  lastLoginAt: string;
  passwordHash?: string;
}

export type LoginOutcome =
  | { ok: true; user: UserAccount; isNewUser: boolean; passwordVerified?: boolean }
  | { ok: false; reason: 'trial_expired'; user: UserAccount }
  | { ok: false; reason: 'account_suspended'; user: UserAccount }
  | { ok: false; reason: 'device_mismatch'; user: UserAccount; currentDeviceId: string }
  | { ok: false; reason: 'invalid_phone'; message: string }
  | { ok: false; reason: 'invalid_credentials'; message: string }
  | { ok: false; reason: 'account_not_found'; message: string }
  | { ok: false; reason: 'account_exists'; message: string };

export interface SupportMessage {
  id: string;
  userPhone: string;
  deviceId: string;
  message: string;
  reply?: string;
  status: 'open' | 'replied';
  createdAt: string;
  repliedAt?: string;
}

export interface ConnectionConfig {
  mode: 'local' | 'apps_script';
  appsScriptUrl: string;
}
