import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  Headset,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from 'lucide-react';
import { oilLabService } from '../services/apiService';
import { LoginOutcome } from '../types/oilLab';
import { copyTextReliably, trackActivity } from '../utils/activityBus';
import { getDeviceLabel } from '../utils/device';

const HERO_BANNER_SRC = '/src/assets/images/oil_lab_hero_banner_1797021328706.jpg';
const BRAND_EMBLEM_SRC = '/src/assets/images/oil_brand_emblem_1797021329892.jpg';

interface AuthGateProps {
  deviceId: string;
  blockedOutcome: Exclude<LoginOutcome, { ok: true }> | null;
  onLoginSuccess: (outcome: Extract<LoginOutcome, { ok: true }>) => void;
  onBlocked: (outcome: Exclude<LoginOutcome, { ok: true }>) => void;
  onResetToLogin: () => void;
  onOpenSupport: (prefillMessage?: string, phoneOverride?: string) => void;
}

export function AuthGate({
  deviceId,
  blockedOutcome,
  onLoginSuccess,
  onBlocked,
  onResetToLogin,
  onOpenSupport,
}: AuthGateProps) {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    blockedOutcome?.reason === 'account_not_found' ? blockedOutcome.message : null
  );
  const [isUnregisteredError, setIsUnregisteredError] = useState(
    blockedOutcome?.reason === 'account_not_found'
  );
  const [copiedId, setCopiedId] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [emblemImgFailed, setEmblemImgFailed] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsUnregisteredError(false);

    if (password.trim().length < 4) {
      setErrorMsg('الرقم السري يجب أن يتكون من 4 أرقام أو أحرف على الأقل.');
      return;
    }

    setLoading(true);
    try {
      const outcome = await oilLabService.loginWithPhone(
        phone,
        password,
        deviceId,
        getDeviceLabel()
      );

      if (outcome.ok) {
        onLoginSuccess(outcome);
      } else if (outcome.reason === 'account_not_found') {
        setErrorMsg(outcome.message);
        setIsUnregisteredError(true);
      } else if (
        outcome.reason === 'invalid_phone' ||
        outcome.reason === 'invalid_credentials'
      ) {
        setErrorMsg(outcome.message);
      } else {
        onBlocked(outcome);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCopyDeviceId = async () => {
    const ok = await copyTextReliably(deviceId);
    if (ok) {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleRefreshActivation = async () => {
    if (!blockedOutcome || !('user' in blockedOutcome)) return;
    setLoading(true);
    try {
      const outcome = await trackActivity('جاري التحقق من تفعيل الحساب...', () =>
        oilLabService.checkAccountStatus(blockedOutcome.user.phone, deviceId)
      );
      if (outcome.ok) {
        onLoginSuccess(outcome);
      } else if ('user' in outcome) {
        onBlocked(outcome);
      }
    } finally {
      setLoading(false);
    }
  };

  // تحديث تلقائي لحالة الحساب أثناء الانتظار على شاشة الإيقاف أو انتهاء المدة دون الحاجة لتحديث الصفحة
  const blockedPhone =
    blockedOutcome && 'user' in blockedOutcome ? blockedOutcome.user.phone : null;
  const blockedReason = blockedOutcome?.reason;

  useEffect(() => {
    if (
      !blockedPhone ||
      (blockedReason !== 'device_mismatch' &&
        blockedReason !== 'trial_expired' &&
        blockedReason !== 'account_suspended')
    ) {
      return;
    }

    const silentCheck = async () => {
      try {
        const outcome = await oilLabService.checkAccountStatus(blockedPhone, deviceId);
        if (outcome.ok) {
          onLoginSuccess(outcome);
        } else if (outcome.reason !== blockedReason) {
          onBlocked(outcome);
        }
      } catch {
        // Ignore transient offline errors
      }
    };

    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        void silentCheck();
      }
    };

    window.addEventListener('focus', silentCheck);
    document.addEventListener('visibilitychange', handleVis);
    const timer = window.setInterval(silentCheck, 6_000);

    return () => {
      window.removeEventListener('focus', silentCheck);
      document.removeEventListener('visibilitychange', handleVis);
      window.clearInterval(timer);
    };
  }, [blockedPhone, blockedReason, deviceId, onLoginSuccess, onBlocked]);

  // Blocked states: Trial Expired, Suspended, OR Device Mismatch
  if (
    blockedOutcome &&
    (blockedOutcome.reason === 'device_mismatch' ||
      blockedOutcome.reason === 'trial_expired' ||
      blockedOutcome.reason === 'account_suspended')
  ) {
    const isDeviceMismatch = blockedOutcome.reason === 'device_mismatch';
    const isSuspended = blockedOutcome.reason === 'account_suspended';
    const targetPhone = blockedOutcome.user.phone;

    return (
      <div className="min-h-screen bg-[#EEF2F6] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-xl">
          <div className="mb-6 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {!emblemImgFailed ? (
                <img
                  src={BRAND_EMBLEM_SRC}
                  alt="شعار إدارة حسابات التجار"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemImgFailed(true)}
                  className="h-10 w-10 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F2D4A] text-white">
                  <Droplets className="h-5 w-5" />
                </div>
              )}
              <span className="text-lg font-extrabold text-[#0F2D4A]">إدارة حسابات التجار</span>
            </div>
            <button
              type="button"
              onClick={() => onOpenSupport('', targetPhone)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-bold text-white hover:bg-[#0D5E58]"
            >
              <Headset className="h-4 w-4" />
              <span>الدعم الفني</span>
            </button>
          </div>

          <div className="rounded-2xl border-2 border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
                  isDeviceMismatch || isSuspended
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-slate-200 bg-[#E6EDF5] text-[#0F2D4A]'
                }`}
              >
                {isDeviceMismatch || isSuspended ? (
                  <ShieldAlert className="h-6 w-6" />
                ) : (
                  <Lock className="h-6 w-6" />
                )}
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900">
                  {isDeviceMismatch
                    ? 'هذا الرقم مرتبط بجهاز آخر'
                    : isSuspended
                    ? 'تم إيقاف الحساب من قِبل الإدارة'
                    : 'انتهت فترة التجربة المجانية'}
                </h1>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {isDeviceMismatch
                    ? 'لأمان الحساب ومنع تعدد الأجهزة، لا يمكن تسجيل الدخول بنفس رقم التليفون من جهاز مختلف إلا بعد موافقة الدعم الفني.'
                    : isSuspended
                    ? 'تم إيقاف هذا الحساب مؤقتاً من قِبل المشرف. لإعادة التفعيل أو الاستفسار يرجى إرسال رسالة عبر الدعم الفني.'
                    : 'انتهت مدة التجربة أو الاشتراك لحسابك. لتفعيل الحساب واستمرار العمل، يرجى إرسال طلب تفعيل عبر نافذة الدعم الفني.'}
                </p>
              </div>
            </div>

            <div className="mt-6 space-y-3 border-y-2 border-slate-100 py-5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">رقم التليفون المسجل</span>
                <span className="font-mono-num font-bold text-slate-900">{targetPhone}</span>
              </div>
              {isDeviceMismatch && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">معرّف الجهاز المرتبط بالحساب</span>
                  <span className="font-mono-num text-xs font-semibold text-slate-700">
                    {blockedOutcome.user.deviceId}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600">معرّف هذا الجهاز</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-bold text-slate-900">
                    {deviceId}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyDeviceId}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedId ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedId ? 'تم' : 'نسخ'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="text-sm font-bold text-slate-900">
                {isDeviceMismatch
                  ? 'طلب فك ربط الجهاز'
                  : isSuspended
                  ? 'التواصل مع الإدارة لإعادة التفعيل'
                  : 'طلب تفعيل الحساب'}
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                تواصل مباشرة عبر أيقونة الدعم الفني لإرسال طلبك ومتابعة الرد فورياً من داخل التطبيق.
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenSupport(
                    isDeviceMismatch
                      ? `طلب فك ربط الجهاز القديم والموافقة على الجهاز الجديد (${deviceId}) للرقم ${targetPhone}`
                      : isSuspended
                      ? `طلب إعادة تفعيل الحساب الموقوف للرقم ${targetPhone} - معرّف الجهاز: ${deviceId}`
                      : `طلب تفعيل الحساب بعد انتهاء الفترة التجريبية للرقم ${targetPhone} - معرّف الجهاز: ${deviceId}`,
                    targetPhone
                  )
                }
                className="mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0D5E58]"
              >
                <Headset className="h-4 w-4" />
                <span>فتح نافذة الدعم الفني وإرسال الطلب</span>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleRefreshActivation}
                disabled={loading}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#0F2D4A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#091E33] disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                <span>التحقق من التفعيل الآن</span>
              </button>

              <button
                type="button"
                onClick={onResetToLogin}
                className="text-sm font-bold text-slate-600 hover:text-slate-900"
              >
                تسجيل برقم آخر
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Standard Phone + Password Login / Registration Screen
  return (
    <div className="min-h-screen bg-[#EEF2F6] flex flex-col">
      <header className="border-b-2 border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {!emblemImgFailed ? (
              <img
                src={BRAND_EMBLEM_SRC}
                alt="شعار إدارة حسابات التجار"
                referrerPolicy="no-referrer"
                onError={() => setEmblemImgFailed(true)}
                className="h-9 w-9 shrink-0 rounded-xl border border-slate-200 object-cover sm:h-10 sm:w-10"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0F2D4A] text-white sm:h-10 sm:w-10">
                <Droplets className="h-5 w-5" />
              </div>
            )}
            <span className="truncate text-base font-extrabold text-[#0F2D4A] sm:text-lg">
              إدارة حسابات التجار
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenSupport()}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0D5E58] whitespace-nowrap shrink-0"
          >
            <Headset className="h-4 w-4" />
            <span>الدعم الفني</span>
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-3 py-6 sm:px-6 sm:py-8">
        <div className="grid w-full grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          {/* Login / Register form first on phones for quick mobile entry */}
          <div className="order-1 flex flex-col justify-center rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-sm sm:p-8 lg:order-2 lg:col-span-5">
            <div className="flex items-center gap-3">
              {!emblemImgFailed ? (
                <img
                  src={BRAND_EMBLEM_SRC}
                  alt="شعار البرنامج"
                  referrerPolicy="no-referrer"
                  onError={() => setEmblemImgFailed(true)}
                  className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#0F2D4A] text-white">
                  <Droplets className="h-6 w-6" />
                </div>
              )}
              <div>
                <h2 className="text-xl font-extrabold text-[#0F2D4A]">تسجيل الدخول</h2>
                <p className="text-xs font-semibold text-slate-500">
                  الحسابات المفعّلة والمضافة عن طريق الإدارة فقط
                </p>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold leading-5 text-slate-600">
              التسجيل العام مغلق — الدخول متاح فقط للأرقام المضافة من الإدارة. في أول دخول لرقمك المسجل يتم حفظ الرقم السري الذي تدخله تلقائياً.
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="login-phone" className="mb-1.5 block text-sm font-extrabold text-slate-900">
                  رقم التليفون
                </label>
                <input
                  id="login-phone"
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01012345678"
                  autoComplete="tel"
                  className="font-mono-num min-h-[52px] w-full rounded-xl border-2 border-slate-300 bg-white px-4 py-3 text-left text-lg font-bold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/20"
                  required
                />
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-sm font-extrabold text-slate-900">
                  الرقم السري
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    autoComplete="current-password"
                    className="font-mono-num min-h-[52px] w-full rounded-xl border-2 border-slate-300 bg-white py-3 pr-4 pl-12 text-left text-lg font-bold text-slate-900 placeholder:text-slate-400 focus:border-[#0F2D4A] focus:outline-none focus:ring-2 focus:ring-[#0F2D4A]/20"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'إخفاء الرقم السري' : 'إظهار الرقم السري'}
                    className="absolute left-2.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="space-y-2 rounded-xl border-2 border-red-200 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-700">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                  {isUnregisteredError && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenSupport(
                          phone.trim()
                            ? `طلب إضافة وتفعيل حساب جديد للرقم ${phone.trim()} - معرّف الجهاز: ${deviceId}`
                            : `طلب إضافة وتفعيل حساب جديد - معرّف الجهاز: ${deviceId}`,
                          phone.trim() || undefined
                        )
                      }
                      className="inline-flex items-center gap-1.5 font-extrabold text-[#0F2D4A] underline hover:text-[#091E33]"
                    >
                      <Headset className="h-4 w-4" />
                      <span>تواصل مع الإدارة لتسجيل وتفعيل رقمك</span>
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F2D4A] px-5 py-3.5 text-base font-extrabold text-white transition-colors hover:bg-[#091E33] disabled:opacity-50"
              >
                <span>{loading ? 'جاري التحقق...' : 'دخول إلى التطبيق'}</span>
                <ArrowLeft className="h-5 w-5" />
              </button>

              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() =>
                    onOpenSupport(
                      phone.trim()
                        ? `طلب مساعدة أو إعادة تعيين الرقم السري للرقم ${phone.trim()} - معرّف الجهاز: ${deviceId}`
                        : `طلب مساعدة في تسجيل الدخول - معرّف الجهاز: ${deviceId}`,
                      phone.trim() || undefined
                    )
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#0F2D4A] sm:text-sm"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>نسيت الرقم السري أو تواجه مشكلة في الدخول؟ تواصل مع الدعم الفني</span>
                </button>
              </div>
            </form>
          </div>

          {/* Visual Laboratory Hero & Overview */}
          <div className="order-2 flex flex-col justify-between overflow-hidden rounded-2xl border-2 border-slate-200 bg-white lg:order-1 lg:col-span-7">
            <div className="relative h-52 w-full overflow-hidden bg-[#0F2D4A] sm:h-68">
              {!heroImgFailed ? (
                <img
                  src={HERO_BANNER_SRC}
                  alt="معمل تحليل زيوت الطعام وحساب الخصومات"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0F2D4A] to-[#0F766E]">
                  <Droplets className="h-14 w-14 text-white/60" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#091E33]/95 via-[#0F2D4A]/60 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
                <p className="text-xs font-bold text-sky-200 sm:text-sm">
                  منظومة فحص الجودة وحسابات النقلات والتجار
                </p>
                <h1 className="mt-1 text-xl font-extrabold leading-snug text-white sm:text-2xl [text-wrap:balance]">
                  تحليل دقيق لنسب الأحماض والمياه والرواسب وحساب وزن وسعر النقلة فوراً
                </h1>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between p-5 sm:p-7">
              <p className="text-sm leading-7 text-slate-600 sm:text-base">
                تطبيق مصمم خصيصاً للهاتف وسطح المكتب لإدارة حسابات التجار: يحسب المياه والرواسب من أوزان البيكر، ويحسب الخصم بالطن تلقائياً (1 كجم لكل 0.1% زيادة)، مع تبويب مستقل لحساب وزن النقلة والسعر قبل وبعد الخصم.
              </p>

              <div className="mt-5 grid grid-cols-1 gap-4 border-t-2 border-slate-100 pt-5 sm:grid-cols-3">
                <div>
                  <div className="text-sm font-extrabold text-[#0F2D4A]">حسابات معتمدة من الإدارة</div>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    يتم إضافة أرقام التجار وتحديد مدة كل حساب عن طريق المشرف فقط.
                  </p>
                </div>
                <div>
                  <div className="text-sm font-extrabold text-[#0F2D4A]">حماية برقم سري وجهاز</div>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    يُحمى كل حساب برقم سري خاص ويرتبط بمعرّف الجهاز لمنع التعدد.
                  </p>
                </div>
                <div>
                  <div className="text-sm font-extrabold text-[#0F766E]">حفظ بالاسم والتاريخ</div>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    حفظ فوري لنتائج التحاليل والنقلات باسم التاجر والتاريخ للرجوع إليها في أي وقت.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t-2 border-slate-100 pt-4 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-[#0F766E]" />
                  <span>معرّف هذا الجهاز:</span>
                  <span className="font-mono-num font-bold text-slate-900">{deviceId}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSupport()}
                  className="font-bold text-[#0F766E] hover:text-[#0D5E58]"
                >
                  تحتاج مساعدة؟ تواصل مع الدعم الفني
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
