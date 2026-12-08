import React from 'react';

export const RIG_STATUS_OPTIONS = [];

/**
 * FormHeaderMetadata
 * ─────────────────────────────────────────────────────────────────────────────
 * Blok Metadata 2 Kolom Simetris (grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3)
 * di bawah kop surat resmi PT Besmindo.
 *
 * Kolom Kiri: Field bawaan form (Inspection Date, Last Inspection Date *, Rig No)
 * Kolom Kanan:
 *   1. Lokasi / Location * (Text Input, wajib)
 *   2. Status Rig * (Manual Text Input, wajib)
 * ─────────────────────────────────────────────────────────────────────────────
 */
export default function FormHeaderMetadata({
  children,
  meta = {},
  onChange,
  onMetaChange,
  isLocked = false,
  errors = {},
  id = "header-metadata",
  className = ""
}) {
  const handleChange = (e) => {
    if (isLocked) return;
    if (typeof onMetaChange === 'function') {
      onMetaChange(e);
    } else if (typeof onChange === 'function') {
      onChange(e);
    }
  };

  const lokasiVal = meta.lokasi || '';
  const statusRigVal = meta.statusRig || meta.status_rig || '';
  const isLokasiError = Boolean(errors.lokasi || (!lokasiVal && errors.missing?.lokasi));
  const isStatusRigError = Boolean(errors.statusRig || (!statusRigVal && errors.missing?.statusRig));

  return (
    <div
      id={id}
      data-header-metadata
      className={`border-t-2 border-slate-800 p-4 sm:p-5 bg-white text-xs ${className}`}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3">
        {/* KOLOM KIRI (Field Bawaan Masing-Masing Form) */}
        <div className="space-y-2.5">
          {children}
        </div>

        {/* KOLOM KANAN (Lokasi * & Status Rig *) */}
        <div className="space-y-2.5">
          {/* Baris 1: Lokasi / Location * */}
          <div className="flex flex-col">
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Lokasi / Location <span className="text-rose-500 font-bold">*</span>
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="text"
                name="lokasi"
                value={lokasiVal}
                onChange={handleChange}
                readOnly={isLocked}
                disabled={isLocked}
                placeholder="Masukkan lokasi operasional (misal: Duri Field, Well #12, Yard)"
                className={`flex-1 bg-transparent border-b ${
                  isLokasiError ? 'border-rose-500 bg-rose-50/50' : 'border-slate-800'
                } rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isLocked ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>
            {isLokasiError && (
              <span className="text-[10px] text-rose-600 font-bold mt-0.5 ml-[148px] sm:ml-[168px]">
                Lokasi wajib diisi
              </span>
            )}
          </div>

          {/* Baris 2: Status Rig * */}
          <div className="flex flex-col">
            <div className="flex items-center space-x-2">
              <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0">
                Status Rig <span className="text-rose-500 font-bold">*</span>
              </label>
              <span className="font-normal text-slate-700 flex-shrink-0">:</span>
              <input
                type="text"
                name="statusRig"
                value={statusRigVal}
                onChange={handleChange}
                readOnly={isLocked}
                disabled={isLocked}
                placeholder="Masukkan status rig (misal: Operating, Standby, Moving)"
                className={`flex-1 bg-transparent border-b ${
                  isStatusRigError ? 'border-rose-500 bg-rose-50/50' : 'border-slate-800'
                } rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 focus:outline-none focus:border-blue-600 transition-colors ${
                  isLocked ? 'cursor-not-allowed opacity-90' : ''
                }`}
                required
              />
            </div>
            {isStatusRigError && (
              <span className="text-[10px] text-rose-600 font-bold mt-0.5 ml-[148px] sm:ml-[168px]">
                Status Rig wajib diisi
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
