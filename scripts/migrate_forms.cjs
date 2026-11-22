const mysql = require('mysql2/promise');
require('dotenv').config();

const LEGACY_9_FORMS = [
  {
    id: 'apar',
    formCode: 'BMSD/13/FO/HSE/12/25',
    formName: 'APAR Inspection',
    category: 'Proteksi Kebakaran',
    description: 'Pemeriksaan bulanan kesiapan dan fisik tabung pemadam api ringan (APAR): tekanan manometer, pin pengaman, selang nozzle, kondisi tabung, dan kelayakan segel di seluruh area rig.',
    version: '06',
    status: 'Aktif',
    rigStandard: 'NFPA 10 & SOP BMS (BMSD/13/FO/HSE/12/25)',
    fields: [
      { id: 1, name: 'Tekanan Jarum Manometer Tabung', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 2, name: 'Pin Pengunci & Segel Pengaman', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 3, name: 'Kondisi Selang Nozzle (Tidak Retak / Tersumbat)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 4, name: 'Fisik Tabung (Bebas Karat, Penyok & Korosi)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Handle Tuas Pemantik (Operating Lever)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Kesesuaian Tipe Isi (Powder 9kg / CO2 / Foam)', type: 'text', required: true },
      { id: 7, name: 'Lokasi Penempatan & Aksesibilitas di Rig', type: 'text', required: true },
      { id: 8, name: 'Kapasitas Berat Bersih Tabung (Kg)', type: 'number', stdQty: 9, unit: 'Kg', required: true },
      { id: 9, name: 'Masa Berlaku Uji Tekan (Hydrotest)', type: 'date', required: true },
      { id: 10, name: 'Catatan Temuan / Rekomendasi Refill', type: 'text', required: false }
    ]
  },
  {
    id: 'apd',
    formCode: 'BMSD/22/FO/HSE/01/26',
    formName: 'PPE / APD Inspection',
    category: 'Keselamatan Kerja (K3)',
    description: 'Verifikasi kelengkapan dan kelaikan Alat Pelindung Diri (APD) standar bagi seluruh kru rig: helm, safety glasses, sepatu boot, coverall, sarung tangan, dan masker.',
    version: '05',
    status: 'Aktif',
    rigStandard: 'ANSI Z87.1, OSHA 1910 & SOP BMS (BMSD/22/FO/HSE/01/26)',
    fields: [
      { id: 1, name: 'Helm Keselamatan / Hardhat (Top Guard / V-Guard)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 2, name: 'Tali Dagu Helm (Chin Strap elastis & kancing baik)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 3, name: 'Kacamata Keselamatan (Clear / Tinted / Goggle)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 4, name: 'Pelindung Pendengaran (Ear Plug / Ear Muff)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Rompi Keselamatan High-Visibility (Reflektor utuh)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Sepatu Boot Keselamatan (Steel Toe & Sol karet anti-slip)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Pasang', required: true },
      { id: 7, name: 'Pakaian Kerja / Coverall Standar PT Besmindo', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Stel', required: true },
      { id: 8, name: 'Sarung Tangan Kerja (Cotton / HDHG / Rubber / Impact)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Pasang', required: true },
      { id: 9, name: 'Masker Pernapasan (Dust Mask / Respirator Partikulat)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 10, name: 'Jas Hujan & Pelindung Cuaca Ekstrem', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Stel', required: false },
      { id: 11, name: 'Catatan Penggantian APD Rusak / Permintaan Baru', type: 'text', required: false }
    ]
  },
  {
    id: 'eyewash',
    formCode: 'BMSD/44/FO/HSE/12/25',
    formName: 'Eye Wash & Shower Inspection',
    category: 'Tanggap Darurat & Medis',
    description: 'Pemeriksaan berkala kesiapan stasiun pencuci mata dan shower darurat: debit semprotan, suplai air bersih, tuas aktivasi cepat, dan penutup debu nozel.',
    version: '04',
    status: 'Aktif',
    rigStandard: 'ANSI Z358.1 & SOP BMS (BMSD/44/FO/HSE/12/25)',
    fields: [
      { id: 1, name: 'Lokasi Posisi Stasiun (Rig Office / Mud Tank / Lab)', type: 'text', required: true },
      { id: 2, name: 'Pasokan Air Bersih & Volume Tangki Cukup', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 3, name: 'Tekanan Semburan & Debit Aliran Air Shower', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 4, name: 'Semburan Ganda Nozel Eyewash (Seimbang & Halus)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Penutup Debu Nozel (Dust Cap otomatis lepas saat dinyalakan)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Tuas Tarik / Pedal Kaki Pengaktif Darurat', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 7, name: 'Kebersihan Mangkuk Penampung & Bebas Lumut', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 8, name: 'Kondisi Pompa Pendorong / Water Booster Pump', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 9, name: 'Catatan Kebersihan & Kualitas Air Bilas', type: 'text', required: false }
    ]
  },
  {
    id: 'firstaid',
    formCode: 'BMSD/46/FO/HSE/04/25',
    formName: 'First Aid Box Inspection',
    category: 'Medis & P3K',
    description: 'Pemeriksaan ketersediaan, kuantitas standar, dan tanggal kedaluwarsa 21 item obat serta peralatan pertolongan pertama pada kecelakaan kerja di area rig.',
    version: '05',
    status: 'Aktif',
    rigStandard: 'Permenakertrans No. PER.15/MEN/VIII/2008 & SOP BMS',
    fields: [
      { id: 1, name: 'Kasa Steril Terbungkus 16x16 cm', type: 'number', stdQty: 20, unit: 'EA', required: true },
      { id: 2, name: 'Perban Gulung Lebar 5 cm', type: 'number', stdQty: 2, unit: 'ROLL', required: true },
      { id: 3, name: 'Perban Gulung Lebar 10 cm', type: 'number', stdQty: 2, unit: 'ROLL', required: true },
      { id: 4, name: 'Plester Perekat Cepat (Adhesive Bandage)', type: 'number', stdQty: 10, unit: 'EA', required: true },
      { id: 5, name: 'Kapas Medis Pembersih (25 Gram)', type: 'number', stdQty: 1, unit: 'BKS', required: true },
      { id: 6, name: 'Kain Segitiga / Mitela Pembalut', type: 'number', stdQty: 2, unit: 'EA', required: true },
      { id: 7, name: 'Gunting Perban / Medis Stainless', type: 'number', stdQty: 1, unit: 'EA', required: true },
      { id: 8, name: 'Pinset Penjepit Medis', type: 'number', stdQty: 1, unit: 'EA', required: true },
      { id: 9, name: 'Sarung Tangan Medis Sekali Pakai (Latex/Nitrile)', type: 'number', stdQty: 2, unit: 'PSG', required: true },
      { id: 10, name: 'Masker Bedah Medis Sekali Pakai', type: 'number', stdQty: 2, unit: 'EA', required: true },
      { id: 11, name: 'Cairan Saline Aquades 100 ml (Larutan Cuci)', type: 'number', stdQty: 1, unit: 'BTL', required: true },
      { id: 12, name: 'Povidon Iodin / Antiseptik Luka 60 ml', type: 'number', stdQty: 1, unit: 'BTL', required: true },
      { id: 13, name: 'Alkohol Medis Antiseptik 70%', type: 'number', stdQty: 1, unit: 'BTL', required: true },
      { id: 14, name: 'Lampu Senter Medis Diagnostik', type: 'number', stdQty: 1, unit: 'EA', required: true },
      { id: 15, name: 'Gelas Cuci Mata (Eye Bath Cup)', type: 'number', stdQty: 1, unit: 'EA', required: true },
      { id: 16, name: 'Buku Panduan P3K & Buku Log Pemakaian Obat', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Set', required: true },
      { id: 17, name: 'Kebersihan & Higienitas Kotak P3K', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 18, name: 'Catatan Obat Kedaluwarsa / Kebutuhan Restock Obat', type: 'text', required: false }
    ]
  },
  {
    id: 'harness',
    formCode: 'BMSD/17/FO/HSE/08/26',
    formName: 'Full Body Harness Inspection',
    category: 'Bekerja di Ketinggian',
    description: 'Pemeriksaan menyeluruh 9 komponen kritis pencegah jatuh dari ketinggian: webbing, snap hook & karabiner, D-ring, buckles, jahitan (sewing), tali lanyard, energy absorber, trauma strap, dan label inspeksi.',
    version: '05',
    status: 'Aktif',
    rigStandard: 'ANSI Z359.1, EN 361 & SOP BMS (BMSD/17/FO/HSE/08/26)',
    fields: [
      { id: 1, name: 'Anyaman Webbing (Bebas Sobek, Terurai, Lapuk & Bekas Api)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 2, name: 'Snap Hooks & Karabiner (Pengunci Otomatis & Bebas Korosi)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 3, name: 'D-Rings Punggung & Dada (Bebas Retak, Bengkok & Aus)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 4, name: 'Bucklets & Adjusters (Kancing Sabuk Berfungsi Mengunci)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Pola Jahitan / Sewing (Benang Utuh & Tidak Ada yang Lepas)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Tali Keselamatan / Lanyard Rope (Diameter Normal & Bebas Gesekan)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 7, name: 'Peredam Kejut / Energy Absorber (Belum Pernah Terbuka / Menahan Jatuh)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 8, name: 'Tali Penahan Trauma Gantung / Suspension Trauma Strap', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 9, name: 'Label Identifikasi & Nomor Seri Masih Terbaca Jelas', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 10, name: 'Catatan Khusus Verifikasi Alat Ketinggian', type: 'text', required: false }
    ]
  },
  {
    id: 'oxigent',
    formCode: 'BMSD/47/FO/HSE/08/21',
    formName: 'Oxygen Inspection',
    category: 'Tanggap Darurat & Medis',
    description: 'Pemeriksaan tekanan isi tabung gas oksigen medis 2000 PSI, regulator flowmeter, botol humidifier, selang nasal, dan rantai pengikat tabung di pos pertolongan darurat.',
    version: '03',
    status: 'Aktif',
    rigStandard: 'CGA C-7 & SOP BMS (BMSD/47/FO/HSE/08/21)',
    fields: [
      { id: 1, name: 'Merk, Tipe & Nomor Seri Tabung Oksigen', type: 'text', required: true },
      { id: 2, name: 'Lokasi Penempatan Tabung di Area Rig', type: 'text', required: true },
      { id: 3, name: 'Tekanan Manometer Tabung Oksigen (PSI)', type: 'number', stdQty: 2000, unit: 'PSI', required: true },
      { id: 4, name: 'Kondisi Fisik Tabung & Bebas Minyak / Oli', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Regulator & Flowmeter Oksigen (Bekerja Normal)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Sambungan Katup Tabung (Valve Connection Rapat)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 7, name: 'Botol Humidifier & Selang Nasal Kanul Steril', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Set', required: true },
      { id: 8, name: 'Rantai / Rak Pengaman Pengikat Tabung ke Dinding', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 9, name: 'Masa Berlaku Uji Tekan Tabung (Hydrotest)', type: 'date', required: true },
      { id: 10, name: 'Catatan Pengawas & Rekomendasi Pengisian Gas', type: 'text', required: false }
    ]
  },
  {
    id: 'scba',
    formCode: 'BMSD/43/FO/HSE/06/25',
    formName: 'SCBA Inspection',
    category: 'Tanggap Darurat & H2S',
    description: 'Pemeriksaan kesiapan peralatan pernapasan mandiri SCBA tekanan tinggi 300 bar dan ELSA pelarian darurat untuk perlindungan terhadap paparan gas beracun H2S.',
    version: '04',
    status: 'Aktif',
    rigStandard: 'NFPA 1981, EN 137 & SOP BMS (BMSD/43/FO/HSE/06/25)',
    fields: [
      { id: 1, name: 'Nomor Seri Silinder & Tipe Unit (SCBA 30 Menit / ELSA)', type: 'text', required: true },
      { id: 2, name: 'Lokasi Kotak SCBA di Rig (Muster Point / Toolpusher Office)', type: 'text', required: true },
      { id: 3, name: 'Tekanan Silinder Udara Tabung (Bar)', type: 'number', stdQty: 300, unit: 'Bar', required: true },
      { id: 4, name: 'Kerapatan Karet Masker Wajah (Full Facepiece)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Uji Bunyi Peluit Peringatan Tekanan Rendah (Whistle Alarm)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Selang Tekanan Tinggi & Reducer Valve Rapat', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 7, name: 'Sabuk Gendong & Rangka Harness Punggung Kuat', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 8, name: 'Katup Permintaan Udara (Demand Valve Bekerja Halus)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 9, name: 'Masa Berlaku Sertifikat Hydrotest Tabung', type: 'date', required: true },
      { id: 10, name: 'Catatan Kesiapan Tanggap Darurat Gas H2S Rig', type: 'text', required: false }
    ]
  },
  {
    id: 'spillkit',
    formCode: 'BMSD/48/FO/HSE/09/21',
    formName: 'Spill Kit Inspection',
    category: 'Lingkungan & B3',
    description: 'Pemeriksaan kelengkapan drum penanganan ceceran minyak, lumpur pemboran, dan zat kimia berbahaya di area tangki lumpur dan generator rig.',
    version: '03',
    status: 'Aktif',
    rigStandard: 'SOP Penanganan Tumpahan B3 PT Besmindo Materi Sewatama',
    fields: [
      { id: 1, name: 'Kondisi Drum / Wadah Spill Kit & Tutup Terkunci Rapat', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 2, name: 'Bantalan Penyerap Minyak (Oil Absorbent Pads)', type: 'number', stdQty: 20, unit: 'Lembar', required: true },
      { id: 3, name: 'Sosis Pembendung Tumpahan (Absorbent Boom / Sock)', type: 'number', stdQty: 2, unit: 'Roll', required: true },
      { id: 4, name: 'Bantal Penyerap Tumpahan (Absorbent Pillow)', type: 'number', stdQty: 2, unit: 'EA', required: true },
      { id: 5, name: 'Kantong Plastik Khusus Limbah B3 Kuning', type: 'number', stdQty: 5, unit: 'Lembar', required: true },
      { id: 6, name: 'Sekop Non-Sparking & Sapu Pembersih Ceceran', type: 'number', stdQty: 1, unit: 'Set', required: true },
      { id: 7, name: 'Sarung Tangan Nitril Tahan Kimia B3', type: 'number', stdQty: 2, unit: 'Pasang', required: true },
      { id: 8, name: 'Kacamata Pelindung Splash Goggle & Masker Uap Kimia', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Set', required: true },
      { id: 9, name: 'Serbuk Kayu / Granul Penyerap Cairan', type: 'number', stdQty: 1, unit: 'Sak', required: true },
      { id: 10, name: 'Catatan Kebutuhan Isi Ulang Material Penyerap', type: 'text', required: false }
    ]
  },
  {
    id: 'stretcher',
    formCode: 'BMSD/45/FO/HSE/06/20',
    formName: 'Stretcher Inspection',
    category: 'Tanggap Darurat & Medis',
    description: 'Pemeriksaan kelaikan tandu evakuasi medis darurat di rig: integritas rangka, sabuk pengaman tubuh, kanvas matras, dan pin pengunci.',
    version: '02',
    status: 'Aktif',
    rigStandard: 'SOP Evakuasi Medis Darurat PT Besmindo Materi Sewatama',
    fields: [
      { id: 1, name: 'Lokasi Penempatan Tandu (Rig Floor / Living Quarter / Klinik)', type: 'text', required: true },
      { id: 2, name: 'Jalur Akses Bebas Halangan & Siap Digunakan Kapan Saja', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 3, name: 'Rangka Pipa / Pole Frame (Bebas Bengkok, Retak & Karat)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 4, name: 'Sabuk Pengikat Tubuh Korban (Buckle Straps Lengkap & Kunci Kuat)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 5, name: 'Kondisi Matras / Canvas Scope (Bersih, Kering & Tidak Robek)', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 6, name: 'Pin Pengunci Lipatan (Plungers) Mengunci Sempurna', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 7, name: 'Pegangan Tangan Sisi Kepala & Kaki Kokoh', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 8, name: 'Selimut Darurat (Emergency Blanket) Tersedia di Dekat Tandu', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 9, name: 'Terlindung dari Panas Terik Matahari & Air Hujan', type: 'checklist', options: ['Good', 'Bad'], stdQty: 1, unit: 'Unit', required: true },
      { id: 10, name: 'Catatan Kesiapan Tanggap Darurat Evakuasi Medis', type: 'text', required: false }
    ]
  }
];

async function runMigration() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'bms_hse_db'
  });

  try {
    console.log('── MULAI MIGRASI 9 FORMULIR STANDAR KE DATABASE ──');

    // 1. Modifikasi kolom status agar mendukung 'Draft', 'Aktif', 'Diarsipkan'
    await pool.query("ALTER TABLE form_templates MODIFY COLUMN status VARCHAR(50) NOT NULL DEFAULT 'Draft'");
    console.log('✓ Kolom status berhasil dimodifikasi menjadi VARCHAR(50).');

    // 2. Insert atau Update ke-9 formulir
    for (const form of LEGACY_9_FORMS) {
      await pool.query(`
        INSERT INTO form_templates (id, form_code, form_name, category, description, version, status, fields_schema)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          form_code = VALUES(form_code),
          form_name = VALUES(form_name),
          category = VALUES(category),
          description = VALUES(description),
          version = VALUES(version),
          status = VALUES(status),
          fields_schema = VALUES(fields_schema),
          updated_at = NOW()
      `, [
        form.id,
        form.formCode,
        form.formName,
        form.category,
        form.description,
        form.version,
        form.status,
        JSON.stringify(form.fields)
      ]);
      console.log(`✓ Berhasil migrasi form: [${form.id}] ${form.formName} (${form.formCode}) -> Status: ${form.status}`);
    }

    // 3. Tampilkan semua form yang ada di database saat ini
    const [allForms] = await pool.query('SELECT id, form_code, form_name, status, category FROM form_templates ORDER BY updated_at DESC');
    console.log('\n── DAFTAR SEMUA FORM DI DATABASE SETELAH MIGRASI ──');
    console.table(allForms);

  } catch (err) {
    console.error('Error saat migrasi form:', err);
  } finally {
    pool.end();
  }
}

runMigration();
