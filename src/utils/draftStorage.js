/**
 * Utilitas penyimpanan draft lokal (scoped per formulir, rig, tahun, dan bulan).
 * Hanya menyimpan & mengembalikan draft yang benar-benar berasal dari perubahan user (hasDraft + updatedAt).
 */

export function getScopedDraftKey(formKey, rigNo, year, month) {
  const fk = String(formKey || '').trim();
  const rig = String(rigNo || '').trim();
  const yr = Number(year);
  const mo = Number(month);
  return `hse_draft_${fk}_${rig}_${yr}_${mo}`;
}

export function getScopedDraftCandidateKeys(formKey, formCode, rigNo, year, month) {
  if (!rigNo || !year || !month) return [];
  const rig = String(rigNo).trim();
  const yr = Number(year);
  const moNum = Number(month);
  const moPad = String(moNum).padStart(2, '0');

  const keyVariants = new Set();
  if (formKey) {
    const fk = String(formKey).trim();
    keyVariants.add(fk);
    if (fk === 'apar') {
      keyVariants.add('apar_standar');
      keyVariants.add('apar_hybrid');
    } else if (fk === 'eyewash') {
      keyVariants.add('eyewash_standar');
      keyVariants.add('eyewash_hybrid');
    }
  }
  if (formCode) {
    keyVariants.add(String(formCode).trim());
  }

  const keys = [];
  keyVariants.forEach((variant) => {
    keys.push(`hse_draft_${variant}_${rig}_${yr}_${moNum}`);
    if (moPad !== String(moNum)) {
      keys.push(`hse_draft_${variant}_${rig}_${yr}_${moPad}`);
    }
  });
  return Array.from(new Set(keys));
}

export function saveLocalDraft({
  formKey,
  rigNo,
  year,
  month,
  period,
  recordId = null,
  meta = {},
  items = [],
  extraPayload = {},
  isDirty = true,
  syncedToDb = false,
  updatedAt = Date.now(),
}) {
  if (typeof window === 'undefined' || !formKey || !rigNo || !year || !month) return false;
  const key = getScopedDraftKey(formKey, rigNo, year, month);
  const formData = {
    meta,
    items,
    ...(extraPayload && typeof extraPayload === 'object' ? extraPayload : {}),
  };
  const record = {
    version: 2,
    formKey: String(formKey),
    rigNo: String(rigNo),
    year: Number(year),
    month: Number(month),
    period: period || `${year}-${String(month).padStart(2, '0')}`,
    recordId: recordId || null,
    hasDraft: true,
    isDirty: Boolean(isDirty),
    syncedToDb: Boolean(syncedToDb),
    updatedAt,
    form_data: formData,
  };

  try {
    localStorage.setItem(key, JSON.stringify(record));
    return true;
  } catch (err) {
    // Jika QuotaExceededError karena foto base64 besar, simpan tetap metadata + items tanpa duplikat foto besar
    try {
      const compactExtra = { ...(extraPayload || {}) };
      delete compactExtra.component_photos;
      delete compactExtra.componentPhotos;
      record.form_data = { meta, items, ...compactExtra };
      localStorage.setItem(key, JSON.stringify(record));
      return true;
    } catch {
      return false;
    }
  }
}

export function readLocalDraft(formKey, rigNo, year, month, formCode = null) {
  if (typeof window === 'undefined' || !rigNo || !year || !month) return null;
  const candidates = formCode
    ? getScopedDraftCandidateKeys(formKey, formCode, rigNo, year, month)
    : getScopedDraftCandidateKeys(formKey, null, rigNo, year, month);

  let newest = null;
  for (const key of candidates) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        parsed.version === 2 &&
        typeof parsed.updatedAt === 'number' &&
        (parsed.hasDraft === true || parsed.isDirty === true) &&
        parsed.form_data
      ) {
        if (!newest || parsed.updatedAt > newest.updatedAt) {
          newest = parsed;
        }
      }
    } catch {
      // Abaikan entri localStorage korup
    }
  }
  return newest;
}

export function clearLocalDraft({ formKey, formCode = null, rigNo, year, month }) {
  if (typeof window === 'undefined' || !rigNo || !year || !month) return;
  const candidates = getScopedDraftCandidateKeys(formKey, formCode, rigNo, year, month);
  for (const key of candidates) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage error
    }
  }
}

export function safeSnapshotStringify(value) {
  return JSON.stringify(value, (_key, val) => {
    if (typeof val === 'string' && val.startsWith('data:image/') && val.length > 256) {
      return `__IMG__:${val.length}:${val.slice(-24)}`;
    }
    return val;
  });
}
