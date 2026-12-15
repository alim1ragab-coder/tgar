import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ClipboardList,
  Database,
  Droplets,
  FlaskConical,
  Headset,
  Home,
  LogOut,
  Truck,
  Users,
} from 'lucide-react';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { AnalysisPage } from './components/AnalysisPage';
import { AuthGate } from './components/AuthGate';
import { ConnectionModal } from './components/ConnectionModal';
import { FloatingStatusPill } from './components/FloatingStatusPill';
import { FreightCalculatorPage } from './components/FreightCalculatorPage';
import { HistoryPage } from './components/HistoryPage';
import { AppTabKey, HomePage } from './components/HomePage';
import { SupportDrawer } from './components/SupportDrawer';
import {
  getSavedSessionPhone,
  getSavedSessionUser,
  oilLabService,
  setSavedSessionPhone,
  setSavedSessionUser,
} from './services/apiService';
import {
  AnalysisInputs,
  FreightInputs,
  LoginOutcome,
  OilAnalysisRecord,
  UserAccount,
} from './types/oilLab';
import {
  calculateOilAnalysis,
  DEFAULT_COMPANY_SETTINGS,
  getTodayDateInputValue,
} from './utils/calculations';
import { getOrCreateDeviceId } from './utils/device';

declare const __APP_BUILD_ID__: string;

type ActivePage = AppTabKey;

const BRAND_EMBLEM_SRC = '/src/assets/images/oil_brand_emblem_1797021329892.jpg';

const INITIAL_ANALYSIS_INPUTS: AnalysisInputs = {
  companyName: '',
  settings: { ...DEFAULT_COMPANY_SETTINGS },
  acidityMode: 'syringe',
  acidityPercent: '',
  emptyWeight: '',
  fullWeight: '',
  afterBoilingWeight: '',
  sedimentWeight: '',
  quantityKg: '',
  pricePerKg: '',
  recordDate: getTodayDateInputValue(),
};

const INITIAL_FREIGHT_INPUTS: FreightInputs = {
  companyName: '',
  shipmentWeightKg: '',
  pricePerKg: '',
  tonDeductionKg: '',
  recordDate: getTodayDateInputValue(),
};

