import React, { useState, useEffect, useRef } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { 
  ArrowLeft, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  AlertCircle, 
  Save, 
  Send, 
  FileDown, 
  FileSpreadsheet, 
  RotateCcw, 
  Clock, 
  ShieldCheck, 
  HardHat, 
  PenTool, 
  Check, 
  Sparkles, 
  Building2, 
  Calendar, 
  User, 
  Info, 
  FileText,
  HelpCircle,
  Hash,
  Layers,
  ChevronRight
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePeriod } from '../context/PeriodContext';
import { API_BASE_URL } from '../constants/periodConstants';
import { isLegacyForm, getLegacyFormKey } from '../constants/legacyForms';
import DigitalSignatureSection, { DEFAULT_SIGNATURE_ROLES, validateInspectionSignatures } from '../components/forms/DigitalSignatureSection';
import FormHeaderMetadata from '../components/forms/FormHeaderMetadata';
import { validateFormDamagedItemsRemarks, isStatusDamaged } from '../utils/formValidationUtils';
import FormSubmitFooter from '../components/forms/FormSubmitFooter';
import FormActionHeader from '../components/forms/FormActionHeader';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import ExcelJS from 'exceljs';
import { getLogoDataUrl, formatDateDisplay } from '../utils/exportUtils';
import { getLeafColumns, hasMultiLevelHeaders, ensureUniversalGrid } from './admin/AIFormBuilder';
import {
  saveLocalDraft,
  readLocalDraft,
  clearLocalDraft,
  safeSnapshotStringify,
} from '../utils/draftStorage';

const formatEffectiveDate = (dateStr) => {
  if (!dateStr) return '29 Desember 2025';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  } catch (e) {
    return String(dateStr);
  }
};

