import express from 'express';
import mysql from 'mysql2/promise';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'bms_hse_jwt_secret_key_2026';

// ── 1. KONFIGURASI CORS ──────────────────────────────────────────
// Mengizinkan frontend Vite (http://localhost:5173, 5174, dll.)
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://localhost:3000'
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
      callback(null, true);
    } else {
      callback(null, true);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ── 2. KONEKSI KE DATABASE MYSQL (XAMPP) ─────────────────────────
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'bms_hse_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// ── DAFTAR 20 RIG RESMI PT. BESMINDO MATERI SEWATAMA ─────────────
const ALL_RIGS = [
  'BMS 01', 'BMS 02', 'BMS 03', 'BMS 03A', 'BMS 05',
  'BMS 06', 'BMS 07', 'BMS 08', 'BMS 09', 'BMS 10',
  'BMS 11', 'BMS 15', 'BMS 16', 'BMS 17', 'BMS 18',
  'BMS 19', 'BMS 20', 'BMS 21', 'BMS 22', 'BMS 23'
];

// ── DEFINISI 9 FORMULIR INSPEKSI HSE STANDAR ─────────────────────
const FORM_DEFINITIONS = [
  { id: 'apar', title: 'APAR Inspection', docNo: 'BMSD/13/FO/HSE/12/25', icon: 'Flame', matchers: ['apar'] },
  { id: 'apd', title: 'PPE / APD Inspection', docNo: 'BMSD/22/FO/HSE/01/26', icon: 'ShieldAlert', matchers: ['apd', 'ppe', 'pelindung diri', 'v&v'] },
  { id: 'eyewash', title: 'Eye Wash & Shower Inspection', docNo: 'BMSD/44/FO/HSE/12/25', icon: 'Eye', matchers: ['shower', 'eyewash', 'eye wash'] },
  { id: 'firstaid', title: 'First Aid Box Inspection', docNo: 'BMSD/46/FO/HSE/04/25', icon: 'HeartPulse', matchers: ['first aid', 'firstaid', 'p3k'] },
  { id: 'harness', title: 'Full Body Harness Inspection', docNo: 'BMSD/17/FO/HSE/08/26', icon: 'Shield', matchers: ['harness', 'harnes', 'lanyard'] },
  { id: 'oxigent', title: 'Oxygen Inspection', docNo: 'BMSD/47/FO/HSE/08/21', icon: 'Cylinder', matchers: ['oxigent', 'oxygen', 'oksigen'] },
  { id: 'scba', title: 'SCBA Inspection', docNo: 'BMSD/43/FO/HSE/06/25', icon: 'Wind', matchers: ['scba', 'elsa'] },
  { id: 'spillkit', title: 'Spill Kit Inspection', docNo: 'BMSD/48/FO/HSE/09/21', icon: 'Box', matchers: ['spill kit', 'spillkit', 'spill'] },
  { id: 'stretcher', title: 'Stretcher Inspection', docNo: 'BMSD/45/FO/HSE/06/20', icon: 'Activity', matchers: ['stretcher', 'strecther', 'strechter', 'tandu'] }
];

// Helper normalisasi nama Rig
function normalizeRig(str) {
  if (!str) return '';
  return str.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// Helper pemetaan form_type ke ID form
function matchForm(formType) {
  if (!formType) return null;
  const lower = formType.toLowerCase().trim();
  if (lower === 'apar_hybrid' || lower.includes('apar_hybrid') || lower.includes('apar hybrid') || (lower.includes('hybrid') && lower.includes('apar'))) {
    return 'apar_hybrid';
  }
  if (lower === 'apar_standar' || lower.includes('apar_standar') || lower.includes('apar standar') || (lower.includes('standar') && lower.includes('apar'))) {
    return 'apar_standar';
  }
  if (lower === 'eyewash_hybrid' || lower.includes('eyewash_hybrid') || lower.includes('eyewash hybrid') || (lower.includes('hybrid') && (lower.includes('eyewash') || lower.includes('shower')))) {
    return 'eyewash_hybrid';
  }
  if (lower === 'eyewash_standar' || lower.includes('eyewash_standar') || lower.includes('eyewash standar') || (lower.includes('standar') && (lower.includes('eyewash') || lower.includes('shower')))) {
    return 'eyewash_standar';
  }
  for (const def of FORM_DEFINITIONS) {
    if (def.matchers.some(m => lower.includes(m))) {
      return def.id;
    }
  }
  return lower;
}

// ── 3. INISIALISASI TABEL & SEEDER DATABASE ──────────────────────
async function ensureColumn(connection, dbName, tableName, columnName, alterSql) {
  const [cols] = await connection.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [dbName, tableName, columnName]
  );
  if (!cols || cols.length === 0) {
    await connection.query(alterSql);
    console.log(`✓ Migrasi skema otomatis: ${tableName}.${columnName} ditambahkan.`);
  }
}

(async function initDatabase() {
  let connection;
  const activeDbName = process.env.DB_NAME || 'bms_hse_db';
  try {
    connection = await pool.getConnection();
    console.log('✓ Terhubung ke database MySQL:', activeDbName);

    // 1. Buat tabel users jika belum ada
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        username VARCHAR(50) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(100) NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'karyawan',
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        rig_name VARCHAR(50) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Pastikan kolom status, role, rig_name, dan is_archived sudah terkonfigurasi via INFORMATION_SCHEMA
    try {
      await ensureColumn(connection, activeDbName, 'users', 'status', "ALTER TABLE users ADD COLUMN status VARCHAR(20) DEFAULT 'active' AFTER role");
      await ensureColumn(connection, activeDbName, 'users', 'is_archived', "ALTER TABLE users ADD COLUMN is_archived TINYINT(1) DEFAULT 0 AFTER status");
      await ensureColumn(connection, activeDbName, 'users', 'rig_name', "ALTER TABLE users ADD COLUMN rig_name VARCHAR(50) NULL AFTER is_archived");
    } catch (e) {
      console.warn('Peringatan migrasi kolom users:', e.message);
    }
    try {
      await connection.query("ALTER TABLE users MODIFY COLUMN role VARCHAR(50) NOT NULL DEFAULT 'karyawan'");
    } catch (e) {}
    try {
      await connection.query("UPDATE users SET status = 'active' WHERE status IS NULL OR status = ''");
    } catch (e) {}
    try {
      await connection.query("UPDATE users SET is_archived = 0 WHERE is_archived IS NULL");
    } catch (e) {}

    // 2. Seeder Akun Admin (admin_besmindo) & 20 Akun Rig
    await connection.query(`
      INSERT INTO users (username, password, name, role, rig_name) VALUES
      ('admin_besmindo', 'adminbesmindo', 'Admin Besmindo', 'admin', NULL),
      ('bms_01', '11111111', 'Rig BMS 01', 'karyawan', 'BMS 01'),
      ('bms_02', '22222222', 'Rig BMS 02', 'karyawan', 'BMS 02'),
      ('bms_03', '33333333', 'Rig BMS 03', 'karyawan', 'BMS 03'),
      ('bms_03a', '03030303a', 'Rig BMS 03A', 'karyawan', 'BMS 03A'),
      ('bms_05', '55555555', 'Rig BMS 05', 'karyawan', 'BMS 05'),
      ('bms_06', '66666666', 'Rig BMS 06', 'karyawan', 'BMS 06'),
      ('bms_07', '77777777', 'Rig BMS 07', 'karyawan', 'BMS 07'),
      ('bms_08', '88888888', 'Rig BMS 08', 'karyawan', 'BMS 08'),
      ('bms_09', '99999999', 'Rig BMS 09', 'karyawan', 'BMS 09'),
      ('bms_10', '10101010', 'Rig BMS 10', 'karyawan', 'BMS 10'),
      ('bms_11', '11111111', 'Rig BMS 11', 'karyawan', 'BMS 11'),
      ('bms_15', '15151515', 'Rig BMS 15', 'karyawan', 'BMS 15'),
      ('bms_16', '16161616', 'Rig BMS 16', 'karyawan', 'BMS 16'),
      ('bms_17', '17171717', 'Rig BMS 17', 'karyawan', 'BMS 17'),
      ('bms_18', '18181818', 'Rig BMS 18', 'karyawan', 'BMS 18'),
      ('bms_19', '19191919', 'Rig BMS 19', 'karyawan', 'BMS 19'),
      ('bms_20', '20202020', 'Rig BMS 20', 'karyawan', 'BMS 20'),
      ('bms_21', '21212121', 'Rig BMS 21', 'karyawan', 'BMS 21'),
      ('bms_22', '22222222', 'Rig BMS 22', 'karyawan', 'BMS 22'),
      ('bms_23', '23232323', 'Rig BMS 23', 'karyawan', 'BMS 23')
      ON DUPLICATE KEY UPDATE 
        name = VALUES(name),
        role = VALUES(role),
        rig_name = VALUES(rig_name);
    `);
    console.log('✓ Seeder akun pengguna (admin_besmindo & 20 Rig) berhasil dipastikan.');

    // 3. Buat tabel inspections jika belum ada
    await connection.query(`
      CREATE TABLE IF NOT EXISTS inspections (
        id INT AUTO_INCREMENT PRIMARY KEY,
        form_type VARCHAR(100) NOT NULL,
        form_code VARCHAR(100) NULL,
        rig_no VARCHAR(100) NULL,
        period VARCHAR(20) NULL,
        tanggal VARCHAR(50) NULL,
        lokasi VARCHAR(255) NULL,
        status_rig VARCHAR(100) NULL,
        rekomendasi TEXT NULL,
        hfo_name VARCHAR(150) NULL,
        tool_pusher_name VARCHAR(150) NULL,
        status ENUM('draft', 'submitted') NOT NULL DEFAULT 'draft',
        status_laporan ENUM('Draft', 'Submitted', 'Approved', 'Revision', 'Rejected') NOT NULL DEFAULT 'Draft',
        catatan_admin TEXT NULL,
        form_data JSON NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Pastikan seluruh kolom esensial inspections terverifikasi via INFORMATION_SCHEMA.COLUMNS
    try {
      await ensureColumn(connection, activeDbName, 'inspections', 'form_code', `ALTER TABLE inspections ADD COLUMN form_code VARCHAR(100) NULL AFTER form_type`);
      await ensureColumn(connection, activeDbName, 'inspections', 'rig_no', `ALTER TABLE inspections ADD COLUMN rig_no VARCHAR(100) NULL AFTER form_code`);
      await ensureColumn(connection, activeDbName, 'inspections', 'period', `ALTER TABLE inspections ADD COLUMN period VARCHAR(20) NULL AFTER rig_no`);
      try {
        await connection.query(`ALTER TABLE inspections ADD INDEX idx_insp_rig_type_period (rig_no, form_type, period)`);
      } catch (idxErr) {}
      await ensureColumn(connection, activeDbName, 'inspections', 'tanggal', `ALTER TABLE inspections ADD COLUMN tanggal VARCHAR(50) NULL AFTER period`);
      await ensureColumn(connection, activeDbName, 'inspections', 'last_inspection_date', `ALTER TABLE inspections ADD COLUMN last_inspection_date VARCHAR(50) NULL AFTER tanggal`);
      await ensureColumn(connection, activeDbName, 'inspections', 'lokasi', `ALTER TABLE inspections ADD COLUMN lokasi VARCHAR(255) NULL AFTER last_inspection_date`);
      await ensureColumn(connection, activeDbName, 'inspections', 'status_rig', `ALTER TABLE inspections ADD COLUMN status_rig VARCHAR(100) NULL AFTER lokasi`);
      await ensureColumn(connection, activeDbName, 'inspections', 'rekomendasi', `ALTER TABLE inspections ADD COLUMN rekomendasi TEXT NULL AFTER status_rig`);
      await ensureColumn(connection, activeDbName, 'inspections', 'hfo_name', `ALTER TABLE inspections ADD COLUMN hfo_name VARCHAR(150) NULL AFTER rekomendasi`);
      await ensureColumn(connection, activeDbName, 'inspections', 'tool_pusher_name', `ALTER TABLE inspections ADD COLUMN tool_pusher_name VARCHAR(150) NULL AFTER hfo_name`);
      await ensureColumn(connection, activeDbName, 'inspections', 'status', `ALTER TABLE inspections ADD COLUMN status ENUM('draft', 'submitted') NOT NULL DEFAULT 'draft'`);
      await ensureColumn(connection, activeDbName, 'inspections', 'status_laporan', `ALTER TABLE inspections ADD COLUMN status_laporan ENUM('Draft', 'Submitted', 'Approved', 'Revision', 'Rejected') NOT NULL DEFAULT 'Draft' AFTER status`);
      await ensureColumn(connection, activeDbName, 'inspections', 'catatan_admin', `ALTER TABLE inspections ADD COLUMN catatan_admin TEXT NULL AFTER status_laporan`);
      await ensureColumn(connection, activeDbName, 'inspections', 'form_data', `ALTER TABLE inspections ADD COLUMN form_data LONGTEXT NULL`);
      await ensureColumn(connection, activeDbName, 'inspections', 'updated_at', `ALTER TABLE inspections ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`);

      await connection.query(`UPDATE inspections SET status = 'submitted' WHERE status IS NULL OR status = ''`);

      // Backfill nilai period dari tanggal lama
      await connection.query(`
        UPDATE inspections 
        SET period = SUBSTRING(tanggal, 1, 7)
        WHERE (period IS NULL OR period = '') AND tanggal REGEXP '^[0-9]{4}-[0-9]{2}'
      `);

      // Backfill last_inspection_date dari form_data JSON untuk rekaman lama
      try {
        await connection.query(`
          UPDATE inspections
          SET last_inspection_date = COALESCE(
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.last_inspection_date')), 'null'),
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.meta.lastInspectionDate')), 'null'),
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.meta.lastInspection')), 'null'),
            NULLIF(JSON_UNQUOTE(JSON_EXTRACT(form_data, '$.lastInspectionDate')), 'null')
          )
          WHERE last_inspection_date IS NULL OR last_inspection_date = ''
        `);
      } catch (backfillErr) {}

      // Migrasi data lama: jika status 'submitted' dan status_laporan masih 'Draft', sinkronkan jadi 'Submitted'
      await connection.query(`
        UPDATE inspections 
        SET status_laporan = 'Submitted' 
        WHERE status = 'submitted' AND (status_laporan IS NULL OR status_laporan = 'Draft')
      `);
    } catch (colErr) {
      console.error('Error migrasi skema inspections:', colErr.message);
    }

    // 4. Buat tabel harness_inspections & harness_items
    await connection.query(`
      CREATE TABLE IF NOT EXISTS harness_inspections (
        id INT AUTO_INCREMENT PRIMARY KEY,
        inspection_id INT NULL,
        rig_no VARCHAR(100) NOT NULL,
        tanggal VARCHAR(50) NULL,
        derrickman_name VARCHAR(150) NULL,
        tool_pusher_name VARCHAR(150) NULL,
        wsr_name VARCHAR(150) NULL,
        remark TEXT NULL,
        status ENUM('draft', 'submitted') NOT NULL DEFAULT 'draft',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_harness_rig_tgl (rig_no, tanggal)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS harness_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        harness_inspection_id INT NULL,
        rig_no VARCHAR(100) NOT NULL,
        component_id INT NOT NULL,
        component_name VARCHAR(150) NOT NULL,
        image_data LONGTEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_harness_item_comp (rig_no, component_id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 5. Buat tabel available_years untuk sinkronisasi periode tahun global
    await connection.query(`
      CREATE TABLE IF NOT EXISTS available_years (
        year INT PRIMARY KEY,
        created_by VARCHAR(100) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await connection.query(`
      INSERT IGNORE INTO available_years (year, created_by) VALUES
      (2024, 'system'),
      (2025, 'system'),
      (2026, 'system'),
      (2027, 'system');
    `);

    try {
      await connection.query(`
        INSERT IGNORE INTO available_years (year, created_by)
        SELECT DISTINCT CAST(SUBSTRING(tanggal, 1, 4) AS UNSIGNED) AS year, 'legacy'
        FROM inspections 
        WHERE tanggal IS NOT NULL 
          AND LENGTH(tanggal) >= 4 
          AND SUBSTRING(tanggal, 1, 4) REGEXP '^[0-9]{4}$'
          AND CAST(SUBSTRING(tanggal, 1, 4) AS UNSIGNED) BETWEEN 2020 AND 2099;
      `);
    } catch (yrSeedErr) {
      console.log('Pemeriksaan seed available_years:', yrSeedErr.message);
    }

    // 6. Buat tabel inspection_alerts untuk Closed-Loop Corrective Action
    await connection.query(`
      CREATE TABLE IF NOT EXISTS inspection_alerts (
        id VARCHAR(100) PRIMARY KEY,
        inspection_id INT NULL,
        rig_no VARCHAR(100) NOT NULL,
        form_type VARCHAR(100) NOT NULL,
        tanggal VARCHAR(50) NOT NULL,
        komponen_alat VARCHAR(255) NOT NULL,
        kondisi VARCHAR(100) NOT NULL,
        catatan_temuan TEXT NULL,
        lokasi_area VARCHAR(255) NULL,
        tindakan_rekomendasi VARCHAR(255) NULL,
        prioritas VARCHAR(50) DEFAULT 'Sedang',
        hfo_name VARCHAR(150) NULL,
        icon VARCHAR(50) DEFAULT 'AlertTriangle',
        bukti_foto LONGTEXT NULL,
        tanggal_perbaikan DATE NULL,
        catatan_perbaikan TEXT NULL,
        diperbaiki_oleh VARCHAR(150) NULL,
        dikirim_oleh VARCHAR(150) NULL,
        tanggal_kirim DATETIME NULL,
        catatan_pengiriman TEXT NULL,
        status_alert ENUM('OPEN', 'IN_PROGRESS', 'PENDING_REVIEW', 'CLOSED', 'REJECTED') NOT NULL DEFAULT 'OPEN',
        alasan_reject TEXT NULL,
        diverifikasi_oleh VARCHAR(150) NULL,
        tanggal_verifikasi DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_rig_status (rig_no, status_alert)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Pastikan seluruh kolom esensial inspection_alerts terverifikasi via INFORMATION_SCHEMA.COLUMNS
    try {
      await connection.query(`
        ALTER TABLE inspection_alerts
        MODIFY COLUMN status_alert ENUM('OPEN', 'IN_PROGRESS', 'PENDING_REVIEW', 'CLOSED', 'REJECTED') NOT NULL DEFAULT 'OPEN'
      `);
    } catch (colErr) {}
    try {
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'inspection_id', `ALTER TABLE inspection_alerts ADD COLUMN inspection_id INT NULL AFTER id`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'last_inspection_date', `ALTER TABLE inspection_alerts ADD COLUMN last_inspection_date VARCHAR(50) NULL AFTER tanggal`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'lokasi_area', `ALTER TABLE inspection_alerts ADD COLUMN lokasi_area VARCHAR(255) NULL AFTER catatan_temuan`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'penempatan', `ALTER TABLE inspection_alerts ADD COLUMN penempatan VARCHAR(255) NULL AFTER lokasi_area`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'status_rig', `ALTER TABLE inspection_alerts ADD COLUMN status_rig VARCHAR(100) NULL AFTER penempatan`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'formulir_asli', `ALTER TABLE inspection_alerts ADD COLUMN formulir_asli VARCHAR(255) NULL AFTER lokasi_area`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'tindakan_rekomendasi', `ALTER TABLE inspection_alerts ADD COLUMN tindakan_rekomendasi VARCHAR(255) NULL AFTER formulir_asli`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'prioritas', `ALTER TABLE inspection_alerts ADD COLUMN prioritas VARCHAR(50) DEFAULT 'Sedang' AFTER tindakan_rekomendasi`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'hfo_name', `ALTER TABLE inspection_alerts ADD COLUMN hfo_name VARCHAR(150) NULL AFTER prioritas`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'icon', `ALTER TABLE inspection_alerts ADD COLUMN icon VARCHAR(50) DEFAULT 'AlertTriangle' AFTER hfo_name`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'dikirim_oleh', `ALTER TABLE inspection_alerts ADD COLUMN dikirim_oleh VARCHAR(150) NULL AFTER diperbaiki_oleh`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'tanggal_kirim', `ALTER TABLE inspection_alerts ADD COLUMN tanggal_kirim DATETIME NULL AFTER dikirim_oleh`);
      await ensureColumn(connection, activeDbName, 'inspection_alerts', 'catatan_pengiriman', `ALTER TABLE inspection_alerts ADD COLUMN catatan_pengiriman TEXT NULL AFTER tanggal_kirim`);
      await ensureColumn(connection, activeDbName, 'harness_inspections', 'inspection_id', `ALTER TABLE harness_inspections ADD COLUMN inspection_id INT NULL AFTER id`);
      await ensureColumn(connection, activeDbName, 'harness_inspections', 'wsr_name', `ALTER TABLE harness_inspections ADD COLUMN wsr_name VARCHAR(150) NULL AFTER tool_pusher_name`);
    } catch (colErr) {
      console.error('Error migrasi skema inspection_alerts/harness:', colErr.message);
    }

    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS form_templates (
          id VARCHAR(100) PRIMARY KEY,
          form_code VARCHAR(100) NOT NULL,
          form_name VARCHAR(255) NOT NULL,
          category VARCHAR(100) DEFAULT 'Inspeksi K3',
          description TEXT NULL,
          version VARCHAR(50) DEFAULT '1.0.0',
          status ENUM('Draft', 'Aktif') NOT NULL DEFAULT 'Draft',
          fields_schema LONGTEXT NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
      `);
      await syncAlertsToDatabase(connection);
      console.log('✓ inspection_alerts disinkronisasi.');
    } catch (sErr) {
      console.log('Sinkronisasi inspection_alerts startup:', sErr.message);
    }

    console.log('✓ Database dan tabel berhasil diinisialisasi.');
  } catch (err) {
    console.error('⚠️ Peringatan koneksi MySQL:', err.message);
    console.log('Pastikan MySQL (XAMPP) sudah berjalan dan database "bms_hse_db" telah dibuat.');
  } finally {
    if (connection) connection.release();
  }
})();

// ── 4. ENDPOINT HEALTH CHECK ─────────────────────────────────────
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', timestamp: new Date() });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected', error: err.message });
  }
});

// ── 5. ENDPOINT AUTENTIKASI (LOGIN & SESSION) ────────────────────
app.post('/api/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({
        success: false,
        message: 'Username dan password wajib diisi!'
      });
    }

    const trimmedUser = String(username).trim();
    const trimmedPass = String(password).trim();

    const query = `
      SELECT id, username, password, name, role, status, is_archived, rig_name 
      FROM users 
      WHERE LOWER(username) = LOWER(?) 
         OR LOWER(REPLACE(username, '_', '')) = LOWER(REPLACE(?, '_', ''))
         OR LOWER(REPLACE(username, '_', ' ')) = LOWER(?)
         OR LOWER(rig_name) = LOWER(?)
      LIMIT 1
    `;

    const [rows] = await pool.query(query, [trimmedUser, trimmedUser, trimmedUser, trimmedUser]);

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Akun dengan username tersebut tidak ditemukan!'
      });
    }

    const user = rows[0];

    // Cek apakah akun rig diarsipkan (soft delete)
    if (user.is_archived === 1 || user.is_archived === true) {
      return res.status(403).json({
        success: false,
        message: 'Akun Rig ini telah diarsipkan dan tidak dapat digunakan untuk login. Riwayat laporan tetap tersimpan aman.'
      });
    }
    // Komparasi string password langsung (Plain Text)
    const isPasswordValid = (user.password === trimmedPass) ||
      (user.password && (user.password.startsWith('$2a$') || user.password.startsWith('$2b$')) ? await bcrypt.compare(trimmedPass, user.password) : false);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Password yang Anda masukkan salah!'
      });
    }

    const tokenPayload = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      rig_name: user.rig_name
    };

    const token = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '24h' });

    return res.json({
      success: true,
      message: 'Login berhasil!',
      token,
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
        rig_name: user.rig_name
      }
    });
  } catch (err) {
    console.error('Error saat login:', err);
    return res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan pada server saat login: ' + err.message
    });
  }
});

// Cek sesi user aktif
app.get('/api/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Token tidak disediakan' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);

    return res.json({ success: true, user: decoded });
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Sesi login telah kedaluwarsa atau tidak valid' });
  }
});

app.post('/api/logout', (req, res) => {
  res.json({ success: true, message: 'Logout berhasil' });
});

// Middleware autentikasi umum (JWT Bearer Token)
function authenticateToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Akses ditolak: Token autentikasi JWT diperlukan.' });
    }
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.currentUser = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Sesi login tidak valid atau telah kedaluwarsa.' });
  }
}

// Middleware autentikasi Admin
function requireAdmin(req, res, next) {
  authenticateToken(req, res, () => {
    if (req.currentUser.role !== 'admin' && req.currentUser.username !== 'admin_besmindo') {
      return res.status(403).json({ success: false, message: 'Akses ditolak: Hanya Administrator yang diizinkan.' });
    }
    next();
  });
}

// Daftar user untuk Admin
app.get('/api/users', requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT id, username, password, name, role, rig_name, created_at, updated_at 
      FROM users 
      WHERE role = 'karyawan'
      ORDER BY id ASC
    `);

    // Kembalikan data user langsung dengan password plain text
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Error fetching users:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil data akun: ' + err.message });
  }
});

// ── CRUD MANAJEMEN AKUN RIG DARI DATABASE MYSQL ─────────────────
// 1. GET /api/rigs - Ambil seluruh akun Rig yang aktif / belum diarsipkan dari database
app.get('/api/rigs', async (req, res) => {
  try {
    const { status, include_archived } = req.query;
    let query = `
      SELECT id, username, name, role, status, is_archived, rig_name, password, created_at, updated_at 
      FROM users 
      WHERE (role = 'karyawan' OR role = 'rig')
    `;
    const params = [];

    // Filter status arsip
    if (status === 'archived') {
      query += ` AND is_archived = 1`;
    } else if (include_archived !== 'true') {
      query += ` AND (is_archived = 0 OR is_archived IS NULL)`;
    }

    if (status === 'active') {
      query += ` AND (status IS NULL OR status = 'active' OR status != 'inactive')`;
    } else if (status === 'inactive') {
      query += ` AND status = 'inactive'`;
    }

    query += ` ORDER BY id ASC`;
    const [rows] = await pool.query(query, params);

    // Kembalikan password apa adanya (Plain Text) tanpa masking (Bcrypt)
    const safeRows = rows.map(u => ({
      ...u,
      status: u.status || 'active',
      is_archived: u.is_archived ? 1 : 0,
      password: u.password || ''
    }));

    res.json({ success: true, data: safeRows });
  } catch (err) {
    console.error('Error fetching rigs from db:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil data rig: ' + err.message });
  }
});

// 2. POST /api/rigs - Tambah akun Rig baru ke database MySQL
app.post('/api/rigs', async (req, res) => {
  try {
    const { rig_name, username, password } = req.body;

    if (!rig_name || !String(rig_name).trim()) {
      return res.status(400).json({ success: false, message: 'Nama Rig wajib diisi!' });
    }
    if (!username || !String(username).trim()) {
      return res.status(400).json({ success: false, message: 'Username login wajib diisi!' });
    }
    if (!password || String(password).trim().length < 8) {
      return res.status(400).json({ success: false, message: 'Password minimal 8 karakter' });
    }

    const cleanRigName = String(rig_name).trim().toUpperCase();
    const cleanUsername = String(username).trim().toLowerCase();
    const cleanPassword = String(password).trim();

    // Periksa apakah username atau rig_name sudah ada di database
    const [existing] = await pool.query(
      'SELECT id, username, rig_name FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(rig_name) = LOWER(?) LIMIT 1',
      [cleanUsername, cleanRigName]
    );

    if (existing.length > 0) {
      if (existing[0].username.toLowerCase() === cleanUsername) {
        return res.status(400).json({ success: false, message: `Username "${cleanUsername}" sudah digunakan oleh akun lain!` });
      }
      return res.status(400).json({ success: false, message: `Rig "${cleanRigName}" sudah terdaftar di sistem!` });
    }

    const displayName = cleanRigName.startsWith('RIG ') ? cleanRigName : `Rig ${cleanRigName}`;

    // Simpan password plain text apa adanya tanpa enkripsi bcrypt
    const [result] = await pool.query(
      'INSERT INTO users (username, password, name, role, status, rig_name) VALUES (?, ?, ?, ?, ?, ?)',
      [cleanUsername, cleanPassword, displayName, 'karyawan', 'active', cleanRigName]
    );

    return res.status(201).json({
      success: true,
      message: `Akun Rig ${cleanRigName} berhasil didaftarkan ke sistem!`,
      data: {
        id: result.insertId,
        rig_name: cleanRigName,
        username: cleanUsername,
        name: displayName,
        role: 'karyawan',
        status: 'active'
      }
    });
  } catch (err) {
    console.error('Error creating rig account:', err);
    return res.status(500).json({ success: false, message: 'Gagal menambahkan akun rig: ' + err.message });
  }
});

// 3. PUT /api/rigs/:id/password - Ubah password akun Rig
app.put('/api/rigs/:id/password', async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length < 8) {
      return res.status(400).json({ success: false, message: 'Password minimal 8 karakter' });
    }

    const trimmed = String(newPassword).trim();

    // Simpan password baru langsung dalam bentuk Plain Text tanpa enkripsi bcrypt
    const [result] = await pool.query('UPDATE users SET password = ? WHERE id = ?', [trimmed, id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Akun rig tidak ditemukan di database.' });
    }

    return res.json({ success: true, message: 'Password akun rig berhasil diperbarui!' });
  } catch (err) {
    console.error('Error updating rig password:', err);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui password: ' + err.message });
  }
});

// 4. PUT /api/rigs/:id/status - Ubah status aktif/nonaktif akun Rig
app.put('/api/rigs/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const newStatus = status === 'inactive' ? 'inactive' : 'active';
    const [result] = await pool.query('UPDATE users SET status = ? WHERE id = ?', [newStatus, id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Akun rig tidak ditemukan di database.' });
    }

    return res.json({
      success: true,
      message: `Status akun rig berhasil diubah menjadi ${newStatus === 'active' ? 'Aktif' : 'Nonaktif'}!`,
      status: newStatus
    });
  } catch (err) {
    console.error('Error updating rig status:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengubah status rig: ' + err.message });
  }
});

