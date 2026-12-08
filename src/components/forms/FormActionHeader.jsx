import React, { useState } from 'react';
import { 
  ArrowLeft, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  AlertTriangle,
  RefreshCw, 
  Lock, 
  ShieldCheck, 
  BookOpen, 
  HelpCircle, 
  X, 
  Check, 
  Camera, 
  Info,
  Edit3,
  Save
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

// Panduan Khusus per Form
const FORM_GUIDES = {
  'apar': {
    title: 'Panduan APAR Inspection',
    docNo: 'BMSD/13/FO/HSE/12/25',
    points: [
      'Pastikan jarum manometer tekanan berada pada zona HIJAU (14-17 bar).',
      'Periksa segel pengaman dan pin penarik masih utuh dan tidak patah.',
      'Periksa kondisi selang (hose) tidak getas, retak, atau tersumbat serangga/debu.',
      'Cek tabung dari tanda korosi, penyok, atau karat berat pada bagian dasar tabung.',
      'Balikkan tabung APAR powder 2-3 kali untuk mencegah penggumpalan serbuk kimia di dasar.'
    ]
  },
  'harness': {
    title: 'Panduan Full Body Harness Inspection',
    docNo: 'BMSD/17/FO/HSE/08/26',
    points: [
      'Periksa ke-9 komponen utama: Webbing, Karabiner, D-Ring, Buckle, Jahitan, Tali, Absorber, Trauma Strap, Label.',
      'Wajib unggah FOTO bukti kondisi fisik pada ke-9 komponen yang tersedia di tabel.',
      'Pastikan safety lock karabiner mengunci otomatis dan per tidak melemah.',
      'Cek jahitan (sewing) dari benang putus, lapuk karena panas/oli, atau jamur.',
      'Klik tombol "Upload" pada kolom Gambar untuk melampirkan foto komponen dan gunakan fitur Zoom untuk preview.'
    ]
  },
  'apd': {
    title: 'Panduan PPE / APD Inspection',
    docNo: 'BMSD/22/FO/HSE/01/26',
    points: [
      'Periksa kelengkapan APD standar per kru rig: Helm (Hardhat), Kacamata (Safety Glasses), Sepatu Boot, Sarung Tangan, Coverall.',
      'Pastikan suspensi dalam helm keselamatan tidak retak atau longgar.',
      'Cek sol sepatu safety dan pelindung baja (steel toe) dari aus atau sol terkelupas.',
      'Jika ditemukan APD rusak atau tidak layak, catat di kolom catatan dan ajukan penggantian segera.'
    ]
  },
  'eyewash': {
    title: 'Panduan Eye Wash & Shower Inspection',
    docNo: 'BMSD/44/FO/HSE/12/25',
    points: [
      'Buka kran shower dan pastikan semprotan air mengalir lancar dan jernih.',
      'Periksa kedua nozel pembersih mata (eyewash) menyembur seimbang dan tidak menyakitkan mata.',
      'Pastikan penutup debu (dust cap) terpasang dan otomatis terbuka saat tuas ditekan.',
      'Jalur akses menuju Eyewash Station wajib bebas dari barang/hambatan (clear access).'
    ]
  },
  'firstaid': {
    title: 'Panduan First Aid Box Inspection',
    docNo: 'BMSD/46/FO/HSE/04/25',
    points: [
      'Cocokkan jumlah isi obat, plester, kassa steril, dan antiseptik dengan standar minimal.',
      'Periksa tanggal kedaluwarsa (expired date) seluruh cairan antiseptik dan salep.',
      'Pastikan kotak P3K dalam keadaan bersih, kering, dan mudah dijangkau saat darurat.',
      'Segera catat item yang habis untuk dilakukan restock oleh personil HSE.'
    ]
  },
  'oxigent': {
    title: 'Panduan Oxygen Inspection',
    docNo: 'BMSD/47/FO/HSE/08/21',
    points: [
      'Cek tekanan tabung pada regulator (minimal tekanan siap pakai > 1000 psi).',
      'Periksa selang masker oksigen (nasal cannula / mask) dalam keadaan higienis & terbungkus.',
      'Pastikan tabung terikat kuat di rak/dinding dan tidak berisiko terjatuh saat guncangan.',
      'Jauhkan tabung oksigen dari sumber api, percikan las, minyak, dan oli.'
    ]
  },
  'scba': {
    title: 'Panduan SCBA Inspection',
    docNo: 'BMSD/43/FO/HSE/06/25',
    points: [
      'Tekanan tabung SCBA wajib berada di atas 270 - 300 bar (zona aman pemakaian).',
      'Uji peluit peringatan tekanan rendah (low pressure whistle) apakah berbunyi saat tekanan turun.',
      'Periksa masker wajah (facepiece) dari kebocoran udara dan kelenturan tali harness kepala.',
      'Pastikan tabung dalam keadaan siap pakai untuk respon darurat gas beracun (H2S).'
    ]
  },
  'spillkit': {
    title: 'Panduan Spill Kit Inspection',
    docNo: 'BMSD/48/FO/HSE/09/21',
    points: [
      'Periksa kelengkapan bantalan penyerap oli (absorbent pads, boom/sock, pillow).',
      'Pastikan kantong limbah B3, sarung tangan nitril, dan sekop non-sparking tersedia lengkap.',
      'Cek drum/wadah spill kit tertutup rapat agar tidak kemasukan air hujan.',
      'Segera laporkan jika bahan penyerap telah terpakai untuk segera diisi ulang.'
    ]
  },
  'stretcher': {
    title: 'Panduan Stretcher Inspection',
    docNo: 'BMSD/45/FO/HSE/06/20',
    points: [
      'Periksa kondisi rangka tandu basket / lipat dari retak, bengkok, atau korosi.',
      'Pastikan seluruh sabuk pengaman tubuh korban (straps & buckles) berfungsi mengunci sempurna.',
      'Cek selimut darurat dan pelindung kepala korban dalam kondisi bersih & kering.',
      'Pastikan tandu digantung pada posisi yang tidak terhalang dan siap digunakan seketika.'
    ]
  }
};

export default function FormActionHeader({
  onBack,
  docNo,
  status,
  saveState,
  isLocked,
  isAdmin = false,
  adminEditMode = false,
  onStartAdminEdit,
  onCancelAdminEdit,
  onSaveAdminEdit,
  onExportPdf,
  onExportExcel,
  title,
  statusLaporan = 'Draft',
  catatanAdmin = '',
  onReviewReport,
  submitting = false,
  isDirty = false,
  savingDraft = false
}) {
  const { user } = useAuth();
  const effectiveIsAdmin = isAdmin || user?.role === 'admin' || user?.username === 'admin_besmindo';
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [isReturning, setIsReturning] = useState(false);

  const handleBackClick = async () => {
    if (isReturning || typeof onBack !== 'function') return;
    setIsReturning(true);
    try {
      await onBack();
    } finally {
      setIsReturning(false);
    }
  };

  const isSubmitted = status === 'submitted' || statusLaporan === 'Submitted' || statusLaporan === 'Approved';

  // Ambil info guide berdasarkan docNo atau form type
  const matchedKey = Object.keys(FORM_GUIDES).find(key => {
    return (docNo && docNo.toLowerCase().includes(key)) || 
      (FORM_GUIDES[key].docNo && docNo && FORM_GUIDES[key].docNo.replace(/\s+/g, '') === docNo.replace(/\s+/g, ''));
  });

  const guide = matchedKey ? FORM_GUIDES[matchedKey] : {
    title: title ? `Panduan ${title}` : 'Panduan Formulir Inspeksi K3',
    docNo: docNo || 'BMSD/FO/HSE/STANDARD',
    points: [
      'Periksa secara seksama setiap komponen yang tercantum pada tabel inspeksi.',
      'Tandai checklist kondisi komponen dengan teliti (✓ untuk Baik, ✕ untuk Rusak/Cacat, N/A jika Tidak Berlaku).',
      'Jika ditemukan anomali atau kerusakan, berikan catatan temuan secara jelas di kolom yang disediakan.',
      'Lengkapi tanda tangan digital penanggung jawab (HFO & Toolpusher) sebelum mengirim laporan final.'
    ]
  };

  return (
    <>
      {/* ── BANNER STATUS PENGUNCIAN & KONTROL EDIT ADMIN ── */}
      {isSubmitted && (
        <div className="mb-4">
          {!effectiveIsAdmin ? (
            /* Banner User Biasa (Rig / HFO) — Mode Read-Only Penuh (Terkunci) */
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800 shadow-sm animate-in fade-in duration-200">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                  <Lock className="w-4 h-4 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-900/80 dark:text-emerald-300 border border-emerald-300">
                      SUBMITTED (SAH / SELESAI)
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 font-medium">
                    Laporan telah disubmit dan terkunci. Perubahan data hanya dapat dilakukan oleh Administrator HSE.
                  </p>
                </div>
              </div>
            </div>
          ) : !adminEditMode ? (
            /* Banner Administrator — Mode Pratinjau Read-Only Awal (Ada Tombol Edit Formulir) */
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800 shadow-sm animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
                    <ShieldCheck className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-900/80 dark:text-emerald-300 border border-emerald-300">
                        SUBMITTED (SAH / SELESAI)
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                        (Mode Pratinjau Read-Only)
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 font-medium">
                      Laporan telah disubmit dan terkunci bagi User. Sebagai Admin, Anda dapat mengedit isian formulir ini.
                    </p>
                  </div>
                </div>

                {onStartAdminEdit && (
                  <button
                    type="button"
                    onClick={onStartAdminEdit}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white text-xs font-bold transition shadow-sm hover:shadow cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="w-4 h-4 text-white" />
                    <span>Edit Formulir</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            /* Banner Administrator — Mode Edit Terbuka (Ada Tombol Simpan Perubahan & Batal Edit) */
            <div className="p-4 rounded-2xl bg-blue-50 border-2 border-blue-400 dark:bg-blue-950/50 dark:border-blue-700 shadow-md animate-in fade-in duration-200">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm animate-pulse">
                    <Edit3 className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white shadow-xs">
                        MODE EDIT ADMINISTRATOR
                      </span>
                      <span className="text-[11px] text-blue-800 dark:text-blue-200 font-bold">
                        Semua isian formulir terbuka untuk dikoreksi
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 font-medium">
                      Lakukan koreksi data tabel atau header, lalu klik Simpan Perubahan untuk memperbarui database.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {onCancelAdminEdit && (
                    <button
                      type="button"
                      onClick={onCancelAdminEdit}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 active:bg-slate-400 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-200 text-xs font-bold transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Batal Edit</span>
                    </button>
                  )}

                  {onSaveAdminEdit && (
                    <button
                      type="button"
                      onClick={onSaveAdminEdit}
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-xs font-bold transition shadow-sm hover:shadow cursor-pointer disabled:opacity-50"
                    >
                      {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin text-white" /> : <Save className="w-3.5 h-3.5 text-white" />}
                      <span>Simpan Perubahan</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 mb-4 border-b border-slate-300">
        {/* Tombol Kembali & Status Draft/Submitted/Admin Edit */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* ── Tombol Kembali — selalu teks gelap, flush draft sebelum pindah ── */}
          <button
            type="button"
            onClick={handleBackClick}
            disabled={isReturning}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg transition text-xs shadow-sm border border-slate-300 cursor-pointer disabled:opacity-60"
          >
            {isReturning ? (
              <RefreshCw className="w-3.5 h-3.5 text-slate-700 animate-spin" />
            ) : (
              <ArrowLeft className="w-3.5 h-3.5 text-slate-700" />
            )}
            <span className="text-slate-800">{isReturning ? 'Menyimpan...' : 'Kembali'}</span>
          </button>

          {/* ── Tombol Quick Guide Modal (Hanya Tampil untuk User Rig / Non-Admin) ── */}
          {!effectiveIsAdmin && (
            <button
              type="button"
              onClick={() => setShowGuideModal(true)}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs transition border border-blue-200 shadow-2xs cursor-pointer"
              title="Buka panduan & tips pengisian formulir ini"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-600" />
              <span>Panduan Form</span>
            </button>
          )}

          {/* ── Indikator Status Approval Workflow ── */}
          {isSubmitted ? (
            effectiveIsAdmin ? (
              <div className="flex items-center space-x-2">
                <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 shadow-xs">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                  <span>SUBMITTED</span>
                </span>

                {/* Indikator Auto-Save Realtime saat Admin Mengedit */}
                {saveState === 'saving' && (
                  <span className="flex items-center space-x-1 text-[11px] text-blue-700 font-semibold">
                    <RefreshCw className="w-3 h-3 animate-spin" />
                    <span>Menyimpan pembaruan...</span>
                  </span>
                )}
                {saveState === 'saved' && (
                  <span className="flex items-center space-x-1 text-[11px] text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Pembaruan tersimpan</span>
                  </span>
                )}
              </div>
            ) : (
              <span className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                <Lock className="w-3 h-3 text-emerald-700" />
                <span>SUBMITTED</span>
              </span>
            )
          ) : (
            <div className="flex items-center space-x-2 flex-wrap gap-y-1">
              {/* Badge Draft */}
              <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                <Clock className="w-3 h-3 text-amber-700" />
                <span>Draft (Sedang Diisi)</span>
              </span>

              {/* Auto-Save / Manual Draft Indicator */}
              {(saveState === 'saving' || savingDraft) && (
                <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[11px] text-blue-700 font-semibold">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  <span>Menyimpan draft...</span>
                </span>
              )}
              {saveState === 'saved' && !savingDraft && !isDirty && (
                <span className="inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-700 font-bold">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>Draft Tersimpan</span>
                </span>
              )}
              {isDirty && saveState !== 'saving' && !savingDraft && saveState !== 'error' && (
                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] text-slate-600 font-medium">
                  <Clock className="w-3 h-3 text-amber-600" />
                  <span>Perubahan belum disimpan</span>
                </span>
              )}
              {saveState === 'error' && !savingDraft && (
                <span className="flex items-center space-x-1 text-[11px] text-rose-600 font-semibold">
                  <AlertCircle className="w-3 h-3" />
                  <span>Gagal simpan draft</span>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Nomor Dokumen Resmi */}
        {docNo && (
          <div className="flex items-center">
            <span className="hidden sm:inline font-mono text-[11px] text-slate-500 font-bold ml-auto px-2.5 py-1 bg-slate-100 rounded-md border border-slate-200">
              {docNo}
            </span>
          </div>
        )}
      </div>

      {/* ── MODAL QUICK GUIDE FORM ── */}
      {showGuideModal && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-xs p-4 animate-in fade-in duration-200"
          onClick={() => setShowGuideModal(false)}
        >
          <div 
            className="bg-white rounded-2xl max-w-lg w-full border border-slate-300 shadow-2xl overflow-hidden flex flex-col text-slate-800"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    {guide.title}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 font-bold">
                    No. Dokumen: {docNo || guide.docNo}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Body Checklist & Tips */}
            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto text-xs">
              <div className="flex items-start space-x-2 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900">
                <Info className="w-4 h-4 flex-shrink-0 mt-0.5 text-blue-600" />
                <p className="leading-relaxed">
                  Lakukan inspeksi fisik dengan teliti sebelum mengisi checklist. Perubahan otomatis tersimpan sebagai <strong>Draft</strong>.
                </p>
              </div>

              <div>
                <h4 className="font-extrabold text-xs text-slate-900 mb-2 uppercase tracking-wider">
                  Checklist &amp; Poin Kritis Pemeriksaan:
                </h4>
                <ul className="space-y-2">
                  {guide.points.map((pt, idx) => (
                    <li key={idx} className="flex items-start space-x-2.5 text-slate-700 leading-relaxed">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-[10px] flex-shrink-0 mt-0.5">
                        ✓
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-600 space-y-1">
                <div className="font-bold text-slate-800">Petunjuk Pengiriman:</div>
                <p className="text-[11px]">
                  Setelah semua unit selesai diperiksa, klik <strong>"Simpan Inspeksi"</strong> di footer bawah untuk mengunci formulir dan mengirim laporan sah ke Admin HSE Pusat.
                </p>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="p-3 border-t border-slate-200 bg-slate-50 flex justify-between items-center text-xs">
              <span className="text-[11px] text-slate-500">
                Butuh bantuan? Hubungi HSE Hotline 24 Jam
              </span>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer"
              >
                Tutup &amp; Mulai Mengisi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
