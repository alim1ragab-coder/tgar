import {
  AdminSubscriptionType,
  CompanySettings,
  ConnectionConfig,
  LoginOutcome,
  OilAnalysisRecord,
  SupportMessage,
  UserAccount,
} from '../types/oilLab';
import { normalizePhoneNumber } from '../utils/calculations';
import { hashPassword } from '../utils/crypto';
import { trackActivity } from '../utils/activityBus';

const ADMIN_PHONE = '01276341407';
const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbz0wG9gLIYS1BZUhbDgoWEXEvZoki_bgpKakSD4lx7vsnzTahQdfahv3S9Ma_J61uy7/exec';
const PREVIOUS_DEFAULT_URLS = [
  'https://script.google.com/macros/s/AKfycbzXcxdcnQ5_z2EL3ZrRx2FNRij0hPUsfTbab4La8yFfTi4MDpnkFMVgIAlRZy3R245g/exec',
  'https://script.google.com/macros/s/AKfycbzcfbKZXtHrR14EyCnwnQrvPNp7gxavBv2VOm8CEcR9mkmsslgG5RUVLmF3Hj69Ua7x/exec',
];

const STORAGE_KEYS = {
  users: 'oil_lab_users_v1',
  analyses: 'oil_lab_analyses_v1',
  support: 'oil_lab_support_v1',
  sessionPhone: 'oil_lab_session_phone_v1',
  sessionUser: 'oil_lab_session_user_v1',
  companyProfiles: 'oil_lab_company_profiles_v1',
  connectionConfig: 'oil_lab_connection_config_v1',
  localPasswords: 'oil_lab_local_pw_v1',
};

const ENV_APPS_SCRIPT_URL =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_APPS_SCRIPT_URL
    ? String(import.meta.env.VITE_APPS_SCRIPT_URL).trim()
    : '';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function getConnectionConfig(): ConnectionConfig {
  const activeUrl = ENV_APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL;
  const saved = readJson<ConnectionConfig | null>(STORAGE_KEYS.connectionConfig, null);
  if (saved) {
    if (saved.mode === 'local') return saved;
    if (saved.appsScriptUrl) {
      if (PREVIOUS_DEFAULT_URLS.includes(saved.appsScriptUrl)) {
        const migrated: ConnectionConfig = { mode: 'apps_script', appsScriptUrl: activeUrl };
        writeJson(STORAGE_KEYS.connectionConfig, migrated);
        return migrated;
      }
      return saved;
    }
  }
  return { mode: 'apps_script', appsScriptUrl: activeUrl };
}

export function saveConnectionConfig(config: ConnectionConfig): void {
  writeJson(STORAGE_KEYS.connectionConfig, config);
}

