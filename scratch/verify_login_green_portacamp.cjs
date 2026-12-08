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
  console.log('--- Verifying Green Portacamp Background on Live Login Page ---');
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9222',
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1920,1080',
    'http://localhost:5173/login'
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
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Runtime.enable');

    await cdp.eval(`
      localStorage.removeItem('bms_user');
      localStorage.removeItem('bms_token');
    `);

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false
    });

    await cdp.send('Page.navigate', { url: 'http://localhost:5173/login' });
    await wait(1500);
    // Hard refresh ignoring cache
    await cdp.send('Page.reload', { ignoreCache: true });
    await wait(2000);

    const imgCheck = await cdp.eval(`
      ({
        bgComplete: document.querySelector('img[alt*="Onshore Rig"]')?.complete,
        bgNaturalW: document.querySelector('img[alt*="Onshore Rig"]')?.naturalWidth,
        bgNaturalH: document.querySelector('img[alt*="Onshore Rig"]')?.naturalHeight
      })
    `);
    console.log('Loaded Background Image Check:', imgCheck);

    await cdp.captureScreenshot(path.join(ARTIFACT_DIR, 'evidence_login_green_portacamp_1920.png'));

    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });
    await wait(1000);

    await cdp.captureScreenshot(path.join(ARTIFACT_DIR, 'evidence_login_green_portacamp_1366.png'));

    console.log('--- Verification Finished Successfully ---');
  } catch (err) {
    console.error('Error:', err);
  } finally {
    if (cdp) cdp.close();
    chromeProc.kill();
  }
}

run();
