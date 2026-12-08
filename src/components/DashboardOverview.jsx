import React, { useState, useEffect } from 'react';
import { 
  ChevronRight,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Calendar,
  Search,
  Filter,
  RefreshCw,
  Building2,
  FileCheck2,
  Clock,
  ArrowRight,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { usePeriod } from '../context/PeriodContext';
import CustomMonthPicker from './CustomMonthPicker';
import { MONTH_NAMES, API_BASE_URL } from '../constants/periodConstants';
import { isLegacyForm, LEGACY_FORM_CODES } from '../constants/legacyForms';
import { readLocalDraft } from '../utils/draftStorage';

export default function DashboardOverview({ onSelectForm }) {
  const { user, token } = useAuth();
  const authToken = token || (typeof window !== 'undefined' ? localStorage.getItem('bms_token') : null);
  const { isDark } = useTheme();

  // Filter Periode Bulan & Tahun dari Global State (PeriodContext)
  const { selectedMonth, setSelectedMonth, selectedYear, setSelectedYear, selectedPeriod, setSelectedPeriod } = usePeriod();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all', 'complete', 'draft', 'incomplete'

  const [loading, setLoading] = useState(true);
  const [overviewData, setOverviewData] = useState(null);
  const [rigData, setRigData] = useState(null);
  const [error, setError] = useState('');
  const [, setLocalSyncTick] = useState(0);

  const isAdmin = user?.role === 'admin';
  const userRigName = user?.rig_name || user?.rig_no || user?.rig || (user?.username?.toUpperCase?.()?.includes('BMS') ? user.username.toUpperCase() : 'BMS 01');

  const monthNames = MONTH_NAMES || [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const fetchOverview = async (silent = false) => {
    if (!silent) {
      setLoading(true);
      setError('');
      // Reset state agar tidak menampilkan data role/periode sebelumnya saat transisi
      setOverviewData(null);
      setRigData(null);
    }

    try {
      const headers = authToken ? { 'Authorization': `Bearer ${authToken}` } : {};
      const monthStr = String(selectedMonth).padStart(2, '0');
      const queryParams = `month=${selectedMonth}&year=${selectedYear}&period=${selectedYear}-${monthStr}`;

      if (isAdmin) {
        // Fetch Matriks Semua Rig untuk Admin
        const res = await fetch(`${API_BASE_URL}/api/inspections/overview?${queryParams}`, {
          cache: 'no-store',
          headers
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Gagal memuat data matriks inspeksi.');
        setOverviewData(data);
      } else {
        // Fetch Status Rig Karyawan Spesifik
        const res = await fetch(`${API_BASE_URL}/api/inspections/overview/${encodeURIComponent(userRigName)}?${queryParams}`, {
          cache: 'no-store',
          headers
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'Gagal memuat data inspeksi Rig.');
        setRigData(data.rig_overview || null);
      }
    } catch (err) {
      console.error('Error fetching overview:', err);
      if (!silent) {
        setError(err.message || 'Gagal terhubung ke backend BMS HSE. Pastikan server Node.js dan MySQL aktif.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    // Panggilan API pertama kali saat halaman dibuka
    fetchOverview();

    const handleRealtimeSync = () => {
      setLocalSyncTick(t => t + 1);
      fetchOverview(true);
    };
    window.addEventListener('bms:data-updated', handleRealtimeSync);
    window.addEventListener('bms:auth-changed', handleRealtimeSync);
    window.addEventListener('storage', handleRealtimeSync);

    // Polling data baru setiap 1 menit (60000 ms)
    const pollingInterval = setInterval(() => {
      fetchOverview(true);
    }, 60000);

    // Cleanup wajib agar tidak dobel request saat pindah halaman
    return () => {
      clearInterval(pollingInterval);
      window.removeEventListener('bms:data-updated', handleRealtimeSync);
      window.removeEventListener('bms:auth-changed', handleRealtimeSync);
      window.removeEventListener('storage', handleRealtimeSync);
    };
  }, [selectedMonth, selectedYear, isAdmin, userRigName, authToken]);

  // Filter Rigs untuk Admin
  const filteredRigs = (overviewData?.rigs || []).filter((r) => {
    const matchesSearch = (r?.rig_name || '').toLowerCase().includes(searchQuery.toLowerCase());
    if (statusFilter === 'complete') return matchesSearch && Boolean(r?.is_complete);
    if (statusFilter === 'draft') return matchesSearch && !r?.is_complete && ((r?.draft_count ?? 0) > 0);
    if (statusFilter === 'incomplete') return matchesSearch && !r?.is_complete;
    return matchesSearch;
  });

  // Summary Admin aman (hitung rig yang benar-benar punya draft aktif, bukan hanya submitted parsial)
  const adminSummary = overviewData?.summary || {};
  const draftRigsCount = adminSummary.draft_rigs
    ?? (overviewData?.rigs || []).filter(r => !r?.is_complete && ((r?.draft_count ?? 0) > 0)).length;

  // Helper untuk memeriksa draft localStorage yang ter-scope ketat per rig, tahun, dan bulan (hanya v2 hasDraft/isDirty)
  const checkLocalDraft = (formKey, formCode = null) => {
    if (typeof window === 'undefined' || !formKey) return false;
    return Boolean(readLocalDraft(formKey, userRigName, selectedYear, selectedMonth, formCode));
  };

  // Metrik aman Rig Karyawan: total forms dinamis dari API master form aktif
  const activeDefs = overviewData?.form_definitions || [];

  // Daftar formulir 100% dinamis dari API backend (hanya form berstatus Aktif)
  // Pisahkan secara TEGAS 3 status: SUBMITTED, DRAFT, dan BELUM DIISI (not_started)
  const safeFormsList = (rigData?.forms && Array.isArray(rigData.forms) && rigData.forms.length > 0)
    ? rigData.forms.map(form => {
        const formId = form?.form_id || form?.id;
        const formCode = form?.form_code || form?.doc_no || form?.docNo;
        const isDynamic = Boolean(form?.is_dynamic);
        const title = form?.title || 'Formulir HSE';
        const docNo = form?.doc_no || form?.docNo || form?.form_code || '-';

        // 1. SUBMITTED: Hanya jika terdapat record di database berstatus submitted / approved / completed
        const hasDbSubmitted = Boolean(
          form?.submission_id && (
            form.status === 'submitted' ||
            form.status_laporan === 'Submitted' ||
            form.status_laporan === 'Approved' ||
            form.is_filled
          )
        );

        // 2. DRAFT: Dari database MySQL ATAU backup lokal scoped yang benar-benar dirty/disimpan oleh user
        const hasDbDraft = Boolean(
          form?.submission_id && (
            form.status === 'draft' ||
            form.status_laporan === 'Draft' ||
            form.is_draft
          )
        );
        const hasLocalDraft = checkLocalDraft(formId, formCode);

        let finalStatus = 'not_started';
        let finalStatusLaporan = null;
        if (hasDbSubmitted) {
          finalStatus = 'submitted';
          finalStatusLaporan = 'Submitted';
        } else if (hasDbDraft || hasLocalDraft) {
          finalStatus = 'draft';
          finalStatusLaporan = 'Draft';
        }

        return {
          ...form,
          form_id: formId,
          form_code: formCode,
          is_dynamic: isDynamic,
          title,
          doc_no: docNo,
          finalStatus,
          status: finalStatus,
          status_laporan: finalStatusLaporan,
          catatan_admin: form?.catatan_admin || '',
          last_submitted: form?.last_submitted || null,
          hfo_name: form?.hfo_name || null
        };
      })
    : activeDefs.map(def => {
        const formId = def?.id || def?.form_id;
        const formCode = def?.form_code || def?.docNo || def?.doc_no;
        const hasLocalDraft = checkLocalDraft(formId, formCode);
        const finalStatus = hasLocalDraft ? 'draft' : 'not_started';
        const finalStatusLaporan = hasLocalDraft ? 'Draft' : null;

        return {
          ...def,
          form_id: formId,
          form_code: formCode,
          title: def?.title || 'Formulir HSE',
          doc_no: def?.docNo || def?.doc_no || '-',
          is_dynamic: Boolean(def?.is_dynamic),
          finalStatus,
          status: finalStatus,
          status_laporan: finalStatusLaporan,
          catatan_admin: '',
          is_filled: false,
          is_draft: finalStatus === 'draft',
          last_submitted: null,
          submission_id: null,
          hfo_name: null
        };
      });

  // Metrik kepatuhan disinkronkan 100% dari safeFormsList agar banner atas dan kartu di bawah selalu selaras
  const submittedCount = safeFormsList.filter(f => f.finalStatus === 'submitted').length;
  const draftCount = safeFormsList.filter(f => f.finalStatus === 'draft').length;
  const notStartedCount = safeFormsList.filter(f => f.finalStatus === 'not_started').length;
  const totalForms = safeFormsList.length || rigData?.total_forms || 9;
  const percentage = totalForms > 0 ? Math.round((submittedCount / totalForms) * 100) : 0;

  // Kondisi Kosong (Empty State): belum ada formulir terkirim maupun draft pada periode terpilih
  const isRigDataEmpty = (submittedCount === 0 && draftCount === 0);

  return (
    <div className="space-y-6 transition-colors duration-200">
      
      {/* Header Banner Utama */}
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row justify-between md:items-center gap-4 transition-colors">
        <div>
          <div className="flex items-center space-x-2">
            <span className="text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-cyan-300 dark:border dark:border-blue-800">
              {isAdmin ? 'Portal Administrator' : `Rig ${userRigName}`}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white mt-1.5">
            Selamat Datang, {user?.name || user?.username}!
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            {isAdmin 
              ? `Monitoring kelengkapan inspeksi bulanan seluruh ${overviewData?.summary?.total_rigs || 'seluruh'} Rig aktif PT. Besmindo Materi Sewatama.`
              : `Status kepatuhan pemeriksaan keselamatan untuk periode ${monthNames[selectedMonth - 1]} ${selectedYear}.`}
          </p>
        </div>

        {/* Filter Bulan & Tahun Custom SaaS Month Picker */}
        <CustomMonthPicker
          selectedPeriod={selectedPeriod}
          onPeriodChange={setSelectedPeriod}
          selectedMonth={selectedMonth}
          onMonthChange={setSelectedMonth}
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
          onRefresh={fetchOverview}
          loading={loading}
        />
      </div>

      {/* Error Banner with Retry Button */}
      {error && (
        <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center space-x-3">
            <div className="p-2 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300 flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-rose-700 dark:text-rose-300">Kendala Koneksi Server</p>
              <p className="text-xs text-rose-600 dark:text-rose-400 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="inline-flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-xs transition cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Coba Hubungkan Kembali</span>
          </button>
        </div>
      )}

      {/* Loading Skeleton / Fetching Indicator */}
      {loading && !rigData && !overviewData && (
        <div className="space-y-6">
          <div className="h-44 bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6 rounded-2xl border border-slate-700/50 shadow-xl shadow-slate-900/20 flex flex-col justify-center items-center text-center">
            <RefreshCw className="w-8 h-8 text-cyan-400 animate-spin mb-2" />
            <p className="text-base font-bold text-white">Memuat Data Inspeksi Rig {userRigName}...</p>
            <p className="text-xs text-slate-300 mt-1">Periode pemeriksaan: {monthNames[selectedMonth - 1]} {selectedYear}</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="h-40 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/60 dark:border-slate-800/60 shadow-sm animate-pulse"></div>
            ))}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* TAMPILAN 1: DASHBOARD KARYAWAN (PER RIG SPESIFIK) */}
      {/* ======================================================== */}
      {!isAdmin && (
        <div className="space-y-6">
          
          {/* Kartu Ringkasan Progres Rig */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6 rounded-2xl border border-slate-700/50 shadow-xl shadow-slate-900/20 relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row justify-between md:items-start lg:items-center gap-4">
              <div>
                <div className="flex items-center space-x-2">
                  <p className="text-xs uppercase font-extrabold tracking-widest text-cyan-400">
                    Ringkasan Kepatuhan Rig {userRigName}
                  </p>
                  {isRigDataEmpty && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/40">
                      Belum ada data inspeksi
                    </span>
                  )}
                </div>
                <h2 className="text-2xl font-black mt-1">
                  {isRigDataEmpty ? (
                    <span className="text-amber-300">Belum ada data inspeksi</span>
                  ) : (
                    `${submittedCount} dari ${totalForms} Form Terkirim`
                  )}
                </h2>
                <p className="text-xs text-slate-300 mt-1">
                  Periode pemeriksaan: <span className="font-bold text-white">{monthNames[selectedMonth - 1]} {selectedYear}</span>
                  {isRigDataEmpty && (
                    <span className="text-slate-400"> — Seluruh 9 formulir pemeriksaan belum diisi</span>
                  )}
                </p>
              </div>

              {/* Status Pills */}
              <div className="flex flex-wrap gap-2">
                {isRigDataEmpty ? (
                  <div className="px-3 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1.5 bg-slate-800/90 text-amber-300 border border-amber-500/30">
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span>Belum ada data inspeksi</span>
                  </div>
                ) : (
                  <div className="px-3 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{submittedCount} Terkirim</span>
                  </div>
                )}
                {draftCount > 0 && (
                  <div className="px-3 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1.5 bg-amber-500/20 text-amber-300 border border-amber-400/40">
                    <Clock className="w-4 h-4" />
                    <span>{draftCount} Draft</span>
                  </div>
                )}
                <div className="px-3 py-1.5 rounded-xl text-xs font-black flex items-center space-x-1.5 bg-rose-500/20 text-rose-300 border border-rose-400/40">
                  <XCircle className="w-4 h-4" />
                  <span>{notStartedCount} Belum Diisi</span>
                </div>
              </div>
            </div>

            {/* Banner Penanganan Empty State */}
            {isRigDataEmpty && (
              <div className="mt-4 p-3.5 rounded-xl bg-slate-800/80 border border-slate-700/60 text-slate-300 text-xs flex items-start sm:items-center space-x-3 relative z-10">
                <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5 sm:mt-0" />
                <div>
                  <p className="font-bold text-white">Belum ada data inspeksi</p>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Data inspeksi untuk Rig {userRigName} pada bulan {monthNames[selectedMonth - 1]} {selectedYear} belum tersedia. Silakan klik tombol "Isi Sekarang" pada formulir di bawah ini untuk memulai pengisian.
                  </p>
                </div>
              </div>
            )}

            {/* Progress Bar Persentase */}
            <div className="mt-5 relative z-10">
              <div className="flex justify-between text-xs font-bold text-slate-300 mb-1.5">
                <span>Kelengkapan Dokumen ({submittedCount}/{totalForms} Form)</span>
                <span className="text-cyan-400 font-mono text-sm">{percentage}%</span>
              </div>
              <div className="w-full bg-slate-700/50 rounded-full h-3 p-0.5 border border-slate-700/60">
                <div 
                  className={`h-full rounded-full transition-all duration-700 ${
                    percentage === 100 
                      ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_10px_rgba(16,185,129,0.4)]' 
                      : percentage > 0
                        ? 'bg-gradient-to-r from-blue-500 to-cyan-400 shadow-[0_0_10px_rgba(37,99,235,0.4)]'
                        : 'bg-slate-700'
                  }`}
                  style={{ width: `${Math.max(percentage, isRigDataEmpty ? 0 : 5)}%` }}
                />
              </div>
            </div>
          </div>

          {/* Grid 9 Formulir Inspeksi */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center space-x-2">
                <FileCheck2 className="w-5 h-5 text-blue-600 dark:text-cyan-400" />
                <span>Status 9 Formulir Pemeriksaan Bulanan</span>
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Klik kartu untuk membuka formulir
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {safeFormsList.map((form) => {
                // Pisahkan status secara tegas: SUBMITTED (Hijau), DRAFT (Kuning), BELUM DIISI (Merah)
                const isSubmitted = form?.finalStatus === 'submitted';
                const isDraft = form?.finalStatus === 'draft';
                const isBelumDiisi = !isSubmitted && !isDraft;

                // Warna Border Kartu menyesuaikan Status Form
                const cardBorderClass = isSubmitted
                  ? 'border-emerald-200 dark:border-emerald-900/60 hover:border-emerald-400'
                  : isDraft
                  ? 'border-amber-200 dark:border-amber-900/60 hover:border-amber-400'
                  : 'border-red-200/80 dark:border-red-900/60 hover:border-red-400';

                return (
                  <div
                    key={form?.form_id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border ${cardBorderClass} shadow-xs hover:shadow-xl hover:shadow-slate-200/60 dark:hover:shadow-2xl dark:hover:shadow-slate-950/80 hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between group overflow-hidden`}
                  >
                    {/* Area Konten Utama */}
                    <div className="p-5 flex-1 flex flex-col justify-between">
                      <div>
                        {/* Header Kartu Form: Judul & Kode Dokumen di Kiri, Status Badge di Kanan */}
                        <div className="flex justify-between items-start gap-3 mb-3">
                          <div className="min-w-0 flex-1">
                            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-cyan-300 transition-colors line-clamp-2 leading-snug">
                              {form?.title || 'Formulir Inspeksi'}
                            </h4>
                            <p className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mt-0.5 tracking-tight">
                              {form?.doc_no || '-'}
                            </p>
                          </div>

                          {/* Status Badge — 3 Warna: Merah (Belum Diisi), Kuning (Draft), Hijau (Terkirim / Sah) */}
                          {isSubmitted ? (
                            <span className="inline-flex items-center space-x-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex-shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>TERKIRIM (SAH)</span>
                            </span>
                          ) : isDraft ? (
                            <span className="inline-flex items-center space-x-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex-shrink-0">
                              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>DRAFT</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center space-x-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300 border border-red-300 dark:border-red-800 flex-shrink-0">
                              <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                              <span>BELUM DIISI</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Info Pengisian Metadata */}
                      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                        {isSubmitted ? (
                          <div className="space-y-1 text-slate-600 dark:text-slate-300">
                            <div className="flex items-center space-x-1.5 text-emerald-700 dark:text-emerald-400 font-semibold text-xs">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Tgl: {form?.last_submitted ? String(form.last_submitted).split('T')[0] : '-'} (Sah / Selesai)</span>
                            </div>
                            {form?.hfo_name && (
                              <p className="truncate text-slate-400 dark:text-slate-500 text-[11px]">
                                Oleh: <span className="font-medium text-slate-600 dark:text-slate-300">{form.hfo_name}</span>
                              </p>
                            )}
                          </div>
                        ) : isDraft ? (
                          <p className="text-amber-700 dark:text-amber-400 font-semibold text-xs flex items-center space-x-1.5">
                            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>Draft tersimpan — belum dikirim</span>
                          </p>
                        ) : (
                          <p className="text-red-600/90 dark:text-red-400 text-xs flex items-center space-x-1.5 font-medium">
                            <XCircle className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
                            <span>Belum diisi untuk periode ini</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Tombol Aksi Full-Width Bawah (Tegas Sesuai Warna Status) */}
                    <button
                      type="button"
                      onClick={() => {
                        const formCode = form?.form_code || form?.doc_no || form?.form_id;
                        const isLegacy = isLegacyForm(formCode) || isLegacyForm(form?.form_id);
                        const linkUrl = isLegacy
                          ? `/inspeksi/legacy/${encodeURIComponent(formCode || form?.form_id)}`
                          : `/inspeksi/dynamic/${encodeURIComponent(formCode)}`;

                        onSelectForm({
                          formKey: form?.form_id,
                          formCode: formCode,
                          isDynamic: !isLegacy,
                          linkUrl,
                          rigName: userRigName,
                          month: selectedMonth,
                          year: selectedYear
                        });
                      }}
                      className={`w-full py-3.5 text-[13px] font-bold flex justify-center items-center gap-2 transition-all duration-300 rounded-b-2xl cursor-pointer ${
                        isSubmitted
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700 group-hover:shadow-md dark:bg-emerald-600 dark:hover:bg-emerald-500'
                          : isDraft
                          ? 'bg-amber-50 text-amber-800 border-t border-amber-200 hover:bg-amber-600 hover:text-white dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/80 dark:hover:bg-amber-600 dark:hover:text-white'
                          : 'bg-red-50 text-red-700 border-t border-red-200 hover:bg-red-600 hover:text-white dark:bg-red-950/40 dark:text-red-300 dark:border-red-900/50 dark:hover:bg-red-600 dark:hover:text-white'
                      }`}
                    >
                      <span>
                        {isSubmitted
                          ? 'Lihat / Ekspor'
                          : isDraft
                          ? 'Lanjut Isi Draft'
                          : 'Isi Sekarang'}
                      </span>
                      <ArrowRight className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-1" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* ======================================================== */}
      {/* TAMPILAN 2: DASHBOARD ADMIN (MATRIKS SELURUH 20 RIG) */}
      {/* ======================================================== */}
      {isAdmin && overviewData && (
        <div className="space-y-6">
          
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            
            {/* Card 1: Total Rig Aktif */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Total Rig Terdaftar
                  </p>
                  <h3 className="text-3xl font-black text-slate-900 dark:text-white mt-1">
                    {adminSummary.total_rigs ?? 0}
                  </h3>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950 dark:text-cyan-400">
                  <Building2 className="w-5 h-5" />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
                {adminSummary.total_rigs ?? 0} Rig Operasional Aktif
              </p>
            </div>

            {/* Card 2: Rig Lengkap 100% */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                    Rig Lengkap 100%
                  </p>
                  <h3 className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                    {adminSummary.completed_rigs ?? 0}
                  </h3>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
                Telah mengisi seluruh form
              </p>
            </div>

            {/* Card 3: Rig Ada Draft */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                    Ada Draft (Sedang Isi)
                  </p>
                  <h3 className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-1">
                    {draftRigsCount}
                  </h3>
                </div>
                <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
                  <Clock className="w-5 h-5" />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
                Rig dengan form belum di-submit
              </p>
            </div>

            {/* Card 4: Rig Belum Lengkap / Menunggak */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">
                    Rig Belum Lengkap
                  </p>
                  <h3 className="text-3xl font-black text-rose-600 dark:text-rose-400 mt-1">
                    {adminSummary.pending_rigs ?? 0}
                  </h3>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
                  <XCircle className="w-5 h-5" />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-3">
                Masih memiliki formulir tertunda
              </p>
            </div>

            {/* Card 5: Total Form Terkirim */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-colors">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-xs font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-wider">
                    Total Form Terkirim
                  </p>
                  <h3 className="text-3xl font-black text-slate-900 dark:text-white mt-1">
                    {adminSummary.total_forms_submitted ?? adminSummary.total_forms_filled ?? 0} <span className="text-sm text-slate-400 font-normal">/ {adminSummary.total_forms_expected ?? 0}</span>
                  </h3>
                </div>
                <div className="p-2.5 rounded-xl bg-cyan-50 text-cyan-600 dark:bg-cyan-950 dark:text-cyan-400">
                  <FileCheck2 className="w-5 h-5" />
                </div>
              </div>
              <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-1.5 mt-3 overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full"
                  style={{ width: `${adminSummary.overall_percentage ?? 0}%` }}
                />
              </div>
            </div>

          </div>

          {/* Filter Bar & Pencarian Rig */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row justify-between items-center gap-3 transition-colors">
            
            {/* Search Input */}
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari Rig (misal: BMS 03)..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'all'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Semua ({adminSummary.total_rigs ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('complete')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'complete'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Lengkap ({adminSummary.completed_rigs ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('draft')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'draft'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Ada Draft ({draftRigsCount})
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('incomplete')}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  statusFilter === 'incomplete'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                }`}
              >
                Belum Lengkap ({adminSummary.pending_rigs ?? 0})
              </button>
            </div>
          </div>

          {/* Matriks Kartu Rig (BMS 01 - BMS 23) */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {(filteredRigs || []).map((rig) => (
              <div
                key={rig?.rig_name}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col justify-between hover:shadow-md transition-all"
              >
                <div>
                  {/* Header Kartu Rig */}
                  <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center space-x-2">
                      <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white font-black text-xs shadow-sm">
                        {(rig?.rig_name || '').replace('BMS ', '')}
                      </div>
                      <div>
                        <h4 className="font-extrabold text-base text-slate-900 dark:text-white">
                          Rig {rig?.rig_name}
                        </h4>
                        <p className="text-[10px] text-slate-500 font-mono">
                          {monthNames[selectedMonth - 1]} {selectedYear}
                        </p>
                      </div>
                    </div>

                    {/* Badge Kelengkapan — 3 status (Hijau / Kuning / Merah) */}
                    <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${
                      rig?.is_complete
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : (rig?.draft_count ?? 0) > 0
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                    }`}>
                      {rig?.submitted_count ?? rig?.filled_count ?? 0}/{rig?.total_forms ?? 9} Selesai
                      {(rig?.draft_count ?? 0) > 0 && ` · ${rig.draft_count} Draft`}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="my-3">
                    <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          rig?.is_complete ? 'bg-emerald-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${rig?.percentage ?? 0}%` }}
                      />
                    </div>
                  </div>

                  {/* Daftar 9 Form Status Pills — 3 warna (Merah, Kuning, Hijau) tanpa stiker/ikon */}
                  <div className="space-y-1.5 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {(rig?.forms || []).map((form) => {
                      const fStatus = form?.status || (form?.is_filled ? 'submitted' : (form?.is_draft ? 'draft' : 'not_started'));
                      const statusLaporan = form?.status_laporan || (fStatus === 'submitted' ? 'Submitted' : (fStatus === 'draft' ? 'Draft' : null));
                      const rowClass = (statusLaporan === 'Approved' || statusLaporan === 'Submitted' || fStatus === 'submitted')
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/30 hover:bg-emerald-100/60 text-emerald-900 dark:text-emerald-200 border border-emerald-200/60 dark:border-emerald-800/50'
                        : fStatus === 'draft'
                        ? 'bg-amber-50/60 dark:bg-amber-950/30 hover:bg-amber-100/60 text-amber-900 dark:text-amber-200 border border-amber-200/60 dark:border-amber-800/50'
                        : 'bg-red-50/40 dark:bg-red-950/20 hover:bg-red-100/50 text-slate-700 dark:text-slate-300 border border-red-200/40 dark:border-red-900/40';

                      return (
                        <div
                          key={form?.form_id}
                          onClick={() => {
                            const formCode = form?.form_code || form?.doc_no || form?.form_id;
                            const isLegacy = isLegacyForm(formCode) || isLegacyForm(form?.form_id);
                            const linkUrl = isLegacy
                              ? `/inspeksi/legacy/${encodeURIComponent(formCode || form?.form_id)}`
                              : `/inspeksi/dynamic/${encodeURIComponent(formCode)}`;

                            onSelectForm({
                              formKey: form?.form_id,
                              formCode: formCode,
                              isDynamic: !isLegacy,
                              linkUrl,
                              rigName: rig?.rig_name,
                              month: selectedMonth,
                              year: selectedYear
                            });
                          }}
                          className={`flex items-center justify-between p-2 rounded-xl text-xs transition cursor-pointer ${rowClass}`}
                          title={`Buka formulir ${form?.title || 'Inspeksi'} (${statusLaporan})`}
                        >
                          <div className="truncate pr-2">
                            <span className="truncate font-semibold text-xs">
                              {form?.title || 'Formulir HSE'}
                            </span>
                          </div>

                          <div className="flex items-center space-x-1.5 flex-shrink-0">
                            {(statusLaporan === 'Approved' || fStatus === 'submitted' || statusLaporan === 'Submitted') ? (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100/70 dark:bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>{form?.last_submitted ? String(form.last_submitted).split('T')[0] : 'Selesai'}</span>
                              </span>
                            ) : fStatus === 'draft' ? (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-amber-700 dark:text-amber-400 bg-amber-100/70 dark:bg-amber-950/80 px-2 py-0.5 rounded-md border border-amber-200 dark:border-amber-800">
                                <Clock className="w-3 h-3" />
                                <span>Draft</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center space-x-1 text-[10px] font-bold text-red-700 dark:text-red-400 bg-red-100/70 dark:bg-red-950/80 px-2 py-0.5 rounded-md border border-red-200 dark:border-red-800">
                                <XCircle className="w-3 h-3" />
                                <span>Belum</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Footer Kartu Rig */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-between items-center text-xs">
                  <span className="text-[11px] text-slate-500 font-medium">
                    {rig?.is_complete
                      ? 'Semua form terisi lengkap'
                      : `${rig?.not_started_count ?? ((rig?.total_forms ?? (overviewData?.form_definitions?.length || rig?.forms?.length || 0)) - (rig?.filled_count ?? 0))} form belum diisi`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const targetForm = (rig?.forms && rig.forms.length > 0) ? rig.forms[0] : null;
                      const formCode = targetForm?.form_code || targetForm?.doc_no || targetForm?.form_id || 'apar';
                      const isLegacy = isLegacyForm(formCode) || isLegacyForm(targetForm?.form_id);
                      const linkUrl = isLegacy
                        ? `/inspeksi/legacy/${encodeURIComponent(formCode)}`
                        : `/inspeksi/dynamic/${encodeURIComponent(formCode)}`;

                      onSelectForm({
                        formKey: targetForm?.form_id || 'apar',
                        formCode: formCode,
                        isDynamic: !isLegacy,
                        linkUrl,
                        rigName: rig?.rig_name,
                        month: selectedMonth,
                        year: selectedYear
                      });
                    }}
                    className="text-blue-600 dark:text-cyan-400 font-bold hover:underline flex items-center space-x-1"
                  >
                    <span>Buka Inspeksi</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {(!filteredRigs || filteredRigs.length === 0) && (
            <div className="text-center py-12 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              <Building2 className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {searchQuery ? `Tidak ada Rig yang sesuai dengan pencarian "${searchQuery}"` : `Belum ada data inspeksi untuk periode ${monthNames[selectedMonth - 1]} ${selectedYear}`}
              </p>
              <button
                type="button"
                onClick={() => { setSearchQuery(''); setStatusFilter('all'); }}
                className="mt-3 text-xs text-blue-600 dark:text-cyan-400 font-bold hover:underline"
              >
                Reset Filter Pencarian
              </button>
            </div>
          )}

        </div>
      )}

    </div>
  );
}