export function getSavedSessionPhone(): string | null {
  try {
    const fromStorage = localStorage.getItem(STORAGE_KEYS.sessionPhone);
    if (fromStorage) return fromStorage;
  } catch {
    // Ignore
  }
  if (typeof document !== 'undefined') {
    try {
      const match = document.cookie.match(/(?:^|;\s*)oil_lab_sess_phone=([^;]+)/);
      if (match) {
        const val = decodeURIComponent(match[1]);
        if (val) {
          try {
            localStorage.setItem(STORAGE_KEYS.sessionPhone, val);
          } catch {
            // Ignore
          }
          return val;
        }
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

export function setSavedSessionPhone(phone: string | null): void {
  try {
    if (phone) {
      localStorage.setItem(STORAGE_KEYS.sessionPhone, phone);
    } else {
      localStorage.removeItem(STORAGE_KEYS.sessionPhone);
    }
  } catch {
    // Ignore
  }
  if (typeof document !== 'undefined') {
    try {
      if (phone) {
        const expires = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
        document.cookie = `oil_lab_sess_phone=${encodeURIComponent(phone)}; expires=${expires}; path=/; SameSite=Lax`;
      } else {
        document.cookie = 'oil_lab_sess_phone=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax';
      }
    } catch {
      // Ignore
    }
  }
}

export function getSavedSessionUser(): UserAccount | null {
  const saved = readJson<UserAccount | null>(STORAGE_KEYS.sessionUser, null);
  if (!saved || !saved.phone) return null;
  const norm = normalizePhoneNumber(saved.phone) || saved.phone;
  return {
    ...saved,
    phone: norm,
    isSupervisor: saved.isSupervisor || norm === ADMIN_PHONE,
  };
}

export function setSavedSessionUser(user: UserAccount | null): void {
  try {
    if (user) {
      writeJson(STORAGE_KEYS.sessionUser, user);
    } else {
      localStorage.removeItem(STORAGE_KEYS.sessionUser);
    }
  } catch {
    // Ignore
  }
}

function getLocalPasswordMap(): Record<string, string> {
  return readJson<Record<string, string>>(STORAGE_KEYS.localPasswords, {});
}

function setLocalPasswordHash(phone: string, passwordHash: string): void {
  const map = getLocalPasswordMap();
  if (passwordHash) {
    map[phone] = passwordHash;
  } else {
    delete map[phone];
  }
  writeJson(STORAGE_KEYS.localPasswords, map);
}

function seedLocalStoreIfNeeded(): void {
  const existingUsers = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
  if (existingUsers.length === 0) {
    const now = Date.now();
    const pastCreated = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();

    const seedUsers: UserAccount[] = [
      {
        phone: ADMIN_PHONE,
        deviceId: '',
        deviceLabel: 'حساب المشرف (دخول مفتوح من أي جهاز)',
        status: 'active',
        createdAt: pastCreated,
        trialEndsAt: '',
        isSupervisor: true,
        lastLoginAt: new Date(now).toISOString(),
      },
    ];
    writeJson(STORAGE_KEYS.users, seedUsers);
  }

  const existingSupport = readJson<SupportMessage[]>(STORAGE_KEYS.support, []);
  if (existingSupport.length === 0) {
    const sampleTicket: SupportMessage = {
      id: 'SUP-SAMPLE-101',
      userPhone: '01012345678',
      deviceId: 'OIL-DEMO-1122-3344',
      message: 'مرحباً، أرغب في تفعيل الاشتراك الشهري لحساب المعمل الخاص بشركتنا.',
      reply: 'أهلاً بك، تم استلام طلبك بنجاح وجارٍ مراجعة وتفعيل الحساب عبر الدعم الفني.',
      status: 'replied',
      createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(),
      repliedAt: new Date(Date.now() - 15 * 60 * 60 * 1000).toISOString(),
    };
    writeJson(STORAGE_KEYS.support, [sampleTicket]);
  }
}

function seedStarterAnalysesForUser(phone: string): void {
  const all = readJson<OilAnalysisRecord[]>(STORAGE_KEYS.analyses, []);
  const userHasRecords = all.some((item) => item.userPhone === phone);
  if (userHasRecords) return;

  const now = Date.now();
  const starterRecords: OilAnalysisRecord[] = [
    {
      id: `ANL-SEED-${now}-1`,
      userPhone: phone,
      companyName: 'شركة النيل لتكرير الزيوت',
      createdAt: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      settings: {
        acidAllowance: 3,
        moistureSedimentAllowance: 2,
        discountRatePerTon: 10,
      },
      acidityPercent: 4.2,
      emptyWeight: 52.4,
      fullWeight: 102.4,
      afterBoilingWeight: 101.2,
      sedimentWeight: 52.65,
      moisturePercent: 2.4,
      sedimentPercent: 0.5,
      quantityKg: 24500,
      pricePerKg: 42.5,
      acidExcess: 1.2,
      moistureSedimentExcess: 0.9,
      totalExcess: 2.1,
      discountPerTonKg: 21,
      totalDeductedKg: 514.5,
      netQuantityKg: 23985.5,
      totalPriceBeforeDiscount: 1041250,
      totalPriceAfterDiscount: 1019383.75,
    },
    {
      id: `ANL-SEED-${now}-2`,
      userPhone: phone,
      companyName: 'مصنع الدلتا للزيوت النباتية',
      createdAt: new Date(now - 26 * 60 * 60 * 1000).toISOString(),
      settings: {
        acidAllowance: 2.5,
        moistureSedimentAllowance: 1.5,
        discountRatePerTon: 10,
      },
      acidityPercent: 3.1,
      emptyWeight: 48.0,
      fullWeight: 98.0,
      afterBoilingWeight: 97.3,
      sedimentWeight: 48.2,
      moisturePercent: 1.4,
      sedimentPercent: 0.4,
      quantityKg: 18000,
      pricePerKg: 44,
      acidExcess: 0.6,
      moistureSedimentExcess: 0.3,
      totalExcess: 0.9,
      discountPerTonKg: 9,
      totalDeductedKg: 162,
      netQuantityKg: 17838,
      totalPriceBeforeDiscount: 792000,
      totalPriceAfterDiscount: 784872,
    },
  ];

  writeJson(STORAGE_KEYS.analyses, [...starterRecords, ...all]);
}

async function callAppsScript<T>(action: string, payload: Record<string, unknown>): Promise<T> {
  const config = getConnectionConfig();
  if (config.mode !== 'apps_script' || !config.appsScriptUrl) {
    throw new Error('Apps Script URL is not configured');
  }

  const response = await fetch(config.appsScriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({ action, ...payload }),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

function evaluateUserAccess(user: UserAccount, deviceId: string): LoginOutcome {
  const normalizedPhone = normalizePhoneNumber(user.phone) || user.phone;
  const normalizedUser: UserAccount = { ...user, phone: normalizedPhone };
  // حساب المشرف بدون فترة تجريبية ويفتح من أي جهاز بدون قيد
  if (normalizedUser.isSupervisor || normalizedPhone === ADMIN_PHONE) {
    return {
      ok: true,
      user: {
        ...normalizedUser,
        isSupervisor: true,
        status: 'active',
        deviceId: '',
        trialEndsAt: '',
      },
      isNewUser: false,
      passwordVerified: true,
    };
  }

  if (user.status === 'suspended') {
    return {
      ok: false,
      reason: 'account_suspended',
      user,
    };
  }

  if (user.deviceId && user.deviceId !== deviceId) {
    return {
      ok: false,
      reason: 'device_mismatch',
      user,
      currentDeviceId: deviceId,
    };
  }

  if (user.status === 'lifetime') {
    return { ok: true, user, isNewUser: false, passwordVerified: true };
  }

  const now = Date.now();
  if (user.status === 'active') {
    if (user.subscriptionEndsAt && now > new Date(user.subscriptionEndsAt).getTime()) {
      return {
        ok: false,
        reason: 'trial_expired',
        user: { ...user, status: 'expired' },
      };
    }
    return { ok: true, user, isNewUser: false, passwordVerified: true };
  }

  if (user.status === 'trial') {
    const trialEndsMs = new Date(user.trialEndsAt).getTime();
    if (!Number.isFinite(trialEndsMs) || now > trialEndsMs) {
      return {
        ok: false,
        reason: 'trial_expired',
        user: { ...user, status: 'expired' },
      };
    }
    return { ok: true, user, isNewUser: false, passwordVerified: true };
  }

  return {
    ok: false,
    reason: 'trial_expired',
    user,
  };
}

export const oilLabService = {
  async loginWithPhone(
    rawPhone: string,
    password: string,
    deviceId: string,
    deviceLabel: string
  ): Promise<LoginOutcome> {
    return trackActivity('جاري تسجيل الدخول والتحقق من الحساب...', async () => {
    const phone = normalizePhoneNumber(rawPhone);
    if (phone.length < 8 || phone.length > 15) {
      return {
        ok: false,
        reason: 'invalid_phone',
        message: 'يرجى إدخال رقم تليفون صحيح (مثال: 01012345678).',
      };
    }

    const cleanPassword = password.trim();
    if (cleanPassword.length < 4) {
      return {
        ok: false,
        reason: 'invalid_credentials',
        message: 'الرقم السري يجب أن يتكون من 4 أرقام أو أحرف على الأقل.',
      };
    }

    const passwordHash = await hashPassword(cleanPassword);
    const config = getConnectionConfig();
    const isAdminLogin = phone === ADMIN_PHONE;

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        // التحقق المسبق قبل طلب الدخول لمنع إنشاء أي حساب تلقائياً للتجار غير المضافين من المشرف
        if (!isAdminLogin) {
          const statusCheck = await callAppsScript<LoginOutcome>('checkStatus', {
            phone,
            deviceId,
          });
          if (!statusCheck.ok && statusCheck.reason === 'invalid_phone') {
            return {
              ok: false,
              reason: 'account_not_found',
              message: 'هذا الرقم غير مسجل في النظام. يتم إضافة وتفعيل الحسابات عن طريق الإدارة فقط.',
            };
          }
        }

        let remote = await callAppsScript<LoginOutcome>('login', {
          phone,
          passwordHash,
          authMode: 'login',
          deviceId: isAdminLogin ? '' : deviceId,
          deviceLabel,
        });

        // حظر أي حساب جديد يتم إنشاؤه تلقائياً لغير المشرف (حماية إضافية)
        if (remote.ok && remote.isNewUser && !isAdminLogin) {
          return {
            ok: false,
            reason: 'account_not_found',
            message: 'هذا الرقم غير مسجل في النظام. يتم إضافة وتفعيل الحسابات عن طريق الإدارة فقط.',
          };
        }

        // إذا كان رقم المشرف غير مسجل بعد في Google Sheets ودخل عبر صفحة الدخول، نسجله تلقائياً كمشرف
        if (isAdminLogin && !remote.ok && remote.reason === 'account_not_found') {
          remote = await callAppsScript<LoginOutcome>('login', {
            phone,
            passwordHash,
            authMode: 'register',
            deviceId: '',
            deviceLabel,
          });
        }

        if (remote.ok && isAdminLogin) {
          remote = {
            ...remote,
            user: {
              ...remote.user,
              isSupervisor: true,
              status: 'active',
              deviceId: '',
              trialEndsAt: '',
            },
          };
        }

        if (!remote.ok && isAdminLogin && remote.reason === 'device_mismatch') {
          remote = {
            ok: true,
            user: {
              ...remote.user,
              isSupervisor: true,
              status: 'active',
              deviceId: '',
              trialEndsAt: '',
            },
            isNewUser: false,
            passwordVerified: true,
          };
        }

        // Bridge check if remote Code.gs hasn't been updated to enforce passwordHash yet
        if (remote.ok && !remote.passwordVerified) {
          const pwMap = getLocalPasswordMap();
          const savedHash = pwMap[phone];
          if (!savedHash) {
            setLocalPasswordHash(phone, passwordHash);
          } else if (savedHash !== passwordHash) {
            return {
              ok: false,
              reason: 'invalid_credentials',
              message: 'رقم التليفون أو الرقم السري غير صحيح.',
            };
          }
        } else if (remote.ok && remote.passwordVerified) {
          setLocalPasswordHash(phone, passwordHash);
        }

        if (remote.ok) {
          remote = {
            ...remote,
            user: {
              ...remote.user,
              phone: normalizePhoneNumber(remote.user.phone) || phone,
            },
          };
          setSavedSessionPhone(phone);
          setSavedSessionUser(remote.user);
        } else if ('user' in remote && remote.user) {
          remote = {
            ...remote,
            user: {
              ...remote.user,
              phone: normalizePhoneNumber(remote.user.phone) || phone,
            },
          };
        }
        return remote;
      } catch (err) {
        console.warn('Apps Script login error:', err);
        if (!isAdminLogin) {
          return {
            ok: false,
            reason: 'invalid_credentials',
            message: 'تعذر الاتصال بخادم الحسابات حالياً. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى.',
          };
        }
      }
    }

    seedLocalStoreIfNeeded();
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const nowIso = new Date().toISOString();
    const existingIndex = users.findIndex((u) => u.phone === phone);

    if (existingIndex === -1) {
      if (!isAdminLogin) {
        return {
          ok: false,
          reason: 'account_not_found',
          message: 'هذا الرقم غير مسجل في النظام. يتم إضافة وتفعيل الحسابات عن طريق الإدارة فقط.',
        };
      }

      const newUser: UserAccount = {
        phone,
        deviceId: '',
        deviceLabel: 'حساب المشرف (دخول مفتوح من أي جهاز)',
        status: 'active',
        createdAt: nowIso,
        trialEndsAt: '',
        isSupervisor: true,
        lastLoginAt: nowIso,
        passwordHash,
      };
      users.push(newUser);
      writeJson(STORAGE_KEYS.users, users);
      setLocalPasswordHash(phone, passwordHash);
      seedStarterAnalysesForUser(phone);
      setSavedSessionPhone(phone);
      setSavedSessionUser(newUser);
      return { ok: true, user: newUser, isNewUser: true, passwordVerified: true };
    }

    const existingUser = users[existingIndex];
    const pwMap = getLocalPasswordMap();
    const storedHash = existingUser.passwordHash || pwMap[phone];

    if (!storedHash) {
      existingUser.passwordHash = passwordHash;
      setLocalPasswordHash(phone, passwordHash);
    } else if (storedHash !== passwordHash) {
      return {
        ok: false,
        reason: 'invalid_credentials',
        message: 'رقم التليفون أو الرقم السري غير صحيح.',
      };
    }

    if (!existingUser.deviceId && !isAdminLogin && !existingUser.isSupervisor) {
      existingUser.deviceId = deviceId;
      existingUser.deviceLabel = deviceLabel;
    }

    const outcome = evaluateUserAccess(existingUser, deviceId);
    if (outcome.ok) {
      users[existingIndex] = {
        ...outcome.user,
        passwordHash: existingUser.passwordHash || passwordHash,
        deviceId: isAdminLogin || existingUser.isSupervisor ? '' : existingUser.deviceId || deviceId,
        deviceLabel: isAdminLogin ? 'حساب المشرف (دخول مفتوح من أي جهاز)' : deviceLabel,
        lastLoginAt: nowIso,
      };
      writeJson(STORAGE_KEYS.users, users);
      seedStarterAnalysesForUser(phone);
      setSavedSessionPhone(phone);
      setSavedSessionUser(users[existingIndex]);
      return { ok: true, user: users[existingIndex], isNewUser: false, passwordVerified: true };
    }

    if (outcome.reason === 'trial_expired' && existingUser.status === 'trial') {
      users[existingIndex] = { ...existingUser, status: 'expired' };
      writeJson(STORAGE_KEYS.users, users);
    }
    return outcome;
    });
  },

  async checkAccountStatus(phone: string, deviceId: string): Promise<LoginOutcome> {
    const normalized = normalizePhoneNumber(phone);
    const config = getConnectionConfig();

    const supervisorFallback = (): Extract<LoginOutcome, { ok: true }> => {
      const cached = getSavedSessionUser();
      const supUser: UserAccount = {
        phone: ADMIN_PHONE,
        deviceId: '',
        deviceLabel: cached?.deviceLabel || 'حساب المشرف (دخول مفتوح من أي جهاز)',
        status: 'active',
        createdAt: cached?.createdAt || new Date().toISOString(),
        trialEndsAt: '',
        isSupervisor: true,
        lastLoginAt: new Date().toISOString(),
      };
      setSavedSessionUser(supUser);
      return { ok: true, user: supUser, isNewUser: false };
    };

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<LoginOutcome>('checkStatus', {
          phone: normalized,
          deviceId: normalized === ADMIN_PHONE ? '' : deviceId,
        });
        if (normalized === ADMIN_PHONE) {
          if (res.ok) {
            const supUser: UserAccount = {
              ...res.user,
              phone: normalized,
              isSupervisor: true,
              status: 'active',
              deviceId: '',
              trialEndsAt: '',
            };
            setSavedSessionUser(supUser);
            return { ...res, user: supUser };
          }
          // لا يتم تسجيل خروج المشرف تلقائياً أبداً حتى لو كان السجل في الشيت قديماً بدون صفر بادئ
          return supervisorFallback();
        }
        if (res.ok && res.user) {
          const evaluated = evaluateUserAccess(
            { ...res.user, phone: normalizePhoneNumber(res.user.phone) || normalized },
            deviceId
          );
          if (evaluated.ok) {
            setSavedSessionUser(evaluated.user);
          }
          return evaluated;
        }
        if ('user' in res && res.user) {
          return {
            ...res,
            user: {
              ...res.user,
              phone: normalizePhoneNumber(res.user.phone) || normalized,
            },
          };
        }
        return res;
      } catch (err) {
        console.warn('Apps Script checkStatus fallback error:', err);
        if (normalized === ADMIN_PHONE) {
          return supervisorFallback();
        }
        // عند انقطاع الإنترنت المؤقت نُبقي جلسة المستخدم المحفوظة ما لم ينتهِ وقتها محلياً
        const cached = getSavedSessionUser();
        if (cached && normalizePhoneNumber(cached.phone) === normalized) {
          return evaluateUserAccess(cached, deviceId);
        }
      }
    }

    if (normalized === ADMIN_PHONE) {
      return supervisorFallback();
    }

    seedLocalStoreIfNeeded();
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const found = users.find((u) => normalizePhoneNumber(u.phone) === normalized);
    if (!found) {
      return {
        ok: false,
        reason: 'invalid_phone',
        message: 'لم يتم العثور على الحساب.',
      };
    }
    const localEval = evaluateUserAccess(found, deviceId);
    if (localEval.ok) {
      setSavedSessionUser(localEval.user);
    }
    return localEval;
  },

  async getAnalyses(phone: string, silent = false): Promise<OilAnalysisRecord[]> {
    const run = async (): Promise<OilAnalysisRecord[]> => {
    const normalized = normalizePhoneNumber(phone);
    const isAdmin = normalized === ADMIN_PHONE;
    const config = getConnectionConfig();

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{
          ok: boolean;
          records: OilAnalysisRecord[];
          includesAllTraders?: boolean;
        }>('getAnalyses', {
          phone: normalized,
        });

        if (res.ok && Array.isArray(res.records)) {
          if (!isAdmin) {
            // التاجر العادي يرى سجلاته فقط ولا يرى أي سجل لتاجر آخر
            return res.records
              .filter((r) => normalizePhoneNumber(r.userPhone) === normalized)
              .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
          }

          // المشرف يرى سجلات كل التجار
          if (res.includesAllTraders) {
            return res.records.sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          }

          // توافق مع النسخة السابقة من Code.gs: نجلب سجلات جميع المستخدمين المسجلين
          const allUsers = await this.adminGetAllUsers(normalized, true);
          const otherPhones = allUsers
            .map((u) => normalizePhoneNumber(u.phone))
            .filter((p) => p && p !== normalized);

          const otherResponses = await Promise.all(
            otherPhones.map((p) =>
              callAppsScript<{ ok: boolean; records: OilAnalysisRecord[] }>('getAnalyses', {
                phone: p,
              }).catch(() => ({ ok: false, records: [] as OilAnalysisRecord[] }))
            )
          );

          const mergedMap = new Map<string, OilAnalysisRecord>();
          for (const rec of res.records) {
            mergedMap.set(rec.id, rec);
          }
          for (const other of otherResponses) {
            if (other.ok && Array.isArray(other.records)) {
              for (const rec of other.records) {
                mergedMap.set(rec.id, rec);
              }
            }
          }

          return Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        }
      } catch (err) {
        console.warn('Apps Script getAnalyses fallback:', err);
      }
    }

    const all = readJson<OilAnalysisRecord[]>(STORAGE_KEYS.analyses, []);
    if (isAdmin) {
      return all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return all
      .filter((r) => normalizePhoneNumber(r.userPhone) === normalized)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    };

    return silent ? run() : trackActivity('جاري تحميل السجلات...', run);
  },

  async saveAnalysis(record: OilAnalysisRecord): Promise<OilAnalysisRecord> {
    return trackActivity(
      'جاري حفظ السجل...',
      async () => {
        const config = getConnectionConfig();
        if (config.mode === 'apps_script' && config.appsScriptUrl) {
          try {
            await callAppsScript('saveAnalysis', { record });
          } catch (err) {
            console.warn('Apps Script saveAnalysis fallback:', err);
          }
        }

        const all = readJson<OilAnalysisRecord[]>(STORAGE_KEYS.analyses, []);
        writeJson(STORAGE_KEYS.analyses, [record, ...all]);
        this.saveCompanyProfile(record.companyName, record.settings);
        return record;
      },
      'تم الحفظ بنجاح'
    );
  },

  async deleteAnalysis(id: string, requesterPhone: string, ownerPhone?: string): Promise<void> {
    return trackActivity(
      'جاري حذف السجل...',
      async () => {
        const normalizedRequester = normalizePhoneNumber(requesterPhone);
        const isAdmin = normalizedRequester === ADMIN_PHONE;
        const effectivePhone = isAdmin && ownerPhone ? normalizePhoneNumber(ownerPhone) : normalizedRequester;
        const config = getConnectionConfig();

        if (config.mode === 'apps_script' && config.appsScriptUrl) {
          try {
            await callAppsScript('deleteAnalysis', {
              id,
              phone: effectivePhone,
              adminPhone: isAdmin ? normalizedRequester : undefined,
            });
          } catch (err) {
            console.warn('Apps Script deleteAnalysis fallback:', err);
          }
        }

        const all = readJson<OilAnalysisRecord[]>(STORAGE_KEYS.analyses, []);
        writeJson(
          STORAGE_KEYS.analyses,
          all.filter((r) => {
            if (r.id !== id) return true;
            if (isAdmin) return false;
            return normalizePhoneNumber(r.userPhone) !== normalizedRequester;
          })
        );
      },
      'تم حذف السجل'
    );
  },

  getCompanyProfiles(): Record<string, CompanySettings> {
    return readJson<Record<string, CompanySettings>>(STORAGE_KEYS.companyProfiles, {});
  },

  saveCompanyProfile(companyName: string, settings: CompanySettings): void {
    const clean = companyName.trim();
    if (!clean) return;
    const profiles = this.getCompanyProfiles();
    profiles[clean] = { ...settings };
    writeJson(STORAGE_KEYS.companyProfiles, profiles);
  },

  deleteCompanyProfile(companyName: string): void {
    const clean = companyName.trim();
    if (!clean) return;
    const profiles = this.getCompanyProfiles();
    if (clean in profiles) {
      delete profiles[clean];
      writeJson(STORAGE_KEYS.companyProfiles, profiles);
    }
  },

  async getSupportMessages(phone: string): Promise<SupportMessage[]> {
    const normalized = normalizePhoneNumber(phone);
    const config = getConnectionConfig();

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; messages: SupportMessage[] }>(
          'getSupportMessages',
          { phone: normalized }
        );
        if (res.ok && Array.isArray(res.messages)) {
          return res.messages;
        }
      } catch (err) {
        console.warn('Apps Script getSupportMessages fallback:', err);
      }
    }

    seedLocalStoreIfNeeded();
    const all = readJson<SupportMessage[]>(STORAGE_KEYS.support, []);
    if (normalized === ADMIN_PHONE) {
      return all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return all
      .filter((m) => m.userPhone === normalized)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async sendSupportMessage(
    phone: string,
    deviceId: string,
    message: string
  ): Promise<SupportMessage> {
    return trackActivity(
      'جاري إرسال الرسالة...',
      async () => {
        const normalized = normalizePhoneNumber(phone) || 'زائر';
        const item: SupportMessage = {
          id: `SUP-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
          userPhone: normalized,
          deviceId,
          message: message.trim(),
          status: 'open',
          createdAt: new Date().toISOString(),
        };

        const config = getConnectionConfig();
        if (config.mode === 'apps_script' && config.appsScriptUrl) {
          try {
            await callAppsScript('sendSupportMessage', { ...item });
          } catch (err) {
            console.warn('Apps Script sendSupportMessage fallback:', err);
          }
        }

        const all = readJson<SupportMessage[]>(STORAGE_KEYS.support, []);
        writeJson(STORAGE_KEYS.support, [item, ...all]);
        return item;
      },
      'تم إرسال الرسالة'
    );
  },

  // Admin management actions
  async adminGetUsersWithStatus(
    adminPhone: string,
    silent = false
  ): Promise<{ users: UserAccount[]; scriptOutdated: boolean }> {
    const run = async (): Promise<{ users: UserAccount[]; scriptOutdated: boolean }> => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) {
      return { users: [], scriptOutdated: false };
    }
    const config = getConnectionConfig();
    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{
          ok: boolean;
          users: UserAccount[];
          selfSignupBlocked?: boolean;
          apiVersion?: number;
        }>('adminGetUsers', {
          adminPhone,
        });
        if (res.ok && Array.isArray(res.users)) {
          const map = new Map<string, UserAccount>();
          for (const rawUser of res.users) {
            const norm = normalizePhoneNumber(rawUser.phone) || rawUser.phone;
            map.set(norm, {
              ...rawUser,
              phone: norm,
              isSupervisor: rawUser.isSupervisor || norm === ADMIN_PHONE,
            });
          }
          return {
            users: Array.from(map.values()),
            scriptOutdated: !res.selfSignupBlocked || (res.apiVersion || 0) < 4,
          };
        }
      } catch {
        // Fallback to local
      }
    }
    seedLocalStoreIfNeeded();
    return {
      users: readJson<UserAccount[]>(STORAGE_KEYS.users, []),
      scriptOutdated: false,
    };
    };

    return silent ? run() : trackActivity('جاري تحميل قائمة الحسابات...', run);
  },

  async adminGetAllUsers(adminPhone: string, silent = false): Promise<UserAccount[]> {
    const { users } = await this.adminGetUsersWithStatus(adminPhone, silent);
    return users;
  },

  async adminCreateUser(
    adminPhone: string,
    payload: {
      phone: string;
      traderName?: string;
      subscriptionType: AdminSubscriptionType;
      days: number;
      durationHours?: number;
    }
  ): Promise<{ ok: boolean; error?: string; needsScriptUpdate?: boolean }> {
    return trackActivity('جاري إضافة وتسجيل الحساب...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) {
      return { ok: false, error: 'غير مصرح بهذا الإجراء.' };
    }

    const phone = normalizePhoneNumber(payload.phone);
    if (phone.length < 8 || phone.length > 15) {
      return { ok: false, error: 'يرجى إدخال رقم تليفون صحيح (مثال: 01012345678).' };
    }
    if (phone === ADMIN_PHONE) {
      return { ok: false, error: 'لا يمكن إضافة رقم المشرف كحساب تاجر.' };
    }

    const effectiveHours =
      payload.durationHours !== undefined
        ? Math.max(0.1, Number(payload.durationHours) || 1)
        : Math.max(1, Number(payload.days) || 3) * 24;
    const effectiveDays = effectiveHours / 24;
    const traderName = (payload.traderName || '').trim();
    const config = getConnectionConfig();

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>('adminCreateUser', {
          adminPhone,
          phone,
          traderName,
          subscriptionType: payload.subscriptionType,
          days: effectiveDays,
          durationHours: effectiveHours,
        });
        if (!res.ok) {
          if (res.error && res.error.startsWith('Unknown action')) {
            return {
              ok: false,
              needsScriptUpdate: true,
              error:
                'كود Google Apps Script المنشور لديك قديم ولا يدعم إضافة الحسابات! انسخ الكود المحدّث أعلاه وانشره بإصدار جديد أولاً.',
            };
          }
          return { ok: false, error: res.error || 'تعذر إضافة الحساب في Google Sheets.' };
        }
      } catch {
        return {
          ok: false,
          needsScriptUpdate: true,
          error: 'تعذر الاتصال بكود Google Apps Script لإضافة الحساب في Google Sheets.',
        };
      }
    }

    seedLocalStoreIfNeeded();
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const alreadyLocal = users.some((u) => normalizePhoneNumber(u.phone) === phone);
    if (alreadyLocal && config.mode !== 'apps_script') {
      return { ok: false, error: 'رقم التليفون مسجل بالفعل.' };
    }

    const durationMs = effectiveHours * 60 * 60 * 1000;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const newUser: UserAccount = {
      phone,
      traderName: traderName || undefined,
      deviceId: '',
      deviceLabel: 'في انتظار أول تسجيل دخول',
      status:
        payload.subscriptionType === 'lifetime'
          ? 'lifetime'
          : payload.subscriptionType === 'active'
          ? 'active'
          : 'trial',
      createdAt: nowIso,
      trialEndsAt:
        payload.subscriptionType === 'trial'
          ? new Date(nowMs + durationMs).toISOString()
          : '',
      subscriptionEndsAt:
        payload.subscriptionType === 'active'
          ? new Date(nowMs + durationMs).toISOString()
          : undefined,
      isSupervisor: false,
      lastLoginAt: nowIso,
      passwordHash: '',
    };
    const filteredUsers = users.filter((u) => normalizePhoneNumber(u.phone) !== phone);
    writeJson(STORAGE_KEYS.users, [newUser, ...filteredUsers]);
    return { ok: true, needsScriptUpdate: false };
    });
  },

  async adminUpdateSubscription(
    adminPhone: string,
    targetPhone: string,
    payload: {
      subscriptionType: AdminSubscriptionType;
      days: number;
      durationHours?: number;
      traderName?: string;
    }
  ): Promise<{ ok: boolean; error?: string; needsScriptUpdate?: boolean }> {
    return trackActivity('جاري تحديث مدة الاشتراك...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) {
      return { ok: false, error: 'غير مصرح بهذا الإجراء.' };
    }

    const normalizedTarget = normalizePhoneNumber(targetPhone);
    const effectiveHours =
      payload.durationHours !== undefined
        ? Math.max(0, Number(payload.durationHours) || 0)
        : Math.max(0, Number(payload.days) || 0) * 24;
    const effectiveDays = effectiveHours / 24;
    const config = getConnectionConfig();
    let needsScriptUpdate = false;

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>(
          'adminUpdateSubscription',
          {
            adminPhone,
            targetPhone: normalizedTarget,
            subscriptionType: payload.subscriptionType,
            days: effectiveDays,
            durationHours: effectiveHours,
            traderName: payload.traderName,
          }
        );

        if (!res.ok) {
          if (res.error && res.error.startsWith('Unknown action')) {
            needsScriptUpdate = true;
            // توافق مع النسخة السابقة من Code.gs
            if (payload.subscriptionType === 'trial') {
              const trialRes = await callAppsScript<{ ok: boolean }>('adminSetTrial', {
                adminPhone,
                targetPhone: normalizedTarget,
                days: effectiveDays,
              });
              if (!trialRes.ok) {
                await callAppsScript('adminActivateUser', {
                  adminPhone,
                  targetPhone: normalizedTarget,
                  days: effectiveHours <= 0 ? -1 : effectiveDays,
                });
              }
            } else if (payload.subscriptionType === 'lifetime') {
              await callAppsScript('adminActivateUser', {
                adminPhone,
                targetPhone: normalizedTarget,
                days: 36500,
              });
            } else {
              await callAppsScript('adminActivateUser', {
                adminPhone,
                targetPhone: normalizedTarget,
                days: effectiveDays,
              });
            }
          } else {
            return { ok: false, error: res.error || 'تعذر تحديث الاشتراك.' };
          }
        }
      } catch {
        needsScriptUpdate = true;
      }
    }

    const durationMs = effectiveHours * 60 * 60 * 1000;
    const nowMs = Date.now();
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const updated = users.map((u) => {
      if (normalizePhoneNumber(u.phone) !== normalizedTarget) return u;
      if (payload.subscriptionType === 'lifetime') {
        return {
          ...u,
          status: 'lifetime' as const,
          trialEndsAt: '',
          subscriptionEndsAt: undefined,
          traderName: payload.traderName !== undefined ? payload.traderName.trim() || undefined : u.traderName,
        };
      }
      if (payload.subscriptionType === 'trial') {
        return {
          ...u,
          status: effectiveHours <= 0 ? ('expired' as const) : ('trial' as const),
          trialEndsAt: new Date(nowMs + durationMs).toISOString(),
          subscriptionEndsAt: undefined,
          traderName: payload.traderName !== undefined ? payload.traderName.trim() || undefined : u.traderName,
        };
      }
      return {
        ...u,
        status: effectiveHours <= 0 ? ('expired' as const) : ('active' as const),
        trialEndsAt: '',
        subscriptionEndsAt: new Date(nowMs + durationMs).toISOString(),
        traderName: payload.traderName !== undefined ? payload.traderName.trim() || undefined : u.traderName,
      };
    });
    writeJson(STORAGE_KEYS.users, updated);
    return { ok: true, needsScriptUpdate };
    });
  },

  async adminDeleteUser(
    adminPhone: string,
    targetPhone: string
  ): Promise<{ ok: boolean; error?: string; needsScriptUpdate?: boolean }> {
    return trackActivity('جاري حذف الحساب...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) {
      return { ok: false, error: 'غير مصرح بهذا الإجراء.' };
    }
    const normalizedTarget = normalizePhoneNumber(targetPhone);
    if (normalizedTarget === ADMIN_PHONE) {
      return { ok: false, error: 'لا يمكن حذف حساب المشرف.' };
    }

    const config = getConnectionConfig();
    let needsScriptUpdate = false;

    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>('adminDeleteUser', {
          adminPhone,
          targetPhone: normalizedTarget,
        });
        if (!res.ok) {
          if (res.error && res.error.startsWith('Unknown action')) {
            needsScriptUpdate = true;
            await callAppsScript('adminSuspendUser', {
              adminPhone,
              targetPhone: normalizedTarget,
            }).catch(() => undefined);
          } else {
            return { ok: false, error: res.error || 'تعذر حذف الحساب.' };
          }
        }
      } catch {
        needsScriptUpdate = true;
      }
    }

    setLocalPasswordHash(normalizedTarget, '');
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    writeJson(
      STORAGE_KEYS.users,
      users.filter((u) => normalizePhoneNumber(u.phone) !== normalizedTarget)
    );
    return { ok: true, needsScriptUpdate };
    });
  },

  async adminActivateUser(adminPhone: string, targetPhone: string, days = 30): Promise<void> {
    return trackActivity('جاري تفعيل الاشتراك...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) return;
    const config = getConnectionConfig();
    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        await callAppsScript('adminActivateUser', { adminPhone, targetPhone, days });
      } catch {
        // Fallback
      }
    }
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const updated = users.map((u) => {
      if (normalizePhoneNumber(u.phone) === normalizePhoneNumber(targetPhone)) {
        return {
          ...u,
          status: 'active' as const,
          subscriptionEndsAt: new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString(),
        };
      }
      return u;
    });
    writeJson(STORAGE_KEYS.users, updated);
    });
  },

  async adminSetTrialDays(adminPhone: string, targetPhone: string, days = 3): Promise<void> {
    return trackActivity('جاري تحديث الفترة التجريبية...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) return;
    const safeDays = Math.max(0, days);
    const config = getConnectionConfig();
    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>('adminSetTrial', {
          adminPhone,
          targetPhone,
          days: safeDays,
        });
        if (!res.ok) {
          // توافق مع النسخة السابقة من Code.gs
          await callAppsScript('adminActivateUser', {
            adminPhone,
            targetPhone,
            days: safeDays === 0 ? -1 : safeDays,
          });
        }
      } catch {
        // Fallback
      }
    }
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const trialEndsAt = new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000).toISOString();
    const updated = users.map((u) => {
      if (normalizePhoneNumber(u.phone) === normalizePhoneNumber(targetPhone)) {
        return {
          ...u,
          status: safeDays === 0 ? ('expired' as const) : ('trial' as const),
          trialEndsAt,
          subscriptionEndsAt: undefined,
        };
      }
      return u;
    });
    writeJson(STORAGE_KEYS.users, updated);
    });
  },

  async adminSuspendUser(
    adminPhone: string,
    targetPhone: string
  ): Promise<{ ok: boolean; needsScriptUpdate?: boolean }> {
    return trackActivity('جاري إيقاف الحساب...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) return { ok: false };
    const normalizedTarget = normalizePhoneNumber(targetPhone);
    const config = getConnectionConfig();
    let needsScriptUpdate = false;
    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>('adminSuspendUser', {
          adminPhone,
          targetPhone: normalizedTarget,
        });
        if (!res.ok) {
          if (res.error && res.error.startsWith('Unknown action')) {
            needsScriptUpdate = true;
          }
          // توافق مع النسخة السابقة من Code.gs: إنهاء الصلاحية فوراً
          await callAppsScript('adminActivateUser', {
            adminPhone,
            targetPhone: normalizedTarget,
            days: -1,
          });
        }
      } catch {
        needsScriptUpdate = true;
      }
    }
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const updated = users.map((u) => {
      if (normalizePhoneNumber(u.phone) === normalizedTarget) {
        return {
          ...u,
          status: 'suspended' as const,
        };
      }
      return u;
    });
    writeJson(STORAGE_KEYS.users, updated);
    return { ok: true, needsScriptUpdate };
    });
  },

  async adminResetDevice(
    adminPhone: string,
    targetPhone: string
  ): Promise<{ ok: boolean; needsScriptUpdate?: boolean }> {
    return trackActivity('جاري فك ربط الجهاز...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) return { ok: false };
    const normalizedTarget = normalizePhoneNumber(targetPhone);
    const config = getConnectionConfig();
    let needsScriptUpdate = false;
    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>('adminResetDevice', {
          adminPhone,
          targetPhone: normalizedTarget,
        });
        if (!res.ok && res.error && res.error.startsWith('Unknown action')) {
          needsScriptUpdate = true;
        }
      } catch {
        needsScriptUpdate = true;
      }
    }
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const updated = users.map((u) => {
      if (normalizePhoneNumber(u.phone) === normalizedTarget) {
        return { ...u, deviceId: '', deviceLabel: 'تم فك الربط بواسطة الإدارة' };
      }
      return u;
    });
    writeJson(STORAGE_KEYS.users, updated);
    return { ok: true, needsScriptUpdate };
    });
  },

  async adminResetPassword(
    adminPhone: string,
    targetPhone: string
  ): Promise<{ ok: boolean; needsScriptUpdate?: boolean }> {
    return trackActivity('جاري تصفير الرقم السري...', async () => {
    if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) return { ok: false };
    const normalizedTarget = normalizePhoneNumber(targetPhone);
    const config = getConnectionConfig();
    let needsScriptUpdate = false;
    if (config.mode === 'apps_script' && config.appsScriptUrl) {
      try {
        const res = await callAppsScript<{ ok: boolean; error?: string }>('adminResetPassword', {
          adminPhone,
          targetPhone: normalizedTarget,
        });
        if (!res.ok && res.error && res.error.startsWith('Unknown action')) {
          needsScriptUpdate = true;
        }
      } catch {
        needsScriptUpdate = true;
      }
    }
    setLocalPasswordHash(normalizedTarget, '');
    const users = readJson<UserAccount[]>(STORAGE_KEYS.users, []);
    const updated = users.map((u) => {
      if (normalizePhoneNumber(u.phone) === normalizedTarget) {
        return { ...u, passwordHash: '' };
      }
      return u;
    });
    writeJson(STORAGE_KEYS.users, updated);
    return { ok: true, needsScriptUpdate };
    });
  },

  async adminReplyTicket(adminPhone: string, ticketId: string, reply: string): Promise<void> {
    return trackActivity(
      'جاري إرسال الرد...',
      async () => {
        if (normalizePhoneNumber(adminPhone) !== ADMIN_PHONE) return;
        const config = getConnectionConfig();
        if (config.mode === 'apps_script' && config.appsScriptUrl) {
          try {
            await callAppsScript('adminReplyTicket', { adminPhone, ticketId, reply });
          } catch {
            // Fallback
          }
        }
        const tickets = readJson<SupportMessage[]>(STORAGE_KEYS.support, []);
        const updated = tickets.map((t) => {
          if (t.id === ticketId) {
            return {
              ...t,
              reply: reply.trim(),
              status: 'replied' as const,
              repliedAt: new Date().toISOString(),
            };
          }
          return t;
        });
        writeJson(STORAGE_KEYS.support, updated);
      },
      'تم إرسال الرد'
    );
  },
};
