import React from 'react';
import { AlertTriangle, RefreshCw, LogOut, Home } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndLogin = () => {
    try {
      localStorage.removeItem('bms_user');
      localStorage.removeItem('bms_token');
      sessionStorage.clear();
    } catch (e) {}
    window.location.href = '/login';
  };

  handleGoHome = () => {
    window.location.href = '/dashboard';
  };

  render() {
    if (this.state.hasError) {
      const errorMessage = this.state.error?.message || String(this.state.error) || 'Terjadi kesalahan tidak terduga pada sistem antarmuka.';

      return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-black/80 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-8 h-8" />
            </div>

            <div className="space-y-2">
              <h1 className="text-lg sm:text-xl font-black text-white">
                Terjadi Kendala Memuat Halaman
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Sistem mendeteksi galat saat memproses antarmuka aplikasi. Anda dapat memuat ulang halaman atau mereset sesi akun.
              </p>
            </div>

            {/* Error Message Box */}
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 text-left font-mono text-[11px] text-red-400 max-h-32 overflow-y-auto break-all">
              {errorMessage}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-blue-900/40 transition active:scale-98 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Muat Ulang Halaman (Reload)</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={this.handleGoHome}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Ke Beranda</span>
                </button>
                <button
                  type="button"
                  onClick={this.handleResetAndLogin}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-red-950/40 hover:text-red-300 border border-transparent hover:border-red-900/60 text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Reset & Login</span>
                </button>
              </div>
            </div>

            <p className="text-[10px] text-slate-500">
              PT. Besmindo Materi Sewatama &bull; HSE Inspection System
            </p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