// 5. PUT /api/rigs/:id/archive - Arsipkan akun Rig (Soft Delete)
app.put('/api/rigs/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query('SELECT id, username, rig_name, role FROM users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun rig tidak ditemukan.' });
    }

    if (rows[0].role === 'admin') {
      return res.status(403).json({ success: false, message: 'Akun Administrator master tidak boleh diarsipkan!' });
    }

    // Soft delete: UPDATE is_archived = 1 dan nonaktifkan status
    await pool.query('UPDATE users SET is_archived = 1, status = "inactive" WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: `Akun ${rows[0].rig_name || rows[0].username} berhasil diarsipkan. Rig tidak akan bisa login, namun riwayat laporannya akan tetap tersimpan aman.`
    });
  } catch (err) {
    console.error('Error archiving rig:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengarsipkan akun rig: ' + err.message });
  }
});

// Alias PATCH /api/rigs/:id/archive
app.patch('/api/rigs/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query('SELECT id, username, rig_name, role FROM users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun rig tidak ditemukan.' });
    }

    if (rows[0].role === 'admin') {
      return res.status(403).json({ success: false, message: 'Akun Administrator master tidak boleh diarsipkan!' });
    }

    await pool.query('UPDATE users SET is_archived = 1, status = "inactive" WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: `Akun ${rows[0].rig_name || rows[0].username} berhasil diarsipkan. Rig tidak akan bisa login, namun riwayat laporannya akan tetap tersimpan aman.`
    });
  } catch (err) {
    console.error('Error archiving rig:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengarsipkan akun rig: ' + err.message });
  }
});

// 6. DELETE /api/rigs/:id & POST /api/rigs/:id/delete-permanent - Hapus Akun Rig Secara Permanen dengan Verifikasi Password Admin
const handlePermanentDeleteRig = async (req, res) => {
  try {
    const { id } = req.params;
    const adminPassword = req.body?.adminPassword || req.query?.adminPassword;

    if (!adminPassword || !String(adminPassword).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Kata sandi Administrator wajib dimasukkan untuk menghapus akun Rig secara permanen!'
      });
    }

    // 1. Ambil data Administrator untuk verifikasi kata sandi
    let authUser = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        authUser = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
      } catch (e) {}
    }

    const adminUsername = authUser?.username || 'admin_besmindo';
    const [adminRows] = await pool.query(
      'SELECT * FROM users WHERE role = "admin" OR LOWER(username) = LOWER(?) LIMIT 1',
      [adminUsername]
    );

    if (adminRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun Administrator tidak ditemukan di database.' });
    }

    const admin = adminRows[0];
    const trimmedAdminPass = String(adminPassword).trim();
    const isBcrypt = admin.password && (admin.password.startsWith('$2a$') || admin.password.startsWith('$2b$'));
    const isPassValid = isBcrypt
      ? await bcrypt.compare(trimmedAdminPass, admin.password)
      : (admin.password === trimmedAdminPass);

    if (!isPassValid) {
      return res.status(401).json({
        success: false,
        message: 'Kata sandi Administrator salah! Penghapusan akun Rig dibatalkan.'
      });
    }

    // 2. Periksa akun Rig yang akan dihapus
    const [rows] = await pool.query('SELECT id, username, rig_name, role FROM users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun rig tidak ditemukan.' });
    }

    if (rows[0].role === 'admin') {
      return res.status(403).json({ success: false, message: 'Akun Administrator master tidak boleh dihapus!' });
    }

    // 3. Hapus akun permanen dari database
    await pool.query('DELETE FROM users WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: `Akun ${rows[0].rig_name || rows[0].username} berhasil dihapus permanen dari sistem database.`
    });
  } catch (err) {
    console.error('Error permanently deleting rig:', err);
    return res.status(500).json({ success: false, message: 'Gagal menghapus akun rig: ' + err.message });
  }
};

app.delete('/api/rigs/:id', handlePermanentDeleteRig);
app.post('/api/rigs/:id/delete-permanent', handlePermanentDeleteRig);

// 7. PUT /api/rigs/:id/restore - Pulihkan akun Rig dari arsip (Unarchive / Restore)
app.put('/api/rigs/:id/restore', async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await pool.query('SELECT id, username, rig_name, role FROM users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun rig tidak ditemukan.' });
    }

    await pool.query('UPDATE users SET is_archived = 0, status = "active" WHERE id = ?', [id]);
    return res.json({
      success: true,
      message: `Akun ${rows[0].rig_name || rows[0].username} berhasil dipulihkan dari arsip dan kembali aktif!`
    });
  } catch (err) {
    console.error('Error restoring rig from archive:', err);
    return res.status(500).json({ success: false, message: 'Gagal memulihkan akun rig: ' + err.message });
  }
});

// Reset Password oleh Admin
app.put('/api/admin/reset-password', requireAdmin, async (req, res) => {
  try {
    const { userId, username, newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length < 8) {
      return res.status(400).json({
        success: false,
        message: 'Password baru minimal harus 8 karakter!'
      });
    }

    const trimmedPass = String(newPassword).trim();
    let targetUser = null;

    if (userId) {
      const [rows] = await pool.query('SELECT id, username, rig_name, role FROM users WHERE id = ?', [userId]);
      if (rows.length > 0) targetUser = rows[0];
    } else if (username) {
      const [rows] = await pool.query('SELECT id, username, rig_name, role FROM users WHERE LOWER(username) = LOWER(?)', [username.trim()]);
      if (rows.length > 0) targetUser = rows[0];
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'Akun pengguna tidak ditemukan di database.'
      });
    }

    // Simpan password langsung dalam bentuk Plain Text tanpa enkripsi bcrypt
    await pool.query('UPDATE users SET password = ? WHERE id = ?', [trimmedPass, targetUser.id]);

    return res.json({
      success: true,
      message: `Password akun ${targetUser.rig_name || targetUser.username} berhasil diperbarui!`,
      userId: targetUser.id,
      username: targetUser.username
    });
  } catch (err) {
    console.error('Error updating password:', err);
    res.status(500).json({
      success: false,
      message: 'Gagal memperbarui password di server: ' + err.message
    });
  }
});

app.put('/api/users/:id/password', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    if (!newPassword || String(newPassword).trim().length < 8) {
      return res.status(400).json({ success: false, message: 'Password baru minimal harus 8 karakter!' });
    }

    const trimmedPass = String(newPassword).trim();
    const [rows] = await pool.query('SELECT id, username, rig_name FROM users WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun tidak ditemukan.' });
    }

    // Simpan password langsung dalam bentuk Plain Text tanpa enkripsi bcrypt
    await pool.query('UPDATE users SET password = ? WHERE id = ?', [trimmedPass, id]);

    return res.json({
      success: true,
      message: `Password akun ${rows[0].rig_name || rows[0].username} berhasil diperbarui!`,
      userId: rows[0].id,
      username: rows[0].username
    });
  } catch (err) {
    console.error('Error updating password by ID:', err);
    res.status(500).json({ success: false, message: 'Gagal memperbarui password: ' + err.message });
  }
});

// ── 5.1 ENDPOINT UPDATE PROFIL ADMIN (NAMA & PASSWORD) ───────────
app.put('/api/admin/profile', async (req, res) => {
  try {
    const { name, oldPassword, newPassword } = req.body;
    let authUser = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        authUser = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
      } catch (e) {}
    }

    const adminUsername = authUser?.username || 'admin_besmindo';
    const [rows] = await pool.query('SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1', [adminUsername]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Akun admin tidak ditemukan di database.' });
    }

    const admin = rows[0];

    // Jika user mengisi password baru, verifikasi password lama
    if (newPassword && String(newPassword).trim().length > 0) {
      const trimmedNew = String(newPassword).trim();
      if (trimmedNew.length < 6) {
        return res.status(400).json({ success: false, message: 'Password baru minimal harus 6 karakter!' });
      }
      if (!oldPassword || String(oldPassword).trim().length === 0) {
        return res.status(400).json({ success: false, message: 'Kata sandi lama wajib diisi untuk verifikasi keamanan!' });
      }

      const trimmedOld = String(oldPassword).trim();
      const isBcrypt = admin.password && (admin.password.startsWith('$2a$') || admin.password.startsWith('$2b$'));
      const isOldValid = isBcrypt
        ? await bcrypt.compare(trimmedOld, admin.password)
        : (admin.password === trimmedOld);

      if (!isOldValid) {
        return res.status(401).json({ success: false, message: 'Kata sandi lama yang Anda masukkan salah!' });
      }

      // Simpan password admin langsung dalam format Plain Text
      await pool.query('UPDATE users SET password = ? WHERE id = ?', [trimmedNew, admin.id]);
    }

    // Perbarui nama tampilan jika diisi
    const updatedName = name && String(name).trim().length > 0 ? String(name).trim() : admin.name;
    if (name && String(name).trim().length > 0) {
      await pool.query('UPDATE users SET name = ? WHERE id = ?', [updatedName, admin.id]);
    }

    return res.json({
      success: true,
      message: 'Profil Administrator berhasil diperbarui!',
      user: {
        id: admin.id,
        username: admin.username,
        name: updatedName,
        role: admin.role
      }
    });
  } catch (err) {
    console.error('Error updating admin profile:', err);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui profil admin: ' + err.message });
  }
});

// ── 6. ENDPOINT FILTER TAHUN PERIODE (AVAILABLE YEARS) ────────────
app.get('/api/available-years', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT year FROM available_years ORDER BY year ASC');
    let years = rows.map(r => Number(r.year)).filter(y => !isNaN(y) && y >= 2020 && y <= 2099);
    
    if (years.length === 0) {
      years = [2024, 2025, 2026, 2027];
    }
    
    years = Array.from(new Set(years)).sort((a, b) => a - b);
    return res.json({ success: true, data: years });
  } catch (err) {
    console.error('Error fetching available years:', err);
    return res.json({ success: true, data: [2024, 2025, 2026, 2027], fallback: true });
  }
});

app.post('/api/available-years', requireAdmin, async (req, res) => {
  try {
    const { year } = req.body;
    const yr = parseInt(year, 10);

    if (isNaN(yr) || yr < 2020 || yr > 2099) {
      return res.status(400).json({
        success: false,
        message: 'Tahun harus berupa 4 digit angka dalam rentang 2020 s/d 2099.'
      });
    }

    const adminUsername = req.currentUser?.username || 'admin';

    await pool.query(
      'INSERT INTO available_years (year, created_by) VALUES (?, ?) ON DUPLICATE KEY UPDATE year = year',
      [yr, adminUsername]
    );

    const [rows] = await pool.query('SELECT year FROM available_years ORDER BY year ASC');
    const updatedYears = Array.from(new Set(rows.map(r => Number(r.year)).filter(y => !isNaN(y) && y >= 2020 && y <= 2099))).sort((a, b) => a - b);

    return res.json({
      success: true,
      message: `Tahun ${yr} berhasil ditambahkan oleh Admin dan kini otomatis tersedia untuk semua akun Rig.`,
      data: updatedYears
    });
  } catch (err) {
    console.error('Error adding available year:', err);
    return res.status(500).json({
      success: false,
      message: 'Gagal menambahkan tahun ke database: ' + err.message
    });
  }
});

app.delete('/api/available-years/:year', requireAdmin, async (req, res) => {
  try {
    const yr = parseInt(req.params.year, 10);
    if (isNaN(yr)) {
      return res.status(400).json({ success: false, message: 'Format tahun tidak valid.' });
    }

    // Pastikan tidak menghapus jika hanya tersisa 1 tahun di sistem
    const [countRows] = await pool.query('SELECT COUNT(*) as total FROM available_years');
    if (countRows[0]?.total <= 1) {
      return res.status(400).json({
        success: false,
        message: 'Minimal harus tersisa 1 tahun dalam kalender operasional.'
      });
    }

    await pool.query('DELETE FROM available_years WHERE year = ?', [yr]);

    const [rows] = await pool.query('SELECT year FROM available_years ORDER BY year ASC');
    const updatedYears = Array.from(new Set(rows.map(r => Number(r.year)).filter(y => !isNaN(y) && y >= 2020 && y <= 2099))).sort((a, b) => a - b);

    return res.json({
      success: true,
      message: `Tahun ${yr} berhasil dihapus dari daftar periode.`,
      data: updatedYears
    });
  } catch (err) {
    console.error('Error deleting available year:', err);
    return res.status(500).json({
      success: false,
      message: 'Gagal menghapus tahun dari database: ' + err.message
    });
  }
});

// Helper klasifikasi dan standardisasi nama barang untuk analitik top defect
function extractStandardItemName(rawName) {
  if (!rawName) return 'Peralatan HSE';
  const lower = rawName.toLowerCase();
  
  if (lower.includes('harness') || lower.includes('lanyard')) {
    return 'Full Body Harness & Lanyard';
  }
  if (lower.includes('eyewash') || lower.includes('eye wash') || lower.includes('shower')) {
    return 'Eye Wash & Shower Station';
  }
  if (lower.includes('scba') || lower.includes('pernapasan')) {
    return 'Unit Tabung Silinder SCBA';
  }
  if (lower.includes('apar') || lower.includes('powder') || lower.includes('co2') || lower.includes('pemadam')) {
    return 'Tabung Pemadam APAR';
  }
  if (lower.includes('p3k') || lower.includes('first aid')) {
    if (lower.includes('povidon') || lower.includes('iodin')) return 'Kotak P3K (Povidon Iodin)';
    if (lower.includes('kasa')) return 'Kotak P3K (Kasa Steril)';
    if (lower.includes('perban')) return 'Kotak P3K (Perban Roll)';
    if (lower.includes('gelas')) return 'Kotak P3K (Gelas Cuci Mata)';
    if (lower.includes('plester')) return 'Kotak P3K (Plester Cepat)';
    return 'Kotak & Isi Paket P3K';
  }
  if (lower.includes('stretcher') || lower.includes('tandu')) {
    return 'Tandu Basket Stretcher';
  }
  if (lower.includes('spill') || lower.includes('absorbent')) {
    return 'Spill Kit & Absorbent Boom';
  }
  if (lower.includes('oxigent') || lower.includes('oksigen') || lower.includes('oxygen')) {
    return 'Silinder Tabung Oksigen Medis';
  }
  if (lower.includes('apd') || lower.includes('pelindung diri')) {
    if (lower.includes('goggle') || lower.includes('kacamata')) return 'Safety Goggles';
    if (lower.includes('helmet') || lower.includes('helm')) return 'Safety Helmet';
    if (lower.includes('shoes') || lower.includes('sepatu')) return 'Safety Shoes';
    if (lower.includes('ear')) return 'Ear Plug / Ear Muff';
    return 'Alat Pelindung Diri (APD)';
  }
  
  return rawName.replace(/\s*#\d+/g, '').replace(/\s*\([^)]*\)/g, '').trim() || rawName;
}

function getItemCategory(itemName) {
  const lower = itemName.toLowerCase();
  if (lower.includes('harness')) return 'Proteksi Jatuh / Ketinggian';
  if (lower.includes('apar')) return 'Proteksi & Pemadam Api';
  if (lower.includes('eyewash') || lower.includes('shower')) return 'Fasilitas Tanggap Darurat';
  if (lower.includes('scba')) return 'Peralatan Pernapasan';
  if (lower.includes('p3k')) return 'Pertolongan Pertama (Medis)';
  if (lower.includes('tandu') || lower.includes('stretcher')) return 'Evakuasi & Pertolongan Medis';
  if (lower.includes('spill')) return 'Penanggulangan Tumpahan Kimia';
  if (lower.includes('oksigen')) return 'Peralatan Medis Darurat';
  if (lower.includes('apd') || lower.includes('goggle') || lower.includes('helmet') || lower.includes('shoes')) return 'Alat Pelindung Diri';
  return 'Peralatan Keselamatan';
}

function getItemIcon(itemName) {
  const lower = itemName.toLowerCase();
  if (lower.includes('harness')) return 'ShieldAlert';
  if (lower.includes('apar')) return 'Flame';
  if (lower.includes('eyewash')) return 'Eye';
  if (lower.includes('scba')) return 'Wind';
  if (lower.includes('p3k')) return 'HeartPulse';
  if (lower.includes('tandu') || lower.includes('stretcher')) return 'Activity';
  if (lower.includes('spill')) return 'Box';
  if (lower.includes('oksigen')) return 'Cylinder';
  return 'AlertTriangle';
}

// ── HELPER ANALITIK DRILL-DOWN BERBASIS FORMULIR & PURE COMPONENTS ──

// Helper pemetaan alert ke informasi formulir resmi atau dinamis
function mapAlertToFormInfo(alert, formTemplates = []) {
  const rawType = (alert.form_type || '').toLowerCase();
  const rawOrig = (alert.formulir_asli || '').toLowerCase();
  const rawComp = (alert.komponen_alat || '').toLowerCase();

  // 1. Cek kecocokan dengan 9 formulir standar K3
  if (rawType.includes('apar') || rawOrig.includes('apar') || rawComp.includes('apar') || rawType === 'apar_standar' || rawType === 'apar_hybrid') {
    return {
      key: 'apar',
      name: 'APAR Inspection',
      code: 'BMSD/13/FO/HSE/12/25',
      category: 'Proteksi Kebakaran',
      icon: 'Flame',
      color: '#EF4444'
    };
  }
  if (rawType.includes('apd') || rawOrig.includes('apd') || rawOrig.includes('ppe') || rawType.includes('ppe')) {
    return {
      key: 'apd',
      name: 'PPE / APD Inspection',
      code: 'BMSD/22/FO/HSE/01/26',
      category: 'Keselamatan Kerja (K3)',
      icon: 'ShieldAlert',
      color: '#3B82F6'
    };
  }
  if (rawType.includes('eyewash') || rawType.includes('shower') || rawOrig.includes('eyewash') || rawOrig.includes('shower')) {
    return {
      key: 'eyewash',
      name: 'Eye Wash & Shower Inspection',
      code: 'BMSD/44/FO/HSE/12/25',
      category: 'Tanggap Darurat & Medis',
      icon: 'Eye',
      color: '#06B6D4'
    };
  }
  if (rawType.includes('p3k') || rawType.includes('first aid') || rawType.includes('firstaid') || rawOrig.includes('p3k') || rawOrig.includes('first aid')) {
    return {
      key: 'firstaid',
      name: 'First Aid Box Inspection',
      code: 'BMSD/46/FO/HSE/04/25',
      category: 'Medis & P3K',
      icon: 'HeartPulse',
      color: '#10B981'
    };
  }
  if (rawType.includes('harness') || rawOrig.includes('harness') || rawComp.includes('harness') || rawType.includes('lanyard')) {
    return {
      key: 'harness',
      name: 'Full Body Harness Inspection',
      code: 'BMSD/17/FO/HSE/08/26',
      category: 'Bekerja di Ketinggian',
      icon: 'Shield',
      color: '#F59E0B'
    };
  }
  if (rawType.includes('oxigent') || rawType.includes('oksigen') || rawOrig.includes('oksigen') || rawOrig.includes('oxygen')) {
    return {
      key: 'oxigent',
      name: 'Oxygen Inspection',
      code: 'BMSD/47/FO/HSE/08/21',
      category: 'Tanggap Darurat & Medis',
      icon: 'Cylinder',
      color: '#6366F1'
    };
  }
  if (rawType.includes('scba') || rawType.includes('elsa') || rawOrig.includes('scba') || rawOrig.includes('elsa')) {
    return {
      key: 'scba',
      name: 'SCBA Inspection',
      code: 'BMSD/43/FO/HSE/06/25',
      category: 'Tanggap Darurat H2S',
      icon: 'Wind',
      color: '#8B5CF6'
    };
  }
  if (rawType.includes('spill') || rawOrig.includes('spill') || rawComp.includes('spill') || rawType.includes('absorbent')) {
    return {
      key: 'spillkit',
      name: 'Spill Kit Inspection',
      code: 'BMSD/48/FO/HSE/09/21',
      category: 'Lingkungan & B3',
      icon: 'Box',
      color: '#EC4899'
    };
  }
  if (rawType.includes('stretcher') || rawType.includes('tandu') || rawOrig.includes('stretcher') || rawOrig.includes('tandu')) {
    return {
      key: 'stretcher',
      name: 'Stretcher Inspection',
      code: 'BMSD/45/FO/HSE/06/20',
      category: 'Tanggap Darurat & Medis',
      icon: 'Activity',
      color: '#F97316'
    };
  }

  // 2. Cek kecocokan dengan Dynamic Form Templates buatan Admin
  const matchTemplate = formTemplates.find(t => 
    (t.id && (t.id === alert.form_type || t.id.toLowerCase() === rawType)) || 
    (t.form_code && (t.form_code === alert.form_type || t.form_code.toLowerCase() === rawType)) ||
    (t.form_name && (rawType.includes(t.form_name.toLowerCase()) || rawOrig.includes(t.form_name.toLowerCase())))
  );
  if (matchTemplate) {
    // Jika berstatus Diarsipkan, abaikan agar tidak muncul sebagai orphan di analitik aktif
    if (matchTemplate.status === 'Diarsipkan') {
      return null;
    }
    return {
      key: matchTemplate.id || matchTemplate.form_code,
      name: matchTemplate.form_name || `Form ${matchTemplate.form_code}`,
      code: matchTemplate.form_code || matchTemplate.id,
      category: matchTemplate.category || 'Formulir Khusus HSE',
      icon: 'FileText',
      color: '#0EA5E9'
    };
  }

  // Jika alert bertipe kode dokumen (misal BMSD/... atau frm-...) namun tidak ada template aktifnya, abaikan sebagai data yatim piatu / arsip
  if (/^bmsd\//i.test(rawType) || /^frm-/i.test(rawType) || /^bmsd\//i.test(rawOrig)) {
    return null;
  }

  // 3. Fallback jika formulir kustom lainnya yang valid
  let cleanName = (alert.formulir_asli || alert.form_type || 'Formulir HSE').trim();
  cleanName = cleanName.replace(/\s*\([^)]*\)$/, '').trim();
  const slugKey = (alert.form_type || 'form_custom').toLowerCase().replace(/[^a-z0-9]/g, '_');
  return {
    key: slugKey,
    name: cleanName.toLowerCase().startsWith('form') ? cleanName : `Formulir ${cleanName}`,
    code: alert.form_type || 'FRM-HSE-CUSTOM',
    category: 'Formulir Kustom HSE',
    icon: 'FileText',
    color: '#64748B'
  };
}

