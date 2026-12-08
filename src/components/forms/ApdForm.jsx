import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, CheckCircle, AlertCircle, RefreshCw, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInspectionForm } from '../../hooks/useInspectionForm';
import { generateApdPDF, generateApdExcel } from '../../utils/exportUtils';
import FormActionHeader from './FormActionHeader';
import FormSubmitFooter from './FormSubmitFooter';
import FormHeaderMetadata from './FormHeaderMetadata';
import DigitalSignatureSection from './DigitalSignatureSection';
import { isApdRowDamaged } from '../../utils/formValidationUtils';

const APD_COLUMNS = [
  { key: 'topi_topguard', label: 'Top Guard', group: 'Topi Keselamatan' },
  { key: 'topi_vguard', label: 'V-Guard', group: 'Topi Keselamatan' },
  { key: 'tali_dagu', label: 'Tali Dagu', group: 'Tali Dagu' },
  { key: 'kacamata_standar', label: 'Standar', group: 'Kacamata Keselamatan' },
  { key: 'kacamata_google', label: 'Goggle', group: 'Kacamata Keselamatan' },
  { key: 'kacamata_resep', label: 'Resep', group: 'Kacamata Keselamatan' },
  { key: 'sumbat_telinga', label: 'Sumbat Telinga', group: 'Sumbat Telinga' },
  { key: 'rompi', label: 'Rompi', group: 'Rompi' },
  { key: 'sepatu_rubber', label: 'Rubber', group: 'Sepatu Keselamatan' },
  { key: 'sepatu_standar', label: 'Standar', group: 'Sepatu Keselamatan' },
  { key: 'coverall', label: 'Seragam', group: 'Seragam' },
  { key: 'sarung_cotton', label: 'Cotton', group: 'Sarung Tangan' },
  { key: 'sarung_hdhg', label: 'HDHG', group: 'Sarung Tangan' },
  { key: 'sarung_rubber', label: 'Rubber', group: 'Sarung Tangan' },
  { key: 'sarung_highvoltage', label: 'High Voltage', group: 'Sarung Tangan' },
  { key: 'masker_hepa', label: 'HEPA', group: 'Masker' },
  { key: 'masker_organik', label: 'Organik', group: 'Masker' },
  { key: 'jas_hujan', label: 'Jas Hujan', group: 'Jas Hujan' }
];