export default function App() {
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);
  const initialSession = useMemo(() => {
    const savedPhone = getSavedSessionPhone();
    if (!savedPhone) return { phone: null, cachedUser: null };
    return { phone: savedPhone, cachedUser: getSavedSessionUser() };
  }, []);

  const [initializing, setInitializing] = useState(
    Boolean(initialSession.phone && !initialSession.cachedUser)
  );
  const [user, setUser] = useState<UserAccount | null>(initialSession.cachedUser);
  const [blockedOutcome, setBlockedOutcome] = useState<Exclude<LoginOutcome, { ok: true }> | null>(
    null
  );
  const [activePage, setActivePage] = useState<ActivePage>('home');
  const [emblemFailed, setEmblemFailed] = useState(false);

  const [analysisInputs, setAnalysisInputs] = useState<AnalysisInputs>(INITIAL_ANALYSIS_INPUTS);
  const [freightInputs, setFreightInputs] = useState<FreightInputs>(INITIAL_FREIGHT_INPUTS);

  const [records, setRecords] = useState<OilAnalysisRecord[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);

  const [supportOpen, setSupportOpen] = useState(false);
  const [supportPrefill, setSupportPrefill] = useState('');
  const [supportPhoneOverride, setSupportPhoneOverride] = useState<string | undefined>(undefined);

  const [connectionOpen, setConnectionOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);

  const sampleResults = useMemo(() => calculateOilAnalysis(analysisInputs), [analysisInputs]);

  const loadUserRecords = useCallback(async (phone: string, silent = false) => {
    if (!silent) setLoadingRecords(true);
    try {
      const list = await oilLabService.getAnalyses(phone, silent);
      setRecords(list);
    } finally {
      if (!silent) setLoadingRecords(false);
    }
  }, []);

  useEffect(() => {
    const restoreSession = async () => {
      const savedPhone = getSavedSessionPhone();
      if (!savedPhone) {
        setSavedSessionUser(null);
        setInitializing(false);
        return;
      }

      if (initialSession.cachedUser) {
        void loadUserRecords(initialSession.cachedUser.phone, true);
      }

      const outcome = await oilLabService.checkAccountStatus(savedPhone, deviceId);
      if (outcome.ok) {
        setSavedSessionUser(outcome.user);
        setUser(outcome.user);
        setBlockedOutcome(null);
        await loadUserRecords(outcome.user.phone, Boolean(initialSession.cachedUser));
      } else if (outcome.reason === 'invalid_phone' || outcome.reason === 'account_not_found') {
        setSavedSessionPhone(null);
        setSavedSessionUser(null);
        setUser(null);
      } else {
        setSavedSessionUser(null);
        setUser(null);
        setBlockedOutcome(outcome);
      }
      setInitializing(false);
    };

    restoreSession();
  }, [deviceId, initialSession.cachedUser, loadUserRecords]);

  // تحديث تلقائي لنسخة التطبيق عند وجود أي تعديل أو تحديث منشور دون الحاجة لعمل Refresh يدوياً
  useEffect(() => {
    const currentBuild = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : '';
    if (!currentBuild) return;

    const checkAppVersion = async () => {
      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { buildId?: string };
        if (data.buildId && data.buildId !== currentBuild) {
          const reloadGuardKey = `reloaded_to_${data.buildId}`;
          if (!sessionStorage.getItem(reloadGuardKey)) {
            sessionStorage.setItem(reloadGuardKey, '1');
            window.location.reload();
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };

    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        void checkAppVersion();
      }
    };

    document.addEventListener('visibilitychange', handleVis);
    const timer = window.setInterval(checkAppVersion, 30_000);
    return () => {
      document.removeEventListener('visibilitychange', handleVis);
      window.clearInterval(timer);
    };
  }, []);

  // التحقق والمزامنة التلقائية لحساب التاجر وسجلاته دون الحاجة لتحديث الصفحة
  useEffect(() => {
    if (!user) return;

    const syncUserAndRecords = async (includeRecords = false) => {
      try {
        if (!user.isSupervisor) {
          const outcome = await oilLabService.checkAccountStatus(user.phone, deviceId);
          if (!outcome.ok) {
            setUser(null);
            setSavedSessionUser(null);
            if (outcome.reason === 'invalid_phone' || outcome.reason === 'account_not_found') {
              setSavedSessionPhone(null);
              setBlockedOutcome({
                ok: false,
                reason: 'account_not_found',
                message: 'هذا الرقم غير مسجل أو تم إلغاء صلاحيته من الإدارة.',
              });
            } else {
              setBlockedOutcome(outcome);
            }
            return;
          }

          setUser((prev) => {
            if (!prev) return outcome.user;
            const changed =
              prev.status !== outcome.user.status ||
              prev.trialEndsAt !== outcome.user.trialEndsAt ||
              prev.subscriptionEndsAt !== outcome.user.subscriptionEndsAt ||
              prev.traderName !== outcome.user.traderName ||
              prev.deviceId !== outcome.user.deviceId;
            if (changed) {
              setSavedSessionUser(outcome.user);
              return outcome.user;
            }
            return prev;
          });
        }

        if (includeRecords) {
          const freshRecords = await oilLabService.getAnalyses(user.phone, true);
          setRecords(freshRecords);
        }
      } catch {
        // Ignore transient offline error
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncUserAndRecords(true);
      }
    };

    const handleFocus = () => {
      void syncUserAndRecords(true);
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    const statusTimer = window.setInterval(() => void syncUserAndRecords(false), 10_000);
    const recordsTimer = window.setInterval(() => void syncUserAndRecords(true), 25_000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(statusTimer);
      window.clearInterval(recordsTimer);
    };
  }, [user, deviceId]);

  const handleLoginSuccess = async (outcome: Extract<LoginOutcome, { ok: true }>) => {
    setSavedSessionPhone(outcome.user.phone);
    setSavedSessionUser(outcome.user);
    setUser(outcome.user);
    setBlockedOutcome(null);
    setActivePage('home');
    await loadUserRecords(outcome.user.phone, false);
  };

  const handleLogout = () => {
    setSavedSessionPhone(null);
    setSavedSessionUser(null);
    setUser(null);
    setBlockedOutcome(null);
    setRecords([]);
    setAnalysisInputs(INITIAL_ANALYSIS_INPUTS);
    setFreightInputs(INITIAL_FREIGHT_INPUTS);
    setAdminPanelOpen(false);
    setActivePage('home');
  };

  const handleRecordSaved = (record: OilAnalysisRecord) => {
    setRecords((prev) => [record, ...prev]);
  };

  const handleDeleteRecord = async (id: string, ownerPhone?: string) => {
    if (!user) return;
    await oilLabService.deleteAnalysis(id, user.phone, ownerPhone);
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleOpenSupport = (prefill = '', phoneOverride?: string) => {
    setSupportPrefill(prefill);
    setSupportPhoneOverride(phoneOverride);
    setSupportOpen(true);
  };

  const trialRemainingText = useMemo(() => {
    if (!user) return '';
    if (user.isSupervisor) return 'حساب المشرف (صلاحية كاملة · بدون فترة تجريبية)';
    if (user.status === 'lifetime') return 'اشتراك مفتوح مدى الحياة';

    const formatShortLeft = (msLeft: number): string => {
      const totalMins = Math.max(1, Math.ceil(msLeft / 60_000));
      if (totalMins < 60) return `${totalMins} دقيقة`;
      const totalHours = Math.floor(totalMins / 60);
      if (totalHours < 24) {
        const remMins = totalMins % 60;
        return `${totalHours} ساعة${remMins > 0 ? ` و ${remMins} د` : ''}`;
      }
      const days = Math.ceil(msLeft / (1000 * 60 * 60 * 24));
      return `${days} ${days === 1 ? 'يوم' : 'أيام'}`;
    };

    if (user.status === 'active') {
      if (user.subscriptionEndsAt) {
        const msLeft = new Date(user.subscriptionEndsAt).getTime() - Date.now();
        if (msLeft <= 0) return 'اشتراك منتهي';
        return `اشتراك مفعّل (${formatShortLeft(msLeft)})`;
      }
      return 'اشتراك مفعّل';
    }
    const msLeft = new Date(user.trialEndsAt).getTime() - Date.now();
    if (msLeft <= 0) return 'تجربة منتهية';
    return `فترة تجريبية (${formatShortLeft(msLeft)})`;
  }, [user]);

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EEF2F6] text-base font-semibold text-slate-600">
        جاري التحقق من الجلسة...
      </div>
    );
  }

  return (
    <>
      {!user ? (
        <AuthGate
          deviceId={deviceId}
          blockedOutcome={blockedOutcome}
          onLoginSuccess={handleLoginSuccess}
          onBlocked={(outcome) => setBlockedOutcome(outcome)}
          onResetToLogin={() => {
            setSavedSessionPhone(null);
            setSavedSessionUser(null);
            setBlockedOutcome(null);
          }}
          onOpenSupport={handleOpenSupport}
        />
      ) : (
        <div className="flex h-[100dvh] w-full max-w-full flex-col overflow-hidden bg-[#EEF2F6] md:h-auto md:min-h-screen md:overflow-visible">
          {/* Compact Top Bar (Fits 320px+ phones without horizontal overflow) */}
          <header className="z-30 h-13 shrink-0 border-b-2 border-slate-200 bg-white md:sticky md:top-0">
            <div className="mx-auto flex h-full w-full max-w-6xl items-center justify-between gap-2 px-2.5 sm:px-6">
              {/* Brand */}
              <button
                type="button"
                onClick={() => setActivePage('home')}
                className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-[#0F2D4A] sm:text-base"
              >
                {!emblemFailed ? (
                  <img
                    src={BRAND_EMBLEM_SRC}
                    alt="شعار إدارة حسابات التجار"
                    referrerPolicy="no-referrer"
                    onError={() => setEmblemFailed(true)}
                    className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F2D4A] text-white">
                    <Droplets className="h-4 w-4" />
                  </span>
                )}
                <span className="truncate">إدارة حسابات التجار</span>
              </button>

              {/* Desktop Navigation Tabs (Home + 3 Clear Icon Tabs) */}
              <nav aria-label="التنقل الرئيسي" className="hidden items-center gap-1.5 md:flex">
                <button
                  type="button"
                  onClick={() => setActivePage('home')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activePage === 'home'
                      ? 'bg-[#0F2D4A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Home className="h-4 w-4" />
                  <span>الرئيسية</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePage('analysis')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activePage === 'analysis'
                      ? 'bg-[#0F2D4A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <FlaskConical className="h-4 w-4" />
                  <span>تحليل العينة</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePage('freight')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activePage === 'freight'
                      ? 'bg-[#0F766E] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Truck className="h-4 w-4" />
                  <span>النقلة والسعر</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActivePage('history')}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                    activePage === 'history'
                      ? 'bg-[#0F2D4A] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <ClipboardList className="h-4 w-4" />
                  <span>السجل ({records.length})</span>
                </button>
              </nav>

              {/* Support, Supervisor Panel, Admin DB, Logout */}
              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                {user.isSupervisor && (
                  <button
                    type="button"
                    onClick={() => setAdminPanelOpen(true)}
                    title="إدارة المشتركين"
                    aria-label="إدارة المشتركين"
                    className="inline-flex h-8 items-center gap-1 rounded-xl bg-[#0F2D4A] px-2 text-[11px] font-extrabold text-white transition-colors hover:bg-[#091E33] whitespace-nowrap shrink-0 sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs"
                  >
                    <Users className="h-3.5 w-3.5 text-emerald-300 sm:h-4 sm:w-4" />
                    <span className="sm:hidden">المشتركين</span>
                    <span className="hidden sm:inline">إدارة المشتركين</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenSupport()}
                  title="الدعم الفني"
                  aria-label="الدعم الفني"
                  className="inline-flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#0F766E] px-2 text-xs font-bold text-white transition-colors hover:bg-[#0D5E58] whitespace-nowrap shrink-0 sm:h-9 sm:px-3 sm:text-sm"
                >
                  <Headset className="h-4 w-4" />
                  <span className={user.isSupervisor ? 'hidden sm:inline' : ''}>الدعم الفني</span>
                </button>

                {user.isSupervisor && (
                  <button
                    type="button"
                    onClick={() => setConnectionOpen(true)}
                    title="إعدادات الربط مع Google Sheets"
                    aria-label="إعدادات الربط"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 hover:text-[#0F2D4A] sm:h-9 sm:w-9"
                  >
                    <Database className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  title="تسجيل الخروج"
                  aria-label="تسجيل الخروج"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-red-50 hover:text-red-700 sm:h-9 sm:w-9"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>

          {/* Main Scrollable Viewport */}
          <main className="w-full flex-1 overflow-y-auto overflow-x-hidden md:overflow-visible">
            {/* Compact Account Strip */}
            <div className="border-b border-slate-200 bg-white/85">
              <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-xs text-slate-600 sm:px-6 sm:text-sm">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>
                    الحساب: <strong className="font-mono-num text-[#0F2D4A]">{user.phone}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#0F766E]">{trialRemainingText}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span>الجهاز:</span>
                  <span className="font-mono-num font-medium text-slate-800">{deviceId}</span>
                </div>
              </div>
            </div>

            <div className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
              {activePage === 'home' ? (
                <HomePage
                  recordsCount={records.length}
                  isSupervisor={Boolean(user.isSupervisor)}
                  onSelectTab={(tab) => setActivePage(tab)}
                />
              ) : activePage === 'analysis' ? (
                <AnalysisPage
                  userPhone={user.phone}
                  inputs={analysisInputs}
                  onChangeInputs={setAnalysisInputs}
                  onRecordSaved={handleRecordSaved}
                  onBackHome={() => setActivePage('home')}
                />
              ) : activePage === 'freight' ? (
                <FreightCalculatorPage
                  userPhone={user.phone}
                  freightInputs={freightInputs}
                  onChangeFreightInputs={setFreightInputs}
                  sampleInputs={analysisInputs}
                  sampleResults={sampleResults}
                  onRecordSaved={handleRecordSaved}
                  onBackHome={() => setActivePage('home')}
                />
              ) : (
                <HistoryPage
                  records={records}
                  loading={loadingRecords}
                  isSupervisor={Boolean(user.isSupervisor)}
                  onDelete={handleDeleteRecord}
                  onNewAnalysis={() => setActivePage('analysis')}
                  onBackHome={() => setActivePage('home')}
                />
              )}
            </div>
          </main>

          {/* Mobile Thumb-Friendly Flex Bottom Tab Bar (Inside 100dvh, never clipped) */}
          <nav
            aria-label="أقسام التطبيق"
            className="z-30 w-full shrink-0 border-t-2 border-slate-300 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(15,45,74,0.08)] md:hidden"
          >
            <div className="mx-auto grid h-[58px] w-full max-w-lg grid-cols-4">
              <button
                type="button"
                onClick={() => setActivePage('home')}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] leading-tight font-bold transition-colors ${
                  activePage === 'home'
                    ? 'bg-[#0F2D4A]/8 text-[#0F2D4A]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {activePage === 'home' && (
                  <span className="absolute inset-x-2 top-0 h-1 rounded-b-sm bg-[#0F2D4A]" />
                )}
                <Home
                  className={`h-5 w-5 ${activePage === 'home' ? 'text-[#0F2D4A]' : 'text-slate-500'}`}
                />
                <span>الرئيسية</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePage('analysis')}
                className={`relative flex flex-col items-center justify-center gap-0.5 border-r border-slate-200 py-1 text-[11px] leading-tight font-bold transition-colors ${
                  activePage === 'analysis'
                    ? 'bg-[#0F2D4A]/8 text-[#0F2D4A]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {activePage === 'analysis' && (
                  <span className="absolute inset-x-2 top-0 h-1 rounded-b-sm bg-[#0F2D4A]" />
                )}
                <FlaskConical
                  className={`h-5 w-5 ${activePage === 'analysis' ? 'text-[#0F2D4A]' : 'text-slate-500'}`}
                />
                <span>التحليل</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePage('freight')}
                className={`relative flex flex-col items-center justify-center gap-0.5 border-x border-slate-200 py-1 text-[11px] leading-tight font-bold transition-colors ${
                  activePage === 'freight'
                    ? 'bg-[#0F766E]/10 text-[#0F766E]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {activePage === 'freight' && (
                  <span className="absolute inset-x-2 top-0 h-1 rounded-b-sm bg-[#0F766E]" />
                )}
                <Truck
                  className={`h-5 w-5 ${activePage === 'freight' ? 'text-[#0F766E]' : 'text-slate-500'}`}
                />
                <span>النقلة</span>
              </button>

              <button
                type="button"
                onClick={() => setActivePage('history')}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1 text-[11px] leading-tight font-bold transition-colors ${
                  activePage === 'history'
                    ? 'bg-[#0F2D4A]/8 text-[#0F2D4A]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {activePage === 'history' && (
                  <span className="absolute inset-x-2 top-0 h-1 rounded-b-sm bg-[#0F2D4A]" />
                )}
                <ClipboardList
                  className={`h-5 w-5 ${activePage === 'history' ? 'text-[#0F2D4A]' : 'text-slate-500'}`}
                />
                <span>السجل ({records.length})</span>
              </button>
            </div>
          </nav>
        </div>
      )}

      {/* Technical Support Drawer */}
      <SupportDrawer
        isOpen={supportOpen}
        onClose={() => {
          setSupportOpen(false);
          setSupportPrefill('');
          setSupportPhoneOverride(undefined);
        }}
        userPhone={supportPhoneOverride || user?.phone || ''}
        deviceId={deviceId}
        isSupervisor={Boolean(user?.isSupervisor)}
        initialMessage={supportPrefill}
      />

      {/* Google Apps Script / Sheets Connection Modal */}
      <ConnectionModal
        isOpen={connectionOpen}
        onClose={() => setConnectionOpen(false)}
        isAdmin={Boolean(user?.isSupervisor)}
      />

      {/* Supervisor Control Panel (Hidden from regular traders) */}
      {user?.isSupervisor && (
        <AdminDashboardModal
          isOpen={adminPanelOpen}
          onClose={() => setAdminPanelOpen(false)}
          adminPhone={user.phone}
        />
      )}

      {/* Floating Live Activity Status Pill */}
      <FloatingStatusPill />
    </>
  );
}