export default function DynamicFormRenderer({ onBack }) {
  const { formCode } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const { user, token } = useAuth();
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('bms_token') : null);
  const isAdmin = user?.role === 'admin' || user?.username === 'admin_besmindo';

  const { selectedMonth: globalMonth, selectedYear: globalYear } = usePeriod();

  // Parameter dari URL query
  const rigFromUrl = searchParams.get('rig');
  const monthFromUrl = searchParams.get('month');
  const yearFromUrl = searchParams.get('year');

  const now = new Date();
  const effectiveMonth = Number(monthFromUrl) || Number(globalMonth) || (now.getMonth() + 1);
  const effectiveYear = Number(yearFromUrl) || Number(globalYear) || now.getFullYear();
  const effectivePeriod = `${effectiveYear}-${String(effectiveMonth).padStart(2, '0')}`;
  const effectiveRig = rigFromUrl || user?.rig_name || 'BMS 01';

  // ── SAFEGUARD HYBRID RENDERING: Batasi Dynamic Renderer hanya untuk AI Form Builder ──
  // Jika formCode adalah form standar K3 (Eye Wash, APAR, dsb.), alihkan ke Legacy Dispatcher!
  useEffect(() => {
    if (isLegacyForm(formCode)) {
      const qs = searchParams.toString() ? `?${searchParams.toString()}` : '';
      navigate(`/inspeksi/legacy/${encodeURIComponent(formCode)}${qs}`, { replace: true });
    }
  }, [formCode, navigate, searchParams]);

  if (isLegacyForm(formCode)) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-slate-500">
        <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mb-2" />
        <p className="text-xs">Mengalihkan ke formulir standar K3...</p>
      </div>
    );
  }

  // ── 1. STATE FORM SCHEMA & DATA INSPEKSI ──
  const [template, setTemplate] = useState(null);
  const [loadingTemplate, setLoadingTemplate] = useState(true);
  const [templateError, setTemplateError] = useState('');

  const [items, setItems] = useState([]);

  // State inspection submission status & RBAC
  const [recordId, setRecordId] = useState(null);
  const [status, setStatus] = useState('draft'); // 'draft' | 'submitted'
  const [statusLaporan, setStatusLaporan] = useState('Draft'); // 'Draft' | 'Submitted'
  const [catatanAdmin, setCatatanAdmin] = useState('');
  const [adminEditMode, setAdminEditMode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);
  const isDirtyRef = useRef(false);
  const isHydratingRef = useRef(true);
  const hydrateTimerRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const inFlightSaveRef = useRef(null);
  const initialSnapshotRef = useRef(null);
  const latestCtxRef = useRef({});
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // RBAC Lock: Form yang sudah submitted otomatis terkunci (Read-Only) bagi karyawan biasa.
  // Hanya Admin yang dapat membuka mode edit melalui tombol "Edit Formulir".
  const isSubmitted = status === 'submitted' || statusLaporan === 'Submitted';
  const isReadOnly = isSubmitted && (!isAdmin || !adminEditMode);
  const isLocked = isReadOnly;

  // Jika pengguna adalah karyawan rig biasa (!isAdmin), saring baris yang tidak memiliki nama item agar tidak tampil baris kosong yang membingungkan
  const displayItems = React.useMemo(() => {
    if (isAdmin || adminEditMode) return items;
    const hasAnyItemName = items.some(it => String(it.col_item || it.item || it.komponen || it.name || '').trim().length > 0);
    if (!hasAnyItemName) return items;
    return items.filter(it => String(it.col_item || it.item || it.komponen || it.name || '').trim().length > 0);
  }, [items, isAdmin, adminEditMode]);

  const [meta, setMeta] = useState({
    rigNoDept: effectiveRig,
    inspectionDate: new Date().toISOString().split('T')[0],
    lastInspectionDate: '',
    lokasi: '',
    statusRig: '',
    hfoName: user?.role === 'karyawan' ? user?.name || '' : '',
    toolPusherName: '',
    rekomendasi: '',
    signatures: {}
  });

  const [headerErrors, setHeaderErrors] = useState({ lokasi: false, statusRig: false });

  const showToast = (text, type = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // ── 2. MUAT TEMPLATE FORM DINAMIS (API / LOCALSTORAGE) ──
  useEffect(() => {
    let isMounted = true;
    async function loadTemplate() {
      setLoadingTemplate(true);
      setTemplateError('');

      try {
        const decoded = decodeURIComponent(formCode || '');
        let found = null;

        // Coba fetch dari backend
        try {
          const res = await fetch(`${API_BASE_URL}/api/form-templates/${encodeURIComponent(decoded)}`);
          if (res.ok) {
            const json = await res.json();
            if (json.success && json.data) {
              found = json.data;
            }
          }
        } catch (apiErr) {
          console.warn('Gagal fetch single template via API:', apiErr.message);
        }

        // Coba cari dari daftar semua templates di API jika belum ketemu
        if (!found) {
          try {
            const listRes = await fetch(`${API_BASE_URL}/api/form-templates`);
            if (listRes.ok) {
              const listJson = await listRes.json();
              const list = listJson.data || [];
              found = list.find(t => 
                t.formCode === decoded || 
                t.id === decoded || 
                t.formName?.toLowerCase() === decoded.toLowerCase()
              );
            }
          } catch (e) {}
        }

        // Fallback ke localStorage
        if (!found) {
          try {
            const saved = localStorage.getItem('bms_master_forms_v1');
            if (saved) {
              const localList = JSON.parse(saved);
              found = localList.find(t => 
                t.formCode === decoded || 
                t.id === decoded || 
                t.formName?.toLowerCase() === decoded.toLowerCase()
              );
            }
          } catch (localErr) {
            console.warn('LocalStorage read error:', localErr);
          }
        }

        if (!isMounted) return;

        if (found) {
          const normalized = ensureUniversalGrid(found);
          setTemplate(normalized);

          // Siapkan baris item inspeksi awal sesuai layout_type (universal_grid vs weekly_matrix vs standard_list)
          if (normalized.layout_type === 'universal_grid') {
            const rawRows = Array.isArray(normalized.rows) && normalized.rows.length > 0
              ? normalized.rows
              : [];
            const initialUniversalItems = rawRows.map((r, idx) => ({
              ...r,
              id: r.id || `row_${idx + 1}`
            }));
            setItems(initialUniversalItems);
          } else if (found.layout_type === 'weekly_matrix') {
            const rawRows = Array.isArray(found.rows) && found.rows.length > 0
              ? found.rows
              : (Array.isArray(found.fields) ? found.fields : []);

            const initialMatrixItems = rawRows.map((r, idx) => ({
              id: r.id || `row_${idx + 1}`,
              name: r.name || `Komponen #${idx + 1}`,
              location: r.location || 'Area Rig / Station',
              w1: '✓',
              w2: '✓',
              w3: '-',
              w4: '-',
              condition: 'Good',
              notes: '',
              remarks: ''
            }));
            setItems(initialMatrixItems);
          } else {
            const rawFields = Array.isArray(found.fields) ? found.fields : [];
            const initialItems = rawFields.map((f, idx) => ({
              id: f.id || (idx + 1),
              name: f.name || f.label || `Pemeriksaan #${idx + 1}`,
              type: f.type || 'checklist',
              options: f.options || ['Good', 'Bad'],
              stdQty: f.stdQty ?? 1,
              unit: f.unit || 'Unit',
              required: f.required ?? true,
              condition: 'Good', // default Good
              qty: f.stdQty ?? 1,
              value: '',
              dateValue: '',
              notes: ''
            }));
            setItems(initialItems);
          }
        } else {
          setTemplateError(`Template formulir "${decoded}" tidak ditemukan.`);
        }
      } catch (err) {
        if (isMounted) setTemplateError(err.message || 'Gagal memuat struktur formulir');
      } finally {
        if (isMounted) setLoadingTemplate(false);
      }
    }

    loadTemplate();
    return () => { isMounted = false; };
  }, [formCode]);

  // ── 3. MUAT DATA INSPEKSI YANG SUDAH PERNAH DIISI (DARI MYSQL / BACKUP LOKAL) ──
  useEffect(() => {
    if (!template || !effectiveRig) return;
    let isMounted = true;
    let needsBackgroundSync = false;
    isHydratingRef.current = true;
    if (hydrateTimerRef.current) {
      clearTimeout(hydrateTimerRef.current);
      hydrateTimerRef.current = null;
    }
    initialSnapshotRef.current = null;
    isDirtyRef.current = false;
    setIsDirty(false);
    setInitialLoaded(false);
    setSaveState('idle');
    setRecordId(null);
    setStatus('draft');
    setStatusLaporan('Draft');
    setCatatanAdmin('');
    setAdminEditMode(false);

    async function loadLatestInspection() {
      try {
        const draftKeyPrimary = template.formCode || template.id || formCode;
        const url = `${API_BASE_URL}/api/inspections/latest`
          + `?rig_no=${encodeURIComponent(effectiveRig)}`
          + `&form_id=${encodeURIComponent(template.id)}`
          + `&form_code=${encodeURIComponent(template.formCode || '')}`
          + `&form_type=${encodeURIComponent(template.formCode || template.formName || '')}`
          + `&month=${effectiveMonth}`
          + `&year=${effectiveYear}`
          + `&period=${encodeURIComponent(effectivePeriod)}`;

        const headers = authToken ? { 'Authorization': `Bearer ${authToken}` } : {};
        let dbRow = null;
        try {
          const res = await fetch(url, { cache: 'no-store', headers });
          const result = await res.json();
          if (result.success && result.data) {
            dbRow = result.data;
          }
        } catch (err) {
          console.warn('Belum ada inspeksi tersimpan di server:', err.message);
        }

        const localDraft = readLocalDraft(
          draftKeyPrimary,
          effectiveRig,
          effectiveYear,
          effectiveMonth,
          template.id
        );

        let row = dbRow;
        const dbIsSubmitted = dbRow && (
          String(dbRow.status || '').toLowerCase() === 'submitted' ||
          dbRow.status_laporan === 'Submitted' ||
          dbRow.status_laporan === 'Approved'
        );

        if (dbIsSubmitted) {
          clearLocalDraft({
            formKey: draftKeyPrimary,
            formCode: template.id,
            rigNo: effectiveRig,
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
            rig_no: effectiveRig,
            period: localDraft.period || effectivePeriod,
            tanggal: localDraft.form_data?.meta?.inspectionDate || `${effectivePeriod}-01`,
            last_inspection_date: localDraft.form_data?.meta?.lastInspectionDate || '',
            lokasi: localDraft.form_data?.meta?.lokasi || '',
            status_rig: localDraft.form_data?.meta?.statusRig || '',
            form_data: localDraft.form_data,
          };
          needsBackgroundSync = true;
        }

        if (isMounted && row) {
          setRecordId(row.id || null);
          const isSub = String(row.status || '').toLowerCase() === 'submitted' || row.status_laporan === 'Submitted' || row.status_laporan === 'Approved';
          setStatus(isSub ? 'submitted' : 'draft');
          setStatusLaporan(isSub ? 'Submitted' : (row.status_laporan || 'Draft'));
          setCatatanAdmin(row.catatan_admin || '');
          setSaveState(!isSub && (row.id || localDraft) ? 'saved' : 'idle');

          const fd = row.form_data || {};
          const savedMeta = (fd.meta && typeof fd.meta === 'object') ? fd.meta : (row.meta || {});
          const savedItems = Array.isArray(fd.items) ? fd.items : (Array.isArray(fd.rows) ? fd.rows : (Array.isArray(row.items) ? row.items : []));

          setMeta(prev => ({
            ...prev,
            ...savedMeta,
            inspectionDate: savedMeta.inspectionDate || savedMeta.tanggal || row.tanggal || prev.inspectionDate || `${effectivePeriod}-01`,
            lastInspectionDate: savedMeta.lastInspectionDate || row.last_inspection_date || prev.lastInspectionDate || '',
            lokasi: savedMeta.lokasi || fd.lokasi || row.lokasi || prev.lokasi || '',
            statusRig: savedMeta.statusRig || savedMeta.status_rig || fd.status_rig || row.status_rig || prev.statusRig || '',
            rigNoDept: effectiveRig,
            hfoName: row.hfo_name || savedMeta.hfoName || prev.hfoName || '',
            toolPusherName: row.tool_pusher_name || savedMeta.toolPusherName || prev.toolPusherName || '',
            rekomendasi: row.rekomendasi || savedMeta.rekomendasi || fd.rekomendasi || prev.rekomendasi || '',
            signatures: savedMeta.signatures || fd.signatures || prev.signatures || {}
          }));

          // Sinkronkan items jika ada tersimpan
          if (Array.isArray(savedItems) && savedItems.length > 0) {
            setItems(prevItems => {
              return prevItems.map((item, idx) => {
                const match = savedItems.find(ri => ri.id === item.id || ri.name === item.name) || savedItems[idx];
                if (match) {
                  return {
                    ...item,
                    ...match,
                    location: match.location || item.location,
                    w1: match.w1 || item.w1 || '-',
                    w2: match.w2 || item.w2 || '-',
                    w3: match.w3 || item.w3 || '-',
                    w4: match.w4 || item.w4 || '-',
                    condition: match.condition || match.kondisi || item.condition,
                    qty: match.qty ?? match.jumlah ?? item.qty,
                    value: match.value ?? item.value,
                    notes: match.notes ?? match.temuan ?? match.remarks ?? item.notes
                  };
                }
                return item;
              });
            });
          }
        } else if (isMounted) {
          // Pastikan tanggal default berada di periode aktif tanpa memicu dirty state
          const today = new Date();
          const maxDays = new Date(effectiveYear, effectiveMonth, 0).getDate();
          const safeDay = Math.min(today.getDate(), maxDays);
          const defaultTgl = `${effectivePeriod}-${String(safeDay).padStart(2, '0')}`;
          setMeta(prev => ({
            ...prev,
            rigNoDept: effectiveRig,
            inspectionDate: (prev.inspectionDate && String(prev.inspectionDate).startsWith(effectivePeriod))
              ? prev.inspectionDate
              : defaultTgl,
            lastInspectionDate: '',
            lokasi: '',
            statusRig: '',
            rekomendasi: '',
            signatures: {}
          }));
        }
      } finally {
        if (isMounted) {
          setInitialLoaded(true);
          hydrateTimerRef.current = setTimeout(() => {
            if (!isMounted) return;
            initialSnapshotRef.current = safeSnapshotStringify({
              items: latestCtxRef.current.items,
              meta: latestCtxRef.current.meta,
            });
            isDirtyRef.current = false;
            setIsDirty(false);
            isHydratingRef.current = false;
            if (needsBackgroundSync) {
              isDirtyRef.current = true;
              setIsDirty(true);
            }
          }, 120);
        }
      }
    }

    loadLatestInspection();
    return () => {
      isMounted = false;
      if (hydrateTimerRef.current) {
        clearTimeout(hydrateTimerRef.current);
        hydrateTimerRef.current = null;
      }
    };
  }, [template, effectiveRig, effectiveMonth, effectiveYear, effectivePeriod, authToken, isAdmin]);

  // ── 4. EVENT HANDLER INPUT ──
  const handleUniversalCellChange = (rowId, colId, value) => {
    if (isLocked && !adminEditMode) return;
    setItems(prev => prev.map(item => item.id === rowId ? { ...item, [colId]: value } : item));
  };

  const handleItemChange = (id, field, value) => {
    if (isLocked && !adminEditMode) return;
    setItems(prev => prev.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const handleMatrixCellChange = (id, weekKey, value) => {
    if (isLocked && !adminEditMode) return;
    setItems(prev => prev.map(item => {
      if (item.id === id) {
        const updated = { ...item, [weekKey]: value };
        const hasBad = updated.w1 === '✕' || updated.w2 === '✕' || updated.w3 === '✕' || updated.w4 === '✕';
        updated.condition = hasBad ? 'Bad' : 'Good';
        return updated;
      }
      return item;
    }));
  };

  const handleMetaChange = (field, value) => {
    if (isLocked && !adminEditMode) return;
    setMeta(prev => ({ ...prev, [field]: value }));
  };

  const validateBeforeSubmit = () => {
    // 1. Validasi Tanggal Pemeriksaan Terakhir (Last Inspection Date) wajib diisi sebelum submit
    const lastTgl = meta.lastInspectionDate || meta.lastInspection;
    if (!lastTgl || String(lastTgl).trim().length < 4) {
      return {
        isValid: false,
        message: 'Tanggal Pemeriksaan Terakhir (Last Inspection Date) wajib diisi sebelum formulir dapat disubmit.'
      };
    }

    // 2. Validasi Lokasi & Status Rig (Wajib Diisi di Bagian Header)
    const isLokasiMissing = !meta.lokasi || String(meta.lokasi).trim() === '';
    const isStatusRigMissing = !meta.statusRig || String(meta.statusRig).trim() === '';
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
      return {
        isValid: false,
        message: 'Mohon lengkapi field wajib (Lokasi dan Status Rig) pada bagian header sebelum mengirim formulir.'
      };
    } else {
      setHeaderErrors({ lokasi: false, statusRig: false });
    }

    if (isAdmin) return { isValid: true };
    const sigValidation = validateInspectionSignatures(meta.signatures || {}, DEFAULT_SIGNATURE_ROLES);
    if (!sigValidation.isValid) {
      return { 
        isValid: false, 
        message: sigValidation.message || 'Tanda tangan digital HFO dan Toolpusher wajib dilengkapi!' 
      };
    }

    const remarksCheck = validateFormDamagedItemsRemarks(template?.formCode || formCode, items, meta);
    if (!remarksCheck.isValid) {
      return remarksCheck;
    }

    return { isValid: true };
  };

  const buildDynamicPayloadFromCtx = (ctx, targetStatus = 'draft') => {
    const m = ctx.meta || {};
    const hfo = m.hfoName || (m.signatures?.hfo?.name) || ctx.user?.name || '';
    const tp = m.toolPusherName || (m.signatures?.toolpush?.name) || '';
    const rawTgl = typeof m.inspectionDate === 'string' ? m.inspectionDate.trim() : '';
    const hasIsoTgl = /^\d{4}-\d{2}-\d{2}/.test(rawTgl);
    const finalTanggal = hasIsoTgl ? rawTgl.slice(0, 10) : `${ctx.effectivePeriod}-01`;
    const canonicalPeriod = hasIsoTgl ? finalTanggal.slice(0, 7) : ctx.effectivePeriod;
    const [yrStr, moStr] = canonicalPeriod.split('-');
    const canonicalYear = parseInt(yrStr, 10) || ctx.effectiveYear;
    const canonicalMonth = parseInt(moStr, 10) || ctx.effectiveMonth;

    const payload = {
      id: ctx.recordId,
      form_id: ctx.template?.id || ctx.formCode,
      form_type: ctx.template?.formCode || ctx.template?.formName || ctx.formCode,
      form_code: ctx.template?.formCode || ctx.formCode,
      rig_no: ctx.effectiveRig,
      period: canonicalPeriod,
      month: canonicalMonth,
      year: canonicalYear,
      tanggal: finalTanggal,
      last_inspection_date: m.lastInspectionDate || null,
      lokasi: m.lokasi || '',
      status_rig: m.statusRig || '',
      rekomendasi: m.rekomendasi || '',
      hfo_name: hfo,
      tool_pusher_name: tp,
      status: targetStatus,
      status_laporan: targetStatus === 'submitted' ? 'Submitted' : 'Draft',
      items: ctx.items,
      meta: {
        ...m,
        period: canonicalPeriod,
        tanggal: finalTanggal,
        inspectionDate: finalTanggal,
        hfoName: hfo,
        toolPusherName: tp,
        templateInfo: {
          id: ctx.template?.id,
          formCode: ctx.template?.formCode,
          formName: ctx.template?.formName,
          category: ctx.template?.category,
          version: ctx.template?.version,
          layout_type: ctx.template?.layout_type || 'standard_list',
          matrix_config: ctx.template?.matrix_config || null
        }
      }
    };
    return { payload, canonicalPeriod, canonicalYear, canonicalMonth };
  };

  latestCtxRef.current = {
    items,
    meta,
    template,
    recordId,
    status,
    isLocked,
    adminEditMode,
    isAdmin,
    formCode,
    effectiveRig,
    effectivePeriod,
    effectiveYear,
    effectiveMonth,
    user,
    authToken,
    initialLoaded,
  };

  // ── 5. SIMPAN KE BACKEND (DRAFT / SUBMITTED) + DEBOUNCE 1.2s & UNMOUNT FLUSH ──
  // Tandai perubahan nyata user -> simpan ke localStorage scoped & jadwalkan auto-save 1.2 detik
  useEffect(() => {
    if (loadingTemplate || !template || !initialLoaded || isHydratingRef.current) return;
    if (status === 'submitted' || (isLocked && !adminEditMode && !isAdmin)) return;
    if (isAdmin && adminEditMode && status === 'submitted') return;

    const currentSnapshot = safeSnapshotStringify({ items, meta });
    if (!initialSnapshotRef.current) {
      initialSnapshotRef.current = currentSnapshot;
      isDirtyRef.current = false;
      setIsDirty(false);
      return;
    }

    if (currentSnapshot !== initialSnapshotRef.current) {
      isDirtyRef.current = true;
      setIsDirty(true);

      const { payload, canonicalPeriod, canonicalYear, canonicalMonth } = buildDynamicPayloadFromCtx(latestCtxRef.current, 'draft');
      const draftKeyPrimary = template.formCode || template.id || formCode;
      saveLocalDraft({
        formKey: draftKeyPrimary,
        rigNo: effectiveRig,
        year: canonicalYear,
        month: canonicalMonth,
        period: canonicalPeriod,
        recordId,
        meta: payload.meta,
        items,
        isDirty: true,
        syncedToDb: false,
      });

      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        if (isMountedRef.current && isDirtyRef.current) {
          handleSaveToBackend('draft', true);
        }
      }, 1200);
    }
  }, [items, meta, loadingTemplate, template, initialLoaded, status, isLocked, adminEditMode, isAdmin, effectiveRig, formCode, recordId]);

  const handleSaveToBackend = async (targetStatus = 'draft', silent = false, manualDraft = false) => {
    const ctx = latestCtxRef.current;
    if (ctx.isLocked && !ctx.adminEditMode && !ctx.isAdmin) {
      const lockMsg = 'Formulir ini sudah terkunci (read-only)';
      if (!silent) showToast(lockMsg, 'error');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('bms:save-error', { detail: { message: lockMsg } }));
      }
      return false;
    }

    // Validasi sebelum submit final
    if (targetStatus === 'submitted') {
      const check = validateBeforeSubmit();
      if (!check.isValid) {
        showToast(check.message, 'error');
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('bms:save-error', { detail: { message: check.message } }));
        }
        return false;
      }
    }

    const runSave = async () => {
      const curCtx = latestCtxRef.current;
      const { payload, canonicalPeriod, canonicalYear, canonicalMonth } = buildDynamicPayloadFromCtx(curCtx, targetStatus);
      const draftKeyPrimary = curCtx.template?.formCode || curCtx.template?.id || curCtx.formCode;

      if (targetStatus === 'submitted') {
        setSubmitting(true);
      } else {
        if (manualDraft) setSavingDraft(true);
        setSaveState('saving');
      }

      if (targetStatus === 'draft' && curCtx.effectiveRig) {
        saveLocalDraft({
          formKey: draftKeyPrimary,
          rigNo: curCtx.effectiveRig,
          year: canonicalYear,
          month: canonicalMonth,
          period: canonicalPeriod,
          recordId: curCtx.recordId,
          meta: payload.meta,
          items: curCtx.items,
          isDirty: true,
          syncedToDb: false,
        });
      }

      try {
        const headers = {
          'Content-Type': 'application/json',
          ...(curCtx.authToken ? { 'Authorization': `Bearer ${curCtx.authToken}` } : {})
        };

        const res = await fetch(`${API_BASE_URL}/api/inspections`, {
          method: 'POST',
          cache: 'no-store',
          headers,
          body: JSON.stringify(payload)
        });

        const data = await res.json().catch(() => ({}));

        if (!res.ok || !data.success || !data.id) {
          throw new Error(data.message || `HTTP ${res.status}: Gagal menyimpan laporan inspeksi`);
        }

        const verifyRes = await fetch(`${API_BASE_URL}/api/inspections/${data.id}`, {
          cache: 'no-store',
          headers: curCtx.authToken ? { 'Authorization': `Bearer ${curCtx.authToken}` } : {}
        });
        const verifyJson = await verifyRes.json().catch(() => ({}));
        if (!verifyRes.ok || !verifyJson?.success || !verifyJson?.data) {
          throw new Error(verifyJson?.message || 'Verifikasi database gagal: data inspeksi tidak ditemukan setelah disimpan.');
        }

        const savedRow = verifyJson.data;
        const savedIsSub = String(savedRow.status || '').toLowerCase() === 'submitted' || savedRow.status_laporan === 'Submitted' || savedRow.status_laporan === 'Approved';
        if (targetStatus === 'submitted' && !savedIsSub) {
          throw new Error('Server gagal memperbarui status SUBMITTED ke database.');
        }

        if (isMountedRef.current) {
          setRecordId(savedRow.id || data.id);
          setStatus(savedIsSub ? 'submitted' : 'draft');
          if (savedIsSub || targetStatus === 'submitted') {
            setStatusLaporan('Submitted');
            clearLocalDraft({
              formKey: draftKeyPrimary,
              formCode: curCtx.template?.id,
              rigNo: curCtx.effectiveRig,
              year: canonicalYear,
              month: canonicalMonth,
            });
            initialSnapshotRef.current = safeSnapshotStringify({ items: latestCtxRef.current.items, meta: latestCtxRef.current.meta });
            isDirtyRef.current = false;
            setIsDirty(false);
            if (curCtx.isAdmin && curCtx.adminEditMode) {
              setAdminEditMode(false);
              showToast('Perubahan laporan berhasil disimpan oleh Admin ke database.', 'success');
            } else {
              setAdminEditMode(false);
              showToast('Laporan inspeksi berhasil dikirim, tersimpan di MySQL, dan terdaftar di Dashboard.', 'success');
            }
          } else {
            setStatusLaporan('Draft');
            const latestSnapAfter = safeSnapshotStringify({ items: latestCtxRef.current.items, meta: latestCtxRef.current.meta });
            const sentSnap = safeSnapshotStringify({ items: curCtx.items, meta: curCtx.meta });
            const stillHasNewerEdits = latestSnapAfter !== sentSnap;
            if (!stillHasNewerEdits) {
              initialSnapshotRef.current = latestSnapAfter;
              isDirtyRef.current = false;
              setIsDirty(false);
            }
            saveLocalDraft({
              formKey: draftKeyPrimary,
              rigNo: curCtx.effectiveRig,
              year: canonicalYear,
              month: canonicalMonth,
              period: canonicalPeriod,
              recordId: savedRow.id || data.id,
              meta: payload.meta,
              items: curCtx.items,
              isDirty: stillHasNewerEdits,
              syncedToDb: !stillHasNewerEdits,
            });
            setSaveState('saved');
            if (manualDraft) {
              showToast('✓ Draft inspeksi berhasil disimpan ke database MySQL.', 'success');
            } else if (!silent) {
              showToast('Draf inspeksi berhasil disimpan.', 'success');
            }
          }
        }

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('bms:data-updated', {
            detail: {
              id: savedRow.id || data.id,
              rig_no: savedRow.rig_no || curCtx.effectiveRig,
              period: savedRow.period || canonicalPeriod,
              form_id: curCtx.template?.id || curCtx.formCode,
              status: savedRow.status || targetStatus,
              alerts_synced: data.alerts_synced ?? 0
            }
          }));
        }
        return true;
      } catch (err) {
        console.error('Error saving inspection:', err);
        const errMsg = err?.message || 'Gagal menghubungi server database MySQL';
        if (isMountedRef.current) {
          setSaveState('error');
          if (!silent || manualDraft) showToast(`Gagal menyimpan: ${errMsg}`, 'error');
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

    const chained = (inFlightSaveRef.current || Promise.resolve())
      .catch(() => {})
      .then(() => runSave());
    inFlightSaveRef.current = chained;
    return await chained;
  };

  const flushSaveDraft = async ({ awaitNetwork = true } = {}) => {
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
        return await handleSaveToBackend('draft', true);
      }
      return true;
    }

    if (!isDirtyRef.current) return true;
    const { payload, canonicalPeriod, canonicalYear, canonicalMonth } = buildDynamicPayloadFromCtx(ctx, 'draft');
    const draftKeyPrimary = ctx.template?.formCode || ctx.template?.id || ctx.formCode;
    saveLocalDraft({
      formKey: draftKeyPrimary,
      rigNo: ctx.effectiveRig,
      year: canonicalYear,
      month: canonicalMonth,
      period: canonicalPeriod,
      recordId: ctx.recordId,
      meta: payload.meta,
      items: ctx.items,
      isDirty: true,
      syncedToDb: false,
    });
    try {
      const bodyStr = JSON.stringify(payload);
      const headers = {
        'Content-Type': 'application/json',
        ...(ctx.authToken ? { 'Authorization': `Bearer ${ctx.authToken}` } : {})
      };
      fetch(`${API_BASE_URL}/api/inspections`, {
        method: 'POST',
        cache: 'no-store',
        keepalive: bodyStr.length < 60000,
        headers,
        body: bodyStr,
      })
        .then(r => r.json().catch(() => null))
        .then(resJson => {
          if (resJson?.success && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('bms:data-updated', {
              detail: {
                id: resJson.id,
                rig_no: ctx.effectiveRig,
                period: canonicalPeriod,
                form_id: ctx.template?.id || ctx.formCode,
                status: 'draft',
              }
            }));
          }
        })
        .catch(() => {});
    } catch {}
    return true;
  };

  useEffect(() => {
    const onFlush = () => flushSaveDraft({ awaitNetwork: false });
    window.addEventListener('bms:flush-dirty-drafts', onFlush);
    window.addEventListener('beforeunload', onFlush);
    window.addEventListener('pagehide', onFlush);
    return () => {
      window.removeEventListener('bms:flush-dirty-drafts', onFlush);
      window.removeEventListener('beforeunload', onFlush);
      window.removeEventListener('pagehide', onFlush);
      flushSaveDraft({ awaitNetwork: false });
    };
  }, []);

  const handleBackWithDraftSave = async () => {
    if (isDirtyRef.current || inFlightSaveRef.current) {
      await flushSaveDraft({ awaitNetwork: true });
    }
    if (typeof onBack === 'function') {
      onBack();
    } else {
      navigate('/dashboard');
    }
  };

  const handleManualSaveDraft = async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    return await handleSaveToBackend('draft', false, true);
  };

  // ── 6. EXPORT DOKUMEN (PDF ISO MONOKROM & EXCEL .XLSX) ──
  const handleExportPdf = async () => {
    try {
      const isMultiOrWide = template?.layout_type === 'universal_grid' && getLeafColumns(template.columns).length > 7;
      const doc = new jsPDF({
        orientation: isMultiOrWide ? 'landscape' : 'portrait',
        unit: 'mm',
        format: 'a4'
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const margin = 10;
      const contentWidth = pageWidth - (margin * 2);
      const logoDataUrl = await getLogoDataUrl();

      // ── KOP SURAT MONOKROM ISO (BORDER #000000, RADIUS 0) ──
      const headerY = margin;
      const headerHeight = 20;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.setFillColor(255, 255, 255);
      doc.rect(margin, headerY, contentWidth, headerHeight, 'FD');

      const col1Width = 54;
      const col3Width = 64;
      const col2X = margin + col1Width;
      const col2Width = contentWidth - col1Width - col3Width;
      const col3X = col2X + col2Width;

      doc.line(col2X, headerY, col2X, headerY + headerHeight);
      doc.line(col3X, headerY, col3X, headerY + headerHeight);

      if (logoDataUrl) {
        try {
          doc.addImage(logoDataUrl, 'PNG', margin + 2.5, headerY + 2.5, 49, 15);
        } catch {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9);
          doc.setTextColor(0, 0, 0);
          doc.text('PT. BESMINDO MATERI SEWATAMA', margin + 3, headerY + 11);
        }
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(0, 0, 0);
        doc.text('PT. BESMINDO MATERI SEWATAMA', margin + 3, headerY + 11);
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(0, 0, 0);
      doc.text((template?.formName || template?.formTitle || 'FORMULIR INSPEKSI RIG').toUpperCase(), col2X + (col2Width / 2), headerY + 8.5, { align: 'center', maxWidth: col2Width - 4 });

      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.2);
      doc.setTextColor(40, 40, 40);
      doc.text(template?.category || 'Lembar Pemeriksaan Keselamatan Operasional Rig (K3)', col2X + (col2Width / 2), headerY + 14.5, { align: 'center', maxWidth: col2Width - 4 });

      const rowH = headerHeight / 3;
      doc.line(col3X, headerY + rowH, margin + contentWidth, headerY + rowH);
      doc.line(col3X, headerY + (rowH * 2), margin + contentWidth, headerY + (rowH * 2));
      doc.setFontSize(6.8);
      doc.setTextColor(0, 0, 0);

      doc.setFont('helvetica', 'normal');
      doc.text('No. Formulir', col3X + 2.2, headerY + 4.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`:  ${template?.formCode || '-'}`, col3X + 21, headerY + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.text('Revisi', col3X + 2.2, headerY + rowH + 4.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`:  ${template?.version || '01'}`, col3X + 21, headerY + rowH + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.text('Tanggal Efektif', col3X + 2.2, headerY + (rowH * 2) + 4.5);
      doc.setFont('helvetica', 'bold');
      doc.text(`:  ${formatEffectiveDate(template?.effectiveDate || template?.createdAt)}`, col3X + 21, headerY + (rowH * 2) + 4.5);

      // ── GRID METADATA 5 FIELD WAJIB: 2 BARIS x 3 KOLOM MONOKROM (#000000, RADIUS 0) ──
      const subMetaY = headerY + headerHeight;
      const metaRowH = 6.5;
      const subMetaHeight = metaRowH * 2;
      const metaColW = contentWidth / 3;

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.rect(margin, subMetaY, contentWidth, subMetaHeight, 'FD');
      doc.line(margin, subMetaY + metaRowH, margin + contentWidth, subMetaY + metaRowH);
      doc.line(margin + metaColW, subMetaY, margin + metaColW, subMetaY + subMetaHeight);
      doc.line(margin + (metaColW * 2), subMetaY, margin + (metaColW * 2), subMetaY + subMetaHeight);

      doc.setFontSize(isMultiOrWide ? 7.2 : 6.4);
      doc.setTextColor(0, 0, 0);

      const drawMetaCell = (cIdx, rIdx, label, value) => {
        const cx = margin + (cIdx * metaColW);
        const cy = subMetaY + (rIdx * metaRowH) + 4.3;
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(0, 0, 0);
        doc.text(label, cx + 2.2, cy);
        const colonX = cx + 2.2 + doc.getTextWidth(label) + 1.2;
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(0, 0, 0);
        doc.text(`: ${value || '-'}`, colonX, cy, { maxWidth: Math.max(metaColW - (colonX - cx) - 2, 12) });
      };

      const formattedDate = meta.inspectionDate ? formatDateDisplay(meta.inspectionDate) : '-';
      const formattedLastDate = meta.lastInspectionDate ? formatDateDisplay(meta.lastInspectionDate) : '-';
      const cleanLokasi = String(meta.lokasi || '').trim() || '-';
      const cleanStatusRig = String(meta.statusRig || '').trim() || '-';

      drawMetaCell(0, 0, 'Rig', effectiveRig || '-');
      drawMetaCell(1, 0, 'Tanggal Pemeriksaan', formattedDate);
      drawMetaCell(2, 0, 'Tanggal Pemeriksaan Terakhir', formattedLastDate);
      drawMetaCell(0, 1, 'Lokasi', cleanLokasi);
      drawMetaCell(1, 1, 'Status Rig', cleanStatusRig);

      // Tabel Inspeksi (Mendukung Format Universal Grid, Weekly Matrix & Standard List)
      let tableData;
      let headRow;
      let colStyles;

      if (template?.layout_type === 'universal_grid') {
        const isMulti = hasMultiLevelHeaders(template.columns);
        const leafCols = getLeafColumns(template.columns);

        if (isMulti) {
          const row1 = template.columns.map(col => {
            if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
              return { content: col.label, colSpan: col.subColumns.length, styles: { halign: 'center', fillColor: [240, 240, 240], textColor: [0, 0, 0] } };
            }
            return { content: col.label, rowSpan: 2, styles: { valign: 'middle', halign: 'center', fillColor: [240, 240, 240], textColor: [0, 0, 0] } };
          });

          const row2 = [];
          template.columns.forEach(col => {
            if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
              col.subColumns.forEach(sub => {
                row2.push({ content: sub.label, styles: { halign: 'center', fillColor: [248, 248, 248], textColor: [0, 0, 0] } });
              });
            }
          });

          headRow = [row1, row2];
        } else {
          headRow = [template.columns.map(col => ({ content: col.label, styles: { halign: 'center', fillColor: [240, 240, 240], textColor: [0, 0, 0] } }))];
        }

        tableData = items.map((it, idx) => {
          return leafCols.map((col, cIdx) => {
            if (cIdx === 0 && (col.id === 'col_no' || col.label.toLowerCase() === 'no')) {
              return String(idx + 1);
            }
            return it[col.id] !== undefined ? String(it[col.id]) : '-';
          });
        });
      } else if (template?.layout_type === 'weekly_matrix') {
        headRow = [['No', 'Komponen Pemeriksaan', 'Penempatan / Lokasi', 'M-I', 'M-II', 'M-III', 'M-IV', 'Catatan / Temuan Defek']];
        tableData = items.map((it, idx) => [
          idx + 1,
          it.name,
          it.location || '-',
          it.w1 || '-',
          it.w2 || '-',
          it.w3 || '-',
          it.w4 || '-',
          it.notes || '-'
        ]);
        colStyles = {
          0: { cellWidth: 8, halign: 'center' },
          1: { cellWidth: 50 },
          2: { cellWidth: 34 },
          3: { cellWidth: 15, halign: 'center' },
          4: { cellWidth: 15, halign: 'center' },
          5: { cellWidth: 15, halign: 'center' },
          6: { cellWidth: 15, halign: 'center' },
          7: { cellWidth: 38 }
        };
      } else {
        headRow = [['No', 'Item Pemeriksaan', 'Standar', 'Hasil Aktual', 'Temuan / Catatan Defek']];
        tableData = items.map((it, idx) => [
          idx + 1,
          it.name,
          it.type === 'checklist' ? 'Checklist Kelayakan' : `${it.stdQty || 1} ${it.unit || ''}`,
          it.type === 'checklist' ? (it.condition === 'Good' ? '✓ BAIK' : '✕ RUSAK') : `${it.qty || it.value || '-'} ${it.unit || ''}`,
          it.notes || '-'
        ]);
        colStyles = {
          0: { cellWidth: 10, halign: 'center' },
          1: { cellWidth: 68 },
          2: { cellWidth: 32, halign: 'center' },
          3: { cellWidth: 30, halign: 'center' },
          4: { cellWidth: 50 }
        };
      }

      autoTable(doc, {
        startY: subMetaY + subMetaHeight + 2.5,
        margin: { left: margin, right: margin },
        head: headRow,
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0], fontSize: 7.5, fontStyle: 'bold', halign: 'center', lineColor: [0, 0, 0], lineWidth: 0.2 },
        styles: { fontSize: 7.5, cellPadding: 2, textColor: [0, 0, 0], lineColor: [0, 0, 0], lineWidth: 0.2 },
        columnStyles: colStyles
      });

      // Tanda Tangan Resmi 2 Kolom (Sesuai Standar K3 Besmindo)
      const sigBoxH = 26;
      let finalY = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 5 : 230;
      const pageHeight = doc.internal.pageSize.getHeight();
      if (finalY + sigBoxH + 4 > pageHeight - margin) {
        doc.addPage();
        finalY = margin + 4;
      }

      const halfW = contentWidth / 2;
      const leftColCenter = margin + (halfW / 2);
      const rightColCenter = margin + halfW + (halfW / 2);

      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.rect(margin, finalY, contentWidth, sigBoxH);
      doc.line(margin + halfW, finalY, margin + halfW, finalY + sigBoxH);

      // Kiri: Inspected by / Diperiksa oleh
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 0, 0);
      const leftTitle = 'Inspected by / Diperiksa oleh';
      doc.text(leftTitle, leftColCenter, finalY + 4.8, { align: 'center' });
      const leftW = doc.getTextWidth(leftTitle);
      doc.setLineWidth(0.2);
      doc.line(leftColCenter - (leftW / 2), finalY + 5.5, leftColCenter + (leftW / 2), finalY + 5.5);

      if (meta.signatures?.hfo?.image) {
        try {
          doc.addImage(meta.signatures.hfo.image, 'PNG', leftColCenter - 16, finalY + 6.5, 32, 10.5);
        } catch (e) {}
      }
      doc.setDrawColor(160, 160, 160);
      doc.line(leftColCenter - 24, finalY + 18.5, leftColCenter + 24, finalY + 18.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(0, 0, 0);
      const leftName = meta.hfoName || meta.signatures?.hfo?.name || '';
      if (leftName) {
        doc.text(leftName, leftColCenter, finalY + 21.2, { align: 'center' });
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.text('HES Field Officer', leftColCenter, finalY + 24.5, { align: 'center' });

      // Kanan: Acknowledged by / Diketahui Oleh
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(0, 0, 0);
      const rightTitle = 'Acknowledged by / Diketahui Oleh';
      doc.text(rightTitle, rightColCenter, finalY + 4.8, { align: 'center' });
      const rightW = doc.getTextWidth(rightTitle);
      doc.setLineWidth(0.2);
      doc.setDrawColor(0, 0, 0);
      doc.line(rightColCenter - (rightW / 2), finalY + 5.5, rightColCenter + (rightW / 2), finalY + 5.5);

      if (meta.signatures?.toolpush?.image) {
        try {
          doc.addImage(meta.signatures.toolpush.image, 'PNG', rightColCenter - 16, finalY + 6.5, 32, 10.5);
        } catch (e) {}
      }
      doc.setDrawColor(160, 160, 160);
      doc.line(rightColCenter - 24, finalY + 18.5, rightColCenter + 24, finalY + 18.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(0, 0, 0);
      const rightName = meta.toolPusherName || meta.signatures?.toolpush?.name || '';
      if (rightName) {
        doc.text(rightName, rightColCenter, finalY + 21.2, { align: 'center' });
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.text('Tool Pusher', rightColCenter, finalY + 24.5, { align: 'center' });

      doc.save(`${template?.formCode || 'Inspeksi'}_Rig_${effectiveRig}_${effectivePeriod}.pdf`);
      showToast('✓ Berkas PDF berhasil diunduh.', 'success');
    } catch (e) {
      console.error('PDF export error:', e);
      showToast('Gagal mencetak PDF: ' + e.message, 'error');
    }
  };

  const handleExportExcel = async () => {
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'PT. Besmindo Materi Sewatama';
      workbook.created = new Date();

      const sheetName = (template?.formCode || 'INSPEKSI').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
      const ws = workbook.addWorksheet(sheetName, { views: [{ showGridLines: true }] });

      const thinBorder = {
        top: { style: 'thin', color: { argb: 'FF282828' } },
        left: { style: 'thin', color: { argb: 'FF282828' } },
        bottom: { style: 'thin', color: { argb: 'FF282828' } },
        right: { style: 'thin', color: { argb: 'FF282828' } }
      };
      const headerFill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F0F0' } };

      const formTitle = (template?.formName || template?.formTitle || 'FORMULIR INSPEKSI RIG').toUpperCase();
      const formCategory = template?.category || 'Lembar Pemeriksaan Keselamatan Operasional Rig (K3)';
      const formDocNo = template?.formCode || '-';
      const formRev = template?.version || '01';
      const formEffDate = formatEffectiveDate(template?.effectiveDate || template?.createdAt);
      const tglPeriksa = meta.inspectionDate ? formatDateDisplay(meta.inspectionDate) : '-';
      const tglTerakhir = meta.lastInspectionDate ? formatDateDisplay(meta.lastInspectionDate) : '-';
      const lokasiVal = String(meta.lokasi || '').trim() || '-';
      const statusRigVal = String(meta.statusRig || '').trim() || '-';
      const hfoNameVal = meta.signatures?.hfo?.name || meta.hfoName || '-';
      const tpNameVal = meta.signatures?.toolpush?.name || meta.toolPusherName || '-';

      ws.addRow(['PT. BESMINDO MATERI SEWATAMA']);
      ws.addRow([formTitle]);
      ws.addRow([formCategory]);
      ws.addRow(['No. Formulir:', formDocNo, 'Revisi:', formRev, 'Tanggal Efektif:', formEffDate]);
      ws.addRow([]);
      ws.addRow(['INFORMASI INSPEKSI']);
      ws.addRow(['Rig No:', effectiveRig || '-', 'Tanggal Pemeriksaan:', tglPeriksa, 'Tanggal Pemeriksaan Terakhir:', tglTerakhir]);
      ws.addRow(['Lokasi:', lokasiVal, 'Status Rig:', statusRigVal]);
      ws.addRow(['Inspected by (HES Field Officer):', hfoNameVal, 'Acknowledged by (Tool Pusher):', tpNameVal]);
      ws.addRow([]);

      ws.getCell('A1').font = { bold: true, size: 13, color: { argb: 'FF000000' } };
      ws.getCell('A2').font = { bold: true, size: 11, color: { argb: 'FF0F172A' } };
      ws.getCell('A3').font = { italic: true, size: 9, color: { argb: 'FF475569' } };
      ws.getRow(4).font = { bold: true, size: 9, color: { argb: 'FF334155' } };
      ws.getCell('A6').font = { bold: true, size: 10, color: { argb: 'FF1E293B' } };

      let headers = [];
      let rows = [];
      if (template?.layout_type === 'universal_grid') {
        const leafCols = getLeafColumns(template.columns);
        headers = leafCols.map(c => c.parentLabel ? `${c.parentLabel} - ${c.label}` : c.label);
        rows = items.map((it, idx) =>
          leafCols.map((c, cIdx) => {
            if (cIdx === 0 && (c.id === 'col_no' || c.label.toLowerCase() === 'no')) {
              return idx + 1;
            }
            return it[c.id] !== undefined && it[c.id] !== '' ? it[c.id] : '-';
          })
        );
      } else if (template?.layout_type === 'weekly_matrix') {
        headers = ['No', 'Komponen Pemeriksaan', 'Penempatan / Lokasi', 'Minggu I', 'Minggu II', 'Minggu III', 'Minggu IV', 'Catatan Temuan'];
        rows = items.map((it, idx) => [
          idx + 1,
          it.name || '-',
          it.location || '-',
          it.w1 || '-',
          it.w2 || '-',
          it.w3 || '-',
          it.w4 || '-',
          it.notes || '-'
        ]);
      } else {
        headers = ['No', 'Komponen Pemeriksaan', 'Tipe Standar', 'Kondisi / Nilai Aktual', 'Kuantitas', 'Satuan', 'Catatan Temuan'];
        rows = items.map((it, idx) => [
          idx + 1,
          it.name || '-',
          it.type || '-',
          it.type === 'checklist' ? (it.condition || '-') : (it.value || it.qty || '-'),
          it.qty ?? '-',
          it.unit || '-',
          it.notes || '-'
        ]);
      }

      const headerRow = ws.addRow(headers);
      headerRow.height = 22;
      headerRow.eachCell(cell => {
        cell.fill = headerFill;
        cell.border = thinBorder;
        cell.font = { bold: true, size: 9.5, name: 'Arial' };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      });

      rows.forEach(r => {
        const dataRow = ws.addRow(r);
        dataRow.height = 19;
        dataRow.eachCell((cell, cIdx) => {
          cell.border = thinBorder;
          cell.font = { size: 9, name: 'Arial' };
          cell.alignment = { vertical: 'middle', horizontal: cIdx === 1 ? 'center' : 'left', wrapText: true };
        });
      });

      ws.addRow([]);
      ws.addRow(['VERIFIKASI & TANDA TANGAN DIGITAL']);
      ws.addRow(['INSPECTED BY (HES FIELD OFFICER):', hfoNameVal, 'Status:', meta.signatures?.hfo?.image ? 'Terverifikasi Digital' : 'Belum Ditandatangani', 'Tanggal:', meta.signatures?.hfo?.date || tglPeriksa]);
      ws.addRow(['ACKNOWLEDGED BY (TOOL PUSHER):', tpNameVal, 'Status:', meta.signatures?.toolpush?.image ? 'Disetujui Digital' : 'Belum Ditandatangani', 'Tanggal:', meta.signatures?.toolpush?.date || tglPeriksa]);

      ws.columns.forEach((column, idx) => {
        let maxLen = 0;
        column.eachCell({ includeEmpty: false }, (cell) => {
          const valStr = cell.value ? String(cell.value) : '';
          if (valStr.length > maxLen) maxLen = valStr.length;
        });
        column.width = idx === 0 ? 6 : Math.min(Math.max(maxLen + 4, 12), 45);
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${template?.formCode || 'Inspeksi'}_${effectiveRig}_${effectivePeriod}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => window.URL.revokeObjectURL(url), 5000);
      showToast('✓ Berkas Excel (.xlsx) berhasil diunduh.', 'success');
    } catch (e) {
      showToast('Gagal ekspor Excel: ' + e.message, 'error');
    }
  };

  // ── 7. RENDER LOADING & ERROR ──
  if (loadingTemplate) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] text-center p-8">
        <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-4" />
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Memuat Struktur Formulir...</h3>
        <p className="text-xs text-slate-500 mt-1">Mengambil skema master form & data inspeksi Rig {effectiveRig}</p>
      </div>
    );
  }

  if (templateError || !template) {
    return (
      <div className="max-w-xl mx-auto my-12 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-center">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h3 className="text-lg font-black text-slate-900 dark:text-white">Formulir Tidak Ditemukan</h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-6">
          {templateError || `Tidak dapat menemukan template formulir dengan kode "${formCode}".`}
        </p>
        <button
          onClick={onBack || (() => navigate('/dashboard'))}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-700 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Dashboard</span>
        </button>
      </div>
    );
  }

  return (
    <div className="form-sheet bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-md rounded-2xl p-3 sm:p-4 text-xs font-sans w-full max-w-none space-y-5 pb-12">
      
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 animate-bounce">
          <div className={`px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-3 text-xs font-bold ${
            toastMessage.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-800 dark:bg-rose-950 dark:border-rose-800 dark:text-rose-200'
              : 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950 dark:border-emerald-800 dark:text-emerald-200'
          }`}>
            {toastMessage.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-600" /> : <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
            <span>{toastMessage.text}</span>
          </div>
        </div>
      )}

      {/* ── HEADER BAR KONTROL & AUTO-SAVE / EXPORT (STANDAR 9 FORMULIR RESMI) ── */}
      <FormActionHeader
        onBack={handleBackWithDraftSave}
        docNo={template.formCode || formCode}
        title={template.formName || template.formTitle || 'Formulir Inspeksi Rig'}
        status={status}
        saveState={saveState}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        onStartAdminEdit={() => setAdminEditMode(true)}
        onCancelAdminEdit={() => setAdminEditMode(false)}
        onSaveAdminEdit={async () => {
          const ok = await handleSaveToBackend('submitted');
          if (ok) setAdminEditMode(false);
        }}
        onExportPdf={handleExportPdf}
        onExportExcel={handleExportExcel}
        statusLaporan={statusLaporan}
        catatanAdmin={catatanAdmin}
        submitting={submitting}
        isDirty={isDirty}
        savingDraft={savingDraft}
      />

      {/* ── KOP FORMULIR FISIK RESMI PT BESMINDO (PERSIS STANDAR 9 FORMULIR) ── */}
      <div className="border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden shadow-xs text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900">
        <div className="grid grid-cols-12 divide-x divide-y sm:divide-y-0 divide-slate-300 dark:divide-slate-700 items-center">
          {/* Logo Section */}
          <div className="col-span-12 sm:col-span-3 p-3 flex items-center justify-center bg-white dark:bg-slate-900">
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
          <div className="col-span-12 sm:col-span-6 p-3 text-center flex flex-col items-center justify-center bg-slate-50/80 dark:bg-slate-800/60">
            <h1 className="font-black text-sm sm:text-base text-slate-900 dark:text-white uppercase tracking-wide">
              {template.formName || template.formTitle || 'FORMULIR INSPEKSI RIG'}
            </h1>
            <p className="font-semibold text-xs text-slate-600 dark:text-slate-400 italic mt-0.5">
              {template.category || 'Lembar Pemeriksaan Keselamatan Operasional Rig (K3)'}
            </p>
          </div>

          {/* Meta Document Section */}
          <div className="col-span-12 sm:col-span-3 text-[10px] font-semibold divide-y divide-slate-300 dark:divide-slate-700 bg-white dark:bg-slate-900">
            <div className="flex justify-between p-2">
              <span className="text-slate-500 dark:text-slate-400">No Formulir</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">: {template.formCode || formCode}</span>
            </div>
            <div className="flex justify-between p-2">
              <span className="text-slate-500 dark:text-slate-400">No. Revisi</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">: {template.version || '00'}</span>
            </div>
            <div className="flex justify-between p-2">
              <span className="text-slate-500 dark:text-slate-400">Tanggal Efektif</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">: {formatEffectiveDate(meta.inspectionDate || template.created_at)}</span>
            </div>
            <div className="flex justify-between p-2">
              <span className="text-slate-500 dark:text-slate-400">Halaman</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">: 1 dari 1</span>
            </div>
          </div>
        </div>

        {/* METADATA INPUT FIELD SECTION (2 Kolom Simetris Sesuai Standar K3) */}
        <FormHeaderMetadata
          meta={meta}
          onMetaChange={(e) => handleMetaChange(e.target.name, e.target.value)}
          isLocked={isLocked && !adminEditMode}
          errors={headerErrors}
          className="border-t border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
        >
          {/* Baris 1: Inspection date / Tanggal */}
          <div className="flex items-center space-x-2">
            <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs flex-shrink-0">
              Inspection date / Tanggal
            </label>
            <span className="font-normal text-slate-700 dark:text-slate-300 flex-shrink-0">:</span>
            <input
              type="date"
              name="inspectionDate"
              value={meta.inspectionDate || ''}
              onChange={(e) => handleMetaChange('inspectionDate', e.target.value)}
              readOnly={isLocked && !adminEditMode}
              className="flex-1 bg-transparent border-b border-slate-800 dark:border-slate-600 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 transition-colors"
              required
            />
          </div>

          {/* Baris 2: Last Inspection Date / Tgl Terakhir */}
          <div className="flex items-center space-x-2">
            <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
              Last Inspection Date / Tgl Terakhir <span className="text-rose-500 font-bold">*</span>
            </label>
            <span className="font-normal text-slate-700 dark:text-slate-300 flex-shrink-0">:</span>
            <input
              type="date"
              name="lastInspectionDate"
              data-last-inspection
              value={meta.lastInspectionDate || ''}
              onChange={(e) => handleMetaChange('lastInspectionDate', e.target.value)}
              readOnly={isLocked && !adminEditMode}
              className="flex-1 bg-transparent border-b border-slate-800 dark:border-slate-600 rounded-none px-1 py-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600 transition-colors"
              required
            />
          </div>

          {/* Baris 3: Rig No / Unit Rig */}
          <div className="flex items-center space-x-2">
            <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 dark:text-slate-200 text-[11px] sm:text-xs flex-shrink-0">
              Rig No / Unit Rig
            </label>
            <span className="font-normal text-slate-700 dark:text-slate-300 flex-shrink-0">:</span>
            <div className="flex-1 border-b border-slate-800 dark:border-slate-600 px-1 py-0.5 text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center justify-between">
              <span>Rig {effectiveRig}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-cyan-300">ACTIVE</span>
            </div>
          </div>
        </FormHeaderMetadata>
      </div>

      {/* ── CARD TABEL CHECKLIST / PEMERIKSAAN DINAMIS ── */}
      <div className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden ${isLocked && !adminEditMode ? 'pointer-events-none select-text' : ''}`}>
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h2 className="font-extrabold text-xs sm:text-sm uppercase tracking-wide text-slate-900 dark:text-white">
              {template.layout_type === 'universal_grid'
                ? `Item Pemeriksaan Universal Grid (${items.length} Baris)`
                : template.layout_type === 'weekly_matrix'
                ? `Item Pemeriksaan Matriks Mingguan (${items.length} Komponen)`
                : `Item Pemeriksaan Lapangan (${items.length} Komponen)`}
            </h2>
          </div>
          {template.layout_type === 'universal_grid' ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
              Universal Grid Table
            </span>
          ) : template.layout_type === 'weekly_matrix' ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-cyan-400 border border-blue-200 dark:border-blue-900">
              Matriks Mingguan (Minggu I - IV)
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              Form Hasil Ekstrak AI Dynamic Builder
            </span>
          )}
        </div>

        {/* Tabel Konten Responsif: Universal Grid vs Weekly Matrix vs Checklist Standar */}
        {template.layout_type === 'universal_grid' ? (
          <div className="overflow-x-auto pointer-events-auto table-scrollbar">
            <table className="w-full table-fixed text-left border-collapse text-xs">
              <thead>
                {hasMultiLevelHeaders(template.columns) ? (
                  <>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                      {template.columns.map((col, cIdx) => {
                        if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                          return (
                            <th
                              key={col.id || cIdx}
                              colSpan={col.subColumns.length}
                              className="py-2 px-1 text-center border-l border-r border-slate-200 dark:border-slate-700 bg-slate-200/60 dark:bg-slate-800/80 uppercase whitespace-normal break-words leading-tight"
                            >
                              {col.label}
                            </th>
                          );
                        }
                        const isNo = col.id === 'col_no' || col.label?.toLowerCase().trim() === 'no';
                        const colWidthClass = isNo
                          ? 'w-10 text-center'
                          : col.type === 'checklist'
                          ? 'w-14 text-center'
                          : col.type === 'number'
                          ? 'w-16 text-center'
                          : col.type === 'date'
                          ? 'w-[104px]'
                          : '';
                        return (
                          <th
                            key={col.id || cIdx}
                            rowSpan={2}
                            className={`py-2 px-1.5 align-middle font-bold whitespace-normal break-words leading-tight ${colWidthClass}`}
                          >
                            {col.label}
                          </th>
                        );
                      })}
                    </tr>
                    <tr className="bg-slate-50 dark:bg-slate-800/90 text-[10px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                      {template.columns.map(col => {
                        if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                          return col.subColumns.map((sub, sIdx) => {
                            const subWidthClass =
                              sub.type === 'checklist'
                                ? 'w-14'
                                : sub.type === 'number'
                                ? 'w-16'
                                : sub.type === 'date'
                                ? 'w-[104px]'
                                : '';
                            return (
                              <th
                                key={sub.id || sIdx}
                                className={`py-1.5 px-1 text-center border-l border-r border-slate-200 dark:border-slate-700 uppercase tracking-tight whitespace-normal break-words leading-tight ${subWidthClass}`}
                              >
                                {sub.label}
                              </th>
                            );
                          });
                        }
                        return null;
                      })}
                    </tr>
                  </>
                ) : (
                  <tr className="bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                    {template.columns.map((col, cIdx) => {
                      const isNo = col.id === 'col_no' || col.label?.toLowerCase().trim() === 'no';
                      const colWidthClass = isNo
                        ? 'w-10 text-center'
                        : col.type === 'checklist'
                        ? 'w-14 text-center'
                        : col.type === 'number'
                        ? 'w-16 text-center'
                        : col.type === 'date'
                        ? 'w-[104px]'
                        : '';
                      return (
                        <th
                          key={col.id || cIdx}
                          className={`py-2 px-1.5 font-bold whitespace-normal break-words leading-tight ${colWidthClass}`}
                        >
                          {col.label}
                        </th>
                      );
                    })}
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {displayItems.map((item, rIdx) => {
                  const leafCols = getLeafColumns(template.columns);
                  const hasDefect = leafCols.some(c => {
                    const val = item[c.id];
                    return val === 'Bad' || val === 'Rusak' || val === 'Fail' || val === '✕' || val === 'X';
                  });

                  return (
                    <tr
                      key={item.id || rIdx}
                      className={`transition-colors ${
                        hasDefect
                          ? 'bg-rose-50/40 dark:bg-rose-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {leafCols.map((col, cIdx) => {
                        const cellVal = item[col.id] !== undefined ? item[col.id] : '';

                        // 1. Kolom NO
                        if (cIdx === 0 && (col.id === 'col_no' || col.label.toLowerCase().startsWith('no'))) {
                          return (
                            <td key={col.id} className="py-2.5 px-3 text-center font-mono font-bold text-slate-400">
                              {rIdx + 1}
                            </td>
                          );
                        }

                        // 2. Kolom Item Pemeriksaan / Komponen (TIDAK BISA DIEDIT KARYAWAN RIG)
                        const lowerColLabel = String(col.label || '').toLowerCase();
                        const isItemCol = col.id === 'col_item' || 
                          col.id === 'item' || 
                          col.id === 'komponen' || 
                          col.id === 'component' || 
                          lowerColLabel.includes('item') || 
                          lowerColLabel.includes('komponen') ||
                          lowerColLabel.includes('daftar isi') ||
                          lowerColLabel.includes('uraian') ||
                          lowerColLabel.includes('jenis obat');

                        if (isItemCol) {
                          if (isAdmin && adminEditMode) {
                            return (
                              <td key={col.id} className="py-2 px-1.5">
                                <input
                                  type="text"
                                  value={cellVal || ''}
                                  onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                                  placeholder={`Isi ${col.label}...`}
                                  className="w-full min-w-0 px-1.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100"
                                />
                              </td>
                            );
                          }

                          // Karyawan Rig / User biasa: Hanya teks tebal statis (non-editable)
                          return (
                            <td key={col.id} className="py-2 px-1.5 break-words">
                              <div className="font-bold text-xs text-slate-900 dark:text-white py-0.5 leading-snug">
                                {cellVal || '-'}
                              </div>
                            </td>
                          );
                        }

                        // 3. Kolom Checklist
                        if (col.type === 'checklist') {
                          const isOk = cellVal === 'Baik' || cellVal === 'Pass' || cellVal === 'Good' || cellVal === '✓' || cellVal === '√';
                          const isBad = cellVal === 'Rusak' || cellVal === 'Fail' || cellVal === 'Bad' || cellVal === '✕' || cellVal === 'X';
                          const isNa = cellVal === 'N/A' || cellVal === 'NA';

                          return (
                            <td key={col.id} className="py-1.5 px-1 text-center">
                              <select
                                value={cellVal || '-'}
                                onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                                className={`w-full min-w-0 appearance-none py-1 px-0.5 rounded-lg text-[11px] font-bold text-center border cursor-pointer transition focus:ring-2 focus:ring-blue-500 ${
                                  isOk
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800'
                                    : isBad
                                    ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-800'
                                    : isNa
                                    ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                                    : 'bg-slate-50 dark:bg-slate-900 text-slate-500 border-slate-300 dark:border-slate-700'
                                }`}
                              >
                                <option value="-">-</option>
                                <option value="✓">✓</option>
                                <option value="✕">✕</option>
                                <option value="N/A">N/A</option>
                              </select>
                            </td>
                          );
                        }

                        // 4. Kolom Number
                        if (col.type === 'number') {
                          return (
                            <td key={col.id} className="py-2 px-1">
                              <input
                                type="number"
                                readOnly={isLocked && !adminEditMode}
                                value={cellVal ?? ''}
                                onChange={(e) => handleUniversalCellChange(item.id, col.id, Number(e.target.value))}
                                className="w-full min-w-0 px-1.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold text-center"
                              />
                            </td>
                          );
                        }

                        // 5. Kolom Date
                        if (col.type === 'date') {
                          return (
                            <td key={col.id} className="py-2 px-1">
                              <input
                                type="date"
                                readOnly={isLocked && !adminEditMode}
                                value={cellVal || ''}
                                onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                                className="w-full min-w-0 px-1 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-[10px]"
                              />
                            </td>
                          );
                        }

                        // 6. Kolom Text Lainnya (Catatan, Temuan, Lokasi, Spesifikasi, dll.)
                        return (
                          <td key={col.id} className="py-2 px-1.5">
                            <input
                              type="text"
                              readOnly={isLocked && !adminEditMode}
                              value={cellVal || ''}
                              onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                              placeholder={`Isi ${col.label}...`}
                              className="w-full min-w-0 px-1.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : template.layout_type === 'weekly_matrix' ? (
          /* ── TABEL MATRIKS MINGGUAN (WEEKLY MATRIX) ── */
          <div className="overflow-x-auto pointer-events-auto table-scrollbar">
            <table className="w-full table-fixed text-left border-collapse text-xs">
              <colgroup>
                <col style={{ width: '36px' }} />
                <col style={{ width: '22%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '64px' }} />
                <col style={{ width: '64px' }} />
                <col style={{ width: '64px' }} />
                <col style={{ width: '64px' }} />
                <col />
              </colgroup>
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300 font-bold">
                  <th className="py-2.5 px-1 text-center">No</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Komponen Pemeriksaan</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Penempatan / Lokasi</th>
                  <th className="py-2.5 px-1 text-center whitespace-normal break-words leading-tight">Minggu I</th>
                  <th className="py-2.5 px-1 text-center whitespace-normal break-words leading-tight">Minggu II</th>
                  <th className="py-2.5 px-1 text-center whitespace-normal break-words leading-tight">Minggu III</th>
                  <th className="py-2.5 px-1 text-center whitespace-normal break-words leading-tight">Minggu IV</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Catatan / Temuan Lapangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {items.map((item, index) => {
                  const hasDefect = item.condition === 'Bad' || item.w1 === '✕' || item.w2 === '✕' || item.w3 === '✕' || item.w4 === '✕';

                  const renderMatrixCell = (weekKey, weekVal) => {
                    const current = weekVal || '-';
                    const isOk = current === '✓' || current === 'Good' || current === 'Baik';
                    const isBad = current === '✕' || current === 'Bad' || current === 'Rusak';
                    const isNa = current === 'N/A' || current === 'NA';

                    return (
                      <select
                        value={current}
                        onChange={(e) => handleMatrixCellChange(item.id, weekKey, e.target.value)}
                        className={`w-full min-w-0 appearance-none py-1 px-1 rounded-lg text-[11px] font-bold text-center border cursor-pointer transition focus:ring-2 focus:ring-blue-500 ${
                          isOk
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border-emerald-300 dark:border-emerald-800'
                            : isBad
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 border-rose-300 dark:border-rose-800'
                            : isNa
                            ? 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                            : 'bg-slate-50 dark:bg-slate-900 text-slate-500 border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        <option value="-">-</option>
                        <option value="✓">✓</option>
                        <option value="✕">✕</option>
                        <option value="N/A">N/A</option>
                      </select>
                    );
                  };

                  return (
                    <tr
                      key={item.id || index}
                      className={`transition-colors ${
                        hasDefect
                          ? 'bg-rose-50/40 dark:bg-rose-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2.5 px-1 text-center font-bold text-slate-400">
                        {index + 1}
                      </td>
                      <td className="py-2.5 px-2 break-words">
                        <div className="font-bold text-slate-900 dark:text-white text-xs leading-snug">
                          {item.name}
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">
                          Evaluasi Mingguan K3
                        </span>
                      </td>
                      <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300 font-medium break-words">
                        {item.location || 'Area Rig'}
                      </td>
                      <td className="py-2 px-1 text-center">
                        {renderMatrixCell('w1', item.w1)}
                      </td>
                      <td className="py-2 px-1 text-center">
                        {renderMatrixCell('w2', item.w2)}
                      </td>
                      <td className="py-2 px-1 text-center">
                        {renderMatrixCell('w3', item.w3)}
                      </td>
                      <td className="py-2 px-1 text-center">
                        {renderMatrixCell('w4', item.w4)}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          readOnly={isLocked && !adminEditMode}
                          placeholder={hasDefect ? 'Wajib isi catatan kerusakan...' : 'Keterangan tambahan...'}
                          value={item.notes || ''}
                          onChange={(e) => handleItemChange(item.id, 'notes', e.target.value)}
                          className={`w-full min-w-0 px-2 py-1.5 rounded-xl border text-xs focus:ring-2 focus:ring-blue-500 ${
                            hasDefect && !item.notes?.trim()
                              ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 placeholder-rose-400'
                              : hasDefect
                              ? 'border-rose-400 bg-rose-50/30 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                          }`}
                        />
                        {hasDefect && !item.notes?.trim() && (
                          <span className="text-[9px] font-bold text-rose-600 dark:text-rose-400 block mt-1">
                            * Wajib isi catatan kerusakan
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          /* ── TABEL CHECKLIST 1D STANDAR ── */
          <div className="overflow-x-auto pointer-events-auto table-scrollbar">
            <table className="w-full table-fixed text-left border-collapse text-xs">
              <colgroup>
                <col style={{ width: '40px' }} />
                <col style={{ width: '25%' }} />
                <col style={{ width: '14%' }} />
                <col style={{ width: '23%' }} />
                <col />
              </colgroup>
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[10px] uppercase tracking-wider text-slate-600 dark:text-slate-300 font-bold">
                  <th className="py-2.5 px-1 text-center">No</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Komponen / Parameter Uji</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Standar Qty / Batas</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Status / Hasil Aktual</th>
                  <th className="py-2.5 px-2 whitespace-normal break-words leading-tight">Catatan / Temuan Lapangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {items.map((item, index) => {
                  const isBad = item.condition === 'Bad' || item.condition === 'Rusak';

                  return (
                    <tr 
                      key={item.id || index}
                      className={`transition-colors ${
                        isBad 
                          ? 'bg-rose-50/40 dark:bg-rose-950/20' 
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* No */}
                      <td className="py-2.5 px-1 text-center font-bold text-slate-400">
                        {index + 1}
                      </td>

                      {/* Nama Komponen */}
                      <td className="py-2.5 px-2 break-words">
                        <div className="font-bold text-slate-900 dark:text-white text-xs leading-snug">
                          {item.name}
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 uppercase">
                          Tipe: {item.type}
                        </span>
                      </td>

                      {/* Standar Qty */}
                      <td className="py-2.5 px-2 break-words">
                        {item.type === 'number' ? (
                          <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                            {item.stdQty ?? 1} {item.unit || 'Unit'}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">
                            Standar K3 / Visual
                          </span>
                        )}
                      </td>

                      {/* Input Aktual (Berdasarkan Tipe Data) */}
                      <td className="py-2.5 px-2">
                        {item.type === 'checklist' ? (
                          <div className="flex flex-wrap items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleItemChange(item.id, 'condition', 'Good')}
                              className={`px-2 py-1 rounded-xl font-bold text-[11px] flex items-center gap-1 transition ${
                                item.condition === 'Good'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Baik</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleItemChange(item.id, 'condition', 'Bad')}
                              className={`px-2 py-1 rounded-xl font-bold text-[11px] flex items-center gap-1 transition ${
                                isBad
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rusak</span>
                            </button>
                          </div>
                        ) : item.type === 'number' ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              readOnly={isLocked && !adminEditMode}
                              value={item.qty ?? ''}
                              onChange={(e) => handleItemChange(item.id, 'qty', e.target.value)}
                              placeholder={String(item.stdQty || 1)}
                              className="w-full max-w-[76px] min-w-0 px-2 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-slate-100"
                            />
                            <span className="font-bold text-[11px] text-slate-500 shrink-0">
                              {item.unit || 'Unit'}
                            </span>
                          </div>
                        ) : (
                          <input
                            type="text"
                            readOnly={isLocked && !adminEditMode}
                            value={item.value || ''}
                            onChange={(e) => handleItemChange(item.id, 'value', e.target.value)}
                            placeholder="Hasil pengamatan..."
                            className="w-full min-w-0 px-2 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          />
                        )}
                      </td>

                      {/* Catatan Temuan */}
                      <td className="py-2.5 px-2">
                        <input
                          type="text"
                          readOnly={isLocked && !adminEditMode}
                          value={item.notes || ''}
                          onChange={(e) => handleItemChange(item.id, 'notes', e.target.value)}
                          placeholder={isBad ? 'Wajib isi catatan kerusakan...' : 'Keterangan tambahan (opsional)...'}
                          className={`w-full min-w-0 px-2 py-1.5 rounded-xl border text-xs ${
                            isBad && !item.notes?.trim()
                              ? 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 placeholder-rose-400'
                              : isBad
                              ? 'border-rose-400 bg-rose-50/30 dark:bg-rose-950/20 text-rose-900 dark:text-rose-200'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                          }`}
                        />
                        {isBad && !item.notes?.trim() && (
                          <span className="text-[9px] font-bold text-rose-600 dark:text-rose-400 block mt-1">
                            * Wajib isi catatan kerusakan
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── CARD REKOMENDASI & CATATAN KHUSUS PENGAWAS ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-2">
        <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Catatan & Tindak Lanjut Perbaikan (Rekomendasi HSE)
        </label>
        <textarea
          rows={3}
          readOnly={isLocked && !adminEditMode}
          value={meta.rekomendasi || ''}
          onChange={(e) => handleMetaChange('rekomendasi', e.target.value)}
          placeholder="Tuliskan tindakan pencegahan, kebutuhan sparepart, atau instruksi keselamatan kerja untuk seluruh kru rig..."
          className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* ── CARD TANDA TANGAN DIGITAL RESMI ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs">
        <DigitalSignatureSection
          signatures={meta.signatures || {}}
          onSignatureChange={(roleKey, sigData) => {
            setMeta(prev => ({
              ...prev,
              signatures: {
                ...(prev.signatures || {}),
                [roleKey]: sigData
              },
              ...(roleKey === 'hfo' ? { hfoName: sigData?.name || prev.hfoName } : {}),
              ...(roleKey === 'toolpush' ? { toolPusherName: sigData?.name || prev.toolPusherName } : {})
            }));
          }}
          isLocked={isLocked && !adminEditMode}
          isAdmin={isAdmin}
          adminEditMode={adminEditMode}
          defaultSignerNames={{
            hfo: meta.hfoName || user?.name || '',
            toolpush: meta.toolPusherName || ''
          }}
          roles={DEFAULT_SIGNATURE_ROLES}
          instructionText="Dokumen inspeksi wajib ditandatangani oleh Pengawas HES Field Officer (HFO) dan Pimpinan Rig (Toolpusher)."
        />
      </div>

      {/* ── FOOTER SUBMISI, APPROVAL & EKSPOR DOKUMEN RESMI (PERSIS FORM STANDAR) ── */}
      <FormSubmitFooter
        onBack={handleBackWithDraftSave}
        onSubmitFinal={() => handleSaveToBackend('submitted')}
        onSaveDraft={handleManualSaveDraft}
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
        onExportPdf={handleExportPdf}
        onExportExcel={handleExportExcel}
        saveState={saveState}
        recordId={recordId}
        reportId={recordId}
      />

    </div>
  );
}
