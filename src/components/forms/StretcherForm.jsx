import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInspectionForm } from '../../hooks/useInspectionForm';
import { generateStretcherPDF, generateStretcherExcel } from '../../utils/exportUtils';
import FormActionHeader from './FormActionHeader';
import FormSubmitFooter from './FormSubmitFooter';
import FormHeaderMetadata from './FormHeaderMetadata';
import DigitalSignatureSection from './DigitalSignatureSection';
import { isStatusDamaged } from '../../utils/formValidationUtils';

const INITIAL_CHECKLIST = [
  { id: 1, text: 'Apakah access penempatan stretcher bebas dari penghalang ?', condition: '', remarks: '' },
  { id: 2, text: 'Apakah lokasi penyimpanan stretcher terhindar dari sinar matahari / hujan ?', condition: '', remarks: '' },
  { id: 3, text: 'Apakah kebersihan stretcher selalu terjaga dengan baik ?', condition: '', remarks: '' },
  { id: 4, text: 'Apakah Buckle strap tersedia dan dalam kondisi baik ?', condition: '', remarks: '' },
  { id: 5, text: 'Apakah Straps Buckle tersedia dan dalam kondisi baik', condition: '', remarks: '' },
  { id: 6, text: 'Apakah pole / frame stretcher dalam kondisi baik dan tidak ada mengalami kerusakan / berkarat ?', condition: '', remarks: '' },
  { id: 7, text: 'Apakah kondisi canvas / scope dalam baik ?', condition: '', remarks: '' },
  { id: 8, text: 'Apakah plungers pada sisi kepala dan kaki terpasang dan bisa terkunci dengan baik ?', condition: '', remarks: '' },
  { id: 9, text: 'Apakah carrying handle / pegangan baik pada posisi kaki / kepala dalam kondisi baik ?', condition: '', remarks: '' }
];

