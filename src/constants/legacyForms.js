/**
 * Arsitektur Hybrid Rendering Form Inspeksi K3 PT Besmindo
 * Central Registry untuk 9 Formulir Standar Bawaan (Legacy Forms).
 * 
 * Aturan Utama:
 * 1. 9 Form Standar Bawaan DIRENDER MENGGUNAKAN KOMPONEN REACT ASLINYA (EyewashForm, AparForm, dsb.)
 *    karena memiliki UI khusus (tabel mingguan, dropdown simbol centang/silang, grup tab, dsb).
 * 2. DynamicFormRenderer.jsx HANYA DIGUNAKAN untuk form-form baru hasil AI Form Builder (FRM-BMS-OPS-xxx).
 */

export const LEGACY_FORM_DEFINITIONS = {
  apar: {
    key: 'apar',
    name: 'APAR Inspection',
    code: 'BMSD/13/FO/HSE/12/25',
    standardCode: 'FRM-HSE-APAR',
    aliases: [
      'apar',
      'bmsd/13/fo/hse/12/25',
      'frm-hse-apar',
      'apar inspection',
      'alat pemadam api ringan',
      'pemadam api ringan'
    ],
    path: '/apar'
  },
  apd: {
    key: 'apd',
    name: 'PPE / APD Inspection',
    code: 'BMSD/22/FO/HSE/01/26',
    standardCode: 'FRM-HSE-APD',
    aliases: [
      'apd',
      'ppe',
      'bmsd/22/fo/hse/01/26',
      'frm-hse-apd',
      'ppe / apd inspection',
      'apd / ppe inspection',
      'alat pelindung diri'
    ],
    path: '/apd'
  },
  eyewash: {
    key: 'eyewash',
    name: 'Eye Wash & Shower Inspection',
    code: 'BMSD/44/FO/HSE/12/25',
    standardCode: 'FRM-HSE-EYEWASH',
    aliases: [
      'eyewash',
      'eye wash',
      'shower',
      'bmsd/44/fo/hse/12/25',
      'frm-hse-eyewash',
      'eye wash & shower inspection',
      'safety shower & eye wash station',
      'safety shower & eye wash',
      'eye wash & shower'
    ],
    path: '/eyewash'
  },
  firstaid: {
    key: 'firstaid',
    name: 'First Aid Box Inspection',
    code: 'BMSD/46/FO/HSE/04/25',
    standardCode: 'FRM-HSE-P3K',
    aliases: [
      'firstaid',
      'first aid',
      'first aid box',
      'p3k',
      'kotak p3k',
      'bmsd/46/fo/hse/04/25',
      'frm-hse-p3k',
      'frm-hse-firstaid',
      'first aid box inspection',
      'pertolongan pertama'
    ],
    path: '/firstaid'
  },
  harness: {
    key: 'harness',
    name: 'Full Body Harness Inspection',
    code: 'BMSD/17/FO/HSE/08/26',
    standardCode: 'FRM-HSE-HARNESS',
    aliases: [
      'harness',
      'harnes',
      'body harness',
      'bmsd/17/fo/hse/08/26',
      'frm-hse-harness',
      'full body harness inspection',
      'full body harness & lanyard',
      'full body harness'
    ],
    path: '/harness'
  },
  oxigent: {
    key: 'oxigent',
    name: 'Oxygen Inspection',
    code: 'BMSD/47/FO/HSE/08/21',
    standardCode: 'FRM-HSE-OXIGENT',
    aliases: [
      'oxigent',
      'oxygen',
      'oxygen inspection',
      'oksigen',
      'bmsd/47/fo/hse/08/21',
      'frm-hse-oxigent',
      'frm-hse-oxygen',
      'frm-hse-oksigen',
      'tabung & regulator oksigen medis',
      'tabung oksigen'
    ],
    path: '/oxigent'
  },
  scba: {
    key: 'scba',
    name: 'SCBA Inspection',
    code: 'BMSD/43/FO/HSE/06/25',
    standardCode: 'FRM-HSE-SCBA',
    aliases: [
      'scba',
      'elsa',
      'bmsd/43/fo/hse/06/25',
      'frm-hse-scba',
      'scba inspection',
      'scba & elsa'
    ],
    path: '/scba'
  },
  spillkit: {
    key: 'spillkit',
    name: 'Spill Kit Inspection',
    code: 'BMSD/48/FO/HSE/09/21',
    standardCode: 'FRM-HSE-SPILLKIT',
    aliases: [
      'spillkit',
      'spill kit',
      'bmsd/48/fo/hse/09/21',
      'frm-hse-spillkit',
      'spill kit inspection',
      'tanggap tumpahan b3'
    ],
    path: '/spillkit'
  },
  stretcher: {
    key: 'stretcher',
    name: 'Stretcher Inspection',
    code: 'BMSD/45/FO/HSE/06/20',
    standardCode: 'FRM-HSE-STRETCHER',
    aliases: [
      'stretcher',
      'strecther',
      'strechter',
      'tandu',
      'bmsd/45/fo/hse/06/20',
      'frm-hse-stretcher',
      'frm-hse-tandu',
      'stretcher inspection',
      'tandu evakuasi medis'
    ],
    path: '/stretcher'
  }
};

