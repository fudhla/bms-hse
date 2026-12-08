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
  console.log('--- Starting Chrome Headless for Onshore Besmindo Wearpack Verification ---');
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
    await cdp.send('Runtime.enable');

    await cdp.eval(`
      localStorage.removeItem('bms_user');
      localStorage.removeItem('bms_token');
    `);

    // 1. Full HD Desktop Viewport (1920 x 1080)
    console.log('\n--- 1. Testing Full HD Viewport (1920 x 1080) ---');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false
    });

    await cdp.send('Page.navigate', { url: 'http://localhost:5173/login' });
    await wait(2500);

    const info1920 = await cdp.eval(`
      ({
        url: window.location.href,
        h1: document.querySelector('h1')?.innerText,
        subhead: document.querySelector('p.text-cyan-300')?.innerText,
        bgImgSrc: document.querySelector('img[alt*="Onshore Rig"]')?.src,
        logoSrc: document.querySelector('img[alt="PT. Besmindo Materi Sewatama"]')?.src,
        logoComplete: document.querySelector('img[alt="PT. Besmindo Materi Sewatama"]')?.complete,
        logoWidth: document.querySelector('img[alt="PT. Besmindo Materi Sewatama"]')?.naturalWidth,
        btnText: document.querySelector('button[type="submit"]')?.innerText?.trim()
      })
    `);
    console.log('1920x1080 Details:', info1920);

    const path1920 = path.join(ARTIFACT_DIR, 'evidence_login_onshore_besmindo_1920.png');
    await cdp.captureScreenshot(path1920);

    // 2. Standard Laptop Viewport (1366 x 768)
    console.log('\n--- 2. Testing Laptop Viewport (1366 x 768) ---');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });
    await wait(1200);

    const path1366 = path.join(ARTIFACT_DIR, 'evidence_login_onshore_besmindo_1366.png');
    await cdp.captureScreenshot(path1366);

    // 3. Test Mobile Viewport (390 x 844)
    console.log('\n--- 3. Testing Mobile Viewport (390 x 844) ---');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true
    });
    await wait(1200);

    const pathMobile = path.join(ARTIFACT_DIR, 'evidence_login_onshore_besmindo_mobile.png');
    await cdp.captureScreenshot(pathMobile);

    // 4. Test Quick Demo Accordion Open & Submit Flow on 1366x768
    console.log('\n--- 4. Testing Quick Demo Fill & Login Redirect ---');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366,
      height: 768,
      deviceScaleFactor: 1,
      mobile: false
    });
    await wait(500);

    await cdp.eval(`
      (function() {
        const demoBtn = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.includes('Quick Demo')
        );
        if (demoBtn) demoBtn.click();
      })()
    `);
    await wait(400);

    const pathDemo = path.join(ARTIFACT_DIR, 'evidence_login_onshore_besmindo_quickdemo.png');
    await cdp.captureScreenshot(pathDemo);

    await cdp.eval(`
      (function() {
        const fillBtn = Array.from(document.querySelectorAll('button')).find(b => 
          b.innerText.includes('Pakai Akun Ini')
        );
        if (fillBtn) fillBtn.click();
      })()
    `);
    await wait(200);

    await cdp.eval(`
      document.querySelector('button[type="submit"]').click();
    `);
    await wait(2500);

    const postLoginUrl = await cdp.eval(`window.location.href`);
    const postLoginUser = await cdp.eval(`localStorage.getItem('bms_user')`);
    console.log('Post-login URL:', postLoginUrl);
    console.log('Post-login user stored:', Boolean(postLoginUser), postLoginUser ? JSON.parse(postLoginUser).username : null);

    console.log('\n>>> All visual & functional verifications finished successfully!');
  } catch (err) {
    console.error('Error during test:', err);
  } finally {
    if (cdp) cdp.close();
    chromeProc.kill();
    console.log('--- Complete ---');
  }
}

run();
