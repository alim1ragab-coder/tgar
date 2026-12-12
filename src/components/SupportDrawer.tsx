import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Headset,
  KeyRound,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  UserCheck,
  X,
} from 'lucide-react';
import { oilLabService } from '../services/apiService';
import { SupportMessage, UserAccount } from '../types/oilLab';
import { formatArabicDate } from '../utils/calculations';

interface SupportDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  userPhone: string;
  deviceId: string;
  isSupervisor?: boolean;
  initialMessage?: string;
}

export function SupportDrawer({
  isOpen,
  onClose,
  userPhone,
  deviceId,
  isSupervisor = false,
  initialMessage = '',
}: SupportDrawerProps) {
  const [activeSection, setActiveSection] = useState<'tickets' | 'supervisor'>('tickets');
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [newMessage, setNewMessage] = useState(initialMessage);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [trialDaysDrafts, setTrialDaysDrafts] = useState<Record<string, string>>({});
  const [subDaysDrafts, setSubDaysDrafts] = useState<Record<string, string>>({});
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (initialMessage) {
      setNewMessage(initialMessage);
    }
  }, [initialMessage]);

  const loadData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const list = await oilLabService.getSupportMessages(userPhone || 'زائر');
      setMessages(list);
      if (isSupervisor) {
        const allUsers = await oilLabService.adminGetAllUsers(userPhone, silent);
        setUsers(allUsers);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadData(false);

    const handleFocus = () => {
      void loadData(true);
    };

    const handleVis = () => {
      if (document.visibilityState === 'visible') {
        void loadData(true);
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVis);
    const timer = window.setInterval(() => void loadData(true), 8_000);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVis);
      window.clearInterval(timer);
    };
  }, [isOpen, userPhone, isSupervisor]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim();
    if (!q) return users;
    return users.filter(
      (u) => u.phone.includes(q) || (u.deviceLabel || '').toLowerCase().includes(q.toLowerCase())
    );
  }, [users, userSearch]);

  if (!isOpen) return null;

  const notifyAction = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), 2600);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    setSending(true);
    try {
      await oilLabService.sendSupportMessage(userPhone || 'زائر', deviceId, newMessage);
      setNewMessage('');
      await loadData();
    } finally {
      setSending(false);
    }
  };

  const handleReplySubmit = async (ticketId: string) => {
    const text = replyDrafts[ticketId]?.trim();
    if (!text) return;
    await oilLabService.adminReplyTicket(userPhone, ticketId, text);
    setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
    await loadData();
    notifyAction('تم إرسال الرد بنجاح.');
  };

  const handleActivateUser = async (targetPhone: string, customDays?: number) => {
    const raw = customDays ?? Number.parseInt(subDaysDrafts[targetPhone] || '30', 10);
    const days = Number.isFinite(raw) && raw > 0 ? raw : 30;
    await oilLabService.adminActivateUser(userPhone, targetPhone, days);
    await loadData();
    notifyAction(`تم تفعيل اشتراك ${targetPhone} لمدة ${days} يوم.`);
  };

  const handleAddSubscriptionDays = async (u: UserAccount) => {
    const extra = Number.parseInt(subDaysDrafts[u.phone] || '30', 10);
    if (!Number.isFinite(extra) || extra < 1) return;
    const nowMs = Date.now();
    const curEnd = u.subscriptionEndsAt ? new Date(u.subscriptionEndsAt).getTime() : nowMs;
    const rem = Number.isFinite(curEnd) && curEnd > nowMs ? Math.ceil((curEnd - nowMs) / 86400000) : 0;
    const total = rem + extra;
    await oilLabService.adminActivateUser(userPhone, u.phone, total);
    await loadData();
    notifyAction(`تمت إضافة ${extra} يوم للاشتراك (الإجمالي: ${total} يوم).`);
  };

  const handleSetTrial = async (targetPhone: string, customDays?: number) => {
    const raw = customDays ?? Number.parseInt(trialDaysDrafts[targetPhone] || '3', 10);
    const days = Number.isFinite(raw) && raw >= 0 ? raw : 3;
    await oilLabService.adminSetTrialDays(userPhone, targetPhone, days);
    await loadData();
    notifyAction(
      days === 0
        ? `تم إنهاء الفترة التجريبية للرقم ${targetPhone}.`
        : `تم تحديد فترة تجربة ${days} أيام للرقم ${targetPhone}.`
    );
  };

  const handleAddTrialDays = async (u: UserAccount) => {
    const extra = Number.parseInt(trialDaysDrafts[u.phone] || '3', 10);
    if (!Number.isFinite(extra) || extra < 1) return;
    const nowMs = Date.now();
    const curEnd = u.trialEndsAt ? new Date(u.trialEndsAt).getTime() : nowMs;
    const rem = Number.isFinite(curEnd) && curEnd > nowMs ? Math.ceil((curEnd - nowMs) / 86400000) : 0;
    const total = rem + extra;
    await oilLabService.adminSetTrialDays(userPhone, u.phone, total);
    await loadData();
    notifyAction(`تمت إضافة ${extra} يوم للفترة التجريبية (الإجمالي: ${total} يوم).`);
  };

  const handleSuspendUser = async (targetPhone: string) => {
    await oilLabService.adminSuspendUser(userPhone, targetPhone);
    await loadData();
    notifyAction(`تم إيقاف حساب ${targetPhone}.`);
  };

  const handleResetDevice = async (targetPhone: string) => {
    await oilLabService.adminResetDevice(userPhone, targetPhone);
    await loadData();
    notifyAction(`تم فك ربط جهاز ${targetPhone}.`);
  };

  const handleResetPassword = async (targetPhone: string) => {
    await oilLabService.adminResetPassword(userPhone, targetPhone);
    await loadData();
    notifyAction(`تم تصفير الرقم السري للرقم ${targetPhone}.`);
  };

  const getUserExpirySummary = (u: UserAccount): string => {
    if (u.isSupervisor) return 'دائم (بدون فترة تجريبية · مفتوح على كل الأجهزة)';
    if (u.status === 'lifetime') return 'اشتراك مفتوح مدى الحياة (بدون تاريخ انتهاء)';
    if (u.status === 'suspended') return 'الحساب موقوف بواسطة المشرف';
    if (u.status === 'active' && u.subscriptionEndsAt) {
      const daysLeft = Math.ceil(
        (new Date(u.subscriptionEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      return daysLeft > 0
        ? `ينتهي الاشتراك بعد ${daysLeft} يوم (${formatArabicDate(u.subscriptionEndsAt)})`
        : 'انتهت مدة الاشتراك';
    }
    if (u.status === 'trial' && u.trialEndsAt) {
      const daysLeft = Math.ceil(
        (new Date(u.trialEndsAt).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      );
      return daysLeft > 0
        ? `متبقي ${daysLeft} يوم في التجربة (${formatArabicDate(u.trialEndsAt)})`
        : 'انتهت الفترة التجريبية';
    }
    return 'الحساب منتهي وبحاجة لتفعيل';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-lg flex-col border-r border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-slate-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/12 text-[#0F766E]">
              <Headset className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                {isSupervisor ? 'لوحة المشرف والدعم الفني' : 'الدعم الفني'}
              </h2>
              <p className="text-xs text-slate-500">
                {isSupervisor
                  ? 'التحكم الكامل في حسابات التجار، التجربة، الاشتراكات، والأجهزة'
                  : 'تفعيل الاشتراكات، فك ربط الأجهزة، والرد على الاستفسارات'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="إغلاق الدعم الفني"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isSupervisor && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-200/80 p-1">
              <button
                type="button"
                onClick={() => setActiveSection('tickets')}
                className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSection === 'tickets'
                    ? 'bg-[#0F2D4A] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                رسائل الدعم الفني ({messages.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveSection('supervisor')}
                className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  activeSection === 'supervisor'
                    ? 'bg-[#0F766E] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                إدارة التجار ({users.length})
              </button>
            </div>
          </div>
        )}

        {actionFeedback && (
          <div className="flex items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-5 py-2.5 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{actionFeedback}</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-5 py-5">
          {activeSection === 'tickets' ? (
            <div className="space-y-6">
              {!isSupervisor && (
                <form
                  onSubmit={handleSend}
                  className="space-y-3 rounded-2xl border-2 border-slate-200 bg-slate-50 p-4"
                >
                  <label htmlFor="support-msg-input" className="block text-sm font-extrabold text-slate-900">
                    إرسال رسالة إلى فريق الدعم الفني
                  </label>
                  <textarea
                    id="support-msg-input"
                    rows={3}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder="اكتب طلب التفعيل أو طلب نقل الحساب لجهاز جديد أو أي استفسار..."
                    className="w-full rounded-xl border-2 border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0F766E] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/15"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono-num text-xs text-slate-500">
                      الجهاز: {deviceId}
                    </span>
                    <button
                      type="submit"
                      disabled={sending || !newMessage.trim()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F766E] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0D5E58] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      <span>{sending ? 'جاري الإرسال...' : 'إرسال الرسالة'}</span>
                    </button>
                  </div>
                </form>
              )}

              <div>
                <h3 className="mb-3 text-sm font-extrabold text-slate-900">
                  {isSupervisor ? 'جميع تذاكر الدعم الفني' : 'سجل الرسائل والردود'}
                </h3>

                {loading ? (
                  <div className="space-y-3">
                    <div className="h-24 rounded-xl bg-slate-100" />
                    <div className="h-24 rounded-xl bg-slate-100" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                    لا توجد رسائل دعم فني مسجلة حتى الآن.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {messages.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border-2 border-slate-200 bg-white p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-bold text-slate-900">
                              {item.userPhone}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatArabicDate(item.createdAt)}</span>
                          </div>
                          <span
                            className={`font-bold ${
                              item.status === 'replied' ? 'text-[#0F766E]' : 'text-[#0F2D4A]'
                            }`}
                          >
                            {item.status === 'replied' ? 'تم الرد' : 'قيد المراجعة'}
                          </span>
                        </div>

                        <p className="mt-2.5 text-sm leading-6 text-slate-900">{item.message}</p>

                        {item.reply && (
                          <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                            <div className="flex items-center justify-between text-xs text-emerald-800">
                              <span className="font-bold">رد الدعم الفني</span>
                              {item.repliedAt && <span>{formatArabicDate(item.repliedAt)}</span>}
                            </div>
                            <p className="mt-1.5 text-sm leading-6 text-slate-800">{item.reply}</p>
                          </div>
                        )}

                        {isSupervisor && (
                          <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                            <input
                              type="text"
                              value={replyDrafts[item.id] ?? ''}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              placeholder="اكتب الرد للمستخدم هنا..."
                              className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-[#0F2D4A] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleReplySubmit(item.id)}
                              className="min-h-[40px] rounded-xl bg-[#0F2D4A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#091E33] whitespace-nowrap"
                            >
                              إرسال الرد
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Search Users */}
              <div className="relative">
                <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="ابحث برقم تليفون التاجر..."
                  className="min-h-[42px] w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-sm font-medium text-slate-900 focus:border-[#0F2D4A] focus:bg-white focus:outline-none"
                />
              </div>

              {filteredUsers.map((u) => (
                <div
                  key={u.phone}
                  className="rounded-2xl border-2 border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num text-base font-extrabold text-[#0F2D4A]">
                        {u.phone}
                      </span>
                      {u.traderName && (
                        <span className="text-xs font-extrabold text-slate-700">({u.traderName})</span>
                      )}
                      <span aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-bold ${
                          u.isSupervisor || u.status === 'lifetime'
                            ? 'text-[#0F2D4A]'
                            : u.status === 'active'
                            ? 'text-[#0F766E]'
                            : u.status === 'trial'
                            ? 'text-amber-700'
                            : 'text-red-700'
                        }`}
                      >
                        {u.isSupervisor
                          ? 'مشرف النظام'
                          : u.status === 'lifetime'
                          ? 'مفتوح مدى الحياة'
                          : u.status === 'active'
                          ? 'اشتراك مفعّل'
                          : u.status === 'trial'
                          ? 'فترة تجربة'
                          : u.status === 'suspended'
                          ? 'موقوف'
                          : 'منتهي'}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500">{u.deviceLabel}</span>
                  </div>

                  <div className="mt-1.5 text-xs font-semibold text-slate-600">
                    {getUserExpirySummary(u)}
                  </div>

                  {!u.isSupervisor && (
                    <div className="mt-1 font-mono-num text-xs text-slate-500">
                      معرّف الجهاز: {u.deviceId || 'غير مربوط (جاهز لتسجيل جهاز)'}
                    </div>
                  )}

                  {!u.isSupervisor ? (
                    <div className="mt-3 space-y-3 border-t-2 border-slate-100 pt-3">
                      {/* Paid Subscription Control */}
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
                        <div className="mb-2 text-xs font-extrabold text-[#0F766E]">
                          تحديد أو إضافة أي عدد أيام للاشتراك المحدود
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            dir="ltr"
                            placeholder="أي عدد"
                            value={subDaysDrafts[u.phone] ?? '30'}
                            onChange={(e) =>
                              setSubDaysDrafts((prev) => ({ ...prev, [u.phone]: e.target.value }))
                            }
                            className="font-mono-num h-9 w-20 rounded-lg border border-emerald-300 bg-white px-2 text-center text-sm font-bold text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleActivateUser(u.phone)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#0F766E] px-3 text-xs font-bold text-white hover:bg-[#0D5E58]"
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>تعيين المدة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddSubscriptionDays(u)}
                            className="h-9 rounded-lg border border-emerald-400 bg-white px-2.5 text-xs font-bold text-[#0F766E] hover:bg-emerald-50"
                          >
                            + إضافة
                          </button>
                        </div>
                      </div>

                      {/* Trial Period Control */}
                      <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-2.5">
                        <div className="mb-2 text-xs font-extrabold text-amber-900">
                          تحديد أو إضافة أي عدد أيام للفترة التجريبية
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            dir="ltr"
                            placeholder="أي عدد"
                            value={trialDaysDrafts[u.phone] ?? '3'}
                            onChange={(e) =>
                              setTrialDaysDrafts((prev) => ({ ...prev, [u.phone]: e.target.value }))
                            }
                            className="font-mono-num h-9 w-20 rounded-lg border border-amber-300 bg-white px-2 text-center text-sm font-bold text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => handleSetTrial(u.phone)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#0F2D4A] px-3 text-xs font-bold text-white hover:bg-[#091E33]"
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            <span>تعيين التجربة</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAddTrialDays(u)}
                            className="h-9 rounded-lg border border-amber-400 bg-white px-2.5 text-xs font-bold text-amber-900 hover:bg-amber-50"
                          >
                            + إضافة
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSetTrial(u.phone, 0)}
                            className="h-9 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-bold text-red-700 hover:bg-red-50"
                          >
                            إنهاء
                          </button>
                        </div>
                      </div>

                      {/* Device, Password, Suspend Controls */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleResetDevice(u.phone)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                        >
                          <Smartphone className="h-3.5 w-3.5" />
                          <span>فك ربط الجهاز</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetPassword(u.phone)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-[#0F2D4A] hover:bg-slate-50"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>تصفير الرقم السري</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSuspendUser(u.phone)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100"
                        >
                          <Ban className="h-3.5 w-3.5" />
                          <span>إيقاف الحساب</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F2D4A]">
                      <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
                      <span>حساب المشرف — دخول مفتوح بدون فترة تجريبية أو قيد جهاز</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
