import * as XLSX from 'xlsx';
import { cleanDocumentTitle } from '../pages/admin/AIFormBuilder';

/**
 * Membaca dan mem-parsing berkas Excel (.xlsx / .xls) menjadi skema universal_grid yang lengkap
 * Mendukung pembacaan kop Besmindo, metadata, header multi-level, dan baris data pemeriksaan.
 */
export async function parseExcelForm(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });

        if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
          throw new Error('Berkas Excel tidak memiliki sheet yang valid.');
        }

        // Ambil sheet pertama
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];

        // Konversi ke 2D array of rows
        const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

        if (!rawRows || rawRows.length === 0) {
          throw new Error('Sheet Excel kosong.');
        }

        // Ekstraksi Kop dan Metadata
        let formName = '';
        let subtitle = '';
        let formCode = '';
        let revision = '00';
        let effectiveDate = new Date().toISOString().split('T')[0];
        let inspectorTitle = 'HES Field Officer';
        let approverTitle = 'Tool Pusher';

        // Scan 8 baris pertama untuk mencari title, kode dokumen, revisi, tanggal
        let headerRowIndex = -1;

        for (let i = 0; i < Math.min(rawRows.length, 10); i++) {
          const row = rawRows[i];
          const rowText = row.map(c => String(c).trim()).filter(Boolean).join(' ');

          // Cek judul formulir
          if (!formName && /form|inspeksi|inspection|checklist/i.test(rowText) && !/no(\.|\s)?formulir/i.test(rowText)) {
            // Ambil sel teks yang paling relevan
            for (const cell of row) {
              const str = String(cell).trim();
              if (str.length > 5 && /form|inspeksi|inspection/i.test(str) && !/besmindo/i.test(str)) {
                formName = str;
                break;
              }
            }
          }

          // Cek subtitle / lembar pemeriksaan
          if (!subtitle && /lembar pemeriksaan|monthly inspection|kelengkapan/i.test(rowText)) {
            for (const cell of row) {
              const str = String(cell).trim();
              if (/lembar pemeriksaan|monthly inspection|kelengkapan/i.test(str)) {
                subtitle = str;
                break;
              }
            }
          }

          // Cek kode nomor formulir (BMSD/..., FRM-..., dsb)
          const bmsMatch = rowText.match(/BMSD\/[A-Za-z0-9/-]+|FRM-[A-Za-z0-9/-]+/i);
          if (bmsMatch && !formCode) {
            formCode = bmsMatch[0];
          }

          // Cek revisi
          const revMatch = rowText.match(/revisi\s*[:=]?\s*([#A-Za-z0-9]+)/i);
          if (revMatch) {
            revision = revMatch[1];
          }

          // Cek tanggal efektif
          const dateMatch = rowText.match(/tanggal\s*efektif\s*[:=]?\s*([0-9A-Za-z\s]+)/i);
          if (dateMatch) {
            effectiveDate = dateMatch[1].trim();
          }

          // Cek baris header tabel (mengandung No, Item, Parameter, Daftar Isi, dsb.)
          const hasNoCol = row.some(c => /^(no\.?|nomor|no)$/i.test(String(c).trim()));
          const hasItemCol = row.some(c => /item|komponen|daftar isi|parameter|jenis obat|nama karyawan|merk/i.test(String(c).trim()));

          if (hasNoCol && hasItemCol && headerRowIndex === -1) {
            headerRowIndex = i;
          }
        }

        // Jika belum menemukan header row secara eksplisit, cari baris dengan jumlah teks terbanyak
        if (headerRowIndex === -1) {
          let maxNonEmpty = 0;
          for (let i = 0; i < Math.min(rawRows.length, 12); i++) {
            const count = rawRows[i].filter(c => String(c).trim() !== '').length;
            if (count > maxNonEmpty && count >= 3) {
              maxNonEmpty = count;
              headerRowIndex = i;
            }
          }
        }

        // Fallback jika tetap tidak ditemukan
        if (headerRowIndex === -1) headerRowIndex = 0;

        const mainHeaderRow = rawRows[headerRowIndex];
        const nextRow = rawRows[headerRowIndex + 1] || [];

        // Cek apakah ada multi-level header (baris bawahnya memiliki sub-header seperti Good, Bad, Pass, Fail)
        const isMultiLevel = nextRow.some(c => /good|bad|baik|rusak|pass|fail|berlaku|expire|top guard|v-guard|cotton|hdhg/i.test(String(c).trim()));

        const columns = [];
        const leafColumnIds = [];

        if (isMultiLevel) {
          let currentGroup = null;

          for (let c = 0; c < Math.max(mainHeaderRow.length, nextRow.length); c++) {
            const topCell = String(mainHeaderRow[c] || '').trim();
            const subCell = String(nextRow[c] || '').trim();

            if (topCell && topCell !== currentGroup?.label) {
              // Jika sel bawahnya juga terisi sub-label, jadikan grup
              if (subCell) {
                currentGroup = {
                  id: `col_grp_${c + 1}`,
                  label: topCell,
                  subColumns: []
                };
                columns.push(currentGroup);
              } else {
                currentGroup = null;
                const colId = `col_${c + 1}`;
                columns.push({
                  id: colId,
                  label: topCell,
                  type: inferColumnType(topCell),
                  width: topCell.toLowerCase().includes('no') ? '50px' : '180px'
                });
                leafColumnIds.push({ colId, index: c });
              }
            }

            if (subCell && currentGroup) {
              const subId = `col_sub_${c + 1}`;
              currentGroup.subColumns.push({
                id: subId,
                label: subCell,
                type: inferColumnType(subCell)
              });
              leafColumnIds.push({ colId: subId, index: c });
            } else if (subCell && !currentGroup) {
              const colId = `col_${c + 1}`;
              columns.push({
                id: colId,
                label: subCell,
                type: inferColumnType(subCell)
              });
              leafColumnIds.push({ colId, index: c });
            }
          }
        } else {
          // Single level header
          mainHeaderRow.forEach((cell, cIdx) => {
            const label = String(cell).trim();
            if (label) {
              const colId = `col_${cIdx + 1}`;
              columns.push({
                id: colId,
                label,
                type: inferColumnType(label),
                width: label.toLowerCase().includes('no') ? '50px' : '180px'
              });
              leafColumnIds.push({ colId, index: cIdx });
            }
          });
        }

        // Ekstraksi Baris Data (Row Data)
        const dataStartRow = isMultiLevel ? headerRowIndex + 2 : headerRowIndex + 1;
        const rows = [];

        for (let r = dataStartRow; r < rawRows.length; r++) {
          const rowData = rawRows[r];
          const hasContent = rowData.some(c => String(c).trim() !== '');

          // Stop jika baris kosong atau sudah masuk blok tanda tangan / footer
          const rowStr = rowData.map(c => String(c).trim()).join(' ');
          if (/inspected by|diperiksa oleh|acknowledged by|diketahui oleh|tool pusher|hes field/i.test(rowStr)) {
            // Cek nama penandatangan
            if (/hes field|field officer/i.test(rowStr)) inspectorTitle = 'HES Field Officer';
            if (/tool pusher/i.test(rowStr)) approverTitle = 'Tool Pusher';
            break;
          }

          if (hasContent) {
            const rowObj = { id: `row_${rows.length + 1}` };
            leafColumnIds.forEach(({ colId, index }) => {
              const rawVal = rowData[index];
              rowObj[colId] = rawVal !== undefined ? String(rawVal).trim() : '';
            });

            // Re-index No jika kolom pertama
            if (leafColumnIds[0] && (leafColumnIds[0].colId.includes('no') || columns[0]?.label.toLowerCase().includes('no'))) {
              rowObj[leafColumnIds[0].colId] = String(rows.length + 1);
            }

            rows.push(rowObj);
          }
        }

        // Normalisasi Judul & Kode Form
        const cleanTitle = formName ? cleanDocumentTitle(formName) : cleanDocumentTitle(file.name);
        const finalCode = formCode || `FRM-BMS-${Math.floor(100 + Math.random() * 900)}`;

        resolve({
          formCode: finalCode,
          formName: cleanTitle,
          formTitle: cleanTitle,
          subtitle: subtitle || 'Lembar Pemeriksaan Kelayakan Lapangan K3',
          revision: revision || '00',
          effectiveDate: effectiveDate || new Date().toISOString().split('T')[0],
          layout_type: 'universal_grid',
          category: 'Pemeriksaan Lapangan K3',
          version: revision || '1.0.0',
          rigStandard: 'SOP PT Besmindo Materi Sewatama',
          description: `Formulir hasil impor otomatis dari berkas Excel "${file.name}".`,
          columns: columns.length > 0 ? columns : [
            { id: 'col_1', label: 'No', type: 'text', width: '50px' },
            { id: 'col_2', label: 'Item Pemeriksaan', type: 'text' },
            { id: 'col_3', label: 'Kondisi', type: 'checklist' }
          ],
          rows: rows.length > 0 ? rows : [
            { id: 'row_1', col_1: '1', col_2: 'Item Pemeriksaan 1', col_3: 'Baik' }
          ],
          inspectorTitle,
          approverTitle
        });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = () => reject(new Error('Gagal membaca berkas Excel.'));
    reader.readAsArrayBuffer(file);
  });
}

