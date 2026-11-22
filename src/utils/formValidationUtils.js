/**
 * formValidationUtils.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Utility terpusat untuk mendeteksi item rusak / cacat (X / Bad) dan
 * memvalidasi kewajiban pengisian catatan / keterangan kerusakan di SEMUA formulir.
 * ─────────────────────────────────────────────────────────────────────────────
 */

export const BAD_STATUS_VALUES = new Set([
  'x', '✕', '✗', '×', 'bad', 'no', 'rusak', 'kadaluarsa', 'expired', 'kurang', 'habis',
  'fail', 'tidak', 'tidak baik', 'rusak berat', 'bocor', 'pecah', 'patah', 'hilang', 'afkir',
  'kurang baik', 'turun', 'sobek', 'berkarat', 'macet', 'mampet'
]);

export const NORMAL_STATUS_VALUES = new Set([
  '✓', 'v', 'ok', 'good', 'baik', 'aman', 'lengkap', 'nihil', '-', 'n/a', 'na', 'pass', 'berlaku', 'yes'
]);

/**
 * Mengecek apakah suatu nilai status kondisi menandakan rusak / abnormal (X / Bad / dsb.)
 */
export function isStatusDamaged(val) {
  if (val === null || val === undefined) return false;
  const str = String(val).trim().toLowerCase();
  if (!str) return false;
  if (NORMAL_STATUS_VALUES.has(str)) return false;
  if (BAD_STATUS_VALUES.has(str)) return true;
  for (const b of BAD_STATUS_VALUES) {
    if (str.includes(b)) return true;
  }
  return false;
}

/**
 * Mengecek apakah baris APAR memiliki komponen rusak
 */
export function isAparRowDamaged(item) {
  if (!item) return false;
  const keys = ['handle', 'hose', 'nozle', 'nozzle', 'pengaman', 'pin', 'pressure', 'tabung'];
  return keys.some(k => isStatusDamaged(item[k]));
}

/**
 * Mengecek apakah baris APD memiliki perlengkapan rusak
 */
export function isApdRowDamaged(row) {
  if (!row) return false;
  if (row.apd && typeof row.apd === 'object') {
    if (Object.values(row.apd).some(v => isStatusDamaged(v))) return true;
  }
  return isStatusDamaged(row.kondisi) || isStatusDamaged(row.condition);
}

/**
 * Mengecek apakah baris Eye Wash / Shower memiliki komponen rusak
 */
export function isEyewashRowDamaged(item) {
  if (!item) return false;
  const keys = ['waterTank', 'waterSupply', 'waterLine', 'shower', 'cleanness', 'pump', 'eyewash', 'adhesive', 'closed', 'cover', 'kondisi', 'condition'];
  return keys.some(k => isStatusDamaged(item[k]));
}

/**
 * Mengecek apakah baris SCBA memiliki komponen rusak
 */
export function isScbaRowDamaged(item) {
  if (!item) return false;
  const keys = ['pressure', 'hose', 'cert', 'rubber', 'valve', 'whistle', 'tabung', 'kondisi', 'condition'];
  return keys.some(k => isStatusDamaged(item[k]));
}

/**
 * Mengecek apakah baris Oxigent memiliki komponen rusak
 */
export function isOxigentRowDamaged(item) {
  if (!item) return false;
  const keys = ['pressureVolume', 'regulator', 'hydroTest', 'tabung', 'valveConnection', 'kondisi', 'condition'];
  return keys.some(k => isStatusDamaged(item[k]));
}

/**
 * Mengecek apakah unit Harness memiliki ceklist cacat/rusak
 */
export function isHarnessUnitDamaged(unit) {
  if (!unit) return false;
  if (unit.checks && typeof unit.checks === 'object') {
    if (Object.values(unit.checks).some(v => isStatusDamaged(v))) return true;
  }
  return isStatusDamaged(unit.kondisi) || isStatusDamaged(unit.condition);
}

/**
 * Validasi ketat untuk memastikan setiap item yang rusak memiliki catatan/keterangan sebelum submit
 */
