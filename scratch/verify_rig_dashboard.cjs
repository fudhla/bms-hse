const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const ARTIFACT_DIR = 'C:\\Users\\ASUS\\.gemini\\antigravity\\brain\\da7264d1-69c4-4c70-a2e4-b918d818c668';

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function getJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
      let data = '';
      res.on('data', chunk => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });

    this.ws.onmessage = event => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.callbacks.has(msg.id)) {
        const { resolve, reject } = this.callbacks.get(msg.id);
        this.callbacks.delete(msg.id);
        if (msg.error) reject(msg.error);
        else resolve(msg.result);
      }
    };
  }

  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = this.id++;
      this.callbacks.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expr) {
    const res = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(JSON.stringify(res.exceptionDetails));
    }
    return res.result?.value;
  }

  async captureScreenshot(outputPath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(outputPath, Buffer.from(res.data, 'base64'));
    console.log(`[Screenshot Saved] ${outputPath}`);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function run() {
  console.log('--- Starting Chrome Headless ---');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1440,1080',
    'http://localhost:5173'
  ]);

  let cdp = null;

  try {
    // Wait for CDP to be available
    let version = null;
    for (let i = 0; i < 20; i++) {
      try {
        version = await getJson('http://localhost:9222/json/version');
        break;
      } catch (e) {
        await wait(500);
      }
    }

    if (!version) throw new Error('Could not connect to Chrome debugging port.');
    console.log('CDP WebSocket URL:', version.webSocketDebuggerUrl);

    const targets = await getJson('http://localhost:9222/json');
    const pageTarget = targets.find(t => t.type === 'page') || targets[0];
    console.log('Connecting to target:', pageTarget.title, pageTarget.webSocketDebuggerUrl);

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false
    });

    console.log('1. Setting up Rig User (BMS 01) session in localStorage...');
    await cdp.eval(`
      localStorage.setItem('bms_user', JSON.stringify({
        id: 2,
        username: 'bms_01',
        name: 'Rig BMS 01',
        role: 'karyawan',
        rig_name: 'BMS 01'
      }));
      localStorage.setItem('bms_token', 'test_rig_token');
      // Set to current period first
      localStorage.removeItem('bms_selected_period');
      localStorage.removeItem('bms_selected_year');
      localStorage.removeItem('bms_selected_month');
    `);

    console.log('2. Navigating to Dashboard...');
    await cdp.send('Page.navigate', { url: 'http://localhost:5173' });
    await wait(2500);

    const initialInfo = await cdp.eval(`
      ({
        url: window.location.href,
        title: document.title,
        heading: document.querySelector('h1')?.innerText,
        userRoleBadge: document.querySelector('span.rounded-full')?.innerText
      })
    `);
    console.log('Dashboard initial view:', initialInfo);

    console.log('3. Switching period to Januari 2027...');
    // Programmatically trigger selection of Januari 2027 via CustomMonthPicker or PeriodContext
    const switchRes = await cdp.eval(`
      (function() {
        // Cari tombol kalender dan klik untuk buka popover
        const triggerBtn = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.includes('202') || b.innerText.includes('Pilih Bulan')
        );
        if (triggerBtn) {
          triggerBtn.click();
          return { success: true, triggerText: triggerBtn.innerText };
        }
        return { success: false };
      })()
    `);
    console.log('Trigger clicked:', switchRes);
    await wait(500);

    // Sekarang di popover kalender, pilih tahun 2027 lalu pilih Januari (bulan 1)
    const selectJan2027 = await cdp.eval(`
      (function() {
        // Klik tombol tahun di header popover jika dalam mode 'months'
        // Atau cari tombol yang menampilkan tahun saat ini
        const yearHeaderBtn = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.trim().match(/^20\\d\\d$/)
        );
        if (yearHeaderBtn) {
          yearHeaderBtn.click();
        }
        return { yearHeaderClicked: Boolean(yearHeaderBtn) };
      })()
    `);
    console.log('Year header clicked:', selectJan2027);
    await wait(500);

    // Cari tombol tahun 2027
    const click2027 = await cdp.eval(`
      (function() {
        const btn2027 = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.trim() === '2027'
        );
        if (btn2027) {
          btn2027.click();
          return { found2027: true };
        }
        return { found2027: false };
      })()
    `);
    console.log('Clicked 2027:', click2027);
    await wait(500);

    // Sekarang klik tombol Januari
    const clickJan = await cdp.eval(`
      (function() {
        const janBtn = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.trim() === 'Jan' || b.innerText.trim() === 'Januari'
        );
        if (janBtn) {
          janBtn.click();
          return { foundJan: true };
        }
        return { foundJan: false };
      })()
    `);
    console.log('Clicked Jan:', clickJan);
    await wait(2000);

    // 4. Periksa Status Banner & 9 Kartu Formulir pada Januari 2027
    const periodState = await cdp.eval(`
      (function() {
        const triggerLabel = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.includes('2027')
        )?.innerText;

        const summaryHeading = document.querySelector('h2.text-2xl')?.innerText;
        const pills = Array.from(document.querySelectorAll('.flex.flex-wrap.gap-2 > div')).map(d => d.innerText.trim());

        // Periksa 9 kartu
        // Setiap kartu memiliki h4 judul, status badge, dan tombol bawah
        const cards = Array.from(document.querySelectorAll('.grid.grid-cols-1.md\\\\:grid-cols-2.lg\\\\:grid-cols-3 > div')).map(card => {
          const title = card.querySelector('h4')?.innerText?.trim();
          const badge = card.querySelector('span.rounded-full')?.innerText?.trim();
          const desc = card.querySelector('.border-t p, .border-t div')?.innerText?.trim();
          const btn = card.querySelector('button')?.innerText?.trim();
          return { title, badge, desc, btn };
        });

        return {
          triggerLabel,
          summaryHeading,
          pills,
          cardCount: cards.length,
          cards,
          savedPeriod: localStorage.getItem('bms_selected_period'),
          savedYear: localStorage.getItem('bms_selected_year'),
          savedMonth: localStorage.getItem('bms_selected_month')
        };
      })()
    `);

    console.log('\n--- EVALUASI PERIODE JANUARI 2027 ---');
    console.log('Trigger Label:', periodState.triggerLabel);
    console.log('Summary Heading:', periodState.summaryHeading);
    console.log('Status Pills:', periodState.pills);
    console.log('Saved localStorage:', {
      period: periodState.savedPeriod,
      year: periodState.savedYear,
      month: periodState.savedMonth
    });
    console.log('Cards Count:', periodState.cardCount);
    console.log('Cards Status Sample (First 3):', periodState.cards.slice(0, 3));

    // Validasi Bug 1: Seluruh 9 formulir harus BELUM DIISI (bukan DRAFT)
    const allBelumDiisi = periodState.cards.every(c => c.badge === 'BELUM DIISI' && c.btn.includes('Isi Sekarang'));
    console.log('\n>>> BUG 1 VERIFIKASI: Apakah semua kartu berstatus BELUM DIISI & tombol "Isi Sekarang"?', allBelumDiisi ? 'PASS ✓' : 'FAIL ✗');

    const screenshot1Path = path.join(ARTIFACT_DIR, 'evidence_rig_dashboard_jan2027_unfilled.png');
    await cdp.captureScreenshot(screenshot1Path);

    // 5. TEST REFRESH (F5): Refresh halaman dan pastikan TIDAK kembali ke Januari 2020
    console.log('\n--- TESTING REFRESH (F5) SINKRONISASI LOCALSTORAGE ---');
    await cdp.send('Page.reload');
    await wait(3000);

    const afterRefreshState = await cdp.eval(`
      (function() {
        const triggerLabel = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.includes('202') || b.innerText.includes('Pilih Bulan')
        )?.innerText;

        const summaryHeading = document.querySelector('h2.text-2xl')?.innerText;
        const pills = Array.from(document.querySelectorAll('.flex.flex-wrap.gap-2 > div')).map(d => d.innerText.trim());

        const cards = Array.from(document.querySelectorAll('.grid.grid-cols-1.md\\\\:grid-cols-2.lg\\\\:grid-cols-3 > div')).map(card => {
          const title = card.querySelector('h4')?.innerText?.trim();
          const badge = card.querySelector('span.rounded-full')?.innerText?.trim();
          const btn = card.querySelector('button')?.innerText?.trim();
          return { title, badge, btn };
        });

        return {
          triggerLabel,
          summaryHeading,
          pills,
          cardCount: cards.length,
          cards,
          savedPeriod: localStorage.getItem('bms_selected_period'),
          savedYear: localStorage.getItem('bms_selected_year'),
          savedMonth: localStorage.getItem('bms_selected_month')
        };
      })()
    `);

    console.log('After Refresh Trigger Label:', afterRefreshState.triggerLabel);
    console.log('After Refresh localStorage:', {
      period: afterRefreshState.savedPeriod,
      year: afterRefreshState.savedYear,
      month: afterRefreshState.savedMonth
    });

    const staysOnJan2027 = afterRefreshState.triggerLabel?.includes('2027') && afterRefreshState.savedPeriod === '2027-01';
    console.log('>>> BUG 2 VERIFIKASI: Apakah filter tetap bertahan di Januari 2027 setelah F5 (tidak lompat ke 2020)?', staysOnJan2027 ? 'PASS ✓' : 'FAIL ✗');

    const allCardsRemainBelumDiisi = afterRefreshState.cards.every(c => c.badge === 'BELUM DIISI' && c.btn.includes('Isi Sekarang'));
    console.log('>>> KARTU SETELAH F5: Apakah kartu tetap BELUM DIISI?', allCardsRemainBelumDiisi ? 'PASS ✓' : 'FAIL ✗');

    const screenshot2Path = path.join(ARTIFACT_DIR, 'evidence_rig_dashboard_after_refresh_jan2027.png');
    await cdp.captureScreenshot(screenshot2Path);

  } catch (err) {
    console.error('Test execution error:', err);
  } finally {
    if (cdp) cdp.close();
    chromeProc.kill();
    console.log('--- Test Completed ---');
  }
}

run();