/**
 * Menentukan tipe input kolom berdasarkan teks labelnya
 */
function inferColumnType(label) {
  const lower = (label || '').toLowerCase();
  if (/kondisi|status|kelaikan|pass|fail|good|bad|baik|rusak|ok|checklist/i.test(lower)) {
    return 'checklist';
  }
  if (/qty|jumlah|ukuran|berat|load|volume|psi|kg|unit/i.test(lower)) {
    return 'number';
  }
  if (/tanggal|date|kadaluarsa|expire/i.test(lower)) {
    return 'date';
  }
  return 'text';
}

/**
 * Membuat dan mengunduh berkas Template Excel resmi PT Besmindo
 * untuk mempermudah Admin menyusun formulir baru di Excel lalu mengunggahnya.
 */
export function downloadExcelTemplate() {
  const wb = XLSX.utils.book_new();

  const data = [
    ['PT. BESMINDO MATERI SEWATAMA'],
    ['Formulir Inspeksi K3 Lapangan'],
    ['Lembar Pemeriksaan Kelengkapan & Kelaikan Teknis Rig'],
    ['No Formulir: BMSD/99/FO/HSE/01/26', '', '', 'No. Revisi: 00', '', 'Tanggal Efektif: 2026-01-01'],
    [],
    ['NO.', 'Daftar Isi / Item Pemeriksaan', 'Lokasi Penempatan', 'Kondisi Fisik', 'Uji Fungsi', 'Jumlah / Qty', 'Temuan / Catatan K3'],
    ['1', 'Box Kontainer & Wadah Unit', 'Rig Floor', 'Baik', 'Pass', '1', 'Terkunci rapat'],
    ['2', 'Kondisi Baut, Klem & Pengunci', 'Wellhead Area', 'Baik', 'Pass', '4', 'Kencang & nihil korosi'],
    ['3', 'Selang Tekanan & Nozzle Pengaman', 'Mud Pit', 'Baik', 'Pass', '1', 'Lentur tanpa retak'],
    ['4', 'Label Sertifikasi & Tag Validasi', 'Unit Base', 'Baik', 'Pass', '1', 'Masa berlaku aktif'],
    ['5', 'Kebersihan & Area Bebas Hambatan', 'Station Perimeter', 'Baik', 'Pass', '1', 'Radius 1 meter aman'],
    [],
    ['Note : List dapat disesuaikan dengan kebutuhan kontrak pelanggan'],
    [],
    ['Inspected by / Diperiksa Oleh', '', '', '', 'Acknowledged by / Diketahui Oleh'],
    [],
    ['( HES Field Officer )', '', '', '', '( Tool Pusher )']
  ];

  const ws = XLSX.utils.aoa_to_sheet(data);

  // Set lebar kolom agar rapi saat dibuka di Excel
  ws['!cols'] = [
    { wch: 8 },  // NO
    { wch: 35 }, // Item
    { wch: 20 }, // Lokasi
    { wch: 15 }, // Kondisi
    { wch: 15 }, // Uji
    { wch: 15 }, // Qty
    { wch: 30 }  // Temuan
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Template_Form_K3');
  XLSX.writeFile(wb, 'Template_Form_Inspeksi_K3_PT_Besmindo.xlsx');
}
