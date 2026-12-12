import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Infinity as InfinityIcon,
  KeyRound,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { oilLabService } from '../services/apiService';
import { GOOGLE_APPS_SCRIPT_TEMPLATE } from '../services/appsScriptTemplate';
import { AdminSubscriptionType, UserAccount } from '../types/oilLab';
import { copyTextReliably } from '../utils/activityBus';
import { formatArabicDate } from '../utils/calculations';

interface AdminDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  adminPhone: string;
}

type DurationUnit = 'days' | 'hours';

interface RowEditState {
  subscriptionType: AdminSubscriptionType;
  days: string;
  unit: DurationUnit;
}

function formatRemainingDuration(endIso: string): string {
  const endMs = new Date(endIso).getTime();
  const diffMs = endMs - Date.now();
  if (!Number.isFinite(endMs) || diffMs <= 0) {
    return 'منتهي (0 متبقي)';
  }
  const totalMinutes = Math.max(1, Math.ceil(diffMs / 60_000));
  if (totalMinutes < 60) {
    return `متبقي ${totalMinutes} دقيقة (حتى ${formatArabicDate(endIso)})`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) {
    const remMins = totalMinutes % 60;
    const hourWord = totalHours === 1 ? 'ساعة' : totalHours <= 10 ? 'ساعات' : 'ساعة';
    return `متبقي ${totalHours} ${hourWord}${remMins > 0 ? ` و ${remMins} دقيقة` : ''} (حتى ${formatArabicDate(endIso)})`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return `متبقي ${days} يوم${remHours > 0 ? ` و ${remHours} ساعة` : ''} (حتى ${formatArabicDate(endIso)})`;
}

export function AdminDashboardModal({ isOpen, onClose, adminPhone }: AdminDashboardModalProps) {
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'trial' | 'expired'>('all');

  // New account creation form state
  const [newPhone, setNewPhone] = useState('');
  const [newTraderName, setNewTraderName] = useState('');
  const [newSubType, setNewSubType] = useState<AdminSubscriptionType>('trial');
  const [newDurationUnit, setNewDurationUnit] = useState<DurationUnit>('days');
  const [newDays, setNewDays] = useState('3');
  const [creating, setCreating] = useState(false);

  // Per-user edit state & confirmation state
  const [rowEdits, setRowEdits] = useState<Record<string, RowEditState>>({});
  const [confirmDeletePhone, setConfirmDeletePhone] = useState<string | null>(null);
  const [busyPhone, setBusyPhone] = useState<string | null>(null);

  // Feedback & script sync state
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [needsScriptUpdate, setNeedsScriptUpdate] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [showBannerCode, setShowBannerCode] = useState(false);
  const [showBottomCode, setShowBottomCode] = useState(false);

  const showMessage = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3500);
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { users: list, scriptOutdated } = await oilLabService.adminGetUsersWithStatus(adminPhone);
      setUsers(list);
      setNeedsScriptUpdate(scriptOutdated);
      setRowEdits((prev) => {
        const next: Record<string, RowEditState> = { ...prev };
        for (const u of list) {
          if (!next[u.phone]) {
            next[u.phone] = {
              subscriptionType:
                u.status === 'lifetime' ? 'lifetime' : u.status === 'trial' ? 'trial' : 'active',
              days: u.status === 'trial' ? '3' : '30',
              unit: 'days',
            };
          }
        }
        return next;
      });
    } finally {
      setLoading(false);
    }
  }, [adminPhone]);

  useEffect(() => {
    if (isOpen) {
      loadUsers();
    }
  }, [isOpen, loadUsers]);

  const traderUsers = useMemo(() => users.filter((u) => !u.isSupervisor), [users]);

  const getEffectiveStatus = (u: UserAccount): UserAccount['status'] => {
    if (u.status === 'suspended' || u.status === 'lifetime' || u.status === 'expired') {
      return u.status;
    }
    const now = Date.now();
    if (u.status === 'active') {
      if (u.subscriptionEndsAt && now > new Date(u.subscriptionEndsAt).getTime()) {
        return 'expired';
      }
      return 'active';
    }
    if (u.status === 'trial') {
      const ms = new Date(u.trialEndsAt).getTime();
      if (!Number.isFinite(ms) || now > ms) return 'expired';
      return 'trial';
    }
    return u.status;
  };

  const getRemainingDaysText = (u: UserAccount): { label: string; daysText: string } => {
    const eff = getEffectiveStatus(u);
    if (eff === 'lifetime') {
      return { label: 'مفتوح', daysText: 'مفتوح مدى الحياة (بدون انتهاء)' };
    }
    if (eff === 'suspended') {
      return { label: 'موقوف', daysText: 'الحساب موقوف بواسطة المشرف' };
    }
    if (eff === 'active') {
      if (!u.subscriptionEndsAt) {
        return { label: 'نشط', daysText: 'اشتراك نشط' };
      }
      return {
        label: 'نشط',
        daysText: formatRemainingDuration(u.subscriptionEndsAt),
      };
    }
    if (eff === 'trial') {
      return {
        label: 'تجريبي',
        daysText: formatRemainingDuration(u.trialEndsAt),
      };
    }
    return { label: 'منتهي', daysText: 'منتهي (0 متبقي)' };
  };

  const stats = useMemo(() => {
    let activeOrOpen = 0;
    let trial = 0;
    let expiredOrSuspended = 0;
    for (const u of traderUsers) {
      const eff = getEffectiveStatus(u);
      if (eff === 'active' || eff === 'lifetime') activeOrOpen += 1;
      else if (eff === 'trial') trial += 1;
      else expiredOrSuspended += 1;
    }
    return { total: traderUsers.length, activeOrOpen, trial, expiredOrSuspended };
  }, [traderUsers]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return traderUsers.filter((u) => {
      const eff = getEffectiveStatus(u);
      if (statusFilter === 'active' && eff !== 'active' && eff !== 'lifetime') return false;
      if (statusFilter === 'trial' && eff !== 'trial') return false;
      if (statusFilter === 'expired' && eff !== 'expired' && eff !== 'suspended') return false;

      if (!q) return true;
      return (
        u.phone.toLowerCase().includes(q) ||
        (u.traderName || '').toLowerCase().includes(q) ||
        (u.deviceId || '').toLowerCase().includes(q)
      );
    });
  }, [traderUsers, searchQuery, statusFilter]);

  if (!isOpen) return null;

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number.parseFloat(newDays);
    if (newSubType !== 'lifetime' && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
      showMessage(
        'error',
        newDurationUnit === 'hours'
          ? 'يرجى إدخال عدد ساعات صحيح (أكبر من 0).'
          : 'يرجى إدخال عدد أيام صحيح (1 يوم فأكثر).'
      );
      return;
    }

    const durationHours =
      newSubType === 'lifetime'
        ? 0
        : newDurationUnit === 'hours'
        ? parsedAmount
        : parsedAmount * 24;

    setCreating(true);
    try {
      const res = await oilLabService.adminCreateUser(adminPhone, {
        phone: newPhone,
        traderName: newTraderName,
        subscriptionType: newSubType,
        days: durationHours / 24,
        durationHours,
      });

      if (!res.ok) {
        if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
        showMessage('error', res.error || 'تعذر إضافة الحساب.');
        return;
      }

      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      setNewPhone('');
      setNewTraderName('');
      await loadUsers();
      showMessage('success', 'تم إضافة حساب التاجر في Google Sheets بنجاح وتحديد صلاحية الاشتراك.');
    } finally {
      setCreating(false);
    }
  };

  const updateRowEdit = (phone: string, patch: Partial<RowEditState>) => {
    setRowEdits((prev) => ({
      ...prev,
      [phone]: {
        subscriptionType: prev[phone]?.subscriptionType ?? 'active',
        days: prev[phone]?.days ?? '30',
        unit: prev[phone]?.unit ?? 'days',
        ...patch,
      },
    }));
  };

  const handleApplySubscription = async (targetPhone: string) => {
    const edit = rowEdits[targetPhone] ?? {
      subscriptionType: 'active',
      days: '30',
      unit: 'days' as DurationUnit,
    };
    const parsedAmount = Number.parseFloat(edit.days);
    if (edit.subscriptionType !== 'lifetime' && (!Number.isFinite(parsedAmount) || parsedAmount < 0)) {
      showMessage('error', 'يرجى إدخال مدة صحيحة.');
      return;
    }

    const durationHours =
      edit.subscriptionType === 'lifetime'
        ? 0
        : edit.unit === 'hours'
        ? parsedAmount
        : parsedAmount * 24;

    setBusyPhone(targetPhone);
    try {
      const res = await oilLabService.adminUpdateSubscription(adminPhone, targetPhone, {
        subscriptionType: edit.subscriptionType,
        days: durationHours / 24,
        durationHours,
      });
      if (!res.ok) {
        showMessage('error', res.error || 'تعذر تحديث الاشتراك.');
        return;
      }
      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      await loadUsers();
      const unitLabel = edit.unit === 'hours' ? 'ساعة' : 'يوم';
      const label =
        edit.subscriptionType === 'lifetime'
          ? 'مفتوح مدى الحياة'
          : edit.subscriptionType === 'trial'
          ? parsedAmount === 0
            ? 'منتهي'
            : `فترة تجريبية (${parsedAmount} ${unitLabel})`
          : parsedAmount === 0
          ? 'منتهي'
          : `اشتراك محدد المدة (${parsedAmount} ${unitLabel})`;
      showMessage('success', `تم تحديث حساب ${targetPhone} إلى: ${label}.`);
    } finally {
      setBusyPhone(null);
    }
  };

  const handleAddExtraDays = async (userItem: UserAccount) => {
    const edit = rowEdits[userItem.phone] ?? {
      subscriptionType: 'active',
      days: '30',
      unit: 'days' as DurationUnit,
    };
    if (edit.subscriptionType === 'lifetime') {
      await handleApplySubscription(userItem.phone);
      return;
    }
    const extraAmount = Number.parseFloat(edit.days);
    if (!Number.isFinite(extraAmount) || extraAmount <= 0) {
      showMessage('error', 'أدخل مدة أكبر من 0 لإضافتها على الرصيد الحالي.');
      return;
    }

    const nowMs = Date.now();
    const currentEndMs =
      edit.subscriptionType === 'trial'
        ? userItem.trialEndsAt
          ? new Date(userItem.trialEndsAt).getTime()
          : nowMs
        : userItem.subscriptionEndsAt
        ? new Date(userItem.subscriptionEndsAt).getTime()
        : nowMs;
    const currentRemainingHours =
      Number.isFinite(currentEndMs) && currentEndMs > nowMs
        ? (currentEndMs - nowMs) / (1000 * 60 * 60)
        : 0;
    const addedHours = edit.unit === 'hours' ? extraAmount : extraAmount * 24;
    const totalHours = currentRemainingHours + addedHours;

    setBusyPhone(userItem.phone);
    try {
      const res = await oilLabService.adminUpdateSubscription(adminPhone, userItem.phone, {
        subscriptionType: edit.subscriptionType,
        days: totalHours / 24,
        durationHours: totalHours,
      });
      if (!res.ok) {
        showMessage('error', res.error || 'تعذر إضافة المدة.');
        return;
      }
      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      await loadUsers();
      const unitLabel = edit.unit === 'hours' ? 'ساعة' : 'يوم';
      showMessage(
        'success',
        `تمت إضافة ${extraAmount} ${unitLabel} للرقم ${userItem.phone} بنجاح.`
      );
    } finally {
      setBusyPhone(null);
    }
  };

  const handleResetDevice = async (targetPhone: string) => {
    setBusyPhone(targetPhone);
    try {
      const res = await oilLabService.adminResetDevice(adminPhone, targetPhone);
      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      await loadUsers();
      showMessage('success', `تم تصفير وفك ربط الجهاز للرقم ${targetPhone}.`);
    } finally {
      setBusyPhone(null);
    }
  };

  const handleResetPassword = async (targetPhone: string) => {
    setBusyPhone(targetPhone);
    try {
      const res = await oilLabService.adminResetPassword(adminPhone, targetPhone);
      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      await loadUsers();
      showMessage('success', `تم تصفير الرقم السري للرقم ${targetPhone} (سيعيّنه عند الدخول القادم).`);
    } finally {
      setBusyPhone(null);
    }
  };

  const handleSuspend = async (targetPhone: string) => {
    setBusyPhone(targetPhone);
    try {
      const res = await oilLabService.adminSuspendUser(adminPhone, targetPhone);
      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      await loadUsers();
      showMessage('success', `تم إيقاف حساب ${targetPhone} فوراً.`);
    } finally {
      setBusyPhone(null);
    }
  };

  const handleDeleteUser = async (targetPhone: string) => {
    setBusyPhone(targetPhone);
    try {
      const res = await oilLabService.adminDeleteUser(adminPhone, targetPhone);
      if (!res.ok) {
        showMessage('error', res.error || 'تعذر حذف الحساب.');
        return;
      }
      if (res.needsScriptUpdate) setNeedsScriptUpdate(true);
      setConfirmDeletePhone(null);
      await loadUsers();
      showMessage('success', `تم حذف حساب ${targetPhone} نهائياً.`);
    } finally {
      setBusyPhone(null);
    }
  };

  const handleCopyUpdatedScript = async (revealOnFail = false) => {
    const ok = await copyTextReliably(GOOGLE_APPS_SCRIPT_TEMPLATE);
    if (ok) {
      setCopiedScript(true);
      showMessage('success', 'تم نسخ كود Google Apps Script المحدّث بنجاح.');
      setTimeout(() => setCopiedScript(false), 2500);
    } else {
      if (revealOnFail) {
        setShowBannerCode(true);
      } else {
        setShowBottomCode(true);
      }
      showMessage('error', 'تعذر النسخ التلقائي — اضغط مطولاً داخل مربع الكود لتحديده ونسخه يدوياً.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-[2px] sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-slate-200 bg-[#EEF2F6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="flex items-center justify-between border-b-2 border-[#091E33] bg-[#0F2D4A] px-4 py-3.5 text-white sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-emerald-300">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold sm:text-lg">لوحة تحكم المشرف · إدارة المشتركين</h2>
              <p className="text-xs text-slate-200">
                إضافة حسابات التجار، تعديل المدد، فك ربط الأجهزة، والإيقاف أو الحذف النهائي
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadUsers}
              disabled={loading}
              title="تحديث القائمة"
              aria-label="تحديث القائمة"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق لوحة التحكم"
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white transition-colors hover:bg-white/20"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center gap-2 border-b px-5 py-2.5 text-xs font-extrabold sm:text-sm ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 space-y-5 overflow-y-auto p-3 sm:p-5">
          {/* Apps Script Sync Helper Notice (if remote uses older Code.gs) */}
          {needsScriptUpdate && (
            <div className="space-y-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3.5 text-xs text-slate-900 sm:p-4">
              <div className="font-extrabold leading-5 text-red-800">
                تنبيه هام: كود Google Apps Script المنشور لديك حالياً قديم (لا يدعم إضافة الحسابات من هنا وما زال يسمح بالتسجيل العشوائي في النسخ القديمة).
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyUpdatedScript(true)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0F2D4A] px-3.5 py-2 text-xs font-extrabold text-white hover:bg-[#091E33]"
                >
                  {copiedScript ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
                  <span>{copiedScript ? 'تم نسخ الكود المحدّث' : 'نسخ كود Apps Script المحدّث'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowBannerCode((v) => !v)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border-2 border-[#0F2D4A] bg-white px-3.5 py-2 text-xs font-extrabold text-[#0F2D4A] hover:bg-slate-50"
                >
                  <Code2 className="h-4 w-4" />
                  <span>{showBannerCode ? 'إخفاء الكود' : 'عرض الكود هنا'}</span>
                  {showBannerCode ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="text-[11px] font-bold leading-5 text-slate-700">
                خطوات التحديث السريعة (سيبقى نفس الرابط شغال بدون تغيير): (1) اضغط &quot;نسخ الكود&quot; أو &quot;عرض الكود هنا&quot; ← (2) افتح ملف Google Sheets الخاص بك ومن الأعلى اختر Extensions (الإضافات) ← Apps Script ← (3) احذف الكود القديم والصق الجديد واحفظ 💾 ← (4) اضغط Deploy (نشر) ← Manage deployments (إدارة عمليات النشر) ← تعديل ✏️ ← اختر New version (إصدار جديد) ← Deploy.
              </div>

              {showBannerCode && (
                <div className="space-y-2 rounded-xl border border-slate-300 bg-slate-900 p-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-200">
                    <span>Code.gs — كود Google Apps Script الكامل (اضغط مطولاً للتحديد أو انسخ)</span>
                    <button
                      type="button"
                      onClick={() => handleCopyUpdatedScript(true)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#0D5E58]"
                    >
                      <Copy className="h-3 w-3" />
                      <span>{copiedScript ? 'تم النسخ' : 'نسخ'}</span>
                    </button>
                  </div>
                  <pre
                    dir="ltr"
                    className="max-h-60 select-all overflow-auto rounded-lg border border-slate-700 bg-slate-950 p-3 text-left text-[11px] leading-5 text-emerald-200 font-mono"
                  >
                    {GOOGLE_APPS_SCRIPT_TEMPLATE}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* Quick Stats Row */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border-2 border-slate-200 bg-white p-3 text-center">
              <div className="text-xs font-bold text-slate-500">إجمالي التجار</div>
              <div className="font-mono-num mt-1 text-2xl font-extrabold text-[#0F2D4A]">
                {stats.total}
              </div>
            </div>
            <div className="rounded-xl border-2 border-emerald-200 bg-white p-3 text-center">
              <div className="text-xs font-bold text-emerald-700">نشط / مفتوح</div>
              <div className="font-mono-num mt-1 text-2xl font-extrabold text-[#0F766E]">
                {stats.activeOrOpen}
              </div>
            </div>
            <div className="rounded-xl border-2 border-amber-200 bg-white p-3 text-center">
              <div className="text-xs font-bold text-amber-800">فترة تجريبية</div>
              <div className="font-mono-num mt-1 text-2xl font-extrabold text-amber-700">
                {stats.trial}
              </div>
            </div>
            <div className="rounded-xl border-2 border-red-200 bg-white p-3 text-center">
              <div className="text-xs font-bold text-red-700">منتهي / موقوف</div>
              <div className="font-mono-num mt-1 text-2xl font-extrabold text-red-700">
                {stats.expiredOrSuspended}
              </div>
            </div>
          </div>

          {/* Section 1: Add New Account */}
          <section className="rounded-2xl border-2 border-[#0F766E]/30 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0F766E] text-white">
                <UserPlus className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0F2D4A]">إضافة حساب تاجر جديد</h3>
                <p className="text-xs text-slate-500">
                  التسجيل العام مغلق — الأرقام التي تضيفها هنا فقط هي التي يمكنها الدخول وتعيين رقم سري عند أول دخول
                </p>
              </div>
            </div>

            <form onSubmit={handleCreateAccount} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="admin-new-phone" className="mb-1.5 block text-sm font-extrabold text-slate-900">
                    رقم تليفون التاجر *
                  </label>
                  <input
                    id="admin-new-phone"
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    required
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="01012345678"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-slate-50 px-3.5 py-2.5 text-left text-base font-bold text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="admin-new-name" className="mb-1.5 block text-sm font-extrabold text-slate-900">
                    اسم التاجر (اختياري)
                  </label>
                  <input
                    id="admin-new-name"
                    type="text"
                    value={newTraderName}
                    onChange={(e) => setNewTraderName(e.target.value)}
                    placeholder="مثال: الحاج محمد / شركة النور"
                    className="min-h-[48px] w-full rounded-xl border-2 border-slate-300 bg-slate-50 px-3.5 py-2.5 text-base font-semibold text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Subscription Type Selector */}
              <div>
                <div className="mb-2 text-sm font-extrabold text-slate-900">نوع الاشتراك</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNewSubType('trial');
                      setNewDays('3');
                    }}
                    className={`min-h-[46px] rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-colors ${
                      newSubType === 'trial'
                        ? 'border-amber-500 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    فترة تجريبية (بأيام محددة)
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setNewSubType('active');
                      setNewDays('30');
                    }}
                    className={`min-h-[46px] rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-colors ${
                      newSubType === 'active'
                        ? 'border-[#0F766E] bg-emerald-50 text-[#0F766E]'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    اشتراك محدد المدة (بأيام)
                  </button>

                  <button
                    type="button"
                    onClick={() => setNewSubType('lifetime')}
                    className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-extrabold transition-colors ${
                      newSubType === 'lifetime'
                        ? 'border-[#0F2D4A] bg-[#0F2D4A] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <InfinityIcon className="h-4 w-4" />
                    <span>مفتوح مدى الحياة</span>
                  </button>
                </div>
              </div>

              {/* Duration Unit + Input (Hours OR Days, any custom number) */}
              {newSubType !== 'lifetime' && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-slate-800">
                      {newSubType === 'trial' ? 'مدة الفترة التجريبية:' : 'مدة الاشتراك:'}
                    </span>
                    <div className="inline-flex rounded-xl border border-slate-300 bg-white p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setNewDurationUnit('hours');
                          setNewDays('3');
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                          newDurationUnit === 'hours'
                            ? 'bg-[#0F2D4A] text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        بالساعات
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNewDurationUnit('days');
                          setNewDays(newSubType === 'trial' ? '3' : '30');
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                          newDurationUnit === 'days'
                            ? 'bg-[#0F2D4A] text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        بالأيام
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      id="admin-new-days"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min="0.1"
                      dir="ltr"
                      placeholder="أي عدد"
                      aria-label={newDurationUnit === 'hours' ? 'عدد الساعات' : 'عدد الأيام'}
                      value={newDays}
                      onChange={(e) => setNewDays(e.target.value)}
                      className="font-mono-num h-11 w-24 rounded-xl border-2 border-slate-300 bg-white px-2 text-center text-base font-extrabold text-slate-900 focus:border-[#0F2D4A] focus:outline-none"
                    />
                    <span className="text-xs font-extrabold text-slate-700">
                      {newDurationUnit === 'hours' ? 'ساعة' : 'يوم'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(newDurationUnit === 'hours'
                        ? ['1', '3', '6', '12', '24']
                        : newSubType === 'trial'
                        ? ['3', '7', '14']
                        : ['30', '90', '365']
                      ).map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setNewDays(preset)}
                          className={`h-9 rounded-lg border px-2.5 text-xs font-extrabold transition-colors ${
                            newDays === preset
                              ? 'border-[#0F2D4A] bg-[#0F2D4A] text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {preset} {newDurationUnit === 'hours' ? 'ساعة' : 'يوم'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs font-medium text-slate-500">
                    {newDurationUnit === 'hours'
                      ? 'يمكنك تحديد أي عدد ساعات للتجربة (مثل: 1، 2، 6، 12، 48 ساعة...)'
                      : 'يمكنك كتابة أي عدد أيام تريده يدوياً (مثل: 1، 5، 10، 45، 180، 500...)'}
                  </p>
                </div>
              )}

              <button
                type="submit"
                disabled={creating || !newPhone.trim()}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#0F766E] px-5 py-3 text-base font-extrabold text-white transition-colors hover:bg-[#0D5E58] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <UserPlus className="h-5 w-5" />
                <span>{creating ? 'جاري إضافة الحساب...' : 'إضافة الحساب الآن'}</span>
              </button>
            </form>
          </section>

          {/* Section 2: Existing Accounts List */}
          <section className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#0F2D4A]">
                  إدارة الحسابات الموجودة ({filteredUsers.length})
                </h3>
                <p className="text-xs text-slate-500">
                  تحكم كامل في كل تاجر بضغطة زر: فك الجهاز، تعديل المدة، تحويل لمفتوح، إيقاف، أو حذف
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'الكل' },
                  { id: 'active', label: 'نشط / مفتوح' },
                  { id: 'trial', label: 'تجريبي' },
                  { id: 'expired', label: 'منتهي / موقوف' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id as typeof statusFilter)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition-colors ${
                      statusFilter === f.id
                        ? 'bg-[#0F2D4A] text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search */}
            <div className="relative mb-4">
              <Search className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث برقم التليفون أو اسم التاجر أو معرّف الجهاز..."
                className="min-h-[46px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-2 pr-10 pl-3 text-sm font-semibold text-slate-900 focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Users Cards */}
            {loading && users.length === 0 ? (
              <div className="space-y-3">
                <div className="h-32 rounded-2xl bg-slate-100" />
                <div className="h-32 rounded-2xl bg-slate-100" />
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center text-sm font-semibold text-slate-500">
                لا توجد حسابات مطابقة للبحث أو التصفية الحالية.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredUsers.map((u) => {
                  const effStatus = getEffectiveStatus(u);
                  const { label, daysText } = getRemainingDaysText(u);
                  const editState = rowEdits[u.phone] ?? {
                    subscriptionType:
                      u.status === 'lifetime' ? 'lifetime' : u.status === 'trial' ? 'trial' : 'active',
                    days: u.status === 'trial' ? '3' : '30',
                    unit: 'days' as DurationUnit,
                  };
                  const isBusy = busyPhone === u.phone;
                  const isConfirmingDelete = confirmDeletePhone === u.phone;

                  return (
                    <div
                      key={u.phone}
                      className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 transition-colors hover:border-slate-300"
                    >
                      {/* Top Header Row: Phone + Trader Name + Status */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-lg font-extrabold text-[#0F2D4A]">
                              {u.phone}
                            </span>
                            {u.traderName && (
                              <span className="text-sm font-extrabold text-slate-800">
                                — {u.traderName}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 text-xs font-bold text-slate-600">{daysText}</div>
                        </div>

                        <div
                          className={`rounded-xl px-3 py-1.5 text-xs font-extrabold ${
                            effStatus === 'lifetime'
                              ? 'bg-[#0F2D4A] text-white'
                              : effStatus === 'active'
                              ? 'bg-[#0F766E] text-white'
                              : effStatus === 'trial'
                              ? 'bg-amber-500 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {label}
                        </div>
                      </div>

                      {/* Device ID & Device Label */}
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
                        <div>
                          <span className="font-bold text-slate-500">معرّف الجهاز المربوط: </span>
                          <span className="font-mono-num font-extrabold text-slate-900">
                            {u.deviceId || 'غير مربوط (متاح لأي جهاز)'}
                          </span>
                        </div>
                        {u.deviceLabel && (
                          <span className="text-slate-500">{u.deviceLabel}</span>
                        )}
                      </div>

                      {/* Subscription Modifier Row */}
                      <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3">
                        <div className="mb-2 text-xs font-extrabold text-[#0F2D4A]">
                          تعديل المدة / تفعيل الاشتراك (بالساعات أو بالأيام):
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`نوع الاشتراك للرقم ${u.phone}`}
                            value={editState.subscriptionType}
                            onChange={(e) => {
                              const nextType = e.target.value as AdminSubscriptionType;
                              updateRowEdit(u.phone, {
                                subscriptionType: nextType,
                                days:
                                  editState.unit === 'hours'
                                    ? '3'
                                    : nextType === 'trial'
                                    ? '3'
                                    : '30',
                              });
                            }}
                            className="h-10 rounded-xl border-2 border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-900 focus:border-[#0F766E] focus:outline-none"
                          >
                            <option value="trial">فترة تجريبية</option>
                            <option value="active">اشتراك محدد المدة</option>
                            <option value="lifetime">مفتوح مدى الحياة</option>
                          </select>

                          {editState.subscriptionType !== 'lifetime' && (
                            <>
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min="0"
                                dir="ltr"
                                placeholder="أي عدد"
                                aria-label={`المدة للرقم ${u.phone}`}
                                value={editState.days}
                                onChange={(e) => updateRowEdit(u.phone, { days: e.target.value })}
                                className="font-mono-num h-10 w-20 rounded-xl border-2 border-slate-300 bg-slate-50 px-2 text-center text-sm font-extrabold text-slate-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                              />
                              <select
                                aria-label={`وحدة المدة للرقم ${u.phone}`}
                                value={editState.unit}
                                onChange={(e) => {
                                  const nextUnit = e.target.value as DurationUnit;
                                  updateRowEdit(u.phone, {
                                    unit: nextUnit,
                                    days:
                                      nextUnit === 'hours'
                                        ? '3'
                                        : editState.subscriptionType === 'trial'
                                        ? '3'
                                        : '30',
                                  });
                                }}
                                className="h-10 rounded-xl border-2 border-slate-300 bg-white px-2.5 text-xs font-extrabold text-slate-900 focus:border-[#0F766E] focus:outline-none"
                              >
                                <option value="hours">ساعة</option>
                                <option value="days">يوم</option>
                              </select>
                            </>
                          )}

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApplySubscription(u.phone)}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F766E] px-3.5 text-xs font-extrabold text-white transition-colors hover:bg-[#0D5E58] disabled:opacity-50"
                          >
                            <UserCheck className="h-4 w-4" />
                            <span>
                              {editState.subscriptionType === 'lifetime'
                                ? 'تفعيل مدى الحياة'
                                : 'تعيين المدة'}
                            </span>
                          </button>

                          {editState.subscriptionType !== 'lifetime' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAddExtraDays(u)}
                              className="inline-flex h-10 items-center gap-1 rounded-xl border-2 border-[#0F2D4A] bg-white px-3 text-xs font-extrabold text-[#0F2D4A] transition-colors hover:bg-[#0F2D4A] hover:text-white disabled:opacity-50"
                            >
                              <span>+ إضافة فوق المدة الحالية</span>
                            </button>
                          )}
                        </div>
                        <div className="mt-1.5 text-[11px] font-medium text-slate-500">
                          اكتب أي عدد ساعات أو أيام ثم اختر &quot;تعيين المدة&quot; لبدء عداد جديد أو &quot;+ إضافة فوق المدة الحالية&quot; لزيادة الرصيد المتبقي.
                        </div>
                      </div>

                      {/* One-click Action Buttons: Reset Device, Reset Password, Suspend, Delete */}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResetDevice(u.phone)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-[#0F2D4A] transition-colors hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Smartphone className="h-4 w-4 text-[#0F766E]" />
                          <span>تصفير / فك ربط الجهاز</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleResetPassword(u.phone)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50"
                        >
                          <KeyRound className="h-4 w-4 text-slate-600" />
                          <span>تصفير الرقم السري</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSuspend(u.phone)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
                        >
                          <Ban className="h-4 w-4" />
                          <span>إيقاف الحساب</span>
                        </button>

                        {!isConfirmingDelete ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeletePhone(u.phone)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-red-200 bg-red-50 px-3 py-1.5 text-xs font-extrabold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" />
                            <span>حذف الحساب</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 rounded-xl border-2 border-red-300 bg-red-50 px-2.5 py-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteUser(u.phone)}
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-red-700"
                            >
                              تأكيد الحذف النهائي
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePhone(null)}
                              className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                            >
                              إلغاء
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Always-accessible Apps Script Code Viewer & Copy Card */}
            <div className="mt-5 rounded-2xl border-2 border-slate-200 bg-slate-50 p-3.5 sm:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F2D4A] sm:text-sm">
                  <Code2 className="h-4 w-4 text-[#0F766E]" />
                  <span>كود Google Apps Script الكامل (Code.gs)</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyUpdatedScript(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F2D4A] px-3 py-1.5 text-xs font-extrabold text-white hover:bg-[#091E33]"
                  >
                    {copiedScript ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedScript ? 'تم النسخ' : 'نسخ الكود'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBottomCode((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100"
                  >
                    <span>{showBottomCode ? 'إخفاء الكود' : 'عرض الكود'}</span>
                    {showBottomCode ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {showBottomCode && (
                <div className="mt-3 space-y-2">
                  <div className="text-[11px] font-bold leading-5 text-slate-600">
                    من Google Sheets افتح: Extensions ← Apps Script ← استبدل الكود القديم بهذا الكود واحفظ ← Deploy ← Manage deployments ← تعديل ✏️ ← New version ← Deploy.
                  </div>
                  <pre
                    dir="ltr"
                    className="max-h-64 select-all overflow-auto rounded-xl border border-slate-300 bg-slate-950 p-3 text-left text-[11px] leading-5 text-emerald-200 font-mono"
                  >
                    {GOOGLE_APPS_SCRIPT_TEMPLATE}
                  </pre>
                </div>
              )}
            </div>

            {/* Supervisor account status note */}
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-extrabold text-[#0F2D4A]">
              <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
              <span>حساب المشرف: صلاحية كاملة مدى الحياة · مفتوح من أي جهاز بدون قيود</span>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
