import React, { useState, useEffect } from 'react';
import { CheckCircle, AlertCircle, Eye, Layers, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInspectionForm } from '../../hooks/useInspectionForm';
import { generateEyewashPDF, generateEyewashExcel } from '../../utils/exportUtils';
import FormActionHeader from './FormActionHeader';
import FormSubmitFooter from './FormSubmitFooter';
import FormHeaderMetadata from './FormHeaderMetadata';
import DigitalSignatureSection from './DigitalSignatureSection';
import { isEyewashRowDamaged } from '../../utils/formValidationUtils';

// ── 1. INISIALISASI DATA DEFAULT CHECKLIST (IDENTIK UNTUK STANDAR & HYBRID) ──
// Sesuai mandat: ISI TABEL TETAP SAMA untuk kedua tab (tidak digandakan).
export const INITIAL_SHOWER_ROWS = [
  { id: 'shower_1', no: 1, week: 'I', date: '', penempatan: '', waterTank: '-', waterSupply: '-', waterLine: '-', shower: '-', cleanness: '-', pump: '-', remarks: '' },
  { id: 'shower_2', no: 2, week: 'II', date: '', penempatan: '', waterTank: '-', waterSupply: '-', waterLine: '-', shower: '-', cleanness: '-', pump: '-', remarks: '' },
  { id: 'shower_3', no: 3, week: 'III', date: '', penempatan: '', waterTank: '-', waterSupply: '-', waterLine: '-', shower: '-', cleanness: '-', pump: '-', remarks: '' },
  { id: 'shower_4', no: 4, week: 'IV', date: '', penempatan: '', waterTank: '-', waterSupply: '-', waterLine: '-', shower: '-', cleanness: '-', pump: '-', remarks: '' },
];

