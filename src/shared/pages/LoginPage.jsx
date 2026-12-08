import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { 
  Lock, 
  User, 
  Eye, 
  EyeOff, 
  LogIn, 
  AlertCircle, 
  ChevronDown, 
  ChevronUp, 
  Sun, 
  Moon,
  Sparkles
} from 'lucide-react';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showAccountList, setShowAccountList] = useState(false);

  const { login } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!username.trim() || !password.trim()) {
      setError('Harap masukkan username dan password!');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch('http://localhost:5000/api/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          username: username.trim(),
          password: password.trim()
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Login gagal. Periksa kembali username dan password.');
      }

      // Simpan session user dan token
      login(data.user, data.token);

      // Arahkan ke dashboard
      navigate('/dashboard', { replace: true });
    } catch (err) {
      console.error('Login error:', err);
      setError(err.message || 'Terjadi gangguan saat menghubungkan ke server.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickFill = (u, p) => {
    setUsername(u);
    setPassword(p);
    setError('');
  };

  return (
    <div
      style={{ backgroundImage: "url('/login-bg.jpg')" }}
      className="bg-cover bg-center bg-no-repeat min-h-screen relative flex flex-col items-center justify-center p-4 selection:bg-cyan-500 selection:text-white overflow-x-hidden"
    >
      
      {/* ─── 1. OVERLAY VIGNETTE TIPIS AGAR SENJA, RIG, PORTACAMP HIJAU & WEARPACK BESMINDO TETAP HIDUP ─── */}
      <div className="fixed inset-0 z-0 pointer-events-none bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-slate-950/25" />

      {/* ─── 2. TOMBOL MODE GELAP / TERANG (POJOK KANAN ATAS) ─── */}
      <button
        type="button"
        onClick={toggleTheme}
        className="fixed top-5 right-5 bg-slate-950/55 backdrop-blur-md border border-white/20 text-white hover:bg-slate-900/75 rounded-full px-4 py-2 text-xs font-medium shadow-lg z-20 flex items-center space-x-2 cursor-pointer transition-all active:scale-95"
        title={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
      >
        {isDark ? (
          <>
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-white text-xs font-medium">Light Mode</span>
          </>
        ) : (
          <>
            <Moon className="w-3.5 h-3.5 text-cyan-300" />
            <span className="text-white text-xs font-medium">Dark Mode</span>
          </>
        )}
      </button>

      {/* ─── 3. KARTU LOGIN GLASSMORPHISM BERTINGKAT (PREMIUM TRUE FROSTED GLASS) ─── */}
      <div className="max-w-[440px] w-full relative z-10 my-auto py-4">
        <div className="bg-gradient-to-b from-white/[0.16] via-slate-900/45 to-slate-950/75 backdrop-blur-2xl border border-white/25 ring-1 ring-inset ring-white/10 shadow-[0_30px_70px_-15px_rgba(0,0,0,0.75)] rounded-2xl overflow-hidden transition-all duration-300">
          
          {/* Area Konten Form Dalam */}
          <div className="p-6 sm:p-8 pb-5">
            
            {/* Header Identitas & Branding */}
            <div className="text-center flex flex-col items-center pb-5 relative">
              
              {/* Logo Resmi PT Besmindo: Tajam, statis, bersih dengan pendaran lembut di belakangnya */}
              <div className="relative mb-3.5 flex items-center justify-center">
                <img
                  src="/besmindo-emblem.png?v=20261130"
                  onError={(e) => {
                    e.target.onerror = null;
                    e.target.src = '/besmindo-logo-new.png';
                  }}
                  alt="PT. Besmindo Materi Sewatama"
                  className="h-20 sm:h-22 w-auto object-contain mx-auto drop-shadow-[0_0_24px_rgba(255,255,255,0.35)] transition-transform duration-300 hover:scale-105"
                />
              </div>

              {/* Tipografi Korporat Presisi */}
              <div className="space-y-1">
                <h1 className="text-xl font-extrabold tracking-wide text-white drop-shadow-sm">
                  PT. BESMINDO MATERI SEWATAMA
                </h1>
                
                <p className="text-xs font-bold tracking-[0.14em] text-cyan-300 drop-shadow-[0_0_10px_rgba(34,211,238,0.4)] uppercase">
                  DRILLING &amp; WORKOVER RIG SERVICES
                </p>

                <p className="text-xs text-slate-200/85 drop-shadow-xs">
                  HSE Inspection &amp; Safety Management System
                </p>
              </div>
            </div>

            {/* Login Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              
              {/* Alert Error Box */}
              {error && (
                <div className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-rose-200 text-xs flex items-start space-x-2.5 animate-fadeIn shadow-lg backdrop-blur-sm">
                  <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5 text-rose-400" />
                  <span className="font-semibold leading-relaxed">{error}</span>
                </div>
              )}

              {/* Input 1: Username / Akun Rig */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white flex items-center justify-between">
                  <span>Username / Akun Rig</span>
                  <span className="text-[11px] text-slate-300/80 font-normal">Contoh: admin_besmindo / BMS 01</span>
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-cyan-300 transition-colors">
                    <User className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin_besmindo atau BMS 01"
                    className="w-full bg-slate-950/55 hover:bg-slate-950/65 border border-white/15 focus:border-cyan-400/80 focus:ring-2 focus:ring-cyan-400/25 text-white placeholder-slate-400 rounded-xl py-3 pl-11 pr-11 transition-all text-xs sm:text-sm font-medium backdrop-blur-sm"
                    required
                    autoFocus
                  />
                </div>
              </div>

              {/* Input 2: Kata Sandi / Password */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-white block">
                  Kata Sandi / Password
                </label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-cyan-300 transition-colors">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full bg-slate-950/55 hover:bg-slate-950/65 border border-white/15 focus:border-cyan-400/80 focus:ring-2 focus:ring-cyan-400/25 text-white placeholder-slate-400 rounded-xl py-3 pl-11 pr-11 transition-all text-xs sm:text-sm font-medium backdrop-blur-sm"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-cyan-300 transition cursor-pointer"
                    title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4 text-cyan-300" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Tombol Utama CTA (Gradasi Biru Elektrik ke Cyan Terang) */}
              <button
                type="submit"
                disabled={loading}
                className={`w-full py-3.5 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 via-sky-500 to-cyan-400 hover:brightness-110 active:scale-[0.99] shadow-lg shadow-cyan-500/30 transition-all flex items-center justify-center gap-2 text-xs sm:text-sm cursor-pointer group ${
                  loading ? 'opacity-70 cursor-not-allowed' : ''
                }`}
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <LogIn className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    <span>Masuk ke Sistem Inspeksi</span>
                  </>
                )}
              </button>
            </form>
          </div>

          {/* Panel Kolaps Quick Demo (Menyatu di Bagian Bawah Kartu) */}
          <div className="border-t border-white/15 bg-slate-950/45 px-7 py-3.5 text-xs">
            <button
              type="button"
              onClick={() => setShowAccountList(!showAccountList)}
              className="w-full flex items-center justify-between text-slate-300 hover:text-cyan-300 font-semibold transition text-[11px] py-1 cursor-pointer"
            >
              <div className="flex items-center space-x-2">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                <span>Kredensial Akses Cepat (Quick Demo)</span>
              </div>
              {showAccountList ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
            </button>

            {showAccountList && (
              <div className="mt-3 space-y-2 text-[11px] text-slate-200 max-h-52 overflow-y-auto pr-1">
                
                {/* Admin Besmindo Quick Pick */}
                <div className="p-2.5 bg-blue-950/50 rounded-xl border border-blue-400/30 backdrop-blur-sm">
                  <div className="flex justify-between items-center mb-1">
                    <span className="font-extrabold text-cyan-300">Admin (Admin Besmindo):</span>
                    <button 
                      type="button"
                      onClick={() => handleQuickFill('admin_besmindo', 'adminbesmindo')}
                      className="text-[10px] px-2.5 py-0.5 rounded bg-blue-600/50 hover:bg-blue-600 text-cyan-200 hover:text-white font-bold border border-cyan-400/30 transition cursor-pointer"
                    >
                      Pakai Akun Ini
                    </button>
                  </div>
                  <p className="text-slate-300">Username: <code className="text-cyan-300 bg-slate-900/80 px-1 py-0.5 rounded font-mono">admin_besmindo</code></p>
                  <p className="text-slate-300">Password: <code className="text-cyan-300 bg-slate-900/80 px-1 py-0.5 rounded font-mono">adminbesmindo</code></p>
                </div>

                {/* Karyawan Rig Quick Pick */}
                <div className="p-2.5 bg-slate-900/70 rounded-xl border border-white/10 space-y-1.5 backdrop-blur-sm">
                  <div className="font-extrabold text-slate-200">Karyawan Rig (20 Rig BMS 01 – BMS 23):</div>
                  <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                    <button 
                      type="button" 
                      onClick={() => handleQuickFill('BMS 01', '01010101')}
                      className="text-left p-1.5 rounded-lg bg-slate-950/80 hover:bg-blue-900/40 border border-white/10 hover:border-cyan-400/40 transition cursor-pointer"
                    >
                      <strong>BMS 01</strong>: <code className="text-cyan-300">01010101</code>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => handleQuickFill('BMS 02', '02020202')}
                      className="text-left p-1.5 rounded-lg bg-slate-950/80 hover:bg-blue-900/40 border border-white/10 hover:border-cyan-400/40 transition cursor-pointer"
                    >
                      <strong>BMS 02</strong>: <code className="text-cyan-300">02020202</code>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => handleQuickFill('BMS 03A', '03030303a')}
                      className="text-left p-1.5 rounded-lg bg-slate-950/80 hover:bg-blue-900/40 border border-white/10 hover:border-cyan-400/40 transition cursor-pointer"
                    >
                      <strong>BMS 03A</strong>: <code className="text-cyan-300">03030303a</code>
                    </button>
                    <button 
                      type="button" 
                      onClick={() => handleQuickFill('BMS 10', '10101010')}
                      className="text-left p-1.5 rounded-lg bg-slate-950/80 hover:bg-blue-900/40 border border-white/10 hover:border-cyan-400/40 transition cursor-pointer"
                    >
                      <strong>BMS 10</strong>: <code className="text-cyan-300">10101010</code>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 italic">
                    *Tersedia untuk seluruh 20 Rig aktif dengan password pengulangan nomor Rig.
                  </p>
                </div>

              </div>
            )}
          </div>

        </div>
      </div>

      {/* ─── 4. FOOTER HAK CIPTA (DI LUAR BAWAH KARTU) ─── */}
      <div className="drop-shadow-sm text-center mt-5 space-y-1 relative z-10">
        <p className="text-xs text-slate-200/90 font-normal">
          &copy; 2026 PT. Besmindo Materi Sewatama &bull; Health, Safety, and Environment (HSE) Portal
        </p>
        <p className="text-xs font-medium text-slate-300/85 tracking-wide hover:text-cyan-300 transition-colors duration-300 cursor-default">
          Developed by Fudhla Aulia
        </p>
      </div>

    </div>
  );
}
