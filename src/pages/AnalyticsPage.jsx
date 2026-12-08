import { useState, useEffect } from 'react';
import CustomMonthPicker from '../components/CustomMonthPicker';
import useRigs from '../hooks/useRigs';
import {
  BarChart3,
  PieChart as PieIcon,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Trophy,
  Sparkles,
  RefreshCw,
  PackageX,
  Building2,
  ChevronDown,
  Layers,
  Clock
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const MONTH_NAMES = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const DEFAULT_RIGS = [
  'BMS 01', 'BMS 02', 'BMS 03', 'BMS 03A', 'BMS 05', 'BMS 06', 'BMS 07', 'BMS 08',
  'BMS 09', 'BMS 10', 'BMS 11', 'BMS 12', 'BMS 14', 'BMS 15', 'BMS 16', 'BMS 17',
  'BMS 18', 'BMS 19', 'BMS 20', 'BMS 21'
];

function formatPeriodToLabel(periodStr) {
  if (!periodStr || !periodStr.includes('-')) return periodStr || '';
  const [y, m] = periodStr.split('-');
  const mIndex = parseInt(m, 10) - 1;
  return `${MONTH_NAMES[mIndex] || m} ${y}`;
}

export default function AnalyticsPage() {
  // State untuk filter periode bulan interaktif (Format ISO YYYY-MM)
  const [selectedPeriod, setSelectedPeriod] = useState(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`; // Default bulan & tahun aktif
  });

  const { rigs: dynamicRigs } = useRigs();

  // State untuk filter Rig dinamis ('ALL' atau nama Rig spesifik)
  const [selectedRig, setSelectedRig] = useState('ALL');

  // State untuk toggle filter grafik: Hanya Bermasalah vs Tampilkan Semua
  const [showAllForms, setShowAllForms] = useState(false);

  const [analyticsData, setAnalyticsData] = useState(null);
  const [loading, setLoading] = useState(true);

  // State untuk form aktif pada widget Peringkat Kerusakan Peralatan K3 (Split View)
  const [activeFormKey, setActiveFormKey] = useState(null);

  // Auto-Reset saat Filter Berubah: pilih item urutan pertama ([0]) dari daftar hasil filter terbaru
  useEffect(() => {
    const list = showAllForms
      ? (analyticsData?.defectsByForm || [])
      : (analyticsData?.defectsByForm || []).filter(f => (f.total_cases || f.totalDefects || 0) > 0);
    if (list.length > 0) {
      setActiveFormKey(list[0].formKey);
    } else {
      setActiveFormKey(null);
    }
  }, [selectedPeriod, selectedRig, showAllForms, analyticsData]);

  // Fetch data analytics riil dari backend setiap kali selectedPeriod atau selectedRig berubah
  useEffect(() => {
    let isMounted = true;
    const fetchAnalytics = async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const rigParam = selectedRig && selectedRig !== 'ALL' ? `&rig=${encodeURIComponent(selectedRig)}` : '';
        const res = await fetch(`/api/analytics?period=${selectedPeriod}${rigParam}`);
        const json = await res.json();
        if (isMounted && json.success && json.data) {
          setAnalyticsData(json.data);
        }
      } catch (err) {
        console.warn('Gagal memuat data analitik:', err);
      } finally {
        if (isMounted && !silent) setLoading(false);
      }
    };

    // Panggilan API pertama kali saat filter berubah
    fetchAnalytics();

    // Polling data baru setiap 1 menit (60000 ms) agar tidak membebani database
    const pollingInterval = setInterval(() => {
      fetchAnalytics(true);
    }, 60000);

    // Cleanup wajib
    return () => {
      isMounted = false;
      clearInterval(pollingInterval);
    };
  }, [selectedPeriod, selectedRig]);

  // Ekstraksi nilai metrik dari analyticsData dengan nilai default yang aman
  const periodLabel = analyticsData?.periodLabel || formatPeriodToLabel(selectedPeriod);
  const totalFormulir = analyticsData?.totalWajib ?? 180;
  const selesaiCount = analyticsData?.submittedCount ?? 0;
  const sisaFormulir = analyticsData?.pendingCount ?? Math.max(0, totalFormulir - selesaiCount);
  const percentageCompleted = analyticsData?.percentageCompleted ?? 0;
  const temuanRusak = analyticsData?.temuanRusakCount ?? 0;
  const disciplinedRig = analyticsData?.disciplinedRig ?? { rig: 'BMS 01', description: 'Memuat data...' };

  const availableRigs = analyticsData?.availableRigs && analyticsData.availableRigs.length > 0
    ? analyticsData.availableRigs
    : (dynamicRigs.length > 0 ? dynamicRigs : DEFAULT_RIGS);

  const completionData = analyticsData?.completionData || [
    { name: 'Selesai (Submitted)', value: selesaiCount, color: '#10B981' },
    { name: 'Belum Selesai (Pending/Draft)', value: sisaFormulir, color: '#94A3B8' }
  ];

  const topPerformers = analyticsData?.topPerformers || [];
  const topDefectRigs = analyticsData?.topDefectRigs || [];
  const topDefectiveItems = analyticsData?.topDefectiveItems || [];
  const defectsByForm = analyticsData?.defectsByForm || [];
  const weeklyTrends = analyticsData?.weeklyTrends || [];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* ── HEADER HALAMAN & FILTER BULAN + FILTER RIG ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Executive Dashboard &amp; Intelligence</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Analitik &amp; Grafik HSE
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              Visualisasi metrik kepatuhan inspeksi keselamatan, rasio penyelesaian dokumen per Rig, dan tren temuan defek peralatan kerja untuk <strong className="text-slate-800 dark:text-slate-200 font-bold">{periodLabel}</strong> {selectedRig !== 'ALL' && <span className="text-blue-600 dark:text-blue-400 font-bold">• Rig {selectedRig}</span>}.
            </p>
          </div>

          {/* ── INTERACTIVE FILTERS (RIG DROPDOWN + CUSTOM MONTH PICKER) ── */}
          <div className="flex items-center gap-2.5 flex-wrap self-start sm:self-auto">
            {/* Rig Selector */}
            <div className="relative inline-flex items-center">
              <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-2xs hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
                <Building2 className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                <select
                  value={selectedRig}
                  onChange={(e) => setSelectedRig(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none cursor-pointer appearance-none pr-5"
                >
                  <option value="ALL" className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                    Semua Rig ({availableRigs.length} Rig)
                  </option>
                  {availableRigs.map((rig) => (
                    <option key={rig} value={rig} className="bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200">
                      Rig {rig}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Custom Month Picker */}
            <CustomMonthPicker
              selectedPeriod={selectedPeriod}
              onPeriodChange={(newP) => setSelectedPeriod(newP)}
              loading={loading}
            />
          </div>
        </div>

        {/* ── 4 KARTU KPI METRIC (TERHUBUNG KE DATA BACKEND) ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mt-6">
          <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 transition-all">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Tingkat Kepatuhan</span>
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
              {percentageCompleted}%
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {selesaiCount} dari {totalFormulir} form selesai
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 transition-all">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Formulir Terverifikasi</span>
              <CheckCircle2 className="w-4 h-4 text-blue-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
              {selesaiCount} Unit
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Status final dikunci &amp; TTD
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 transition-all">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Temuan Alat Rusak</span>
              <AlertTriangle className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1">
              {temuanRusak} Poin
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {temuanRusak > 0 ? 'Butuh tindakan perbaikan' : 'Semua peralatan prima'}
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 transition-all">
            <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-medium">
              <span>Rig Terdisiplin</span>
              <TrendingUp className="w-4 h-4 text-indigo-500" />
            </div>
            <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1 truncate">
              {disciplinedRig.rig}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {disciplinedRig.description}
            </div>
          </div>
        </div>
      </div>

      {/* ── BARIS ATAS: GRID 2 KOLOM (TOP HFO & TOP RIG TEMUAN RUSAK) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* ── 1. KOLOM KIRI: TOP 3 HFO TERAKTIF ── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-slate-800 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-500 dark:text-cyan-400">
                  <Trophy className="w-4 h-4 text-blue-500 dark:text-cyan-400" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-slate-700 dark:text-white">
                    Top 3 HFO Teraktif
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Penyelesaian formulir {periodLabel}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded-md border border-slate-200/60 dark:border-slate-700/60">
                Top 3
              </span>
            </div>

            {/* List 3 Baris Rapi & Minimalis */}
            {topPerformers.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/60 mt-2">
                {topPerformers.map((item, index) => {
                  const rankStyles = [
                    {
                      avatar: 'bg-yellow-100 text-yellow-700 ring-2 ring-yellow-400 ring-offset-2 dark:bg-yellow-950/60 dark:text-yellow-300 dark:ring-yellow-500 dark:ring-offset-slate-900',
                      isFirst: true
                    },
                    {
                      avatar: 'bg-slate-100 text-slate-700 ring-2 ring-slate-300 ring-offset-2 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600 dark:ring-offset-slate-900',
                      isFirst: false
                    },
                    {
                      avatar: 'bg-orange-50 text-orange-700 ring-2 ring-orange-300 ring-offset-2 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-500 dark:ring-offset-slate-900',
                      isFirst: false
                    }
                  ][index] || {
                    avatar: 'bg-blue-100 text-blue-600 ring-2 ring-blue-300 ring-offset-2 dark:bg-blue-950/60 dark:text-cyan-400 dark:ring-blue-500 dark:ring-offset-slate-900',
                    isFirst: false
                  };

                  return (
                    <div
                      key={`${item.name}-${index}`}
                      className="flex items-center justify-between p-2 -mx-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-all duration-200 cursor-default rounded-xl"
                    >
                      {/* Sisi Kiri: Avatar Inisial & Nama / Rig */}
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-8 h-8 rounded-full ${rankStyles.avatar} font-bold text-xs flex items-center justify-center flex-shrink-0 transition-transform duration-200`}>
                          {getInitials(item.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className={`text-sm truncate ${rankStyles.isFirst ? 'font-bold text-slate-800 dark:text-slate-100' : 'font-semibold text-slate-700 dark:text-slate-200'}`}>
                              {item.name}
                            </p>
                            {rankStyles.isFirst && (
                              <span title="Peringkat 1 - Top Performer" className="inline-flex items-center text-amber-500">
                                <Trophy className="w-3.5 h-3.5 fill-amber-400 text-amber-500 flex-shrink-0" />
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">
                            Rig {item.rig}
                          </p>
                        </div>
                      </div>

                      {/* Sisi Kanan: Penonjolan Angka Metrik (Pill Badge) */}
                      <div className="flex flex-col items-end flex-shrink-0 pl-3">
                        <div className="bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-cyan-400 font-extrabold text-base sm:text-xl px-3 py-1 rounded-lg border border-blue-100/80 dark:border-blue-900/40 shadow-xs">
                          {item.submittedCount}
                        </div>
                        <span className="text-[10px] text-slate-400 dark:text-slate-400 font-medium mt-1">
                          Form Selesai
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-44 flex flex-col items-center justify-center text-center text-slate-400 p-4">
                <Trophy className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-1" />
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Belum ada formulir diselesaikan</p>
                <p className="text-[11px] text-slate-400">Data HFO akan muncul setelah inspeksi disubmit.</p>
              </div>
            )}
          </div>

          {/* Area Footer Highlight */}
          <div className="p-3 rounded-xl bg-gradient-to-r from-blue-50/60 via-indigo-50/20 to-transparent dark:from-blue-950/40 dark:via-indigo-950/10 dark:to-transparent border border-blue-100/70 dark:border-blue-900/40 mt-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <span className="text-slate-600 dark:text-slate-300 font-medium truncate">
                Top 1: <strong className="text-slate-900 dark:text-white font-bold">{topPerformers[0]?.name || 'Belum Ada'}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-blue-600 dark:text-cyan-400 font-bold flex-shrink-0 ml-2">
              <span>Apresiasi K3</span>
            </div>
          </div>
        </div>

        {/* ── 2. KOLOM TENGAH: TOP 5 RIG TEMUAN RUSAK (BAR CHART) ── */}
        <div className="bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-slate-800 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Top 5 Rig Temuan Rusak
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Komponen rusak / servis ({periodLabel})
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950 px-2 py-1 rounded-md">
                Prioritas
              </span>
            </div>

            {/* Area Visualisasi Bar Chart */}
            <div className="h-60 sm:h-64 w-full mt-4">
              {topDefectRigs.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={topDefectRigs}
                    margin={{ top: 15, right: 8, left: -26, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                    <XAxis
                      dataKey="rig"
                      tick={{ fontSize: 9, fill: '#64748b', fontWeight: 'bold' }}
                      axisLine={{ stroke: '#cbd5e1' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 9, fill: '#64748b' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '0.75rem',
                        color: '#f8fafc',
                        fontSize: '11px',
                        fontWeight: '600'
                      }}
                      formatter={(value, name, item) => [
                        `${value} Temuan (${item?.payload?.kategori || 'Komponen'})`,
                        'Defek'
                      ]}
                      labelFormatter={(label) => `Rig: ${label}`}
                    />
                    <Bar
                      dataKey="temuanRusak"
                      name="Temuan Alat Rusak"
                      fill="#F43F5E"
                      radius={[4, 4, 0, 0]}
                      barSize={20}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 p-4">
                  <ShieldCheck className="w-10 h-10 text-emerald-500 mb-2" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Nihil Temuan Alat Rusak</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Semua peralatan dalam kondisi prima pada periode ini.</p>
                </div>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-900/40 mt-2 flex items-center justify-between text-xs">
            <span className="text-rose-700 dark:text-rose-300 font-medium truncate">
              {topDefectRigs.length > 0 
                ? `Tertinggi: ${topDefectRigs[0].rig} (${topDefectRigs[0].temuanRusak} temuan)` 
                : 'Kondisi Peralatan: Baik'}
            </span>
            <span className="text-[11px] text-rose-600 dark:text-rose-400 font-bold flex-shrink-0 ml-2">
              {topDefectRigs.length > 0 ? 'Follow up' : 'Optimal'}
            </span>
          </div>
        </div>
      </div>

      {/* ── SECTION PENUH (LEBAR 100%): WIDGET GRAFIK BATANG HORIZONTAL TEMUAN RUSAK PER FORMULIR ── */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-4">
        {/* Header Widget */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Peringkat Kerusakan Peralatan K3
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Diurutkan dari kasus terbanyak • {selectedRig === 'ALL' ? 'Semua Rig' : (selectedRig.startsWith('Rig') ? selectedRig : `Rig ${selectedRig}`)} • {periodLabel}
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {/* Mini Legenda Warna */}
            <div className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                <span className="font-medium text-[11px]">Open</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                <span className="font-medium text-[11px]">Selesai</span>
              </div>
            </div>

            {/* Toggle Button Pill: Hanya Bermasalah vs Tampilkan Semua */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-xs">
              <button
                type="button"
                onClick={() => setShowAllForms(false)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  !showAllForms
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Hanya Bermasalah
              </button>
              <button
                type="button"
                onClick={() => setShowAllForms(true)}
                className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                  showAllForms
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Tampilkan Semua
              </button>
            </div>
          </div>
        </div>

        {/* Split View 2 Kolom (Kiri: Grafik Diperkecil, Kanan: Panel Detail Permanen) */}
        {(() => {
          const displayedForms = showAllForms
            ? defectsByForm
            : defectsByForm.filter(f => (f.total_cases || f.totalDefects || 0) > 0);

          if (displayedForms.length === 0) {
            return (
              <div className="py-8 flex flex-col items-center justify-center text-center text-slate-400 bg-slate-50/50 dark:bg-slate-800/20 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                <ShieldCheck className="w-7 h-7 text-emerald-500 mb-1" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {showAllForms ? 'Belum Ada Formulir Terdaftar' : 'Nihil Temuan Kerusakan'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {showAllForms
                    ? 'Belum ada formulir aktif pada sistem.'
                    : `Semua perlengkapan K3 ${selectedRig === 'ALL' ? 'di semua Rig' : `pada Rig ${selectedRig}`} dalam kondisi prima.`}
                </p>
              </div>
            );
          }

          const maxDefects = Math.max(...defectsByForm.map(f => f.total_cases || f.totalDefects || 0), 1);
          const activeForm = displayedForms.find(f => f.formKey === activeFormKey) || displayedForms[0];

          // Data untuk Panel Kanan (Active Form)
          const activeTotalCases = activeForm?.total_cases ?? activeForm?.totalDefects ?? 0;
          const activeOpenCases = activeForm?.open_cases ?? activeForm?.openCount ?? 0;
          const activeClosedCases = activeForm?.closed_cases ?? activeForm?.closedCount ?? 0;

          const activeAllComponents = (activeForm?.components && activeForm.components.length > 0)
            ? activeForm.components.map(c => ({
                name: c.name || c.componentName,
                count: c.count,
                rigs: Array.isArray(c.rigs) && c.rigs.length > 0
                  ? c.rigs
                  : (c.rigsDetail ? c.rigsDetail.map(r => r.rig_name || r.label) : (activeForm.affected_rigs_names || []))
              }))
            : (activeForm?.top_components && activeForm.top_components.length > 0)
              ? activeForm.top_components.map(c => ({
                  name: c.name,
                  count: c.count,
                  rigs: activeForm.affected_rigs_names || []
                }))
              : activeForm?.topComponent && activeForm.topComponent !== 'Nihil'
                ? [{ name: activeForm.topComponent, count: activeTotalCases, rigs: activeForm.affected_rigs_names || [] }]
                : [];

          const totalCompFrequency = activeAllComponents.reduce((acc, c) => acc + (c.count || 0), 0);

          return (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* SISI KIRI (lg:col-span-7, ~58% lebar): Grafik Batang Horizontal Ringkas */}
              <div className="lg:col-span-7 flex flex-col justify-between">
                <div className="max-h-[300px] overflow-y-auto pr-1.5 space-y-1.5 custom-scrollbar">
                  {displayedForms.map((form) => {
                    const totalCases = form.total_cases ?? form.totalDefects ?? 0;
                    const openCases = form.open_cases ?? form.openCount ?? 0;
                    const closedCases = form.closed_cases ?? form.closedCount ?? 0;
                    const openPct = totalCases > 0 ? (openCases / totalCases) * 100 : 0;
                    const closedPct = totalCases > 0 ? (closedCases / totalCases) * 100 : 0;
                    const containerWidthPct = totalCases > 0
                      ? Math.max(12, Math.round((totalCases / maxDefects) * 100))
                      : 100;
                    const isSelected = activeForm?.formKey === form.formKey;

                    return (
                      <div
                        key={form.formKey}
                        onMouseEnter={() => setActiveFormKey(form.formKey)}
                        onClick={() => setActiveFormKey(form.formKey)}
                        className={`flex items-center gap-2.5 py-2 px-3 rounded-lg transition-all select-none cursor-pointer border ${
                          isSelected
                            ? 'bg-blue-50/70 dark:bg-blue-950/40 border-l-[3px] border-l-blue-600 border-t-blue-200/50 border-r-blue-200/50 border-b-blue-200/50 dark:border-blue-900/50 font-semibold text-blue-950 dark:text-blue-100 shadow-2xs'
                            : 'bg-slate-50/60 dark:bg-slate-800/40 hover:bg-slate-100/90 dark:hover:bg-slate-800/90 border-transparent hover:border-slate-200 dark:hover:border-slate-700/60 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {/* Kiri: Nama Formulir */}
                        <div className="w-36 sm:w-44 shrink-0 truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {form.formName}
                        </div>

                        {/* Tengah: Batang Grafik Horizontal dengan Track Abu-abu Penuh */}
                        <div className="flex-1 flex items-center min-w-0">
                          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
                            {totalCases > 0 ? (
                              <div
                                className="h-full rounded-full overflow-hidden flex transition-all duration-300"
                                style={{ width: `${containerWidthPct}%` }}
                              >
                                {openCases > 0 && (
                                  <div
                                    className="h-full bg-rose-500 transition-all duration-500"
                                    style={{ width: `${openPct}%` }}
                                  />
                                )}
                                {closedCases > 0 && (
                                  <div
                                    className="h-full bg-emerald-500 transition-all duration-500"
                                    style={{ width: `${closedPct}%` }}
                                  />
                                )}
                              </div>
                            ) : (
                              <div className="w-full h-full bg-slate-100 dark:bg-slate-800" />
                            )}
                          </div>
                        </div>

                        {/* Kanan: Angka Kasus Ringkas */}
                        <div className="w-16 shrink-0 text-right text-xs font-bold text-slate-600 dark:text-slate-300">
                          {totalCases > 0 ? `${totalCases} Temuan` : '0'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* SISI KANAN (lg:col-span-5, ~42% lebar): Panel Detail Permanen (Docked, Terang & Terintegrasi) */}
              <div className="lg:col-span-5 flex flex-col">
                <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col gap-4 h-full min-h-[260px] shadow-2xs">
                  {activeForm ? (
                    <>
                      {/* 1. Header & Ringkasan 1 Baris */}
                      <div className="space-y-2 pb-3 border-b border-slate-200/80 dark:border-slate-700/80">
                        <div className="flex items-start justify-between gap-2.5">
                          <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                            {activeForm.formName}
                          </h3>
                          <span className="shrink-0 text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300/80 dark:border-slate-600 whitespace-nowrap">
                            {activeTotalCases} Temuan
                          </span>
                        </div>

                        {/* 1 baris ringkas status: pill halus Open & Selesai */}
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span> Open: {activeOpenCases}
                          </span>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Selesai: {activeClosedCases}
                          </span>
                        </div>
                      </div>

                      {/* 2. Daftar RINCIAN KOMPONEN RUSAK (Dengan Rig Langsung di Tiap Baris) */}
                      {activeTotalCases === 0 ? (
                        <div className="flex items-center gap-2 py-4 px-3 bg-white dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
                          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                          <span>Tidak ada temuan kerusakan pada periode ini.</span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2 flex-1">
                          <div className="text-[11px] uppercase font-bold tracking-wider text-slate-500 dark:text-slate-400">
                            RINCIAN KOMPONEN RUSAK
                          </div>

                          {activeAllComponents.length > 0 ? (
                            <div className="divide-y divide-slate-200/80 dark:divide-slate-700/80 max-h-[200px] overflow-y-auto pr-1 custom-scrollbar">
                              {activeAllComponents.map((comp, idx) => {
                                const compRigs = Array.isArray(comp.rigs) && comp.rigs.length > 0
                                  ? comp.rigs
                                  : (activeForm.affected_rigs_names || []);

                                return (
                                  <div key={idx} className="flex items-center justify-between gap-3 py-2.5 first:pt-1 last:pb-1">
                                    {/* Kiri: Nama komponen murni & badge Rig */}
                                    <div className="flex flex-col gap-1 min-w-0 flex-1">
                                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 leading-snug break-words">
                                        {comp.name}
                                      </span>
                                      {compRigs.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-1">
                                          {compRigs.map((r, rIdx) => (
                                            <span
                                              key={rIdx}
                                              className="inline-flex items-center bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-medium px-1.5 py-0.5 rounded"
                                            >
                                              {r}
                                            </span>
                                          ))}
                                        </div>
                                      )}
                                    </div>

                                    {/* Kanan: Frekuensi kerusakan komponen satuan 1x, 2x */}
                                    <span className="shrink-0 text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-md shadow-2xs tabular-nums whitespace-nowrap ml-2">
                                      {comp.count}x
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-xs text-slate-400 dark:text-slate-500 italic py-2">
                              Tidak ada rincian komponen rusak
                            </div>
                          )}

                          {/* Keterangan mini di footer panel jika total frekuensi komponen > total laporan */}
                          {totalCompFrequency > activeTotalCases && (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 italic mt-auto pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                              *1 laporan temuan dapat mencakup lebih dari 1 komponen rusak.
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center justify-center h-full text-center text-slate-400 text-xs">
                      Pilih formulir untuk melihat detail kerusakan
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* ── BARIS BAWAH: GRID PROPORSIONAL (METRIK PROGRES & TREN PENYELESAIAN) ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* ── 1. KOLOM KIRI (col-span-1): PERSENTASE TOTAL INSPEKSI (DONUT CHART) ── */}
        <div className="col-span-1 md:col-span-1 bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-slate-800 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                  <PieIcon className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Persentase Total Inspeksi
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Selesai vs Belum Selesai ({periodLabel})
                  </p>
                </div>
              </div>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-1 rounded-md">
                {percentageCompleted}% Tercapai
              </span>
            </div>

            {/* Area Visualisasi Pie / Donut Chart */}
            <div className="h-60 sm:h-64 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={completionData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {completionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      color: '#f8fafc',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}
                    formatter={(value, name) => [`${value} Formulir (${totalFormulir > 0 ? Math.round((value / totalFormulir) * 100) : 0}%)`, name]}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 mt-2 flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Total Wajib: {totalFormulir} Form</span>
            <span className="font-bold text-slate-800 dark:text-slate-200">
              Sisa {sisaFormulir} Form
            </span>
          </div>
        </div>

        {/* ── 2. KOLOM TENGAH & KANAN (col-span-2): TREN PENGISIAN MINGGUAN (LINE CHART) ── */}
        <div className="col-span-1 md:col-span-2 bg-white dark:bg-slate-900 rounded-xl sm:rounded-2xl border border-slate-100 dark:border-slate-800 p-6 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-cyan-400">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Tren Pengisian Mingguan
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Realisasi vs target mingguan ({periodLabel})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <span className="w-3 h-0.5 bg-blue-500 rounded-full" />
                  <span>Target ({Math.round(totalFormulir / 4)}/mgg)</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-bold">
                  <span className="w-3 h-0.5 bg-emerald-500 rounded-full" />
                  <span>Realisasi Masuk</span>
                </div>
              </div>
            </div>

            {/* Area Visualisasi Line Chart */}
            <div className="h-60 sm:h-64 w-full mt-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={weeklyTrends}
                  margin={{ top: 15, right: 20, left: -10, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#334155" opacity={0.2} />
                  <XAxis
                    dataKey="minggu"
                    tick={{ fontSize: 11, fill: '#64748b', fontWeight: 'bold' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 'auto']}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '0.75rem',
                      color: '#f8fafc',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}
                    formatter={(value, name) => [`${value} Formulir`, name === 'realisasi' ? 'Realisasi Masuk' : 'Target Wajib']}
                    labelFormatter={(label) => `${label} - Periode ${periodLabel}`}
                  />
                  <Legend
                    verticalAlign="bottom"
                    wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }}
                  />
                  <Line
                    type="monotone"
                    dataKey="target"
                    name="Target Wajib"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    dot={{ r: 4, fill: '#3B82F6' }}
                    activeDot={{ r: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="realisasi"
                    name="Realisasi Pengisian"
                    stroke="#10B981"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#10B981' }}
                    activeDot={{ r: 7 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
            {weeklyTrends.map((w) => (
              <div key={w.minggu} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/40">
                <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{w.minggu}</div>
                <div className="text-sm font-black text-slate-800 dark:text-slate-100 mt-0.5">
                  {w.realisasi} <span className="text-[10px] font-normal text-slate-400">/ {w.target}</span>
                </div>
                <div className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                  {w.onTimeRate}% Disiplin
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
