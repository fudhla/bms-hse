import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FilePlus2,
  Plus,
  Search,
  Code2,
  Sliders,
  CheckCircle2,
  Clock,
  Trash2,
  Eye,
  EyeOff,
  Settings,
  Layers,
  Sparkles,
  Info,
  X,
  Archive,
  RotateCcw,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Lock,
  Filter,
  Printer,
  UploadCloud,
  FileSpreadsheet,
  FileText,
  Wand2,
  ArrowRight,
  Bot,
  PenTool
} from 'lucide-react';
import {
  ensureUniversalGrid,
  getLeafColumns,
  hasMultiLevelHeaders
} from './AIFormBuilder';
import { isLegacyForm } from '../../constants/legacyForms';
import { BESMINDO_OFFICIAL_TEMPLATES } from '../../utils/aiRigHseEngine';

export const MASTER_FORMS_STORAGE_KEY = 'bms_master_forms_v1';

// 9 Formulir Standar K3 Resmi PT Besmindo yang dikelola langsung di Kelola Master
export const OFFICIAL_9_MASTER_FORMS = [
  {
    id: 'apar',
    ...BESMINDO_OFFICIAL_TEMPLATES.apar,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.apar.formTitle || BESMINDO_OFFICIAL_TEMPLATES.apar.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.apar.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'apd',
    ...BESMINDO_OFFICIAL_TEMPLATES.apd,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.apd.formTitle || BESMINDO_OFFICIAL_TEMPLATES.apd.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.apd.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'eyewash',
    ...BESMINDO_OFFICIAL_TEMPLATES.eyewash,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.eyewash.formTitle || BESMINDO_OFFICIAL_TEMPLATES.eyewash.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.eyewash.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'firstaid',
    ...BESMINDO_OFFICIAL_TEMPLATES.firstaid,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.firstaid.formTitle || BESMINDO_OFFICIAL_TEMPLATES.firstaid.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.firstaid.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'harness',
    ...BESMINDO_OFFICIAL_TEMPLATES.harness,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.harness.formTitle || BESMINDO_OFFICIAL_TEMPLATES.harness.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.harness.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'oxigent',
    ...BESMINDO_OFFICIAL_TEMPLATES.oxigent,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.oxigent.formTitle || BESMINDO_OFFICIAL_TEMPLATES.oxigent.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.oxigent.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'scba',
    ...BESMINDO_OFFICIAL_TEMPLATES.scba,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.scba.formTitle || BESMINDO_OFFICIAL_TEMPLATES.scba.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.scba.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'spillkit',
    ...BESMINDO_OFFICIAL_TEMPLATES.spillkit,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.spillkit.formTitle || BESMINDO_OFFICIAL_TEMPLATES.spillkit.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.spillkit.rows || [],
    updatedAt: '2026-11-13'
  },
  {
    id: 'stretcher',
    ...BESMINDO_OFFICIAL_TEMPLATES.stretcher,
    formTitle: BESMINDO_OFFICIAL_TEMPLATES.stretcher.formTitle || BESMINDO_OFFICIAL_TEMPLATES.stretcher.formName,
    status: 'Aktif',
    isStandardOfficial: true,
    fields: BESMINDO_OFFICIAL_TEMPLATES.stretcher.rows || [],
    updatedAt: '2026-11-13'
  }
];

