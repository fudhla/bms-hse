import React, { useState, useEffect } from 'react';
import { CheckCircle, AlertCircle, Flame, Layers, ShieldCheck, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInspectionForm } from '../../hooks/useInspectionForm';
import { generateAparPDF, generateAparExcel } from '../../utils/exportUtils';
import FormActionHeader from './FormActionHeader';
import FormSubmitFooter from './FormSubmitFooter';
import FormHeaderMetadata from './FormHeaderMetadata';
import DigitalSignatureSection from './DigitalSignatureSection';
import { isAparRowDamaged } from '../../utils/formValidationUtils';

// ── 1. TEMPLATE DEFAULT BARIS APAR STANDAR (14 UNIT) ──────────────────────
export const STANDAR_APAR_ITEMS = [
  { no: 1, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Accumulator', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 2, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Rig Currier', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 3, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Mud Pump', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 4, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Tanki', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 5, type: 'CO', sn: '', tahun: '', penempatan: 'Genset', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 6, type: 'CO', sn: '', tahun: '', penempatan: 'Mud Pump', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 7, type: 'CO', sn: '', tahun: '', penempatan: 'Firex Box', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 8, type: 'Powder 150 Found', sn: '', tahun: '', penempatan: 'Firex Box', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 9, type: 'Foam 100 ltr', sn: '', tahun: '', penempatan: 'Firex Box', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  ...Array.from({ length: 5 }, (_, i) => ({
    no: 10 + i, type: '', sn: '', tahun: '', penempatan: '', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: ''
  }))
];

// ── 2. TEMPLATE DEFAULT BARIS APAR HYBRID (23 UNIT) ───────────────────────
export const HYBRID_APAR_ITEMS = [
  // 8 Baris Powder 9 Kg ABC
  { no: 1, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Accumulator', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 2, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Rig Currier', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 3, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Mud Pump 1', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 4, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Mud Pump 2', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 5, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Tanki 1', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 6, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Tanki 2', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 7, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Substructure', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 8, type: 'Powder 9 Kg ABC', sn: '', tahun: '', penempatan: 'Doghouse', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  // 6 Baris CO
  { no: 9, type: 'CO', sn: '', tahun: '', penempatan: 'Genset 1', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 10, type: 'CO', sn: '', tahun: '', penempatan: 'Genset 2', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 11, type: 'CO', sn: '', tahun: '', penempatan: 'Mud Pump', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 12, type: 'CO', sn: '', tahun: '', penempatan: 'Firex Box', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 13, type: 'CO', sn: '', tahun: '', penempatan: 'Electric Room', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  { no: 14, type: 'CO', sn: '', tahun: '', penempatan: 'SCR House', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'N/A', tabung: 'Good', berat: '', remarks: '' },
  // 2 Baris Powder 150 Found
  { no: 15, type: 'Powder 150 Found', sn: '', tahun: '', penempatan: 'Firex Box 1', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 16, type: 'Powder 150 Found', sn: '', tahun: '', penempatan: 'Firex Box 2', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  // 2 Baris Foam 100 ltr
  { no: 17, type: 'Foam 100 ltr', sn: '', tahun: '', penempatan: 'Firex Box 1', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  { no: 18, type: 'Foam 100 ltr', sn: '', tahun: '', penempatan: 'Firex Box 2', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: '' },
  // 5 Baris Tambahan
  ...Array.from({ length: 5 }, (_, i) => ({
    no: 19 + i, type: '', sn: '', tahun: '', penempatan: '', handle: 'Good', hose: 'Good', nozle: 'Good', pengaman: 'Good', pin: 'Good', pressure: 'Good', tabung: 'Good', berat: '', remarks: ''
  }))
];

// ── 3. KOMPONEN PANEL TAB INDEPENDEN (ISOLASI TOTAL) ──────────────────────
function AparTabPanel({
  subType,
  label,
  docSubtitle,
  docIndo,
  defaultItems,
  onBack,
  currentUser,
  overrideRigNo = null,
  viewMonth = null,
  viewYear = null
}) {
  const { user: authUser } = useAuth();
  const user = currentUser || authUser;
  const isKaryawan = user?.role === 'karyawan';
  const assignedRig = user?.rig_name || '';

  const [meta, setMeta] = useState({
    inspectionDate: new Date().toISOString().split('T')[0],
    lastInspectionDate: '',
    lokasi: '',
    statusRig: '',
    rigNo: overrideRigNo || (isKaryawan && assignedRig ? assignedRig : ''),
    inspectedBy: '',
    acknowledgedBy: '',
    userName: '',
    signatures: {}
  });

  // Sinkronisasi rigNo: URL override > assigned rig
  useEffect(() => {
    const targetRig = overrideRigNo || (isKaryawan && assignedRig ? assignedRig : '');
    if (!targetRig) return;
    setMeta(prev => (prev.rigNo === targetRig ? prev : { ...prev, rigNo: targetRig }));
  }, [overrideRigNo, isKaryawan, assignedRig]);

  const [items, setItems] = useState(() => defaultItems.map(it => ({ ...it })));

  const formId = `apar_${subType}`;
  const formType = `apar_${subType}`;

  const {
    recordId,
    status,
    statusLaporan,
    catatanAdmin,
    isLocked,
    isAdmin,
    adminEditMode,
    submitting,
    savingDraft,
    isDirty,
    saveState,
    headerErrors,
    message,
    validateBeforeSubmit,
    handleFinalSubmit,
    handleBack,
    saveDraftImmediately,
    handleAdminStartEdit,
    handleAdminCancelEdit,
    handleAdminSaveEdit,
    buildExportPayload,
    initialData,
    initialLoaded
  } = useInspectionForm({
    formId,
    formType,
    formCode: 'BMSD/13/FO/HSE/12/25',
    rigNo: meta.rigNo,
    overrideRigNo,
    viewMonth,
    viewYear,
    onBack,
    meta,
    setMeta,
    items,
    setItems,
    extraPayload: { apar_sub_type: subType, apar_rows_managed: true }
  });

  const handleExportAparPdf = async () => {
    try {
      const payload = buildExportPayload();
      await generateAparPDF(payload, `apar_${subType}`);
    } catch (err) {
      console.error('Error generating APAR PDF:', err);
    }
  };

  const handleExportAparExcel = async () => {
    try {
      const payload = buildExportPayload();
      await generateAparExcel(payload, `apar_${subType}`);
    } catch (err) {
      console.error('Error generating APAR Excel:', err);
    }
  };

  // Pulihkan rows dari data database / draft lokal jika ada (hormati baris dinamis hasil tambah/hapus)
  useEffect(() => {
    if (!initialData) return;
    const formData = initialData.form_data || initialData;
    const savedItems = formData?.items || formData?.rows;
    if (savedItems && Array.isArray(savedItems) && savedItems.length > 0) {
      if (!formData?.apar_rows_managed && !formData?.meta && savedItems.length < defaultItems.length) {
        // Fallback hanya untuk record sangat lama sebelum dukungan baris dinamis
        const merged = defaultItems.map((defRow, idx) => {
          if (idx < savedItems.length) {
            return { ...defRow, ...savedItems[idx] };
          }
          return { ...defRow };
        });
        setItems(merged);
      } else {
        setItems(savedItems);
      }
    }
  }, [initialData, defaultItems]);

  const handleMetaChange = (e) => {
    if (isLocked) return;
    setMeta({ ...meta, [e.target.name]: e.target.value });
  };

  const handleItemChange = (index, field, value) => {
    if (isLocked) return;
    const updated = [...items];
    const nextRow = { ...updated[index], [field]: value };
    if (field === 'type') {
      const upperType = String(value || '').trim().toUpperCase();
      const becomesCO2 = upperType === 'CO' || upperType.includes('CO2');
      if (becomesCO2) {
        nextRow.pressure = 'N/A';
      } else if (updated[index].pressure === 'N/A') {
        nextRow.pressure = 'Good';
      }
    }
    updated[index] = nextRow;
    setItems(updated);
  };

  const handleAddRow = () => {
    if (isLocked) return;
    const currentYear = String(new Date().getFullYear());
    const newRow = {
      id: `apar_${subType}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      no: items.length + 1,
      type: '',
      sn: '',
      tahun: currentYear,
      penempatan: '',
      handle: 'Good',
      hose: 'Good',
      nozle: 'Good',
      pengaman: 'Good',
      pin: 'Good',
      pressure: 'Good',
      tabung: 'Good',
      berat: '',
      remarks: ''
    };
    setItems([...items, newRow]);
  };

  const handleRemoveRow = (index) => {
    if (isLocked) return;
    if (items.length <= 1) {
      alert('Minimal harus ada 1 unit APAR pada tabel.');
      return;
    }
    const targetRow = items[index] || {};
    const hasCondIssue = ['handle', 'hose', 'nozle', 'pengaman', 'pin', 'pressure', 'tabung'].some(
      k => targetRow[k] === 'Bad'
    );
    const hasUserContent = Boolean(
      String(targetRow.sn || '').trim() ||
      String(targetRow.penempatan || '').trim() ||
      String(targetRow.remarks || '').trim() ||
      String(targetRow.berat || '').trim() ||
      hasCondIssue
    );
    if (hasUserContent) {
      const confirmed = window.confirm(
        `Hapus unit APAR #${index + 1}${targetRow.type ? ` (${targetRow.type})` : ''}?`
      );
      if (!confirmed) return;
    }
    const updated = items
      .filter((_, idx) => idx !== index)
      .map((row, idx) => ({ ...row, no: idx + 1 }));
    setItems(updated);
  };

  const handleSignatureChange = (roleKey, sigData) => {
    if (isLocked) return;
    setMeta(prev => {
      const newSignatures = { ...(prev.signatures || {}) };
      if (sigData) {
        newSignatures[roleKey] = sigData;
      } else {
        delete newSignatures[roleKey];
      }
      const next = { ...prev, signatures: newSignatures };
      if (sigData?.name) {
        if (roleKey === 'hfo' || roleKey === 'wfo') {
          next.inspectedBy = sigData.name;
          next.hfoName = sigData.name;
        } else if (roleKey === 'toolpush') {
          next.acknowledgedBy = sigData.name;
        } else if (roleKey === 'user') {
          next.userName = sigData.name;
        }
      }
      return next;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleFinalSubmit();
  };

  return (
    <div className="form-sheet bg-white border border-slate-300 shadow-md rounded-2xl p-3 sm:p-4 w-full max-w-none text-xs font-sans">
      {/* Header Bar Kontrol & Auto-Save / Export */}
      <FormActionHeader
        title="APAR Inspection"
        onBack={handleBack}
        docNo="BMSD/ 13/ FO/ HSE/ 12/ 25"
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onExportPdf={handleExportAparPdf}
        onExportExcel={handleExportAparExcel}
        statusLaporan={statusLaporan}
        catatanAdmin={catatanAdmin}
        onStartAdminEdit={handleAdminStartEdit}
        onCancelAdminEdit={handleAdminCancelEdit}
        onSaveAdminEdit={handleAdminSaveEdit}
        submitting={submitting}
        isDirty={isDirty}
        savingDraft={savingDraft}
      />

      {/* Alert Status Pesan */}
      {message.text && (
        <div className={`p-3 rounded-xl mb-4 flex items-center space-x-2 ${
          message.type === 'success' 
            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' 
            : 'bg-rose-50 text-rose-800 border border-rose-200'
        }`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span className="font-semibold">{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* CONTAINER FORMULIR (Non-interaktif jika isLocked, tanpa memudarkan warna/abu-abu) */}
        <div className={`space-y-6 ${isLocked ? 'pointer-events-none select-text' : ''}`}>
          {/* KOP FORMULIR FISIK (Clean Paper Document Border & Surfaces) */}
          <div className="border border-slate-300 rounded-xl overflow-hidden shadow-xs text-slate-900 bg-white">
            <div className="grid grid-cols-12 divide-x divide-y sm:divide-y-0 divide-slate-300">
              {/* Logo Section */}
              <div className="col-span-12 sm:col-span-3 p-3 flex items-center justify-center bg-white">
                <img 
                  src="/logo-baru.png" 
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = '/besmindo-logo.png';
                  }}
                  alt="PT. Besmindo Materi Sewatama" 
                  className="max-w-full max-h-14 sm:max-h-16 h-auto object-contain"
                />
              </div>

              {/* Title Section (2 Baris: Judul Resmi Huruf Kapital & Subjudul Bahasa Indonesia) */}
              <div className="col-span-12 sm:col-span-5 p-3 text-center flex flex-col items-center justify-center bg-slate-50/80">
                <h1 className="font-black text-sm sm:text-base text-slate-900 uppercase tracking-wide">
                  {docSubtitle?.toUpperCase() || (subType === 'hybrid' ? 'APAR INSPECTION (HYBRID)' : 'APAR INSPECTION (KONVENSIONAL)')}
                </h1>
                <p className="font-semibold text-xs text-slate-600 italic mt-0.5">
                  {docIndo || (subType === 'hybrid' ? 'Lembar Pemeriksaan Bulanan Alat Pemadam Api Ringan (Hybrid)' : 'Lembar Pemeriksaan Bulanan Alat Pemadam Api Ringan (Konvensional)')}
                </p>
              </div>

              {/* Meta Document Section */}
              <div className="col-span-12 sm:col-span-4 text-[10px] font-semibold divide-y divide-slate-300 bg-white">
                <div className="flex justify-between p-2">
                  <span className="text-slate-500">No Formulir</span>
                  <span className="font-mono font-bold text-slate-800">: BMSD/ 13/ FO/ HSE/ 12/ 25</span>
                </div>
                <div className="flex justify-between p-2">
                  <span className="text-slate-500">No. Revisi</span>
                  <span className="font-mono font-bold text-slate-800">: 06</span>
                </div>
                <div className="flex justify-between p-2">
                  <span className="text-slate-500">Tanggal Efektif</span>
                  <span className="font-mono font-bold text-slate-800">: 29 Desember 2025</span>
                </div>
              </div>
            </div>

            {/* METADATA INPUT FIELD SECTION (2 Kolom Simetris Sesuai Format Resmi K3) */}
            <FormHeaderMetadata
              meta={meta}
              onMetaChange={handleMetaChange}
              isLocked={isLocked}
              errors={headerErrors}
            >
              {/* Baris 1: Inspection date / tanggal pemeriksaan */}
              <div className="flex items-center space-x-2">
                <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                  Inspection date / tanggal pemeriksaan
                </label>
                <span className="font-normal text-slate-700 flex-shrink-0">:</span>
                <input
                  type="date"
                  name="inspectionDate"
                  value={meta.inspectionDate}
                  onChange={handleMetaChange}
                  readOnly={isLocked}
                  className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                  required
                />
              </div>

              {/* Baris 2: Last Inspection Date / Tgl Pemeriksaan Terakhir */}
              <div className="flex items-center space-x-2">
                <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
                  Last Inspection Date / Tgl Pemeriksaan Terakhir <span className="text-rose-500 font-bold">*</span>
                </label>
                <span className="font-normal text-slate-700 flex-shrink-0">:</span>
                <input
                  type="date"
                  name="lastInspectionDate"
                  data-last-inspection
                  value={meta.lastInspectionDate}
                  onChange={handleMetaChange}
                  readOnly={isLocked}
                  className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                  required
                />
              </div>

              {/* Baris 3: Rig No */}
              <div className="flex items-center space-x-2">
                <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                  Rig No
                </label>
                <span className="font-normal text-slate-700 flex-shrink-0">:</span>
                <input
                  type="text"
                  name="rigNo"
                  value={meta.rigNo}
                  onChange={handleMetaChange}
                  readOnly={isLocked || isKaryawan}
                  placeholder="Contoh: BMS 01"
                  className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                  required
                />
              </div>
            </FormHeaderMetadata>
          </div>

        {/* TABEL CHECKLIST INSPEKSI FISIK (Clean Paper Document Table) */}
        <div className="overflow-x-auto border border-slate-300 rounded-xl shadow-xs bg-white pointer-events-auto table-scrollbar">
          <table className="w-full table-fixed border-collapse text-[10px] text-slate-900">
            <colgroup>
              <col className="w-[28px]" />
              <col className="w-[14%]" />
              <col className="w-[46px]" />
              <col className="w-[12%]" />
              <col className="w-[24px]" /><col className="w-[24px]" />
              <col className="w-[22px]" /><col className="w-[22px]" />
              <col className="w-[22px]" /><col className="w-[22px]" />
              <col className="w-[29px]" /><col className="w-[29px]" />
              <col className="w-[24px]" /><col className="w-[24px]" />
              <col className="w-[29px]" /><col className="w-[29px]" />
              <col className="w-[24px]" /><col className="w-[24px]" />
              <col className="w-[88px]" />
              <col />
              {!isLocked && <col className="w-[54px]" />}
            </colgroup>
            <thead>
              {/* BARIS 1: Header Utama */}
              <tr className="bg-slate-100 border-b border-slate-300 font-bold text-center text-slate-800 text-[9.5px] xl:text-[10px]">
                <th rowSpan={4} className="border-r border-slate-300 p-0.5 whitespace-nowrap">NO</th>
                <th rowSpan={4} className="border-r border-slate-300 p-1 whitespace-normal break-normal leading-tight">TYPE / SERIAL NO</th>
                <th rowSpan={4} className="border-r border-slate-300 p-1 whitespace-nowrap">TAHUN</th>
                <th rowSpan={4} className="border-r border-slate-300 p-1 whitespace-normal break-normal leading-tight">PENEMPATAN</th>
                <th colSpan={14} className="border-r border-slate-300 p-1 bg-slate-200/90 tracking-wide text-slate-900 font-black">Inspeksi Bulanan</th>
                <th rowSpan={2} className="border-r border-slate-300 p-1 bg-slate-200/90 font-black whitespace-normal break-normal leading-tight">Inspeksi 6 Bulan</th>
                <th rowSpan={4} className={`${!isLocked ? 'border-r border-slate-300 ' : ''}p-1 whitespace-normal break-normal leading-tight`}>REMARKS</th>
                {!isLocked && (
                  <th rowSpan={4} className="p-1 bg-slate-200 whitespace-nowrap text-center align-middle">ACTION</th>
                )}
              </tr>

              {/* BARIS 2: Title CONDITION */}
              <tr className="bg-slate-100 border-b border-slate-300 font-bold text-center">
                <th colSpan={14} className="border-r border-slate-300 p-1 tracking-wider text-xs bg-slate-100 text-slate-800">CONDITION</th>
              </tr>

              {/* BARIS 3: Sub-Header Nama Komponen APAR & BERAT */}
              <tr className="bg-slate-100/90 border-b border-slate-300 font-bold text-center text-[8px] xl:text-[9px] uppercase text-slate-700">
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">HANDLE</th>
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">HOSE</th>
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">NOZLE</th>
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">PENGAMAN TABUNG</th>
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">PIN HANDLE</th>
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">PRESSURE GAUGE</th>
                <th colSpan={2} className="border-r border-slate-300 px-0.5 py-1 whitespace-normal break-normal leading-tight">TABUNG</th>
                <th rowSpan={2} className="border-r border-slate-300 p-1 bg-slate-100 whitespace-normal break-normal leading-tight">BERAT</th>
              </tr>

              {/* BARIS 4: Simbol Good (✓) / Bad (✗) */}
              <tr className="bg-slate-50 border-b border-slate-300 font-bold text-center">
                {/* Handle */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
                {/* Hose */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
                {/* Nozle */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
                {/* Pengaman Tabung */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
                {/* Pin Handle */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
                {/* Pressure Gauge */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
                {/* Tabung */}
                <th className="border-r border-slate-200 p-0.5 text-emerald-700 bg-emerald-50 font-black text-xs" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-300 p-0.5 text-rose-700 bg-rose-50 font-black text-xs" title="Bad / Silang">✗</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-medium">
              {items.map((item, idx) => {
                const isCO2 = String(item.type || '').trim().toUpperCase() === 'CO' || String(item.type || '').trim().toUpperCase().includes('CO2');

                return (
                  <tr 
                    key={item.id || `${subType}_row_${idx}`} 
                    className="bg-white even:bg-slate-50/70 hover:bg-blue-50/50 transition-colors text-center"
                  >
                    {/* NO */}
                    <td className="border-r border-slate-200 font-bold p-1 text-slate-700 bg-slate-50/60">
                      {idx + 1}
                    </td>

                    {/* TYPE / SERIAL NO */}
                    <td className="border-r border-slate-200 p-1 text-left space-y-1">
                      <input
                        type="text"
                        value={item.type}
                        onChange={(e) => handleItemChange(idx, 'type', e.target.value)}
                        placeholder="Type APAR"
                        readOnly={isLocked}
                        className="w-full min-w-0 font-bold text-slate-900 bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none text-[10px]"
                      />
                      <div className="flex items-center space-x-1 min-w-0">
                        <span className="text-[9px] font-bold text-slate-400 shrink-0">SN:</span>
                        <input
                          type="text"
                          value={item.sn}
                          onChange={(e) => handleItemChange(idx, 'sn', e.target.value)}
                          placeholder="No. Seri"
                          readOnly={isLocked}
                          className="w-full min-w-0 text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none text-[10px]"
                        />
                      </div>
                    </td>

                    {/* TAHUN */}
                    <td className="border-r border-slate-200 p-1">
                      <input
                        type="text"
                        value={item.tahun}
                        onChange={(e) => handleItemChange(idx, 'tahun', e.target.value)}
                        placeholder="2025"
                        readOnly={isLocked}
                        className="w-full min-w-0 text-center text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none"
                      />
                    </td>

                    {/* PENEMPATAN */}
                    <td className="border-r border-slate-200 p-1 text-left">
                      <input
                        type="text"
                        value={item.penempatan}
                        onChange={(e) => handleItemChange(idx, 'penempatan', e.target.value)}
                        placeholder="Lokasi"
                        readOnly={isLocked}
                        className="w-full text-left font-semibold text-slate-800 bg-transparent border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none"
                      />
                    </td>

                    {/* CONDITION FIELDS (Good/Bad Radio Toggles) */}
                    {['handle', 'hose', 'nozle', 'pengaman', 'pin'].map((fieldKey) => (
                      <React.Fragment key={fieldKey}>
                        <td className="border-r border-slate-200 p-0.5">
                          <input
                            type="radio"
                            name={`cond_${subType}_${fieldKey}_${idx}`}
                            checked={item[fieldKey] === 'Good'}
                            onChange={isLocked ? undefined : () => handleItemChange(idx, fieldKey, 'Good')}
                            readOnly={isLocked}
                            title="✓ (Good / Ceklis)"
                            className={`w-3.5 h-3.5 text-emerald-600 accent-emerald-600 focus:ring-0 ${
                              isLocked ? 'pointer-events-none cursor-default' : 'cursor-pointer'
                            }`}
                          />
                        </td>
                        <td className="border-r border-slate-200 p-0.5">
                          <input
                            type="radio"
                            name={`cond_${subType}_${fieldKey}_${idx}`}
                            checked={item[fieldKey] === 'Bad'}
                            onChange={isLocked ? undefined : () => handleItemChange(idx, fieldKey, 'Bad')}
                            readOnly={isLocked}
                            title="✗ (Bad / Silang)"
                            className={`w-3.5 h-3.5 text-rose-600 accent-rose-600 focus:ring-0 ${
                              isLocked ? 'pointer-events-none cursor-default' : 'cursor-pointer'
                            }`}
                          />
                        </td>
                      </React.Fragment>
                    ))}

                    {/* PRESSURE GAUGE (Blacked out / styled for CO2 rows) */}
                    {isCO2 ? (
                      <td colSpan={2} className="border-r border-slate-200 bg-slate-200/50 text-center text-slate-400 font-mono text-[9px]">
                        N/A (CO2)
                      </td>
                    ) : (
                      <>
                        <td className="border-r border-slate-200 p-0.5">
                          <input
                            type="radio"
                            name={`cond_${subType}_pressure_${idx}`}
                            checked={item.pressure === 'Good'}
                            onChange={isLocked ? undefined : () => handleItemChange(idx, 'pressure', 'Good')}
                            readOnly={isLocked}
                            title="✓ (Good / Ceklis)"
                            className={`w-3.5 h-3.5 text-emerald-600 accent-emerald-600 focus:ring-0 ${
                              isLocked ? 'pointer-events-none cursor-default' : 'cursor-pointer'
                            }`}
                          />
                        </td>
                        <td className="border-r border-slate-200 p-0.5">
                          <input
                            type="radio"
                            name={`cond_${subType}_pressure_${idx}`}
                            checked={item.pressure === 'Bad'}
                            onChange={isLocked ? undefined : () => handleItemChange(idx, 'pressure', 'Bad')}
                            readOnly={isLocked}
                            title="✗ (Bad / Silang)"
                            className={`w-3.5 h-3.5 text-rose-600 accent-rose-600 focus:ring-0 ${
                              isLocked ? 'pointer-events-none cursor-default' : 'cursor-pointer'
                            }`}
                          />
                        </td>
                      </>
                    )}

                    {/* TABUNG */}
                    <td className="border-r border-slate-200 p-0.5">
                      <input
                        type="radio"
                        name={`cond_${subType}_tabung_${idx}`}
                        checked={item.tabung === 'Good'}
                        onChange={isLocked ? undefined : () => handleItemChange(idx, 'tabung', 'Good')}
                        readOnly={isLocked}
                        title="✓ (Good / Ceklis)"
                        className={`w-3.5 h-3.5 text-emerald-600 accent-emerald-600 focus:ring-0 ${
                          isLocked ? 'pointer-events-none cursor-default' : 'cursor-pointer'
                        }`}
                      />
                    </td>
                    <td className="border-r border-slate-200 p-0.5">
                      <input
                        type="radio"
                        name={`cond_${subType}_tabung_${idx}`}
                        checked={item.tabung === 'Bad'}
                        onChange={isLocked ? undefined : () => handleItemChange(idx, 'tabung', 'Bad')}
                        readOnly={isLocked}
                        title="✗ (Bad / Silang)"
                        className={`w-3.5 h-3.5 text-rose-600 accent-rose-600 focus:ring-0 ${
                          isLocked ? 'pointer-events-none cursor-default' : 'cursor-pointer'
                        }`}
                      />
                    </td>

                    {/* BERAT (Only for CO2 rows; shaded for others) */}
                    {isCO2 ? (
                      <td className="border-r border-slate-200 px-1 py-1 bg-amber-50/50 align-middle">
                        <div className="flex items-center justify-center gap-1">
                          <input
                            type="text"
                            value={item.berat}
                            onChange={(e) => handleItemChange(idx, 'berat', e.target.value)}
                            placeholder="21"
                            readOnly={isLocked}
                            className="w-8 min-w-0 text-center font-bold text-slate-800 bg-transparent border-b border-slate-400 focus:outline-none text-[10px]"
                          />
                          <span className="text-[8.5px] font-bold text-slate-600 leading-tight text-left whitespace-nowrap">
                            Kg <br />
                            <span className="text-[7.5px] font-semibold text-slate-500">(Min 21Kg)</span>
                          </span>
                        </div>
                      </td>
                    ) : (
                      <td className="border-r border-slate-200 bg-slate-100/60"></td>
                    )}

                    {/* REMARKS */}
                    <td className={`${!isLocked ? 'border-r border-slate-200 ' : ''}p-1`}>
                      {(() => {
                        const isDamaged = isAparRowDamaged(item);
                        const isMissingRemark = isDamaged && !item.remarks?.trim();
                        return (
                          <div>
                            <input
                              type="text"
                              value={item.remarks}
                              onChange={(e) => handleItemChange(idx, 'remarks', e.target.value)}
                              placeholder={isDamaged ? "Wajib isi catatan kerusakan..." : "Keterangan..."}
                              readOnly={isLocked}
                              className={`w-full text-slate-800 bg-transparent border-b text-[10px] focus:outline-none transition-colors ${
                                isMissingRemark
                                  ? 'border-red-500 bg-red-50/50 text-red-900 placeholder-red-400 font-medium'
                                  : 'border-dashed border-slate-300 focus:border-blue-500'
                              }`}
                            />
                            {isMissingRemark && (
                              <span className="text-[8px] font-bold text-red-600 block mt-0.5 leading-tight">
                                * Wajib isi catatan kerusakan
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    {/* ACTION REMOVE */}
                    {!isLocked && (
                      <td className="p-1 text-center align-middle bg-slate-50/60">
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(idx)}
                            className="inline-flex items-center justify-center text-rose-500 hover:text-rose-700 p-1 transition cursor-pointer"
                            title="Hapus Unit APAR"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Tombol Tambah Unit APAR (Kiri Bawah Tabel — Seragam dengan Oxygen & APD) */}
        {!isLocked && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={handleAddRow}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-600 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Unit APAR</span>
            </button>
          </div>
        )}
        </div>

        {/* Tanda Tangan Digital 2 Pihak (HFO & TOOLPUSHER) */}
        <DigitalSignatureSection
          signatures={meta.signatures || {}}
          onSignatureChange={handleSignatureChange}
          isLocked={isLocked}
          isAdmin={isAdmin}
          adminEditMode={adminEditMode}
          defaultSignerNames={{
            user: meta.userName || user?.username,
            hfo: meta.inspectedBy || meta.hfoName,
            wfo: meta.inspectedBy || meta.hfoName,
            toolpush: meta.acknowledgedBy || meta.toolPusherName
          }}
        />

        {/* Action Buttons & Status Footer (Independent per Tab) */}
        <FormSubmitFooter
          onBack={handleBack}
          onSubmitFinal={handleFinalSubmit}
          onSaveDraft={saveDraftImmediately}
          onValidate={validateBeforeSubmit}
          meta={meta}
          submitting={submitting}
          savingDraft={savingDraft}
          isDirty={isDirty}
          isLocked={isLocked}
          isAdmin={isAdmin}
          adminEditMode={adminEditMode}
          status={status}
          statusLaporan={statusLaporan}
          catatanAdmin={catatanAdmin}
          onExportPdf={handleExportAparPdf}
          onExportExcel={handleExportAparExcel}
          saveState={saveState}
          recordId={recordId}
          errorMessage={message?.type === 'error' ? message.text : ''}
        />
      </form>
    </div>
  );
}

// ── 4. KOMPONEN UTAMA APAR FORM DENGAN SISTEM TAB INDEPENDEN ───────────────
export default function AparForm(props) {
  const [activeTab, setActiveTab] = useState('standar'); // 'standar' | 'hybrid'

  return (
    <div className="w-full max-w-none space-y-4">
      {/* Tab Navigasi APAR Standar vs APAR Hybrid */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600">
            <Flame className="w-5 h-5 flex-shrink-0" />
          </div>
          <div>
            <h2 className="font-extrabold text-sm sm:text-base text-slate-900">
              Formulir Inspeksi APAR Bulanan
            </h2>
            <p className="text-[11px] text-slate-500">
              Pilih tab di bawah untuk mengisi formulir APAR Konvensional (14 Unit) atau APAR Hybrid (23 Unit) secara terpisah.
            </p>
          </div>
        </div>

        {/* 2 Tab Navigation Buttons */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setActiveTab('standar')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
              activeTab === 'standar'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>APAR Konvensional</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
              activeTab === 'standar'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              14 Unit
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('hybrid')}
            className={`flex-1 sm:flex-none flex items-center justify-center gap-2 py-2 px-4 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
              activeTab === 'hybrid'
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>APAR Hybrid</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
              activeTab === 'hybrid'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              23 Unit
            </span>
          </button>
        </div>
      </div>

      {/* Konten Form Tab 1: APAR Konvensional */}
      <div className={activeTab === 'standar' ? 'block' : 'hidden'}>
        <AparTabPanel
          subType="standar"
          label="APAR Konvensional"
          docSubtitle="APAR Inspection (Konvensional)"
          docIndo="Lembar Pemeriksaan Bulanan Alat Pemadam Api Ringan (Konvensional)"
          defaultItems={STANDAR_APAR_ITEMS}
          {...props}
        />
      </div>

      {/* Konten Form Tab 2: APAR Hybrid */}
      <div className={activeTab === 'hybrid' ? 'block' : 'hidden'}>
        <AparTabPanel
          subType="hybrid"
          label="APAR Hybrid"
          docSubtitle="APAR Inspection (Hybrid)"
          docIndo="Lembar Pemeriksaan Bulanan Alat Pemadam Api Ringan (Hybrid)"
          defaultItems={HYBRID_APAR_ITEMS}
          {...props}
        />
      </div>
    </div>
  );
}