/**
 * Normalisasi string identifier formulir untuk pencocokan yang kebal terhadap spasi/huruf besar/backslash.
 */
export function normalizeFormIdentifier(id) {
  if (!id) return '';
  return String(id)
    .trim()
    .toLowerCase()
    .replace(/\\/g, '/')
    .replace(/\s+/g, '');
}

/**
 * Daftar semua kode dan kunci formulir standar bawaan PT Besmindo
 */
export const LEGACY_FORM_CODES = Object.values(LEGACY_FORM_DEFINITIONS).flatMap(def => [
  normalizeFormIdentifier(def.key),
  normalizeFormIdentifier(def.code),
  normalizeFormIdentifier(def.standardCode),
  ...def.aliases.map(normalizeFormIdentifier)
]);

/**
 * Cek apakah sebuah kode atau identifier adalah salah satu dari 9 form standar bawaan PT Besmindo.
 */
export function isLegacyForm(identifier) {
  if (!identifier) return false;
  const clean = normalizeFormIdentifier(identifier);
  if (!clean) return false;

  // Jika kode memiliki format AI Form Builder dinamis (misal FRM-BMS-OPS-xxx atau FRM-BMS-HSE-xxx), bukan legacy
  if (clean.startsWith('frm-bms-') || clean.startsWith('frm_bms_') || clean.startsWith('frm-custom')) {
    return false;
  }

  // Cek langsung terhadap daftar kode/alias terdaftar
  if (LEGACY_FORM_CODES.includes(clean)) {
    return true;
  }

  // Cek substring atau matchers
  for (const def of Object.values(LEGACY_FORM_DEFINITIONS)) {
    if (clean === normalizeFormIdentifier(def.key)) return true;
    if (clean === normalizeFormIdentifier(def.code)) return true;
    if (clean === normalizeFormIdentifier(def.standardCode)) return true;
    if (def.aliases.some(a => clean === normalizeFormIdentifier(a))) return true;
  }

  return false;
}

/**
 * Dapatkan formKey kanonikal ('apar', 'eyewash', 'p3k', dll.) dari sembarang identifier.
 */
export function getLegacyFormKey(identifier) {
  if (!identifier) return null;
  const clean = normalizeFormIdentifier(identifier);
  if (!clean) return null;

  if (clean.startsWith('frm-bms-ops') || clean.startsWith('frm_bms_ops')) {
    return null;
  }

  for (const [key, def] of Object.entries(LEGACY_FORM_DEFINITIONS)) {
    if (clean === normalizeFormIdentifier(key)) return key;
    if (clean === normalizeFormIdentifier(def.code)) return key;
    if (clean === normalizeFormIdentifier(def.standardCode)) return key;
    if (def.aliases.some(a => clean === normalizeFormIdentifier(a))) {
      return key;
    }
  }

  return null;
}

/**
 * Bangun URL link inspeksi yang benar sesuai arsitektur Hybrid Rendering.
 * Jika legacy: /inspeksi/legacy/${code}
 * Jika dynamic: /inspeksi/dynamic/${code}
 */
export function getInspectionUrl(form, queryParams = '') {
  const code = form?.form_code || form?.doc_no || form?.code || form?.form_id || form?.id || '';
  const qs = queryParams ? (queryParams.startsWith('?') ? queryParams : `?${queryParams}`) : '';
  
  if (isLegacyForm(code) || isLegacyForm(form?.form_id) || isLegacyForm(form?.id)) {
    return `/inspeksi/legacy/${encodeURIComponent(code || form?.form_id)}${qs}`;
  }
  
  return `/inspeksi/dynamic/${encodeURIComponent(code)}${qs}`;
}
