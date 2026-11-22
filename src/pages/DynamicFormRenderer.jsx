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
import { validateFormDamagedItemsRemarks, isStatusDamaged } from '../utils/formValidationUtils';
import FormSubmitFooter from '../components/forms/FormSubmitFooter';
import FormActionHeader from '../components/forms/FormActionHeader';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getLeafColumns, hasMultiLevelHeaders, ensureUniversalGrid } from './admin/AIFormBuilder';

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
  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [toastMessage, setToastMessage] = useState(null);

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
    statusRig: 'Operasi Normal',
    hfoName: user?.role === 'karyawan' ? user?.name || '' : '',
    toolPusherName: '',
    rekomendasi: '',
    signatures: {}
  });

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

  // ── 3. MUAT DATA INSPEKSI YANG SUDAH PERNAH DIISI (JIKA ADA) ──
  useEffect(() => {
    if (!template || !effectiveRig) return;
    let isMounted = true;

    async function loadLatestInspection() {
      try {
        const url = `${API_BASE_URL}/api/inspections/latest`
          + `?rig_no=${encodeURIComponent(effectiveRig)}`
          + `&form_id=${encodeURIComponent(template.id)}`
          + `&form_code=${encodeURIComponent(template.formCode || '')}`
          + `&form_type=${encodeURIComponent(template.formCode || template.formName || '')}`
          + `&month=${effectiveMonth}`
          + `&year=${effectiveYear}`
          + `&period=${encodeURIComponent(effectivePeriod)}`;

        const headers = authToken ? { 'Authorization': `Bearer ${authToken}` } : {};
        const res = await fetch(url, { headers });
        const result = await res.json();

        if (isMounted && result.success && result.data) {
          const row = result.data;
          setRecordId(row.id);
          const isSub = row.status === 'submitted';
          setStatus(row.status || 'draft');
          setStatusLaporan(row.status_laporan || (isSub ? 'Submitted' : 'Draft'));
          setCatatanAdmin(row.catatan_admin || '');

          if (row.meta && typeof row.meta === 'object') {
            setMeta(prev => ({
              ...prev,
              ...row.meta,
              lastInspectionDate: row.meta.lastInspectionDate || row.last_inspection_date || prev.lastInspectionDate || '',
              rigNoDept: effectiveRig,
              hfoName: row.hfo_name || row.meta.hfoName || prev.hfoName,
              toolPusherName: row.tool_pusher_name || row.meta.toolPusherName || prev.toolPusherName,
              rekomendasi: row.rekomendasi || row.meta.rekomendasi || prev.rekomendasi,
              signatures: row.meta.signatures || prev.signatures || {}
            }));
          }

          // Sinkronkan items jika ada tersimpan
          if (Array.isArray(row.items) && row.items.length > 0) {
            setItems(prevItems => {
              return prevItems.map((item, idx) => {
                const match = row.items.find(ri => ri.id === item.id || ri.name === item.name) || row.items[idx];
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

          // Form status telah disinkronkan ke status & statusLaporan
        }
      } catch (err) {
        console.warn('Belum ada inspeksi tersimpan sebelumnya:', err.message);
      }
    }

    loadLatestInspection();
    return () => { isMounted = false; };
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
    // Validasi Tanggal Pemeriksaan Terakhir (Last Inspection Date) wajib diisi sebelum submit
    const lastTgl = meta.lastInspectionDate || meta.lastInspection;
    if (!lastTgl || String(lastTgl).trim().length < 4) {
      return {
        isValid: false,
        message: 'Tanggal Pemeriksaan Terakhir (Last Inspection Date) wajib diisi sebelum formulir dapat disubmit.'
      };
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

  // ── 5. SIMPAN KE BACKEND (DRAFT / SUBMITTED) ──
  const isDirtyRef = useRef(false);
  const isFirstRender = useRef(true);

  // Tandai perubahan data setelah inisialisasi awal
  useEffect(() => {
    if (loadingTemplate || !template) return;
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    isDirtyRef.current = true;
  }, [items, meta, loadingTemplate, template]);

  const handleSaveToBackend = async (targetStatus = 'draft', silent = false) => {
    if (isLocked && !adminEditMode && !isAdmin) {
      if (!silent) showToast('Formulir ini sudah terkunci (read-only)', 'error');
      return false;
    }

    // Validasi sebelum submit final
    if (targetStatus === 'submitted' && !isAdmin) {
      const check = validateBeforeSubmit();
      if (!check.isValid) {
        showToast(check.message, 'error');
        return false;
      }
    }

    setSubmitting(true);
    setSaveState('saving');

    const hfo = meta.hfoName || (meta.signatures?.hfo?.name) || user?.name || '';
    const tp = meta.toolPusherName || (meta.signatures?.toolpush?.name) || '';
    const finalTanggal = meta.inspectionDate || `${effectivePeriod}-01`;

    const payload = {
      id: recordId,
      form_id: template?.id || formCode,
      form_type: template?.formCode || template?.formName || formCode,
      form_code: template?.formCode || formCode,
      rig_no: effectiveRig,
      period: effectivePeriod,
      month: effectiveMonth,
      year: effectiveYear,
      tanggal: finalTanggal,
      last_inspection_date: meta.lastInspectionDate || null,
      lokasi: meta.lokasi || '',
      status_rig: meta.statusRig || 'Operasi Normal',
      rekomendasi: meta.rekomendasi || '',
      hfo_name: hfo,
      tool_pusher_name: tp,
      status: targetStatus,
      status_laporan: targetStatus === 'submitted' ? 'Submitted' : 'Draft',
      items: items,
      meta: {
        ...meta,
        period: effectivePeriod,
        tanggal: finalTanggal,
        hfoName: hfo,
        toolPusherName: tp,
        templateInfo: {
          id: template?.id,
          formCode: template?.formCode,
          formName: template?.formName,
          category: template?.category,
          version: template?.version,
          layout_type: template?.layout_type || 'standard_list',
          matrix_config: template?.matrix_config || null
        }
      }
    };

    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
      };

      const res = await fetch(`${API_BASE_URL}/api/inspections`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Gagal menyimpan laporan inspeksi');
      }

      if (data.id) setRecordId(data.id);
      setStatus(targetStatus);
      if (targetStatus === 'submitted') {
        setStatusLaporan('Submitted');
        if (isAdmin && adminEditMode) {
          showToast('Perubahan laporan berhasil disimpan oleh Admin.', 'success');
        } else {
          showToast('Laporan inspeksi berhasil dikirim dan terdaftar di Dashboard.', 'success');
        }
      } else if (!silent) {
        showToast('Draf inspeksi berhasil disimpan.', 'success');
      }

      setSaveState('saved');
      setTimeout(() => setSaveState('idle'), 2500);
      return true;
    } catch (err) {
      console.error('Error saving inspection:', err);
      setSaveState('error');
      if (!silent) showToast(`Gagal menyimpan: ${err.message}`, 'error');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  // Auto-Save aman berkala setiap 25 detik saat ada perubahan (persis standar 9 formulir resmi)
  useEffect(() => {
    if (loadingTemplate || !template) return;
    if (isLocked && !adminEditMode && !isAdmin) return;

    const autoSaveInterval = setInterval(() => {
      if (isDirtyRef.current) {
        handleSaveToBackend(status === 'submitted' ? 'submitted' : 'draft', true).then(ok => {
          if (ok) isDirtyRef.current = false;
        });
      }
    }, 25000);

    return () => clearInterval(autoSaveInterval);
  }, [loadingTemplate, template, isLocked, adminEditMode, isAdmin, status, items, meta, recordId]);

  // ── 6. EXPORT DOKUMEN (PDF & EXCEL) ──
  const handleExportPdf = () => {
    try {
      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      
      // Header PDF (2 Baris: Judul Besar Huruf Kapital & Subjudul Kategori)
      doc.setFillColor(30, 41, 59);
      doc.rect(0, 0, 210, 24, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text((template?.formName || template?.formTitle || 'FORMULIR INSPEKSI RIG').toUpperCase(), 14, 11);
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'italic');
      doc.text(template?.category || 'Lembar Pemeriksaan Keselamatan Operasional Rig (K3)', 14, 18);

      // Judul Form
      doc.setTextColor(15, 23, 42);
      doc.setFontSize(13);
      doc.setFont('helvetica', 'bold');
      doc.text(template?.formName || 'Formulir Inspeksi HSE', 14, 34);

      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(`No. Dokumen: ${template?.formCode || '-'} | Revisi: ${template?.version || '1.0'} | Kategori: ${template?.category || 'K3'}`, 14, 40);

      // Info Rig & Periode
      doc.setDrawColor(226, 232, 240);
      doc.setFillColor(248, 250, 252);
      doc.roundedRect(14, 44, 182, 20, 2, 2, 'FD');

      doc.setTextColor(51, 65, 85);
      doc.setFontSize(8.5);
      doc.text(`Unit Rig / Lokasi : Rig ${effectiveRig} (${meta.lokasi || 'Rig Floor'})`, 18, 51);
      doc.text(`Tanggal Periksa   : ${meta.inspectionDate || '-'}`, 18, 57);
      doc.text(`Periode Laporan  : Bulan ${effectiveMonth} / ${effectiveYear}`, 110, 51);
      doc.text(`Status Laporan    : ${(statusLaporan || status).toUpperCase()}`, 110, 57);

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
              return { content: col.label, colSpan: col.subColumns.length, styles: { halign: 'center', fillColor: [30, 41, 59] } };
            }
            return { content: col.label, rowSpan: 2, styles: { valign: 'middle', halign: 'center', fillColor: [30, 41, 59] } };
          });

          const row2 = [];
          template.columns.forEach(col => {
            if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
              col.subColumns.forEach(sub => {
                row2.push({ content: sub.label, styles: { halign: 'center', fillColor: [51, 65, 85] } });
              });
            }
          });

          headRow = [row1, row2];
        } else {
          headRow = [template.columns.map(col => ({ content: col.label, styles: { halign: 'center', fillColor: [30, 41, 59] } }))];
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
        headRow = [['No', 'Komponen Pemeriksaan', 'Lokasi Rig', 'M-I', 'M-II', 'M-III', 'M-IV', 'Catatan / Temuan Defek']];
        tableData = items.map((it, idx) => [
          idx + 1,
          it.name,
          it.location || 'Area Rig',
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
          7: { cellWidth: 30 }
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
          1: { cellWidth: 65 },
          2: { cellWidth: 32, halign: 'center' },
          3: { cellWidth: 30, halign: 'center' },
          4: { cellWidth: 45 }
        };
      }

      autoTable(doc, {
        startY: 68,
        head: headRow,
        body: tableData,
        theme: 'grid',
        headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 8.5, halign: 'center' },
        styles: { fontSize: 8, cellPadding: 2.2 },
        columnStyles: colStyles
      });

      // Tanda Tangan Resmi 2 Kolom (Sesuai Standar K3 Besmindo)
      const finalY = doc.lastAutoTable?.finalY ? Math.min(doc.lastAutoTable.finalY + 8, 240) : 230;
      const sigBoxW = 182;
      const sigBoxH = 26;
      const halfW = sigBoxW / 2;
      const leftColCenter = 14 + (halfW / 2);
      const rightColCenter = 14 + halfW + (halfW / 2);

      doc.setDrawColor(40, 40, 40);
      doc.setLineWidth(0.25);
      doc.rect(14, finalY, sigBoxW, sigBoxH);
      doc.line(14 + halfW, finalY, 14 + halfW, finalY + sigBoxH);

      // Kiri: Inspected by / Diperiksa oleh
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(20, 20, 20);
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
      doc.setDrawColor(180, 180, 180);
      doc.line(leftColCenter - 24, finalY + 18.5, leftColCenter + 24, finalY + 18.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(20, 20, 20);
      const leftName = meta.hfoName || meta.signatures?.hfo?.name || '';
      if (leftName) {
        doc.text(leftName, leftColCenter, finalY + 21.2, { align: 'center' });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(50, 50, 50);
      doc.text('HES Field Officer', leftColCenter, finalY + 24.5, { align: 'center' });

      // Kanan: Acknowledged by / Diketahui Oleh
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(20, 20, 20);
      const rightTitle = 'Acknowledged by / Diketahui Oleh';
      doc.text(rightTitle, rightColCenter, finalY + 4.8, { align: 'center' });
      const rightW = doc.getTextWidth(rightTitle);
      doc.setLineWidth(0.2);
      doc.setDrawColor(40, 40, 40);
      doc.line(rightColCenter - (rightW / 2), finalY + 5.5, rightColCenter + (rightW / 2), finalY + 5.5);

      if (meta.signatures?.toolpush?.image) {
        try {
          doc.addImage(meta.signatures.toolpush.image, 'PNG', rightColCenter - 16, finalY + 6.5, 32, 10.5);
        } catch (e) {}
      }
      doc.setDrawColor(180, 180, 180);
      doc.line(rightColCenter - 24, finalY + 18.5, rightColCenter + 24, finalY + 18.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(20, 20, 20);
      const rightName = meta.toolPusherName || meta.signatures?.toolpush?.name || '';
      if (rightName) {
        doc.text(rightName, rightColCenter, finalY + 21.2, { align: 'center' });
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.2);
      doc.setTextColor(50, 50, 50);
      doc.text('Tool Pusher', rightColCenter, finalY + 24.5, { align: 'center' });

      doc.save(`${template?.formCode || 'Inspeksi'}_Rig_${effectiveRig}_${effectivePeriod}.pdf`);
      showToast('✓ Berkas PDF berhasil diunduh.', 'success');
    } catch (e) {
      console.error('PDF export error:', e);
      showToast('Gagal mencetak PDF: ' + e.message, 'error');
    }
  };

  const handleExportCsv = () => {
    try {
      let headers, rows;
      if (template?.layout_type === 'universal_grid') {
        const leafCols = getLeafColumns(template.columns);
        headers = leafCols.map(c => c.parentLabel ? `"${c.parentLabel} - ${c.label}"` : `"${c.label}"`);
        rows = items.map((it, idx) => {
          return leafCols.map((c, cIdx) => {
            if (cIdx === 0 && (c.id === 'col_no' || c.label.toLowerCase() === 'no')) {
              return `"${idx + 1}"`;
            }
            return `"${(it[c.id] ?? '').toString().replace(/"/g, '""')}"`;
          });
        });
      } else if (template?.layout_type === 'weekly_matrix') {
        headers = ['No', 'Komponen Pemeriksaan', 'Lokasi Rig', 'Minggu I', 'Minggu II', 'Minggu III', 'Minggu IV', 'Catatan Temuan'];
        rows = items.map((it, idx) => [
          idx + 1,
          `"${(it.name || '').replace(/"/g, '""')}"`,
          `"${(it.location || '').replace(/"/g, '""')}"`,
          `"${it.w1 || '-'}"`,
          `"${it.w2 || '-'}"`,
          `"${it.w3 || '-'}"`,
          `"${it.w4 || '-'}"`,
          `"${(it.notes || '').replace(/"/g, '""')}"`
        ]);
      } else {
        headers = ['No', 'Komponen Pemeriksaan', 'Tipe Standar', 'Kondisi / Nilai Aktual', 'Kuantitas', 'Satuan', 'Catatan Temuan'];
        rows = items.map((it, idx) => [
          idx + 1,
          `"${(it.name || '').replace(/"/g, '""')}"`,
          `"${it.type}"`,
          `"${it.type === 'checklist' ? it.condition : (it.value || it.qty || '')}"`,
          it.qty || '',
          `"${it.unit || ''}"`,
          `"${(it.notes || '').replace(/"/g, '""')}"`
        ]);
      }

      const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', `${template?.formCode || 'Inspeksi'}_${effectiveRig}_${effectivePeriod}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('✓ Berkas CSV/Excel berhasil diunduh.', 'success');
    } catch (e) {
      showToast('Gagal ekspor CSV: ' + e.message, 'error');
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
    <div className="form-sheet bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 shadow-md rounded-2xl p-4 sm:p-6 text-xs font-sans max-w-[1200px] mx-auto space-y-6 pb-12">
      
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
        onBack={onBack || (() => navigate('/dashboard'))}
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
        onExportExcel={handleExportCsv}
        statusLaporan={statusLaporan}
        catatanAdmin={catatanAdmin}
        submitting={submitting}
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

        {/* METADATA INPUT FIELD SECTION (Informasi Rig & Pelaksana - Persis 9 Form) */}
        <div className="border-t border-slate-300 dark:border-slate-700 grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-slate-300 dark:divide-slate-700 bg-slate-50/70 dark:bg-slate-800/40">
          <div className="md:col-span-6 p-3 space-y-2">
            <div className="grid grid-cols-12 items-center gap-1">
              <label className="col-span-5 font-bold text-slate-700 dark:text-slate-300 text-[11px]">Inspection date / Tanggal</label>
              <span className="col-span-1 text-center font-bold text-slate-400">:</span>
              <input
                type="date"
                readOnly={isLocked && !adminEditMode}
                value={meta.inspectionDate || ''}
                onChange={(e) => handleMetaChange('inspectionDate', e.target.value)}
                className="col-span-6 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 text-xs focus:ring-2 focus:ring-blue-500 transition-colors"
                required
              />
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <label className="col-span-5 font-bold text-slate-700 dark:text-slate-300 text-[11px] leading-tight">
                Last Inspection Date / Tgl Terakhir <span className="text-rose-500 font-bold">*</span>
              </label>
              <span className="col-span-1 text-center font-bold text-slate-400">:</span>
              <input
                type="date"
                name="lastInspectionDate"
                data-last-inspection
                readOnly={isLocked && !adminEditMode}
                value={meta.lastInspectionDate || ''}
                onChange={(e) => handleMetaChange('lastInspectionDate', e.target.value)}
                className="col-span-6 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 text-xs focus:ring-2 focus:ring-blue-500 transition-colors"
                required
              />
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <label className="col-span-5 font-bold text-slate-700 dark:text-slate-300 text-[11px]">Rig No / Unit Rig</label>
              <span className="col-span-1 text-center font-bold text-slate-400">:</span>
              <div className="col-span-6 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between text-xs">
                <span>Rig {effectiveRig}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-cyan-300">ACTIVE</span>
              </div>
            </div>
          </div>
          <div className="md:col-span-6 p-3 space-y-2">
            <div className="grid grid-cols-12 items-center gap-1">
              <label className="col-span-5 font-bold text-slate-700 dark:text-slate-300 text-[11px]">Periode Laporan</label>
              <span className="col-span-1 text-center font-bold text-slate-400">:</span>
              <div className="col-span-6 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 font-semibold text-slate-800 dark:text-slate-200 text-xs">
                Bulan {effectiveMonth} / {effectiveYear}
              </div>
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <label className="col-span-5 font-bold text-slate-700 dark:text-slate-300 text-[11px]">Rig Location / Posisi</label>
              <span className="col-span-1 text-center font-bold text-slate-400">:</span>
              <input
                type="text"
                readOnly={isLocked && !adminEditMode}
                placeholder="Contoh: Rig Floor / Wellhead Area"
                value={meta.lokasi || ''}
                onChange={(e) => handleMetaChange('lokasi', e.target.value)}
                className="col-span-6 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 text-xs focus:ring-2 focus:ring-blue-500 transition-colors"
              />
            </div>
            <div className="grid grid-cols-12 items-center gap-1">
              <label className="col-span-5 font-bold text-slate-700 dark:text-slate-300 text-[11px]">Status Rig</label>
              <span className="col-span-1 text-center font-bold text-slate-400">:</span>
              <input
                type="text"
                readOnly={isLocked && !adminEditMode}
                placeholder="Operating / Breakdown"
                value={meta.statusRig || 'Operating'}
                onChange={(e) => handleMetaChange('statusRig', e.target.value)}
                className="col-span-6 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-lg px-2.5 py-1 text-xs focus:ring-2 focus:ring-blue-500 transition-colors"
              />
            </div>
          </div>
        </div>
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
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                {hasMultiLevelHeaders(template.columns) ? (
                  <>
                    <tr className="bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                      {template.columns.map((col, cIdx) => {
                        if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                          return (
                            <th
                              key={col.id || cIdx}
                              colSpan={col.subColumns.length}
                              className="py-2.5 px-3 text-center border-l border-r border-slate-200 dark:border-slate-700 bg-slate-200/60 dark:bg-slate-800/80 uppercase"
                            >
                              {col.label}
                            </th>
                          );
                        }
                        return (
                          <th
                            key={col.id || cIdx}
                            rowSpan={2}
                            style={{ width: col.width }}
                            className="py-2.5 px-3 align-middle font-bold"
                          >
                            {col.label}
                          </th>
                        );
                      })}
                    </tr>
                    <tr className="bg-slate-50 dark:bg-slate-800/90 text-[10px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-700">
                      {template.columns.map(col => {
                        if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                          return col.subColumns.map((sub, sIdx) => (
                            <th
                              key={sub.id || sIdx}
                              style={{ width: sub.width }}
                              className="py-1.5 px-2 text-center border-l border-r border-slate-200 dark:border-slate-700 uppercase tracking-tight"
                            >
                              {sub.label}
                            </th>
                          ));
                        }
                        return null;
                      })}
                    </tr>
                  </>
                ) : (
                  <tr className="bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                    {template.columns.map((col, cIdx) => (
                      <th
                        key={col.id || cIdx}
                        style={{ width: col.width }}
                        className="py-2.5 px-3 font-bold"
                      >
                        {col.label}
                      </th>
                    ))}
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
                        const isItemCol = col.id === 'col_item' || 
                          col.id === 'item' || 
                          col.id === 'komponen' || 
                          col.id === 'component' || 
                          col.label.toLowerCase().includes('item') || 
                          col.label.toLowerCase().includes('komponen');

                        if (isItemCol) {
                          if (isAdmin && adminEditMode) {
                            return (
                              <td key={col.id} className="py-2.5 px-3">
                                <input
                                  type="text"
                                  value={cellVal || ''}
                                  onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                                  placeholder={`Isi ${col.label}...`}
                                  className="w-full px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100"
                                />
                              </td>
                            );
                          }

                          // Karyawan Rig / User biasa: Hanya teks tebal statis (non-editable)
                          return (
                            <td key={col.id} className="py-2.5 px-3">
                              <div className="font-bold text-xs text-slate-900 dark:text-white py-1">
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
                            <td key={col.id} className="py-2 px-2 text-center">
                              <select
                                value={cellVal || '-'}
                                onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                                className={`w-full py-1.5 px-2 rounded-lg text-xs font-bold text-center border cursor-pointer transition focus:ring-2 focus:ring-blue-500 ${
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
                            <td key={col.id} className="py-2.5 px-3">
                              <input
                                type="number"
                                readOnly={isLocked && !adminEditMode}
                                value={cellVal ?? ''}
                                onChange={(e) => handleUniversalCellChange(item.id, col.id, Number(e.target.value))}
                                className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono font-bold"
                              />
                            </td>
                          );
                        }

                        // 5. Kolom Date
                        if (col.type === 'date') {
                          return (
                            <td key={col.id} className="py-2.5 px-3">
                              <input
                                type="date"
                                readOnly={isLocked && !adminEditMode}
                                value={cellVal || ''}
                                onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                                className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              />
                            </td>
                          );
                        }

                        // 6. Kolom Text Lainnya (Catatan, Temuan, Lokasi, Spesifikasi, dll.)
                        return (
                          <td key={col.id} className="py-2.5 px-3">
                            <input
                              type="text"
                              readOnly={isLocked && !adminEditMode}
                              value={cellVal || ''}
                              onChange={(e) => handleUniversalCellChange(item.id, col.id, e.target.value)}
                              placeholder={`Isi ${col.label}...`}
                              className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500"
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
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300 font-bold">
                  <th className="py-3 px-3 text-center w-12">No</th>
                  <th className="py-3 px-4 min-w-[200px]">Komponen Pemeriksaan</th>
                  <th className="py-3 px-4 min-w-[160px]">Penempatan / Lokasi</th>
                  <th className="py-3 px-2 text-center w-28">Minggu I</th>
                  <th className="py-3 px-2 text-center w-28">Minggu II</th>
                  <th className="py-3 px-2 text-center w-28">Minggu III</th>
                  <th className="py-3 px-2 text-center w-28">Minggu IV</th>
                  <th className="py-3 px-4 min-w-[220px]">Catatan / Temuan Lapangan</th>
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
                        className={`w-full py-1.5 px-2 rounded-lg text-xs font-bold text-center border cursor-pointer transition focus:ring-2 focus:ring-blue-500 ${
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
                      <td className="py-3 px-3 text-center font-bold text-slate-400">
                        {index + 1}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white text-xs">
                          {item.name}
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">
                          Evaluasi Mingguan K3
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-medium">
                        {item.location || 'Area Rig'}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        {renderMatrixCell('w1', item.w1)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        {renderMatrixCell('w2', item.w2)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        {renderMatrixCell('w3', item.w3)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        {renderMatrixCell('w4', item.w4)}
                      </td>
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          readOnly={isLocked && !adminEditMode}
                          placeholder={hasDefect ? 'Wajib isi catatan kerusakan...' : 'Keterangan tambahan...'}
                          value={item.notes || ''}
                          onChange={(e) => handleItemChange(item.id, 'notes', e.target.value)}
                          className={`w-full px-3 py-1.5 rounded-xl border text-xs focus:ring-2 focus:ring-blue-500 ${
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
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300 font-bold">
                  <th className="py-3 px-3.5 text-center w-12">No</th>
                  <th className="py-3 px-4 min-w-[200px]">Komponen / Parameter Uji</th>
                  <th className="py-3 px-4 min-w-[130px]">Standar Qty / Batas</th>
                  <th className="py-3 px-4 min-w-[180px]">Status / Hasil Aktual</th>
                  <th className="py-3 px-4 min-w-[220px]">Catatan / Temuan Lapangan</th>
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
                      <td className="py-3 px-3.5 text-center font-bold text-slate-400">
                        {index + 1}
                      </td>

                      {/* Nama Komponen */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white text-xs">
                          {item.name}
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 uppercase">
                          Tipe: {item.type}
                        </span>
                      </td>

                      {/* Standar Qty */}
                      <td className="py-3 px-4">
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
                      <td className="py-3 px-4">
                        {item.type === 'checklist' ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleItemChange(item.id, 'condition', 'Good')}
                              className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 transition ${
                                item.condition === 'Good'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Baik (Good)</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleItemChange(item.id, 'condition', 'Bad')}
                              className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1 transition ${
                                isBad
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Rusak (Bad)</span>
                            </button>
                          </div>
                        ) : item.type === 'number' ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="number"
                              readOnly={isLocked && !adminEditMode}
                              value={item.qty ?? ''}
                              onChange={(e) => handleItemChange(item.id, 'qty', e.target.value)}
                              placeholder={String(item.stdQty || 1)}
                              className="w-24 px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-slate-100"
                            />
                            <span className="font-bold text-[11px] text-slate-500">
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
                            className="w-full px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          />
                        )}
                      </td>

                      {/* Catatan Temuan */}
                      <td className="py-3 px-4">
                        <input
                          type="text"
                          readOnly={isLocked && !adminEditMode}
                          value={item.notes || ''}
                          onChange={(e) => handleItemChange(item.id, 'notes', e.target.value)}
                          placeholder={isBad ? 'Wajib isi catatan kerusakan...' : 'Keterangan tambahan (opsional)...'}
                          className={`w-full px-2.5 py-1.5 rounded-xl border text-xs ${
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
        onBack={onBack || (() => navigate('/dashboard'))}
        onSubmitFinal={() => handleSaveToBackend('submitted')}
        onValidate={validateBeforeSubmit}
        meta={meta}
        submitting={submitting}
        isLocked={isLocked}
        isAdmin={isAdmin}
        adminEditMode={adminEditMode}
        status={status}
        statusLaporan={statusLaporan}
        catatanAdmin={catatanAdmin}
        onExportPdf={handleExportPdf}
        onExportExcel={handleExportCsv}
        saveState={saveState}
        recordId={recordId}
        reportId={recordId}
      />

    </div>
  );
}