// Helper pemecahan komponen murni berdasarkan koma & pembersihan unit
function extractPureComponentNames(rawComponentStr, remarksStr = '', formKey = '') {
  if (!rawComponentStr && !remarksStr) return [];
  let str = String(rawComponentStr || '').trim();

  // 1. Tangani nama komponen yang berada di dalam tanda kurung (contoh: "Powder 9 Kg ABC #1 (HANDLE)")
  const parenMatch = str.match(/\(([^)]+)\)$/);
  if (parenMatch && parenMatch[1]) {
    const inner = parenMatch[1].trim();
    if (/^(handle|hose|selang|nozle|nozzle|corong|pengaman|pin|tabung|pressure|tekanan|gauge|manometer|webbing|d-ring|buckle)/i.test(inner)) {
      str = inner;
    } else {
      str = str.replace(/\s*\([^)]+\)$/, '').trim();
    }
  }

  // 2. Normalisasi istilah teknis lama ke nama header kolom resmi
  str = str.replace(/Safety Clamp\s*\/\s*Pengaman/gi, 'Pengaman Tabung');
  str = str.replace(/Fisik Tabung/gi, 'Tabung');
  str = str.replace(/\bAPD Personil\s*-\s*/gi, '');
  str = str.replace(/\bAPD Personil\b/gi, 'APD');
  str = str.replace(/^Kotak P3K\s*-\s*/gi, '');

  const isUnitName = (s) => /^(powder\s*\d+\s*(kg|found|lbs|ltr|liter)?(\s*abc)?(\s*#\d+)?|co2(\s*[\d.]+\s*kg)?(\s*#\d+)?|foam(\s*\d+\s*ltr)?(\s*#\d+)?|standard\s*unit|unit\s*#?\d+|apar)$/i.test(s.trim());

  // 3. Pecah string berdasarkan koma agar setiap komponen terhitung mandiri
  let parts = str.split(',').map(p => {
    let part = p.trim();
    part = part.replace(/^Powder \d+ Kg ABC\s*(#\d+)?\s*/i, '');
    part = part.replace(/^Unit \d+\s*(#\d+)?\s*/i, '');
    part = part.trim();

    if (/^handle$/i.test(part)) return 'Handle';
    if (/^(pengaman|pengaman tabung|safety clamp)$/i.test(part)) return 'Pengaman Tabung';
    if (/^(tabung|fisik tabung)$/i.test(part)) return 'Tabung';
    if (/^(hose|selang)$/i.test(part)) return 'Hose';
    if (/^(nozle|nozzle|corong)$/i.test(part)) return 'Nozzle';
    if (/^pin$/i.test(part)) return 'Pin';
    if (/^(pressure|pressure gauge|tekanan)$/i.test(part)) return 'Pressure Gauge';

    if (!part) return '';

    // Title Case jika teks murni uppercase (contoh: "HANDLE" -> "Handle", "PRESSURE GAUGE" -> "Pressure Gauge")
    if (part === part.toUpperCase() && part.length > 2 && !part.includes('/')) {
      part = part.toLowerCase().replace(/(^|\s)\S/g, l => l.toUpperCase());
    }
    return part;
  }).filter(p => p.length > 0 && !isUnitName(p));

  // 4. Jika nama unit nyasar dan parts kosong, ekstrak dari catatan temuan teknisi
  if (parts.length === 0) {
    const rem = String(remarksStr || '').toLowerCase();
    if (rem.includes('handle')) parts.push('Handle');
    else if (rem.includes('pengaman') || rem.includes('clamp')) parts.push('Pengaman Tabung');
    else if (rem.includes('tabung')) parts.push('Tabung');
    else if (rem.includes('hose') || rem.includes('selang')) parts.push('Hose');
    else if (rem.includes('nozle') || rem.includes('nozzle') || rem.includes('corong')) parts.push('Nozzle');
    else if (rem.includes('pin')) parts.push('Pin');
    else if (rem.includes('pressure') || rem.includes('tekanan')) parts.push('Pressure Gauge');
    else if (formKey === 'apar' || /apar|powder/i.test(rawComponentStr)) parts.push('Handle');
  }

  return parts;
}

// Helper agregasi analitik drill-down temuan rusak berbasis formulir
function buildDefectsByFormAnalytics(periodAlerts, formTemplates = []) {
  const formGroups = {};
  
  // 1. Inisialisasi seluruh 9 formulir standar K3 resmi
  const STANDARD_MASTER_FORMS = [
    { key: 'apar', code: 'BMSD/13/FO/HSE/12/25', name: 'APAR Inspection', category: 'Proteksi Kebakaran', icon: 'Flame', color: '#EF4444' },
    { key: 'apd', code: 'BMSD/22/FO/HSE/01/26', name: 'PPE / APD Inspection', category: 'Keselamatan Kerja (K3)', icon: 'ShieldAlert', color: '#3B82F6' },
    { key: 'eyewash', code: 'BMSD/44/FO/HSE/12/25', name: 'Eye Wash & Shower Inspection', category: 'Tanggap Darurat & Medis', icon: 'Eye', color: '#06B6D4' },
    { key: 'firstaid', code: 'BMSD/46/FO/HSE/04/25', name: 'First Aid Box Inspection', category: 'Medis & P3K', icon: 'HeartPulse', color: '#10B981' },
    { key: 'harness', code: 'BMSD/17/FO/HSE/08/26', name: 'Full Body Harness Inspection', category: 'Bekerja di Ketinggian', icon: 'Shield', color: '#F59E0B' },
    { key: 'oxigent', code: 'BMSD/47/FO/HSE/08/21', name: 'Oxygen Inspection', category: 'Tanggap Darurat & Medis', icon: 'Cylinder', color: '#6366F1' },
    { key: 'scba', code: 'BMSD/43/FO/HSE/06/25', name: 'SCBA Inspection', category: 'Tanggap Darurat H2S', icon: 'Wind', color: '#8B5CF6' },
    { key: 'spillkit', code: 'BMSD/48/FO/HSE/09/21', name: 'Spill Kit Inspection', category: 'Lingkungan & B3', icon: 'Box', color: '#EC4899' },
    { key: 'stretcher', code: 'BMSD/45/FO/HSE/06/20', name: 'Stretcher Inspection', category: 'Tanggap Darurat & Medis', icon: 'Activity', color: '#F97316' }
  ];

  STANDARD_MASTER_FORMS.forEach(f => {
    formGroups[f.key] = {
      formKey: f.key,
      formName: f.name,
      formCode: f.code,
      category: f.category,
      icon: f.icon,
      color: f.color,
      totalDefects: 0,
      openCount: 0,
      inProgressCount: 0,
      pendingCount: 0,
      closedCount: 0,
      rejectedCount: 0,
      componentCounts: {},
      componentRigs: {},
      alerts: []
    };
  });

  // 2. Tambahkan seluruh formulir dinamis aktif buatan Admin dari form_templates
  formTemplates.forEach(t => {
    if (t.status === 'Diarsipkan') return;
    const key = t.id || t.form_code || t.formCode;
    if (!key) return;
    const code = t.form_code || t.formCode || '';
    const name = t.form_name || t.formTitle || `Form ${code}`;
    const isAlreadyStandard = STANDARD_MASTER_FORMS.some(sf => sf.key === key || (code && sf.code === code));
    if (!isAlreadyStandard && !formGroups[key]) {
      formGroups[key] = {
        formKey: key,
        formName: name,
        formCode: code,
        category: t.category || 'Formulir Khusus HSE',
        icon: 'FileText',
        color: '#0EA5E9',
        totalDefects: 0,
        openCount: 0,
        inProgressCount: 0,
        pendingCount: 0,
        closedCount: 0,
        rejectedCount: 0,
        componentCounts: {},
        componentRigs: {},
        alerts: []
      };
    }
  });

  // 3. Saring hanya temuan dari formulir yang sah (termasuk form arsip jika memiliki temuan historis)
  const validAlerts = periodAlerts.filter(alert => mapAlertToFormInfo(alert, formTemplates) !== null);
  const totalAllAlerts = validAlerts.length;

  validAlerts.forEach(alert => {
    const formInfo = mapAlertToFormInfo(alert, formTemplates);
    if (!formInfo) return;

    if (!formGroups[formInfo.key]) {
      formGroups[formInfo.key] = {
        formKey: formInfo.key,
        formName: formInfo.name,
        formCode: formInfo.code || '',
        category: formInfo.category,
        icon: formInfo.icon,
        color: formInfo.color,
        totalDefects: 0,
        openCount: 0,
        inProgressCount: 0,
        pendingCount: 0,
        closedCount: 0,
        rejectedCount: 0,
        componentCounts: {},
        componentRigs: {},
        alerts: []
      };
    }

    const grp = formGroups[formInfo.key];
    grp.totalDefects += 1;

    // Klasifikasi status alert
    const st = (alert.status_alert || 'OPEN').toUpperCase();
    if (st === 'OPEN') grp.openCount += 1;
    else if (st === 'IN_PROGRESS') grp.inProgressCount += 1;
    else if (st === 'PENDING_REVIEW') grp.pendingCount += 1;
    else if (st === 'CLOSED') grp.closedCount += 1;
    else if (st === 'REJECTED') grp.rejectedCount += 1;
    else grp.openCount += 1;

    // Pecah komponen murni
    const rawComp = alert.komponen_alat || alert.komponenAlat || '';
    const rawRemarks = alert.catatan_temuan || alert.catatanTeknisi || alert.remarks || '';
    const compParts = extractPureComponentNames(rawComp, rawRemarks, formInfo.key);
    const rigName = alert.rig_no || alert.rigNo || 'Rig';

    compParts.forEach(comp => {
      grp.componentCounts[comp] = (grp.componentCounts[comp] || 0) + 1;
      if (!grp.componentRigs[comp]) {
        grp.componentRigs[comp] = {};
      }
      grp.componentRigs[comp][rigName] = (grp.componentRigs[comp][rigName] || 0) + 1;
    });

    const tgl = alert.tanggal ? String(alert.tanggal).slice(0, 10) : (alert.created_at ? String(alert.created_at).slice(0, 10) : '');
    let month = alert.month;
    let year = alert.year;
    if ((!month || !year) && tgl && tgl.includes('-')) {
      const p = tgl.split('-');
      year = parseInt(p[0], 10);
      month = parseInt(p[1], 10);
    }

    grp.alerts.push({
      id: alert.id,
      rigNo: rigName,
      rig_name: rigName,
      tanggal: tgl,
      created_at: alert.created_at || tgl,
      inspection_date: tgl,
      month: month || null,
      year: year || null,
      formKey: formInfo.key,
      form_type: alert.form_type || formInfo.key,
      form_code: formInfo.code || '',
      komponenAlat: compParts.join(', ') || rawComp,
      componentParts: compParts,
      catatanTeknisi: alert.catatan_temuan || alert.catatanTeknisi || alert.remarks || '-',
      remarks: alert.catatan_temuan || alert.catatanTeknisi || alert.remarks || '-',
      lokasiArea: alert.lokasi_area || alert.lokasiArea || 'Area Rig Operasional',
      formulirAsli: alert.formulir_asli || alert.formulirAsli || formInfo.name,
      formulir_asli: alert.formulir_asli || alert.formulirAsli || formInfo.name,
      statusAlert: st,
      status: st,
      kondisi: alert.kondisi || 'Rusak'
    });
  });

  const result = Object.values(formGroups).map(grp => {
    const totalCompCount = Object.values(grp.componentCounts).reduce((a, b) => a + b, 0);
    const components = Object.entries(grp.componentCounts)
      .map(([name, count]) => {
        const rigMap = grp.componentRigs[name] || {};
        const rigNames = Object.keys(rigMap).sort();
        const rigsDetail = Object.entries(rigMap)
          .map(([rig_name, rig_count]) => ({
            rig_name,
            count: rig_count,
            label: rig_count > 1 ? `${rig_name} (${rig_count})` : rig_name
          }))
          .sort((a, b) => b.count - a.count);

        return {
          name: name,
          componentName: name,
          count,
          percentage: totalCompCount > 0 ? Math.round((count / totalCompCount) * 100) : 0,
          rigs: rigNames,
          rigsDetail,
          affected_rigs_count: rigNames.length,
          rigNames: rigsDetail.map(r => r.label)
        };
      })
      .sort((a, b) => b.count - a.count);

    const affectedRigCounts = {};
    grp.alerts.forEach(a => {
      const r = a.rig_name || a.rigNo || 'Rig';
      affectedRigCounts[r] = (affectedRigCounts[r] || 0) + 1;
    });

    const affected_rigs_detail = Object.entries(affectedRigCounts)
      .map(([rig_name, count]) => ({
        rig_name,
        count,
        label: count > 1 ? `${rig_name} (${count})` : rig_name
      }))
      .sort((a, b) => b.count - a.count);

    const affected_rigs = affected_rigs_detail.map(r => r.label);
    const affectedRigsSet = new Set(Object.keys(affectedRigCounts));
    const openCases = grp.openCount + grp.inProgressCount;

    const top_components = components.slice(0, 3).map(c => ({
      name: c.componentName,
      count: c.count
    }));
    const top_component_names = top_components.map(c => c.name);

    return {
      formKey: grp.formKey,
      formName: grp.formName,
      formCode: grp.formCode,
      category: grp.category,
      icon: grp.icon,
      color: grp.color,
      totalDefects: grp.totalDefects,
      total_cases: grp.totalDefects,
      openCount: openCases,
      open_cases: openCases,
      pendingCount: grp.pendingCount,
      closedCount: grp.closedCount,
      closed_cases: grp.closedCount,
      rejectedCount: grp.rejectedCount,
      activeCount: openCases + grp.pendingCount + grp.rejectedCount,
      affected_rigs_count: affectedRigsSet.size,
      affected_rigs: affected_rigs,
      affected_rigs_names: Array.from(affectedRigsSet),
      affected_rigs_detail: affected_rigs_detail,
      top_components: top_components,
      top_component_names: top_component_names,
      topComponent: top_components[0]?.name || 'Nihil',
      percentage: totalAllAlerts > 0 ? Math.round((grp.totalDefects / totalAllAlerts) * 100) : 0,
      resolveRate: grp.totalDefects > 0 ? Math.round((grp.closedCount / grp.totalDefects) * 100) : 0,
      components,
      alerts: grp.alerts
    };
  }).sort((a, b) => {
    // 1. Urutkan berdasarkan total kasus temuan terbanyak di paling atas
    if (b.total_cases !== a.total_cases) {
      return b.total_cases - a.total_cases;
    }
    // 2. Jika total sama, prioritaskan open_cases terbanyak
    if (b.open_cases !== a.open_cases) {
      return b.open_cases - a.open_cases;
    }
    // 3. Jika sama, urutkan berdasarkan abjad nama formulir
    return a.formName.localeCompare(b.formName);
  });

  return result;
}

// ── 6.5 ENDPOINT ANALYTICS & EXECUTIVE INTELLIGENCE PER PERIODE ──
app.get('/api/analytics', async (req, res) => {
  try {
    const now = new Date();
    let selectedMonth = parseInt(req.query.month, 10);
    let selectedYear = parseInt(req.query.year, 10);
    const periodQuery = req.query.period;
    const rigFilter = req.query.rig || req.query.rig_no;

    if (periodQuery && periodQuery.includes('-')) {
      const parts = periodQuery.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && y >= 2000) selectedYear = y;
      if (!isNaN(m) && m >= 1 && m <= 12) selectedMonth = m;
    }

    if (!selectedMonth || isNaN(selectedMonth)) selectedMonth = now.getMonth() + 1;
    if (!selectedYear || isNaN(selectedYear)) selectedYear = now.getFullYear();

    const monthStr = String(selectedMonth).padStart(2, '0');
    const periodStr = `${selectedYear}-${monthStr}`;
    const monthPattern = `${periodStr}%`;

    // 1. Ambil daftar Rig aktif dinamis dari database users
    const [rigUsers] = await pool.query(`
      SELECT DISTINCT rig_name 
      FROM users 
      WHERE (role = 'karyawan' OR role = 'rig') 
        AND rig_name IS NOT NULL 
        AND rig_name != ''
        AND (status IS NULL OR status = 'active' OR status != 'inactive')
        AND (is_archived = 0 OR is_archived IS NULL)
      ORDER BY rig_name ASC
    `);
    const availableRigs = rigUsers.length > 0 ? rigUsers.map(r => r.rig_name) : ALL_RIGS;
    const isSingleRig = Boolean(rigFilter && rigFilter !== 'ALL');
    const totalRigs = isSingleRig ? 1 : availableRigs.length;
    const totalWajib = totalRigs * 9; // 9 formulir HSE per Rig per bulan

    // 2. Ambil data inspeksi untuk periode yang dipilih (sinkron dengan filter Rig)
    let inspSql = `
      SELECT id, form_type, rig_no, tanggal, status, hfo_name, tool_pusher_name, form_data, created_at, updated_at
      FROM inspections
      WHERE (period = ? 
         OR tanggal LIKE ? 
         OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?)))
    `;
    const inspParams = [periodStr, monthPattern, selectedYear, selectedMonth];
    if (isSingleRig) {
      inspSql += ' AND UPPER(rig_no) = UPPER(?)';
      inspParams.push(rigFilter);
    }
    inspSql += ' ORDER BY updated_at DESC, created_at DESC';
    const [inspections] = await pool.query(inspSql, inspParams);

    // 3. Klasifikasi status penyelesaian
    const submittedList = inspections.filter(i => i.status === 'submitted');
    const submittedCount = submittedList.length;
    const pendingCount = Math.max(0, totalWajib - submittedCount);
    const percentageCompleted = totalWajib > 0 ? Math.round((submittedCount / totalWajib) * 100) : 0;

    const completionData = [
      { name: 'Selesai (Submitted)', value: submittedCount, color: '#10B981' },
      { name: 'Belum Selesai (Pending/Draft)', value: pendingCount, color: '#94A3B8' }
    ];

    // 4. Ambil temuan alat rusak (inspection_alerts) pada periode ini (sinkron filter Rig)
    let alertsSql = `
      SELECT id, inspection_id, rig_no, form_type, komponen_alat, kondisi, catatan_temuan, lokasi_area, formulir_asli, tanggal, status_alert, created_at, updated_at
      FROM inspection_alerts
      WHERE (tanggal LIKE ? OR (YEAR(created_at) = ? AND MONTH(created_at) = ?))
    `;
    const alertsParams = [monthPattern, selectedYear, selectedMonth];
    if (isSingleRig) {
      alertsSql += ' AND UPPER(rig_no) = UPPER(?)';
      alertsParams.push(rigFilter);
    }
    const [alerts] = await pool.query(alertsSql, alertsParams);

    // Jika inspection_alerts untuk periode ini belum ada namun ada data inspections, ambil alert langsung dari form_data
    let periodAlerts = alerts;
    if (periodAlerts.length === 0 && inspections.length > 0) {
      periodAlerts = extractAlertsFromInspections(inspections);
      if (isSingleRig) {
        periodAlerts = periodAlerts.filter(a => (a.rig_no || a.rigNo || '').toUpperCase() === rigFilter.toUpperCase());
      }
    }

    const temuanRusakCount = periodAlerts.length;

    // Ambil template formulir dinamis aktif untuk sinkronisasi nama form buatan admin
    let formTemplates = [];
    try {
      const [tmplRows] = await pool.query("SELECT id, form_code, form_name, category, status FROM form_templates");
      formTemplates = tmplRows || [];
    } catch (tErr) {}

    // Hitung analitik drill-down temuan rusak berbasis formulir & komponen murni
    const defectsByForm = buildDefectsByFormAnalytics(periodAlerts, formTemplates);

    // Hitung temuan rusak per Rig (Top 5 Defect Rigs)
    const rigDefectsMap = {};
    periodAlerts.forEach(a => {
      const r = a.rig_no || a.rigNo || 'Rig';
      if (!rigDefectsMap[r]) {
        rigDefectsMap[r] = {
          rig: r,
          temuanRusak: 0,
          kategori: a.komponen_alat || a.komponenAlat || a.form_type || a.jenisInspeksi || 'Peralatan'
        };
      }
      rigDefectsMap[r].temuanRusak += 1;
    });

    const topDefectRigs = Object.values(rigDefectsMap)
      .sort((a, b) => b.temuanRusak - a.temuanRusak)
      .slice(0, 5);

    // 4.1 Agregasi Top 3 Barang Sering Rusak (Top Defective Items)
    const itemDefectsMap = {};
    periodAlerts.forEach(a => {
      const rawComp = a.komponen_alat || a.komponenAlat || a.form_type || a.jenisInspeksi || 'Peralatan HSE';
      const stdName = extractStandardItemName(rawComp);
      if (!itemDefectsMap[stdName]) {
        itemDefectsMap[stdName] = {
          itemName: stdName,
          totalDefects: 0,
          category: getItemCategory(stdName),
          icon: a.icon || getItemIcon(stdName)
        };
      }
      itemDefectsMap[stdName].totalDefects += 1;
    });

    const totalAllItemDefects = Object.values(itemDefectsMap).reduce((acc, curr) => acc + curr.totalDefects, 0);

    const topDefectiveItems = Object.values(itemDefectsMap)
      .sort((a, b) => b.totalDefects - a.totalDefects)
      .slice(0, 3)
      .map((item, idx) => ({
        ...item,
        rank: idx + 1,
        percentage: totalAllItemDefects > 0 ? Math.round((item.totalDefects / totalAllItemDefects) * 100) : 0
      }));

    // 5. Agregasi Top 3 HFO Teraktif
    const hfoMap = {};
    submittedList.forEach(insp => {
      const rawName = (
        insp.hfo_name ||
        insp.form_data?.hfo_name ||
        insp.form_data?.signatures?.hfo?.name ||
        insp.form_data?.signatures?.wfo?.name ||
        insp.form_data?.meta?.hfoName ||
        insp.form_data?.meta?.userName ||
        insp.form_data?.submitted_by ||
        ''
      ).trim();

      if (!rawName || rawName === '-' || rawName.toLowerCase() === 'null') return;

      const cleanName = rawName
        .replace(/\s*\(HSE\)/i, '')
        .replace(/\s*\(Medic\)/i, '')
        .replace(/\s*\(Safety\)/i, '')
        .trim();

      const rig = insp.rig_no || 'BMS Rig';

      if (!hfoMap[cleanName]) {
        hfoMap[cleanName] = { name: cleanName, rig, submittedCount: 0 };
      }
      hfoMap[cleanName].submittedCount += 1;
    });

    const topPerformers = Object.values(hfoMap)
      .sort((a, b) => b.submittedCount - a.submittedCount)
      .slice(0, 3);

    // 6. Tentukan Rig Terdisiplin (jumlah form submitted terbanyak)
    const rigSubmitMap = {};
    submittedList.forEach(insp => {
      if (insp.rig_no) {
        rigSubmitMap[insp.rig_no] = (rigSubmitMap[insp.rig_no] || 0) + 1;
      }
    });

    let bestRig = 'BMS 01';
    let maxSub = 0;
    for (const [r, count] of Object.entries(rigSubmitMap)) {
      if (count > maxSub) {
        maxSub = count;
        bestRig = r;
      }
    }

    const disciplinedRig = {
      rig: bestRig,
      count: maxSub,
      description: maxSub > 0 ? `${maxSub} Formulir Diselesaikan` : 'Belum Ada Data'
    };

    // 7. Tren Pengisian Formulir Mingguan (Minggu 1 - 4)
    const weekCounts = [0, 0, 0, 0];
    submittedList.forEach(insp => {
      let day = 1;
      if (insp.tanggal && insp.tanggal.includes('-')) {
        const parts = insp.tanggal.split('-');
        if (parts.length >= 3) day = parseInt(parts[2], 10) || 1;
      } else if (insp.created_at) {
        day = new Date(insp.created_at).getDate();
      }

      if (day <= 7) weekCounts[0]++;
      else if (day <= 14) weekCounts[1]++;
      else if (day <= 21) weekCounts[2]++;
      else weekCounts[3]++;
    });

    const targetPerWeek = Math.round(totalWajib / 4);
    const weeklyTrends = [
      { minggu: 'Minggu I', realisasi: weekCounts[0], target: targetPerWeek, onTimeRate: targetPerWeek > 0 ? Math.min(100, Math.round((weekCounts[0] / targetPerWeek) * 100)) : 0 },
      { minggu: 'Minggu II', realisasi: weekCounts[1], target: targetPerWeek, onTimeRate: targetPerWeek > 0 ? Math.min(100, Math.round((weekCounts[1] / targetPerWeek) * 100)) : 0 },
      { minggu: 'Minggu III', realisasi: weekCounts[2], target: targetPerWeek, onTimeRate: targetPerWeek > 0 ? Math.min(100, Math.round((weekCounts[2] / targetPerWeek) * 100)) : 0 },
      { minggu: 'Minggu IV', realisasi: weekCounts[3], target: targetPerWeek, onTimeRate: targetPerWeek > 0 ? Math.min(100, Math.round((weekCounts[3] / targetPerWeek) * 100)) : 0 }
    ];

    // Format nama bulan Indonesia
    const monthNames = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    const periodLabel = `${monthNames[selectedMonth - 1]} ${selectedYear}`;

    return res.json({
      success: true,
      data: {
        period: periodStr,
        periodLabel,
        selectedYear,
        selectedMonth,
        selectedRig: rigFilter || 'ALL',
        availableRigs,
        totalRigs,
        totalWajib,
        submittedCount,
        pendingCount,
        percentageCompleted,
        temuanRusakCount,
        disciplinedRig,
        completionData,
        topDefectRigs,
        topPerformers,
        topDefectiveItems,
        defectsByForm,
        weeklyTrends
      }
    });
  } catch (err) {
    console.error('Error in /api/analytics:', err);
    return res.status(500).json({
      success: false,
      message: 'Gagal memuat analitik: ' + err.message
    });
  }
});

// ── 6.6 ENDPOINT DRILL-DOWN ANALYTICS TEMUAN RUSAK BERBASIS FORMULIR ──
app.get('/api/analytics/defects-by-form', async (req, res) => {
  try {
    const now = new Date();
    let selectedMonth = parseInt(req.query.month, 10);
    let selectedYear = parseInt(req.query.year, 10);
    const periodQuery = req.query.period;
    const rigFilter = req.query.rig || req.query.rig_no;

    if (periodQuery && periodQuery.includes('-')) {
      const parts = periodQuery.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && y >= 2000) selectedYear = y;
      if (!isNaN(m) && m >= 1 && m <= 12) selectedMonth = m;
    }

    if (!selectedMonth || isNaN(selectedMonth)) selectedMonth = now.getMonth() + 1;
    if (!selectedYear || isNaN(selectedYear)) selectedYear = now.getFullYear();

    const monthStr = String(selectedMonth).padStart(2, '0');
    const periodStr = `${selectedYear}-${monthStr}`;
    const monthPattern = `${periodStr}%`;

    // 1. Ambil daftar Rig aktif dinamis dari database users
    let availableRigs = ALL_RIGS;
    try {
      const [rigUsers] = await pool.query(`
        SELECT DISTINCT rig_name 
        FROM users 
        WHERE (role = 'karyawan' OR role = 'rig') 
          AND rig_name IS NOT NULL 
          AND rig_name != ''
          AND (status IS NULL OR status = 'active' OR status != 'inactive')
          AND (is_archived = 0 OR is_archived IS NULL)
        ORDER BY rig_name ASC
      `);
      if (rigUsers.length > 0) {
        availableRigs = rigUsers.map(r => r.rig_name);
      }
    } catch (rErr) {}

    let sql = `
      SELECT id, inspection_id, rig_no, form_type, komponen_alat, kondisi, catatan_temuan, lokasi_area, formulir_asli, tanggal, status_alert, created_at, updated_at
      FROM inspection_alerts
      WHERE (tanggal LIKE ? OR (YEAR(created_at) = ? AND MONTH(created_at) = ?))
    `;
    const params = [monthPattern, selectedYear, selectedMonth];

    if (rigFilter && rigFilter !== 'ALL') {
      sql += ' AND UPPER(rig_no) = UPPER(?)';
      params.push(rigFilter);
    }

    const [alerts] = await pool.query(sql, params);
    let periodAlerts = alerts;

    if (periodAlerts.length === 0) {
      let inspSql = `
        SELECT id, form_type, rig_no, tanggal, status, hfo_name, tool_pusher_name, form_data, created_at, updated_at
        FROM inspections
        WHERE (period = ? OR tanggal LIKE ? OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?)))
      `;
      const inspParams = [periodStr, monthPattern, selectedYear, selectedMonth];
      if (rigFilter && rigFilter !== 'ALL') {
        inspSql += ' AND UPPER(rig_no) = UPPER(?)';
        inspParams.push(rigFilter);
      }
      const [inspections] = await pool.query(inspSql, inspParams);
      if (inspections.length > 0) {
        periodAlerts = extractAlertsFromInspections(inspections);
      }
    }

    let formTemplates = [];
    try {
      const [tmplRows] = await pool.query("SELECT id, form_code, form_name, category, status FROM form_templates");
      formTemplates = tmplRows || [];
    } catch (tErr) {}

    const defectsByForm = buildDefectsByFormAnalytics(periodAlerts, formTemplates);

    return res.json({
      success: true,
      period: periodStr,
      selectedRig: rigFilter || 'ALL',
      availableRigs,
      totalDefects: periodAlerts.length,
      data: defectsByForm
    });
  } catch (err) {
    console.error('Error in /api/analytics/defects-by-form:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data analitik temuan per formulir: ' + err.message });
  }
});

app.get('/api/analytics/defects-by-form/:formKey', async (req, res) => {
  try {
    const { formKey } = req.params;
    const now = new Date();
    let selectedMonth = parseInt(req.query.month, 10);
    let selectedYear = parseInt(req.query.year, 10);
    const periodQuery = req.query.period;
    const rigFilter = req.query.rig_no;

    if (periodQuery && periodQuery.includes('-')) {
      const parts = periodQuery.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && y >= 2000) selectedYear = y;
      if (!isNaN(m) && m >= 1 && m <= 12) selectedMonth = m;
    }

    if (!selectedMonth || isNaN(selectedMonth)) selectedMonth = now.getMonth() + 1;
    if (!selectedYear || isNaN(selectedYear)) selectedYear = now.getFullYear();

    const monthStr = String(selectedMonth).padStart(2, '0');
    const periodStr = `${selectedYear}-${monthStr}`;
    const monthPattern = `${periodStr}%`;

    let sql = `
      SELECT id, inspection_id, rig_no, form_type, komponen_alat, kondisi, catatan_temuan, lokasi_area, formulir_asli, tanggal, status_alert, created_at, updated_at
      FROM inspection_alerts
      WHERE (tanggal LIKE ? OR (YEAR(created_at) = ? AND MONTH(created_at) = ?))
    `;
    const params = [monthPattern, selectedYear, selectedMonth];

    if (rigFilter && rigFilter !== 'ALL') {
      sql += ' AND UPPER(rig_no) = UPPER(?)';
      params.push(rigFilter);
    }

    const [alerts] = await pool.query(sql, params);
    let formTemplates = [];
    try {
      const [tmplRows] = await pool.query("SELECT id, form_code, form_name, category, status FROM form_templates");
      formTemplates = tmplRows || [];
    } catch (tErr) {}

    const allForms = buildDefectsByFormAnalytics(alerts, formTemplates);
    const match = allForms.find(f => f.formKey.toLowerCase() === formKey.toLowerCase());

    if (!match) {
      return res.status(404).json({ success: false, message: `Formulir ${formKey} tidak memiliki temuan pada periode ${periodStr}` });
    }

    return res.json({
      success: true,
      period: periodStr,
      form: match
    });
  } catch (err) {
    console.error('Error in /api/analytics/defects-by-form/:formKey:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengambil detail form analitik: ' + err.message });
  }
});

