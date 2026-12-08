import React, { createContext, useContext, useState, useCallback } from 'react';

const PeriodContext = createContext(null);

const STORAGE_PERIOD_KEY = 'bms_selected_period';
const STORAGE_YEAR_KEY = 'bms_selected_year';
const STORAGE_MONTH_KEY = 'bms_selected_month';

/**
 * Membaca nilai awal dari localStorage
 * Aturan Fallback Default: Jika localStorage masih kosong atau datanya rusak/tidak valid (NaN),
 * fallback default WAJIB ke bulan dan tahun berjalan saat ini (new Date()).
 */
function getInitialValues() {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  try {
    // 1. Coba baca dari 'bms_selected_period' (format 'YYYY-MM')
    const savedPeriod = localStorage.getItem(STORAGE_PERIOD_KEY);
    if (savedPeriod && /^\d{4}-\d{2}$/.test(savedPeriod)) {
      const [y, m] = savedPeriod.split('-').map(Number);
      if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12 && y >= 2020 && y <= 2099) {
        return { month: m, year: y };
      }
    }

    // 2. Coba baca dari 'bms_selected_year' dan 'bms_selected_month'
    const savedYear = Number(localStorage.getItem(STORAGE_YEAR_KEY));
    const savedMonth = Number(localStorage.getItem(STORAGE_MONTH_KEY));
    if (!isNaN(savedYear) && !isNaN(savedMonth) && savedMonth >= 1 && savedMonth <= 12 && savedYear >= 2020 && savedYear <= 2099) {
      return { month: savedMonth, year: savedYear };
    }
  } catch (e) {
    console.warn('Gagal membaca periode dari localStorage:', e);
  }

  // Fallback default ke bulan dan tahun berjalan saat ini
  return { month: currentMonth, year: currentYear };
}

export function PeriodProvider({ children }) {
  // State tunggal terintegrasi agar month dan year tidak mengalami race condition
  const [values, setValues] = useState(getInitialValues);
  const selectedMonth = values.month;
  const selectedYear = values.year;

  // Persist pasangan { month, year } dan period 'YYYY-MM' secara konsisten ke localStorage
  const saveToStorage = useCallback((y, m) => {
    const periodStr = `${y}-${String(m).padStart(2, '0')}`;
    try {
      localStorage.setItem(STORAGE_PERIOD_KEY, periodStr);
      localStorage.setItem(STORAGE_YEAR_KEY, String(y));
      localStorage.setItem(STORAGE_MONTH_KEY, String(m));
    } catch (e) {
      console.warn('Gagal menyimpan periode ke localStorage:', e);
    }
  }, []);

  // Update Year & Month secara atomik dalam satu batch render
  const setPeriodYearAndMonth = useCallback((y, m) => {
    const numY = Number(y);
    const numM = Number(m);
    if (!isNaN(numY) && !isNaN(numM) && numM >= 1 && numM <= 12 && numY >= 2020 && numY <= 2099) {
      setValues({ year: numY, month: numM });
      saveToStorage(numY, numM);
    }
  }, [saveToStorage]);

  // Update Period YYYY-MM
  const setSelectedPeriod = useCallback((val) => {
    if (!val || typeof val !== 'string' || !/^\d{4}-\d{2}$/.test(val)) return;
    const [y, m] = val.split('-').map(Number);
    if (!isNaN(y) && !isNaN(m) && m >= 1 && m <= 12 && y >= 2020 && y <= 2099) {
      setValues({ year: y, month: m });
      saveToStorage(y, m);
    }
  }, [saveToStorage]);

  // Update Month (fungsional untuk menghindari stale closure)
  const setSelectedMonth = useCallback((val) => {
    const num = Number(val);
    if (!isNaN(num) && num >= 1 && num <= 12) {
      setValues(prev => {
        const next = { year: prev.year, month: num };
        saveToStorage(next.year, next.month);
        return next;
      });
    }
  }, [saveToStorage]);

  // Update Year (dukung rentang fleksibel 2020 - 2099)
  const setSelectedYear = useCallback((val) => {
    const num = Number(val);
    if (!isNaN(num) && num >= 2020 && num <= 2099) {
      setValues(prev => {
        const next = { year: num, month: prev.month };
        saveToStorage(next.year, next.month);
        return next;
      });
    }
  }, [saveToStorage]);

  // Format Periode Standar ISO: 'YYYY-MM'
  const selectedPeriod = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
  const period = selectedPeriod;

  return (
    <PeriodContext.Provider
      value={{
        selectedMonth,
        setSelectedMonth,
        selectedYear,
        setSelectedYear,
        selectedPeriod,
        setSelectedPeriod,
        setPeriodYearAndMonth,
        period
      }}
    >
      {children}
    </PeriodContext.Provider>
  );
}

export function usePeriod() {
  const context = useContext(PeriodContext);
  if (!context) {
    const now = new Date();
    const m = now.getMonth() + 1;
    const y = now.getFullYear();
    const p = `${y}-${String(m).padStart(2, '0')}`;
    return {
      selectedMonth: m,
      setSelectedMonth: () => {},
      selectedYear: y,
      setSelectedYear: () => {},
      selectedPeriod: p,
      setSelectedPeriod: () => {},
      setPeriodYearAndMonth: () => {},
      period: p
    };
  }
  return context;
}