export default function StretcherForm({ onBack, currentUser, overrideRigNo = null, viewMonth = null, viewYear = null }) {
  const { user: authUser } = useAuth();
  const user = currentUser || authUser;
  const isKaryawan = user?.role === 'karyawan';
  const assignedRig = user?.rig_name || '';

  // Metadata Utama
  const [meta, setMeta] = useState({
    rigNo: overrideRigNo || (isKaryawan && assignedRig ? assignedRig : ''),
    lokasi: '',
    statusRig: '',
    rigLocation: '',
    inspectionDate: new Date().toISOString().split('T')[0],
    lastInspectionDate: '',
    hesOfficerName: '',
    hesCoordinatorName: '',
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

  const [items, setItems] = useState(INITIAL_CHECKLIST);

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
    formId: 'stretcher',
    formType: 'Monthly Stretcher Inspection Form',
    formCode: 'BMSD/45/FO/HSE/06/20',
    rigNo: meta.rigNo,
    overrideRigNo,
    viewMonth,
    viewYear,
    onBack,
    meta: { ...meta, lokasi: meta.lokasi || meta.rigLocation, hfoName: meta.hesOfficerName, toolPusherName: meta.hesCoordinatorName },
    setMeta: (updater) => {
      setMeta(prev => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const syncLoc = next.lokasi || next.rigLocation || '';
        return {
          ...next,
          lokasi: syncLoc,
          rigLocation: syncLoc,
          hesOfficerName: next.hfoName || next.hesOfficerName,
          hesCoordinatorName: next.toolPusherName || next.hesCoordinatorName
        };
      });
    },
    items,
    setItems
  });

  const handleExportStretcherPdf = async () => {
    try {
      const payload = buildExportPayload();
      await generateStretcherPDF(payload);
    } catch (err) {
      console.error('Error generating Stretcher PDF:', err);
    }
  };

  const handleExportStretcherExcel = async () => {
    try {
      const payload = buildExportPayload();
      await generateStretcherExcel(payload);
    } catch (err) {
      console.error('Error generating Stretcher Excel:', err);
    }
  };

  const handleMetaChange = (e) => {
    if (isLocked) return;
    const { name, value } = e.target;
    setMeta(prev => ({
      ...prev,
      [name]: value,
      ...(name === 'lokasi' ? { rigLocation: value } : {}),
      ...(name === 'rigLocation' ? { lokasi: value } : {}),
    }));
  };

  const handleItemConditionChange = (id, value) => {
    if (isLocked) return;
    setItems(items.map(item => item.id === id ? { ...item, condition: value } : item));
  };

  const handleItemRemarksChange = (id, value) => {
    if (isLocked) return;
    setItems(items.map(item => item.id === id ? { ...item, remarks: value } : item));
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
          next.hesCoordinatorName = sigData.name;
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
        title="Stretcher Inspection"
        onBack={handleBack}
        docNo="BMSD/45/FO/HSE/06/20"
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onExportPdf={handleExportStretcherPdf}
        onExportExcel={handleExportStretcherExcel}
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
                STRETCHER INSPECTION
              </h1>
              <p className="font-semibold text-xs text-slate-600 italic mt-0.5">
                Lembar Pemeriksaan Bulanan Tandu
              </p>
            </div>

            {/* Meta Document Section */}
            <div className="col-span-12 sm:col-span-3 text-[10px] font-semibold divide-y divide-slate-800">
              <div className="flex justify-between p-1">
                <span>No Formulir</span>
                <span className="font-mono font-bold">: BMSD/45/FO/HSE/06/20</span>
              </div>
              <div className="flex justify-between p-1">
                <span>No. Revisi</span>
                <span className="font-mono font-bold">: 00</span>
              </div>
              <div className="flex justify-between p-1">
                <span>Tanggal Efektif</span>
                <span className="font-mono font-bold">: 25 Juni 2020</span>
              </div>
            </div>
          </div>

          {/* Sub Header Information (2 Kolom Simetris Sesuai Standar K3) */}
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
                placeholder="Contoh: BMS 01"
                className={`flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isKaryawan ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>

            {/* Baris 2: Date of inspection */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Date of inspection / Tgl Pemeriksaan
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

            {/* Baris 3: Last Inspection Date */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
                Last Inspection Date <span className="text-rose-500 font-bold">*</span>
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
          </FormHeaderMetadata>
        </div>

        {/* TABEL CHECKLIST ITEM */}
        <div className="overflow-x-auto border-2 border-slate-800 pointer-events-auto table-scrollbar">
          <table className="w-full table-fixed border-collapse text-[11px] text-slate-900">
            <colgroup>
              <col className="w-[38px]" />
              <col className="w-[46%]" />
              <col className="w-[64px]" />
              <col className="w-[64px]" />
              <col />
            </colgroup>
            <thead>
              <tr className="bg-slate-200 font-bold text-center border-b-2 border-slate-800">
                <th rowSpan={2} className="border-r border-slate-800 p-1.5 whitespace-normal break-words leading-tight">No</th>
                <th rowSpan={2} className="border-r border-slate-800 p-1.5 text-left whitespace-normal break-words leading-tight">Item Checklist / Item Pemeriksaan</th>
                <th colSpan={2} className="border-r border-slate-800 p-1 whitespace-normal break-words leading-tight">Condition / Kondisi</th>
                <th rowSpan={2} className="p-1.5 whitespace-normal break-words leading-tight">Remarks / Keterangan</th>
              </tr>
              <tr className="bg-slate-100 font-bold text-center border-b-2 border-slate-800 text-[10px]">
                <th className="border-r border-slate-400 p-1 bg-emerald-50 text-emerald-700 font-black text-sm" title="Good / Ceklis">✓</th>
                <th className="border-r border-slate-800 p-1 bg-rose-50 text-rose-700 font-black text-sm" title="Bad / Silang">✗</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-medium">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-blue-50/40 transition">
                  <td className="border-r border-slate-800 text-center font-bold bg-slate-50 p-2">{item.id}</td>
                  <td className="border-r border-slate-800 p-2 text-slate-800 font-semibold">{item.text}</td>
                  
                  {/* Radio Good / Baik */}
                  <td className="border-r border-slate-400 p-2 text-center">
                    <input
                      type="radio"
                      name={`cond_${item.id}`}
                      checked={item.condition === 'Good' || item.condition === '✓'}
                      onChange={() => handleItemConditionChange(item.id, 'Good')}
                      title="✓ (Good / Ceklis)"
                      className="w-4 h-4 text-emerald-600 accent-emerald-600 focus:ring-0 cursor-pointer"
                    />
                  </td>

                  {/* Radio Bad / Rusak */}
                  <td className="border-r border-slate-800 p-2 text-center bg-slate-50/50">
                    <input
                      type="radio"
                      name={`cond_${item.id}`}
                      checked={item.condition === 'Bad' || item.condition === '✗'}
                      onChange={() => handleItemConditionChange(item.id, 'Bad')}
                      title="✗ (Bad / Silang)"
                      className="w-4 h-4 text-rose-600 accent-rose-600 focus:ring-0 cursor-pointer"
                    />
                  </td>

                  {/* Remarks */}
                  <td className="p-1">
                    {(() => {
                      const isDamaged = isStatusDamaged(item.condition);
                      const isMissing = isDamaged && !item.remarks?.trim();
                      return (
                        <div>
                          <input
                            type="text"
                            value={item.remarks}
                            onChange={(e) => handleItemRemarksChange(item.id, e.target.value)}
                            placeholder={isDamaged ? "Wajib isi catatan..." : "Catatan..."}
                            className={`w-full bg-transparent focus:outline-none px-1 py-0.5 transition-colors ${
                              isMissing
                                ? 'border border-red-500 bg-red-50/50 text-red-900 placeholder-red-400 font-medium rounded'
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
            hfo: meta.hesOfficerName || meta.hfoName,
            wfo: meta.hesOfficerName || meta.hfoName,
            toolpush: meta.toolPusherName || meta.hesCoordinatorName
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
          onExportPdf={handleExportStretcherPdf}
          onExportExcel={handleExportStretcherExcel}
          saveState={saveState}
          recordId={recordId}
          errorMessage={message?.type === 'error' ? message.text : ''}
        />
      </form>
    </div>
  );
}