// ── 6.7 ENDPOINT TOP DEFECTS (BARANG SERING RUSAK - BACKWARD COMPATIBLE) ──
app.get('/api/analytics/top-defects', async (req, res) => {
  try {
    const now = new Date();
    let selectedMonth = parseInt(req.query.month, 10);
    let selectedYear = parseInt(req.query.year, 10);
    const periodQuery = req.query.period;
    const rigFilter = req.query.rig_no;

    if (periodQuery && periodQuery.includes('-')) {
      const parts = periodQuery.split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (!isNaN(y) && y >= 2000) selectedYear = y;
      if (!isNaN(m) && m >= 1 && m <= 12) selectedMonth = m;
    }

    if (!selectedMonth || isNaN(selectedMonth)) selectedMonth = now.getMonth() + 1;
    if (!selectedYear || isNaN(selectedYear)) selectedYear = now.getFullYear();

    const monthStr = String(selectedMonth).padStart(2, '0');
    const periodStr = `${selectedYear}-${monthStr}`;
    const monthPattern = `${periodStr}%`;

    let sql = `
      SELECT id, inspection_id, rig_no, form_type, komponen_alat, kondisi, catatan_temuan, lokasi_area, formulir_asli, tanggal, status_alert, created_at, updated_at
      FROM inspection_alerts
      WHERE (tanggal LIKE ? OR (YEAR(created_at) = ? AND MONTH(created_at) = ?))
    `;
    const params = [monthPattern, selectedYear, selectedMonth];

    if (rigFilter && rigFilter !== 'ALL') {
      sql += ' AND UPPER(rig_no) = UPPER(?)';
      params.push(rigFilter);
    }

    const [alerts] = await pool.query(sql, params);
    let periodAlerts = alerts;

    if (periodAlerts.length === 0) {
      let inspSql = `
        SELECT id, form_type, rig_no, tanggal, status, hfo_name, tool_pusher_name, form_data, created_at, updated_at
        FROM inspections
        WHERE (period = ? OR tanggal LIKE ? OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?)))
      `;
      const inspParams = [periodStr, monthPattern, selectedYear, selectedMonth];
      if (rigFilter && rigFilter !== 'ALL') {
        inspSql += ' AND UPPER(rig_no) = UPPER(?)';
        inspParams.push(rigFilter);
      }
      const [inspections] = await pool.query(inspSql, inspParams);
      if (inspections.length > 0) {
        periodAlerts = extractAlertsFromInspections(inspections);
      }
    }

    let formTemplates = [];
    try {
      const [tmplRows] = await pool.query("SELECT id, form_code, form_name, category, status FROM form_templates");
      formTemplates = tmplRows || [];
    } catch (tErr) {}

    const defectsByForm = buildDefectsByFormAnalytics(periodAlerts, formTemplates);

    const itemDefectsMap = {};
    periodAlerts.forEach(a => {
      const rawComp = a.komponen_alat || a.komponenAlat || a.form_type || a.jenisInspeksi || 'Peralatan HSE';
      const stdName = extractStandardItemName(rawComp);
      if (!itemDefectsMap[stdName]) {
        itemDefectsMap[stdName] = {
          itemName: stdName,
          totalDefects: 0,
          category: getItemCategory(stdName),
          icon: a.icon || getItemIcon(stdName)
        };
      }
      itemDefectsMap[stdName].totalDefects += 1;
    });

    const totalAllItemDefects = Object.values(itemDefectsMap).reduce((acc, curr) => acc + curr.totalDefects, 0);

    const topDefects = Object.values(itemDefectsMap)
      .sort((a, b) => b.totalDefects - a.totalDefects)
      .slice(0, 3)
      .map((item, idx) => ({
        ...item,
        rank: idx + 1,
        percentage: totalAllItemDefects > 0 ? Math.round((item.totalDefects / totalAllItemDefects) * 100) : 0
      }));

    return res.json({
      success: true,
      data: topDefects,
      defectsByForm,
      period: periodStr,
      totalDefects: totalAllItemDefects
    });
  } catch (err) {
    console.error('Error in /api/analytics/top-defects:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data top-defects: ' + err.message });
  }
});

// ── HELPER: AMBIL SEMUA MASTER FORM AKTIF DARI DATABASE FORM BUILDER (100% DINAMIS) ──
async function getCombinedFormDefinitions() {
  const iconMapping = {
    apar: 'Flame',
    apd: 'ShieldAlert',
    eyewash: 'Eye',
    firstaid: 'HeartPulse',
    harness: 'Shield',
    oxigent: 'Cylinder',
    scba: 'Wind',
    spillkit: 'Box',
    stretcher: 'Activity'
  };

  let customDefinitions = [];
  try {
    const [rows] = await pool.query("SELECT * FROM form_templates WHERE status = 'Aktif' ORDER BY created_at ASC");
    if (rows && rows.length > 0) {
      customDefinitions = rows
        .filter(t => !['apar', 'apd', 'eyewash', 'firstaid', 'harness', 'oxigent', 'scba', 'spillkit', 'stretcher'].includes(t.id))
        .map(t => {
          const code = t.form_code || t.id;
          const slug = t.id;

          let parsed = null;
          try {
            parsed = typeof t.fields_schema === 'string' ? JSON.parse(t.fields_schema) : (t.fields_schema || []);
          } catch (e) {}
          const isObj = parsed && !Array.isArray(parsed) && typeof parsed === 'object';
          const fields = isObj ? (parsed.fields || parsed.rows || []) : (Array.isArray(parsed) ? parsed : []);
          const layoutType = isObj ? (parsed.layout_type || 'standard_list') : 'standard_list';

          return {
            id: slug,
            template_id: t.id,
            form_code: code,
            title: t.form_name || 'Formulir HSE',
            docNo: code,
            icon: iconMapping[t.id] || 'FileCheck2',
            is_dynamic: true,
            layout_type: layoutType,
            matrix_config: isObj ? parsed.matrix_config : null,
            columns: isObj ? (parsed.columns || []) : [],
            rows: isObj ? (parsed.rows || []) : [],
            category: t.category || 'Inspeksi K3',
            fields: fields,
            matchers: [t.form_code?.toLowerCase(), t.form_name?.toLowerCase(), slug].filter(Boolean)
          };
        });
    }
  } catch (err) {
    console.warn('Warning fetching active form templates for overview:', err.message);
  }

  // Gabungkan 9 formulir standar baku PT Besmindo + formulir kustom baru aktif
  return [...FORM_DEFINITIONS, ...customDefinitions];
}

// ── 7. ENDPOINT OVERVIEW STATUS INSPEKSI (DASHBOARD & REKAP) ──────
app.get('/api/inspections/overview', async (req, res) => {
  try {
    const now = new Date();
    let selectedMonth = parseInt(req.query.month, 10);
    let selectedYear = parseInt(req.query.year, 10);
    if (req.query.period && req.query.period.includes('-')) {
      const parts = req.query.period.split('-');
      selectedYear = parseInt(parts[0], 10) || selectedYear;
      selectedMonth = parseInt(parts[1], 10) || selectedMonth;
    }
    if (!selectedMonth || isNaN(selectedMonth)) selectedMonth = now.getMonth() + 1;
    if (!selectedYear || isNaN(selectedYear)) selectedYear = now.getFullYear();
    const monthStr = String(selectedMonth).padStart(2, '0');
    const periodStr = `${selectedYear}-${monthStr}`;
    const combinedFormDefs = await getCombinedFormDefinitions();

    const monthPattern = `${periodStr}%`;
    const [rows] = await pool.query(`
      SELECT id, form_type, form_code, rig_no, period, tanggal, lokasi, status_rig, rekomendasi, hfo_name, tool_pusher_name, status, status_laporan, catatan_admin, created_at, updated_at
      FROM inspections
      WHERE period = ? 
         OR tanggal LIKE ? 
         OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?))
      ORDER BY updated_at DESC, created_at DESC
    `, [periodStr, monthPattern, selectedYear, selectedMonth]);

    // Ambil seluruh daftar Rig aktif langsung dari database MySQL (tidak diarsipkan)
    const [rigUsers] = await pool.query(`
      SELECT DISTINCT rig_name 
      FROM users 
      WHERE (role = 'karyawan' OR role = 'rig') 
        AND rig_name IS NOT NULL 
        AND rig_name != ''
        AND (status IS NULL OR status = 'active' OR status != 'inactive')
        AND (is_archived = 0 OR is_archived IS NULL)
      ORDER BY id ASC
    `);

    const activeRigList = rigUsers.length > 0
      ? Array.from(new Set(rigUsers.map(u => u.rig_name.trim())))
      : ALL_RIGS;

    const rigMatrix = activeRigList.map(rigName => {
      const normRig = normalizeRig(rigName);
      const rigInspections = rows.filter(row => {
        const rowRig = normalizeRig(row.rig_no);
        return rowRig === normRig || rowRig.endsWith(normRig) || normRig.endsWith(rowRig);
      });

      const formsStatus = combinedFormDefs.map(fDef => {
        let match;
        if (fDef.id === 'apar') {
          const aparRows = rigInspections.filter(insp => {
            const ft = (insp.form_type || '').toLowerCase();
            return ft.includes('apar') || ft === 'apar_standar' || ft === 'apar_hybrid';
          });
          match = aparRows.find(r => r.status === 'submitted') || aparRows.find(r => r.status === 'draft') || aparRows[0];
        } else if (fDef.id === 'eyewash') {
          const ewRows = rigInspections.filter(insp => {
            const ft = (insp.form_type || '').toLowerCase();
            return ft.includes('eyewash') || ft.includes('shower') || ft === 'eyewash_standar' || ft === 'eyewash_hybrid';
          });
          match = ewRows.find(r => r.status === 'submitted') || ewRows.find(r => r.status === 'draft') || ewRows[0];
        } else if (fDef.is_dynamic) {
          match = rigInspections.find(insp => {
            const ft = (insp.form_type || '').toLowerCase();
            const fc = (insp.form_code || '').toLowerCase();
            return fc === fDef.form_code?.toLowerCase() ||
                   ft === fDef.form_code?.toLowerCase() ||
                   ft === fDef.id ||
                   (fDef.matchers && fDef.matchers.some(m => ft.includes(m)));
          });
        } else {
          match = rigInspections.find(insp => matchForm(insp.form_type) === fDef.id);
        }
        
        let status = 'not_started';
        let statusLaporan = null;
        let catatanAdmin = null;
        if (match) {
          status = match.status === 'draft' ? 'draft' : 'submitted';
          statusLaporan = match.status_laporan || (match.status === 'submitted' ? 'Submitted' : 'Draft');
          catatanAdmin = match.catatan_admin || null;
        }

        return {
          form_id: fDef.id,
          form_code: fDef.form_code || fDef.docNo,
          template_id: fDef.template_id || null,
          title: fDef.title,
          doc_no: fDef.docNo || fDef.form_code,
          icon: fDef.icon || 'FileCheck2',
          is_dynamic: Boolean(fDef.is_dynamic),
          status: status,
          status_laporan: statusLaporan,
          catatan_admin: catatanAdmin,
          is_filled: status === 'submitted',
          is_draft: status === 'draft',
          last_submitted: match ? (match.updated_at || match.tanggal || match.created_at) : null,
          submission_id: match ? match.id : null,
          hfo_name: match ? match.hfo_name : null,
          tool_pusher_name: match ? match.tool_pusher_name : null
        };
      });

      const submittedCount = formsStatus.filter(f => f.status === 'submitted').length;
      const draftCount = formsStatus.filter(f => f.status === 'draft').length;
      const notStartedCount = formsStatus.filter(f => f.status === 'not_started').length;
      const totalForms = combinedFormDefs.length;

      return {
        rig_name: rigName,
        filled_count: submittedCount,
        submitted_count: submittedCount,
        draft_count: draftCount,
        not_started_count: notStartedCount,
        total_forms: totalForms,
        is_complete: submittedCount === totalForms,
        has_draft: draftCount > 0,
        percentage: Math.round((submittedCount / totalForms) * 100),
        forms: formsStatus
      };
    });

    const totalRigs = activeRigList.length;
    const completedRigs = rigMatrix.filter(r => r.is_complete).length;
    const inProgressRigs = rigMatrix.filter(r => !r.is_complete && (r.submitted_count > 0 || r.draft_count > 0)).length;
    const draftRigsCount = rigMatrix.filter(r => !r.is_complete && r.draft_count > 0).length;
    const pendingRigs = totalRigs - completedRigs;
    const totalFormsSubmitted = rigMatrix.reduce((acc, r) => acc + r.submitted_count, 0);
    const totalFormsDraft = rigMatrix.reduce((acc, r) => acc + r.draft_count, 0);
    const totalFormsExpected = totalRigs * combinedFormDefs.length;

    res.json({
      success: true,
      filter: {
        month: selectedMonth,
        year: selectedYear,
        month_str: monthStr,
        period_label: `${selectedYear}-${monthStr}`
      },
      summary: {
        total_rigs: totalRigs,
        completed_rigs: completedRigs,
        in_progress_rigs: inProgressRigs,
        draft_rigs: draftRigsCount,
        pending_rigs: pendingRigs,
        total_forms_expected: totalFormsExpected,
        total_forms_filled: totalFormsSubmitted,
        total_forms_submitted: totalFormsSubmitted,
        total_forms_draft: totalFormsDraft,
        overall_percentage: Math.round((totalFormsSubmitted / totalFormsExpected) * 100)
      },
      form_definitions: combinedFormDefs,
      rigs: rigMatrix
    });
  } catch (err) {
    console.error('Error in /api/inspections/overview:', err);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil overview status inspeksi: ' + err.message
    });
  }
});

// Overview untuk 1 Rig spesifik
app.get('/api/inspections/overview/:rig_name', async (req, res) => {
  try {
    const { rig_name } = req.params;
    const now = new Date();
    let selectedMonth = parseInt(req.query.month, 10);
    let selectedYear = parseInt(req.query.year, 10);
    if (req.query.period && req.query.period.includes('-')) {
      const parts = req.query.period.split('-');
      selectedYear = parseInt(parts[0], 10) || selectedYear;
      selectedMonth = parseInt(parts[1], 10) || selectedMonth;
    }
    if (!selectedMonth || isNaN(selectedMonth)) selectedMonth = now.getMonth() + 1;
    if (!selectedYear || isNaN(selectedYear)) selectedYear = now.getFullYear();
    const monthStr = String(selectedMonth).padStart(2, '0');
    const periodStr = `${selectedYear}-${monthStr}`;

    const normRig = normalizeRig(rig_name);
    const monthPattern = `${periodStr}%`;
    const combinedFormDefs = await getCombinedFormDefinitions();

    const [rows] = await pool.query(`
      SELECT id, form_type, form_code, rig_no, period, tanggal, lokasi, status_rig, rekomendasi, hfo_name, tool_pusher_name, status, status_laporan, catatan_admin, created_at, updated_at
      FROM inspections
      WHERE period = ?
         OR tanggal LIKE ?
         OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?))
      ORDER BY updated_at DESC, created_at DESC
    `, [periodStr, monthPattern, selectedYear, selectedMonth]);

    const rigInspections = rows.filter(row => {
      const rowRig = normalizeRig(row.rig_no);
      return rowRig === normRig || rowRig.endsWith(normRig) || normRig.endsWith(rowRig);
    });

    const formsStatus = combinedFormDefs.map(fDef => {
      let match;
      if (fDef.id === 'apar') {
        const aparRows = rigInspections.filter(insp => {
          const ft = (insp.form_type || '').toLowerCase();
          return ft.includes('apar') || ft === 'apar_standar' || ft === 'apar_hybrid';
        });
        match = aparRows.find(r => r.status === 'submitted') || aparRows.find(r => r.status === 'draft') || aparRows[0];
      } else if (fDef.id === 'eyewash') {
        const ewRows = rigInspections.filter(insp => {
          const ft = (insp.form_type || '').toLowerCase();
          return ft.includes('eyewash') || ft.includes('shower') || ft === 'eyewash_standar' || ft === 'eyewash_hybrid';
        });
        match = ewRows.find(r => r.status === 'submitted') || ewRows.find(r => r.status === 'draft') || ewRows[0];
      } else if (fDef.is_dynamic) {
        match = rigInspections.find(insp => {
          const ft = (insp.form_type || '').toLowerCase();
          const fc = (insp.form_code || '').toLowerCase();
          return fc === fDef.form_code?.toLowerCase() ||
                 ft === fDef.form_code?.toLowerCase() ||
                 ft === fDef.id ||
                 (fDef.matchers && fDef.matchers.some(m => ft.includes(m)));
        });
      } else {
        match = rigInspections.find(insp => matchForm(insp.form_type) === fDef.id);
      }
      
      let status = 'not_started';
      let statusLaporan = null;
      let catatanAdmin = null;
      if (match) {
        status = match.status === 'draft' ? 'draft' : 'submitted';
        statusLaporan = match.status_laporan || (match.status === 'submitted' ? 'Submitted' : 'Draft');
        catatanAdmin = match.catatan_admin || null;
      }

      return {
        form_id: fDef.id,
        form_code: fDef.form_code || fDef.docNo,
        template_id: fDef.template_id || null,
        title: fDef.title,
        doc_no: fDef.docNo || fDef.form_code,
        icon: fDef.icon || 'FileCheck2',
        is_dynamic: Boolean(fDef.is_dynamic),
        status: status,
        status_laporan: statusLaporan,
        catatan_admin: catatanAdmin,
        is_filled: status === 'submitted',
        is_draft: status === 'draft',
        last_submitted: match ? (match.updated_at || match.tanggal || match.created_at) : null,
        submission_id: match ? match.id : null,
        hfo_name: match ? match.hfo_name : null,
        tool_pusher_name: match ? match.tool_pusher_name : null
      };
    });

    const submittedCount = formsStatus.filter(f => f.status === 'submitted').length;
    const draftCount = formsStatus.filter(f => f.status === 'draft').length;
    const notStartedCount = formsStatus.filter(f => f.status === 'not_started').length;
    const totalForms = combinedFormDefs.length;

    res.json({
      success: true,
      filter: {
        month: selectedMonth,
        year: selectedYear,
        month_str: monthStr,
        period_label: `${selectedYear}-${monthStr}`
      },
      rig_overview: {
        rig_name: rig_name,
        filled_count: submittedCount,
        submitted_count: submittedCount,
        draft_count: draftCount,
        not_started_count: notStartedCount,
        total_forms: totalForms,
        is_complete: submittedCount === totalForms,
        has_draft: draftCount > 0,
        percentage: Math.round((submittedCount / totalForms) * 100),
        forms: formsStatus
      }
    });
  } catch (err) {
    console.error('Error in /api/inspections/overview/:rig_name:', err);
    res.status(500).json({
      success: false,
      message: 'Gagal mengambil overview Rig: ' + err.message
    });
  }
});

