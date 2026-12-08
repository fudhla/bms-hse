import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft,
  Cpu,
  FilePlus2,
  UploadCloud,
  FileText,
  FileSpreadsheet,
  Download,
  X,
  Trash2,
  Plus,
  ArrowUp,
  ArrowDown,
  Code2,
  Clock,
  Send,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Building2,
  Calendar,
  UserCheck,
  Check,
  Copy,
  Info,
  ShieldCheck,
  Columns,
  ListPlus,
  Edit3,
  Eye,
  Settings2,
  RotateCcw,
  FileUp,
  ArrowRight,
  PenTool
} from 'lucide-react';
import { parseExcelForm, downloadExcelTemplate } from '../../utils/excelFormParser';

import {
  BESMINDO_OFFICIAL_TEMPLATES,
  BESMINDO_DOMAIN_KNOWLEDGE,
  createBlankFormTemplate,
  synthesizeFromPrompt,
  synthesizeFromDocument,
  ensureUniversalGrid,
  getLeafColumns,
  hasMultiLevelHeaders,
  cleanDocumentTitle
} from '../../utils/aiRigHseEngine';

// Re-export untuk kompatibilitas DynamicFormRenderer & FormBuilderIndex
export {
  BESMINDO_OFFICIAL_TEMPLATES,
  BESMINDO_DOMAIN_KNOWLEDGE,
  createBlankFormTemplate,
  synthesizeFromPrompt,
  synthesizeFromDocument,
  ensureUniversalGrid,
  getLeafColumns,
  hasMultiLevelHeaders,
  cleanDocumentTitle
};

export const synthesizeUniversalGridSchema = (nameOrPrompt, file) => {
  if (file && typeof file === 'object') {
    return synthesizeFromDocument(file.name || nameOrPrompt, file);
  }
  return synthesizeFromPrompt(nameOrPrompt);
};