export const INITIAL_EYEWASH_ROWS = [
  { id: 'ew_1', no: 1, week: 'I', date: '', penempatan: 'Rig office', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_2', no: 2, week: 'I', date: '', penempatan: 'Tanki', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_3', no: 3, week: 'II', date: '', penempatan: 'Rig office', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_4', no: 4, week: 'II', date: '', penempatan: 'Tanki', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_5', no: 5, week: 'III', date: '', penempatan: 'Rig office', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_6', no: 6, week: 'III', date: '', penempatan: 'Tanki', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_7', no: 7, week: 'IV', date: '', penempatan: 'Rig office', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
  { id: 'ew_8', no: 8, week: 'IV', date: '', penempatan: 'Tanki', waterTank: '-', shower: '-', adhesive: '-', waterSupply: '-', closed: '-', cover: '-', remarks: '' },
];

// Helper normalisasi kondisi untuk kompatibilitas data lama
const normalizeCond = (val) => {
  if (val === 'Good' || val === '✓' || val === 'V' || val === 'v') return '✓';
  if (val === 'Bad' || val === '✕' || val === 'X' || val === 'x' || val === '✗') return '✕';
  if (val === 'N/A' || val === 'na' || val === 'NA') return 'N/A';
  return '-';
};

const getSelectClass = (val) => {
  const norm = normalizeCond(val);
  if (norm === '✓') return 'bg-emerald-100 text-emerald-800 font-extrabold';
  if (norm === '✕') return 'bg-rose-100 text-rose-800 font-extrabold';
  if (norm === 'N/A') return 'bg-slate-200 text-slate-700 font-bold';
  return 'bg-transparent text-slate-400 font-normal';
};

// ── 2. KOMPONEN PANEL TAB INDEPENDEN (ISOLASI TOTAL STATE & DATA) ──────────
function EyewashTabPanel({
  subType,
  label,
  docSubtitle,
  docIndo = '',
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

  // Metadata Utama Independen
  const [meta, setMeta] = useState({
    period: new Date().toISOString().slice(0, 7),
    lastInspectionDate: '',
    lokasi: '',
    statusRig: '',
    rigNo: overrideRigNo || (isKaryawan && assignedRig ? assignedRig : ''),
    hesOfficerName: '',
    toolPusherName: '',
    userName: '',
    signatures: {}
  });

  // Sinkronisasi rigNo: URL override > assigned rig
  useEffect(() => {
    const targetRig = overrideRigNo || (isKaryawan && assignedRig ? assignedRig : '');
    if (!targetRig) return;
    setMeta(prev => (prev.rigNo === targetRig ? prev : { ...prev, rigNo: targetRig }));
  }, [overrideRigNo, isKaryawan, assignedRig]);

  const [showerData, setShowerData] = useState(() => INITIAL_SHOWER_ROWS.map(r => ({ ...r })));
  const [eyewashData, setEyewashData] = useState(() => INITIAL_EYEWASH_ROWS.map(r => ({ ...r })));

  const formId = `eyewash_${subType}`;
  const formType = `eyewash_${subType}`;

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
    formCode: 'BMSD/44/FO/HSE/12/25',
    rigNo: meta.rigNo,
    overrideRigNo,
    viewMonth,
    viewYear,
    onBack,
    meta,
    setMeta,
    items: [...showerData, ...eyewashData],
    setItems: (combined) => {
      if (Array.isArray(combined) && combined.length >= 12) {
        setShowerData(combined.slice(0, 4));
        setEyewashData(combined.slice(4));
      }
    },
    extraPayload: { 
      shower_inspections: showerData, 
      eyewash_inspections: eyewashData,
      eyewash_sub_type: subType 
    }
  });

  const handleExportEyewashPdf = async () => {
    try {
      const payload = buildExportPayload();
      await generateEyewashPDF(payload, `eyewash_${subType}`);
    } catch (err) {
      console.error('Error generating Eyewash PDF:', err);
    }
  };

  const handleExportEyewashExcel = async () => {
    try {
      const payload = buildExportPayload();
      await generateEyewashExcel(payload, `eyewash_${subType}`);
    } catch (err) {
      console.error('Error generating Eyewash Excel:', err);
    }
  };

  // Pulihkan data dari database jika ada catatan tersimpan sebelumnya
  useEffect(() => {
    if (!initialData) return;
    const formData = initialData.form_data || initialData;

    if (formData.shower_inspections && Array.isArray(formData.shower_inspections) && formData.shower_inspections.length > 0) {
      setShowerData(formData.shower_inspections);
    }
    if (formData.eyewash_inspections && Array.isArray(formData.eyewash_inspections) && formData.eyewash_inspections.length > 0) {
      setEyewashData(formData.eyewash_inspections);
    }

    const savedItems = formData.items || formData.rows;
    if (savedItems && Array.isArray(savedItems) && savedItems.length >= 12 && (!formData.shower_inspections || !formData.eyewash_inspections)) {
      setShowerData(savedItems.slice(0, 4));
      setEyewashData(savedItems.slice(4));
    }

    setMeta(prev => ({
      ...prev,
      period: formData.period || formData.meta?.period || initialData.period || initialData.tanggal?.slice(0, 7) || prev.period,
      tanggal: initialData.tanggal || formData.tanggal || formData.meta?.tanggal || formData.inspectionDate || prev.tanggal,
      inspectionDate: initialData.tanggal || formData.meta?.inspectionDate || formData.inspectionDate || prev.inspectionDate,
      lastInspectionDate: initialData.last_inspection_date || formData.last_inspection_date || formData.meta?.lastInspectionDate || prev.lastInspectionDate || '',
      lokasi: initialData.lokasi || formData.meta?.lokasi || formData.lokasi || prev.lokasi || '',
      statusRig: initialData.status_rig || formData.meta?.statusRig || formData.status_rig || prev.statusRig || '',
      rigNo: initialData.rig_no || formData.rigNo || formData.rig_no || prev.rigNo,
      hesOfficerName: formData.hesOfficerName || formData.meta?.hesOfficerName || formData.meta?.hfoName || formData.hfo_name || formData.inspectedBy || prev.hesOfficerName,
      toolPusherName: formData.toolPusherName || formData.meta?.toolPusherName || formData.tool_pusher_name || formData.acknowledgedBy || prev.toolPusherName,
      userName: formData.userName || formData.meta?.userName || prev.userName,
      signatures: initialData.signatures || formData.meta?.signatures || formData.signatures || prev.signatures || {}
    }));
  }, [initialData]);

  const handleMetaChange = (e) => {
    if (isLocked) return;
    setMeta({ ...meta, [e.target.name]: e.target.value });
  };

  const handleShowerChange = (index, field, value) => {
    if (isLocked) return;
    const updated = [...showerData];
    updated[index][field] = value;
    setShowerData(updated);
  };

  const handleEyewashChange = (index, field, value) => {
    if (isLocked) return;
    const updated = [...eyewashData];
    updated[index][field] = value;
    setEyewashData(updated);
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
          next.hesOfficerName = sigData.name;
          next.hfoName = sigData.name;
        } else if (roleKey === 'toolpush') {
          next.toolPusherName = sigData.name;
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
        title="Eye Wash & Shower Inspection"
        onBack={handleBack}
        docNo="BMSD/44/FO/HSE/12/25"
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onExportPdf={handleExportEyewashPdf}
        onExportExcel={handleExportEyewashExcel}
        statusLaporan={statusLaporan}
        catatanAdmin={catatanAdmin}
        onStartAdminEdit={handleAdminStartEdit}
        onCancelAdminEdit={handleAdminCancelEdit}
        onSaveAdminEdit={handleAdminSaveEdit}
        submitting={submitting}
        isDirty={isDirty}
        savingDraft={savingDraft}
      />

      {/* Alert Status */}
      {message.text && (
        <div className={`p-3 rounded-xl mb-4 flex items-center space-x-2 ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : message.type === 'info' ? 'bg-blue-50 text-blue-800 border border-blue-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span className="font-semibold">{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className={`space-y-6 ${isLocked ? 'pointer-events-none select-text' : ''}`}>
        {/* KOP FORMULIR FISIK (Clean Paper Document Surfaces & Borders) */}
        <div className="border border-slate-300 rounded-xl overflow-hidden shadow-xs text-slate-900 bg-white">
          <div className="grid grid-cols-12 divide-x divide-y sm:divide-y-0 divide-slate-300 items-center">
            {/* Logo Section */}
            <div className="col-span-12 sm:col-span-4 p-3 flex items-center justify-start bg-white">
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

            {/* Judul Formulir di KOP Fisik (2 Baris: Judul Resmi Huruf Kapital & Subjudul Bahasa Indonesia) */}
            <div className="col-span-12 sm:col-span-4 p-3 text-center flex flex-col items-center justify-center bg-slate-50 border-t sm:border-t-0 border-slate-300">
              <h1 className="text-xs sm:text-sm font-black uppercase text-slate-900 tracking-wider">
                EYE WASH &amp; SHOWER INSPECTION ({label?.toUpperCase() || (subType === 'hybrid' ? 'HYBRID' : 'KONVENSIONAL')})
              </h1>
              <p className="text-[11px] text-slate-600 font-semibold italic mt-0.5">
                {docIndo || (subType === 'hybrid' ? 'Lembar Pemeriksaan Bulanan Alat Pencuci Mata & Bilas Tubuh Darurat (Hybrid)' : 'Lembar Pemeriksaan Bulanan Alat Pencuci Mata & Bilas Tubuh Darurat (Konvensional)')}
              </p>
            </div>

            {/* Meta Document Section */}
            <div className="col-span-12 sm:col-span-4 text-[10px] font-semibold divide-y divide-slate-300 border-t sm:border-t-0 border-slate-300 bg-white">
              <div className="flex justify-between p-2">
                <span className="text-slate-500">No Formulir</span>
                <span className="font-mono font-bold text-slate-800">: BMSD/44/FO/HSE/12/25</span>
              </div>
              <div className="flex justify-between p-2">
                <span className="text-slate-500">No. Revisi</span>
                <span className="font-mono font-bold text-slate-800">: 04</span>
              </div>
              <div className="flex justify-between p-2">
                <span className="text-slate-500">Tanggal Efektif</span>
                <span className="font-mono font-bold text-slate-800">: 29 Dec 2025</span>
              </div>
            </div>
          </div>

          {/* Metadata Bar (2 Kolom Simetris Sesuai Standar K3) */}
          <FormHeaderMetadata
            meta={meta}
            onMetaChange={handleMetaChange}
            isLocked={isLocked}
            errors={headerErrors}
            className="border-t border-slate-300"
          >
            {/* Baris 1: Period */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Period
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="text"
                name="period"
                value={meta.period}
                onChange={handleMetaChange}
                readOnly={isLocked}
                placeholder="Bulan / Tahun (misal: September 2026)"
                className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                required
              />
            </div>

            {/* Baris 2: Last Inspection Date */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
                Last Inspection Date / Tgl Terakhir <span className="text-rose-500 font-bold">*</span>
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="date"
                name="lastInspectionDate"
                data-last-inspection
                value={meta.lastInspectionDate || ''}
                onChange={handleMetaChange}
                readOnly={isLocked}
                className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                required
              />
            </div>

            {/* Baris 3: Rig No */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Rig No.
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="text"
                name="rigNo"
                value={meta.rigNo}
                onChange={handleMetaChange}
                readOnly={isLocked || isKaryawan}
                placeholder="Nomor Rig"
                className={`flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isKaryawan ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>
          </FormHeaderMetadata>
        </div>

        {/* KETERANGAN SIMBOL / PETUNJUK STANDAR */}
        <div className="bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-[11px] text-slate-700 flex flex-wrap items-center gap-4">
          <span className="font-bold uppercase tracking-wider text-slate-900">Petunjuk Pengisian Kondisi:</span>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-5 h-5 bg-emerald-100 text-emerald-800 font-black rounded">✓</span>
            <span>= Kondisi Bagus / Berfungsi Baik</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-5 h-5 bg-rose-100 text-rose-800 font-black rounded">✕</span>
            <span>= Rusak / Perlu Perbaikan</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center justify-center w-7 h-5 bg-slate-200 text-slate-700 font-bold rounded">N/A</span>
            <span>= Tidak Ada / Tidak Berlaku</span>
          </div>
        </div>

        {/* SECTION 1: SHOWER */}
        <div className="space-y-2">
          <div className="flex items-center justify-between border-b-2 border-slate-300 pb-1">
            <h2 className="text-base sm:text-lg font-black tracking-wider text-slate-900 uppercase">
              1. SHOWER
            </h2>
            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
              Pemeriksaan Mingguan (4 Minggu)
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-300 rounded-xl shadow-xs bg-white pointer-events-auto table-scrollbar">
            <table className="w-full table-fixed border-collapse text-[10px] text-slate-900">
              <colgroup>
                <col className="w-[28px]" />
                <col className="w-[62px]" />
                <col className="w-[10.5%]" />
                <col className="w-[13.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col />
              </colgroup>
              <thead>
                <tr className="bg-slate-100 font-bold text-center border-b border-slate-300 text-slate-800 text-[10px] xl:text-[11px]">
                  <th rowSpan={2} className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">No</th>
                  <th rowSpan={2} className="border-r border-slate-300 p-1 whitespace-normal break-normal leading-tight">Week /<br />Minggu</th>
                  <th rowSpan={2} className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Date / Tanggal</th>
                  <th rowSpan={2} className="border-r border-slate-300 p-1.5 whitespace-normal break-words leading-tight">Posisi/Area Penempatan</th>
                  <th colSpan={6} className="border-r border-slate-300 p-1 bg-slate-200 font-black">
                    Condition / Keadaan
                  </th>
                  <th rowSpan={2} className="p-1.5 whitespace-normal break-words leading-tight">Remarks / Keterangan</th>
                </tr>
                <tr className="bg-slate-50 font-bold text-center border-b border-slate-300 text-slate-700 text-[9px] xl:text-[10px]">
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Water Tank / Tangki Air</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Water Suply / Persediaan Air</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Water line &amp; valve / Keran &amp; saluran air</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Shower / Pancuran</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Cleanness of water &amp; tank / Kebersihan Air &amp; Tangki</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Elect Motor Pump / Pompa Air Listrik</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium">
                {showerData.map((row, idx) => (
                  <tr key={row.id} className="bg-white even:bg-slate-50/70 hover:bg-blue-50/50 transition-colors">
                    <td className="border-r border-slate-200 text-center font-bold text-slate-700 bg-slate-50/60 p-1">{row.no}</td>
                    <td className="border-r border-slate-200 text-center font-bold text-slate-700 bg-slate-100/60 p-1">{row.week}</td>
                    <td className="border-r border-slate-200 p-1">
                      <input
                        type="date"
                        value={row.date}
                        onChange={(e) => handleShowerChange(idx, 'date', e.target.value)}
                        readOnly={isLocked}
                        className="w-full min-w-0 bg-transparent border-b border-dashed border-slate-300 focus:outline-none focus:border-blue-500 text-slate-800 text-[10px] px-0.5 py-0.5"
                      />
                    </td>
                    <td className="border-r border-slate-200 p-1">
                      <input
                        type="text"
                        value={row.penempatan}
                        onChange={(e) => handleShowerChange(idx, 'penempatan', e.target.value)}
                        placeholder="Posisi / Area"
                        readOnly={isLocked}
                        className="w-full min-w-0 bg-transparent border-b border-dashed border-slate-300 focus:outline-none focus:border-blue-500 text-slate-800 text-[11px] px-1 py-0.5"
                      />
                    </td>

                    {/* Water Tank */}
                    <td className="border-r border-slate-200 text-center p-1">
                      <select
                        value={normalizeCond(row.waterTank)}
                        onChange={(e) => handleShowerChange(idx, 'waterTank', e.target.value)}
                        className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.waterTank)}`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </td>

                    {/* Water Supply */}
                    <td className="border-r border-slate-200 text-center p-1">
                      <select
                        value={normalizeCond(row.waterSupply)}
                        onChange={(e) => handleShowerChange(idx, 'waterSupply', e.target.value)}
                        className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.waterSupply)}`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </td>

                    {/* Water Line & Valve */}
                    <td className="border-r border-slate-200 text-center p-1">
                      <select
                        value={normalizeCond(row.waterLine)}
                        onChange={(e) => handleShowerChange(idx, 'waterLine', e.target.value)}
                        className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.waterLine)}`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </td>

                    {/* Shower */}
                    <td className="border-r border-slate-200 text-center p-1">
                      <select
                        value={normalizeCond(row.shower)}
                        onChange={(e) => handleShowerChange(idx, 'shower', e.target.value)}
                        className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.shower)}`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </td>

                    {/* Cleanness */}
                    <td className="border-r border-slate-200 text-center p-1">
                      <select
                        value={normalizeCond(row.cleanness)}
                        onChange={(e) => handleShowerChange(idx, 'cleanness', e.target.value)}
                        className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.cleanness)}`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </td>

                    {/* Elect Motor Pump */}
                    <td className="border-r border-slate-200 text-center p-1">
                      <select
                        value={normalizeCond(row.pump)}
                        onChange={(e) => handleShowerChange(idx, 'pump', e.target.value)}
                        className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.pump)}`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    </td>

                    {/* Remarks */}
                    <td className="p-1">
                      {(() => {
                        const isDamaged = isEyewashRowDamaged(row);
                        const isMissing = isDamaged && !row.remarks?.trim();
                        return (
                          <div>
                            <input
                              type="text"
                              value={row.remarks}
                              onChange={(e) => handleShowerChange(idx, 'remarks', e.target.value)}
                              placeholder={isDamaged ? "Wajib isi catatan..." : "Keterangan..."}
                              readOnly={isLocked}
                              className={`w-full bg-transparent border-b text-slate-800 px-1 focus:outline-none transition-colors ${
                                isMissing
                                  ? 'border-red-500 bg-red-50/50 placeholder-red-400 font-medium'
                                  : 'border-dashed border-slate-300 focus:border-blue-500'
                              }`}
                            />
                            {isMissing && (
                              <span className="text-[8px] font-bold text-red-600 block mt-0.5 leading-tight">
                                * Wajib isi catatan kerusakan
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* SECTION 2: EYE WASH */}
        <div className="space-y-2 pt-4">
          <div className="flex items-center justify-between border-b-2 border-slate-300 pb-1">
            <h2 className="text-base sm:text-lg font-black tracking-wider text-slate-900 uppercase">
              2. EYE WASH
            </h2>
            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
              Pemeriksaan Mingguan (Rig Office & Tanki)
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-300 rounded-xl shadow-xs bg-white pointer-events-auto table-scrollbar">
            <table className="w-full table-fixed border-collapse text-[10px] text-slate-900">
              <colgroup>
                <col className="w-[28px]" />
                <col className="w-[62px]" />
                <col className="w-[10.5%]" />
                <col className="w-[13.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col className="w-[7.5%]" />
                <col />
              </colgroup>
              <thead>
                <tr className="bg-slate-100 font-bold text-center border-b border-slate-300 text-slate-800 text-[10px] xl:text-[11px]">
                  <th rowSpan={2} className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">No</th>
                  <th rowSpan={2} className="border-r border-slate-300 p-1 whitespace-normal break-normal leading-tight">Week /<br />Minggu</th>
                  <th rowSpan={2} className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Date / Tanggal</th>
                  <th rowSpan={2} className="border-r border-slate-300 p-1.5 whitespace-normal break-words leading-tight">Posisi / Area Penempatan</th>
                  <th colSpan={6} className="border-r border-slate-300 p-1 bg-slate-200 font-black">
                    Condition / Keadaan
                  </th>
                  <th rowSpan={2} className="p-1.5 whitespace-normal break-words leading-tight">Remarks / Keterangan</th>
                </tr>
                <tr className="bg-slate-50 font-bold text-center border-b border-slate-300 text-slate-700 text-[9px] xl:text-[10px]">
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Water Tank / Tangki Air</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Shower / Pancuran</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Adhesive / Perekat</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Water Suply / Isi Air</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Closed / Tutup</th>
                  <th className="border-r border-slate-300 p-1 whitespace-normal break-words leading-tight">Cover / Pelindung</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-medium">
                {eyewashData.map((row, idx) => {
                  const isFirstOfWeek = idx % 2 === 0;

                  return (
                    <tr key={row.id} className="bg-white even:bg-slate-50/70 hover:bg-blue-50/50 transition-colors">
                      <td className="border-r border-slate-200 text-center font-bold text-slate-700 bg-slate-50/60 p-1">{row.no}</td>

                      {/* RowSpan untuk Minggu (2 baris per minggu) */}
                      {isFirstOfWeek ? (
                        <td rowSpan={2} className="border-r border-slate-200 text-center font-bold text-slate-700 bg-slate-100/60 p-1 align-middle">
                          {row.week}
                        </td>
                      ) : null}

                      <td className="border-r border-slate-200 p-1">
                        <input
                          type="date"
                          value={row.date}
                          onChange={(e) => handleEyewashChange(idx, 'date', e.target.value)}
                          readOnly={isLocked}
                          className="w-full min-w-0 bg-transparent border-b border-dashed border-slate-300 focus:outline-none focus:border-blue-500 text-slate-800 text-[10px] px-0.5 py-0.5"
                        />
                      </td>

                      <td className="border-r border-slate-200 p-1 font-semibold text-slate-800">
                        <input
                          type="text"
                          value={row.penempatan}
                          onChange={(e) => handleEyewashChange(idx, 'penempatan', e.target.value)}
                          readOnly={isLocked}
                          className="w-full min-w-0 bg-transparent border-b border-dashed border-slate-300 focus:outline-none focus:border-blue-500 text-slate-800 text-[11px] px-1 py-0.5"
                        />
                      </td>

                      {/* Water Tank */}
                      <td className="border-r border-slate-200 text-center p-1">
                        <select
                          value={normalizeCond(row.waterTank)}
                          onChange={(e) => handleEyewashChange(idx, 'waterTank', e.target.value)}
                          className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.waterTank)}`}
                        >
                          <option value="-">-</option>
                          <option value="✓">✓</option>
                          <option value="✕">✕</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>

                      {/* Shower */}
                      <td className="border-r border-slate-200 text-center p-1">
                        <select
                          value={normalizeCond(row.shower)}
                          onChange={(e) => handleEyewashChange(idx, 'shower', e.target.value)}
                          className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.shower)}`}
                        >
                          <option value="-">-</option>
                          <option value="✓">✓</option>
                          <option value="✕">✕</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>

                      {/* Adhesive */}
                      <td className="border-r border-slate-200 text-center p-1">
                        <select
                          value={normalizeCond(row.adhesive)}
                          onChange={(e) => handleEyewashChange(idx, 'adhesive', e.target.value)}
                          className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.adhesive)}`}
                        >
                          <option value="-">-</option>
                          <option value="✓">✓</option>
                          <option value="✕">✕</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>

                      {/* Water Supply */}
                      <td className="border-r border-slate-200 text-center p-1">
                        <select
                          value={normalizeCond(row.waterSupply)}
                          onChange={(e) => handleEyewashChange(idx, 'waterSupply', e.target.value)}
                          className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.waterSupply)}`}
                        >
                          <option value="-">-</option>
                          <option value="✓">✓</option>
                          <option value="✕">✕</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>

                      {/* Closed */}
                      <td className="border-r border-slate-200 text-center p-1">
                        <select
                          value={normalizeCond(row.closed)}
                          onChange={(e) => handleEyewashChange(idx, 'closed', e.target.value)}
                          className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.closed)}`}
                        >
                          <option value="-">-</option>
                          <option value="✓">✓</option>
                          <option value="✕">✕</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>

                      {/* Cover */}
                      <td className="border-r border-slate-200 text-center p-1">
                        <select
                          value={normalizeCond(row.cover)}
                          onChange={(e) => handleEyewashChange(idx, 'cover', e.target.value)}
                          className={`w-full text-center font-bold text-xs py-1 rounded focus:outline-none cursor-pointer border border-slate-200 transition ${getSelectClass(row.cover)}`}
                        >
                          <option value="-">-</option>
                          <option value="✓">✓</option>
                          <option value="✕">✕</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>

                      {/* Remarks */}
                      <td className="p-1">
                        {(() => {
                          const isDamaged = isEyewashRowDamaged(row);
                          const isMissing = isDamaged && !row.remarks?.trim();
                          return (
                            <div>
                              <input
                                type="text"
                                value={row.remarks}
                                onChange={(e) => handleEyewashChange(idx, 'remarks', e.target.value)}
                                placeholder={isDamaged ? "Wajib isi catatan..." : "Keterangan..."}
                                readOnly={isLocked}
                                className={`w-full bg-transparent border-b text-slate-800 px-1 focus:outline-none transition-colors ${
                                  isMissing
                                    ? 'border-red-500 bg-red-50/50 placeholder-red-400 font-medium'
                                    : 'border-dashed border-slate-300 focus:border-blue-500'
                                }`}
                              />
                              {isMissing && (
                                <span className="text-[8px] font-bold text-red-600 block mt-0.5 leading-tight">
                                  * Wajib isi catatan kerusakan
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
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
            hfo: meta.hesOfficerName,
            wfo: meta.hesOfficerName,
            toolpush: meta.toolPusherName
          }}
        />

        {/* Action Buttons & Status Footer */}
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
          onExportPdf={handleExportEyewashPdf}
          onExportExcel={handleExportEyewashExcel}
          saveState={saveState}
          recordId={recordId}
          errorMessage={message?.type === 'error' ? message.text : ''}
        />
      </form>
    </div>
  );
}

// ── 3. KOMPONEN UTAMA DENGAN TAB NAVIGASI (STANDAR & HYBRID) ───────────────
export default function EyewashForm(props) {
  const [activeTab, setActiveTab] = useState('standar'); // 'standar' | 'hybrid'

  return (
    <div className="space-y-4">
      {/* ── Tab Switcher Bar ── */}
      <div className="bg-white p-3 sm:p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-50 text-cyan-600 rounded-xl">
            <Eye className="w-5 h-5 flex-shrink-0" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Eye Wash &amp; Shower Inspection Form
            </h2>
            <p className="text-[11px] text-slate-500">
              Pilih tipe formulir inspeksi: Konvensional atau Hybrid
            </p>
          </div>
        </div>

        {/* Tab Buttons */}
        <div className="flex items-center gap-2 p-1.5 bg-slate-100 rounded-xl w-full sm:w-auto">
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
            <span>Konvensional</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
              activeTab === 'standar'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              Checklist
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
            <span>Hybrid</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-mono font-bold ${
              activeTab === 'hybrid'
                ? 'bg-white/20 text-white'
                : 'bg-slate-200 text-slate-700'
            }`}>
              Checklist
            </span>
          </button>
        </div>
      </div>

      {/* Konten Form Tab 1: Konvensional */}
      <div className={activeTab === 'standar' ? 'block' : 'hidden'}>
        <EyewashTabPanel
          subType="standar"
          label="Konvensional"
          docSubtitle="Eye Wash & Shower Inspection (Konvensional)"
          docIndo="Lembar Pemeriksaan Bulanan Alat Pencuci Mata & Bilas Tubuh Darurat (Konvensional)"
          {...props}
        />
      </div>

      {/* Konten Form Tab 2: Hybrid */}
      <div className={activeTab === 'hybrid' ? 'block' : 'hidden'}>
        <EyewashTabPanel
          subType="hybrid"
          label="Hybrid"
          docSubtitle="Eye Wash & Shower Inspection (Hybrid)"
          docIndo="Lembar Pemeriksaan Bulanan Alat Pencuci Mata & Bilas Tubuh Darurat (Hybrid)"
          {...props}
        />
      </div>
    </div>
  );
}