// ── 8. ENDPOINT INSPECTIONS CRUD & DATA SUBMIT ────────────────────
app.get('/api/inspections/latest', async (req, res) => {
  try {
    const { rig_no, form_id, form_type, month, year, period } = req.query;
    if (!rig_no) {
      return res.status(400).json({ success: false, message: 'Parameter rig_no wajib disertakan' });
    }

    const now = new Date();
    let selectedMonth, selectedYear, periodStr;

    if (period && typeof period === 'string' && period.includes('-')) {
      const parts = period.split('-');
      selectedYear = parseInt(parts[0], 10) || now.getFullYear();
      selectedMonth = parseInt(parts[1], 10) || (now.getMonth() + 1);
      periodStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    } else {
      selectedMonth = parseInt(month, 10) || (now.getMonth() + 1);
      selectedYear = parseInt(year, 10) || now.getFullYear();
      periodStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    }

    const monthPattern = `${periodStr}%`;
    const normRig = normalizeRig(rig_no);

    const [rows] = await pool.query(`
      SELECT * FROM inspections
      WHERE period = ?
         OR tanggal LIKE ?
         OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?))
      ORDER BY updated_at DESC, created_at DESC
    `, [periodStr, monthPattern, selectedYear, selectedMonth]);

    const matchingRows = rows.filter(row => {
      const rowRig = normalizeRig(row.rig_no);
      const rigMatch = rowRig === normRig || rowRig.endsWith(normRig) || normRig.endsWith(rowRig);
      if (!rigMatch) return false;

      const qFc = (req.query.form_code || '').toLowerCase();
      const qFid = (form_id || '').toLowerCase();
      const qFt = (form_type || '').toLowerCase();
      const rowFc = (row.form_code || '').toLowerCase();
      const rowFt = (row.form_type || '').toLowerCase();
      if (qFc && rowFc === qFc) return true;
      if (qFid && (rowFc === qFid || rowFt === qFid)) return true;
      if (qFt && (rowFc === qFt || rowFt === qFt)) return true;

      if (form_id) {
        if (form_id === 'apar_standar') {
          return row.form_type === 'apar_standar' || row.form_type === 'apar' || row.form_type === 'APAR Inspection';
        }
        if (form_id === 'apar_hybrid') {
          return row.form_type === 'apar_hybrid';
        }
        if (form_id === 'eyewash_standar') {
          return row.form_type === 'eyewash_standar' || row.form_type === 'eyewash' || row.form_type === 'Shower & Eye Wash Inspection Form';
        }
        if (form_id === 'eyewash_hybrid') {
          return row.form_type === 'eyewash_hybrid';
        }
        return matchForm(row.form_type) === form_id;
      }
      if (form_type) {
        if (form_type === 'apar_standar') {
          return row.form_type === 'apar_standar' || row.form_type === 'apar' || row.form_type === 'APAR Inspection';
        }
        if (form_type === 'apar_hybrid') {
          return row.form_type === 'apar_hybrid';
        }
        if (form_type === 'eyewash_standar') {
          return row.form_type === 'eyewash_standar' || row.form_type === 'eyewash' || row.form_type === 'Shower & Eye Wash Inspection Form';
        }
        if (form_type === 'eyewash_hybrid') {
          return row.form_type === 'eyewash_hybrid';
        }
        return matchForm(row.form_type) === matchForm(form_type) || row.form_type.toLowerCase() === form_type.toLowerCase();
      }
      return true;
    });

    if (matchingRows.length === 0) {
      return res.json({ success: true, data: null });
    }

    const latest = matchingRows.find(r => String(r.status || '').toLowerCase() === 'submitted') || matchingRows[0];
    let formData = latest.form_data;
    if (typeof formData === 'string') {
      try {
        formData = JSON.parse(formData);
      } catch (e) {}
    }

    const fdMeta = (formData && formData.meta && typeof formData.meta === 'object') ? formData.meta : {};
    const resolvedLokasi = latest.lokasi || fdMeta.lokasi || formData?.lokasi || '';
    const resolvedStatusRig = latest.status_rig || fdMeta.statusRig || fdMeta.status_rig || formData?.status_rig || '';
    const resolvedLastInsp = latest.last_inspection_date || formData?.last_inspection_date || fdMeta.lastInspectionDate || fdMeta.lastInspection || '';

    return res.json({
      success: true,
      data: {
        ...latest,
        lokasi: resolvedLokasi,
        status_rig: resolvedStatusRig,
        last_inspection_date: resolvedLastInsp,
        form_data: formData
      }
    });
  } catch (err) {
    console.error('Error in /api/inspections/latest:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil inspeksi terbaru: ' + err.message });
  }
});

// ── 8.1 FUNGSI EKSTRAKSI & SINKRONISASI ALERT TEMUAN KE DATABASE ──
const ALERT_BAD_VALUES = new Set([
  'x', '✕', '✗', '×', 'bad', 'no', 'rusak', 'kadaluarsa', 'expired', 'kurang', 'habis',
  'fail', 'tidak', 'tidak baik', 'rusak berat', 'bocor', 'pecah', 'patah', 'hilang', 'afkir',
  'kurang baik', 'turun', 'sobek', 'berkarat', 'macet', 'mampet'
]);

const ALERT_NORMAL_VALUES = new Set([
  '✓', 'v', 'ok', 'good', 'baik', 'aman', 'lengkap', 'nihil', '-', 'n/a', 'na', 'pass', 'berlaku', 'yes'
]);

function isAlertBadValue(val) {
  if (val === null || val === undefined) return false;
  const str = String(val).trim().toLowerCase();
  if (!str) return false;
  if (ALERT_NORMAL_VALUES.has(str)) return false;
  if (ALERT_BAD_VALUES.has(str)) return true;
  for (const b of ALERT_BAD_VALUES) {
    if (str.includes(b)) return true;
  }
  return false;
}

function isAlertAbnormalRemark(val) {
  if (val === null || val === undefined) return false;
  const str = String(val).trim().toLowerCase();
  if (!str || str === '-' || str === 'n/a' || str === 'na' || str === 'none' || str === 'nihil') return false;
  if (ALERT_NORMAL_VALUES.has(str)) return false;

  // Kata kunci indikasi kerusakan / temuan yang jelas abnormal
  const badKeywords = [
    'rusak', 'pecah', 'patah', 'sobek', 'robek', 'bocor', 'cacat', 'hilang', 
    'kurang', 'habis', 'expired', 'kedaluwarsa', 'karat', 'macet', 'lepas', 
    'kendur', 'kotor', 'tumpah', 'tidak', 'belum', 'bukan', 'terbakar', 'hangus', 'bad', 'anomali'
  ];
  if (badKeywords.some(bw => str.includes(bw))) return true;

  // Frasa normalitas K3 umum
  const normalPhrases = [
    'kondisi baik', 'semua baik', 'kondisi aman', 'aman terkendali', 'sesuai standar', 
    'normal', 'lengkap', 'ok', 'dalam kondisi baik', 'berfungsi normal', 'aktif & valid', 
    'aktif dan valid', 'baik dan baru', 'baik dan lengkap', 'siap pakai', 'layak pakai', 
    'bagus', 'terpasang baik', 'baik', 'aman', 'standar', 'diperiksa oleh admin hse',
    'diperiksa oleh admin', 'diperiksa admin'
  ];
  if (normalPhrases.some(p => str === p || str.startsWith(p) || str.endsWith(p))) return false;
  return true;
}

// ── DEFINISI DETAIL SEKSI & CHECKLIST 9 FORMULIR K3 BESMINDO ──
const HARNESS_SECTIONS_DEF = [
  { id: 1, komponen: 'Webbing', items: ['Ada yang terpotong / sobek / terurai', 'Terkena panas / percikan api las', 'Ada bekas bahan kimia / asam / pelarut', 'Terdapat modifikasi yang tidak standar'] },
  { id: 2, komponen: 'Snap Hooks & Karabiner', items: ['Ada bengkok / retak / korosi', 'Penguncian tidak bekerja dengan baik', 'Kait pengaman (keeper) longgar / rusak', 'Karat berlebih'] },
  { id: 3, komponen: 'D - Rings', items: ['Bengkok / retak / aus', 'Berkarat berlebihan', 'Posisi bergeser tidak normal'] },
  { id: 4, komponen: 'Bucklets & Adjusters (Kancing Sabuk)', items: ['Bengkok / retak / aus', 'Mekanisme penguncian aus / longgar', 'Bagian kancing hilang'] },
  { id: 5, komponen: 'Sewing (Jahitan)', items: ['Jahitan putus / robek / terlepas', 'Benang lapuk / aus'] },
  { id: 6, komponen: 'Rope (Tali)', items: ['Serat putus / terkikis', 'Diameter tali mengecil / gepeng', 'Kaku karena zat kimia / panas'] },
  { id: 7, komponen: 'Energy Absorber (Peredam Kejut)', items: ['Telah terbuka / pernah menahan jatuh', 'Sobek / basah / lapuk', 'Cover pelindung hilang / rusak'] },
  { id: 8, komponen: 'Blood Suspension Trauma', items: ['Putus atau robek', 'Kantong tidak ada', 'Strap atau restleting rusak'] },
  { id: 9, komponen: 'Labelling (Sertifikasi)', items: ['Tercantum nomor seri dan mudah dibaca', 'Label produksi', 'Keterangan alat dan petunjuk pemakaian', 'Tanggal produksi'] }
];

const APD_COLUMNS_DEF = {
  topi_topguard: 'Top Guard',
  topi_vguard: 'V-Guard',
  tali_dagu: 'Tali Dagu',
  kacamata_standar: 'Kacamata Standar',
  kacamata_google: 'Safety Goggles',
  kacamata_resep: 'Kacamata Resep',
  sumbat_telinga: 'Sumbat Telinga',
  rompi: 'Rompi Keselamatan',
  sepatu_rubber: 'Sepatu Rubber',
  sepatu_standar: 'Sepatu Standar',
  coverall: 'Seragam Coverall',
  sarung_cotton: 'Sarung Tangan Cotton',
  sarung_hdhg: 'Sarung Tangan HDHG',
  sarung_rubber: 'Sarung Tangan Rubber',
  sarung_highvoltage: 'Sarung Tangan High Voltage',
  masker_hepa: 'Masker HEPA',
  masker_organik: 'Masker Organik',
  jas_hujan: 'Jas Hujan'
};

const APAR_PARTS_DEF = {
  handle: 'Handle',
  hose: 'Hose',
  nozle: 'Nozle',
  nozzle: 'Nozle',
  pengaman: 'Pengaman Tabung',
  pin: 'Pin Handle',
  pressure: 'Pressure Gauge',
  tabung: 'Tabung'
};

const EYEWASH_PARTS_DEF = {
  waterTank: 'Tangki Air',
  waterSupply: 'Pasokan Air',
  waterLine: 'Saluran Pipa Air',
  shower: 'Kepala Shower / Nozzle',
  cleanness: 'Kebersihan',
  pump: 'Pompa Air',
  adhesive: 'Stiker Petunjuk',
  closed: 'Katup Penutup',
  cover: 'Penutup Debu'
};

const SCBA_PARTS_DEF = {
  pressure: 'Pressure Gauge / Tekanan',
  hose: 'Selang / Hose',
  cert: 'Sertifikat Masa Berlaku',
  rubber: 'Face Piece (Masker Karet)',
  valve: 'Katup Utama (Main Valve)',
  whistle: 'Whistle Alarm',
  tabung: 'Silinder Tabung'
};

const OXIGENT_PARTS_DEF = {
  pressureVolume: 'Tekanan & Volume Gas',
  regulator: 'Regulator Oksigen',
  hydroTest: 'Hydrotest / Masa Berlaku',
  tabung: 'Fisik Tabung Silinder',
  valveConnection: 'Katup & Sambungan'
};

const STRETCHER_PARTS_DEF = {
  1: 'Akses Bebas Hambatan',
  2: 'Lokasi Bebas Cuaca',
  3: 'Kebersihan Tandu',
  4: 'Buckle Strap Tandu',
  5: 'Straps Buckle Tandu',
  6: 'Pole / Frame Stretcher',
  7: 'Canvas / Scope Stretcher',
  8: 'Plungers Pengunci Kepala & Kaki',
  9: 'Carrying Handle / Pegangan'
};