export default function ApdForm({ onBack, currentUser, overrideRigNo = null, viewMonth = null, viewYear = null }) {
  const { user: authUser } = useAuth();
  const user = currentUser || authUser;
  const isKaryawan = user?.role === 'karyawan';
  const assignedRig = user?.rig_name || '';

  // Metadata Formulir Header
  const [meta, setMeta] = useState({
    rigNo: overrideRigNo || (isKaryawan && assignedRig ? assignedRig : ''),
    tanggal: new Date().toISOString().split('T')[0],
    lastInspectionDate: '',
    lokasi: '',
    statusRig: '',
    rekomendasi: '',
    hfoName: '',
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

  // Default 25 Baris Karyawan
  const [rows, setRows] = useState(
    Array.from({ length: 25 }, (_, index) => ({
      id: index + 1,
      nama: '',
      jabatan: '',
      apd: {},
      keterangan: ''
    }))
  );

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
    handleExportPdf,
    handleExportExcel
  } = useInspectionForm({
    formId: 'apd',
    formType: 'Inspeksi V&V Alat Pelindung Diri',
    formCode: 'BMSD / 22/ FO/HSE/01/26',
    rigNo: meta.rigNo,
    overrideRigNo,
    viewMonth,
    viewYear,
    onBack,
    meta,
    setMeta,
    items: rows,
    setItems: setRows,
    extraPayload: { karyawan_data: rows }
  });

  const handleMetaChange = (e) => {
    if (isLocked) return;
    setMeta({ ...meta, [e.target.name]: e.target.value });
  };

  const handleRowChange = (index, field, value) => {
    if (isLocked) return;
    const updatedRows = [...rows];
    updatedRows[index][field] = value;
    setRows(updatedRows);
  };

  const handleApdStatusChange = (rowIndex, apdKey, status) => {
    if (isLocked) return;
    const updatedRows = [...rows];
    updatedRows[rowIndex].apd = {
      ...updatedRows[rowIndex].apd,
      [apdKey]: status
    };
    setRows(updatedRows);
  };

  const addRow = () => {
    if (isLocked) return;
    setRows([
      ...rows,
      { id: rows.length + 1, nama: '', jabatan: '', apd: {}, keterangan: '' }
    ]);
  };

  const removeRow = (index) => {
    if (isLocked) return;
    if (rows.length <= 1) return;
    const updated = rows.filter((_, idx) => idx !== index).map((row, idx) => ({
      ...row,
      id: idx + 1
    }));
    setRows(updated);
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

  const handleExportApdPdf = async () => {
    try {
      await generateApdPDF({
        formId: 'apd',
        form_id: 'apd',
        form_type: 'Inspeksi V&V Alat Pelindung Diri',
        form_code: 'BMSD / 22/ FO/HSE/01/26',
        rig_no: meta.rigNo,
        tanggal: meta.tanggal,
        last_inspection_date: meta.lastInspectionDate || meta.lastInspection || '',
        lokasi: meta.lokasi,
        status_rig: meta.statusRig,
        rekomendasi: meta.rekomendasi,
        hfo_name: meta.hfoName,
        tool_pusher_name: meta.toolPusherName,
        signatures: meta.signatures,
        items: rows,
        karyawan_data: rows,
        meta
      });
    } catch (err) {
      console.error('Error generating APD PDF:', err);
    }
  };

  const handleExportApdExcel = async () => {
    try {
      await generateApdExcel({
        formId: 'apd',
        form_id: 'apd',
        form_type: 'Inspeksi V&V Alat Pelindung Diri',
        form_code: 'BMSD / 22/ FO/HSE/01/26',
        rig_no: meta.rigNo,
        tanggal: meta.tanggal,
        last_inspection_date: meta.lastInspectionDate || meta.lastInspection || '',
        lokasi: meta.lokasi,
        status_rig: meta.statusRig,
        rekomendasi: meta.rekomendasi,
        hfo_name: meta.hfoName,
        tool_pusher_name: meta.toolPusherName,
        signatures: meta.signatures,
        items: rows,
        karyawan_data: rows,
        meta
      });
    } catch (err) {
      console.error('Error generating APD Excel:', err);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleFinalSubmit();
  };

  return (
    <div className="form-sheet rounded-xl border border-slate-300 shadow-md p-3 sm:p-4 w-full max-w-none text-xs font-sans">
      {/* Header Bar Kontrol & Auto-Save / Export */}
      <FormActionHeader
        title="PPE / APD Inspection"
        onBack={handleBack}
        docNo="BMSD / 22/ FO/HSE/01/26"
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onExportPdf={handleExportApdPdf}
        onExportExcel={handleExportApdExcel}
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
        <div className={`p-3 rounded-lg mb-4 flex items-center space-x-2 ${message.type === 'success' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'}`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span className="font-semibold">{message.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className={`space-y-4 ${isLocked ? 'pointer-events-none select-text' : ''}`}>
        {/* KOP FORMULIR FISIK */}
        <div className="border-2 border-slate-800 text-slate-900">
          <div className="grid grid-cols-12 divide-x-2 divide-y-2 sm:divide-y-0 divide-slate-800 items-center">
            {/* Logo Section */}
            <div className="col-span-12 sm:col-span-3 p-2.5 flex items-center justify-center bg-white">
              <img 
                src="/logo-baru.png" 
                alt="PT. Besmindo Materi Sewatama" 
                className="max-w-full max-h-14 sm:max-h-16 h-auto object-contain"
              />
            </div>

            {/* Title Section (2 Baris: Judul Resmi Huruf Kapital & Subjudul Bahasa Indonesia) */}
            <div className="col-span-12 sm:col-span-6 p-3 text-center flex flex-col items-center justify-center bg-slate-50">
              <h1 className="font-black text-sm sm:text-base text-slate-900 uppercase tracking-wide">
                PPE / APD INSPECTION
              </h1>
              <p className="font-semibold text-xs text-slate-600 italic mt-0.5">
                Lembar Pemeriksaan Bulanan Alat Pelindung Diri
              </p>
            </div>

            {/* Meta Document Section */}
            <div className="col-span-12 sm:col-span-3 text-[10px] font-semibold divide-y divide-slate-800">
              <div className="flex justify-between p-1">
                <span>No. Formulir</span>
                <span className="font-mono font-bold">: BMSD / 22/ FO/HSE/01/26</span>
              </div>
              <div className="flex justify-between p-1">
                <span>Revisi</span>
                <span className="font-mono font-bold">: #05</span>
              </div>
              <div className="flex justify-between p-1">
                <span>Tanggal Efektif</span>
                <span className="font-mono font-bold">: 16 Januari 2026</span>
              </div>
            </div>
          </div>

          {/* Sub Header (2 Kolom Simetris Sesuai Standar K3) */}
          <FormHeaderMetadata
            meta={meta}
            onMetaChange={handleMetaChange}
            isLocked={isLocked}
            errors={headerErrors}
          >
            {/* Baris 1: Rig No */}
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
                placeholder="Rig No"
                className={`flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isKaryawan || isLocked ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>

            {/* Baris 2: Tanggal */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Tanggal Pemeriksaan
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="date"
                name="tanggal"
                value={meta.tanggal}
                onChange={handleMetaChange}
                readOnly={isLocked}
                disabled={isLocked}
                className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                required
              />
            </div>

            {/* Baris 3: Last Inspection Date */}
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
                disabled={isLocked}
                className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                required
              />
            </div>
          </FormHeaderMetadata>

          {/* Legend Banner Keterangan Symbol */}
          <div className="border-t-2 border-slate-800 p-1.5 bg-slate-200 text-center text-[10px] font-bold text-slate-800">
            <span className="underline mr-1">Keterangan :</span>
            <span className="font-mono text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-300 mr-2">✓ = Kondisi baik dan sesuai kontrak</span>
            <span className="font-mono text-rose-800 bg-rose-100 px-1.5 py-0.5 rounded border border-rose-300 mr-2">X = Tidak ada / kondisi perlu penggantian</span>
            <span className="font-mono text-slate-700 bg-slate-300 px-1.5 py-0.5 rounded border border-slate-400">N/A = Tidak tersedia/Tidak dibutuhkan (tidak ada dalam kontrak)</span>
          </div>
        </div>

        {/* Catatan Petunjuk Tabel */}
        <div className="flex items-center pt-2">
          <p className="text-[11px] text-slate-500 italic">
            * Periksa seluruh item APD per karyawan dan pilih ✓, X, atau N/A.
          </p>
        </div>

        {/* TABEL CHECKLIST APD */}
        <div className="overflow-x-auto border-2 border-slate-800 pointer-events-auto table-scrollbar">
          <table className="w-full table-fixed border-collapse text-[10px] text-slate-900">
            <colgroup>
              <col className="w-[26px]" />
              <col className="w-[11%]" />
              <col className="w-[8%]" />
              {APD_COLUMNS.map((c) => (
                <col key={c.key} />
              ))}
              <col className="w-[10%]" />
              {!isLocked && <col className="w-[54px]" />}
            </colgroup>
            <thead>
              {/* Header Row 1 */}
              <tr className="bg-slate-200 text-slate-900 font-bold text-center border-b border-slate-800 text-[9.5px] xl:text-[10px]">
                <th rowSpan={3} className="border-r border-slate-800 p-0.5 whitespace-normal break-words leading-tight">No.</th>
                <th rowSpan={3} className="border-r border-slate-800 p-1 whitespace-normal break-words leading-tight">NAMA KARYAWAN</th>
                <th rowSpan={3} className="border-r border-slate-800 p-1 whitespace-normal break-words leading-tight">JABATAN</th>
                <th colSpan={18} className="border-r border-slate-800 p-1 bg-slate-300 uppercase tracking-wider font-extrabold text-xs">
                  ALAT PELINDUNG DIRI
                </th>
                <th rowSpan={3} className="p-1 whitespace-normal break-words leading-tight">KETERANGAN</th>
                {!isLocked && (
                  <th rowSpan={3} className="p-1 border-l border-slate-800 bg-slate-200 text-[9px] xl:text-[10px] font-bold whitespace-nowrap text-center align-middle">ACTION</th>
                )}
              </tr>

              {/* Header Row 2 */}
              <tr className="bg-slate-100 font-bold text-center border-b border-slate-800 text-[7.5px] xl:text-[9px]">
                <th colSpan={2} className="border-r border-slate-800 px-0.5 py-0.5 whitespace-normal break-normal leading-tight">Topi Keselamatan</th>
                <th rowSpan={2} className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">Tali Dagu</th>
                <th colSpan={3} className="border-r border-slate-800 px-0.5 py-0.5 whitespace-normal break-normal leading-tight">Kacamata Keselamatan</th>
                <th rowSpan={2} className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">Sumbat Telinga</th>
                <th rowSpan={2} className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Rompi</th>
                <th colSpan={2} className="border-r border-slate-800 px-0.5 py-0.5 whitespace-normal break-normal leading-tight">Sepatu Keselamatan</th>
                <th rowSpan={2} className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">Seragam</th>
                <th colSpan={4} className="border-r border-slate-800 px-0.5 py-0.5 whitespace-normal break-normal leading-tight">Sarung Tangan</th>
                <th colSpan={2} className="border-r border-slate-800 px-0.5 py-0.5 whitespace-normal break-normal leading-tight">Masker</th>
                <th rowSpan={2} className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">Jas Hujan</th>
              </tr>

              {/* Header Row 3 - Specific Sub items */}
              <tr className="bg-slate-50 font-bold text-center border-b-2 border-slate-800 text-[7.5px] xl:text-[8.5px]">
                <th className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">Top Guard</th>
                <th className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">V-Guard</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Standar</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Goggle</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Resep</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Rubber</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Standar</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Cotton</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">HDHG</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Rubber</th>
                <th className="border-r border-slate-800 px-0 py-0.5 leading-tight whitespace-normal break-normal">High Volt</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">HEPA</th>
                <th className="border-r border-slate-800 px-0 py-0.5 whitespace-normal break-normal leading-tight">Organik</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-800 font-medium">
              {rows.map((row, rIdx) => (
                <tr key={row.id} className="hover:bg-blue-50/40 transition">
                  {/* Row Number */}
                  <td className="border-r border-slate-800 p-0.5 text-center font-bold bg-slate-50">
                    {row.id}.
                  </td>

                  {/* Nama Karyawan */}
                  <td className="border-r border-slate-800 p-0.5">
                    <input
                      type="text"
                      value={row.nama}
                      onChange={(e) => handleRowChange(rIdx, 'nama', e.target.value)}
                      readOnly={isLocked}
                      disabled={isLocked}
                      placeholder="Nama Karyawan"
                      className="w-full min-w-0 bg-transparent px-1 py-0.5 focus:bg-white focus:outline-none font-semibold text-[10px] xl:text-[11px] disabled:cursor-default"
                    />
                  </td>

                  {/* Jabatan */}
                  <td className="border-r border-slate-800 p-0.5">
                    <input
                      type="text"
                      value={row.jabatan}
                      onChange={(e) => handleRowChange(rIdx, 'jabatan', e.target.value)}
                      readOnly={isLocked}
                      disabled={isLocked}
                      placeholder="Jabatan"
                      className="w-full min-w-0 bg-transparent px-1 py-0.5 focus:bg-white focus:outline-none text-[10px] xl:text-[11px] disabled:cursor-default"
                    />
                  </td>

                  {/* Dynamic APD Select Status Cells */}
                  {APD_COLUMNS.map((col) => {
                    const currentVal = row.apd[col.key] || '';
                    return (
                      <td key={col.key} className="border-r border-slate-800 p-0 text-center">
                        <select
                          value={currentVal}
                          onChange={(e) => handleApdStatusChange(rIdx, col.key, e.target.value)}
                          disabled={isLocked}
                          className={`w-full min-w-0 appearance-none text-center font-bold text-[10px] focus:outline-none rounded py-1 px-0 transition ${
                            isLocked ? 'cursor-default pointer-events-none' : 'cursor-pointer'
                          } ${
                            currentVal === '✓' || currentVal === 'v'
                              ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                              : currentVal === 'X'
                              ? 'bg-rose-100 text-rose-800 font-extrabold'
                              : currentVal === 'N/A'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-transparent text-slate-400'
                          }`}
                        >
                          <option value="">-</option>
                          <option value="✓">✓</option>
                          <option value="X">X</option>
                          <option value="N/A">N/A</option>
                        </select>
                      </td>
                    );
                  })}

                  {/* Keterangan */}
                  <td className="p-1 border-r border-slate-800">
                    {(() => {
                      const isDamaged = isApdRowDamaged(row);
                      const isMissingRemark = isDamaged && !row.keterangan?.trim();
                      return (
                        <div>
                          <input
                            type="text"
                            value={row.keterangan}
                            onChange={(e) => handleRowChange(rIdx, 'keterangan', e.target.value)}
                            readOnly={isLocked}
                            disabled={isLocked}
                            placeholder={isDamaged ? "Wajib isi catatan..." : (isLocked ? "" : "Catatan...")}
                            className={`w-full bg-transparent px-1 py-0.5 focus:bg-white focus:outline-none transition-colors disabled:cursor-default ${
                              isMissingRemark
                                ? 'border border-red-500 bg-red-50/50 text-red-900 rounded'
                                : ''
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

                  {/* Delete Action */}
                  {!isLocked && (
                    <td className="p-1 text-center align-middle bg-slate-50">
                      {rows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(rIdx)}
                          className="inline-flex items-center justify-center text-slate-400 hover:text-rose-600 transition p-0.5"
                          title="Hapus Baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Tombol Tambah Baris Karyawan (Kiri Bawah Tabel — Seragam) */}
        {!isLocked && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={addRow}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-600 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Baris Karyawan</span>
            </button>
          </div>
        )}

        {/* FOOTER REKOMENDASI */}
        <div className="border-2 border-slate-800 p-3 bg-slate-50 rounded-lg">
          <label className="font-bold text-slate-900 block mb-1 uppercase text-[11px]">
            REKOMENDASI = <span className="font-normal italic text-slate-600">(tuliskan jika expire / perlu tindakan perbaikan)</span>
          </label>
          <textarea
            name="rekomendasi"
            rows={3}
            value={meta.rekomendasi}
            onChange={handleMetaChange}
            readOnly={isLocked}
            disabled={isLocked}
            placeholder="Tuliskan rekomendasi atau APD yang sudah mendekati/melewati tanggal kadaluarsa..."
            className="w-full p-2 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 bg-white disabled:cursor-default"
          />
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
            hfo: meta.hfoName,
            wfo: meta.hfoName,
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
          onExportPdf={handleExportApdPdf}
          onExportExcel={handleExportApdExcel}
          saveState={saveState}
          recordId={recordId}
          errorMessage={message?.type === 'error' ? message.text : ''}
        />
      </form>
    </div>
  );
}