export function validateFormDamagedItemsRemarks(formTypeOrId, items, meta = {}, extraPayload = {}) {
  const ft = String(formTypeOrId || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // 1. APAR
  if (ft.includes('apar')) {
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (isAparRowDamaged(item)) {
          const rem = String(item.remarks || item.catatan || '').trim();
          if (!rem) {
            const label = item.type ? `${item.type} #${item.no || i + 1}` : `APAR #${item.no || i + 1}`;
            return {
              isValid: false,
              message: `Harap isi catatan / keterangan kerusakan untuk ${label} yang ditandai rusak (X) sebelum mengirim formulir.`
            };
          }
        }
      }
    }
    return { isValid: true };
  }

  // 2. APD / PPE
  if (ft.includes('apd') || ft.includes('ppe')) {
    const apdRows = Array.isArray(extraPayload.karyawan_data) && extraPayload.karyawan_data.length > 0
      ? extraPayload.karyawan_data
      : (Array.isArray(items) ? items : []);

    for (let i = 0; i < apdRows.length; i++) {
      const row = apdRows[i];
      if (isApdRowDamaged(row)) {
        const ket = String(row.keterangan || row.catatan || row.remarks || '').trim();
        if (!ket) {
          const emp = row.nama || `Karyawan #${i + 1}`;
          return {
            isValid: false,
            message: `Harap isi catatan / keterangan kerusakan APD untuk ${emp} yang ditandai rusak (X) sebelum mengirim formulir.`
          };
        }
      }
    }
    return { isValid: true };
  }

  // 3. Eye Wash & Shower
  if (ft.includes('eyewash') || ft.includes('shower')) {
    const allStations = Array.isArray(items) && items.length > 0
      ? items
      : [...(Array.isArray(extraPayload.shower_inspections) ? extraPayload.shower_inspections : []), ...(Array.isArray(extraPayload.eyewash_inspections) ? extraPayload.eyewash_inspections : [])];

    for (let i = 0; i < allStations.length; i++) {
      const item = allStations[i];
      if (isEyewashRowDamaged(item)) {
        const rem = String(item.remarks || item.catatan || '').trim();
        if (!rem) {
          const loc = item.penempatan || (item.week ? `Minggu ${item.week}` : `Stasiun #${i + 1}`);
          return {
            isValid: false,
            message: `Harap isi catatan / keterangan kerusakan untuk Eye Wash / Shower (${loc}) yang ditandai rusak (X) sebelum mengirim formulir.`
          };
        }
      }
    }
    return { isValid: true };
  }

  // 4. First Aid (P3K)
  if (ft.includes('firstaid') || ft.includes('p3k')) {
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (isStatusDamaged(item.kondisi || item.condition || item.status)) {
          const tem = String(item.temuan || item.remarks || item.catatan || '').trim();
          if (!tem) {
            const med = item.jenisObat || item.nama || `Item #${item.no || i + 1}`;
            return {
              isValid: false,
              message: `Harap isi catatan temuan / kerusakan untuk ${med} yang ditandai (X) sebelum mengirim formulir.`
            };
          }
        }
      }
    }
    return { isValid: true };
  }

  // 5. Full Body Harness
  if (ft.includes('harness')) {
    const harnessUnits = Array.isArray(extraPayload.units_data) && extraPayload.units_data.length > 0
      ? extraPayload.units_data
      : (Array.isArray(items) ? items : []);

    const hasAnyDamagedUnit = harnessUnits.some(u => isHarnessUnitDamaged(u));
    if (hasAnyDamagedUnit) {
      const metaRemark = String(meta.remark || meta.remarks || meta.catatan || '').trim();
      const hasUnitRemarks = harnessUnits.some(u => String(u.remarks || u.catatan || '').trim().length > 0);
      if (!metaRemark && !hasUnitRemarks) {
        return {
          isValid: false,
          message: 'Terdapat temuan cacat/rusak pada Full Body Harness. Harap lengkapi Catatan / Rekomendasi sebelum mengirim formulir.'
        };
      }
    }
    return { isValid: true };
  }

  // 6. SCBA & ELSA
  if (ft.includes('scba') || ft.includes('elsa')) {
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (isScbaRowDamaged(item)) {
          const rem = String(item.rekomendasi || item.remarks || item.catatan || '').trim();
          if (!rem) {
            const unit = item.category || (item.isElsa ? 'ELSA' : 'SCBA') + ` #${item.no || i + 1}`;
            return {
              isValid: false,
              message: `Harap isi catatan / keterangan kerusakan untuk ${unit} yang ditandai rusak (X) sebelum mengirim formulir.`
            };
          }
        }
      }
    }
    return { isValid: true };
  }

  // 7. Oxigent
  if (ft.includes('oxigent') || ft.includes('oxygen') || ft.includes('oksigen')) {
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (isOxigentRowDamaged(item)) {
          const rek = String(item.rekomendasi || item.remarks || item.catatan || '').trim();
          if (!rek) {
            const cyl = item.merkTypeSerial || item.tabung || `Silinder #${i + 1}`;
            return {
              isValid: false,
              message: `Harap isi catatan / rekomendasi kerusakan untuk Silinder Oksigen (${cyl}) sebelum mengirim formulir.`
            };
          }
        }
      }
    }
    return { isValid: true };
  }

  // 8. Spill Kit
  if (ft.includes('spill')) {
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (isStatusDamaged(item.kondisi || item.condition || item.status)) {
          const tem = String(item.temuan || item.remarks || item.catatan || '').trim();
          if (!tem) {
            const name = item.daftarIsi || item.item || `Item #${i + 1}`;
            return {
              isValid: false,
              message: `Harap isi catatan temuan / kerusakan untuk ${name} yang ditandai (X) sebelum mengirim formulir.`
            };
          }
        }
      }
    }
    return { isValid: true };
  }

  // 9. Stretcher / Tandu
  if (ft.includes('stretcher') || ft.includes('tandu')) {
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (isStatusDamaged(item.condition || item.kondisi || item.status)) {
          const rem = String(item.remarks || item.catatan || '').trim();
          if (!rem) {
            return {
              isValid: false,
              message: `Harap isi catatan / keterangan untuk item pemeriksaan #${item.id || i + 1} yang ditandai tidak baik sebelum mengirim formulir.`
            };
          }
        }
      }
    }
    return { isValid: true };
  }

  // 10. Fallback: Custom / Dynamic Forms
  if (Array.isArray(items)) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const cond = item.col_cond || item.kondisi || item.condition || item.status || '';
      if (isStatusDamaged(cond)) {
        const rem = String(item.col_findings || item.notes || item.temuan || item.catatan || item.remarks || '').trim();
        if (!rem) {
          const name = item.col_item || item.name || item.item || `Item #${i + 1}`;
          return {
            isValid: false,
            message: `Harap isi catatan / keterangan untuk parameter "${name}" yang ditandai rusak / tidak normal sebelum mengirim formulir.`
          };
        }
      }
    }
  }

  return { isValid: true };
}