function extractAlertsFromInspections(rows) {
  const alerts = [];

  for (const r of rows) {
    let fd = r.form_data;
    if (typeof fd === 'string') {
      try {
        fd = JSON.parse(fd);
      } catch (e) {
        fd = null;
      }
    }
    if (!fd) continue;

    if (fd.form_data && typeof fd.form_data === 'string') {
      try {
        fd.form_data = JSON.parse(fd.form_data);
      } catch (e) {}
    }
    const inner = (fd.form_data && typeof fd.form_data === 'object') ? fd.form_data : {};

    const ft = (r.form_type || fd.form_type || inner.form_type || '').toLowerCase();
    const ftClean = ft.replace(/[^a-z0-9]/g, '');
    const items = Array.isArray(fd.items) 
      ? fd.items 
      : (Array.isArray(fd.items_data) 
        ? fd.items_data 
        : (Array.isArray(inner.items) 
          ? inner.items 
          : (Array.isArray(inner.items_data) ? inner.items_data : [])));
    const formDate = r.tanggal || fd.tanggal || fd.inspection_date || r.inspection_date || inner.tanggal || inner.inspection_date || (r.created_at ? new Date(r.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
    const rigName = r.rig_no || fd.rig_no || inner.rig_no || 'Rig BMS';
    const fdMeta = (fd.meta && typeof fd.meta === 'object') ? fd.meta : ((inner.meta && typeof inner.meta === 'object') ? inner.meta : {});
    const rawHeaderLokasi = r.lokasi || fd.lokasi || fd.location || fd.rigLocation || fdMeta.lokasi || fdMeta.location || fdMeta.rigLocation || inner.lokasi || inner.location || '';
    const defaultLokasi = (String(rawHeaderLokasi || '').trim() && String(rawHeaderLokasi).trim() !== 'Lokasi Rig') ? String(rawHeaderLokasi).trim() : '-';
    const rawHeaderStatusRig = r.status_rig || fd.status_rig || fd.statusRig || fdMeta.statusRig || fdMeta.status_rig || inner.status_rig || inner.statusRig || '';
    const defaultStatusRig = String(rawHeaderStatusRig || '').trim() || '-';
    const lastInspDate = r.last_inspection_date || fd.last_inspection_date || fd.lastInspectionDate || fd.lastInspection || fdMeta.lastInspectionDate || fdMeta.last_inspection_date || fdMeta.lastInspection || inner.last_inspection_date || inner.lastInspectionDate || null;
    const hfoName = r.hfo_name || r.inspector_name || fd.inspectedByName || fd.hfoName || inner.inspectedByName || inner.hfoName || '';
    const toolPusherName = r.tool_pusher_name || r.acknowledged_by || fd.acknowledgedByName || fd.toolPusherName || inner.acknowledgedByName || inner.toolPusherName || '';

    // 1. APAR (Standar, Hybrid, Legacy)
    if (ftClean.includes('apar')) {
      if (Array.isArray(items)) {
        items.forEach((item, idx) => {
          const badKeys = ['handle', 'hose', 'nozle', 'nozzle', 'pengaman', 'pin', 'pressure', 'tabung', 'kondisi', 'condition'];
          const brokenParts = [];
          badKeys.forEach(k => {
            const val = item[k];
            if (isAlertBadValue(val)) {
              brokenParts.push(APAR_PARTS_DEF[k] || k.toUpperCase());
            }
          });

          const remarks = String(item.remarks || item.catatan || '').trim();
          const hasBadParts = brokenParts.length > 0;
          const hasRemarks = isAlertAbnormalRemark(remarks);

          if (hasBadParts || hasRemarks) {
            const isRusak = hasBadParts || remarks.toLowerCase().includes('rusak') || remarks.toLowerCase().includes('patah') || remarks.toLowerCase().includes('bocor');
            const unitLabel = `${item.type || 'APAR'} #${item.no || (idx + 1)}`;
            let compDisplay = brokenParts.length > 0
              ? brokenParts.join(', ')
              : '';
            if (!compDisplay) {
              const fromRemark = extractPureComponentNames('', remarks, 'apar');
              compDisplay = fromRemark.length > 0 ? fromRemark.join(', ') : 'Handle';
            }
            const origForm = `APAR Inspection (${unitLabel})`;
            const noteDisplay = remarks || `Komponen ${brokenParts.join(', ')} dalam kondisi rusak / tidak layak pakai.`;

            alerts.push({
              id: `ALT-APAR-${r.id}-${item.id || item.no || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: ftClean.includes('hybrid') ? 'APAR Hybrid' : 'APAR Inspection',
              icon: 'Flame',
              komponenAlat: compDisplay,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: noteDisplay,
              lokasiArea: defaultLokasi,
              penempatan: String(item.penempatan || '').trim(),
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Penggantian Tabung / Komponen APAR' : 'Perawatan & Servis Berkala',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 2. Eye Wash & Shower
    else if (ftClean.includes('eyewash') || ftClean.includes('shower')) {
      const allStations = Array.isArray(items) && items.length > 0
        ? items
        : [...(Array.isArray(fd.shower_inspections) ? fd.shower_inspections : []), ...(Array.isArray(fd.eyewash_inspections) ? fd.eyewash_inspections : [])];

      if (Array.isArray(allStations)) {
        allStations.forEach((item, idx) => {
          const checkKeys = ['waterTank', 'waterSupply', 'waterLine', 'shower', 'cleanness', 'pump', 'eyewash', 'adhesive', 'closed', 'cover', 'kondisi', 'condition'];
          const brokenKeys = [];
          checkKeys.forEach(k => {
            const val = item[k];
            if (isAlertBadValue(val)) {
              brokenKeys.push(EYEWASH_PARTS_DEF[k] || k);
            }
          });
          const remarks = String(item.remarks || item.catatan || '').trim();
          const hasBroken = brokenKeys.length > 0;
          const hasRemarks = isAlertAbnormalRemark(remarks);

          if (hasBroken || hasRemarks) {
            const isRusak = hasBroken || remarks.toLowerCase().includes('rusak') || remarks.toLowerCase().includes('mampet') || remarks.toLowerCase().includes('bocor');
            const isShower = item.waterLine !== undefined || item.cleanness !== undefined || (item.id && String(item.id).includes('shower'));
            const stationType = isShower ? 'Shower' : 'Eye Wash';
            const stationLoc = item.penempatan || (item.week ? `Minggu ${item.week}` : `Stasiun #${idx + 1}`);

            const compDisplay = brokenKeys.length > 0
              ? brokenKeys.join(', ')
              : `${stationType} Station`;
            const origForm = `Eye Wash & Shower Inspection (${stationType} - ${stationLoc})`;
            const noteDisplay = remarks || `Komponen ${brokenKeys.join(', ')} bermasalah pada ${stationType}.`;

            alerts.push({
              id: `ALT-EW-${r.id}-${item.id || item.no || idx + 1}`,
              inspectionId: r.id,
              tanggal: item.date || formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'Eye Wash & Shower Inspection',
              icon: 'Eye',
              komponenAlat: compDisplay,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: noteDisplay,
              lokasiArea: defaultLokasi,
              penempatan: String(item.penempatan || '').trim(),
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Flushing & Ganti Nozzle/Pipa Head' : 'Pembersihan & Pengurasan Air',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 3. Full Body Harness & Lanyard
    else if (ftClean.includes('harness') || ftClean.includes('lanyard')) {
      const harnessUnits = Array.isArray(fd.units_data) && fd.units_data.length > 0
        ? fd.units_data
        : (Array.isArray(fd.units) && fd.units.length > 0
          ? fd.units
          : (Array.isArray(items) ? items : []));

      if (Array.isArray(harnessUnits)) {
        harnessUnits.forEach((unit, unitIdx) => {
          const brokenSections = new Set();
          const brokenDescriptions = [];

          if (unit.checks && typeof unit.checks === 'object') {
            for (const [key, val] of Object.entries(unit.checks)) {
              if (isAlertBadValue(val)) {
                const match = key.match(/sec_(\d+)_item_(\d+)/);
                if (match) {
                  const secId = parseInt(match[1], 10);
                  const itemIdx = parseInt(match[2], 10);
                  const secDef = HARNESS_SECTIONS_DEF.find(s => s.id === secId);
                  if (secDef) {
                    brokenSections.add(secDef.komponen);
                    if (secDef.items && secDef.items[itemIdx]) {
                      brokenDescriptions.push(secDef.items[itemIdx]);
                    }
                  }
                } else {
                  brokenDescriptions.push(key);
                }
              }
            }
          }

          const unitRemarks = String(unit.remarks || unit.catatan || unit.rekomendasi || fd.rekomendasi || '').trim();
          const hasBadCheck = brokenSections.size > 0;
          const hasRemarks = isAlertAbnormalRemark(unitRemarks);

          if (!hasBadCheck && (isAlertBadValue(unit.kondisi) || isAlertBadValue(unit.condition))) {
            const compTitle = unit.komponen || unit.item || unit.name || 'Full Body Harness';
            brokenSections.add(compTitle);
          }

          if (hasBadCheck || hasRemarks) {
            const secList = Array.from(brokenSections);
            const compDisplay = secList.length > 0
              ? secList.join(', ')
              : 'Full Body Harness';
            const origForm = `Full Body Harness Inspection (${unit.sn ? 'SN: ' + unit.sn : (harnessUnits.length > 1 ? 'Unit #' + (unitIdx + 1) : 'Standard Unit')})`;

            let noteDisplay = '';
            if (brokenDescriptions.length > 0) {
              noteDisplay = brokenDescriptions.join('; ');
              if (hasRemarks && unitRemarks) {
                noteDisplay += ` • ${unitRemarks}`;
              }
            } else {
              noteDisplay = unitRemarks || 'Webbing atau hardware pengaman harness ditemukan cacat/rusak.';
            }

            const isRusak = hasBadCheck || noteDisplay.toLowerCase().includes('rusak') || noteDisplay.toLowerCase().includes('patah') || noteDisplay.toLowerCase().includes('sobek');

            alerts.push({
              id: `ALT-HARNESS-${r.id}-${unit.id || unitIdx + 1}`,
              inspectionId: r.id,
              tanggal: unit.tanggal || formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'Full Body Harness Inspection',
              icon: 'Shield',
              komponenAlat: compDisplay,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: noteDisplay,
              lokasiArea: defaultLokasi,
              penempatan: String(unit.lokasi || '').trim(),
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Karantina & Penggantian Unit Baru' : 'Pembersihan Anti-Karat & Evaluasi Afkir',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 4. First Aid Kits (P3K)
    else if (ftClean.includes('firstaid') || ftClean.includes('p3k') || ftClean.includes('pertolonganpertama')) {
      if (Array.isArray(items)) {
        items.forEach((item, idx) => {
          const kondisi = item.kondisi || item.condition || item.status;
          const temuan = String(item.temuan || item.remarks || item.catatan || '').trim();
          const isX = isAlertBadValue(kondisi);
          const hasTemuan = isAlertAbnormalRemark(temuan);

          if (isX || hasTemuan) {
            const isPerawatan = temuan.toLowerCase().includes('expired') || temuan.toLowerCase().includes('kedaluwarsa') || temuan.toLowerCase().includes('habis') || temuan.toLowerCase().includes('restock') || temuan.toLowerCase().includes('kurang');
            const isRusak = !isPerawatan && (isX || temuan.toLowerCase().includes('rusak') || temuan.toLowerCase().includes('pecah') || temuan.toLowerCase().includes('patah'));
            const compName = item.jenisObat || item.nama || item.name || item.item || `Item #${item.no || idx + 1}`;
            const origForm = 'First Aid Box Inspection';

            alerts.push({
              id: `ALT-P3K-${r.id}-${item.id || item.no || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'First Aid Box Inspection',
              icon: 'HeartPulse',
              komponenAlat: compName,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: temuan || `Kondisi ${compName} tidak memenuhi standar kelengkapan atau kedaluwarsa.`,
              lokasiArea: defaultLokasi,
              penempatan: '',
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Penggantian Kotak / Fasilitas P3K' : 'Restock Paket Obat Standar B',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 5. SCBA & ELSA
    else if (ftClean.includes('scba') || ftClean.includes('elsa')) {
      if (Array.isArray(items)) {
        items.forEach((item, idx) => {
          const remarks = String(item.remarks || item.catatan || item.rekomendasi || '').trim();
          const condition = item.condition || item.kondisi || item.status;
          const scbaChecks = ['pressure', 'hose', 'cert', 'rubber', 'valve', 'whistle', 'tabung'];
          const brokenKeys = [];
          scbaChecks.forEach(k => {
            if (isAlertBadValue(item[k])) brokenKeys.push(SCBA_PARTS_DEF[k] || k);
          });
          const isX = isAlertBadValue(condition) || brokenKeys.length > 0;
          const hasRemarks = isAlertAbnormalRemark(remarks);

          if (isX || hasRemarks) {
            const isRusak = isX || remarks.toLowerCase().includes('rusak') || remarks.toLowerCase().includes('bocor') || remarks.toLowerCase().includes('turun');
            const unitLabel = `${item.category || (item.isElsa ? 'ELSA 10 Menit' : 'SCBA 30 MNT')} #${item.no || (idx + 1)}${item.sn ? ' (SN: ' + item.sn + ')' : ''}`;
            const compDisplay = brokenKeys.length > 0
              ? brokenKeys.join(', ')
              : (item.category || 'SCBA');
            const origForm = `SCBA Inspection (${unitLabel})`;
            const noteDisplay = remarks || `Indikator atau komponen ${brokenKeys.join(', ')} pernapasan SCBA tidak normal.`;

            alerts.push({
              id: `ALT-SCBA-${r.id}-${item.id || item.no || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'SCBA Inspection',
              icon: 'Wind',
              komponenAlat: compDisplay,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: noteDisplay,
              lokasiArea: defaultLokasi,
              penempatan: String(item.penempatan || '').trim(),
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Ganti Seal O-Ring & Hydrotest Silinder' : 'Pengisian Tekanan & Servis Berkala',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 6. Spill Kit
    else if (ftClean.includes('spill')) {
      if (Array.isArray(items)) {
        items.forEach((item, idx) => {
          const kondisi = item.kondisi || item.condition || item.status;
          const temuan = String(item.temuan || item.remarks || item.catatan || '').trim();
          const isX = isAlertBadValue(kondisi);
          const hasTemuan = isAlertAbnormalRemark(temuan);

          if (isX || hasTemuan) {
            const isPerawatan = temuan.toLowerCase().includes('sobek') || temuan.toLowerCase().includes('tersisa') || temuan.toLowerCase().includes('kurang') || temuan.toLowerCase().includes('penambahan') || temuan.toLowerCase().includes('habis');
            const isRusak = !isPerawatan && (isX || temuan.toLowerCase().includes('rusak') || temuan.toLowerCase().includes('patah'));
            const compName = item.daftarIsi || item.item || item.nama || item.name || `Item #${item.id || idx + 1}`;
            const origForm = 'Spill Kit Inspection';

            alerts.push({
              id: `ALT-SPILL-${r.id}-${item.id || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'Spill Kit Inspection',
              icon: 'Box',
              komponenAlat: compName,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: temuan || `Item wadah/isi ${compName} tidak lengkap atau rusak.`,
              lokasiArea: defaultLokasi,
              penempatan: '',
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Penggantian Box Spill Kit' : 'Penambahan Absorbent Boom / Restock Isi',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 7. Stretcher / Tandu
    else if (ftClean.includes('stretcher') || ftClean.includes('tandu')) {
      if (Array.isArray(items)) {
        items.forEach((item, idx) => {
          const cond = item.condition || item.kondisi || item.status;
          const remarks = String(item.remarks || item.catatan || '').trim();
          const isNo = isAlertBadValue(cond);
          const hasRemarks = isAlertAbnormalRemark(remarks);

          if (isNo || hasRemarks) {
            const isRusak = isNo || remarks.toLowerCase().includes('rusak') || remarks.toLowerCase().includes('patah') || remarks.toLowerCase().includes('macet');
            const compName = STRETCHER_PARTS_DEF[item.id] || (item.text ? (item.text.length > 35 ? item.text.slice(0, 35) + '...' : item.text) : `Item #${idx + 1}`);
            const origForm = 'Stretcher Inspection';

            alerts.push({
              id: `ALT-STRETCHER-${r.id}-${item.id || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'Stretcher Inspection',
              icon: 'Activity',
              komponenAlat: compName,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: remarks || item.text || 'Kondisi tandu atau perlengkapan sabuk pengaman bermasalah.',
              lokasiArea: defaultLokasi,
              penempatan: '',
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Ganti Harness Strap Tandu' : 'Pembersihan & Penataan Akses Tandu',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 8. APD / PPE
    else if (ftClean.includes('apd') || ftClean.includes('ppe') || ftClean.includes('pelindungdiri')) {
      const apdRows = Array.isArray(fd.karyawan_data) && fd.karyawan_data.length > 0
        ? fd.karyawan_data
        : (Array.isArray(items) ? items : []);

      if (Array.isArray(apdRows)) {
        apdRows.forEach((item, idx) => {
          const brokenApdList = [];
          if (item.apd && typeof item.apd === 'object') {
            for (const [k, val] of Object.entries(item.apd)) {
              if (isAlertBadValue(val)) {
                const label = APD_COLUMNS_DEF[k] || k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
                brokenApdList.push(label);
              }
            }
          }
          if (isAlertBadValue(item.kondisi) || isAlertBadValue(item.condition)) {
            brokenApdList.push('Perlengkapan APD');
          }
          const ket = String(item.keterangan || item.remarks || item.catatan || '').trim();
          const hasKet = isAlertAbnormalRemark(ket);

          if (brokenApdList.length > 0 || hasKet) {
            const isRusak = brokenApdList.length > 0 || ket.toLowerCase().includes('rusak') || ket.toLowerCase().includes('hilang') || ket.toLowerCase().includes('patah');
            const empName = item.nama || item.name || item.pekerja || `Crew #${idx + 1}`;
            const empRole = item.jabatan || item.posisi || '';

            const compDisplay = brokenApdList.length > 0
              ? brokenApdList.join(', ')
              : 'Perlengkapan APD';
            const origForm = `PPE / APD Inspection (Personil: ${empName}${empRole ? ' - ' + empRole : ''})`;

            const noteDisplay = ket || `Perlengkapan APD (${brokenApdList.join(', ')}) rusak / hilang / tidak layak pakai.`;

            alerts.push({
              id: `ALT-APD-${r.id}-${item.id || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'PPE / APD Inspection',
              icon: 'ShieldAlert',
              komponenAlat: compDisplay,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: noteDisplay,
              lokasiArea: defaultLokasi,
              penempatan: '',
              statusRig: defaultStatusRig,
              tindakan: 'Penerbitan APD Baru & Edukasi Keselamatan',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // 9. Oxigent
    else if (ftClean.includes('oxigent') || ftClean.includes('oxygen') || ftClean.includes('oksigen')) {
      if (Array.isArray(items)) {
        items.forEach((item, idx) => {
          const checkKeys = ['pressureVolume', 'regulator', 'hydroTest', 'tabung', 'valveConnection', 'kondisi', 'condition'];
          const brokenKeys = [];
          checkKeys.forEach(k => {
            if (isAlertBadValue(item[k])) brokenKeys.push(OXIGENT_PARTS_DEF[k] || k);
          });
          const rek = String(item.rekomendasi || item.remarks || item.catatan || '').trim();
          const hasBroken = brokenKeys.length > 0;
          const hasRek = isAlertAbnormalRemark(rek);

          if (hasBroken || hasRek) {
            const isRusak = hasBroken || rek.toLowerCase().includes('rusak') || rek.toLowerCase().includes('bocor');
            const unitLabel = item.merkTypeSerial || item.tabung || item.serial || `Silinder #${idx + 1}`;

            const compDisplay = brokenKeys.length > 0
              ? brokenKeys.join(', ')
              : (item.tabung || 'Silinder Oksigen');
            const origForm = `Oxygen Inspection (${unitLabel})`;

            const noteDisplay = rek || `Kondisi komponen ${brokenKeys.join(', ')} silinder oksigen tidak normal.`;

            alerts.push({
              id: `ALT-OXI-${r.id}-${item.id || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: 'Oxygen Inspection',
              icon: 'Cylinder',
              komponenAlat: compDisplay,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: noteDisplay,
              lokasiArea: defaultLokasi,
              penempatan: String(item.penempatan || '').trim(),
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Hydrotest Silinder & Ganti Regulator' : 'Refill Oksigen & Pengecekan Katup',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }

    // Fallback: Custom / Dynamic Forms (Universal Grid, Weekly Matrix, Standard List)
    else {
      const gridItems = Array.isArray(items) && items.length > 0
        ? items
        : (Array.isArray(fd.rows) ? fd.rows : (Array.isArray(fd.tableData) ? fd.tableData : []));

      if (Array.isArray(gridItems)) {
        const metaSkipKeys = new Set(['id', 'no', 'col_no', 'col_item', 'item', 'komponen', 'nama', 'name', 'penempatan', 'lokasi', 'location', 'col_location', 'col_lokasi', 'col_notes', 'notes', 'catatan', 'remarks', 'temuan', 'col_findings', 'type', 'unit', 'stdQty', 'qty']);
        gridItems.forEach((item, idx) => {
          const condVal = item.col_cond || item.kondisi || item.condition || item.status || '';
          const badCols = [];
          Object.entries(item || {}).forEach(([k, v]) => {
            if (!metaSkipKeys.has(k) && isAlertBadValue(v)) {
              badCols.push(k);
            }
          });
          const remarkVal = String(item.col_findings || item.col_notes || item.temuan || item.remarks || item.catatan || item.notes || '').trim();
          const isBad = isAlertBadValue(condVal) || badCols.length > 0;
          const hasRemark = isAlertAbnormalRemark(remarkVal);

          if (isBad || hasRemark) {
            const isRusak = isBad || remarkVal.toLowerCase().includes('rusak') || remarkVal.toLowerCase().includes('patah');
            const origForm = r.form_type || 'Custom Form Inspection';
            const rowPenempatan = String(item.penempatan || item.col_location || item.col_lokasi || item.location || '').trim();
            alerts.push({
              id: `ALT-DYN-${r.id}-${item.id || item.no || idx + 1}`,
              inspectionId: r.id,
              tanggal: formDate,
              lastInspectionDate: lastInspDate,
              rigNo: rigName,
              jenisInspeksi: r.form_type || 'Custom Form Inspection',
              icon: 'AlertTriangle',
              komponenAlat: item.col_item || item.item || item.komponen || item.nama || item.name || `Item #${item.no || idx + 1}`,
              formulirAsli: origForm,
              status: isRusak ? 'Rusak' : 'Perlu Perawatan',
              catatanTeknisi: remarkVal || `Item terdeteksi memiliki anomali atau kondisi abnormal.`,
              lokasiArea: defaultLokasi,
              penempatan: rowPenempatan,
              statusRig: defaultStatusRig,
              tindakan: isRusak ? 'Tindakan Perbaikan / Penggantian' : 'Tindakan Perawatan Berkala',
              prioritas: isRusak ? 'Tinggi' : 'Sedang',
              hfoName: hfoName,
              toolPusherName: toolPusherName
            });
          }
        });
      }
    }
  }

  return alerts;
}

async function syncAlertsToDatabase(dbOrPool, options = {}) {
  const { inspectionId = null, throwOnError = false } = options || {};
  try {
    let querySql = `
      SELECT id, form_type, form_code, rig_no, tanggal, last_inspection_date, lokasi, status_rig, 
             rekomendasi, hfo_name, tool_pusher_name, status, form_data, created_at, updated_at
      FROM inspections
    `;
    const queryParams = [];
    if (inspectionId !== null && inspectionId !== undefined) {
      querySql += ` WHERE id = ?`;
      queryParams.push(inspectionId);
    } else {
      querySql += ` ORDER BY updated_at DESC, created_at DESC`;
    }

    const [rows] = await dbOrPool.query(querySql, queryParams);
    const alerts = extractAlertsFromInspections(rows);

    // 1. Masukkan atau perbarui alert aktif (status_alert, bukti_foto, dikirim_oleh tidak akan tertimpa jika sudah ada)
    for (const a of alerts) {
      const safeId = String(a.id || '').slice(0, 100);
      const safeRig = String(a.rigNo || '').slice(0, 100);
      const safeType = String(a.jenisInspeksi || '').slice(0, 100);
      const safeTanggal = String(a.tanggal || '').slice(0, 50);
      const safeLastInsp = a.lastInspectionDate ? String(a.lastInspectionDate).slice(0, 50) : null;
      const safeKomp = String(a.komponenAlat || 'Item Rusak').slice(0, 250);
      const safeKondisi = String(a.status || 'Rusak').slice(0, 100);
      const safeLokasi = String(a.lokasiArea || '-').slice(0, 250);
      const safePenempatan = String(a.penempatan || '').slice(0, 250);
      const safeStatusRig = String(a.statusRig || '-').slice(0, 100);
      const safeFormAsli = String(a.formulirAsli || a.jenisInspeksi || '').slice(0, 250);
      const safeTindakan = String(a.tindakan || '').slice(0, 250);
      const safePrioritas = String(a.prioritas || 'Sedang').slice(0, 50);
      const safeHfo = a.hfoName ? String(a.hfoName).slice(0, 150) : null;
      const safeIcon = String(a.icon || 'AlertTriangle').slice(0, 50);

      await dbOrPool.query(`
        INSERT INTO inspection_alerts (
          id, inspection_id, rig_no, form_type, tanggal, last_inspection_date, komponen_alat, 
          kondisi, catatan_temuan, lokasi_area, penempatan, status_rig, formulir_asli, tindakan_rekomendasi, 
          prioritas, hfo_name, icon, status_alert
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN')
        ON DUPLICATE KEY UPDATE
          form_type = VALUES(form_type),
          formulir_asli = VALUES(formulir_asli),
          tanggal = VALUES(tanggal),
          last_inspection_date = VALUES(last_inspection_date),
          komponen_alat = VALUES(komponen_alat),
          kondisi = VALUES(kondisi),
          catatan_temuan = VALUES(catatan_temuan),
          lokasi_area = VALUES(lokasi_area),
          penempatan = VALUES(penempatan),
          status_rig = VALUES(status_rig),
          tindakan_rekomendasi = VALUES(tindakan_rekomendasi),
          prioritas = VALUES(prioritas),
          hfo_name = VALUES(hfo_name),
          icon = VALUES(icon)
      `, [
        safeId,
        a.inspectionId,
        safeRig,
        safeType,
        safeTanggal,
        safeLastInsp,
        safeKomp,
        safeKondisi,
        a.catatanTeknisi || '',
        safeLokasi,
        safePenempatan,
        safeStatusRig,
        safeFormAsli,
        safeTindakan,
        safePrioritas,
        safeHfo,
        safeIcon
      ]);
    }

    // 2. Pembersihan alert: Jika item di form inspeksi sudah diperbaiki kembali menjadi normal (✓/Baik), auto-resolve/delete
    let existingSql = 'SELECT id, inspection_id, status_alert FROM inspection_alerts';
    const existingParams = [];
    if (inspectionId !== null && inspectionId !== undefined) {
      existingSql += ' WHERE inspection_id = ?';
      existingParams.push(inspectionId);
    }
    const [existingAlerts] = await dbOrPool.query(existingSql, existingParams);
    const activeAlertIdSet = new Set(alerts.map(a => String(a.id || '').slice(0, 100)));

    for (const ea of existingAlerts) {
      if (ea.inspection_id && !activeAlertIdSet.has(ea.id)) {
        if (ea.status_alert === 'OPEN') {
          await dbOrPool.query('DELETE FROM inspection_alerts WHERE id = ?', [ea.id]);
        } else if (ea.status_alert !== 'CLOSED') {
          await dbOrPool.query(`
            UPDATE inspection_alerts 
            SET status_alert = 'CLOSED', 
                catatan_perbaikan = COALESCE(catatan_perbaikan, 'Terkonfirmasi normal / baik pada formulir inspeksi.'),
                updated_at = NOW() 
            WHERE id = ?
          `, [ea.id]);
        }
      }
    }
    return alerts.length;
  } catch (err) {
    console.error('Error syncing alerts to database:', err.message);
    if (throwOnError) throw err;
    return 0;
  }
}

// ── 8.2 ENDPOINT ALERT TEMUAN RUSAK DENGAN CLOSED-LOOP VERIFICATION ──
const handleGetInspectionAlerts = async (req, res) => {
  try {
    const { rig_no, status, status_alert, search } = req.query;

    // Sinkronkan temuan terbaru dari inspeksi
    await syncAlertsToDatabase(pool);

    let sql = `
      SELECT ia.id, ia.inspection_id, ia.rig_no, ia.form_type, ia.tanggal, ia.last_inspection_date, ia.komponen_alat,
             ia.kondisi, ia.catatan_temuan, ia.lokasi_area, ia.penempatan, ia.status_rig, ia.formulir_asli, ia.tindakan_rekomendasi,
             ia.prioritas, ia.hfo_name, ia.icon, ia.bukti_foto, ia.tanggal_perbaikan,
             ia.catatan_perbaikan, ia.diperbaiki_oleh, ia.dikirim_oleh, ia.tanggal_kirim,
             ia.catatan_pengiriman, ia.status_alert, ia.alasan_reject,
             ia.diverifikasi_oleh, ia.tanggal_verifikasi, ia.created_at, ia.updated_at,
             COALESCE(i.form_code, '') AS form_code,
             i.period AS inspection_period,
             i.lokasi AS parent_lokasi,
             i.status_rig AS parent_status_rig,
             i.last_inspection_date AS parent_last_inspection_date,
             i.form_data AS parent_form_data
      FROM inspection_alerts ia
      LEFT JOIN inspections i ON ia.inspection_id = i.id
      WHERE 1=1
    `;
    const params = [];

    // Filter Rig
    if (rig_no && rig_no !== 'ALL') {
      sql += ' AND UPPER(ia.rig_no) = UPPER(?)';
      params.push(rig_no);
    }

    // Filter Kondisi Alat ('Rusak' / 'Perlu Perawatan')
    if (status && status !== 'ALL') {
      sql += ' AND LOWER(ia.kondisi) = LOWER(?)';
      params.push(status);
    }

    // Filter Status Tindak Lanjut ('OPEN', 'IN_PROGRESS', 'PENDING_REVIEW', 'CLOSED', 'REJECTED', 'ACTIVE')
    if (status_alert && status_alert !== 'ALL') {
      if (status_alert === 'ACTIVE') {
        sql += " AND ia.status_alert IN ('OPEN', 'IN_PROGRESS', 'PENDING_REVIEW', 'REJECTED')";
      } else if (status_alert === 'ACTION_REQUIRED' || status_alert === 'OPEN_OR_REJECTED') {
        sql += " AND ia.status_alert IN ('OPEN', 'IN_PROGRESS', 'REJECTED')";
      } else {
        sql += ' AND ia.status_alert = ?';
        params.push(status_alert);
      }
    }

    // Filter Search
    if (search && search.trim()) {
      const q = `%${search.trim()}%`;
      sql += ' AND (ia.rig_no LIKE ? OR ia.form_type LIKE ? OR ia.komponen_alat LIKE ? OR ia.catatan_temuan LIKE ? OR ia.lokasi_area LIKE ? OR COALESCE(ia.penempatan, "") LIKE ? OR COALESCE(i.lokasi, "") LIKE ?)';
      params.push(q, q, q, q, q, q, q);
    }

    sql += ' ORDER BY CASE WHEN ia.status_alert = "PENDING_REVIEW" THEN 1 WHEN ia.status_alert = "IN_PROGRESS" THEN 2 WHEN ia.status_alert = "OPEN" THEN 3 WHEN ia.status_alert = "REJECTED" THEN 4 ELSE 5 END, ia.updated_at DESC, ia.created_at DESC';

    const [rows] = await pool.query(sql, params);

    // Hitung statistik dinamis (scoped ke rig_no jika ada, atau global)
    let countSql = `
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status_alert = 'OPEN' THEN 1 ELSE 0 END) as open_count,
        SUM(CASE WHEN status_alert = 'IN_PROGRESS' THEN 1 ELSE 0 END) as in_progress_count,
        SUM(CASE WHEN status_alert = 'PENDING_REVIEW' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN status_alert = 'CLOSED' THEN 1 ELSE 0 END) as closed_count,
        SUM(CASE WHEN status_alert = 'REJECTED' THEN 1 ELSE 0 END) as rejected_count,
        SUM(CASE WHEN LOWER(kondisi) = 'rusak' AND status_alert != 'CLOSED' THEN 1 ELSE 0 END) as critical_count,
        SUM(CASE WHEN LOWER(kondisi) = 'perlu perawatan' AND status_alert != 'CLOSED' THEN 1 ELSE 0 END) as maintenance_count,
        COUNT(DISTINCT CASE WHEN status_alert != 'CLOSED' THEN rig_no END) as rigs_impacted
      FROM inspection_alerts
      WHERE 1=1
    `;
    const countParams = [];
    if (rig_no && rig_no !== 'ALL') {
      countSql += ' AND UPPER(rig_no) = UPPER(?)';
      countParams.push(rig_no);
    }
    const [countRows] = await pool.query(countSql, countParams);
    const counts = countRows[0] || {};

    const openCount = Number(counts.open_count || 0);
    const inProgressCount = Number(counts.in_progress_count || 0);
    const pendingCount = Number(counts.pending_count || 0);
    const closedCount = Number(counts.closed_count || 0);
    const rejectedCount = Number(counts.rejected_count || 0);
    const activeCount = openCount + inProgressCount + pendingCount + rejectedCount;

    const formattedData = rows.map(r => {
      let m = null;
      let y = null;
      if (r.tanggal) {
        const parts = String(r.tanggal).split('-');
        if (parts.length >= 2) {
          y = parseInt(parts[0], 10);
          m = parseInt(parts[1], 10);
        }
      }
      if ((!m || !y) && r.inspection_period) {
        const parts = String(r.inspection_period).split('-');
        if (parts.length >= 2) {
          y = parseInt(parts[0], 10);
          m = parseInt(parts[1], 10);
        }
      }
      if ((!m || !y) && r.created_at) {
        const d = new Date(r.created_at);
        y = d.getFullYear();
        m = d.getMonth() + 1;
      }

      let pFd = r.parent_form_data || {};
      if (typeof pFd === 'string') {
        try { pFd = JSON.parse(pFd); } catch (e) { pFd = {}; }
      }
      const pMeta = (pFd && pFd.meta && typeof pFd.meta === 'object') ? pFd.meta : {};
      const rawResolvedLokasi = r.parent_lokasi || pMeta.lokasi || pMeta.location || pMeta.rigLocation || pFd.lokasi || pFd.location || r.lokasi_area || '';
      const lokasiClean = String(rawResolvedLokasi || '').trim();
      const resolvedLokasi = (lokasiClean && lokasiClean !== 'Lokasi Rig' && lokasiClean !== 'Area Rig Operasional') ? lokasiClean : '-';
      const resolvedStatusRig = String(r.parent_status_rig || pMeta.statusRig || pMeta.status_rig || pFd.status_rig || pFd.statusRig || r.status_rig || '').trim() || '-';
      const resolvedLastInsp = r.parent_last_inspection_date || pMeta.lastInspectionDate || pMeta.last_inspection_date || pMeta.lastInspection || pFd.last_inspection_date || pFd.lastInspectionDate || r.last_inspection_date || null;

      return {
        id: r.id,
        inspectionId: r.inspection_id,
        inspection_id: r.inspection_id,
        tanggal: r.tanggal,
        inspection_date: r.tanggal,
        inspectionDate: r.tanggal,
        lastInspectionDate: resolvedLastInsp,
        last_inspection_date: resolvedLastInsp,
        month: m,
        year: y,
        rigNo: r.rig_no,
        rig_no: r.rig_no,
        rigName: r.rig_no,
        rig_name: r.rig_no,
        jenisInspeksi: r.form_type,
        form_type: r.form_type,
        form_code: r.form_code || null,
        formCode: r.form_code || null,
        icon: r.icon,
        komponenAlat: r.komponen_alat,
        komponen_alat: r.komponen_alat,
        status: r.kondisi,
        kondisi: r.kondisi,
        catatanTeknisi: r.catatan_temuan,
        catatan_temuan: r.catatan_temuan,
        lokasiArea: resolvedLokasi,
        lokasi_area: resolvedLokasi,
        lokasi: resolvedLokasi,
        penempatan: r.penempatan || '',
        statusRig: resolvedStatusRig,
        status_rig: resolvedStatusRig,
        formulirAsli: r.formulir_asli || r.form_type,
        formulir_asli: r.formulir_asli || r.form_type,
        tindakan: r.tindakan_rekomendasi,
        tindakan_rekomendasi: r.tindakan_rekomendasi,
        prioritas: r.prioritas,
        hfoName: r.hfo_name,
        hfo_name: r.hfo_name,
        // Closed-loop fields
        buktiFoto: r.bukti_foto,
        bukti_foto: r.bukti_foto,
        tanggalPerbaikan: r.tanggal_perbaikan ? new Date(r.tanggal_perbaikan).toISOString().split('T')[0] : null,
        tanggal_perbaikan: r.tanggal_perbaikan ? new Date(r.tanggal_perbaikan).toISOString().split('T')[0] : null,
        catatanPerbaikan: r.catatan_perbaikan,
        catatan_perbaikan: r.catatan_perbaikan,
        diperbaikiOleh: r.diperbaiki_oleh,
        diperbaiki_oleh: r.diperbaiki_oleh,
        dikirimOleh: r.dikirim_oleh,
        dikirim_oleh: r.dikirim_oleh,
        tanggalKirim: r.tanggal_kirim ? new Date(r.tanggal_kirim).toISOString().split('T')[0] : null,
        tanggal_kirim: r.tanggal_kirim ? new Date(r.tanggal_kirim).toISOString().split('T')[0] : null,
        catatanPengiriman: r.catatan_pengiriman,
        catatan_pengiriman: r.catatan_pengiriman,
        statusAlert: r.status_alert,
        status_alert: r.status_alert,
        alasanReject: r.alasan_reject,
        alasan_reject: r.alasan_reject,
        diverifikasiOleh: r.diverifikasi_oleh,
        diverifikasi_oleh: r.diverifikasi_oleh,
        tanggalVerifikasi: r.tanggal_verifikasi,
        tanggal_verifikasi: r.tanggal_verifikasi,
        created_at: r.created_at,
        updated_at: r.updated_at
      };
    });

    return res.json({
      success: true,
      total: Number(counts.total || 0),
      open_count: openCount,
      in_progress_count: inProgressCount,
      pending_count: pendingCount,
      closed_count: closedCount,
      rejected_count: rejectedCount,
      active_count: activeCount,
      critical_count: Number(counts.critical_count || 0),
      maintenance_count: Number(counts.maintenance_count || 0),
      rigs_impacted: Number(counts.rigs_impacted || 0),
      data: formattedData
    });
  } catch (err) {
    console.error('Error in /api/inspections/alerts:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengambil data alert inspeksi: ' + err.message });
  }
};

app.get('/api/inspections/alerts', handleGetInspectionAlerts);
app.get('/api/alerts', handleGetInspectionAlerts);

// ── 8.2B ENDPOINT DISPATCH BARANG PENGGANTI OLEH ADMIN (OPEN -> IN_PROGRESS) ──
const handleAlertDispatch = async (req, res) => {
  try {
    const { id } = req.params;
    const { dikirim_oleh, dikirimOleh, tanggal_kirim, tanggalKirim, catatan_pengiriman, catatanPengiriman } = req.body;

    const sender = dikirim_oleh || dikirimOleh || 'Administrator Besmindo';
    const date = tanggal_kirim || tanggalKirim || new Date().toISOString().slice(0, 19).replace('T', ' ');
    const notes = (catatan_pengiriman || catatanPengiriman || '').trim();

    const [check] = await pool.query('SELECT id, rig_no, komponen_alat, status_alert FROM inspection_alerts WHERE id = ?', [id]);
    if (check.length === 0) {
      return res.status(404).json({ success: false, message: `Temuan alert dengan ID ${id} tidak ditemukan.` });
    }

    await pool.query(`
      UPDATE inspection_alerts
      SET 
        status_alert = 'IN_PROGRESS',
        dikirim_oleh = ?,
        tanggal_kirim = ?,
        catatan_pengiriman = ?,
        updated_at = NOW()
      WHERE id = ?
    `, [sender, date, notes, id]);

    const [updated] = await pool.query('SELECT * FROM inspection_alerts WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: 'Status alert berhasil diubah menjadi IN_PROGRESS (Barang Pengganti Dikirim).',
      data: updated[0]
    });
  } catch (err) {
    console.error('Error in /api/inspections/alerts/:id/dispatch:', err);
    return res.status(500).json({ success: false, message: 'Gagal mencatat pengiriman barang: ' + err.message });
  }
};

app.put('/api/inspections/alerts/:id/dispatch', handleAlertDispatch);
app.post('/api/inspections/alerts/:id/dispatch', handleAlertDispatch);

// ── 8.3 ENDPOINT SUBMIT LAPORAN PERBAIKAN OLEH HSO RIG ──
const handleRepairSubmission = async (req, res) => {
  try {
    const { id } = req.params;
    const { bukti_foto, buktiFoto, tanggal_perbaikan, tanggalPerbaikan, catatan_perbaikan, catatanPerbaikan, diperbaiki_oleh, diperbaikiOleh } = req.body;

    const photo = bukti_foto || buktiFoto;
    const date = tanggal_perbaikan || tanggalPerbaikan || new Date().toISOString().split('T')[0];
    const notes = catatan_perbaikan || catatanPerbaikan;
    const reporter = diperbaiki_oleh || diperbaikiOleh || 'HSO Rig';

    if (!photo) {
      return res.status(400).json({ success: false, message: 'Foto bukti perbaikan wajib dilampirkan.' });
    }
    if (!notes || !notes.trim()) {
      return res.status(400).json({ success: false, message: 'Catatan tindakan perbaikan wajib diisi.' });
    }

    const [check] = await pool.query('SELECT id, rig_no, komponen_alat FROM inspection_alerts WHERE id = ?', [id]);
    if (check.length === 0) {
      return res.status(404).json({ success: false, message: `Temuan alert dengan ID ${id} tidak ditemukan.` });
    }

    await pool.query(`
      UPDATE inspection_alerts
      SET 
        bukti_foto = ?,
        tanggal_perbaikan = ?,
        catatan_perbaikan = ?,
        diperbaiki_oleh = ?,
        status_alert = 'PENDING_REVIEW',
        alasan_reject = NULL,
        updated_at = NOW()
      WHERE id = ?
    `, [photo, date, notes.trim(), reporter, id]);

    const [updated] = await pool.query('SELECT * FROM inspection_alerts WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: 'Bukti perbaikan berhasil dikirim dan menunggu verifikasi Admin.',
      data: updated[0]
    });
  } catch (err) {
    console.error('Error in /api/inspections/alerts/:id/repair:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengirim laporan perbaikan: ' + err.message });
  }
};

app.put('/api/inspections/alerts/:id/repair', handleRepairSubmission);
app.post('/api/inspections/alerts/:id/repair', handleRepairSubmission);

// ── 8.4 ENDPOINT VERIFIKASI PERBAIKAN OLEH ADMIN (APPROVE / REJECT) ──
const handleAlertVerification = async (req, res) => {
  try {
    const { id } = req.params;
    const { action, alasan_reject, alasanReject, diverifikasi_oleh, diverifikasiOleh } = req.body;

    const verifier = diverifikasi_oleh || diverifikasiOleh || 'Administrator Besmindo';
    const rejectReason = alasan_reject || alasanReject;

    const [check] = await pool.query('SELECT id, rig_no, komponen_alat, status_alert FROM inspection_alerts WHERE id = ?', [id]);
    if (check.length === 0) {
      return res.status(404).json({ success: false, message: `Temuan alert dengan ID ${id} tidak ditemukan.` });
    }

    if (action === 'approve') {
      await pool.query(`
        UPDATE inspection_alerts
        SET 
          status_alert = 'CLOSED',
          diverifikasi_oleh = ?,
          tanggal_verifikasi = NOW(),
          alasan_reject = NULL,
          updated_at = NOW()
        WHERE id = ?
      `, [verifier, id]);

      return res.json({
        success: true,
        message: 'Laporan perbaikan berhasil disetujui (Status CLOSED).',
        id,
        status_alert: 'CLOSED'
      });
    } else if (action === 'reject') {
      if (!rejectReason || !rejectReason.trim()) {
        return res.status(400).json({ success: false, message: 'Alasan penolakan / catatan revisi wajib diisi.' });
      }

      await pool.query(`
        UPDATE inspection_alerts
        SET 
          status_alert = 'REJECTED',
          alasan_reject = ?,
          diverifikasi_oleh = ?,
          tanggal_verifikasi = NOW(),
          updated_at = NOW()
        WHERE id = ?
      `, [rejectReason.trim(), verifier, id]);

      return res.json({
        success: true,
        message: 'Laporan perbaikan ditolak dan dikembalikan ke Rig untuk revisi.',
        id,
        status_alert: 'REJECTED',
        alasan_reject: rejectReason.trim()
      });
    } else {
      return res.status(400).json({ success: false, message: 'Aksi verifikasi tidak valid. Gunakan "approve" atau "reject".' });
    }
  } catch (err) {
    console.error('Error in /api/inspections/alerts/:id/verify:', err);
    return res.status(500).json({ success: false, message: 'Gagal memproses verifikasi alert: ' + err.message });
  }
};

app.put('/api/inspections/alerts/:id/verify', handleAlertVerification);
app.post('/api/inspections/alerts/:id/verify', handleAlertVerification);

// Ambil daftar riwayat inspeksi
const handleGetInspections = async (req, res) => {
  try {
    const { rig_no, form_type, month, year, period, status } = req.query;
    let query = 'SELECT * FROM inspections WHERE 1=1';
    const params = [];

    if (rig_no && rig_no !== 'all') {
      query += ' AND rig_no = ?';
      params.push(rig_no);
    }

    if (form_type && form_type !== 'all') {
      const FORM_TYPE_FILTER_ALIASES = {
        apar: ['apar', 'apar_standar', 'apar_hybrid', 'APAR Inspection', 'APAR Inspection Form'],
        apd: ['apd', 'ppe', 'Inspeksi V&V Alat Pelindung Diri'],
        eyewash: ['eyewash', 'eyewash_standar', 'eyewash_hybrid', 'Shower & Eye Wash Inspection Form'],
        firstaid: ['firstaid', 'first_aid', 'First Aid Kits Monthly Inspection Form'],
        harness: ['harness', 'Full Body Harness & Lanyard'],
        oxigent: ['oxigent', 'oxygen', 'Oxigent Monthly Inspection Form'],
        scba: ['scba', 'SCBA Monthly Inspection Form', 'SCBA Monthly Form'],
        spillkit: ['spillkit', 'spill_kit', 'Spill Kit Inspection Form'],
        stretcher: ['stretcher', 'Monthly Stretcher Inspection Form']
      };
      const aliasList = FORM_TYPE_FILTER_ALIASES[String(form_type).toLowerCase()];
      if (aliasList && aliasList.length > 0) {
        const placeholders = aliasList.map(() => '?').join(', ');
        query += ` AND LOWER(form_type) IN (${placeholders})`;
        params.push(...aliasList.map(v => v.toLowerCase()));
      } else {
        query += ' AND form_type = ?';
        params.push(form_type);
      }
    }

    if (period && period !== 'all' && period.includes('-')) {
      const parts = period.split('-');
      const pYear = parseInt(parts[0], 10);
      const pMonth = parseInt(parts[1], 10);
      const periodStr = `${pYear}-${String(pMonth).padStart(2, '0')}`;
      query += " AND (period = ? OR tanggal LIKE ? OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?)))";
      params.push(periodStr, `${periodStr}%`, pYear, pMonth);
    } else if (month && month !== 'all' && year && year !== 'all') {
      const monthStr = String(month).padStart(2, '0');
      const periodStr = `${year}-${monthStr}`;
      const monthPattern = `${periodStr}%`;
      query += " AND (period = ? OR tanggal LIKE ? OR ((period IS NULL OR period = '') AND (YEAR(created_at) = ? AND MONTH(created_at) = ?)))";
      params.push(periodStr, monthPattern, Number(year), Number(month));
    } else {
      if (month && month !== 'all') {
        const monthStr = String(month).padStart(2, '0');
        query += ' AND (period LIKE ? OR tanggal LIKE ? OR MONTH(created_at) = ?)';
        params.push(`%-${monthStr}`, `%-${monthStr}-%`, Number(month));
      }
      if (year && year !== 'all') {
        query += ' AND (period LIKE ? OR tanggal LIKE ? OR YEAR(created_at) = ?)';
        params.push(`${year}-%`, `${year}-%`, Number(year));
      }
    }

    if (status && status !== 'all') {
      query += ' AND LOWER(status) = ?';
      params.push(String(status).trim().toLowerCase());
    }

    query += ' ORDER BY updated_at DESC, created_at DESC LIMIT 1000';
    const [rows] = await pool.query(query, params);

    const parsedRows = rows.map(r => {
      let fd = r.form_data;
      if (typeof fd === 'string') {
        try {
          fd = JSON.parse(fd);
        } catch (e) {}
      }
      const fdMeta = (fd && fd.meta && typeof fd.meta === 'object') ? fd.meta : {};
      const resolvedLokasi = r.lokasi || fdMeta.lokasi || fd?.lokasi || null;
      const resolvedStatusRig = r.status_rig || fdMeta.statusRig || fdMeta.status_rig || fd?.status_rig || null;
      const resolvedLastInsp = r.last_inspection_date || fd?.last_inspection_date || fdMeta.lastInspectionDate || fdMeta.lastInspection || fd?.lastInspectionDate || null;
      return {
        ...r,
        lokasi: resolvedLokasi,
        status_rig: resolvedStatusRig,
        last_inspection_date: resolvedLastInsp,
        form_data: fd
      };
    });

    res.json({ success: true, data: parsedRows });
  } catch (err) {
    console.error('Error fetching inspections:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil data inspeksi', error: err.message });
  }
};

app.get('/api/inspections', handleGetInspections);
app.get('/api/dynamic-inspections', handleGetInspections);

// Detail 1 inspeksi
const handleGetInspectionById = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM inspections WHERE id = ?', [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Data inspeksi tidak ditemukan' });
    }

    const row = rows[0];
    let formData = row.form_data;
    if (typeof formData === 'string') {
      try {
        formData = JSON.parse(formData);
      } catch (e) {}
    }

    const fdMeta = (formData && formData.meta && typeof formData.meta === 'object') ? formData.meta : {};
    const resolvedLokasi = row.lokasi || fdMeta.lokasi || formData?.lokasi || null;
    const resolvedStatusRig = row.status_rig || fdMeta.statusRig || fdMeta.status_rig || formData?.status_rig || null;
    const resolvedLastInsp = row.last_inspection_date || formData?.last_inspection_date || fdMeta.lastInspectionDate || fdMeta.lastInspection || '';

    res.json({
      success: true,
      data: {
        ...row,
        lokasi: resolvedLokasi,
        status_rig: resolvedStatusRig,
        last_inspection_date: resolvedLastInsp,
        form_data: formData
      }
    });
  } catch (err) {
    console.error('Error fetching inspection by ID:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil data inspeksi', error: err.message });
  }
};

app.get('/api/inspections/:id', handleGetInspectionById);
app.get('/api/dynamic-inspections/:id', handleGetInspectionById);

// SIMPAN ATAU UPDATE INSPEKSI (SUBMIT FORM / AUTO-SAVE DRAFT) — TRANSAKSIONAL & ATOMIK
const handleSaveInspection = async (req, res) => {
  let txConn = null;
  try {
    const payload = req.body;

    if (!payload || Object.keys(payload).length === 0) {
      return res.status(400).json({ success: false, message: 'Payload data inspeksi tidak boleh kosong' });
    }

    // Autentikasi token jika tersedia di header
    let authenticatedUser = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        authenticatedUser = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
      } catch (tokenErr) {
        return res.status(401).json({ success: false, message: 'Sesi login tidak valid atau telah kedaluwarsa. Silakan login kembali.' });
      }
    }

    const form_type = payload.form_type || payload.form_id || 'Unknown Form';
    const form_code = payload.form_code || null;
    const rig_no = payload.rig_no || payload.rig || payload.rig_no_dept || payload.meta?.rigNo || payload.meta?.rigNoDept || null;
    const periodFromParts = (payload.year && payload.month)
      ? `${parseInt(payload.year, 10)}-${String(parseInt(payload.month, 10)).padStart(2, '0')}`
      : null;
    const tanggal = payload.tanggal || payload.inspection_date || payload.inspectionDate || payload.meta?.tanggal || payload.meta?.inspectionDate || payload.period || periodFromParts || new Date().toISOString().split('T')[0];
    const dateIsoMatch = String(tanggal || '').trim().match(/^(\d{4}-\d{2})/);
    const periodToSave = dateIsoMatch
      ? dateIsoMatch[1]
      : (payload.period && /^\d{4}-\d{2}$/.test(String(payload.period)) ? String(payload.period) : periodFromParts);
    const lokasi = payload.lokasi || payload.location || payload.rig_location || payload.meta?.lokasi || payload.meta?.rigLocation || null;
    const status_rig = payload.status_rig || payload.statusRig || payload.meta?.statusRig || payload.meta?.status_rig || null;
    const rekomendasi = payload.rekomendasi ?? payload.remark ?? payload.notes ?? payload.remarks ?? payload.meta?.rekomendasi ?? null;
    const status = String(payload.status || '').trim().toLowerCase() === 'submitted' ? 'submitted' : 'draft';

    // Parse & gabungkan alias checklist/items dan tanda tangan digital agar selalu tersimpan penuh
    let resolvedItems = payload.items;
    if (!resolvedItems && payload.items_json) {
      try { resolvedItems = typeof payload.items_json === 'string' ? JSON.parse(payload.items_json) : payload.items_json; } catch (e) {}
    }
    if (!resolvedItems && payload.checklist_data) {
      try { resolvedItems = typeof payload.checklist_data === 'string' ? JSON.parse(payload.checklist_data) : payload.checklist_data; } catch (e) {}
    }
    const mergedSignatures = {
      ...(payload.signatures && typeof payload.signatures === 'object' ? payload.signatures : {}),
      ...(payload.meta?.signatures && typeof payload.meta.signatures === 'object' ? payload.meta.signatures : {}),
      ...(payload.inspected_by_signature ? { hfo: typeof payload.inspected_by_signature === 'object' ? payload.inspected_by_signature : { image: payload.inspected_by_signature } } : {}),
      ...(payload.acknowledged_by_signature ? { toolpush: typeof payload.acknowledged_by_signature === 'object' ? payload.acknowledged_by_signature : { image: payload.acknowledged_by_signature } } : {})
    };

    // Pastikan payload JSON menyinkronkan period, tanggal, items, & signatures agar konsisten
    const normalizedPayload = {
      ...payload,
      rig_no,
      form_type,
      form_code,
      tanggal,
      period: periodToSave || payload.period || null,
      lokasi: lokasi || '',
      status_rig: status_rig || '',
      rekomendasi: rekomendasi || '',
      ...(resolvedItems ? { items: resolvedItems } : {}),
      meta: {
        ...(payload.meta && typeof payload.meta === 'object' ? payload.meta : {}),
        rigNo: payload.meta?.rigNo || rig_no,
        tanggal,
        inspectionDate: payload.meta?.inspectionDate || tanggal,
        period: periodToSave || payload.meta?.period || payload.period || null,
        lokasi: payload.meta?.lokasi ?? lokasi ?? '',
        statusRig: payload.meta?.statusRig ?? status_rig ?? '',
        rekomendasi: payload.meta?.rekomendasi ?? rekomendasi ?? '',
        signatures: mergedSignatures
      }
    };

    // Validasi Data Esensial
    if (!rig_no) {
      return res.status(400).json({ success: false, message: 'Nomor Rig (rig_no) wajib disertakan dalam pengisian inspeksi!' });
    }

    // Validasi Wajib Header Saat Submit Final (SUBMITTED)
    if (status === 'submitted') {
      const lokasiTrim = lokasi ? String(lokasi).trim() : '';
      const statusRigTrim = status_rig ? String(status_rig).trim() : '';
      if (!lokasiTrim || !statusRigTrim) {
        return res.status(400).json({
          success: false,
          message: 'Mohon lengkapi field wajib (Lokasi dan Status Rig) pada bagian header sebelum mengirim formulir.'
        });
      }
    }

    // Role-Based Access Control (RBAC): Cegah manipulasi rig lain oleh user karyawan
    if (authenticatedUser && authenticatedUser.role !== 'admin' && authenticatedUser.username !== 'admin_besmindo') {
      const userRigNorm = normalizeRig(authenticatedUser.rig_name);
      const targetRigNorm = normalizeRig(rig_no);
      if (userRigNorm && targetRigNorm && userRigNorm !== targetRigNorm) {
        return res.status(403).json({
          success: false,
          message: `Akses ditolak: Akun ${authenticatedUser.rig_name} tidak berhak mengisi inspeksi untuk Rig ${rig_no}!`
        });
      }
    }

    const hfo_name = payload.hfo_name 
      || payload.hes_officer_name 
      || payload.hes_field_officer 
      || payload.inspected_by 
      || payload.inspected_by_name 
      || payload.derrickman_name 
      || payload.wsr_name 
      || payload.meta?.signatures?.hfo?.name
      || payload.meta?.signatures?.wfo?.name
      || payload.meta?.signatures?.user?.name
      || null;

    const tool_pusher_name = payload.tool_pusher_name 
      || payload.tool_pusher 
      || payload.hes_coordinator_name 
      || payload.acknowledged_by 
      || payload.acknowledged_by_name 
      || payload.meta?.signatures?.toolpush?.name
      || payload.meta?.signatures?.derickman?.name
      || null;

    const lastInspectionDate = payload.last_inspection_date 
      || payload.lastInspectionDate 
      || payload.lastInspection 
      || payload.meta?.lastInspectionDate 
      || payload.meta?.lastInspection 
      || payload.meta?.last_inspection_date
      || null;

    // Validasi Submit Final: Tidak boleh kosong field esensial
    if (status === 'submitted') {
      if (!tanggal || String(tanggal).trim().length < 4) {
        return res.status(400).json({ success: false, message: 'Validasi Gagal: Tanggal inspeksi wajib diisi sebelum submit final!' });
      }

      if (!lastInspectionDate || String(lastInspectionDate).trim().length < 4) {
        return res.status(400).json({
          success: false,
          message: 'Validasi Gagal: Tanggal Pemeriksaan Terakhir (Last Inspection Date) wajib diisi sebelum formulir dapat disubmit.'
        });
      }

      if (!hfo_name && !tool_pusher_name) {
        return res.status(400).json({ success: false, message: 'Validasi Gagal: Nama penanggung jawab (Pemeriksa atau Tool Pusher) wajib diisi sebelum submit final!' });
      }

      // Validasi Wajib Tanda Tangan Digital HFO & Toolpusher
      const sigs = payload.meta?.signatures || payload.signatures || {};
      const getSig = (sig) => {
        if (!sig) return '';
        if (typeof sig === 'string') return sig.trim();
        if (typeof sig === 'object' && sig.image) return String(sig.image).trim();
        return '';
      };
      const hfoSig = getSig(sigs.hfo) || getSig(sigs.wfo);
      const tpSig = getSig(sigs.toolpush) || getSig(sigs.derickman);

      const isAdmin = authenticatedUser 
        ? (authenticatedUser.role === 'admin' || authenticatedUser.username === 'admin_besmindo') 
        : (payload.user_role === 'admin' || payload.role === 'admin' || payload.is_admin === true);

      if (!isAdmin && (!hfoSig || !tpSig)) {
        return res.status(400).json({
          success: false,
          message: 'Gagal menyimpan! Tanda tangan HFO dan Toolpusher wajib diisi sebagai bukti validasi inspeksi.'
        });
      }
    }

    const formDataJson = JSON.stringify(normalizedPayload);

    txConn = await pool.getConnection();
    await txConn.beginTransaction();

    let existingId = payload.id || null;

    if (!existingId && rig_no && (periodToSave || tanggal)) {
      const yearMonth = periodToSave || (String(tanggal).split('-').slice(0, 2).join('-'));
      if (yearMonth && /^\d{4}-\d{2}$/.test(yearMonth)) {
        const normTargetRig = normalizeRig(rig_no);
        const [existing] = await txConn.query(`
          SELECT id, status, rig_no, form_type, period, tanggal FROM inspections 
          WHERE (
            period = ?
            OR ((period IS NULL OR period = '') AND (tanggal LIKE ? OR DATE_FORMAT(created_at, '%Y-%m') = ?))
          )
          ORDER BY updated_at DESC, id DESC
          FOR UPDATE
        `, [yearMonth, `${yearMonth}%`, yearMonth]);

        const matchingExisting = existing.filter(r => {
          const rRig = normalizeRig(r.rig_no);
          if (rRig !== normTargetRig && !rRig.endsWith(normTargetRig)) return false;

          if (form_type === 'apar_standar') {
            return r.form_type === 'apar_standar' || r.form_type === 'apar' || r.form_type === 'APAR Inspection';
          }
          if (form_type === 'apar_hybrid') {
            return r.form_type === 'apar_hybrid';
          }
          if (form_type === 'eyewash_standar') {
            return r.form_type === 'eyewash_standar' || r.form_type === 'eyewash' || r.form_type === 'Shower & Eye Wash Inspection Form';
          }
          if (form_type === 'eyewash_hybrid') {
            return r.form_type === 'eyewash_hybrid';
          }
          return matchForm(r.form_type) === matchForm(form_type);
        });

        const found = matchingExisting.find(r => String(r.status || '').toLowerCase() === 'submitted') || matchingExisting[0];

        if (found) {
          existingId = found.id;
        }
      }
    }

    if (existingId) {
      const isAdminUser = authenticatedUser 
        ? (authenticatedUser.role === 'admin' || authenticatedUser.username === 'admin_besmindo') 
        : (payload.user_role === 'admin' || payload.role === 'admin' || payload.is_admin === true);

      const [check] = await txConn.query('SELECT status, status_laporan, catatan_admin FROM inspections WHERE id = ? FOR UPDATE', [existingId]);
      
      const currentStatus = check.length > 0 ? check[0].status : 'draft';
      const currentStatusLaporan = check.length > 0 ? (check[0].status_laporan || 'Draft') : 'Draft';
      const isAlreadySubmitted = currentStatus === 'submitted' || currentStatusLaporan === 'Submitted';

      // ANTI-BYPASS SERVER-SIDE SECURITY CHECK:
      // Jika status di database sudah SUBMITTED dan request bukan dari Admin, TOLAK DENGAN HTTP 403 FORBIDDEN!
      if (check.length > 0 && isAlreadySubmitted && !isAdminUser) {
        await txConn.rollback();
        txConn.release();
        txConn = null;
        return res.status(403).json({
          success: false,
          message: 'Formulir yang sudah disubmit tidak dapat diedit lagi oleh user. Hanya Admin yang dapat melakukan perubahan.'
        });
      }

      // Jika Admin mengedit formulir yang sudah disubmit atau User submit final, status tetap 'Submitted'
      const finalStatusLaporan = (isAlreadySubmitted || status === 'submitted') ? 'Submitted' : 'Draft';
      const finalStatusToSave = (isAlreadySubmitted || status === 'submitted') ? 'submitted' : 'draft';
      const finalCatatanAdmin = null;

      const updateQuery = `
        UPDATE inspections SET
          form_type = ?,
          form_code = ?,
          rig_no = ?,
          period = ?,
          tanggal = ?,
          last_inspection_date = ?,
          lokasi = ?,
          status_rig = ?,
          rekomendasi = ?,
          hfo_name = ?,
          tool_pusher_name = ?,
          status = ?,
          status_laporan = ?,
          catatan_admin = ?,
          form_data = ?,
          updated_at = NOW()
        WHERE id = ?
      `;

      await txConn.query(updateQuery, [
        form_type,
        form_code,
        rig_no,
        periodToSave,
        tanggal,
        lastInspectionDate,
        lokasi,
        status_rig,
        rekomendasi,
        hfo_name,
        tool_pusher_name,
        finalStatusToSave,
        finalStatusLaporan,
        finalCatatanAdmin,
        formDataJson,
        existingId
      ]);

      if (matchForm(form_type) === 'harness' && rig_no) {
        const [hExisting] = await txConn.query(
          `SELECT id FROM harness_inspections WHERE inspection_id = ? OR (rig_no = ? AND tanggal = ?) LIMIT 1`,
          [existingId, rig_no, tanggal]
        );
        let hId = hExisting.length > 0 ? hExisting[0].id : null;
        if (hId) {
          await txConn.query(`
            UPDATE harness_inspections SET
              inspection_id = ?,
              derrickman_name = ?,
              tool_pusher_name = ?,
              wsr_name = ?,
              remark = ?,
              status = ?
            WHERE id = ?
          `, [existingId, hfo_name, tool_pusher_name, payload.wsr_name || null, rekomendasi, finalStatusToSave, hId]);
        } else {
          const [hInsert] = await txConn.query(`
            INSERT INTO harness_inspections (inspection_id, rig_no, tanggal, derrickman_name, tool_pusher_name, wsr_name, remark, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `, [existingId, rig_no, tanggal, hfo_name, tool_pusher_name, payload.wsr_name || null, rekomendasi, finalStatusToSave]);
          hId = hInsert.insertId;
        }

        const componentPhotos = payload.component_photos || payload.componentPhotos;
        if (componentPhotos && typeof componentPhotos === 'object') {
          for (const [compId, imgVal] of Object.entries(componentPhotos)) {
            if (imgVal) {
              const compNum = parseInt(compId, 10);
              const [itemCheck] = await txConn.query(
                `SELECT id FROM harness_items WHERE (harness_inspection_id = ? OR rig_no = ?) AND component_id = ? LIMIT 1`,
                [hId, rig_no, compNum]
              );
              if (itemCheck.length > 0) {
                await txConn.query(
                  `UPDATE harness_items SET harness_inspection_id = ?, image_data = ? WHERE id = ?`,
                  [hId, imgVal, itemCheck[0].id]
                );
              } else {
                await txConn.query(
                  `INSERT INTO harness_items (harness_inspection_id, rig_no, component_id, component_name, image_data)
                   VALUES (?, ?, ?, ?, ?)`,
                  [hId, rig_no, compNum, `Komponen #${compNum}`, imgVal]
                );
              }
            }
          }
        }
      }

      // Sinkronisasi ketat alert di dalam transaksi yang sama — gagal berarti rollback & HTTP 500
      const alertCountSynced = await syncAlertsToDatabase(txConn, { inspectionId: existingId, throwOnError: true });
      await txConn.commit();
      txConn.release();
      txConn = null;

      return res.status(200).json({
        success: true,
        message: isAdminUser && isAlreadySubmitted
          ? 'Perubahan laporan berhasil disimpan oleh Admin'
          : finalStatusToSave === 'submitted' 
          ? 'Inspeksi berhasil disimpan final dan resmi terkirim!' 
          : 'Perubahan otomatis tersimpan sebagai draft.',
        id: existingId,
        period: periodToSave,
        tanggal,
        status: finalStatusToSave,
        status_laporan: finalStatusLaporan,
        catatan_admin: finalCatatanAdmin,
        locked: finalStatusToSave === 'submitted',
        alert_count: alertCountSynced
      });
    }

    const insertStatusLaporan = status === 'submitted' ? 'Submitted' : 'Draft';
    const insertQuery = `
      INSERT INTO inspections (
        form_type,
        form_code,
        rig_no,
        period,
        tanggal,
        last_inspection_date,
        lokasi,
        status_rig,
        rekomendasi,
        hfo_name,
        tool_pusher_name,
        status,
        status_laporan,
        catatan_admin,
        form_data
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
      form_type,
      form_code,
      rig_no,
      periodToSave,
      tanggal,
      lastInspectionDate,
      lokasi,
      status_rig,
      rekomendasi,
      hfo_name,
      tool_pusher_name,
      status,
      insertStatusLaporan,
      null,
      formDataJson
    ];

    const [result] = await txConn.query(insertQuery, values);
    const newInspectionId = result.insertId;

    if (matchForm(form_type) === 'harness' && rig_no) {
      const [hInsert] = await txConn.query(`
        INSERT INTO harness_inspections (inspection_id, rig_no, tanggal, derrickman_name, tool_pusher_name, wsr_name, remark, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `, [newInspectionId, rig_no, tanggal, hfo_name, tool_pusher_name, payload.wsr_name || null, rekomendasi, status]);
      const hId = hInsert.insertId;

      const componentPhotos = payload.component_photos || payload.componentPhotos;
      if (componentPhotos && typeof componentPhotos === 'object') {
        for (const [compId, imgVal] of Object.entries(componentPhotos)) {
          if (imgVal) {
            const compNum = parseInt(compId, 10);
            await txConn.query(
              `INSERT INTO harness_items (harness_inspection_id, rig_no, component_id, component_name, image_data)
               VALUES (?, ?, ?, ?, ?)`,
              [hId, rig_no, compNum, `Komponen #${compNum}`, imgVal]
            );
          }
        }
      }
    }

    // Sinkronisasi ketat alert di dalam transaksi yang sama — gagal berarti rollback & HTTP 500
    const alertCountSynced = await syncAlertsToDatabase(txConn, { inspectionId: newInspectionId, throwOnError: true });
    await txConn.commit();
    txConn.release();
    txConn = null;

    return res.status(201).json({
      success: true,
      message: status === 'submitted' 
        ? 'Inspeksi berhasil disimpan final dan resmi terkirim!' 
        : 'Draft inspeksi berhasil dibuat dan tersimpan otomatis.',
      id: newInspectionId,
      period: periodToSave,
      tanggal,
      status: status,
      status_laporan: insertStatusLaporan,
      catatan_admin: null,
      locked: status === 'submitted',
      alert_count: alertCountSynced
    });
  } catch (err) {
    if (txConn) {
      try { await txConn.rollback(); } catch (rbErr) {}
      try { txConn.release(); } catch (relErr) {}
    }
    console.error('Error saat transaksi INSERT/UPDATE ke tabel inspections:', err);
    return res.status(500).json({
      success: false,
      message: 'Gagal menyimpan data ke database: ' + err.message,
      error: err.message
    });
  }
};

app.post('/api/inspections', handleSaveInspection);
app.post('/api/dynamic-inspections', handleSaveInspection);

// Update inspeksi berdasarkan ID (Transaksional)
app.put('/api/inspections/:id', authenticateToken, async (req, res) => {
  let txConn = null;
  try {
    const { id } = req.params;
    const payload = req.body;

    txConn = await pool.getConnection();
    await txConn.beginTransaction();

    const [check] = await txConn.query('SELECT * FROM inspections WHERE id = ? FOR UPDATE', [id]);
    if (check.length === 0) {
      await txConn.rollback();
      txConn.release();
      return res.status(404).json({ success: false, message: 'Inspeksi tidak ditemukan' });
    }

    const inspection = check[0];
    const isAdminUser = req.currentUser.role === 'admin' || req.currentUser.username === 'admin_besmindo';
    if (!isAdminUser) {
      const userRigNorm = normalizeRig(req.currentUser.rig_name);
      const targetRigNorm = normalizeRig(inspection.rig_no);
      if (userRigNorm !== targetRigNorm) {
        await txConn.rollback();
        txConn.release();
        return res.status(403).json({ success: false, message: 'Akses ditolak: Anda tidak memiliki hak untuk mengubah data rig ini.' });
      }
      if (inspection.status === 'submitted') {
        await txConn.rollback();
        txConn.release();
        return res.status(403).json({ success: false, message: 'Akses ditolak: Formulir yang telah berstatus submitted tidak dapat diubah oleh Karyawan.' });
      }
    }

    const formDataJson = JSON.stringify(payload);
    const putTanggal = payload.tanggal || payload.inspection_date || inspection.tanggal;
    const dateIsoMatch = String(putTanggal || '').trim().match(/^(\d{4}-\d{2})/);
    const putPeriod = dateIsoMatch ? dateIsoMatch[1] : inspection.period;
    const putLastInsp = payload.last_inspection_date || payload.lastInspectionDate || payload.lastInspection || payload.meta?.lastInspectionDate || payload.meta?.last_inspection_date || inspection.last_inspection_date || null;
    const putLokasi = payload.lokasi || payload.rig_location || payload.meta?.lokasi || inspection.lokasi || null;
    const putStatusRig = payload.status_rig || payload.meta?.statusRig || payload.meta?.status_rig || inspection.status_rig || null;
    const putRekomendasi = payload.rekomendasi ?? payload.remark ?? inspection.rekomendasi ?? null;
    await txConn.query(
      'UPDATE inspections SET period = ?, tanggal = ?, last_inspection_date = ?, lokasi = ?, status_rig = ?, rekomendasi = ?, form_data = ?, updated_at = NOW() WHERE id = ?',
      [putPeriod, putTanggal, putLastInsp, putLokasi, putStatusRig, putRekomendasi, formDataJson, id]
    );

    await syncAlertsToDatabase(txConn, { inspectionId: id, throwOnError: true });
    await txConn.commit();
    txConn.release();
    txConn = null;

    return res.json({ success: true, message: 'Inspeksi berhasil diperbarui' });
  } catch (err) {
    if (txConn) {
      try { await txConn.rollback(); } catch (rbErr) {}
      try { txConn.release(); } catch (relErr) {}
    }
    console.error('Error updating inspection:', err);
    res.status(500).json({ success: false, message: 'Gagal memperbarui inspeksi: ' + err.message });
  }
});

// Hapus inspeksi (Admin only)
app.delete('/api/inspections/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM inspections WHERE id = ?', [id]);
    await pool.query('DELETE FROM harness_inspections WHERE inspection_id = ?', [id]);
    await pool.query('DELETE FROM inspection_alerts WHERE inspection_id = ?', [id]);
    res.json({ success: true, message: 'Inspeksi berhasil dihapus' });
  } catch (err) {
    console.error('Error deleting inspection:', err);
    res.status(500).json({ success: false, message: 'Gagal menghapus inspeksi: ' + err.message });
  }
});

// ── APPROVAL WORKFLOW: REVIEW & PERSETUJUAN LAPORAN (ALUR REVISI DINONAKTIFKAN) ────────
const handleReportReview = async (req, res) => {
  return res.status(400).json({
    success: false,
    message: 'Alur revisi telah dihapus. Seluruh laporan yang disubmit oleh User langsung sah dan terkunci permanen. Hanya Admin yang dapat mengedit laporan secara langsung.'
  });
};

app.put('/api/reports/:id/review', handleReportReview);
app.put('/api/inspections/:id/review', handleReportReview);

// ── 9. ENDPOINT ITEM & FOTO HARNESS TERSTRUKTUR ──────────────────
app.get('/api/harness-items/:rigNo/:month/:year', async (req, res) => {
  try {
    const { rigNo, month, year } = req.params;
    const monthStr = String(month).padStart(2, '0');
    const monthPattern = `${year}-${monthStr}%`;

    const [rows] = await pool.query(`
      SELECT hi.* 
      FROM harness_items hi
      JOIN harness_inspections h ON hi.harness_inspection_id = h.id
      WHERE h.rig_no = ? AND h.tanggal LIKE ?
      ORDER BY hi.component_id ASC
    `, [rigNo, monthPattern]);

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('Error fetching harness items:', err);
    res.status(500).json({ success: false, message: 'Gagal mengambil data harness items: ' + err.message });
  }
});

// ── 10. ENDPOINT DYNAMIC FORM TEMPLATES (BUILDER & SCHEMAS) ──────
// 9 Form Standar K3 PT Besmindo & Formulir Kustom dikelola melalui builder jika ingin dimodifikasi
const LEGACY_FORM_IDS = ['apar', 'apd', 'eyewash', 'firstaid', 'harness', 'oxigent', 'scba', 'spillkit', 'stretcher'];
const DEFAULT_FORM_TEMPLATES = [];
let inMemoryFormTemplates = [];

app.get('/api/form-templates', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM form_templates ORDER BY updated_at DESC');
    const allRows = rows || [];
    if (allRows.length > 0) {
      const formatted = allRows.map(r => {
        let parsed = null;
        try {
          parsed = typeof r.fields_schema === 'string' ? JSON.parse(r.fields_schema) : r.fields_schema;
        } catch (e) {}
        const isObj = parsed && !Array.isArray(parsed) && typeof parsed === 'object';
        const layoutType = isObj ? (parsed.layout_type || 'standard_list') : 'standard_list';
        const matrixConfig = isObj ? parsed.matrix_config : null;
        const columns = isObj ? (parsed.columns || []) : [];
        const matrixRows = isObj ? (parsed.rows || parsed.fields || []) : [];
        const fields = isObj ? (parsed.fields || parsed.rows || []) : (Array.isArray(parsed) ? parsed : []);

        return {
          id: r.id,
          formCode: r.form_code,
          formName: r.form_name,
          formTitle: r.form_name,
          category: r.category,
          description: r.description,
          version: r.version,
          status: r.status,
          updatedAt: r.updated_at ? r.updated_at.toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          layout_type: layoutType,
          matrix_config: matrixConfig,
          columns: columns,
          rows: matrixRows,
          fields: fields
        };
      });
      return res.json({ success: true, data: formatted });
    }
    const memCustom = inMemoryFormTemplates || [];
    return res.json({ success: true, data: memCustom });
  } catch (err) {
    console.error('Error fetching form_templates from db, returning memory cache:', err.message);
    const memCustom = inMemoryFormTemplates || [];
    return res.json({ success: true, data: memCustom });
  }
});

app.post('/api/form-templates', async (req, res) => {
  try {
    const { id, formCode, formName, formTitle, category, description, version, status, fields, rigStandard, layout_type, matrix_config, rows, columns } = req.body || {};
    const finalId = id || `frm-${Date.now()}`;
    const finalCode = formCode || `FRM-BMS-${Date.now().toString().slice(-4)}`;
    const finalName = formTitle || formName || 'Formulir K3 Baru';
    const finalCat = category || 'Inspeksi K3';
    const finalDesc = description || '';
    const finalVer = version || '1.0.0';
    const finalStatus = (status === 'Aktif') ? 'Aktif' : ((status === 'Diarsipkan') ? 'Diarsipkan' : 'Draft');
    const finalFields = Array.isArray(fields) ? fields : [];
    const finalColumns = Array.isArray(columns) ? columns : [];
    const finalLayoutType = layout_type || (finalColumns.length > 0 ? 'universal_grid' : 'standard_list');
    const finalMatrixConfig = matrix_config || null;
    const finalRows = Array.isArray(rows) ? rows : (finalLayoutType === 'weekly_matrix' ? finalFields : []);

    const schemaToSave = (finalLayoutType === 'universal_grid')
      ? JSON.stringify({
          layout_type: 'universal_grid',
          columns: finalColumns,
          rows: finalRows,
          fields: finalFields
        })
      : (finalLayoutType === 'weekly_matrix')
      ? JSON.stringify({
          layout_type: 'weekly_matrix',
          matrix_config: finalMatrixConfig,
          rows: finalRows,
          fields: finalFields
        })
      : JSON.stringify(finalFields);

    const newTemplate = {
      id: finalId,
      formCode: finalCode,
      formName: finalName,
      formTitle: finalName,
      category: finalCat,
      description: finalDesc,
      version: finalVer,
      status: finalStatus,
      rigStandard: rigStandard || 'API Spec & SOP BMS',
      updatedAt: new Date().toISOString().split('T')[0],
      layout_type: finalLayoutType,
      matrix_config: finalMatrixConfig,
      columns: finalColumns,
      rows: finalRows,
      fields: finalFields
    };

    const idx = inMemoryFormTemplates.findIndex(t => t.id === finalId || t.formCode === finalCode);
    if (idx >= 0) {
      inMemoryFormTemplates[idx] = newTemplate;
    } else {
      inMemoryFormTemplates.unshift(newTemplate);
    }

    try {
      await pool.query(`
        INSERT INTO form_templates (id, form_code, form_name, category, description, version, status, fields_schema)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          form_name = VALUES(form_name),
          category = VALUES(category),
          description = VALUES(description),
          version = VALUES(version),
          status = VALUES(status),
          fields_schema = VALUES(fields_schema),
          updated_at = NOW()
      `, [finalId, finalCode, finalName, finalCat, finalDesc, finalVer, finalStatus, schemaToSave]);
    } catch (dbErr) {
      console.warn('DB save warning for form_templates (using memory store):', dbErr.message);
    }

    // Sinkronisasi otomatis temuan alert ke database secara real-time
    try {
      await syncAlertsToDatabase(pool);
    } catch (alertSyncErr) {
      console.error('Error saat real-time syncAlertsToDatabase (insert):', alertSyncErr.message);
    }

    return res.status(201).json({
      success: true,
      message: `Formulir "${finalName}" berhasil disimpan sebagai ${finalStatus}`,
      data: newTemplate
    });
  } catch (err) {
    console.error('Error creating form template:', err);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan template form: ' + err.message });
  }
});

app.put('/api/form-templates/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { formCode, formName, formTitle, category, description, version, status, fields, rigStandard, layout_type, matrix_config, rows, columns } = req.body || {};
    const finalName = formTitle || formName || 'Formulir K3';
    const finalStatus = (status === 'Aktif') ? 'Aktif' : 'Draft';
    const finalFields = Array.isArray(fields) ? fields : [];
    const finalColumns = Array.isArray(columns) ? columns : [];
    const finalLayoutType = layout_type || (finalColumns.length > 0 ? 'universal_grid' : 'standard_list');
    const finalMatrixConfig = matrix_config || null;
    const finalRows = Array.isArray(rows) ? rows : (finalLayoutType === 'weekly_matrix' ? finalFields : []);

    const schemaToSave = (finalLayoutType === 'universal_grid')
      ? JSON.stringify({
          layout_type: 'universal_grid',
          columns: finalColumns,
          rows: finalRows,
          fields: finalFields
        })
      : (finalLayoutType === 'weekly_matrix')
      ? JSON.stringify({
          layout_type: 'weekly_matrix',
          matrix_config: finalMatrixConfig,
          rows: finalRows,
          fields: finalFields
        })
      : JSON.stringify(finalFields);

    const updatedTemplate = {
      id,
      formCode: formCode || 'FRM-HSE-MOD',
      formName: finalName,
      formTitle: finalName,
      category: category || 'Inspeksi K3',
      description: description || '',
      version: version || '1.0.0',
      status: finalStatus,
      rigStandard: rigStandard || 'API Spec & SOP BMS',
      updatedAt: new Date().toISOString().split('T')[0],
      layout_type: finalLayoutType,
      matrix_config: finalMatrixConfig,
      columns: finalColumns,
      rows: finalRows,
      fields: finalFields
    };

    const idx = inMemoryFormTemplates.findIndex(t => t.id === id);
    if (idx >= 0) {
      inMemoryFormTemplates[idx] = updatedTemplate;
    } else {
      inMemoryFormTemplates.unshift(updatedTemplate);
    }

    try {
      await pool.query(`
        UPDATE form_templates SET
          form_name = ?,
          category = ?,
          description = ?,
          version = ?,
          status = ?,
          fields_schema = ?,
          updated_at = NOW()
        WHERE id = ?
      `, [finalName, category, description, version, finalStatus, schemaToSave, id]);
    } catch (dbErr) {
      console.warn('DB update warning for form_templates:', dbErr.message);
    }

    return res.json({
      success: true,
      message: `Formulir "${finalName}" berhasil diperbarui sebagai ${finalStatus}`,
      data: updatedTemplate
    });
  } catch (err) {
    console.error('Error updating form template:', err);
    return res.status(500).json({ success: false, message: 'Gagal memperbarui template form: ' + err.message });
  }
});

app.get('/api/form-templates/:codeOrId', async (req, res) => {
  try {
    const { codeOrId } = req.params;
    const decoded = decodeURIComponent(codeOrId);

    const [rows] = await pool.query(
      'SELECT * FROM form_templates WHERE id = ? OR form_code = ? LIMIT 1',
      [decoded, decoded]
    );

    if (rows && rows.length > 0) {
      const r = rows[0];
      let parsed = null;
      try {
        parsed = typeof r.fields_schema === 'string' ? JSON.parse(r.fields_schema) : r.fields_schema;
      } catch (e) {}
      const isObj = parsed && !Array.isArray(parsed) && typeof parsed === 'object';
      const layoutType = isObj ? (parsed.layout_type || 'standard_list') : 'standard_list';
      const matrixConfig = isObj ? parsed.matrix_config : null;
      const columns = isObj ? (parsed.columns || []) : [];
      const matrixRows = isObj ? (parsed.rows || parsed.fields || []) : [];
      const fields = isObj ? (parsed.fields || parsed.rows || []) : (Array.isArray(parsed) ? parsed : []);

      const formatted = {
        id: r.id,
        formCode: r.form_code,
        formName: r.form_name,
        formTitle: r.form_name,
        category: r.category,
        description: r.description,
        version: r.version,
        status: r.status,
        updatedAt: r.updated_at ? r.updated_at.toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
        layout_type: layoutType,
        matrix_config: matrixConfig,
        columns: columns,
        rows: matrixRows,
        fields: fields
      };
      return res.json({ success: true, data: formatted });
    }

    const mem = inMemoryFormTemplates.find(t => t.id === decoded || t.formCode === decoded);
    if (mem) {
      return res.json({ success: true, data: mem });
    }

    return res.status(404).json({ success: false, message: 'Template tidak ditemukan' });
  } catch (err) {
    console.error('Error fetching single form template:', err);
    return res.status(500).json({ success: false, message: 'Gagal memuat template: ' + err.message });
  }
});

// ── HARD DELETE DENGAN VERIFIKASI KEAMANAN (PASSWORD PROTECTED) ──
const handleSecureHardDelete = async (req, res) => {
  try {
    const { id } = req.params;
    const adminPassword = (
      req.body?.admin_password || 
      req.headers['x-admin-password'] || 
      req.query?.admin_password || 
      ''
    ).trim();

    // 1. Verifikasi Kehadiran Sandi
    if (!adminPassword) {
      return res.status(401).json({
        success: false,
        message: 'Sandi Administrator wajib diisi untuk melakukan tindakan kritis ini!'
      });
    }

    // 2. Cek apakah template ada di database
    const [rows] = await pool.query('SELECT * FROM form_templates WHERE id = ? LIMIT 1', [id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Template formulir tidak ditemukan.'
      });
    }

    const template = rows[0];

    // 3. Kebijakan Keamanan: Form HANYA boleh dihapus jika sudah berstatus 'Diarsipkan'
    if (template.status !== 'Diarsipkan') {
      return res.status(400).json({
        success: false,
        message: 'Kebijakan Keamanan: Formulir HANYA dapat dihapus permanen jika sudah berstatus "Diarsipkan"!'
      });
    }

    // 4. Verifikasi Password Administrator terhadap DB users
    const [admins] = await pool.query("SELECT * FROM users WHERE role = 'admin' OR username = 'admin_besmindo'");
    let isPasswordValid = false;

    for (const adm of admins) {
      if (adm.password === adminPassword) {
        isPasswordValid = true;
        break;
      }
      if (adm.password && (adm.password.startsWith('$2a$') || adm.password.startsWith('$2b$'))) {
        try {
          if (await bcrypt.compare(adminPassword, adm.password)) {
            isPasswordValid = true;
            break;
          }
        } catch (bcErr) {}
      }
    }

    // Fallback master admin env / default
    if (!isPasswordValid) {
      const masterPass = process.env.ADMIN_PASSWORD || 'adminbesmindo';
      if (adminPassword === masterPass) {
        isPasswordValid = true;
      }
    }

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: 'Sandi Administrator tidak valid!'
      });
    }

    // 5. Eksekusi Hard Delete Permanen
    await pool.query('DELETE FROM form_templates WHERE id = ?', [id]);
    inMemoryFormTemplates = inMemoryFormTemplates.filter(t => t.id !== id);

    console.log(`[AUDIT SECURITY] Hard Delete berhasil untuk master form: [${id}] "${template.form_name}"`);

    return res.json({
      success: true,
      message: `Master form "${template.form_name}" (${template.form_code}) BERHASIL DIHAPUS PERMANEN dari database.`
    });
  } catch (err) {
    console.error('Error in hard delete form template:', err);
    return res.status(500).json({
      success: false,
      message: 'Gagal mengeksekusi penghapusan permanen: ' + err.message
    });
  }
};

