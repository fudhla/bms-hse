import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { usePeriod } from '../context/PeriodContext';
import { exportToPdf, exportToExcel } from '../utils/exportUtils';
import { API_BASE_URL } from '../constants/periodConstants';
import { validateInspectionSignatures } from '../components/forms/DigitalSignatureSection';
import { validateInspectionFormStrict } from '../components/forms/ValidationModal';
import { validateFormDamagedItemsRemarks } from '../utils/formValidationUtils';
import {
  saveLocalDraft,
  readLocalDraft,
  clearLocalDraft,
  safeSnapshotStringify,
} from '../utils/draftStorage';

function clonePlain(val) {
  try {
    return JSON.parse(JSON.stringify(val));
  } catch {
    return val;
  }
}

function buildSnapshotForDirtyCheck({ meta = {}, items = [], extraPayload = {} }) {
  // Kecualikan rigNo / rigNoDept agar sinkronisasi rig otomatis saat mount tidak pernah menandai form sebagai dirty
  const cleanMeta = { ...meta };
  delete cleanMeta.rigNo;
  delete cleanMeta.rigNoDept;
  return safeSnapshotStringify({ meta: cleanMeta, items, extraPayload });
}

/**
 * useInspectionForm
 * ─────────────────────────────────────────────────────────────────────────────
 * Hook utama untuk:
 *  - Memuat data inspeksi dari MySQL (submitted atau draft) berdasarkan rigNo + bulan + tahun
 *  - Role-Based Access Control (RBAC):
 *      - User Rig: Terkunci (read-only) jika status = 'submitted'
 *      - Admin: Memiliki hak istimewa untuk mengedit & memperbarui form yang sudah 'submitted'
 *  - Auto-save aman berkala 1 menit (60000 ms) saat form terisi / berubah
 *  - Final submit & Update Data (Admin)
 *  - Export PDF / Excel
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function useInspectionForm({
  formId,
  formType,
  formCode,
  rigNo,
  meta,
  setMeta,
  items,
  setItems,
  extraPayload = {},
  overrideRigNo = null,
  viewMonth = null,
  viewYear = null,
  onBack = null,
}) {
  const { user, token } = useAuth();
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('bms_token') : null);
  const isAdmin = user?.role === 'admin' || user?.username === 'admin_besmindo';

  const [recordId, setRecordId]         = useState(null);
  const [status, setStatus]             = useState('draft'); // 'draft' | 'submitted'
  const [statusLaporan, setStatusLaporan] = useState('Draft'); // 'Draft' | 'Submitted'
  const [catatanAdmin, setCatatanAdmin]   = useState('');
  const [adminEditMode, setAdminEditMode] = useState(false);
  const [submitting, setSubmitting]     = useState(false);
  const [savingDraft, setSavingDraft]   = useState(false);
  const [saveState, setSaveState]       = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [isDirty, setIsDirty]           = useState(false);
  const [message, setMessage]           = useState({ type: '', text: '' });
  const [headerErrors, setHeaderErrors] = useState({ lokasi: false, statusRig: false });
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [initialData, setInitialData]   = useState(null);

  // ── Logika Kontrol Akses Terpusat (RBAC) ──
  // User Biasa (Rig/HFO): Terkunci permanen (isReadOnly = true) begitu status SUBMITTED.
  // Admin: Terkunci (Read-Only) saat pertama dibuka, terbuka untuk edit hanya saat adminEditMode = true.
  const isSubmitted = status === 'submitted' || statusLaporan === 'Submitted';
  const isReadOnly  = isSubmitted && (!isAdmin || !adminEditMode);
  const isLocked    = isReadOnly;

  const debounceTimerRef     = useRef(null);
  const hydrateTimerRef      = useRef(null);
  const isHydratingRef       = useRef(true);
  const isDirtyRef           = useRef(false);
  const initialSnapshotRef   = useRef(null);
  const lastErrorRef         = useRef('');
  const inFlightSaveRef      = useRef(null);
  const defaultTemplateRef   = useRef(null);
  const latestCtxRef         = useRef({});
  const isMountedRef         = useRef(true);

  if (!defaultTemplateRef.current) {
    defaultTemplateRef.current = {
      meta: clonePlain(meta),
      items: clonePlain(items),
    };
  }

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const { selectedMonth: globalMonth, selectedYear: globalYear } = usePeriod();

  // RigNo efektif: prioritas URL param > prop rigNo dari form
  const effectiveRigNo = overrideRigNo || rigNo;

  // Periode efektif: prioritas parameter eksplisit > Global State (PeriodContext) > Tanggal hari ini
  const now             = new Date();
  const effectiveMonth  = Number(viewMonth) || Number(globalMonth) || (now.getMonth() + 1);
  const effectiveYear   = Number(viewYear)  || Number(globalYear)  || now.getFullYear();
  const effectivePeriod = `${effectiveYear}-${String(effectiveMonth).padStart(2, '0')}`;

  // ─── 1. Muat data dari MySQL + fallback Draft lokal terbaru saat form dibuka ───
  useEffect(() => {
    let isMounted = true;
    let needsBackgroundSync = false;

    async function loadLatestInspection() {
      if (!effectiveRigNo) {
        if (isMounted) setInitialLoaded(true);
        return;
      }
      isHydratingRef.current = true;
      if (hydrateTimerRef.current) {
        clearTimeout(hydrateTimerRef.current);
        hydrateTimerRef.current = null;
      }

      try {
        const url = `${API_BASE_URL}/api/inspections/latest`
          + `?rig_no=${encodeURIComponent(effectiveRigNo)}`
          + `&form_id=${encodeURIComponent(formId)}`
          + `&form_type=${encodeURIComponent(formType)}`
          + `&month=${effectiveMonth}`
          + `&year=${effectiveYear}`
          + `&period=${encodeURIComponent(effectivePeriod)}`;

        let dbRow = null;
        try {
          const res = await fetch(url, {
            cache: 'no-store',
            headers: {
              ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
            }
          });
          const result = await res.json();
          if (result.success && result.data) {
            dbRow = result.data;
          }
        } catch (netErr) {
          console.warn('Fetch latest inspection warning, checking local backup:', netErr?.message);
        }

        const localDraft = readLocalDraft(formId, effectiveRigNo, effectiveYear, effectiveMonth);
        let row = dbRow;

        const dbIsSubmitted = dbRow && (
          String(dbRow.status || '').toLowerCase() === 'submitted' ||
          dbRow.status_laporan === 'Submitted' ||
          dbRow.status_laporan === 'Approved'
        );

        if (dbIsSubmitted) {
          // Record SUBMITTED dari MySQL selalu menang dan membersihkan sisa backup draft tab ini
          clearLocalDraft({
            formKey: formId,
            rigNo: effectiveRigNo,
            year: effectiveYear,
            month: effectiveMonth,
          });
          row = dbRow;
        } else if (dbRow && localDraft) {
          const dbTime = dbRow.updated_at
            ? new Date(dbRow.updated_at).getTime()
            : (dbRow.created_at ? new Date(dbRow.created_at).getTime() : 0);
          if (localDraft.updatedAt > dbTime + 500) {
            row = {
              ...dbRow,
              form_data: {
                ...(dbRow.form_data || {}),
                ...localDraft.form_data,
              },
            };
            needsBackgroundSync = true;
          }
        } else if (!dbRow && localDraft) {
          row = {
            id: localDraft.recordId || null,
            status: 'draft',
            status_laporan: 'Draft',
            rig_no: effectiveRigNo,
            period: localDraft.period || effectivePeriod,
            tanggal: localDraft.form_data?.meta?.tanggal || localDraft.form_data?.meta?.inspectionDate || `${effectivePeriod}-01`,
            last_inspection_date: localDraft.form_data?.meta?.lastInspectionDate || '',
            lokasi: localDraft.form_data?.meta?.lokasi || '',
            status_rig: localDraft.form_data?.meta?.statusRig || '',
            form_data: localDraft.form_data,
            updated_at: new Date(localDraft.updatedAt).toISOString(),
          };
          needsBackgroundSync = true;
        }

        if (isMounted && row) {
          setInitialData(row);
          const isSub = String(row.status || '').toLowerCase() === 'submitted';
          const rowStatusLaporan = row.status_laporan || (isSub ? 'Submitted' : 'Draft');
          const rowCatatanAdmin = row.catatan_admin || '';

          setRecordId(row.id || null);
          setStatus(isSub ? 'submitted' : 'draft');
          setStatusLaporan(rowStatusLaporan);
          setCatatanAdmin(rowCatatanAdmin);

          if (isSub || rowStatusLaporan === 'Submitted' || rowStatusLaporan === 'Approved') {
            setStatus('submitted');
            setStatusLaporan('Submitted');
            setAdminEditMode(false);
            setSaveState('idle');
          } else {
            setStatus('draft');
            setStatusLaporan('Draft');
            setAdminEditMode(false);
            setSaveState(row.id || localDraft ? 'saved' : 'idle');
          }

          // ── Restore meta secara lengkap (termasuk tanggal/inspectionDate, lokasi, statusRig, signatures) ──
          const fd = row.form_data || {};
          const savedMeta = (fd.meta && typeof fd.meta === 'object') ? fd.meta : {};
          const hfo = savedMeta.inspectedBy || savedMeta.hfoName || savedMeta.hfo_name || savedMeta.hesOfficerName || savedMeta.hesFieldOfficer || row.hfo_name || '';
          const tp = savedMeta.acknowledgedBy || savedMeta.toolPusherName || savedMeta.tool_pusher_name || savedMeta.toolPusher || savedMeta.hesCoordinatorName || row.tool_pusher_name || '';
          const lastInsp = savedMeta.lastInspectionDate || savedMeta.lastInspection || row.last_inspection_date || '';
          const resolvedTanggal = savedMeta.tanggal || savedMeta.inspectionDate || row.tanggal || `${effectivePeriod}-01`;
          const resolvedLokasi = savedMeta.lokasi || fd.lokasi || row.lokasi || '';
          const resolvedStatusRig = savedMeta.statusRig || savedMeta.status_rig || fd.status_rig || row.status_rig || '';
          const resolvedRekomendasi = savedMeta.rekomendasi || savedMeta.remarks || fd.rekomendasi || row.rekomendasi || '';
          const resolvedSigs = (savedMeta.signatures && typeof savedMeta.signatures === 'object' && Object.keys(savedMeta.signatures).length > 0)
            ? savedMeta.signatures
            : ((fd.signatures && typeof fd.signatures === 'object') ? fd.signatures : {});

          setMeta(prev => ({
            ...prev,
            ...savedMeta,
            period: row.period || effectivePeriod,
            tanggal: resolvedTanggal,
            inspectionDate: resolvedTanggal,
            lastInspectionDate: lastInsp || prev.lastInspectionDate || '',
            lastInspection: lastInsp || prev.lastInspection || '',
            lokasi: resolvedLokasi,
            rigLocation: resolvedLokasi || prev.rigLocation || '',
            statusRig: resolvedStatusRig,
            rekomendasi: resolvedRekomendasi,
            remark: resolvedRekomendasi || prev.remark || '',
            inspectedBy: hfo,
            acknowledgedBy: tp,
            hfoName: hfo,
            toolPusherName: tp,
            hesOfficerName: hfo || prev.hesOfficerName || '',
            hesFieldOfficer: hfo || prev.hesFieldOfficer || '',
            toolPusher: tp || prev.toolPusher || '',
            hesCoordinatorName: tp || prev.hesCoordinatorName || '',
            wsrName: hfo || prev.wsrName || '',
            signatures: resolvedSigs,
            rigNo: effectiveRigNo || prev.rigNo,
            rigNoDept: effectiveRigNo || prev.rigNoDept,
          }));

          // ── Restore items ───────────────────────────────────────────────────
          const savedItems =
            fd.items ||
            fd.units_data ||
            fd.karyawan_data ||
            fd.rows;

          if (savedItems && Array.isArray(savedItems) && savedItems.length > 0) {
            setItems(clonePlain(savedItems));
          }

          // ── Pesan status ────────────────────────────────────────────────────
          if (isSub || rowStatusLaporan === 'Submitted' || rowStatusLaporan === 'Approved') {
            if (isAdmin) {
              setMessage({
                type: 'info',
                text: `Laporan Rig ${effectiveRigNo} periode ${effectiveMonth}/${effectiveYear} telah disubmit (Sah). Mode Pratinjau Read-Only aktif. Klik "Edit Formulir" untuk mengubah data.`,
              });
            } else {
              setMessage({
                type: 'success',
                text: `✓ Formulir Rig ${effectiveRigNo} periode ${effectiveMonth}/${effectiveYear} telah disubmit & sah (Terkunci).`,
              });
            }
          } else {
            setMessage({
              type: 'info',
              text: 'Draft tersimpan sebelumnya otomatis dimuat kembali.',
            });
          }
        } else if (isMounted) {
          // Periode ini benar-benar kosong: reset ke default kosong + pastikan tanggal di periode aktif
          setInitialData(null);
          setSaveState('idle');
          const today = new Date();
          const maxDays = new Date(effectiveYear, effectiveMonth, 0).getDate();
          const day = Math.min(today.getDate(), maxDays);
          const defaultTgl = `${effectivePeriod}-${String(day).padStart(2, '0')}`;

          const baseMeta = clonePlain(defaultTemplateRef.current?.meta || {});
          setMeta({
            ...baseMeta,
            tanggal: defaultTgl,
            inspectionDate: defaultTgl,
            period: effectivePeriod,
            rigNo: effectiveRigNo || baseMeta.rigNo || '',
            rigNoDept: effectiveRigNo || baseMeta.rigNoDept || '',
            lokasi: '',
            rigLocation: '',
            statusRig: '',
            lastInspectionDate: '',
            lastInspection: '',
            signatures: {},
          });
          if (Array.isArray(defaultTemplateRef.current?.items)) {
            setItems(clonePlain(defaultTemplateRef.current.items));
          }
        }
      } catch (err) {
        console.error('Error loading inspection:', err);
      } finally {
        if (isMounted) {
          setInitialLoaded(true);
          if (needsBackgroundSync) {
            setTimeout(() => {
              if (isMountedRef.current) {
                isDirtyRef.current = true;
                setIsDirty(true);
              }
            }, 180);
          }
        }
      }
    }

    // Reset state saat rig/periode berubah (misal Admin buka rig atau periode berbeda)
    isHydratingRef.current = true;
    setInitialLoaded(false);
    setInitialData(null);
    setRecordId(null);
    setStatus('draft');
    setStatusLaporan('Draft');
    setCatatanAdmin('');
    setAdminEditMode(false);
    setSaveState('idle');
    setIsDirty(false);
    setMessage({ type: '', text: '' });
    initialSnapshotRef.current = null;
    isDirtyRef.current = false;

    loadLatestInspection();
    return () => {
      isMounted = false;
    };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveRigNo, formId, formType, effectiveMonth, effectiveYear, effectivePeriod, isAdmin, authToken]);

  // Helper pembentuk payload kanonik agar konsisten untuk simpan normal, debounce, maupun unmount flush
  const buildCanonicalPayloadFromCtx = useCallback((ctx, customStatus = 'draft') => {
    const m = ctx.meta || {};
    const statusToSend = (ctx.status === 'submitted' || customStatus === 'submitted') ? 'submitted' : customStatus;
    const hfo = m.hfoName || m.inspectedBy || m.hfo_name || m.hesOfficerName || m.hesFieldOfficer || m.inspectedByName || m.wsrName || m.signatures?.hfo?.name || m.signatures?.wfo?.name || '';
    const tp = m.toolPusherName || m.acknowledgedBy || m.tool_pusher_name || m.toolPusher || m.hesCoordinatorName || m.acknowledgedByName || m.signatures?.toolpush?.name || m.signatures?.derickman?.name || '';

    const rawTanggal = typeof (m.tanggal || m.inspectionDate) === 'string'
      ? (m.tanggal || m.inspectionDate).trim()
      : '';
    const hasValidIsoDate = /^\d{4}-\d{2}-\d{2}/.test(rawTanggal);
    let tanggalToSend = hasValidIsoDate ? rawTanggal.slice(0, 10) : '';
    let periodToSend = ctx.effectivePeriod;
    let monthToSend = ctx.effectiveMonth;
    let yearToSend = ctx.effectiveYear;

    if (hasValidIsoDate) {
      periodToSend = tanggalToSend.slice(0, 7);
      const [yrStr, moStr] = periodToSend.split('-');
      const parsedYr = parseInt(yrStr, 10);
      const parsedMo = parseInt(moStr, 10);
      if (parsedYr >= 2000 && parsedMo >= 1 && parsedMo <= 12) {
        yearToSend = parsedYr;
        monthToSend = parsedMo;
      }
    } else {
      const today = new Date();
      const maxDays = new Date(ctx.effectiveYear, ctx.effectiveMonth, 0).getDate();
      const safeDay = Math.min(today.getDate(), maxDays);
      tanggalToSend = `${ctx.effectivePeriod}-${String(safeDay).padStart(2, '0')}`;
    }

    const resolvedLokasi = m.lokasi || m.rigLocation || m.location || '';
    const resolvedStatusRig = m.statusRig || m.status_rig || '';
    const resolvedRek = m.rekomendasi ?? m.remark ?? m.remarks ?? '';

    const payload = {
      id:               ctx.recordId,
      form_id:          ctx.formId,
      form_type:        ctx.formType,
      form_code:        ctx.formCode,
      rig_no:           ctx.effectiveRigNo || m.rigNo || m.rigNoDept || ctx.rigNo,
      period:           periodToSend,
      month:            monthToSend,
      year:             yearToSend,
      tanggal:          tanggalToSend,
      last_inspection_date: m.lastInspectionDate || m.lastInspection || null,
      lokasi:           resolvedLokasi,
      status_rig:       resolvedStatusRig,
      rekomendasi:      resolvedRek,
      hfo_name:         hfo,
      tool_pusher_name: tp,
      status:           statusToSend,
      user_role:        ctx.user?.role || (ctx.isAdmin ? 'admin' : 'karyawan'),
      updated_by:       ctx.user?.username || (ctx.isAdmin ? 'admin_besmindo' : 'karyawan'),
      meta: {
        ...m,
        lokasi:           resolvedLokasi,
        rigLocation:      resolvedLokasi,
        statusRig:        resolvedStatusRig,
        rekomendasi:      resolvedRek,
        period:           periodToSend,
        tanggal:          tanggalToSend,
        inspectionDate:   tanggalToSend,
        lastInspectionDate: m.lastInspectionDate || m.lastInspection || '',
        lastInspection:     m.lastInspectionDate || m.lastInspection || '',
        inspectedBy:      hfo,
        acknowledgedBy:   tp,
        hfoName:          hfo,
        toolPusherName:   tp
      },
      items: ctx.items,
      ...(ctx.extraPayload || {}),
    };

    return { payload, statusToSend, periodToSend, monthToSend, yearToSend, tanggalToSend };
  }, []);

  latestCtxRef.current = {
    meta,
    items,
    extraPayload,
    recordId,
    status,
    statusLaporan,
    isLocked,
    isAdmin,
    adminEditMode,
    formId,
    formType,
    formCode,
    effectiveRigNo,
    rigNo,
    effectivePeriod,
    effectiveMonth,
    effectiveYear,
    user,
    authToken,
    initialLoaded,
  };

  // ─── 2. Simpan ke Backend ───────────────────────────────────────────────────
  const saveToBackend = useCallback(async (customStatus = 'draft', options = {}) => {
    const { silent = false, manualDraft = false } = options || {};
    const ctx = latestCtxRef.current;

    if (ctx.isLocked && !ctx.isAdmin) {
      const lockMsg = 'Formulir sudah berstatus SUBMITTED (Terkunci). Perubahan hanya dapat dilakukan oleh Admin HSE.';
      lastErrorRef.current = lockMsg;
      if (!silent) setMessage({ type: 'error', text: lockMsg });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('bms:save-error', { detail: { message: lockMsg } }));
      }
      return false;
    }

    lastErrorRef.current = '';

    const runSave = async () => {
      const currentCtx = latestCtxRef.current;
      const { payload, statusToSend, periodToSend, monthToSend, yearToSend } = buildCanonicalPayloadFromCtx(currentCtx, customStatus);

      try {
        if (customStatus === 'submitted' || currentCtx.adminEditMode) {
          setSubmitting(true);
        } else {
          if (manualDraft) setSavingDraft(true);
          setSaveState('saving');
        }

        // Pastikan backup localStorage scoped ter-update untuk mode draft sebelum/selama network call
        if (statusToSend === 'draft' && currentCtx.effectiveRigNo) {
          saveLocalDraft({
            formKey: currentCtx.formId,
            rigNo: currentCtx.effectiveRigNo,
            year: yearToSend,
            month: monthToSend,
            period: periodToSend,
            recordId: currentCtx.recordId,
            meta: payload.meta,
            items: currentCtx.items,
            extraPayload: currentCtx.extraPayload,
            isDirty: true,
            syncedToDb: false,
          });
        }

        const reqHeaders = {
          'Content-Type': 'application/json',
          ...(currentCtx.authToken ? { 'Authorization': `Bearer ${currentCtx.authToken}` } : {})
        };

        const res = await fetch(`${API_BASE_URL}/api/inspections`, {
          method:  'POST',
          cache:   'no-store',
          headers: reqHeaders,
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.success || !data.id) {
          throw new Error(data.message || `HTTP ${res.status}: Gagal menyimpan ke server`);
        }

        // Verifikasi langsung ke database MySQL bahwa record benar-benar tersimpan
        const verifyRes = await fetch(`${API_BASE_URL}/api/inspections/${data.id}`, {
          cache: 'no-store',
          headers: currentCtx.authToken ? { 'Authorization': `Bearer ${currentCtx.authToken}` } : {}
        });
        const verifyJson = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyJson?.success || !verifyJson?.data) {
          throw new Error(verifyJson?.message || 'Verifikasi database gagal: data inspeksi tidak ditemukan setelah disimpan.');
        }

        const savedRow = verifyJson.data;
        const savedIsSubmitted = String(savedRow.status || '').toLowerCase() === 'submitted' || savedRow.status_laporan === 'Submitted' || savedRow.status_laporan === 'Approved';
        if (statusToSend === 'submitted' && !savedIsSubmitted) {
          throw new Error('Server gagal memperbarui status SUBMITTED di database.');
        }

        if (isMountedRef.current) {
          setRecordId(savedRow.id || data.id);
          // Hanya perbarui initialData saat submit atau load awal agar ketikan user yang baru tidak ter-reset
          if (savedIsSubmitted) {
            setInitialData(savedRow);
          }

          if (savedIsSubmitted) {
            setStatus('submitted');
            setStatusLaporan('Submitted');
            setCatatanAdmin(savedRow.catatan_admin || '');
            setAdminEditMode(false);
            clearLocalDraft({
              formKey: currentCtx.formId,
              formCode: currentCtx.formCode,
              rigNo: currentCtx.effectiveRigNo,
              year: yearToSend,
              month: monthToSend,
            });
            initialSnapshotRef.current = buildSnapshotForDirtyCheck(latestCtxRef.current);
            isDirtyRef.current = false;
            setIsDirty(false);
            if (currentCtx.isAdmin) {
              setMessage({
                type: 'success',
                text: 'Perubahan laporan berhasil disimpan oleh Admin ke database.',
              });
            } else {
              setMessage({
                type: 'success',
                text: '✓ Laporan telah disubmit, tersimpan di database MySQL, dan terkunci. Perubahan hanya dapat dilakukan oleh Administrator HSE.',
              });
            }
          } else {
            setStatus('draft');
            setStatusLaporan('Draft');
            setSaveState('saved');

            // Cek apakah user masih mengetik selama request berjalan
            const latestSnapAfter = buildSnapshotForDirtyCheck(latestCtxRef.current);
            const sentSnap = buildSnapshotForDirtyCheck(currentCtx);
            const stillHasNewerEdits = latestSnapAfter !== sentSnap;

            if (!stillHasNewerEdits) {
              initialSnapshotRef.current = latestSnapAfter;
              isDirtyRef.current = false;
              setIsDirty(false);
            }

            if (currentCtx.effectiveRigNo) {
              saveLocalDraft({
                formKey: currentCtx.formId,
                rigNo: currentCtx.effectiveRigNo,
                year: yearToSend,
                month: monthToSend,
                period: periodToSend,
                recordId: savedRow.id || data.id,
                meta: payload.meta,
                items: currentCtx.items,
                extraPayload: currentCtx.extraPayload,
                isDirty: stillHasNewerEdits,
                syncedToDb: !stillHasNewerEdits,
              });
            }

            if (manualDraft) {
              setMessage({
                type: 'success',
                text: '✓ Draft formulir berhasil disimpan ke database MySQL.',
              });
            }
          }
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('bms:data-updated', {
            detail: {
              id: savedRow.id || data.id,
              rig_no: savedRow.rig_no || currentCtx.effectiveRigNo || payload.rig_no,
              period: savedRow.period || periodToSend,
              form_id: currentCtx.formId,
              status: savedRow.status || statusToSend,
              alerts_synced: data.alerts_synced ?? 0
            }
          }));
        }

        return true;
      } catch (err) {
        console.error('Save error:', err);
        const errMsg = err?.message || 'Gagal menghubungi server database MySQL';
        lastErrorRef.current = errMsg;
        if (isMountedRef.current) {
          setSaveState('error');
          if (!silent || customStatus === 'submitted' || manualDraft) {
            setMessage({ type: 'error', text: 'Gagal menyimpan ke database: ' + errMsg });
          }
        }
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('bms:save-error', { detail: { message: errMsg } }));
        }
        return false;
      } finally {
        if (isMountedRef.current) {
          setSubmitting(false);
          setSavingDraft(false);
        }
      }
    };

    // Serialisasikan request simpan agar tidak terjadi race duplicate pada (rig, form, period)
    const chained = (inFlightSaveRef.current || Promise.resolve())
      .catch(() => {})
      .then(() => runSave());

    inFlightSaveRef.current = chained;
    return await chained;
  }, [buildCanonicalPayloadFromCtx]);

  // ─── 2.1. Handler Edit Khusus Administrator ──────────────────────────────────
  const handleAdminStartEdit = useCallback(() => {
    if (!isAdmin) return;
    setAdminEditMode(true);
    setMessage({
      type: 'info',
      text: 'Mode Edit Admin Aktif: Anda dapat mengoreksi isian formulir ini.',
    });
  }, [isAdmin]);

  const handleAdminCancelEdit = useCallback(() => {
    setAdminEditMode(false);
    if (initialData) {
      if (initialData.form_data?.meta) {
        setMeta(prev => ({ ...prev, ...initialData.form_data.meta }));
      }
      const savedItems = initialData.form_data?.items || initialData.form_data?.rows;
      if (Array.isArray(savedItems) && savedItems.length > 0) {
        setItems(savedItems);
      }
    }
    setMessage({
      type: 'info',
      text: 'Pengeditan dibatalkan. Formulir kembali ke mode Read-Only.',
    });
  }, [initialData, setMeta, setItems]);

  const handleAdminSaveEdit = useCallback(async () => {
    if (!isAdmin) return false;
    const ok = await saveToBackend('submitted');
    if (ok) {
      setAdminEditMode(false);
      setMessage({
        type: 'success',
        text: 'Perubahan laporan berhasil disimpan oleh Admin',
      });
    }
    return ok;
  }, [isAdmin, saveToBackend]);

  // ─── 3. Hydration Settle, Dirty Tracking, Debounce Auto-Save (1.2s) & Flush Unmount ───
  // Tangkap baseline snapshot setelah initialLoaded + hydration efek form turunan selesai
  useEffect(() => {
    if (!initialLoaded) return;
    isHydratingRef.current = true;
    if (hydrateTimerRef.current) clearTimeout(hydrateTimerRef.current);

    hydrateTimerRef.current = setTimeout(() => {
      initialSnapshotRef.current = buildSnapshotForDirtyCheck(latestCtxRef.current);
      isDirtyRef.current = false;
      setIsDirty(false);
      isHydratingRef.current = false;
    }, 100);

    return () => {
      if (hydrateTimerRef.current) {
        clearTimeout(hydrateTimerRef.current);
        hydrateTimerRef.current = null;
      }
    };
  }, [initialLoaded, initialData, effectiveRigNo, effectivePeriod]);

  // Pantau perubahan nyata user -> tulis backup scoped localStorage + jalankan debounce auto-save 1.2 detik
  useEffect(() => {
    if (!initialLoaded || isHydratingRef.current) return;
    if (status === 'submitted' || (isLocked && !isAdmin)) return;
    if (isAdmin && adminEditMode && status === 'submitted') return;

    const currentSnap = buildSnapshotForDirtyCheck({ meta, items, extraPayload });
    if (!initialSnapshotRef.current) {
      initialSnapshotRef.current = currentSnap;
      isDirtyRef.current = false;
      setIsDirty(false);
      return;
    }

    if (currentSnap !== initialSnapshotRef.current) {
      isDirtyRef.current = true;
      setIsDirty(true);

      // Backup sinkron ke localStorage scoped periode agar tidak pernah hilang meski pindah mendadak
      const { payload, periodToSend, monthToSend, yearToSend } = buildCanonicalPayloadFromCtx(latestCtxRef.current, 'draft');
      if (effectiveRigNo) {
        saveLocalDraft({
          formKey: formId,
          rigNo: effectiveRigNo,
          year: yearToSend,
          month: monthToSend,
          period: periodToSend,
          recordId,
          meta: payload.meta,
          items,
          extraPayload,
          isDirty: true,
          syncedToDb: false,
        });
      }

      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && isDirtyRef.current) {
          saveToBackend('draft', { silent: true });
        }
      }, 1200);
    }
  }, [
    meta,
    items,
    extraPayload,
    initialLoaded,
    status,
    isLocked,
    isAdmin,
    adminEditMode,
    formId,
    effectiveRigNo,
    recordId,
    buildCanonicalPayloadFromCtx,
    saveToBackend,
  ]);

  // Flush draft (awaitable sebelum navigasi Kembali, atau keepalive saat unmount / pindah menu / tutup tab)
  const flushSaveDraft = useCallback(async ({ awaitNetwork = true } = {}) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    const ctx = latestCtxRef.current;
    if (!ctx.initialLoaded || isHydratingRef.current || ctx.status === 'submitted' || (ctx.isLocked && !ctx.isAdmin)) {
      if (inFlightSaveRef.current && awaitNetwork) {
        await inFlightSaveRef.current.catch(() => false);
      }
      return true;
    }

    if (awaitNetwork) {
      if (inFlightSaveRef.current) {
        await inFlightSaveRef.current.catch(() => false);
      }
      if (isDirtyRef.current) {
        return await saveToBackend('draft', { silent: true });
      }
      return true;
    }

    // Mode non-blocking (unmount / beforeunload / pindah via sidebar)
    if (!isDirtyRef.current) return true;

    const { payload, periodToSend, monthToSend, yearToSend } = buildCanonicalPayloadFromCtx(ctx, 'draft');
    if (ctx.effectiveRigNo) {
      saveLocalDraft({
        formKey: ctx.formId,
        rigNo: ctx.effectiveRigNo,
        year: yearToSend,
        month: monthToSend,
        period: periodToSend,
        recordId: ctx.recordId,
        meta: payload.meta,
        items: ctx.items,
        extraPayload: ctx.extraPayload,
        isDirty: true,
        syncedToDb: false,
      });
    }

    try {
      const bodyStr = JSON.stringify(payload);
      const reqHeaders = {
        'Content-Type': 'application/json',
        ...(ctx.authToken ? { 'Authorization': `Bearer ${ctx.authToken}` } : {})
      };
      fetch(`${API_BASE_URL}/api/inspections`, {
        method: 'POST',
        cache: 'no-store',
        keepalive: bodyStr.length < 60000,
        headers: reqHeaders,
        body: bodyStr,
      })
        .then(r => r.json().catch(() => null))
        .then(resJson => {
          if (resJson?.success && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('bms:data-updated', {
              detail: {
                id: resJson.id,
                rig_no: ctx.effectiveRigNo || payload.rig_no,
                period: periodToSend,
                form_id: ctx.formId,
                status: 'draft',
              }
            }));
          }
        })
        .catch(() => {});
    } catch {
      // Abaikan error sinkronisasi akhir jika payload tak bisa di-serialize
    }
    return true;
  }, [buildCanonicalPayloadFromCtx, saveToBackend]);

  // Paksa flush jika user mengklik Kembali atau navigasi lain memicu unmount / pagehide
  useEffect(() => {
    const onGlobalFlush = () => {
      flushSaveDraft({ awaitNetwork: false });
    };
    const onBeforeUnload = () => {
      flushSaveDraft({ awaitNetwork: false });
    };
    window.addEventListener('bms:flush-dirty-drafts', onGlobalFlush);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onBeforeUnload);
    return () => {
      window.removeEventListener('bms:flush-dirty-drafts', onGlobalFlush);
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onBeforeUnload);
      flushSaveDraft({ awaitNetwork: false });
    };
  }, [flushSaveDraft]);

  const handleBack = useCallback(async () => {
    if (isDirtyRef.current || inFlightSaveRef.current) {
      await flushSaveDraft({ awaitNetwork: true });
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('bms:flush-dirty-drafts'));
    }
    if (typeof onBack === 'function') {
      onBack();
    }
  }, [flushSaveDraft, onBack]);

  // ─── 4. Pre-submit Validation Helper (Global) ───────────────────────────────
  const validateBeforeSubmit = useCallback(() => {
    // 0. Cek Lokasi & Status Rig secara eksplisit untuk inline error visual
    const lokasiStr = String(meta.lokasi || meta.location || '').trim();
    const statusRigStr = String(meta.statusRig || meta.status_rig || '').trim();
    const isLokasiMissing = !lokasiStr;
    const isStatusRigMissing = !statusRigStr;

    if (isLokasiMissing || isStatusRigMissing) {
      setHeaderErrors({
        lokasi: isLokasiMissing,
        statusRig: isStatusRigMissing
      });
      if (typeof document !== 'undefined') {
        const headerEl = document.getElementById('header-metadata') || document.querySelector('[data-header-metadata]');
        if (headerEl) {
          headerEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    } else {
      setHeaderErrors({ lokasi: false, statusRig: false });
    }

    // 1. Validasi Ketat Data Utama & Tanda Tangan Canvas
    const strictCheck = validateInspectionFormStrict(meta);
    if (!strictCheck.isValid) {
      setMessage({
        type: 'error',
        text: strictCheck.message
      });
      return strictCheck;
    }

    // 2. Validasi Wajib Isi Catatan Kerusakan Jika Ada Item Rusak / Cacat (X / Bad)
    const remarksCheck = validateFormDamagedItemsRemarks(formType || formId, items, meta, extraPayload);
    if (!remarksCheck.isValid) {
      setMessage({
        type: 'error',
        text: remarksCheck.message
      });
      return remarksCheck;
    }

    return { isValid: true };
  }, [meta, items, formType, formId, extraPayload]);

  // ─── 5. Final Submit / Update Perubahan Admin ───────────────────────────────
  const handleFinalSubmit = useCallback(async () => {
    const check = validateBeforeSubmit();
    if (!check.isValid) {
      return false;
    }
    return await saveToBackend('submitted');
  }, [validateBeforeSubmit, saveToBackend]);

  // ─── 6. Export ──────────────────────────────────────────────────────────────
  const buildExportPayload = useCallback(() => ({
    form_id:              formId,
    formId:               formId,
    form_type:            formType,
    form_code:            formCode,
    rig_no:               effectiveRigNo || meta.rigNo || rigNo,
    period:               effectivePeriod,
    month:                effectiveMonth,
    year:                 effectiveYear,
    tanggal:              meta.tanggal || meta.inspectionDate,
    last_inspection_date: meta.lastInspectionDate || meta.lastInspection || meta.last_inspection_date || '',
    lastInspectionDate:   meta.lastInspectionDate || meta.lastInspection || meta.last_inspection_date || '',
    lokasi:               meta.lokasi || meta.location || meta.rigLocation || '',
    status_rig:           meta.statusRig || meta.status_rig || '',
    rekomendasi:          meta.rekomendasi || meta.remarks,
    hfo_name:             meta.hfoName || meta.inspectedBy || meta.wsrName,
    derrickman_name:      meta.derrickmanName || meta.userName,
    tool_pusher_name:     meta.toolPusherName || meta.acknowledgedBy,
    signatures:           meta.signatures,
    meta,
    items,
    ...extraPayload,
  }), [formId, formType, formCode, effectiveRigNo, rigNo, effectivePeriod, effectiveMonth, effectiveYear, meta, items, extraPayload]);

  const handleExportPdf   = useCallback(async () => {
    try {
      await exportToPdf(buildExportPayload());
    } catch (err) {
      console.error('Error during PDF export:', err);
    }
  }, [buildExportPayload]);

  const handleExportExcel = useCallback(async () => {
    try {
      await exportToExcel(buildExportPayload());
    } catch (err) {
      console.error('Error during Excel export:', err);
    }
  }, [buildExportPayload]);

  return {
    recordId,
    status,
    statusLaporan,
    setStatusLaporan,
    catatanAdmin,
    setCatatanAdmin,
    isSubmitted,
    isReadOnly,
    isLocked,
    isAdmin,
    adminEditMode,
    setAdminEditMode,
    isAdminEditing: adminEditMode,
    handleAdminStartEdit,
    handleAdminCancelEdit,
    handleAdminSaveEdit,
    submitting,
    savingDraft,
    isDirty,
    saveState,
    headerErrors,
    setHeaderErrors,
    message,
    setMessage,
    effectiveRigNo,
    validateBeforeSubmit,
    handleFinalSubmit,
    handleBack,
    flushSaveDraft,
    handleReviewReport: async () => false,
    handleExportPdf,
    handleExportExcel,
    buildExportPayload,
    saveDraftImmediately: async () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      return await saveToBackend(status === 'submitted' ? 'submitted' : 'draft', { manualDraft: true });
    },
    initialData,
    initialLoaded,
  };
}
