import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInspectionForm } from '../../hooks/useInspectionForm';
import { generateFirstAidPDF, generateFirstAidExcel } from '../../utils/exportUtils';
import FormActionHeader from './FormActionHeader';
import FormSubmitFooter from './FormSubmitFooter';
import FormHeaderMetadata from './FormHeaderMetadata';
import DigitalSignatureSection from './DigitalSignatureSection';
import { isStatusDamaged } from '../../utils/formValidationUtils';

// Daftar 21 Item Standar Kotak P3K
const INITIAL_ITEMS = [
  { id: 1, no: 1, jenisObat: 'KASA STERIL TERBUNGKUS', ukuran: '20 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 2, no: 2, jenisObat: 'PERBAN (5 CM)', ukuran: '2 ROLL', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 3, no: 3, jenisObat: 'PERBAN (10 CM)', ukuran: '2 ROLL', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 4, no: 4, jenisObat: 'PLESTER (1,25 CM)', ukuran: '2 ROLL', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 5, no: 5, jenisObat: 'PLESTER CEPAT', ukuran: '10 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 6, no: 6, jenisObat: 'KAPAS (25 GRAM)', ukuran: '1 BKS', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 7, no: 7, jenisObat: 'KAIN SEGITIGA/MITELA', ukuran: '2 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 8, no: 8, jenisObat: 'GUNTING', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 9, no: 9, jenisObat: 'PENITI', ukuran: '12 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 10, no: 10, jenisObat: 'SARUNG TANGAN SEKALI PAKAI', ukuran: '2 PSG', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 11, no: 11, jenisObat: 'MASKER', ukuran: '2 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 12, no: 12, jenisObat: 'PINSET', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 13, no: 13, jenisObat: 'LAMPU SENTER', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 14, no: 14, jenisObat: 'GELAS CUCI MATA', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 15, no: 15, jenisObat: 'KANTONG PLASTIK BERSIH', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 16, no: 16, jenisObat: 'AQUADES (100 ML LAR. SALINE)', ukuran: '1 BTL', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 17, no: 17, jenisObat: 'POVIDON IODIN (60 ML)', ukuran: '1 BTL', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 18, no: 18, jenisObat: 'ALKOHOL 70 %', ukuran: '1 BTL', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 19, no: 19, jenisObat: 'BUKU PANDUAN P3K', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 20, no: 20, jenisObat: 'BUKU CATATAN', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
  { id: 21, no: 21, jenisObat: 'DAFTAR ISI KOTAK', ukuran: '1 EA', jumlah: '', expDate: '', kondisi: '✓', temuan: '' },
];

export default function FirstAidForm({ onBack, currentUser, overrideRigNo = null, viewMonth = null, viewYear = null }) {
  const { user: authUser } = useAuth();
  const user = currentUser || authUser;
  const isKaryawan = user?.role === 'karyawan';
  const assignedRig = user?.rig_name || '';

  // Metadata Utama
  const [meta, setMeta] = useState({
    inspectionDate: new Date().toISOString().split('T')[0],
    lastInspectionDate: '',
    lastInspection: '',
    lokasi: '',
    statusRig: '',
    rigNoDept: overrideRigNo || (isKaryawan && assignedRig ? assignedRig : ''),
    inspectedByName: '',
    acknowledgedByName: '',
    userName: '',
    signatures: {}
  });

  // Sinkronisasi rigNo: URL override > assigned rig
  useEffect(() => {
    const targetRig = overrideRigNo || (isKaryawan && assignedRig ? assignedRig : '');
    if (!targetRig) return;
    setMeta(prev => (prev.rigNoDept === targetRig ? prev : { ...prev, rigNoDept: targetRig }));
  }, [overrideRigNo, isKaryawan, assignedRig]);

  const [items, setItems] = useState(INITIAL_ITEMS);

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
    buildExportPayload
  } = useInspectionForm({
    formId: 'firstaid',
    formType: 'First Aid Kits Monthly Inspection Form',
    formCode: 'BMSD/46/FO/HSE/04/25',
    rigNo: meta.rigNoDept,
    overrideRigNo,
    viewMonth,
    viewYear,
    onBack,
    meta: { ...meta, rigNo: meta.rigNoDept, hfoName: meta.inspectedByName, toolPusherName: meta.acknowledgedByName },
    setMeta: (updater) => {
      setMeta(prev => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        return {
          ...next,
          rigNoDept: next.rigNo || next.rigNoDept,
          inspectedByName: next.hfoName || next.inspectedByName,
          acknowledgedByName: next.toolPusherName || next.acknowledgedByName
        };
      });
    },
    items,
    setItems
  });

  const handleExportFirstAidPdf = async () => {
    try {
      const payload = buildExportPayload();
      await generateFirstAidPDF(payload);
    } catch (err) {
      console.error('Error generating First Aid PDF:', err);
    }
  };

  const handleExportFirstAidExcel = async () => {
    try {
      const payload = buildExportPayload();
      await generateFirstAidExcel(payload);
    } catch (err) {
      console.error('Error generating First Aid Excel:', err);
    }
  };

  const handleMetaChange = (e) => {
    if (isLocked) return;
    setMeta({ ...meta, [e.target.name]: e.target.value });
  };

  const handleItemChange = (index, field, value) => {
    if (isLocked) return;
    const updated = [...items];
    updated[index][field] = value;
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
          next.inspectedByName = sigData.name;
          next.hfoName = sigData.name;
        } else if (roleKey === 'toolpush') {
          next.acknowledgedByName = sigData.name;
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
    <div className="form-sheet rounded-xl border border-slate-300 shadow-md p-3 sm:p-4 w-full max-w-none text-xs font-sans">
      {/* Header Bar Kontrol & Auto-Save / Export */}
      <FormActionHeader
        title="First Aid Box Inspection"
        onBack={handleBack}
        docNo="BMSD/46/FO/HSE/04/25"
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onExportPdf={handleExportFirstAidPdf}
        onExportExcel={handleExportFirstAidExcel}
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

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className={`space-y-6 ${isLocked ? 'pointer-events-none select-text' : ''}`}>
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
            <div className="col-span-12 sm:col-span-6 p-2 text-center flex flex-col items-center justify-center bg-slate-50">
              <h1 className="font-black text-sm sm:text-base text-slate-900 uppercase tracking-wide">
                FIRST AID BOX INSPECTION
              </h1>
              <p className="font-semibold text-xs text-slate-600 italic mt-0.5">
                Lembar Pemeriksaan Kelengkapan P3K
              </p>
            </div>

            {/* Meta Document Section */}
            <div className="col-span-12 sm:col-span-3 text-[10px] font-semibold divide-y divide-slate-800">
              <div className="flex justify-between p-1">
                <span>No Formulir</span>
                <span className="font-mono font-bold">: BMSD/46/FO/HSE/04/25</span>
              </div>
              <div className="flex justify-between p-1">
                <span>No. Revisi</span>
                <span className="font-mono font-bold">: 01</span>
              </div>
              <div className="flex justify-between p-1">
                <span>Tanggal Efektif</span>
                <span className="font-mono font-bold">: 15 April 25</span>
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
            {/* Baris 1: Date of Inspection / Tgl Pemeriksaan */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Date of Inspection / Tgl Pemeriksaan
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
                Last Inspection Date / Tgl Terakhir <span className="text-rose-500 font-bold">*</span>
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="date"
                name="lastInspectionDate"
                data-last-inspection
                value={meta.lastInspectionDate || meta.lastInspection || ''}
                onChange={(e) => {
                  handleMetaChange(e);
                  setMeta(prev => ({ ...prev, lastInspection: e.target.value, lastInspectionDate: e.target.value }));
                }}
                readOnly={isLocked}
                className="flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors"
                required
              />
            </div>

            {/* Baris 3: Rig No / Dept. */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Rig No / Dept.
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="text"
                name="rigNoDept"
                value={meta.rigNoDept}
                onChange={handleMetaChange}
                readOnly={isLocked || isKaryawan}
                placeholder="Contoh: BMS 01"
                className={`flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isKaryawan ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>
          </FormHeaderMetadata>
        </div>

        {/* TABEL PEMERIKSAAN P3K */}
        <div className="overflow-x-auto border-2 border-slate-800 pointer-events-auto table-scrollbar">
          <table className="w-full table-fixed border-collapse text-[11px] text-slate-900">
            <colgroup>
              <col className="w-[34px]" />
              <col className="w-[28%]" />
              <col className="w-[12%]" />
              <col className="w-[8%]" />
              <col className="w-[14%]" />
              <col className="w-[9%]" />
              <col />
            </colgroup>
            <thead>
              <tr className="bg-slate-300 font-bold text-center border-b-2 border-slate-800">
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-words leading-tight">NO.</th>
                <th className="border-r border-slate-800 p-1.5 text-left whitespace-normal break-words leading-tight">Jenis Obat</th>
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-words leading-tight">Ukuran</th>
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-words leading-tight">Jumlah</th>
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-words leading-tight">Tanggal Kadaluarsa</th>
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-words leading-tight">Kondisi</th>
                <th className="p-1.5 text-left whitespace-normal break-words leading-tight">Temuan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-medium">
              {items.map((row, index) => (
                <tr key={row.id} className="hover:bg-blue-50/40 transition">
                  <td className="border-r border-slate-800 text-center font-bold bg-slate-50 p-1.5">{row.no}</td>
                  <td className="border-r border-slate-800 p-1.5 font-semibold text-slate-800">{row.jenisObat}</td>
                  <td className="border-r border-slate-800 p-1.5 text-center font-bold bg-slate-100">{row.ukuran}</td>

                  {/* Jumlah */}
                  <td className="border-r border-slate-800 p-1">
                    <input
                      type="text"
                      value={row.jumlah}
                      onChange={(e) => handleItemChange(index, 'jumlah', e.target.value)}
                      placeholder="Qty"
                      className="w-full min-w-0 text-center bg-transparent border-b border-slate-300 focus:outline-none focus:border-blue-600 font-bold text-[11px] px-0.5 py-0.5"
                    />
                  </td>

                  {/* Tanggal Kadaluarsa */}
                  <td className="border-r border-slate-800 p-1">
                    <input
                      type="date"
                      value={row.expDate}
                      onChange={(e) => handleItemChange(index, 'expDate', e.target.value)}
                      className="w-full min-w-0 text-center bg-transparent border-b border-slate-300 focus:outline-none text-[10px] px-0.5 py-0.5"
                    />
                  </td>

                  {/* Kondisi */}
                  <td className="border-r border-slate-800 p-1">
                    <select
                      value={row.kondisi}
                      onChange={(e) => handleItemChange(index, 'kondisi', e.target.value)}
                      className={`w-full text-center font-bold text-[10px] cursor-pointer focus:outline-none rounded py-0.5 ${
                        row.kondisi === '✓' || row.kondisi === 'Baik'
                          ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                          : row.kondisi === 'X' || row.kondisi === 'Rusak' || row.kondisi === 'Kadaluarsa' || row.kondisi === 'Kurang'
                          ? 'bg-rose-100 text-rose-800 font-extrabold'
                          : row.kondisi === 'N/A'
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

                  {/* Temuan */}
                  <td className="p-1">
                    {(() => {
                      const isDamaged = isStatusDamaged(row.kondisi);
                      const isMissing = isDamaged && !row.temuan?.trim();
                      return (
                        <div>
                          <input
                            type="text"
                            value={row.temuan}
                            onChange={(e) => handleItemChange(index, 'temuan', e.target.value)}
                            placeholder={isDamaged ? "Wajib isi catatan temuan..." : "Catatan temuan..."}
                            className={`w-full bg-transparent focus:outline-none px-1 py-0.5 transition-colors ${
                              isMissing
                                ? 'border border-red-500 bg-red-50/50 text-red-900 rounded font-medium'
                                : 'border-b border-transparent focus:border-blue-500'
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

        {/* Note kaki tabel */}
        <div className="text-[10px] italic text-slate-600 font-semibold">
          Note : List dapat disesuaikan dengan kontrak pelanggan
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
            hfo: meta.inspectedByName || meta.hfoName,
            wfo: meta.inspectedByName || meta.hfoName,
            toolpush: meta.acknowledgedByName || meta.toolPusherName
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
          onExportPdf={handleExportFirstAidPdf}
          onExportExcel={handleExportFirstAidExcel}
          saveState={saveState}
          recordId={recordId}
          errorMessage={message?.type === 'error' ? message.text : ''}
        />
      </form>
    </div>
  );
}