app.delete('/api/form-templates/:id', handleSecureHardDelete);
app.post('/api/form-templates/:id/permanent-delete', handleSecureHardDelete);

app.put('/api/form-templates/:id/archive', async (req, res) => {
  try {
    const { id } = req.params;
    const idx = inMemoryFormTemplates.findIndex(t => t.id === id);
    if (idx >= 0) inMemoryFormTemplates[idx].status = 'Diarsipkan';

    await pool.query("UPDATE form_templates SET status = 'Diarsipkan', updated_at = NOW() WHERE id = ?", [id]);
    return res.json({ success: true, message: 'Template formulir berhasil diarsipkan' });
  } catch (err) {
    console.error('Error in /api/form-templates/:id/archive:', err);
    return res.status(500).json({ success: false, message: 'Gagal mengarsipkan template: ' + err.message });
  }
});

app.put('/api/form-templates/:id/restore', async (req, res) => {
  try {
    const { id } = req.params;
    const idx = inMemoryFormTemplates.findIndex(t => t.id === id);
    if (idx >= 0) inMemoryFormTemplates[idx].status = 'Aktif';

    await pool.query("UPDATE form_templates SET status = 'Aktif', updated_at = NOW() WHERE id = ?", [id]);
    return res.json({ success: true, message: 'Template formulir berhasil diaktifkan kembali' });
  } catch (err) {
    console.error('Error in /api/form-templates/:id/restore:', err);
    return res.status(500).json({ success: false, message: 'Gagal memulihkan template: ' + err.message });
  }
});

// ── 11. JALANKAN SERVER ──────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🚀 Server Backend BMS HSE aktif di port: ${PORT}`);
  console.log(`📡 URL API Inspections: http://localhost:${PORT}/api/inspections`);
  console.log(`📊 URL API Overview: http://localhost:${PORT}/api/inspections/overview`);
  console.log(`🔐 URL Login: http://localhost:${PORT}/api/login`);
  console.log(`====================================================`);
});
