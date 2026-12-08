import React, { useState, useEffect } from 'react';
import { ArrowLeft, Save, Plus, Trash2, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useInspectionForm } from '../../hooks/useInspectionForm';
import { generateOxigentPDF, generateOxigentExcel } from '../../utils/exportUtils';
import FormActionHeader from './FormActionHeader';
import FormSubmitFooter from './FormSubmitFooter';
import FormHeaderMetadata from './FormHeaderMetadata';
import DigitalSignatureSection from './DigitalSignatureSection';
import { isOxigentRowDamaged } from '../../utils/formValidationUtils';

// Template baris awal
const CREATE_EMPTY_ROW = (id) => ({
  id,
  merkTypeSerial: '',
  penempatan: '',
  pressureVolume: '-',
  regulator: '-',
  hydroTest: '-',
  tabung: '-',
  valveConnection: '-',
  rekomendasi: ''
});

export default function OxigentForm({ onBack, currentUser, overrideRigNo = null, viewMonth = null, viewYear = null }) {
  const { user: authUser } = useAuth();
  const user = currentUser || authUser;
  const isKaryawan = user?.role === 'karyawan';
  const assignedRig = user?.rig_name || '';

  // Metadata Utama
  const [meta, setMeta] = useState({
    inspectionDate: new Date().toISOString().split('T')[0],
    lastInspectionDate: '',
    lokasi: '',
    statusRig: '',
    rigNo: overrideRigNo || (isKaryawan && assignedRig ? assignedRig : ''),
    hesFieldOfficer: '',
    toolPusher: '',
    userName: '',
    signatures: {}
  });

  // Sinkronisasi rigNo: URL override > assigned rig
  useEffect(() => {
    const targetRig = overrideRigNo || (isKaryawan && assignedRig ? assignedRig : '');
    if (!targetRig) return;
    setMeta(prev => (prev.rigNo === targetRig ? prev : { ...prev, rigNo: targetRig }));
  }, [overrideRigNo, isKaryawan, assignedRig]);

  // Baris Tabel (Inisialisasi 3 baris awal)
  const [items, setItems] = useState([
    CREATE_EMPTY_ROW(1),
    CREATE_EMPTY_ROW(2),
    CREATE_EMPTY_ROW(3)
  ]);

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
    formId: 'oxigent',
    formType: 'Oxigent Monthly Inspection Form',
    formCode: 'BMSD/47/FO/HSE/08/21',
    rigNo: meta.rigNo,
    overrideRigNo,
    viewMonth,
    viewYear,
    onBack,
    meta: { ...meta, hfoName: meta.hesFieldOfficer, toolPusherName: meta.toolPusher },
    setMeta: (updater) => {
      setMeta(prev => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        return {
          ...next,
          hesFieldOfficer: next.hfoName || next.hesFieldOfficer,
          toolPusher: next.toolPusherName || next.toolPusher
        };
      });
    },
    items,
    setItems
  });

  const handleExportOxigentPdf = async () => {
    try {
      const payload = buildExportPayload();
      await generateOxigentPDF(payload);
    } catch (err) {
      console.error('Error generating Oxigent PDF:', err);
    }
  };

  const handleExportOxigentExcel = async () => {
    try {
      const payload = buildExportPayload();
      await generateOxigentExcel(payload);
    } catch (err) {
      console.error('Error generating Oxigent Excel:', err);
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

  const handleAddRow = () => {
    if (isLocked) return;
    setItems([...items, CREATE_EMPTY_ROW(Date.now())]);
  };

  const handleRemoveRow = (index) => {
    if (isLocked) return;
    if (items.length <= 1) {
      alert('Minimal harus ada 1 baris pemeriksaan.');
      return;
    }
    const updated = items.filter((_, i) => i !== index);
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
          next.hesFieldOfficer = sigData.name;
          next.hfoName = sigData.name;
        } else if (roleKey === 'toolpush') {
          next.toolPusher = sigData.name;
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
      {/* Bar Tombol Kontrol Header & Auto-Save / Export */}
      <FormActionHeader
        title="Oxygen Inspection"
        onBack={handleBack}
        docNo="BMSD/47/FO/HSE/08/21"
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onExportPdf={handleExportOxigentPdf}
        onExportExcel={handleExportOxigentExcel}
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
                OXYGEN INSPECTION
              </h1>
              <p className="font-semibold text-xs text-slate-600 italic mt-0.5">
                Lembar Pemeriksaan Bulanan Alat Pasok Pernafasan Oksigen
              </p>
            </div>

            {/* Meta Document Section */}
            <div className="col-span-12 sm:col-span-3 text-[10px] font-semibold divide-y divide-slate-800">
              <div className="flex justify-between p-1">
                <span>No Formulir</span>
                <span className="font-mono font-bold">: BMSD/47/FO/HSE/08/21</span>
              </div>
              <div className="flex justify-between p-1">
                <span>No. Revisi</span>
                <span className="font-mono font-bold">: 00</span>
              </div>
              <div className="flex justify-between p-1">
                <span>Tanggal Efektif</span>
                <span className="font-mono font-bold">: 03 Agustus 2021</span>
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

            {/* Baris 2: Last Inspection Date / Tanggal Pemeriksaan Terakhir */}
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
                Last Inspection Date / Tanggal Pemeriksaan Terakhir <span className="text-rose-500 font-bold">*</span>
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
                className={`flex-1 bg-transparent border-b border-slate-800 rounded-none px-1 py-0.5 text-xs font-bold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isKaryawan ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>
          </FormHeaderMetadata>
        </div>

        {/* TABEL PEMERIKSAAN OKSIGEN */}
        <div className="overflow-x-auto border-2 border-slate-800 pointer-events-auto table-scrollbar">
          <table className="w-full table-fixed border-collapse text-[10px] text-slate-900">
            <colgroup>
              <col className="w-[32px]" />
              <col className="w-[18.5%]" />
              <col className="w-[14.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[8.5%]" />
              <col className="w-[8.5%]" />
              <col />
              {!isLocked && <col className="w-[62px]" />}
            </colgroup>
            <thead>
              <tr className="bg-slate-300 font-bold text-center border-b-2 border-slate-800 uppercase text-[10px] xl:text-[11px]">
                <th rowSpan="2" className="border-r border-slate-800 p-1 whitespace-nowrap">No</th>
                <th rowSpan="2" className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">MERK, TYPE / SERIAL NO</th>
                <th rowSpan="2" className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">PENEMPATAN</th>
                <th colSpan={5} className="border-r border-slate-800 p-1 text-sm tracking-widest bg-slate-400">
                  CONDITION
                </th>
                <th rowSpan="2" className={`${!isLocked ? 'border-r border-slate-800 ' : ''}p-1.5 whitespace-normal break-normal leading-tight`}>REKOMENDASI</th>
                {!isLocked && (
                  <th rowSpan="2" className="p-1.5 bg-slate-200 whitespace-nowrap text-center align-middle">ACTION</th>
                )}
              </tr>
              <tr className="bg-slate-200 font-bold text-center border-b-2 border-slate-800 text-[9px] xl:text-[10px]">
                {/* Pressure Volume */}
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">
                  PRESSURE VOLUME (Psi)
                </th>
                {/* Regulator */}
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">
                  REGULATOR
                </th>
                {/* Hydro Test */}
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">
                  HYDRO TEST
                </th>
                {/* Tabung */}
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">
                  TABUNG
                </th>
                {/* Valve & Connection */}
                <th className="border-r border-slate-800 p-1.5 whitespace-normal break-normal leading-tight">
                  VALVE &amp; connection
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 font-medium">
              {items.map((row, index) => (
                <tr key={row.id} className="hover:bg-blue-50/40 transition">
                  {/* No */}
                  <td className="border-r border-slate-800 text-center font-bold bg-slate-50 p-1">{index + 1}</td>

                  {/* Merk, Type / Serial No */}
                  <td className="border-r border-slate-800 p-1">
                    <input
                      type="text"
                      value={row.merkTypeSerial}
                      onChange={(e) => handleItemChange(index, 'merkTypeSerial', e.target.value)}
                      placeholder="Merk / Type / SN..."
                      className="w-full bg-transparent border-b border-slate-300 focus:outline-none focus:border-blue-600 font-semibold"
                    />
                  </td>

                  {/* Penempatan */}
                  <td className="border-r border-slate-800 p-1">
                    <input
                      type="text"
                      value={row.penempatan}
                      onChange={(e) => handleItemChange(index, 'penempatan', e.target.value)}
                      placeholder="Lokasi penempatan..."
                      className="w-full bg-transparent border-b border-slate-300 focus:outline-none focus:border-blue-600"
                    />
                  </td>

                  {/* Pressure Volume (Psi) */}
                  <td className="border-r border-slate-800 p-1 text-center">
                    <select
                      value={row.pressureVolume}
                      onChange={(e) => handleItemChange(index, 'pressureVolume', e.target.value)}
                      className={`w-full text-center font-bold text-[10px] cursor-pointer focus:outline-none rounded py-0.5 ${
                        row.pressureVolume === '✓' || row.pressureVolume === 'Good'
                          ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                          : row.pressureVolume === '✕' || row.pressureVolume === 'X' || row.pressureVolume === '✗' || row.pressureVolume === 'Bad'
                          ? 'bg-rose-100 text-rose-800 font-extrabold'
                          : row.pressureVolume === 'N/A'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-transparent text-slate-400'
                      }`}
                    >
                      <option value="-">-</option>
                      <option value="✓">✓</option>
                      <option value="✕">✕</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </td>

                  {/* Regulator */}
                  <td className="border-r border-slate-800 p-1 text-center">
                    <select
                      value={row.regulator}
                      onChange={(e) => handleItemChange(index, 'regulator', e.target.value)}
                      className={`w-full text-center font-bold text-[10px] cursor-pointer focus:outline-none rounded py-0.5 ${
                        row.regulator === '✓' || row.regulator === 'Good'
                          ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                          : row.regulator === '✕' || row.regulator === 'X' || row.regulator === '✗' || row.regulator === 'Bad'
                          ? 'bg-rose-100 text-rose-800 font-extrabold'
                          : row.regulator === 'N/A'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-transparent text-slate-400'
                      }`}
                    >
                      <option value="-">-</option>
                      <option value="✓">✓</option>
                      <option value="✕">✕</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </td>

                  {/* Hydro Test */}
                  <td className="border-r border-slate-800 p-1 text-center">
                    <select
                      value={row.hydroTest}
                      onChange={(e) => handleItemChange(index, 'hydroTest', e.target.value)}
                      className={`w-full text-center font-bold text-[10px] cursor-pointer focus:outline-none rounded py-0.5 ${
                        row.hydroTest === '✓' || row.hydroTest === 'Berlaku'
                          ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                          : row.hydroTest === '✕' || row.hydroTest === 'X' || row.hydroTest === '✗' || row.hydroTest === 'Expire'
                          ? 'bg-rose-100 text-rose-800 font-extrabold'
                          : row.hydroTest === 'N/A'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-transparent text-slate-400'
                      }`}
                    >
                      <option value="-">-</option>
                      <option value="✓">✓</option>
                      <option value="✕">✕</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </td>

                  {/* Tabung */}
                  <td className="border-r border-slate-800 p-1 text-center">
                    <select
                      value={row.tabung}
                      onChange={(e) => handleItemChange(index, 'tabung', e.target.value)}
                      className={`w-full text-center font-bold text-[10px] cursor-pointer focus:outline-none rounded py-0.5 ${
                        row.tabung === '✓' || row.tabung === 'Good'
                          ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                          : row.tabung === '✕' || row.tabung === 'X' || row.tabung === '✗' || row.tabung === 'Bad'
                          ? 'bg-rose-100 text-rose-800 font-extrabold'
                          : row.tabung === 'N/A'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-transparent text-slate-400'
                      }`}
                    >
                      <option value="-">-</option>
                      <option value="✓">✓</option>
                      <option value="✕">✕</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </td>

                  {/* Valve & Connection */}
                  <td className="border-r border-slate-800 p-1 text-center">
                    <select
                      value={row.valveConnection}
                      onChange={(e) => handleItemChange(index, 'valveConnection', e.target.value)}
                      className={`w-full text-center font-bold text-[10px] cursor-pointer focus:outline-none rounded py-0.5 ${
                        row.valveConnection === '✓' || row.valveConnection === 'Good'
                          ? 'bg-emerald-100 text-emerald-800 font-extrabold'
                          : row.valveConnection === '✕' || row.valveConnection === 'X' || row.valveConnection === '✗' || row.valveConnection === 'Bad'
                          ? 'bg-rose-100 text-rose-800 font-extrabold'
                          : row.valveConnection === 'N/A'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-transparent text-slate-400'
                      }`}
                    >
                      <option value="-">-</option>
                      <option value="✓">✓</option>
                      <option value="✕">✕</option>
                      <option value="N/A">N/A</option>
                    </select>
                  </td>

                  {/* Rekomendasi */}
                  <td className={`${!isLocked ? 'border-r border-slate-800 ' : ''}p-1`}>
                    {(() => {
                      const isDamaged = isOxigentRowDamaged(row);
                      const isMissing = isDamaged && !row.rekomendasi?.trim();
                      return (
                        <div>
                          <input
                            type="text"
                            value={row.rekomendasi}
                            onChange={(e) => handleItemChange(index, 'rekomendasi', e.target.value)}
                            readOnly={isLocked}
                            disabled={isLocked}
                            placeholder={isDamaged ? "Wajib isi catatan..." : (isLocked ? "" : "Catatan / tindakan...")}
                            className={`w-full bg-transparent border-b focus:outline-none transition-colors ${
                              isMissing
                                ? 'border-red-500 bg-red-50/50 text-red-900 placeholder-red-400 font-medium'
                                : 'border-slate-300'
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

                  {/* Action Remove */}
                  {!isLocked && (
                    <td className="p-1 text-center align-middle bg-slate-50">
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(index)}
                          className="inline-flex items-center justify-center text-rose-500 hover:text-rose-700 p-1 transition cursor-pointer"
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

        {/* Tombol Tambah Baris */}
        {!isLocked && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={handleAddRow}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-blue-200 bg-white hover:bg-blue-50 text-blue-600 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Tabung Oksigen</span>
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
            hfo: meta.hesFieldOfficer || meta.hfoName,
            wfo: meta.hesFieldOfficer || meta.hfoName,
            toolpush: meta.toolPusher || meta.toolPusherName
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
          onExportPdf={handleExportOxigentPdf}
          onExportExcel={handleExportOxigentExcel}
          saveState={saveState}
          recordId={recordId}
          errorMessage={message?.type === 'error' ? message.text : ''}
        />
      </form>
    </div>
  );
}