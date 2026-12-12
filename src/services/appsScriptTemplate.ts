export const GOOGLE_APPS_SCRIPT_TEMPLATE = `/**
 * كود Google Apps Script الكامل لتطبيق إدارة حسابات التجار
 * يدعم: إضافة الحسابات عن طريق المشرف فقط، الدخول برقم التليفون + الرقم السري، ربط الجهاز الواحد، سجل التحاليل، والدعم الفني
 */

const ADMIN_PHONE = '01276341407';

const SHEETS = {
  USERS: 'Users',
  ANALYSES: 'Analyses',
  SUPPORT: 'SupportTickets',
};

const USER_HEADERS = [
  'phone', 'deviceId', 'deviceLabel', 'status', 'createdAt',
  'trialEndsAt', 'subscriptionEndsAt', 'isSupervisor', 'lastLoginAt', 'passwordHash', 'traderName'
];

const ANALYSIS_HEADERS = [
  'id', 'userPhone', 'companyName', 'createdAt', 'settingsJson',
  'acidityPercent', 'emptyWeight', 'fullWeight', 'afterBoilingWeight',
  'moisturePercent', 'sedimentPercent', 'quantityKg', 'pricePerKg',
  'acidExcess', 'moistureSedimentExcess', 'totalExcess',
  'discountPerTonKg', 'totalDeductedKg', 'netQuantityKg',
  'totalPriceBeforeDiscount', 'totalPriceAfterDiscount'
];

const SUPPORT_HEADERS = [
  'id', 'userPhone', 'deviceId', 'message', 'reply', 'status', 'createdAt', 'repliedAt'
];

function setupSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const usersSheet = ensureSheet(ss, SHEETS.USERS, USER_HEADERS);
  // ترقية تلقائية لورقة المستخدمين القديمة بإضافة الأعمدة الجديدة (passwordHash, traderName)
  const lastCol = usersSheet.getLastColumn();
  if (lastCol >= 9 && lastCol < USER_HEADERS.length) {
    for (let col = lastCol + 1; col <= USER_HEADERS.length; col++) {
      usersSheet.getRange(1, col).setValue(USER_HEADERS[col - 1]);
    }
  }
  usersSheet.getRange('A:A').setNumberFormat('@');
  const analysesSheet = ensureSheet(ss, SHEETS.ANALYSES, ANALYSIS_HEADERS);
  analysesSheet.getRange('B:B').setNumberFormat('@');
  const supportSheet = ensureSheet(ss, SHEETS.SUPPORT, SUPPORT_HEADERS);
  supportSheet.getRange('B:B').setNumberFormat('@');
}

function ensureSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet() {
  setupSheets();
  return jsonOut({
    ok: true,
    apiVersion: 4,
    selfSignupBlocked: true,
    supportsHours: true,
    message: 'Oil Lab Google Apps Script API is active'
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    setupSheets();
    const payload = JSON.parse(e.postData.contents || '{}');
    const action = payload.action;
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    switch (action) {
      case 'login':
        return jsonOut(handleLogin(ss, payload));
      case 'checkStatus':
        return jsonOut(handleCheckStatus(ss, payload));
      case 'getAnalyses':
        return jsonOut(handleGetAnalyses(ss, payload.phone));
      case 'saveAnalysis':
        return jsonOut(handleSaveAnalysis(ss, payload.record));
      case 'deleteAnalysis':
        return jsonOut(handleDeleteAnalysis(ss, payload.id, payload.phone, payload.adminPhone));
      case 'getSupportMessages':
        return jsonOut(handleGetSupportMessages(ss, payload.phone));
      case 'sendSupportMessage':
        return jsonOut(handleSendSupportMessage(ss, payload));
      case 'adminGetUsers':
        return jsonOut(handleAdminGetUsers(ss, payload.adminPhone));
      case 'adminCreateUser':
        return jsonOut(handleAdminCreateUser(ss, payload));
      case 'adminUpdateSubscription':
        return jsonOut(handleAdminUpdateSubscription(ss, payload));
      case 'adminDeleteUser':
        return jsonOut(handleAdminDeleteUser(ss, payload));
      case 'adminActivateUser':
        return jsonOut(handleAdminActivateUser(ss, payload));
      case 'adminResetDevice':
        return jsonOut(handleAdminResetDevice(ss, payload));
      case 'adminResetPassword':
        return jsonOut(handleAdminResetPassword(ss, payload));
      case 'adminSetTrial':
        return jsonOut(handleAdminSetTrial(ss, payload));
      case 'adminSuspendUser':
        return jsonOut(handleAdminSuspendUser(ss, payload));
      case 'adminReplyTicket':
        return jsonOut(handleAdminReplyTicket(ss, payload));
      default:
        return jsonOut({ ok: false, error: 'Unknown action: ' + action });
    }
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function jsonOut(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizePhone(phone) {
  let digits = String(phone || '').replace(/[^\\d+]/g, '').trim();
  digits = digits.replace(/^\\+?20(?=1[0125]\\d{8}$)/, '0').replace(/^\\+/, '');
  if (/^1[0125]\\d{8}$/.test(digits)) {
    digits = '0' + digits;
  }
  return digits;
}

function asTextCell(phone) {
  const normalized = normalizePhone(phone);
  return normalized ? "'" + normalized : '';
}

function sheetToObjects(sheet) {
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = { _rowIndex: i + 1 };
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    rows.push(obj);
  }
  return rows;
}

function formatUserRow(u) {
  const normPhone = normalizePhone(u.phone);
  const isSup = u.isSupervisor === true || String(u.isSupervisor).toLowerCase() === 'true' || normPhone === ADMIN_PHONE;
  return {
    phone: normPhone || String(u.phone || ''),
    traderName: u.traderName ? String(u.traderName) : undefined,
    deviceId: isSup ? '' : String(u.deviceId || ''),
    deviceLabel: String(u.deviceLabel || ''),
    status: isSup ? 'active' : String(u.status || 'trial'),
    createdAt: String(u.createdAt || ''),
    trialEndsAt: isSup ? '' : String(u.trialEndsAt || ''),
    subscriptionEndsAt: !isSup && u.subscriptionEndsAt ? String(u.subscriptionEndsAt) : undefined,
    isSupervisor: isSup,
    lastLoginAt: String(u.lastLoginAt || ''),
  };
}

function evaluateAccess(user, currentDeviceId) {
  if (user.isSupervisor || normalizePhone(user.phone) === ADMIN_PHONE) {
    return {
      ok: true,
      user: Object.assign({}, user, { isSupervisor: true, status: 'active', deviceId: '', trialEndsAt: '' }),
      isNewUser: false,
      passwordVerified: true
    };
  }

  if (user.status === 'suspended') {
    return { ok: false, reason: 'account_suspended', user: user };
  }

  if (user.deviceId && user.deviceId !== currentDeviceId) {
    return { ok: false, reason: 'device_mismatch', user: user, currentDeviceId: currentDeviceId };
  }

  if (user.status === 'lifetime') {
    return { ok: true, user: user, isNewUser: false, passwordVerified: true };
  }

  const now = Date.now();
  if (user.status === 'active') {
    if (user.subscriptionEndsAt && now > new Date(user.subscriptionEndsAt).getTime()) {
      return { ok: false, reason: 'trial_expired', user: Object.assign({}, user, { status: 'expired' }) };
    }
    return { ok: true, user: user, isNewUser: false, passwordVerified: true };
  }

  if (user.status === 'trial') {
    const trialEndsMs = new Date(user.trialEndsAt).getTime();
    if (!isFinite(trialEndsMs) || now > trialEndsMs) {
      return { ok: false, reason: 'trial_expired', user: Object.assign({}, user, { status: 'expired' }) };
    }
    return { ok: true, user: user, isNewUser: false, passwordVerified: true };
  }

  return { ok: false, reason: 'trial_expired', user: user };
}

function handleLogin(ss, payload) {
  const phone = normalizePhone(payload.phone);
  const passwordHash = String(payload.passwordHash || '').trim();
  const deviceId = String(payload.deviceId || '').trim();
  const deviceLabel = String(payload.deviceLabel || '').trim();

  if (phone.length < 8 || phone.length > 15) {
    return { ok: false, reason: 'invalid_phone', message: 'يرجى إدخال رقم تليفون صحيح.' };
  }
  if (!passwordHash) {
    return { ok: false, reason: 'invalid_credentials', message: 'يرجى إدخال الرقم السري.' };
  }

  const sheet = ss.getSheetByName(SHEETS.USERS);
  const users = sheetToObjects(sheet);
  const found = users.find(function(u) { return normalizePhone(u.phone) === phone; });
  const nowIso = new Date().toISOString();
  const isAdmin = phone === ADMIN_PHONE;

  if (!found) {
    if (!isAdmin) {
      return {
        ok: false,
        reason: 'account_not_found',
        message: 'هذا الرقم غير مسجل في النظام. يتم إضافة وتفعيل الحسابات عن طريق الإدارة فقط.'
      };
    }

    const newUser = {
      phone: phone,
      deviceId: '',
      deviceLabel: 'حساب المشرف (دخول مفتوح من أي جهاز)',
      status: 'active',
      createdAt: nowIso,
      trialEndsAt: '',
      subscriptionEndsAt: '',
      isSupervisor: true,
      lastLoginAt: nowIso,
      passwordHash: passwordHash,
      traderName: '',
    };
    sheet.appendRow([
      asTextCell(newUser.phone), newUser.deviceId, newUser.deviceLabel, newUser.status,
      newUser.createdAt, newUser.trialEndsAt, newUser.subscriptionEndsAt,
      newUser.isSupervisor, newUser.lastLoginAt, newUser.passwordHash, newUser.traderName
    ]);
    return { ok: true, user: formatUserRow(newUser), isNewUser: true, passwordVerified: true };
  }

  const rowIdx = found._rowIndex;
  const storedHash = String(found.passwordHash || '').trim();

  if (!storedHash) {
    sheet.getRange(rowIdx, 10).setValue(passwordHash);
  } else if (storedHash !== passwordHash) {
    return {
      ok: false,
      reason: 'invalid_credentials',
      message: 'رقم التليفون أو الرقم السري غير صحيح.'
    };
  }

  const userObj = formatUserRow(found);

  if (!userObj.deviceId && !userObj.isSupervisor) {
    userObj.deviceId = deviceId;
    userObj.deviceLabel = deviceLabel;
    sheet.getRange(rowIdx, 2).setValue(deviceId);
    sheet.getRange(rowIdx, 3).setValue(deviceLabel);
  }

  const outcome = evaluateAccess(userObj, deviceId);
  if (outcome.ok) {
    sheet.getRange(rowIdx, 9).setValue(nowIso);
    if (!userObj.isSupervisor) {
      sheet.getRange(rowIdx, 3).setValue(deviceLabel);
    }
    return outcome;
  }

  if (outcome.reason === 'trial_expired' && userObj.status === 'trial') {
    sheet.getRange(rowIdx, 4).setValue('expired');
  }
  return outcome;
}

function handleCheckStatus(ss, payload) {
  const phone = normalizePhone(payload.phone);
  const deviceId = String(payload.deviceId || '').trim();
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const users = sheetToObjects(sheet);
  const found = users.find(function(u) { return normalizePhone(u.phone) === phone; });
  if (!found) {
    return { ok: false, reason: 'invalid_phone', message: 'لم يتم العثور على الحساب.' };
  }
  const userObj = formatUserRow(found);
  const outcome = evaluateAccess(userObj, deviceId);
  if (!outcome.ok && outcome.reason === 'trial_expired' && (userObj.status === 'trial' || userObj.status === 'active')) {
    sheet.getRange(found._rowIndex, 4).setValue('expired');
  }
  return outcome;
}

function handleGetAnalyses(ss, rawPhone) {
  const phone = normalizePhone(rawPhone);
  const isAdmin = phone === ADMIN_PHONE;
  const sheet = ss.getSheetByName(SHEETS.ANALYSES);
  const rows = sheetToObjects(sheet);
  const records = rows
    .filter(function(r) { return isAdmin || normalizePhone(r.userPhone) === phone; })
    .map(function(r) {
      let settings = { acidAllowance: 3, moistureSedimentAllowance: 2, discountRatePerTon: 10 };
      try { settings = JSON.parse(r.settingsJson); } catch (e) {}
      return {
        id: String(r.id),
        userPhone: String(r.userPhone),
        companyName: String(r.companyName),
        createdAt: String(r.createdAt),
        settings: settings,
        acidityPercent: Number(r.acidityPercent),
        emptyWeight: Number(r.emptyWeight),
        fullWeight: Number(r.fullWeight),
        afterBoilingWeight: Number(r.afterBoilingWeight),
        moisturePercent: Number(r.moisturePercent),
        sedimentPercent: Number(r.sedimentPercent),
        quantityKg: Number(r.quantityKg),
        pricePerKg: Number(r.pricePerKg),
        acidExcess: Number(r.acidExcess),
        moistureSedimentExcess: Number(r.moistureSedimentExcess),
        totalExcess: Number(r.totalExcess),
        discountPerTonKg: Number(r.discountPerTonKg),
        totalDeductedKg: Number(r.totalDeductedKg),
        netQuantityKg: Number(r.netQuantityKg),
        totalPriceBeforeDiscount: Number(r.totalPriceBeforeDiscount),
        totalPriceAfterDiscount: Number(r.totalPriceAfterDiscount),
      };
    })
    .sort(function(a, b) { return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); });

  return { ok: true, records: records, includesAllTraders: isAdmin };
}

function handleSaveAnalysis(ss, record) {
  const sheet = ss.getSheetByName(SHEETS.ANALYSES);
  sheet.appendRow([
    record.id, asTextCell(record.userPhone), record.companyName, record.createdAt,
    JSON.stringify(record.settings || {}),
    record.acidityPercent, record.emptyWeight, record.fullWeight, record.afterBoilingWeight,
    record.moisturePercent, record.sedimentPercent, record.quantityKg, record.pricePerKg,
    record.acidExcess, record.moistureSedimentExcess, record.totalExcess,
    record.discountPerTonKg, record.totalDeductedKg, record.netQuantityKg,
    record.totalPriceBeforeDiscount, record.totalPriceAfterDiscount
  ]);
  return { ok: true, record: record };
}

function handleDeleteAnalysis(ss, id, rawPhone, rawAdminPhone) {
  const phone = normalizePhone(rawPhone);
  const adminPhone = normalizePhone(rawAdminPhone);
  const isAdmin = phone === ADMIN_PHONE || adminPhone === ADMIN_PHONE;
  const sheet = ss.getSheetByName(SHEETS.ANALYSES);
  const rows = sheetToObjects(sheet);
  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i].id) === String(id) && (isAdmin || normalizePhone(rows[i].userPhone) === phone)) {
      sheet.deleteRow(rows[i]._rowIndex);
      return { ok: true };
    }
  }
  return { ok: false, error: 'Record not found' };
}

function handleGetSupportMessages(ss, rawPhone) {
  const phone = normalizePhone(rawPhone);
  const sheet = ss.getSheetByName(SHEETS.SUPPORT);
  const rows = sheetToObjects(sheet);
  const isAdmin = phone === ADMIN_PHONE;

  const messages = rows
    .filter(function(m) { return isAdmin || normalizePhone(m.userPhone) === phone; })
    .map(function(m) {
      return {
        id: String(m.id),
        userPhone: String(m.userPhone),
        deviceId: String(m.deviceId),
        message: String(m.message),
        reply: m.reply ? String(m.reply) : undefined,
        status: String(m.status || 'open'),
        createdAt: String(m.createdAt),
        repliedAt: m.repliedAt ? String(m.repliedAt) : undefined,
      };
    })
    .sort(function(a, b) { return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(); });

  return { ok: true, messages: messages };
}

function handleSendSupportMessage(ss, payload) {
  const sheet = ss.getSheetByName(SHEETS.SUPPORT);
  const id = payload.id || ('SUP-' + Date.now());
  const createdAt = payload.createdAt || new Date().toISOString();
  sheet.appendRow([
    id,
    asTextCell(payload.userPhone) || 'زائر',
    String(payload.deviceId || ''),
    String(payload.message || ''),
    '',
    'open',
    createdAt,
    ''
  ]);
  return { ok: true, id: id };
}

function handleAdminGetUsers(ss, adminPhone) {
  if (normalizePhone(adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const raw = sheetToObjects(sheet).map(formatUserRow);
  const map = {};
  for (let i = 0; i < raw.length; i++) {
    const u = raw[i];
    if (u.phone) {
      map[u.phone] = u;
    }
  }
  const deduped = Object.keys(map).map(function(k) { return map[k]; });
  return { ok: true, apiVersion: 4, selfSignupBlocked: true, supportsHours: true, users: deduped };
}

function resolveDurationMs(payload, defaultDays) {
  if (payload.durationHours !== undefined && payload.durationHours !== null && payload.durationHours !== '') {
    const rawHours = Number(payload.durationHours);
    if (isFinite(rawHours)) {
      return Math.max(0, rawHours) * 60 * 60 * 1000;
    }
  }
  const rawDays = Number(payload.days !== undefined ? payload.days : defaultDays);
  const safeDays = isFinite(rawDays) ? Math.max(0, rawDays) : defaultDays;
  return safeDays * 24 * 60 * 60 * 1000;
}

function handleAdminCreateUser(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const phone = normalizePhone(payload.phone);
  if (phone.length < 8 || phone.length > 15) {
    return { ok: false, error: 'يرجى إدخال رقم تليفون صحيح.' };
  }
  if (phone === ADMIN_PHONE) {
    return { ok: false, error: 'لا يمكن إضافة رقم المشرف كحساب تاجر.' };
  }

  const sheet = ss.getSheetByName(SHEETS.USERS);
  const exists = sheetToObjects(sheet).some(function(u) { return normalizePhone(u.phone) === phone; });
  if (exists) {
    return { ok: false, error: 'رقم التليفون مسجل بالفعل في النظام.' };
  }

  const subType = String(payload.subscriptionType || 'trial');
  const durationMs = resolveDurationMs(payload, 3);
  const traderName = String(payload.traderName || '').trim();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  let status = 'trial';
  let trialEndsAt = '';
  let subscriptionEndsAt = '';

  if (subType === 'lifetime') {
    status = 'lifetime';
  } else if (subType === 'active') {
    status = durationMs <= 0 ? 'expired' : 'active';
    subscriptionEndsAt = new Date(nowMs + durationMs).toISOString();
  } else {
    status = durationMs <= 0 ? 'expired' : 'trial';
    trialEndsAt = new Date(nowMs + durationMs).toISOString();
  }

  const newUser = {
    phone: phone,
    deviceId: '',
    deviceLabel: 'في انتظار أول تسجيل دخول',
    status: status,
    createdAt: nowIso,
    trialEndsAt: trialEndsAt,
    subscriptionEndsAt: subscriptionEndsAt,
    isSupervisor: false,
    lastLoginAt: nowIso,
    passwordHash: '',
    traderName: traderName,
  };

  sheet.appendRow([
    asTextCell(newUser.phone), newUser.deviceId, newUser.deviceLabel, newUser.status,
    newUser.createdAt, newUser.trialEndsAt, newUser.subscriptionEndsAt,
    newUser.isSupervisor, newUser.lastLoginAt, newUser.passwordHash, newUser.traderName
  ]);

  return { ok: true, user: formatUserRow(newUser) };
}

function handleAdminUpdateSubscription(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const found = sheetToObjects(sheet).find(function(u) { return normalizePhone(u.phone) === targetPhone; });
  if (!found) return { ok: false, error: 'User not found' };

  const subType = String(payload.subscriptionType || 'active');
  const durationMs = resolveDurationMs(payload, 30);
  const nowMs = Date.now();

  if (subType === 'lifetime') {
    sheet.getRange(found._rowIndex, 4).setValue('lifetime');
    sheet.getRange(found._rowIndex, 6).setValue('');
    sheet.getRange(found._rowIndex, 7).setValue('');
  } else if (subType === 'trial') {
    const trialEnd = new Date(nowMs + durationMs).toISOString();
    sheet.getRange(found._rowIndex, 4).setValue(durationMs <= 0 ? 'expired' : 'trial');
    sheet.getRange(found._rowIndex, 6).setValue(trialEnd);
    sheet.getRange(found._rowIndex, 7).setValue('');
  } else {
    const subEnd = new Date(nowMs + durationMs).toISOString();
    sheet.getRange(found._rowIndex, 4).setValue(durationMs <= 0 ? 'expired' : 'active');
    sheet.getRange(found._rowIndex, 6).setValue('');
    sheet.getRange(found._rowIndex, 7).setValue(subEnd);
  }

  if (payload.traderName !== undefined) {
    sheet.getRange(found._rowIndex, 11).setValue(String(payload.traderName || '').trim());
  }

  return { ok: true };
}

function handleAdminDeleteUser(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  if (targetPhone === ADMIN_PHONE) return { ok: false, error: 'Cannot delete supervisor account' };
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const rows = sheetToObjects(sheet);
  let deleted = false;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (normalizePhone(rows[i].phone) === targetPhone) {
      sheet.deleteRow(rows[i]._rowIndex);
      deleted = true;
    }
  }
  return deleted ? { ok: true } : { ok: false, error: 'User not found' };
}

function handleAdminActivateUser(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  const days = Number(payload.days !== undefined ? payload.days : 30);
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const found = sheetToObjects(sheet).find(function(u) { return normalizePhone(u.phone) === targetPhone; });
  if (!found) return { ok: false, error: 'User not found' };

  const subEnd = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  sheet.getRange(found._rowIndex, 4).setValue(days <= 0 ? 'expired' : 'active');
  sheet.getRange(found._rowIndex, 7).setValue(subEnd);
  return { ok: true };
}

function handleAdminSetTrial(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  const days = Math.max(0, Number(payload.days !== undefined ? payload.days : 3));
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const found = sheetToObjects(sheet).find(function(u) { return normalizePhone(u.phone) === targetPhone; });
  if (!found) return { ok: false, error: 'User not found' };

  const trialEnd = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
  sheet.getRange(found._rowIndex, 4).setValue(days === 0 ? 'expired' : 'trial');
  sheet.getRange(found._rowIndex, 6).setValue(trialEnd);
  sheet.getRange(found._rowIndex, 7).setValue('');
  return { ok: true };
}

function handleAdminSuspendUser(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const found = sheetToObjects(sheet).find(function(u) { return normalizePhone(u.phone) === targetPhone; });
  if (!found) return { ok: false, error: 'User not found' };

  sheet.getRange(found._rowIndex, 4).setValue('suspended');
  return { ok: true };
}

function handleAdminResetDevice(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const found = sheetToObjects(sheet).find(function(u) { return normalizePhone(u.phone) === targetPhone; });
  if (!found) return { ok: false, error: 'User not found' };

  sheet.getRange(found._rowIndex, 2).setValue('');
  sheet.getRange(found._rowIndex, 3).setValue('تم فك الربط بواسطة الإدارة');
  return { ok: true };
}

function handleAdminResetPassword(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const targetPhone = normalizePhone(payload.targetPhone);
  const sheet = ss.getSheetByName(SHEETS.USERS);
  const found = sheetToObjects(sheet).find(function(u) { return normalizePhone(u.phone) === targetPhone; });
  if (!found) return { ok: false, error: 'User not found' };

  sheet.getRange(found._rowIndex, 10).setValue('');
  return { ok: true };
}

function handleAdminReplyTicket(ss, payload) {
  if (normalizePhone(payload.adminPhone) !== ADMIN_PHONE) return { ok: false, error: 'Unauthorized' };
  const sheet = ss.getSheetByName(SHEETS.SUPPORT);
  const found = sheetToObjects(sheet).find(function(t) { return String(t.id) === String(payload.ticketId); });
  if (!found) return { ok: false, error: 'Ticket not found' };

  sheet.getRange(found._rowIndex, 5).setValue(String(payload.reply || ''));
  sheet.getRange(found._rowIndex, 6).setValue('replied');
  sheet.getRange(found._rowIndex, 8).setValue(new Date().toISOString());
  return { ok: true };
}
`;
