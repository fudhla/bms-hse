const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const ARTIFACT_DIR = 'C:/Users/ASUS/.gemini/antigravity/brain/da7264d1-69c4-4c70-a2e4-b918d818c668';
const CHROME_PATH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const USER_DATA_DIR = 'C:/temp/chrome-cdp-profile-' + Date.now();

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { resolve(null); }
      });
    }).on('error', reject);
  });
}

function postJson(url, data) {
  return new Promise((resolve, reject) => {
    const body = JSON.stringify(data);
    const req = http.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body)
      }
    }, res => {
      let out = '';
      res.on('data', chunk => out += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(out)); } catch (e) { resolve(null); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 1;
    this.callbacks = new Map();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = (e) => reject(e);
      this.ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.id && this.callbacks.has(msg.id)) {
          const { res, rej } = this.callbacks.get(msg.id);
          this.callbacks.delete(msg.id);
          if (msg.error) rej(msg.error);
          else res(msg.result);
        }
      };
    });
  }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      const msgId = this.id++;
      this.callbacks.set(msgId, { res, rej });
      this.ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    return res.result?.value;
  }

  async captureScreenshot(outputPath) {
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    const buffer = Buffer.from(res.data, 'base64');
    fs.writeFileSync(outputPath, buffer);
    console.log(`Saved screenshot: ${outputPath}`);
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function main() {
  console.log('1. Logging in via API to retrieve admin token...');
  const loginRes = await postJson('http://localhost:5000/api/login', {
    username: 'admin_besmindo',
    password: 'adminbesmindo'
  });
  if (!loginRes?.success) {
    throw new Error('API Login failed: ' + JSON.stringify(loginRes));
  }
  const token = loginRes.token;
  const user = loginRes.user;
  console.log('Token acquired successfully for user:', user.name);

  console.log('2. Launching Chrome with remote debugging on port 9222...');
  const chromeProc = spawn(CHROME_PATH, [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--window-size=1280,1050',
    `--user-data-dir=${USER_DATA_DIR}`,
    'about:blank'
  ]);

  let connected = false;
  let pageTarget = null;
  for (let i = 0; i < 30; i++) {
    await sleep(500);
    try {
      const targets = await fetchJson('http://127.0.0.1:9222/json/list');
      if (targets && targets.length > 0) {
        pageTarget = targets[0];
        connected = true;
        break;
      }
    } catch (e) {}
  }

  if (!connected) {
    chromeProc.kill();
    throw new Error('Failed to connect to Chrome remote debugging port 9222');
  }

  console.log('Connected to target:', pageTarget.webSocketDebuggerUrl);
  const client = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await client.connect();

  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('DOM.enable');

  console.log('3. Navigating to http://localhost:5173/ and injecting auth...');
  await client.send('Page.navigate', { url: 'http://localhost:5173/' });
  await sleep(1500);

  // Set localStorage and reload
  await client.evaluate(`
    localStorage.setItem('bms_token', ${JSON.stringify(token)});
    localStorage.setItem('bms_user', ${JSON.stringify(JSON.stringify(user))});
    window.location.reload();
  `);
  await sleep(2000);

  // --- TEST APAR INSPECTION ---
  console.log('4. Navigating to APAR Form (Tab Konvensional)...');
  await client.evaluate(`
    window.location.hash = '';
    window.location.pathname = '/apar';
  `);
  await sleep(2500);

  // Scroll to header metadata and take screenshot
  await client.evaluate(`
    const el = document.getElementById('header-metadata');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
  `);
  await sleep(800);

  const aparHeaderPath = path.join(ARTIFACT_DIR, 'evidence_apar_2col_header.png');
  await client.captureScreenshot(aparHeaderPath);

  // Test Submit with empty Lokasi / Status Rig
  console.log('5. Testing Submit Validation when Lokasi / Status Rig are empty...');
  await client.evaluate(`
    const lok = document.querySelector('input[name="lokasi"]');
    if (lok) { lok.value = ''; lok.dispatchEvent(new Event('input', { bubbles: true })); }
    const st = document.querySelector('select[name="statusRig"]');
    if (st) { st.value = ''; st.dispatchEvent(new Event('change', { bubbles: true })); }
  `);
  await sleep(500);

  // Click Submit Final
  const submitResult = await client.evaluate(`
    const btn = Array.from(document.querySelectorAll('button')).find(b => 
      b.textContent.includes('Kunci & Submit Final') || b.textContent.includes('Submit')
    );
    if (btn) {
      btn.click();
      return 'CLICKED_SUBMIT';
    }
    return 'NO_SUBMIT_BUTTON';
  `);
  console.log('Submit button clicked:', submitResult);
  await sleep(1200);

  const errorScreenshotPath = path.join(ARTIFACT_DIR, 'evidence_apar_validation_error.png');
  await client.captureScreenshot(errorScreenshotPath);

  // Close modal if open
  await client.evaluate(`
    const closeBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Mengerti') || b.textContent.includes('Tutup'));
    if (closeBtn) closeBtn.click();
  `);
  await sleep(800);

  // Fill in Lokasi & Status Rig to show filled state
  console.log('6. Filling in Lokasi & Status Rig...');
  await client.evaluate(`
    const lok = document.querySelector('input[name="lokasi"]');
    if (lok) {
      lok.value = 'Duri Field Well #12';
      lok.dispatchEvent(new Event('input', { bubbles: true }));
      lok.dispatchEvent(new Event('change', { bubbles: true }));
    }
    const st = document.querySelector('select[name="statusRig"]');
    if (st) {
      st.value = 'Operating';
      st.dispatchEvent(new Event('change', { bubbles: true }));
    }
  `);
  await sleep(600);
  const filledScreenshotPath = path.join(ARTIFACT_DIR, 'evidence_filled_header_metadata.png');
  await client.captureScreenshot(filledScreenshotPath);

  // --- TEST FIRST AID BOX INSPECTION ---
  console.log('7. Navigating to First Aid Box Inspection...');
  await client.evaluate(`
    window.location.pathname = '/firstaid';
  `);
  await sleep(2500);

  await client.evaluate(`
    const el = document.getElementById('header-metadata');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
  `);
  await sleep(800);

  const firstaidHeaderPath = path.join(ARTIFACT_DIR, 'evidence_firstaid_2col_header.png');
  await client.captureScreenshot(firstaidHeaderPath);

  // --- TEST MASTER FORM BUILDER ---
  console.log('8. Navigating to AI Form Builder Create...');
  await client.evaluate(`
    window.location.pathname = '/admin/form-builder/create';
  `);
  await sleep(2500);

  await client.evaluate(`
    const headerBox = document.querySelector('.border-t-2.border-slate-800');
    if (headerBox) headerBox.scrollIntoView({ behavior: 'instant', block: 'center' });
  `);
  await sleep(800);

  const builderHeaderPath = path.join(ARTIFACT_DIR, 'evidence_master_form_builder_2col.png');
  await client.captureScreenshot(builderHeaderPath);

  client.close();
  chromeProc.kill();
  console.log('All verification steps completed successfully!');
}

main().catch(err => {
  console.error('Verification error:', err);
  process.exit(1);
});