export default function FormBuilderIndex() {
  const navigate = useNavigate();
  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'Aktif' | 'Draft' | 'Diarsipkan'
  const [selectedJsonForm, setSelectedJsonForm] = useState(null);
  const [previewPaperForm, setPreviewPaperForm] = useState(null);
  const [notification, setNotification] = useState(null);

  // ── STATE KHUSUS MODAL PILIHAN METODE BUAT FORM (2 PILIHAN: AI PROMPT vs UPLOAD DOKUMEN) ──
  const [showCreateChoiceModal, setShowCreateChoiceModal] = useState(false);

  // ── STATE KHUSUS HARD DELETE BERPENGAMAN (PASSWORD PROTECTED) ──
  const [hardDeleteTarget, setHardDeleteTarget] = useState(null);
  const [adminPassword, setAdminPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  const showToast = (msg) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  // ── HELPER: GABUNGKAN 9 FORMULIR STANDAR RESMI DENGAN PERUBAHAN/FORM KUSTOM ──
  const mergeWithOfficialForms = (savedList = []) => {
    const savedMap = new Map();
    (savedList || []).forEach(f => {
      const idKey = (f.id || '').toLowerCase();
      const codeKey = (f.formCode || f.code || '').toLowerCase();
      if (idKey) savedMap.set(idKey, f);
      if (codeKey) savedMap.set(codeKey, f);
    });

    // 1. Masukkan 9 formulir resmi (jika ada editan dari admin di savedList, gunakan versi terbaru tersebut)
    const mergedOfficial = OFFICIAL_9_MASTER_FORMS.map(official => {
      const idKey = official.id.toLowerCase();
      const codeKey = official.formCode.toLowerCase();
      const saved = savedMap.get(idKey) || savedMap.get(codeKey);
      if (saved) {
        return {
          ...official,
          ...saved,
          isStandardOfficial: true
        };
      }
      return official;
    });

    // 2. Masukkan formulir kustom buatan admin (AI / Upload / Blank)
    const officialIdSet = new Set(OFFICIAL_9_MASTER_FORMS.map(o => o.id.toLowerCase()));
    const officialCodeSet = new Set(OFFICIAL_9_MASTER_FORMS.map(o => o.formCode.toLowerCase()));

    const customOnly = (savedList || []).filter(f => {
      const idKey = (f.id || '').toLowerCase();
      const codeKey = (f.formCode || f.code || '').toLowerCase();
      return !officialIdSet.has(idKey) && !officialCodeSet.has(codeKey);
    });

    return [...mergedOfficial, ...customOnly];
  };

  // ── 1. SINKRONISASI DATA FORMULIR DARI BACKEND API & LOCAL STORAGE ──
  const fetchForms = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/form-templates');
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const combined = mergeWithOfficialForms(json.data);
        setForms(combined);
        localStorage.setItem(MASTER_FORMS_STORAGE_KEY, JSON.stringify(combined));
      } else {
        // Fallback local storage
        const saved = localStorage.getItem(MASTER_FORMS_STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];
        const combined = mergeWithOfficialForms(Array.isArray(parsed) ? parsed : []);
        setForms(combined);
        localStorage.setItem(MASTER_FORMS_STORAGE_KEY, JSON.stringify(combined));
      }
    } catch (err) {
      console.warn('Gagal fetch form templates dari server, membaca cache:', err.message);
      const saved = localStorage.getItem(MASTER_FORMS_STORAGE_KEY);
      const parsed = saved ? JSON.parse(saved) : [];
      const combined = mergeWithOfficialForms(Array.isArray(parsed) ? parsed : []);
      setForms(combined);
      localStorage.setItem(MASTER_FORMS_STORAGE_KEY, JSON.stringify(combined));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchForms();
  }, []);

  // ── 2. FILTER & PENCARIAN (SELURUH 9 MASTER RESMI & KUSTOM) ──
  const filteredForms = forms.filter((f) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch = (
      (f.formCode || '').toLowerCase().includes(q) ||
      (f.formName || f.formTitle || '').toLowerCase().includes(q) ||
      (f.category || '').toLowerCase().includes(q)
    );

    // Jika filter 'all', hanya tampilkan formulir aktif dan draft (formulir yang diarsipkan strictly masuk ke tab arsip)
    if (statusFilter === 'all') return matchesSearch && f.status !== 'Diarsipkan';
    return matchesSearch && f.status === statusFilter;
  });

  // Hitung jumlah per status (seluruh master form)
  const countAktif = forms.filter((f) => f.status === 'Aktif').length;
  const countDraft = forms.filter((f) => f.status === 'Draft').length;
  const countArchived = forms.filter((f) => f.status === 'Diarsipkan').length;

  // ── 3. AKSI FORMULIR (CREATE, EDIT, UPLOAD EXCEL/PDF, ARCHIVE, RESTORE) ──
  const handleCreateNewForm = () => {
    setShowCreateChoiceModal(true);
  };

  const handleSelectCreateMode = (mode) => {
    setShowCreateChoiceModal(false);
    navigate(`/admin/form-builder/create?mode=${mode}`);
  };

  const handleOpenPaperPreview = (item) => {
    const normalized = ensureUniversalGrid(item);
    setPreviewPaperForm(normalized);
  };

  const handleEditForm = (item) => {
    navigate('/admin/form-builder/create', { state: { editForm: item } });
  };

  const handleArchiveForm = async (id, name) => {
    if (window.confirm(`Arsipkan master form "${name}"?\n\nFormulir ini akan dinonaktifkan dari layar Dashboard seluruh Rig, tetapi data laporan inspeksi sebelumnya tetap aman tersimpan.`)) {
      setForms((prev) => {
        const updated = prev.map((f) => f.id === id ? { ...f, status: 'Diarsipkan' } : f);
        localStorage.setItem(MASTER_FORMS_STORAGE_KEY, JSON.stringify(updated));
        return updated;
      });

      try {
        await fetch(`/api/form-templates/${id}/archive`, { method: 'PUT' });
      } catch (e) {
        console.warn('API archive warning:', e.message);
      }
      showToast(`Master form "${name}" berhasil diarsipkan dan dinonaktifkan dari dashboard Rig.`);
    }
  };

  const handleRestoreForm = async (id, name) => {
    setForms((prev) => {
      const updated = prev.map((f) => f.id === id ? { ...f, status: 'Aktif' } : f);
      localStorage.setItem(MASTER_FORMS_STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });

    try {
      await fetch(`/api/form-templates/${id}/restore`, { method: 'PUT' });
    } catch (e) {
      console.warn('API restore warning:', e.message);
    }
    showToast(`Master form "${name}" diaktifkan kembali dan kini muncul di dashboard Rig.`);
  };

  // ── 4. LOGIKA HARD DELETE BERPENGAMAN (PASSWORD PROTECTED) ──
  const openHardDeleteModal = (item) => {
    setHardDeleteTarget(item);
    setAdminPassword('');
    setShowPassword(false);
    setDeleteError('');
    setIsDeleting(false);
  };

  const closeHardDeleteModal = () => {
    if (isDeleting) return;
    setHardDeleteTarget(null);
    setAdminPassword('');
    setShowPassword(false);
    setDeleteError('');
    setIsDeleting(false);
  };

  const handleExecuteHardDelete = async (e) => {
    if (e) e.preventDefault();
    if (!hardDeleteTarget) return;

    if (!adminPassword.trim()) {
      setDeleteError('Sandi Administrator wajib diisi!');
      return;
    }

    setIsDeleting(true);
    setDeleteError('');

    try {
      const res = await fetch(`/api/form-templates/${hardDeleteTarget.id}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-password': adminPassword.trim()
        },
        body: JSON.stringify({ admin_password: adminPassword.trim() })
      });

      const data = await res.json();

      if (res.ok && data.success) {
        // Hapus dari state form lokal dan localStorage
        const updated = forms.filter((f) => f.id !== hardDeleteTarget.id);
        setForms(updated);
        localStorage.setItem(MASTER_FORMS_STORAGE_KEY, JSON.stringify(updated));

        showToast(`✓ Master form "${hardDeleteTarget.formName || hardDeleteTarget.formTitle}" BERHASIL DIHAPUS PERMANEN.`);
        closeHardDeleteModal();
      } else {
        setDeleteError(data.message || 'Gagal menghapus formulir. Pastikan sandi Administrator benar.');
      }
    } catch (err) {
      setDeleteError('Terjadi kesalahan jaringan atau server: ' + err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 font-sans">
      
      {/* ── NOTIFIKASI TOAST ── */}
      {notification && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 dark:bg-slate-800 text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center space-x-2 animate-bounce">
          <Info className="w-4 h-4 text-cyan-400" />
          <span>{notification}</span>
        </div>
      )}

      {/* ── 1. HEADER BANNER HALAMAN (EXECUTIVE-GRADE DESIGN) ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1.5 flex-1 min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Kelola Master Formulir K3
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              Pusat pengelolaan master formulir inspeksi K3 PT Besmindo (9 Formulir Standar K3 &amp; Formulir Kustom). Anda dapat memodifikasi struktur, menambah kolom, baris, dan mengonfigurasi seluruh formulir.
            </p>
          </div>

          {/* Tombol Buat Form Baru */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleCreateNewForm}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white text-xs sm:text-sm font-bold shadow-md shadow-blue-600/25 transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Buat Form Baru</span>
            </button>
          </div>
        </div>

        {/* ── STATISTIK CEPAT MASTER FORM ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
          <div 
            onClick={() => setStatusFilter('all')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 hover:bg-slate-100/60'
            }`}
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Semua Form</span>
            <div className="text-xl font-black text-slate-900 dark:text-white mt-0.5">{forms.length} Template</div>
          </div>

          <div 
            onClick={() => setStatusFilter('Aktif')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              statusFilter === 'Aktif'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 hover:bg-slate-100/60'
            }`}
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Status Aktif (Rig)</span>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              {countAktif} Form
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('Draft')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              statusFilter === 'Draft'
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 hover:bg-slate-100/60'
            }`}
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Status Draft</span>
            <div className="text-xl font-black text-amber-600 dark:text-amber-400 mt-0.5">
              {countDraft} Form
            </div>
          </div>

          <div 
            onClick={() => setStatusFilter('Diarsipkan')}
            className={`p-3 rounded-xl border transition cursor-pointer ${
              statusFilter === 'Diarsipkan'
                ? 'bg-slate-200 dark:bg-slate-800 border-slate-400 dark:border-slate-700'
                : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 hover:bg-slate-100/60'
            }`}
          >
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Diarsipkan (Soft-Delete)</span>
            <div className="text-xl font-black text-slate-600 dark:text-slate-400 mt-0.5">
              {countArchived} Form
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. BAR PENCARIAN & FILTER TAB STATUS ── */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-3 bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
        
        {/* Input Pencarian */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari kode atau nama formulir..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              statusFilter === 'all'
                ? 'bg-blue-600 text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Semua ({countAktif + countDraft})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Aktif')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              statusFilter === 'Aktif'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Aktif ({countAktif})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Draft')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              statusFilter === 'Draft'
                ? 'bg-amber-600 text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Draft ({countDraft})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('Diarsipkan')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
              statusFilter === 'Diarsipkan'
                ? 'bg-slate-700 text-white shadow-2xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
            }`}
          >
            Diarsipkan ({countArchived})
          </button>
        </div>

        <div className="text-xs text-slate-500 dark:text-slate-400 self-end md:self-auto font-medium">
          Menampilkan <strong className="text-slate-900 dark:text-white">{filteredForms.length}</strong> formulir
        </div>
      </div>

      {/* ── 3. TABEL MASTER FORMULIR ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
                <th className="py-3.5 px-4 sm:px-6">Kode Dokumen</th>
                <th className="py-3.5 px-4 sm:px-6">Nama Formulir</th>
                <th className="py-3.5 px-4 sm:px-6">Kategori &amp; Struktur</th>
                <th className="py-3.5 px-4 sm:px-6 text-center">Status</th>
                <th className="py-3.5 px-4 sm:px-6 text-center">Aksi Manajemen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-300">
              {filteredForms.length > 0 ? (
                filteredForms.map((item) => {
                  const isAktif = item.status === 'Aktif';
                  const isArchived = item.status === 'Diarsipkan';

                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isArchived 
                          ? 'bg-slate-50/50 dark:bg-slate-950/40 opacity-70 hover:opacity-100' 
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Kolom 1: Kode Form */}
                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap">
                        <span className="font-mono font-bold text-xs px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                          {item.formCode}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1">v{item.version || '1.0'}</div>
                      </td>

                      {/* Kolom 2: Nama Form */}
                      <td className="py-4 px-4 sm:px-6">
                        <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{item.formName || item.formTitle}</span>
                          {item.isStandardOfficial && (
                            <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                              Standar K3
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                          {item.description || 'Formulir inspeksi K3 teknis rig PT Besmindo'}
                        </p>
                      </td>

                      {/* Kolom 3: Kategori & Struktur Fields */}
                      <td className="py-4 px-4 sm:px-6 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-cyan-400 border border-blue-200/60 dark:border-blue-900/60">
                          <Layers className="w-3 h-3" />
                          <span>{item.category || 'Inspeksi K3'}</span>
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {(item.rows?.length || item.fields?.length || 0)} Parameter Pemeriksaan
                        </div>
                      </td>

                      {/* Kolom 4: Status */}
                      <td className="py-4 px-4 sm:px-6 text-center whitespace-nowrap">
                        {isAktif ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Aktif</span>
                          </span>
                        ) : isArchived ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full border border-slate-300 dark:border-slate-700">
                            <Archive className="w-3.5 h-3.5" />
                            <span>Diarsipkan</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-800">
                            <Clock className="w-3.5 h-3.5" />
                            <span>Draft</span>
                          </span>
                        )}
                      </td>

                      {/* Kolom 5: Aksi */}
                      <td className="py-4 px-4 sm:px-6 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center space-x-1">
                          {/* Tombol Konfigurasi / Edit di AIFormBuilder */}
                          <button
                            type="button"
                            onClick={() => handleEditForm(item)}
                            title="Konfigurasi & Edit Struktur Form"
                            className="p-2 rounded-xl text-slate-600 hover:text-emerald-600 hover:bg-emerald-50 dark:text-slate-400 dark:hover:text-emerald-400 dark:hover:bg-slate-800 transition cursor-pointer"
                          >
                            <Sliders className="w-4 h-4" />
                          </button>

                          {/* Tombol Arsip vs (Pulihkan + Hapus Permanen) */}
                          {isArchived ? (
                            <>
                              {/* 1. Ikon Pulihkan (Restore - Hijau/Emerald) */}
                              <button
                                type="button"
                                onClick={() => handleRestoreForm(item.id, item.formName || item.formTitle)}
                                title="Pulihkan Master Form ke Status Aktif"
                                className="p-2 rounded-xl text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40 transition cursor-pointer"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>

                              {/* 2. Ikon Hapus Permanen (Trash2 - Merah Terang) */}
                              <button
                                type="button"
                                onClick={() => openHardDeleteModal(item)}
                                title="Hapus Master Form Permanen (Wajib Sandi Admin)"
                                className="p-2 rounded-xl text-rose-600 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 transition cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            /* Form Aktif atau Draft HANYA memiliki tombol arsip / soft-delete */
                            <button
                              type="button"
                              onClick={() => handleArchiveForm(item.id, item.formName || item.formTitle)}
                              title="Arsipkan Formulir (Nonaktifkan dari Seluruh Rig)"
                              className="p-2 rounded-xl text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:text-slate-400 dark:hover:text-amber-400 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5} className="py-14 text-center text-slate-400 dark:text-slate-500">
                    <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-cyan-400 flex items-center justify-center mx-auto mb-3 shadow-xs">
                      <FilePlus2 className="w-6 h-6" />
                    </div>
                    <p className="font-bold text-sm text-slate-800 dark:text-slate-200">Tidak Ada Formulir Ditemukan</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
                      Tidak ada master formulir K3 yang sesuai dengan kriteria pencarian atau filter status yang dipilih.
                    </p>
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={handleCreateNewForm}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        <span>+ Buat Formulir Baru</span>
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── 4. MODAL PRATINJAU DOKUMEN RESMI PT BESMINDO (AUTHENTIC PDF PAPER PREVIEW) ── */}
      {previewPaperForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-6xl shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between px-6 py-3.5 border-b border-slate-800 bg-slate-900/90 text-white">
              <div className="flex items-center space-x-3">
                <div className="p-2 rounded-xl bg-blue-600/20 text-cyan-400 border border-blue-500/30">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-sm text-white">
                      {previewPaperForm.formName || previewPaperForm.formTitle}
                    </h3>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-cyan-300 border border-slate-700">
                      {previewPaperForm.formCode}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-medium">
                      {previewPaperForm.orientation === 'landscape' ? 'A4 Landscape' : 'A4 Portrait'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Pratinjau fisik lembar formulir K3 resmi PT Besmindo Materi Sewatama
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition cursor-pointer"
                  title="Cetak lembar formulir fisik"
                >
                  <Printer className="w-3.5 h-3.5 text-slate-400" />
                  <span>Cetak PDF</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = previewPaperForm;
                    setPreviewPaperForm(null);
                    navigate('/admin/form-builder/create', { state: { editForm: target } });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
                  title="Buka dan edit formulir di form builder"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Edit di Builder</span>
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewPaperForm(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Paper Canvas */}
            <div className="flex-1 overflow-auto p-4 sm:p-8 bg-slate-950 custom-scrollbar">
              <div
                id="besmindo-print-paper"
                className={`bg-white text-slate-900 border-2 border-slate-900 shadow-2xl rounded-sm p-6 sm:p-8 font-sans mx-auto transition-all ${
                  previewPaperForm.orientation === 'landscape'
                    ? 'min-w-[1050px] max-w-[1250px]'
                    : 'w-full max-w-[820px] min-w-[700px]'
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

                  {/* Kolom Tengah: Judul Dokumen (2 Baris: Judul Resmi Huruf Kapital & Subjudul Bahasa Indonesia) */}
                  <div className="col-span-6 border-r-2 border-slate-900 p-2.5 text-center flex flex-col items-center justify-center">
                    <div className="text-sm sm:text-base font-black text-slate-900 uppercase tracking-wide my-0.5">
                      {previewPaperForm.formName || previewPaperForm.formTitle}
                    </div>
                    <div className="text-[10px] text-slate-600 italic mt-0.5">
                      {previewPaperForm.subtitle || 'Lembar Pemeriksaan Keselamatan & Kelaikan Teknis K3 Rig'}
                    </div>
                  </div>

                  {/* Kolom Kanan: Nomor Dokumen, Revisi & Tanggal Efektif */}
                  <div className="col-span-3 text-[10px] flex flex-col justify-between">
                    <div className="p-1.5 border-b border-slate-900 flex items-center justify-between">
                      <span className="font-bold text-slate-600">No Formulir :</span>
                      <span className="font-mono font-bold text-slate-900">{previewPaperForm.formCode}</span>
                    </div>
                    <div className="p-1.5 border-b border-slate-900 flex items-center justify-between">
                      <span className="font-bold text-slate-600">No. Revisi :</span>
                      <span className="font-mono font-bold text-slate-900">{previewPaperForm.revision || '00'}</span>
                    </div>
                    <div className="p-1.5 flex items-center justify-between">
                      <span className="font-bold text-slate-600">Tanggal Efektif :</span>
                      <span className="font-mono text-slate-900">{previewPaperForm.effectiveDate || '2026-01-01'}</span>
                    </div>
                  </div>
                </div>

                {/* 2. PARAMETER METADATA BOX */}
                <div className="my-4 text-xs font-semibold space-y-1.5">
                  {(Array.isArray(previewPaperForm.headerFields) && previewPaperForm.headerFields.length > 0
                    ? previewPaperForm.headerFields
                    : [
                        { id: 'hf_1', label: 'Date of Inspection / Tgl Pemeriksaan :', type: 'date', value: new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) },
                        { id: 'hf_2', label: 'Last Inspection / Pemeriksaan Terakhir :', type: 'date', value: '15/10/2026' },
                        { id: 'hf_3', label: 'Rig No / Dept. :', type: 'text', value: previewPaperForm.rigName || '' }
                      ]
                  ).map((hf, hfIdx) => (
                    <div key={hf.id || hfIdx} className="grid grid-cols-12 items-center">
                      <span className="col-span-4 text-slate-800">{hf.label}</span>
                      <span className="col-span-4 font-mono text-xs border-b border-slate-400 pb-0.5 min-h-[1.25rem] inline-block">
                        {hf.value || (hf.type === 'date' ? new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' }) : '')}
                      </span>
                    </div>
                  ))}
                  {previewPaperForm.legendText && (
                    <div className="inline-flex items-center gap-3 px-3 py-1 mt-2 border border-slate-900 rounded text-[11px] font-bold">
                      <span>{previewPaperForm.legendText}</span>
                    </div>
                  )}
                </div>

                {/* 3. TABEL DINAMIS PERSIS DOKUMEN PDF */}
                {(() => {
                  const leafCols = getLeafColumns(previewPaperForm.columns);
                  const isMulti = hasMultiLevelHeaders(previewPaperForm.columns);

                  return (
                    <div className="overflow-x-auto border-2 border-slate-900">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          {isMulti ? (
                            <>
                              {/* Baris 1: Parent Headers */}
                              <tr className="bg-slate-200 text-slate-900 font-bold border-b-2 border-slate-900 text-[11px]">
                                {previewPaperForm.columns.map((col, cIdx) => {
                                  if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                                    return (
                                      <th
                                        key={col.id || cIdx}
                                        colSpan={col.subColumns.length}
                                        className="py-2 px-2.5 text-center border-r border-slate-900 uppercase"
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
                                      className="py-2.5 px-3 align-middle border-r border-slate-900 uppercase font-bold"
                                    >
                                      {col.label}
                                    </th>
                                  );
                                })}
                              </tr>

                              {/* Baris 2: Sub-columns */}
                              <tr className="bg-slate-100 text-slate-900 font-bold border-b-2 border-slate-900 text-[10px]">
                                {previewPaperForm.columns.map((col) => {
                                  if (Array.isArray(col.subColumns) && col.subColumns.length > 0) {
                                    return col.subColumns.map((sub, sIdx) => (
                                      <th
                                        key={sub.id || sIdx}
                                        className="py-1 px-2 text-center border-r border-slate-900 uppercase"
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
                            /* Single Level Header */
                            <tr className="bg-slate-200 text-slate-900 font-bold border-b-2 border-slate-900 text-[11px]">
                              {previewPaperForm.columns.map((col, cIdx) => (
                                <th
                                  key={col.id || cIdx}
                                  style={{ width: col.width }}
                                  className="py-2.5 px-3 border-r border-slate-900 uppercase font-bold"
                                >
                                  {col.label}
                                </th>
                              ))}
                            </tr>
                          )}
                        </thead>

                        {/* Body Table */}
                        <tbody className="divide-y divide-slate-900 text-slate-900">
                          {previewPaperForm.rows.map((row, rIdx) => (
                            <tr key={row.id || rIdx} className="hover:bg-slate-50 transition-colors">
                              {leafCols.map((col, cIdx) => {
                                const cellVal = row[col.id] !== undefined ? row[col.id] : '';

                                if (cIdx === 0 && (col.id === 'col_no' || col.label.toLowerCase() === 'no' || col.label.toLowerCase() === 'no.')) {
                                  return (
                                    <td key={col.id} className="py-2 px-2 text-center font-bold border-r border-slate-900 w-10">
                                      {rIdx + 1}
                                    </td>
                                  );
                                }

                                if (col.type === 'checklist') {
                                  return (
                                    <td key={col.id} className="py-1.5 px-1.5 text-center border-r border-slate-900 font-bold">
                                      {cellVal === 'X' ? (
                                        <span className="text-rose-600 font-black">X</span>
                                      ) : (
                                        <span className="text-emerald-700 font-black">{cellVal || '√'}</span>
                                      )}
                                    </td>
                                  );
                                }

                                return (
                                  <td key={col.id} className="py-1.5 px-2.5 border-r border-slate-900 font-medium">
                                    {cellVal || '-'}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* 4. FOOTER NOTE */}
                <div className="mt-3 text-[11px] text-slate-700 italic">
                  {previewPaperForm.footerNote || 'Note : List dapat disesuaikan dengan kontrak pelanggan / SOP Rig'}
                </div>

                {/* 5. TANDA TANGAN RESMI */}
                <div className="grid grid-cols-2 gap-12 mt-10 text-xs text-center font-bold text-slate-900">
                  <div className="space-y-16">
                    <div>{previewPaperForm.inspectorLabel || 'Inspected by / Diperiksa Oleh'}</div>
                    <div className="border-t border-slate-900 pt-1.5 inline-block min-w-[220px]">
                      {previewPaperForm.inspectorTitle || 'HES Field Officer'}
                    </div>
                  </div>
                  <div className="space-y-16">
                    <div>{previewPaperForm.approverLabel || 'Acknowledged by / Diketahui Oleh'}</div>
                    <div className="border-t border-slate-900 pt-1.5 inline-block min-w-[220px]">
                      {previewPaperForm.approverTitle || 'Tool Pusher'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. MODAL PREVIEW SKEMA JSON DINAMIS ── */}
      {selectedJsonForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4">
          <div className="bg-slate-900 border border-slate-800 text-slate-100 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <div className="flex items-center space-x-2">
                <Code2 className="w-5 h-5 text-cyan-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Skema JSON Master: {selectedJsonForm.formName || selectedJsonForm.formTitle}</h3>
                  <p className="text-[11px] text-slate-400">Kode: {selectedJsonForm.formCode}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJsonForm(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto font-mono text-xs bg-slate-950 custom-scrollbar flex-1">
              <pre className="text-emerald-400 leading-relaxed whitespace-pre-wrap">
                {JSON.stringify(
                  {
                    id: selectedJsonForm.id,
                    formCode: selectedJsonForm.formCode,
                    formName: selectedJsonForm.formName || selectedJsonForm.formTitle,
                    category: selectedJsonForm.category,
                    version: selectedJsonForm.version,
                    status: selectedJsonForm.status,
                    rigStandard: selectedJsonForm.rigStandard,
                    fields: selectedJsonForm.fields
                  },
                  null,
                  2
                )}
              </pre>
            </div>

            <div className="px-6 py-3 bg-slate-900 border-t border-slate-800 flex justify-between items-center">
              <span className="text-[11px] text-slate-400">
                {selectedJsonForm.fields?.length || 0} parameter terkonfigurasi
              </span>
              <button
                type="button"
                onClick={() => setSelectedJsonForm(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. MODAL KONFIRMASI KRITIS: HARD DELETE BERPENGAMAN (PASSWORD PROTECTED) ── */}
      {hardDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border-2 border-rose-500/40 dark:border-rose-600/50 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
            {/* Top Red Alert Stripe */}
            <div className="h-1.5 bg-rose-600" />

            <div className="p-6 space-y-5">
              {/* Header Icon + Judul */}
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-2xl bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-400 shrink-0">
                  <ShieldAlert className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 text-[10px] font-black uppercase tracking-wider">
                    <AlertTriangle className="w-3 h-3" />
                    <span>Tindakan Permanen &amp; Kritis</span>
                  </div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                    Hapus Master Form Permanen?
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Tindakan ini tidak dapat dibatalkan. Formulir akan dihapus selamanya dari database sistem.
                  </p>
                </div>
              </div>

              {/* Rincian Target Form */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono font-bold text-slate-500 dark:text-slate-400">Kode Formulir</span>
                  <span className="font-mono font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs">
                    {hardDeleteTarget.formCode}
                  </span>
                </div>
                <div className="pt-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {hardDeleteTarget.formName || hardDeleteTarget.formTitle}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">
                    {hardDeleteTarget.description || 'Formulir inspeksi keselamatan teknis'}
                  </div>
                </div>
              </div>

              {/* Peringatan Bahaya */}
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-xs text-rose-800 dark:text-rose-300 flex items-start gap-2.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <span>
                  <strong>Peringatan Risiko:</strong> Tindakan ini tidak dapat dibatalkan. Semua riwayat inspeksi yang terkait dengan form ini [<strong>{hardDeleteTarget.formName || hardDeleteTarget.formTitle}</strong>] akan kehilangan referensi strukturnya.
                </span>
              </div>

              {/* Input Sandi Administrator & Form Eksekusi */}
              <form onSubmit={handleExecuteHardDelete} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    Sandi Administrator <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={adminPassword}
                      onChange={(e) => {
                        setAdminPassword(e.target.value);
                        setDeleteError('');
                      }}
                      placeholder="Masukkan Sandi Administrator"
                      autoFocus
                      className="w-full pl-10 pr-10 py-2.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:border-rose-500 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      tabIndex={-1}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Pesan Error Sandi Salah / Gagal */}
                {deleteError && (
                  <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-100 dark:bg-red-950/80 border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 text-xs font-semibold animate-shake">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                    <span>{deleteError}</span>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3">
                  <button
                    type="button"
                    onClick={closeHardDeleteModal}
                    disabled={isDeleting}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={!adminPassword.trim() || isDeleting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white text-xs font-bold shadow-md shadow-rose-600/30 transition disabled:opacity-40 disabled:cursor-not-allowed disabled:transform-none cursor-pointer"
                  >
                    {isDeleting ? (
                      <>
                        <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        <span>Memverifikasi...</span>
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-4 h-4" />
                        <span>Hapus Permanen</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ── 5. MODAL DUA PILIHAN: IMPOR DOKUMEN vs BUAT MANUAL ── */}
      {showCreateChoiceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col">
            
            {/* Header Modal */}
            <div className="p-6 pb-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                    Pilih Metode Pembuatan Formulir K3
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Impor struktur dari berkas dokumen yang sudah ada atau buat formulir inspeksi baru secara manual.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateChoiceModal(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body Dua Pilihan (Card Grid 2 Kolom Simetris) */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-slate-950/40">
              
              {/* KARTU 1 (HIJAU / EMERALD): IMPOR DOKUMEN */}
              <div
                onClick={() => handleSelectCreateMode('upload')}
                className="group relative p-6 rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 dark:hover:border-emerald-500 hover:shadow-xl hover:shadow-emerald-500/10 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shadow-xs">
                      <UploadCloud className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      Impor Dokumen
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-black text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors flex items-center gap-1.5">
                      <span>Upload PDF, Gambar, atau Excel</span>
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                      Unggah dokumen formulir K3 yang sudah ada (.pdf, .jpg/.png, atau .xlsx) untuk dikonversi secara otomatis menjadi formulir digital terstruktur.
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Mendukung berkas PDF, foto dokumen (.jpg/.png), &amp; Excel (.xlsx)</span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Membaca kop dokumen, nomor revisi, dan struktur tabel secara otomatis</span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Hasil ekstraksi tetap dapat disesuaikan langsung sebelum diterbitkan</span>
                    </div>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold transition flex items-center justify-center space-x-2 group-hover:shadow-md group-hover:shadow-emerald-600/25 cursor-pointer"
                  >
                    <span>Upload Dokumen →</span>
                  </button>
                </div>
              </div>

              {/* KARTU 2 (UNGU / INDIGO): BUAT FORMULIR MANUAL */}
              <div
                onClick={() => handleSelectCreateMode('blank')}
                className="group relative p-6 rounded-2xl border-2 border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-500 dark:hover:border-indigo-500 hover:shadow-xl hover:shadow-indigo-500/10 transition-all cursor-pointer flex flex-col justify-between"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shadow-xs">
                      <PenTool className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                      Manual
                    </span>
                  </div>

                  <div>
                    <h4 className="text-base font-black text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center gap-1.5">
                      <span>Buat Formulir Manual</span>
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                      Susun formulir inspeksi dari awal sesuai kebutuhan operasional. Atur sendiri kop dokumen, field header, kolom, dan daftar parameter pemeriksaan.
                    </p>
                  </div>

                  <div className="space-y-2 pt-1">
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Mulai dari lembar kerja standar yang siap dikustomisasi</span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Bebas atur struktur kolom tunggal, grup bertingkat, dan tipe input</span>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>Edit judul, kode dokumen, dan item pemeriksaan langsung di lembar</span>
                    </div>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold transition flex items-center justify-center space-x-2 group-hover:shadow-md group-hover:shadow-indigo-600/25 cursor-pointer"
                  >
                    <span>Mulai Buat Manual →</span>
                  </button>
                </div>
              </div>

            </div>

            {/* Footer Modal */}
            <div className="p-4 bg-slate-100/70 dark:bg-slate-800/50 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <Info className="w-4 h-4 text-blue-500" />
                Semua formulir yang dibuat tersimpan di database dan otomatis tersinkronisasi ke seluruh Rig.
              </span>
              <button
                type="button"
                onClick={() => setShowCreateChoiceModal(false)}
                className="font-bold text-slate-700 dark:text-slate-300 hover:underline cursor-pointer"
              >
                Tutup
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
