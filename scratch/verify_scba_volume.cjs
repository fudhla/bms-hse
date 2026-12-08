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
  console.log('--- Starting Chrome Headless for SCBA Volume Column Verification ---');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1600,1080',
    'http://localhost:5173'
  ]);

  let cdp = null;

  try {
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
    const targets = await getJson('http://localhost:9222/json');
    const pageTarget = targets.find(t => t.type === 'page') || targets[0];

    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1600,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false
    });

    // Set up Rig BMS 01 in a clean unfilled period (2027-01) so all inputs are blank & editable
    await cdp.eval(`
      localStorage.setItem('bms_user', JSON.stringify({
        id: 2,
        username: 'bms_01',
        name: 'Rig BMS 01',
        role: 'karyawan',
        rig_name: 'BMS 01'
      }));
      localStorage.setItem('bms_token', 'test_rig_token');
      localStorage.setItem('bms_selected_period', '2027-01');
      localStorage.setItem('bms_selected_year', '2027');
      localStorage.setItem('bms_selected_month', '1');
    `);

    await cdp.send('Page.navigate', { url: 'http://localhost:5173' });
    await wait(2000);

    // Click SCBA Inspection in sidebar
    const clickedScba = await cdp.eval(`
      (function() {
        const navBtn = Array.from(document.querySelectorAll('button, a')).find(el => 
          el.innerText.includes('SCBA Inspection')
        );
        if (navBtn) {
          navBtn.click();
          return true;
        }
        return false;
      })()
    `);
    console.log('Navigated to SCBA Inspection:', clickedScba);
    await wait(2000);

    // Verify table headers, colSpans, and placeholders
    const scbaCheck = await cdp.eval(`
      (function() {
        const table = document.querySelector('table');
        if (!table) return { error: 'No table found' };

        const headerRow1 = Array.from(table.querySelectorAll('thead tr:first-child th')).map(th => th.innerText.trim());
        const groupSpans = Array.from(table.querySelectorAll('tbody tr td[colspan]')).map(td => ({
          text: td.innerText.split('\\n')[0].trim(),
          colSpan: td.getAttribute('colspan')
        }));

        const volumeInputs = Array.from(table.querySelectorAll('input[placeholder="Bar..."]')).map((inp, idx) => ({
          idx,
          placeholder: inp.placeholder,
          className: inp.className,
          readOnly: inp.readOnly
        }));

        const penempatanInputs = Array.from(table.querySelectorAll('input[placeholder="Lokasi / Area..."]'));

        return {
          headerRow1,
          groupSpans,
          volumeInputCount: volumeInputs.length,
          penempatanInputCount: penempatanInputs.length,
          firstVolumeInput: volumeInputs[0],
          volumeNextToPenempatan: headerRow1.indexOf('VOLUME') === headerRow1.indexOf('PENEMPATAN') + 1
        };
      })()
    `);

    console.log('SCBA Table Check:', JSON.stringify(scbaCheck, null, 2));

    // Scroll table into clear view and take screenshot
    await cdp.eval(`
      document.querySelector('table')?.scrollIntoView({ behavior: 'instant', block: 'center' });
    `);
    await wait(500);

    const outPath = path.join(ARTIFACT_DIR, 'evidence_scba_volume_column.png');
    await cdp.captureScreenshot(outPath);

    console.log('\n>>> SCBA Volume column verification complete!');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    if (cdp) cdp.close();
    chromeProc.kill();
    console.log('--- Done ---');
  }
}

run();
