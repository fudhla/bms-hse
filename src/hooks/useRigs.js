import { useState, useEffect, useCallback } from 'react';
import { API_BASE_URL } from '../constants/periodConstants';

export const FALLBACK_RIGS = [
  'BMS 01', 'BMS 02', 'BMS 03', 'BMS 03A', 'BMS 05',
  'BMS 06', 'BMS 07', 'BMS 08', 'BMS 09', 'BMS 10',
  'BMS 11', 'BMS 15', 'BMS 16', 'BMS 17', 'BMS 18',
  'BMS 19', 'BMS 20', 'BMS 21', 'BMS 22', 'BMS 23'
];

/**
 * Natural alphabetical + numerical sorting for Rig names
 * Example: BMS 01, BMS 02, BMS 03, BMS 03A, BMS 05 ... BMS 23, BMS 24
 */
export function sortRigNames(rigs = []) {
  return Array.from(new Set(rigs.filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  );
}

/**
 * Format string e.g. "BMS 01" -> "Rig BMS 01"
 */
export function formatRigBadge(rig) {
  if (!rig) return '';
  const clean = String(rig).trim();
  if (/^RIG\s+/i.test(clean)) return clean;
  return `Rig ${clean}`;
}

export function useRigs() {
  const [rigs, setRigs] = useState(() => {
    try {
      const cached = sessionStorage.getItem('bms_all_rigs');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return FALLBACK_RIGS;
  });

  const [loading, setLoading] = useState(false);

  const fetchRigs = useCallback(async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('bms_token') : null;
      const headers = token ? { 'Authorization': `Bearer ${token}` } : {};
      const res = await fetch(`${API_BASE_URL || ''}/api/rigs`, { headers });
      if (!res.ok) return;
      const json = await res.json();
      if (json && json.success && Array.isArray(json.data)) {
        const activeRigNames = json.data
          .filter(u => !u.is_archived && u.status !== 'archived')
          .map(u => u.rig_name || u.name?.replace(/^Rig\s*/i, '').trim())
          .filter(Boolean);
        
        const sorted = sortRigNames(activeRigNames.length > 0 ? activeRigNames : FALLBACK_RIGS);
        setRigs(sorted);
        try {
          sessionStorage.setItem('bms_all_rigs', JSON.stringify(sorted));
        } catch (e) {}
      }
    } catch (err) {
      console.warn('Gagal memuat daftar rig dari server:', err);
    }
  }, []);

  useEffect(() => {
    fetchRigs();

    // Listen to custom event when rig accounts are added/updated/archived
    const handleUpdate = () => fetchRigs();
    window.addEventListener('bms_rigs_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);

    // Polling every 30 seconds
    const interval = setInterval(fetchRigs, 30000);

    return () => {
      window.removeEventListener('bms_rigs_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
      clearInterval(interval);
    };
  }, [fetchRigs]);

  return { rigs, loading, refetch: fetchRigs };
}

export default useRigs;