/* ══════════════════════════════════════════════════════════════════════════
   2. KOMPONEN UTAMA: AIFormBuilder (DENGAN EDIT LANGSUNG PADA KERTAS PDF)
══════════════════════════════════════════════════════════════════════════ */
export default function AIFormBuilder() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  // ── MODE KREASI AKTIF: 'upload' (Impor Dokumen) vs 'blank' (Mode Manual) ──
  const initialMode = searchParams.get('mode') === 'upload' ? 'upload' : 'blank';
  const [creationMode, setCreationMode] = useState(initialMode);

  // ── CORE STATE: UNIVERSAL GRID FORM SCHEMA ──
  // Awal buka: selalu FORMULIR KOSONG (bisa diisi sendiri langsung oleh Admin di kedua mode)
  const [formSchema, setFormSchema] = useState(() => {
    if (location.state?.editForm) {
      return ensureUniversalGrid(location.state.editForm);
    }
    return createBlankFormTemplate();
  });
  const [editingId, setEditingId] = useState(null);
  const [formStatus, setFormStatus] = useState('Draft'); // 'Draft' | 'Aktif'
  const [promptText, setPromptText] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notification, setNotification] = useState(null);

  // Active sub-tab di Panel Kiri: 'columns' vs 'rows'
  const [activeEditorTab, setActiveEditorTab] = useState('columns');

  // Mode View Kertas K3: 'edit' (edit tulisan langsung di kertas) vs 'preview' (pratinjau cetak bersih)
  const [paperEditMode, setPaperEditMode] = useState(true);

  // State nilai interaktif di kertas
  const [previewValues, setPreviewValues] = useState({});
  const [inspectionDate, setInspectionDate] = useState(new Date().toISOString().split('T')[0]);
  const [lastInspectionDate, setLastInspectionDate] = useState('2026-10-15');
  const fileInputRef = useRef(null);

  const showToast = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  // Sinkronisasi mode dari URL parameter
  useEffect(() => {
    const m = searchParams.get('mode');
    if (m === 'upload' || m === 'blank') {
      setCreationMode(m);
      if (m === 'blank' && !location.state?.editForm) {
        setFormSchema(createBlankFormTemplate());
      }
    } else {
      setCreationMode('blank');
    }
  }, [searchParams, location.state]);

  // ── 1. LOAD DARI ROUTER STATE (DARI EDIT ATAU DARI UPLOAD DI KELOLA MASTER) ──
  useEffect(() => {
    if (location.state?.editForm) {
      const item = location.state.editForm;
      const normalized = ensureUniversalGrid(item);
      setEditingId(item.id || null);
      setFormStatus(item.status || 'Draft');
      setFormSchema(normalized);
      showToast(`Formulir "${normalized.formName}" berhasil dimuat.`);
    } else {
      // Buka sebagai formulir kosong siap isi sendiri
      setEditingId(null);
      setFormStatus('Draft');
      setFormSchema(createBlankFormTemplate());
    }
  }, [location.state]);

  // ── 2. FILE UPLOAD HANDLER (MENDUKUNG EXCEL .xlsx/.xls DAN SCAN/PDF/GAMBAR) ──
  const handleProcessFile = async (file) => {
    if (!file) return;

    setSelectedFile({
      name: file.name,
      size: (file.size / 1024).toFixed(1) + ' KB',
      fileObj: file
    });

    setIsGenerating(true);

    try {
      if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
        showToast(`Mengekstrak tabel dari berkas Excel "${file.name}"...`);
        const parsed = await parseExcelForm(file);
        setFormSchema(parsed);
        setPreviewValues({});
        showToast(`✓ Berkas Excel "${file.name}" berhasil diubah menjadi formulir K3!`);
      } else {
        showToast(`AI Vision mengekstrak dokumen "${file.name}"...`);
        setTimeout(() => {
          const compiled = synthesizeFromDocument(file.name, file);
          setFormSchema(compiled);
          setPreviewValues({});
          showToast(`✓ Formulir "${compiled.formName}" berhasil diekstrak sama persis!`);
        }, 750);
      }
    } catch (err) {
      showToast(`Gagal memproses berkas: ${err.message}`);
    } finally {
      setIsGenerating(false);
      setFormStatus('Draft');
    }
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) handleProcessFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleProcessFile(file);
  };

  // ── 3. GENERATE VIA AI PROMPT & RIG DOMAIN CHIPS ──
  const handleGenerateFromPrompt = (customPrompt = null) => {
    const query = (customPrompt || promptText).trim();
    if (!query) {
      showToast('Ketik nama formulir atau pilih rekomendasi topik Rig migas terlebih dahulu!');
      return;
    }

    setIsGenerating(true);
    setTimeout(() => {
      const compiled = synthesizeFromPrompt(query);
      setFormSchema(compiled);
      setPreviewValues({});
      setIsGenerating(false);
      setFormStatus('Draft');
      showToast(`Formulir "${compiled.formName}" berhasil disusun.`);
    }, 700);
  };

  const handleSelectDomainTopic = (domainKey) => {
    const domainData = BESMINDO_DOMAIN_KNOWLEDGE[domainKey];
    if (domainData) {
      setFormSchema({ ...domainData });
      setPreviewValues({});
      setPromptText(domainData.formName);
      setFormStatus('Draft');
      showToast(`Preset K3 Rig "${domainData.formName}" berhasil dimuat.`);
    }
  };

  const handleGenerateAI = () => {
    if (creationMode === 'prompt') {
      handleGenerateFromPrompt();
      return;
    }

    if (selectedFile?.fileObj) {
      handleProcessFile(selectedFile.fileObj);
      return;
    }

    if (promptText.trim()) {
      handleProcessFile({ name: promptText });
      return;
    }

    showToast('Pilih berkas PDF/Gambar/Excel atau ketik instruksi formulir terlebih dahulu!');
  };

  // ── 3B. RESET KE FORMULIR KOSONG (UNTUK DIISI SENDIRI DARI AWAL OLEH ADMIN) ──
  const handleResetToBlank = () => {
    const blank = createBlankFormTemplate();
    setFormSchema(blank);
    setPromptText('');
    setSelectedFile(null);
    setPreviewValues({});
    setEditingId(null);
    setFormStatus('Draft');
    setCreationMode('blank');
    navigate('/admin/form-builder/create?mode=blank', { replace: true });
    showToast('Formulir telah dikosongkan. Silakan isi sendiri langsung di lembar kerja.');
  };

  // ── 4. LOAD CEPAT 9 FORMULIR STANDAR RESMI PT BESMINDO ──
  const handleLoadOfficialTemplate = (key) => {
    const tmpl = BESMINDO_OFFICIAL_TEMPLATES[key];
    if (tmpl) {
      setFormSchema({ ...tmpl });
      setPreviewValues({});
      showToast(`Template "${tmpl.formName}" (${tmpl.formCode}) berhasil dimuat.`);
    }
  };

  // ── 4.5 PARAMETER HEADER & METADATA MANAGEMENT (DINAMIS: BISA DIEDIT, DITAMBAH, DIHAPUS) ──
  const effectiveHeaderFields = Array.isArray(formSchema.headerFields) && formSchema.headerFields.length > 0
    ? formSchema.headerFields
    : [
        { id: 'hf_1', label: 'Date of Inspection / Tgl Pemeriksaan :', type: 'date', value: inspectionDate, required: true },
        { id: 'hf_2', label: 'Last Inspection Date / Tgl Pemeriksaan Terakhir :', type: 'date', value: lastInspectionDate, required: true },
        { id: 'hf_3', label: 'Rig No / Dept. :', type: 'text', value: formSchema.rigName || '' },
        { id: 'hf_4', label: 'Lokasi / Location :', type: 'text', value: '', required: true, placeholder: 'Masukkan lokasi operasional (misal: Duri Field, Well #12, Yard)' },
        { id: 'hf_5', label: 'Status Rig :', type: 'text', value: '', required: true, placeholder: 'Masukkan status rig (misal: Operating, Standby, Moving)' }
      ];

  const handleUpdateHeaderField = (index, field, value) => {
    const updated = [...effectiveHeaderFields];
    updated[index] = { ...updated[index], [field]: value };
    setFormSchema(prev => ({ ...prev, headerFields: updated }));
  };

  const handleAddHeaderField = () => {
    const updated = [...effectiveHeaderFields];
    updated.push({
      id: `hf_${Date.now()}`,
      label: 'Parameter Baru :',
      type: 'text',
      value: ''
    });
    setFormSchema(prev => ({ ...prev, headerFields: updated }));
    showToast('Parameter header baru ditambahkan.');
  };

  const handleDeleteHeaderField = (index) => {
    const updated = [...effectiveHeaderFields];
    updated.splice(index, 1);
    setFormSchema(prev => ({ ...prev, headerFields: updated }));
    showToast('Parameter header dihapus.');
  };

  // ── 5. ARSITEKTUR KOLOM (COLUMN ARCHITECTURE MANAGEMENT) ──
  const handleAddSingleColumn = () => {
    const colId = `col_${Date.now()}`;
    const newCol = {
      id: colId,
      label: `Kolom Baru`,
      type: 'text',
      width: '160px'
    };

    setFormSchema(prev => ({
      ...prev,
      columns: [...prev.columns, newCol],
      rows: prev.rows.map(r => ({ ...r, [colId]: '' }))
    }));
    showToast('Kolom tunggal baru ditambahkan.');
  };

  const handleAddGroupColumn = () => {
    const grpId = `col_grp_${Date.now()}`;
    const sub1 = `col_sub1_${Date.now()}`;
    const sub2 = `col_sub2_${Date.now()}`;

    const newGroup = {
      id: grpId,
      label: 'Grup Kolom (Multi-level)',
      subColumns: [
        { id: sub1, label: 'Kondisi Baik', type: 'checklist' },
        { id: sub2, label: 'Kondisi Rusak', type: 'checklist' }
      ]
    };

    setFormSchema(prev => ({
      ...prev,
      columns: [...prev.columns, newGroup],
      rows: prev.rows.map(r => ({ ...r, [sub1]: 'Good', [sub2]: '-' }))
    }));
    showToast('Grup kolom bertingkat baru ditambahkan.');
  };

  const handleUpdateColumn = (colIndex, field, value) => {
    setFormSchema(prev => {
      const updatedCols = [...prev.columns];
      updatedCols[colIndex] = { ...updatedCols[colIndex], [field]: value };
      return { ...prev, columns: updatedCols };
    });
  };

  const handleUpdateSubColumn = (colIndex, subIndex, field, value) => {
    setFormSchema(prev => {
      const updatedCols = [...prev.columns];
      const targetCol = { ...updatedCols[colIndex] };
      const updatedSubs = [...targetCol.subColumns];
      updatedSubs[subIndex] = { ...updatedSubs[subIndex], [field]: value };
      targetCol.subColumns = updatedSubs;
      updatedCols[colIndex] = targetCol;
      return { ...prev, columns: updatedCols };
    });
  };

  const handleDeleteColumn = (colIndex) => {
    if (formSchema.columns.length <= 1) {
      showToast('Formulir minimal harus memiliki 1 kolom!');
      return;
    }

    const colToDelete = formSchema.columns[colIndex];
    const idsToRemove = colToDelete.subColumns?.length > 0
      ? colToDelete.subColumns.map(s => s.id)
      : [colToDelete.id];

    setFormSchema(prev => {
      const updatedCols = [...prev.columns];
      updatedCols.splice(colIndex, 1);

      const updatedRows = prev.rows.map(row => {
        const copy = { ...row };
        idsToRemove.forEach(id => delete copy[id]);
        return copy;
      });

      return { ...prev, columns: updatedCols, rows: updatedRows };
    });
    showToast(`Kolom "${colToDelete.label}" dihapus.`);
  };

  // ── 6. MANAJEMEN BARIS (ROWS MANAGEMENT) ──
  const handleAddRow = (insertIndex = null) => {
    const leafCols = getLeafColumns(formSchema.columns);
    const rowId = `row_${Date.now()}`;
    const newRow = { id: rowId };

    leafCols.forEach((col, idx) => {
      if (col.id === 'col_no' || col.label.toLowerCase() === 'no' || col.label.toLowerCase() === 'no.') {
        newRow[col.id] = String(formSchema.rows.length + 1);
      } else if (col.type === 'checklist') {
        newRow[col.id] = '√';
      } else if (col.type === 'number') {
        newRow[col.id] = 1;
      } else {
        newRow[col.id] = idx === 1 ? `Item Pemeriksaan Baru #${formSchema.rows.length + 1}` : '';
      }
    });

    setFormSchema(prev => {
      const currentRows = [...prev.rows];
      if (insertIndex !== null && insertIndex >= 0) {
        currentRows.splice(insertIndex + 1, 0, newRow);
      } else {
        currentRows.push(newRow);
      }

      // Re-index No
      const indexed = currentRows.map((r, i) => ({
        ...r,
        col_no: r.col_no !== undefined ? String(i + 1) : r.col_no
      }));

      return { ...prev, rows: indexed };
    });
    showToast('Baris baru ditambahkan.');
  };

  const handleUpdateCell = (rowIndex, colId, value) => {
    setFormSchema(prev => {
      const updatedRows = [...prev.rows];
      updatedRows[rowIndex] = { ...updatedRows[rowIndex], [colId]: value };
      return { ...prev, rows: updatedRows };
    });
  };

  const handleDeleteRow = (rowIndex) => {
    if (formSchema.rows.length <= 1) {
      showToast('Formulir minimal harus memiliki 1 baris!');
      return;
    }

    setFormSchema(prev => {
      const updatedRows = [...prev.rows];
      updatedRows.splice(rowIndex, 1);
      const indexed = updatedRows.map((r, i) => ({
        ...r,
        col_no: r.col_no !== undefined ? String(i + 1) : r.col_no
      }));
      return { ...prev, rows: indexed };
    });
    showToast('Baris dihapus.');
  };

  // ── 7. SIMPAN FORMULIR (API BACKEND & LOCAL STORAGE) ──
  const handleSaveForm = async (targetStatus) => {
    setIsSaving(true);
    const id = editingId || `frm-${Date.now()}`;
    const title = formSchema.formName || formSchema.formTitle || 'Formulir K3 Baru';

    const updatedForm = {
      ...formSchema,
      id,
      formCode: formSchema.formCode || `BMSD/XX/FO/HSE/${Date.now().toString().slice(-4)}`,
      formName: title,
      formTitle: title,
      subtitle: formSchema.subtitle || 'Lembar Pemeriksaan Kelayakan Lapangan K3',
      revision: formSchema.revision || '00',
      effectiveDate: formSchema.effectiveDate || new Date().toISOString().split('T')[0],
      category: formSchema.category || 'Pemeriksaan Lapangan K3',
      version: formSchema.revision || '1.0.0',
      description: formSchema.description || 'Formulir inspeksi K3 PT Besmindo Materi Sewatama.',
      status: targetStatus,
      layout_type: 'universal_grid',
      columns: formSchema.columns,
      rows: formSchema.rows,
      inspectorLabel: formSchema.inspectorLabel || 'Inspected by / Diperiksa Oleh',
      inspectorTitle: formSchema.inspectorTitle || 'HES Field Officer',
      approverLabel: formSchema.approverLabel || 'Acknowledged by / Diketahui Oleh',
      approverTitle: formSchema.approverTitle || 'Tool Pusher',
      footerNote: formSchema.footerNote || 'Note : List dapat disesuaikan dengan kontrak pelanggan',
      updatedAt: new Date().toISOString().split('T')[0],
      rigStandard: formSchema.rigStandard || 'SOP PT Besmindo Materi Sewatama'
    };

    // 1. Simpan ke Local Storage
    try {
      const STORAGE_KEY = 'bms_master_forms_v1';
      let currentForms = [];
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) currentForms = JSON.parse(saved);

      const existsIdx = currentForms.findIndex(f => f.id === id || f.formCode === updatedForm.formCode);
      let updatedList = [];
      if (existsIdx >= 0) {
        updatedList = [...currentForms];
        updatedList[existsIdx] = updatedForm;
      } else {
        updatedList = [updatedForm, ...currentForms];
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedList));
    } catch (e) {
      console.warn('LocalStorage save warning:', e);
    }

    // 2. Tembak Endpoint API Backend (/api/form-templates)
    try {
      const endpoint = editingId ? `/api/form-templates/${editingId}` : '/api/form-templates';
      const method = editingId ? 'PUT' : 'POST';
      await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedForm)
      });
    } catch (apiErr) {
      console.warn('Backend API warning:', apiErr.message);
    }

    setIsSaving(false);
    setFormStatus(targetStatus);

    if (targetStatus === 'Draft') {
      showToast(`Formulir "${title}" disimpan sebagai Draft.`);
      setTimeout(() => navigate('/admin/form-builder'), 700);
    } else {
      setShowPublishModal(false);
      showToast(`Formulir "${title}" (${updatedForm.formCode}) diterbitkan dan aktif untuk seluruh Rig.`);
      setTimeout(() => navigate('/admin/form-builder'), 900);
    }
  };

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(formSchema, null, 2));
    setCopied(true);
    showToast('Skema JSON disalin ke clipboard.');
    setTimeout(() => setCopied(false), 2000);
  };

  const leafColumns = getLeafColumns(formSchema.columns);
  const isMultiLevel = hasMultiLevelHeaders(formSchema.columns);

  return (
    <div className="space-y-5 max-w-7xl mx-auto px-4 sm:px-6 pb-16 font-sans">
      
      {/* ── TOAST NOTIFICATION ── */}
      {notification && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center space-x-2 animate-bounce">
          <Info className="w-4 h-4 text-cyan-400" />
          <span>{notification}</span>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          1. HEADER ATAS (NAVIGASI, STATUS, TOMBOL AKSI & TOGGLE EDIT)
      ══════════════════════════════════════════════════════════════ */}
      <header className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={() => navigate('/admin/form-builder')}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            title="Kembali ke Kelola Master Form"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                creationMode === 'upload'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-900/60'
                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-200/60 dark:border-indigo-900/60'
              }`}>
                {creationMode === 'upload' ? 'Impor Dokumen' : 'Mode Manual'}
              </span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Rev: {formSchema.revision || '00'}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2 mt-0.5">
              <span>{formSchema.formName || 'Formulir K3 Baru'}</span>
              <span className="text-xs font-normal text-slate-400 font-mono">
                [{formSchema.formCode || 'BMSD/XX/FO/HSE/01/26'}]
              </span>
            </h1>
          </div>
        </div>

        {/* Toolbar Kanan: Status & Core Actions (Strict Single Row) */}
        <div className="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap self-start md:self-auto">
          {/* Status Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-mono font-bold border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <span className="text-[10px] text-slate-400">STATUS:</span>
            {formStatus === 'Aktif' ? (
              <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Aktif (20 Rig)
              </span>
            ) : (
              <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1 font-bold">
                <Clock className="w-3.5 h-3.5" />
                Draft
              </span>
            )}
          </div>

          {/* Tombol Simpan ke Draft */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSaveForm('Draft')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-300 dark:border-slate-700 shadow-2xs active:scale-95 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Clock className="w-4 h-4 text-amber-500" />
            <span>Simpan ke Draft</span>
          </button>

          {/* Tombol Terbitkan Form */}
          <button
            type="button"
            disabled={isSaving}
            onClick={() => setShowPublishModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>Terbitkan Form</span>
          </button>
        </div>
      </header>

      {/* ══════════════════════════════════════════════════════════════
          2. KONTROL ATAS: GENERATE/UPLOAD & STRUKTUR KOLOM/BARIS (BERDAMPINGAN KESAMPING)
      ══════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
          
          {/* ── CARD 1: KHUSUS SESUAI METODE YANG DIPILIH (UPLOAD DOKUMEN vs BUAT MANUAL) ── */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-full">
            
            {creationMode === 'upload' ? (
              /* KONTEN JIKA MODE = 'upload' (IMPOR BERKAS FORMULIR) */
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Mode Sub-header */}
                <div className="flex items-center space-x-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold shrink-0">
                    <UploadCloud className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Impor Berkas Formulir (PDF / Gambar / Excel)
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Konversi berkas dokumen fisik atau digital menjadi struktur formulir inspeksi K3.
                    </p>
                  </div>
                </div>

                {/* Drag & Drop Upload Zone (Mendukung .xlsx, .xls, .pdf, .png, .jpg) */}
                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.xls,.pdf,.png,.jpg,.jpeg"
                    onChange={handleFileSelect}
                    className="hidden"
                  />

                  {!selectedFile ? (
                    <div
                      onClick={() => !isGenerating && fileInputRef.current?.click()}
                      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                      onDragLeave={() => setIsDragging(false)}
                      onDrop={handleDrop}
                      className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition flex flex-col items-center justify-center space-y-2 ${
                        isDragging
                          ? 'border-emerald-500 bg-emerald-50/20'
                          : 'border-slate-300 dark:border-slate-700 hover:border-emerald-500 bg-slate-50/50 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                        <UploadCloud className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Klik atau seret berkas PDF, Gambar (.jpg/.png), atau Excel (.xlsx) ke sini
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">
                          Struktur kop dokumen, nomor formulir, dan kolom tabel akan dipindai secara otomatis.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/40 p-3 flex items-center justify-between">
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                          {selectedFile.name.endsWith('.xlsx') || selectedFile.name.endsWith('.xls') ? (
                            <FileSpreadsheet className="w-4 h-4" />
                          ) : (
                            <FileText className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[200px]">
                            {selectedFile.name}
                          </p>
                          <p className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono">
                            {selectedFile.size} • Terkonversi 100% Presisi
                          </p>
                        </div>
                      </div>
                      {!isGenerating && (
                        <button
                          type="button"
                          onClick={() => setSelectedFile(null)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition cursor-pointer"
                          title="Ganti Berkas"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}

                  {/* Quick Link Unduh Template Excel */}
                  <div className="flex items-center justify-between text-xs pt-1 px-1">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Ingin menyusun lewat Excel terlebih dahulu?</span>
                    <button
                      type="button"
                      onClick={downloadExcelTemplate}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      title="Unduh template Excel resmi untuk dibuat offline lalu diunggah kembali"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Unduh Template (.xlsx)</span>
                    </button>
                  </div>
                </div>

                {/* Tombol Eksekusi Utama */}
                <button
                  type="button"
                  onClick={handleGenerateAI}
                  disabled={isGenerating}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-98 shadow-md shadow-emerald-600/20 transition flex items-center justify-center space-x-2 cursor-pointer disabled:opacity-50"
                >
                  {isGenerating ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Mengekstrak Struktur Dokumen...</span>
                    </>
                  ) : (
                    <>
                      <FileUp className="w-4 h-4" />
                      <span>Ekstrak &amp; Muat Formulir</span>
                    </>
                  )}
                </button>

                {/* Pilihan Template Formulir Standar PT Besmindo */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-bold text-slate-700 dark:text-slate-300">
                      Gunakan Template Standar PT Besmindo:
                    </span>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                      Template Siap Pakai
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('apar')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      APAR Inspection (BMSD/13)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('harness')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      Full Body Harness Inspection (BMSD/17)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('apd')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      PPE / APD Inspection (BMSD/22)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('scba')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      SCBA Inspection (BMSD/43)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('eyewash')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      Eye Wash &amp; Shower Inspection (BMSD/44)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('stretcher')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      Stretcher Inspection (BMSD/45)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('firstaid')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      First Aid Box Inspection (BMSD/46)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('oxigent')}
                      className="p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      Oxygen Inspection (BMSD/47)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLoadOfficialTemplate('spillkit')}
                      className="col-span-2 p-1.5 rounded-lg text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 hover:bg-emerald-50/40 font-medium truncate cursor-pointer transition"
                    >
                      Spill Kit Inspection (BMSD/48)
                    </button>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleResetToBlank}
                      className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 hover:bg-emerald-50/40 text-slate-600 dark:text-slate-400 hover:text-emerald-600 text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Beralih ke Formulir Kosong</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* KONTEN JIKA MODE = 'blank' (PEMBUATAN FORMULIR MANUAL) */
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Mode Sub-header */}
                <div className="flex items-center space-x-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold shrink-0">
                    <PenTool className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                      Pembuatan Formulir Manual
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Susun struktur header, kolom, dan parameter inspeksi secara mandiri.
                    </p>
                  </div>
                </div>

                {/* Guidance Card */}
                <div className="p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/60 space-y-2">
                  <div className="flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed space-y-1">
                      <p className="font-semibold text-indigo-900 dark:text-indigo-300">
                        Lembar Kerja Siap Dikustomisasi
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Klik teks pada pratinjau lembar di bawah untuk mengubah judul, nomor dokumen, dan isi baris, atau atur struktur kolom melalui panel di sebelah kanan.
                      </p>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-indigo-100/80 dark:border-indigo-900/40 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Edit judul &amp; kode dokumen langsung di lembar</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Atur kolom &amp; tipe input di panel kanan</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Tambah atau hapus baris inspeksi secara fleksibel</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Otomatis tersinkronisasi ke seluruh unit Rig</span>
                    </div>
                  </div>
                </div>

                {/* Quick Operations */}
                <div className="space-y-2 pt-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Aksi Cepat Tabel:
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const newRows = [...(formSchema.rows || [])];
                        const startIdx = newRows.length + 1;
                        for (let i = 0; i < 5; i++) {
                          newRows.push({
                            id: `row_${Date.now()}_${i}`,
                            col_no: String(startIdx + i),
                            col_item: '',
                            col_qty: '',
                            col_cond: '-',
                            col_findings: ''
                          });
                        }
                        setFormSchema(prev => ({ ...prev, rows: newRows }));
                        showToast('5 Baris kosong berhasil ditambahkan ke formulir.');
                      }}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-indigo-500 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:text-indigo-600 text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Tambah 5 Baris</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const clearedRows = (formSchema.rows || []).map((r) => ({
                          ...r,
                          col_item: '',
                          col_qty: '',
                          col_findings: '',
                          col_cond: '-'
                        }));
                        setFormSchema(prev => ({ ...prev, rows: clearedRows }));
                        showToast('Semua isi baris berhasil dikosongkan.');
                      }}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-amber-500 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:text-amber-600 text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-500" />
                      <span>Kosongkan Isi Baris</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetToBlank}
                    className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-indigo-200 dark:border-indigo-900/60 hover:border-indigo-500 bg-indigo-50/30 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-400 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer mt-2"
                  >
                    <RotateCcw className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Reset Struktur ke Awal</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── CARD 2: PENGATURAN STRUKTUR KOLOM & BARIS ── */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs flex flex-col justify-between h-full">
            <div className="flex flex-col flex-1 min-h-0 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Settings2 className="w-4 h-4 text-blue-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                    Struktur Kolom &amp; Baris
                  </h3>
                </div>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setActiveEditorTab('header')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      activeEditorTab === 'header'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Header ({effectiveHeaderFields.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveEditorTab('columns')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      activeEditorTab === 'columns'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Kolom ({formSchema.columns.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveEditorTab('rows')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                      activeEditorTab === 'rows'
                        ? 'bg-white dark:bg-slate-900 text-blue-600 shadow-2xs'
                        : 'text-slate-500'
                    }`}
                  >
                    Baris ({formSchema.rows.length})
                  </button>
                </div>
              </div>

              {/* Sub-tab Header */}
              {activeEditorTab === 'header' && (
                <div className="flex-1 flex flex-col min-h-0 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">Parameter Header / Metadata Form</span>
                    <button
                      type="button"
                      onClick={handleAddHeaderField}
                      className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      + Tambah Parameter
                    </button>
                  </div>

                  <div className="flex-1 min-h-[360px] max-h-[490px] overflow-y-auto pr-1 custom-scrollbar text-xs space-y-2">
                    {effectiveHeaderFields.map((hf, hfIdx) => (
                      <div key={hf.id || hfIdx} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <input
                            type="text"
                            value={hf.label}
                            onChange={(e) => handleUpdateHeaderField(hfIdx, 'label', e.target.value)}
                            className="flex-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-bold text-xs"
                            placeholder="Nama Parameter (Contoh: Lokasi / Area :)"
                          />
                          <select
                            value={hf.type || 'text'}
                            onChange={(e) => handleUpdateHeaderField(hfIdx, 'type', e.target.value)}
                            className="p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-mono text-[10px]"
                          >
                            <option value="text">Teks / Garis</option>
                            <option value="date">Tanggal</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteHeaderField(hfIdx)}
                            className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            title="Hapus parameter ini"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Sub-tab Kolom */}
              {activeEditorTab === 'columns' ? (
                <div className="flex-1 flex flex-col min-h-0 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">Daftar Kolom</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAddSingleColumn}
                        className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        + Kolom Tunggal
                      </button>
                      <button
                        type="button"
                        onClick={handleAddGroupColumn}
                        className="text-[11px] font-bold text-emerald-600 hover:underline cursor-pointer"
                      >
                        + Grup Bertingkat
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-[360px] max-h-[490px] overflow-y-auto pr-1 custom-scrollbar text-xs space-y-2">
                    {formSchema.columns.map((col, cIdx) => {
                      const isGrp = Array.isArray(col.subColumns) && col.subColumns.length > 0;
                      return (
                        <div key={col.id || cIdx} className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <input
                              type="text"
                              value={col.label}
                              onChange={(e) => handleUpdateColumn(cIdx, 'label', e.target.value)}
                              className="flex-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-bold text-xs"
                            />
                            {!isGrp && (
                              <select
                                value={col.type || 'text'}
                                onChange={(e) => handleUpdateColumn(cIdx, 'type', e.target.value)}
                                className="p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-bold text-[10px]"
                              >
                                <option value="checklist">✓ Centang / Silang / N/A</option>
                                <option value="text">Input Teks</option>
                                <option value="date">Kalender</option>
                              </select>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteColumn(cIdx)}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {isGrp && (
                            <div className="pl-3 space-y-1 pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
                              <span className="text-[10px] text-blue-600 font-bold block">Sub-kolom Bertingkat:</span>
                              {col.subColumns.map((sub, sIdx) => (
                                <div key={sub.id || sIdx} className="flex items-center gap-1.5">
                                  <span className="text-[10px] text-slate-400 font-mono">└─</span>
                                  <input
                                    type="text"
                                    value={sub.label}
                                    onChange={(e) => handleUpdateSubColumn(cIdx, sIdx, 'label', e.target.value)}
                                    className="flex-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-[11px]"
                                  />
                                  <select
                                    value={sub.type || 'checklist'}
                                    onChange={(e) => handleUpdateSubColumn(cIdx, sIdx, 'type', e.target.value)}
                                    className="p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded font-bold text-[10px]"
                                  >
                                    <option value="checklist">✓ Centang / Silang / N/A</option>
                                    <option value="text">Input Teks</option>
                                    <option value="date">Kalender</option>
                                  </select>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Sub-tab Baris */
                <div className="flex-1 flex flex-col min-h-0 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">Daftar Baris Data ({formSchema.rows.length})</span>
                    <button
                      type="button"
                      onClick={() => handleAddRow()}
                      className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                    >
                      + Tambah Baris
                    </button>
                  </div>

                  <div className="flex-1 min-h-[360px] max-h-[490px] overflow-y-auto pr-1 custom-scrollbar text-xs space-y-2">
                    {formSchema.rows.map((row, rIdx) => (
                      <div key={row.id || rIdx} className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-2">
                        <span className="w-5 h-5 rounded bg-blue-100 dark:bg-blue-950 text-blue-700 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">
                          {rIdx + 1}
                        </span>
                        <span className="flex-1 truncate font-medium text-slate-800 dark:text-slate-200">
                          {row[leafColumns[1]?.id] || `Baris #${rIdx + 1}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(rIdx)}
                          className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Footer Summary Card 2 agar tinggi kartu sama rata dan proporsional */}
            <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-medium text-slate-600 dark:text-slate-400">
                {effectiveHeaderFields.length} Header • {formSchema.columns.length} Kolom • {formSchema.rows.length} Baris
              </span>
              <span className="text-[10px] text-slate-400">
                Sinkron otomatis ke lembar K3
              </span>
            </div>
          </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          3. LEMBAR FORMULIR K3 DI BAWAH (LEBAR PENUH & LAPANG)
      ══════════════════════════════════════════════════════════════ */}
      <div className="space-y-4 mt-2">
        
        {/* Banner Toolbar Paper Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
            <div className="flex flex-wrap items-center gap-2">
              {/* Orientation Switcher */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button
                  type="button"
                  onClick={() => setFormSchema(prev => ({ ...prev, orientation: 'portrait' }))}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    (formSchema.orientation || 'portrait') === 'portrait'
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-cyan-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Portrait A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFormSchema(prev => ({ ...prev, orientation: 'landscape' }))}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    formSchema.orientation === 'landscape'
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-cyan-400 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <span>Landscape A4</span>
                </button>
              </div>

              {/* Mode Edit vs Preview */}
              <button
                type="button"
                onClick={() => setPaperEditMode(!paperEditMode)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  paperEditMode
                    ? 'border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-cyan-400'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {paperEditMode ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{paperEditMode ? 'Mode Edit Langsung' : 'Pratinjau Cetak Bersih'}</span>
              </button>
            </div>
          </div>

          {/* ══════════════════════════════════════════════════════════
              KERTAS FORMULIR RESMI PT BESMINDO MATERI SEWATAMA
          ══════════════════════════════════════════════════════════ */}
          <div className="overflow-x-auto p-4 sm:p-6 bg-slate-100/80 dark:bg-slate-950/80 rounded-2xl border border-slate-200 dark:border-slate-800 custom-scrollbar">
            <div
              id="besmindo-print-paper"
              className={`bg-white text-slate-900 border-2 border-slate-900 shadow-xl rounded-sm p-6 sm:p-8 font-sans mx-auto transition-all ${
                formSchema.orientation === 'landscape'
                  ? 'min-w-[1080px] max-w-[1280px]'
                  : 'w-full max-w-[850px] min-w-[760px]'
              }`}
            >
            
            {/* 1. KOP RESMI PERUSAHAAN (BOX DENGAN GARIS TEBAL PERSIS PDF) */}
            <div className="border-2 border-slate-900 grid grid-cols-12">
              
              {/* Kolom Kiri: Logo Besmindo */}
              <div className="col-span-3 border-r-2 border-slate-900 p-2.5 flex flex-col justify-center items-center text-center">
                <img
                  src="/besmindo-logo-new.png"
                  alt="Besmindo Logo"
                  className="h-9 w-auto object-contain mb-1"
                  onError={(e) => { e.target.src = '/besmindo-logo.png'; }}
                />
                <div className="text-[7.5px] font-bold uppercase tracking-tight text-slate-700 leading-tight">
                  Drilling &amp; Work Over Rig Services<br />
                  Oil Field Equipment Sales &amp; Rental
                </div>
              </div>

              {/* Kolom Tengah: Judul Formulir & Subtitle (2 Baris: Judul Besar Huruf Kapital & Subjudul Italic) */}
              <div className="col-span-6 border-r-2 border-slate-900 p-2.5 text-center flex flex-col items-center justify-center">
                {paperEditMode ? (
                  <input
                    type="text"
                    value={formSchema.formName || formSchema.formTitle}
                    onChange={(e) => setFormSchema({ ...formSchema, formName: e.target.value.toUpperCase(), formTitle: e.target.value.toUpperCase() })}
                    className="w-full text-center text-sm sm:text-base font-black text-slate-900 uppercase border-b border-dashed border-blue-400 focus:outline-none bg-blue-50/40 rounded px-1 my-0.5 tracking-wide"
                    title="Klik untuk mengedit judul formulir"
                  />
                ) : (
                  <div className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide my-0.5">
                    {formSchema.formName || formSchema.formTitle}
                  </div>
                )}

                {paperEditMode ? (
                  <input
                    type="text"
                    value={formSchema.subtitle || ''}
                    onChange={(e) => setFormSchema({ ...formSchema, subtitle: e.target.value })}
                    placeholder="Tuliskan subjudul / lembar pemeriksaan..."
                    className="w-full text-center text-[10px] text-slate-600 italic border-b border-dashed border-slate-300 focus:outline-none bg-slate-50/50 rounded px-1"
                  />
                ) : (
                  <div className="text-[10px] text-slate-600 italic">
                    {formSchema.subtitle}
                  </div>
                )}
              </div>

              {/* Kolom Kanan: Nomor Dokumen, Revisi & Tanggal Efektif */}
              <div className="col-span-3 text-[10px] flex flex-col justify-between">
                <div className="p-1.5 border-b border-slate-900 flex items-center justify-between">
                  <span className="font-bold text-slate-600">No Formulir :</span>
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.formCode}
                      onChange={(e) => setFormSchema({ ...formSchema, formCode: e.target.value })}
                      className="w-28 text-right font-mono font-bold text-slate-900 border-b border-dashed border-blue-400 bg-blue-50/30 px-1 focus:outline-none"
                    />
                  ) : (
                    <span className="font-mono font-bold text-slate-900">{formSchema.formCode}</span>
                  )}
                </div>

                <div className="p-1.5 border-b border-slate-900 flex items-center justify-between">
                  <span className="font-bold text-slate-600">No. Revisi :</span>
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.revision || '00'}
                      onChange={(e) => setFormSchema({ ...formSchema, revision: e.target.value })}
                      className="w-16 text-right font-mono font-bold text-slate-900 border-b border-dashed border-blue-400 bg-blue-50/30 px-1 focus:outline-none"
                    />
                  ) : (
                    <span className="font-mono font-bold text-slate-900">{formSchema.revision || '00'}</span>
                  )}
                </div>

                <div className="p-1.5 flex items-center justify-between">
                  <span className="font-bold text-slate-600">Tanggal Efektif :</span>
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.effectiveDate || ''}
                      onChange={(e) => setFormSchema({ ...formSchema, effectiveDate: e.target.value })}
                      className="w-24 text-right font-mono text-slate-900 border-b border-dashed border-blue-400 bg-blue-50/30 px-1 focus:outline-none"
                    />
                  ) : (
                    <span className="font-mono text-slate-900">{formSchema.effectiveDate}</span>
                  )}
                </div>
              </div>
            </div>

            {/* 2. PARAMETER INSPEKSI & RIG METADATA BOX (2 Kolom Simetris Sesuai Format Resmi K3) */}
            <div className="my-4 border-t-2 border-slate-800 p-4 sm:p-5 bg-white text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-3">
                {/* Kolom Kiri */}
                <div className="space-y-2.5">
                  {effectiveHeaderFields.slice(0, Math.max(3, Math.ceil(effectiveHeaderFields.length / 2))).map((hf, relIdx) => {
                    const hfIdx = relIdx;
                    return (
                      <div key={hf.id || hfIdx} className="flex flex-col">
                        <div className="flex items-center space-x-2">
                          {paperEditMode ? (
                            <input
                              type="text"
                              value={hf.label}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'label', e.target.value)}
                              placeholder="Nama Parameter..."
                              className="w-[140px] sm:w-[160px] text-slate-800 font-semibold text-[11px] sm:text-xs border-b border-dashed border-slate-300 hover:border-blue-400 focus:border-blue-500 bg-transparent focus:outline-none py-0.5 flex-shrink-0"
                              title="Klik untuk mengedit tulisan label parameter"
                            />
                          ) : (
                            <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
                              {hf.label.replace(/\s*:?\s*$/, '')} {hf.required && <span className="text-rose-500 font-bold">*</span>}
                            </label>
                          )}
                          <span className="font-normal text-slate-700 flex-shrink-0">:</span>

                          {hf.type === 'date' ? (
                            <input
                              type="date"
                              value={hf.value || (hfIdx === 0 ? inspectionDate : (hfIdx === 1 ? lastInspectionDate : ''))}
                              onChange={(e) => {
                                if (hfIdx === 0) setInspectionDate(e.target.value);
                                if (hfIdx === 1) setLastInspectionDate(e.target.value);
                                handleUpdateHeaderField(hfIdx, 'value', e.target.value);
                              }}
                              className="flex-1 font-mono text-xs border-b border-slate-800 rounded-none px-1 py-0.5 focus:outline-none bg-transparent"
                            />
                          ) : (hf.type === 'select' && !String(hf.label || '').toLowerCase().includes('status rig')) ? (
                            <select
                              value={hf.value || ''}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'value', e.target.value)}
                              className="flex-1 font-mono text-xs text-slate-900 border-b border-slate-800 rounded-none px-1 py-0.5 bg-transparent focus:outline-none cursor-pointer"
                            >
                              <option value="">-- Pilih Opsi --</option>
                              {(hf.options || []).map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={hf.value || ''}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'value', e.target.value)}
                              placeholder={String(hf.label || '').toLowerCase().includes('status rig') ? 'Masukkan status rig (misal: Operating, Standby, Moving)' : (hf.placeholder || '')}
                              className="flex-1 font-mono text-xs text-slate-900 border-b border-slate-800 rounded-none px-1 py-0.5 bg-transparent focus:outline-none"
                            />
                          )}

                          {paperEditMode && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <select
                                value={hf.type || 'text'}
                                onChange={(e) => handleUpdateHeaderField(hfIdx, 'type', e.target.value)}
                                className="text-[10px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5 font-mono text-slate-600 dark:text-slate-300 cursor-pointer"
                                title="Ubah jenis parameter"
                              >
                                <option value="text">Teks</option>
                                <option value="date">Tanggal</option>
                                <option value="select">Dropdown</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleDeleteHeaderField(hfIdx)}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Hapus parameter ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Kolom Kanan */}
                <div className="space-y-2.5">
                  {effectiveHeaderFields.slice(Math.max(3, Math.ceil(effectiveHeaderFields.length / 2))).map((hf, relIdx) => {
                    const splitPoint = Math.max(3, Math.ceil(effectiveHeaderFields.length / 2));
                    const hfIdx = splitPoint + relIdx;
                    return (
                      <div key={hf.id || hfIdx} className="flex flex-col">
                        <div className="flex items-center space-x-2">
                          {paperEditMode ? (
                            <input
                              type="text"
                              value={hf.label}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'label', e.target.value)}
                              placeholder="Nama Parameter..."
                              className="w-[140px] sm:w-[160px] text-slate-800 font-semibold text-[11px] sm:text-xs border-b border-dashed border-slate-300 hover:border-blue-400 focus:border-blue-500 bg-transparent focus:outline-none py-0.5 flex-shrink-0"
                              title="Klik untuk mengedit tulisan label parameter"
                            />
                          ) : (
                            <label className="w-[140px] sm:w-[160px] font-normal text-slate-800 text-[11px] sm:text-xs flex-shrink-0 leading-tight">
                              {hf.label.replace(/\s*:?\s*$/, '')} {hf.required && <span className="text-rose-500 font-bold">*</span>}
                            </label>
                          )}
                          <span className="font-normal text-slate-700 flex-shrink-0">:</span>

                          {hf.type === 'date' ? (
                            <input
                              type="date"
                              value={hf.value || ''}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'value', e.target.value)}
                              className="flex-1 font-mono text-xs border-b border-slate-800 rounded-none px-1 py-0.5 focus:outline-none bg-transparent"
                            />
                          ) : (hf.type === 'select' && !String(hf.label || '').toLowerCase().includes('status rig')) ? (
                            <select
                              value={hf.value || ''}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'value', e.target.value)}
                              className="flex-1 font-mono text-xs text-slate-900 border-b border-slate-800 rounded-none px-1 py-0.5 bg-transparent focus:outline-none cursor-pointer"
                            >
                              <option value="">-- Pilih Opsi --</option>
                              {(hf.options || []).map(opt => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={hf.value || ''}
                              onChange={(e) => handleUpdateHeaderField(hfIdx, 'value', e.target.value)}
                              placeholder={String(hf.label || '').toLowerCase().includes('status rig') ? 'Masukkan status rig (misal: Operating, Standby, Moving)' : (hf.placeholder || '')}
                              className="flex-1 font-mono text-xs text-slate-900 border-b border-slate-800 rounded-none px-1 py-0.5 bg-transparent focus:outline-none"
                            />
                          )}

                          {paperEditMode && (
                            <div className="flex items-center gap-1 flex-shrink-0">
                              <select
                                value={hf.type || 'text'}
                                onChange={(e) => handleUpdateHeaderField(hfIdx, 'type', e.target.value)}
                                className="text-[10px] bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded px-1 py-0.5 font-mono text-slate-600 dark:text-slate-300 cursor-pointer"
                                title="Ubah jenis parameter"
                              >
                                <option value="text">Teks</option>
                                <option value="date">Tanggal</option>
                                <option value="select">Dropdown</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleDeleteHeaderField(hfIdx)}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                                title="Hapus parameter ini"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Tombol Tambah Parameter di Lembar Kertas */}
              {paperEditMode && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleAddHeaderField}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-dashed border-blue-400 bg-blue-50/50 hover:bg-blue-100 text-blue-700 text-[11px] font-bold transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Field Header</span>
                  </button>
                </div>
              )}

              {/* Legend Box jika ada */}
              {formSchema.legendText && (
                <div className="inline-flex items-center gap-3 px-3 py-1 mt-2 border border-slate-900 rounded text-[11px] font-bold w-full max-w-lg">
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.legendText}
                      onChange={(e) => setFormSchema({ ...formSchema, legendText: e.target.value })}
                      className="bg-transparent border-b border-dashed border-slate-400 focus:outline-none w-full"
                      title="Klik untuk mengedit keterangan legenda"
                    />
                  ) : (
                    <span>{formSchema.legendText}</span>
                  )}
                </div>
              )}
            </div>

            {/* 3. TABEL DINAMIS PERSIS DOKUMEN PDF (GARIS SOLID HITAM, HEADER GREY) */}
            <div className="border-2 border-slate-900">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  {isMultiLevel ? (
                    <>
                      {/* Baris 1 Multi-level Header */}
                      <tr className="bg-slate-200 text-slate-900 font-bold border-b-2 border-slate-900 text-[11px]">
                        {formSchema.columns.map((col, cIdx) => {
                          if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                            return (
                              <th
                                key={col.id || cIdx}
                                colSpan={col.subColumns.length}
                                className="py-2 px-2.5 text-center border-r border-slate-900 uppercase"
                              >
                                {paperEditMode ? (
                                  <input
                                    type="text"
                                    value={col.label}
                                    onChange={(e) => handleUpdateColumn(cIdx, 'label', e.target.value)}
                                    className="w-full text-center bg-transparent border-b border-dashed border-slate-400 font-bold"
                                  />
                                ) : (
                                  col.label
                                )}
                              </th>
                            );
                          }
                          return (
                            <th
                              key={col.id || cIdx}
                              rowSpan={2}
                              style={{ width: col.width }}
                              className="py-2.5 px-3 align-middle border-r border-slate-900 uppercase font-bold"
                            >
                              {paperEditMode ? (
                                <input
                                  type="text"
                                  value={col.label}
                                  onChange={(e) => handleUpdateColumn(cIdx, 'label', e.target.value)}
                                  className="w-full bg-transparent border-b border-dashed border-slate-400 font-bold"
                                />
                              ) : (
                                col.label
                              )}
                            </th>
                          );
                        })}
                        {paperEditMode && (
                          <th rowSpan={2} className="w-16 py-2 px-1 text-center border-r border-slate-900 bg-slate-300 text-[10px] uppercase font-bold print:hidden">
                            Aksi
                          </th>
                        )}
                      </tr>

                      {/* Baris 2 Sub-columns */}
                      <tr className="bg-slate-100 text-slate-900 font-bold border-b-2 border-slate-900 text-[10px]">
                        {formSchema.columns.map((col, cIdx) => {
                          if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                            return col.subColumns.map((sub, sIdx) => (
                              <th
                                key={sub.id || sIdx}
                                className="py-1 px-1.5 text-center border-r border-slate-900 uppercase"
                              >
                                {paperEditMode ? (
                                  <div className="space-y-1">
                                    <input
                                      type="text"
                                      value={sub.label}
                                      onChange={(e) => handleUpdateSubColumn(cIdx, sIdx, 'label', e.target.value)}
                                      className="w-full text-center bg-transparent border-b border-dashed border-slate-400 text-[10px] font-bold"
                                      placeholder="Sub-kolom..."
                                    />
                                    <select
                                      value={sub.type || 'checklist'}
                                      onChange={(e) => handleUpdateSubColumn(cIdx, sIdx, 'type', e.target.value)}
                                      className={`w-full text-[9px] font-sans font-bold px-1 py-0.5 rounded border cursor-pointer ${
                                        sub.type === 'checklist'
                                          ? 'bg-blue-50 text-blue-700 border-blue-300'
                                          : sub.type === 'date'
                                          ? 'bg-purple-50 text-purple-700 border-purple-300'
                                          : 'bg-amber-50 text-amber-800 border-amber-300'
                                      }`}
                                      title="Pilih tipe input sub-kolom ini"
                                    >
                                      <option value="checklist">✓ Centang / Silang / N/A</option>
                                      <option value="text">Input Teks</option>
                                      <option value="date">Kalender</option>
                                    </select>
                                  </div>
                                ) : (
                                  sub.label
                                )}
                              </th>
                            ));
                          }
                          return null;
                        })}
                      </tr>
                    </>
                  ) : (
                    /* Single Level Header */
                    <tr className="bg-slate-200 text-slate-900 font-bold border-b-2 border-slate-900 text-[11px]">
                      {formSchema.columns.map((col, cIdx) => (
                        <th
                          key={col.id || cIdx}
                          style={{ width: col.width }}
                          className="py-2.5 px-3 border-r border-slate-900 uppercase font-bold"
                        >
                          {paperEditMode ? (
                            <div className="space-y-1">
                              <input
                                type="text"
                                value={col.label}
                                onChange={(e) => handleUpdateColumn(cIdx, 'label', e.target.value)}
                                className="w-full bg-transparent border-b border-dashed border-slate-400 font-bold text-center"
                                placeholder="Nama Kolom..."
                              />
                              {/* 3 Pilihan Tipe Kolom: 1. Centang/Silang/NA, 2. Input Teks, 3. Kalender */}
                              {cIdx !== 0 && (
                                <select
                                  value={col.type || 'text'}
                                  onChange={(e) => handleUpdateColumn(cIdx, 'type', e.target.value)}
                                  className={`w-full text-[9px] font-sans font-bold px-1.5 py-0.5 rounded border cursor-pointer shadow-2xs transition ${
                                    col.type === 'checklist'
                                      ? 'bg-blue-50 text-blue-700 border-blue-300'
                                      : col.type === 'date'
                                      ? 'bg-purple-50 text-purple-700 border-purple-300'
                                      : 'bg-amber-50 text-amber-800 border-amber-300'
                                  }`}
                                  title="Pilih tipe input untuk kolom ini"
                                >
                                  <option value="checklist">✓ Centang / Silang / N/A</option>
                                  <option value="text">Input Teks</option>
                                  <option value="date">Kalender</option>
                                </select>
                              )}
                            </div>
                          ) : (
                            col.label
                          )}
                        </th>
                      ))}
                      {paperEditMode && (
                        <th className="w-16 py-2 px-1 text-center border-r border-slate-900 bg-slate-300 text-[10px] uppercase font-bold print:hidden">
                          Aksi
                        </th>
                      )}
                    </tr>
                  )}
                </thead>

                {/* Body Tabel: Seluruh Sel Bisa Diedit Langsung */}
                <tbody className="divide-y divide-slate-900 text-slate-900">
                  {formSchema.rows.map((row, rIdx) => (
                    <tr key={row.id || rIdx} className="hover:bg-slate-50 transition-colors">
                      {leafColumns.map((col, cIdx) => {
                        const cellVal = row[col.id] !== undefined ? row[col.id] : '';

                        // Kolom No
                        if (cIdx === 0 && (col.id === 'col_no' || col.label.toLowerCase() === 'no' || col.label.toLowerCase() === 'no.')) {
                          return (
                            <td key={col.id} className="py-2 px-2 text-center font-bold border-r border-slate-900 w-10">
                              {rIdx + 1}
                            </td>
                          );
                        }

                        // PILIHAN 1: Kolom Checklist (Centang / Silang / N/A) — Persis Gambar 1
                        if (col.type === 'checklist') {
                          return (
                            <td key={col.id} className="py-1 px-1.5 text-center border-r border-slate-900 w-28">
                              {paperEditMode ? (
                                <select
                                  value={cellVal || '-'}
                                  onChange={(e) => handleUpdateCell(rIdx, col.id, e.target.value)}
                                  className={`w-full py-1 px-1.5 rounded text-xs font-bold text-center border cursor-pointer shadow-2xs transition ${
                                    cellVal === '✓'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300 font-extrabold'
                                      : cellVal === '✕' || cellVal === 'X'
                                      ? 'bg-rose-50 text-rose-700 border-rose-300 font-extrabold'
                                      : cellVal === 'N/A'
                                      ? 'bg-slate-100 text-slate-700 border-slate-300 font-bold'
                                      : 'bg-white text-slate-600 border-slate-300'
                                  }`}
                                >
                                  <option value="-">-</option>
                                  <option value="✓">✓</option>
                                  <option value="✕">✕</option>
                                  <option value="N/A">N/A</option>
                                </select>
                              ) : (
                                <span className={`font-bold text-xs ${
                                  cellVal === '✓' ? 'text-emerald-700 font-extrabold' :
                                  cellVal === '✕' || cellVal === 'X' ? 'text-rose-700 font-extrabold' :
                                  cellVal === 'N/A' ? 'text-slate-600 font-bold' : 'text-slate-400'
                                }`}>
                                  {cellVal || '-'}
                                </span>
                              )}
                            </td>
                          );
                        }

                        // PILIHAN 3: Kolom Kalender (Date Picker)
                        if (col.type === 'date') {
                          return (
                            <td key={col.id} className="py-1 px-1.5 text-center border-r border-slate-900 w-36">
                              {paperEditMode ? (
                                <input
                                  type="date"
                                  value={cellVal || ''}
                                  onChange={(e) => handleUpdateCell(rIdx, col.id, e.target.value)}
                                  className="w-full px-1.5 py-0.5 border border-slate-300 rounded text-xs font-mono text-center bg-white focus:ring-1 focus:ring-blue-500 cursor-pointer"
                                />
                              ) : (
                                <span className="font-mono text-xs text-center block">
                                  {cellVal || '-'}
                                </span>
                              )}
                            </td>
                          );
                        }

                        // PILIHAN 2: Kolom Isi Catatan / Teks / Number
                        return (
                          <td key={col.id} className="py-1.5 px-2.5 border-r border-slate-900 font-medium">
                            {paperEditMode ? (
                              <input
                                type={col.type === 'number' ? 'number' : 'text'}
                                value={cellVal}
                                onChange={(e) => handleUpdateCell(rIdx, col.id, e.target.value)}
                                placeholder={`Isi ${col.label}...`}
                                className="w-full px-1 py-0.5 border-b border-dashed border-slate-300 focus:border-blue-500 focus:outline-none bg-transparent text-xs"
                              />
                            ) : (
                              <span>{cellVal || '-'}</span>
                            )}
                          </td>
                        );
                      })}

                      {/* Aksi Baris Langsung pada Kertas */}
                      {paperEditMode && (
                        <td className="py-1 px-1 text-center border-r border-slate-900 whitespace-nowrap print:hidden">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAddRow(rIdx)}
                              title="Sisipkan baris baru di bawah"
                              className="p-1 rounded hover:bg-blue-100 text-blue-600 transition cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRow(rIdx)}
                              title="Hapus baris pemeriksaan ini"
                              className="p-1 rounded hover:bg-rose-100 text-rose-600 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 4. FOOTER NOTE */}
            <div className="mt-3 text-[11px] text-slate-700 italic">
              {paperEditMode ? (
                <input
                  type="text"
                  value={formSchema.footerNote || ''}
                  onChange={(e) => setFormSchema({ ...formSchema, footerNote: e.target.value })}
                  placeholder="Note : List dapat disesuaikan dengan kontrak pelanggan..."
                  className="w-full border-b border-dashed border-slate-300 pb-0.5 bg-transparent focus:outline-none"
                />
              ) : (
                <div>{formSchema.footerNote || 'Note : List dapat disesuaikan dengan kontrak pelanggan'}</div>
              )}
            </div>

            {/* 5. TANDA TANGAN PENGESAHAN (SIGNATURES BLOCK PERSIS DOKUMEN ASLI) */}
            <div className="grid grid-cols-2 gap-12 mt-10 text-xs text-center font-bold text-slate-900">
              {/* Kolom Pemeriksa */}
              <div className="space-y-16">
                <div>
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.inspectorLabel ?? 'Inspected by / Diperiksa Oleh'}
                      onChange={(e) => setFormSchema({ ...formSchema, inspectorLabel: e.target.value })}
                      placeholder="Inspected by / Diperiksa Oleh"
                      className="text-center font-bold text-xs text-slate-900 border-b border-dashed border-slate-300 hover:border-blue-400 focus:border-blue-500 bg-transparent focus:outline-none w-full py-0.5"
                      title="Klik untuk mengedit label pemeriksa"
                    />
                  ) : (
                    <div>{formSchema.inspectorLabel || 'Inspected by / Diperiksa Oleh'}</div>
                  )}
                </div>
                <div className="border-t border-slate-900 pt-1.5 inline-block min-w-[220px]">
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.inspectorTitle ?? 'HES Field Officer'}
                      onChange={(e) => setFormSchema({ ...formSchema, inspectorTitle: e.target.value })}
                      placeholder="HES Field Officer"
                      className="text-center font-bold text-xs text-slate-900 border-b border-dashed border-slate-300 hover:border-blue-400 focus:border-blue-500 bg-transparent focus:outline-none w-full py-0.5"
                      title="Klik untuk mengedit jabatan pemeriksa"
                    />
                  ) : (
                    <span>{formSchema.inspectorTitle || 'HES Field Officer'}</span>
                  )}
                </div>
              </div>

              {/* Kolom Mengetahui / Penyetuju */}
              <div className="space-y-16">
                <div>
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.approverLabel ?? 'Acknowledged by / Diketahui Oleh'}
                      onChange={(e) => setFormSchema({ ...formSchema, approverLabel: e.target.value })}
                      placeholder="Acknowledged by / Diketahui Oleh"
                      className="text-center font-bold text-xs text-slate-900 border-b border-dashed border-slate-300 hover:border-blue-400 focus:border-blue-500 bg-transparent focus:outline-none w-full py-0.5"
                      title="Klik untuk mengedit label yang mengetahui"
                    />
                  ) : (
                    <div>{formSchema.approverLabel || 'Acknowledged by / Diketahui Oleh'}</div>
                  )}
                </div>
                <div className="border-t border-slate-900 pt-1.5 inline-block min-w-[220px]">
                  {paperEditMode ? (
                    <input
                      type="text"
                      value={formSchema.approverTitle ?? 'Tool Pusher'}
                      onChange={(e) => setFormSchema({ ...formSchema, approverTitle: e.target.value })}
                      placeholder="Tool Pusher"
                      className="text-center font-bold text-xs text-slate-900 border-b border-dashed border-slate-300 hover:border-blue-400 focus:border-blue-500 bg-transparent focus:outline-none w-full py-0.5"
                      title="Klik untuk mengedit jabatan yang mengetahui"
                    />
                  ) : (
                    <span>{formSchema.approverTitle || 'Tool Pusher'}</span>
                  )}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════
          3. MODAL: PUBLISH FORM CONFIRMATION
      ══════════════════════════════════════════════════════════════ */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Send className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  Terbitkan Master Formulir?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Formulir akan berstatus <strong className="text-emerald-600">Aktif</strong> dan langsung keluar di Dashboard untuk diisi oleh kru di seluruh 20 Rig.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1">
              <div><strong>Nama Form:</strong> {formSchema.formName || formSchema.formTitle}</div>
              <div><strong>Kode Dokumen:</strong> {formSchema.formCode}</div>
              <div><strong>Struktur Grid:</strong> {leafColumns.length} Kolom ({isMultiLevel ? 'Bertingkat' : 'Standar'}) • {formSchema.rows.length} Baris Data</div>
            </div>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowPublishModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => handleSaveForm('Aktif')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/30 transition cursor-pointer"
              >
                {isSaving ? 'Menyimpan...' : 'Ya, Terbitkan ke Seluruh Rig'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════
          4. MODAL: RAW UNIVERSAL JSON SCHEMA
      ══════════════════════════════════════════════════════════════ */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <Code2 className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                  Universal JSON Schema
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowJsonModal(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-950 text-slate-200 p-4 rounded-xl font-mono text-xs border border-slate-800 custom-scrollbar">
              <pre>{JSON.stringify(formSchema, null, 2)}</pre>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-slate-400 font-mono">
                layout_type: "universal_grid"
              </span>
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Tersalin!' : 'Salin JSON'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
