const fs = require('fs');
const UPNG = require('upng-js');
const { GifReader } = require('omggif');
const { Jimp, loadFont } = require('jimp');

async function generateAPNG() {
  console.log('Generating ultra-high quality transparent APNG...');
  const inputBuf = fs.readFileSync('public/logo-besmindo-animated.BACKUP.gif');
  const reader = new GifReader(inputBuf);
  const w = reader.width;
  const h = reader.height;
  const numFrames = reader.numFrames();
  console.log(`Dimensions: ${w}x${h}, Frames: ${numFrames}`);

  const font16 = await loadFont('node_modules/@jimp/plugin-print/fonts/open-sans/open-sans-16-white/open-sans-16-white.fnt');
  const font8 = await loadFont('node_modules/@jimp/plugin-print/fonts/open-sans/open-sans-8-white/open-sans-8-white.fnt');

  const canvas = new Uint8ClampedArray(w * h * 4);
  const framesRGBA = [];
  const delays = [];

  for (let f = 0; f < numFrames; f++) {
    reader.decodeAndBlitFrameRGBA(f, canvas);
    // Delay in ms: reader.frameInfo(f).delay is in 10ms (hundredths of a second)
    const delayMs = (reader.frameInfo(f).delay || 10) * 10;
    delays.push(delayMs);

    // BFS Flood Fill from edges to detect outside background
    const visited = new Uint8Array(w * h);
    const queue = [];

    for (let x = 0; x < w; x++) {
      queue.push(x, 0);
      queue.push(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      queue.push(0, y);
      queue.push(w - 1, y);
    }

    function isBg(x, y) {
      const idx = (y * w + x) * 4;
      const r = canvas[idx], g = canvas[idx+1], b = canvas[idx+2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      return lum >= 165;
    }

    let head = 0;
    while (head < queue.length) {
      const x = queue[head++];
      const y = queue[head++];
      const pos = y * w + x;
      if (visited[pos]) continue;
      visited[pos] = 1;

      if (!isBg(x, y)) continue;

      if (x > 0 && !visited[pos - 1] && isBg(x - 1, y)) queue.push(x - 1, y);
      if (x < w - 1 && !visited[pos + 1] && isBg(x + 1, y)) queue.push(x + 1, y);
      if (y > 0 && !visited[pos - w] && isBg(x, y - 1)) queue.push(x, y - 1);
      if (y < h - 1 && !visited[pos + w] && isBg(x, y + 1)) queue.push(x, y + 1);
    }

    // Create frame buffer with smooth alpha
    const frameData = Buffer.from(canvas);
    for (let i = 0; i < w * h; i++) {
      if (visited[i]) {
        frameData[i * 4 + 3] = 0; // 100% transparent
      } else {
        // Soft antialiasing for boundary pixels (pixels next to visited)
        const x = i % w;
        const y = Math.floor(i / w);
        let hasTransparentNeighbor = false;
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && nx < w && ny >= 0 && ny < h && visited[ny * w + nx]) {
            hasTransparentNeighbor = true;
            break;
          }
        }
        if (hasTransparentNeighbor) {
          const idx = i * 4;
          const r = frameData[idx], g = frameData[idx+1], b = frameData[idx+2];
          const lum = 0.299*r + 0.587*g + 0.114*b;
          // Soft edge blending
          if (lum > 140) {
            const alphaFactor = Math.max(0, Math.min(1, (165 - lum) / 25));
            frameData[idx + 3] = Math.round(alphaFactor * 255);
          }
        }
      }
    }

    // Bottom area text processing
    // Clear bottom text area so we render sharp vector font
    for (let y = 195; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        frameData[idx + 3] = 0;
      }
    }

    // In frames where text appears (f >= 43)
    if (f >= 43) {
      const frameImg = new Jimp({ width: w, height: h, data: frameData });
      const fadeProgress = Math.min(1, (f - 42) / 6);

      if (fadeProgress > 0.3) {
        // Title: BESMINDO MATERI SEWATAMA (white bold)
        const x1 = Math.round((w - 220) / 2);
        frameImg.print({ font: font16, x: x1, y: 198, text: "BESMINDO MATERI SEWATAMA" });
        frameImg.print({ font: font16, x: x1 + 1, y: 198, text: "BESMINDO MATERI SEWATAMA" }); // bold

        // Subtitle: Drilling & Workover Rig Services (cyan bold)
        const x2 = Math.round((w - 170) / 2);
        frameImg.print({ font: font8, x: x2, y: 220, text: "Drilling & Workover Rig Services" });
        frameImg.print({ font: font8, x: x2 + 1, y: 220, text: "Drilling & Workover Rig Services" }); // bold

        // Color subtitle to cyan (#38bdf8 / rgb(56, 189, 248))
        for (let y = 218; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            if (frameImg.bitmap.data[idx + 3] > 0) {
              frameImg.bitmap.data[idx] = 56;
              frameImg.bitmap.data[idx + 1] = 189;
              frameImg.bitmap.data[idx + 2] = 248;
            }
          }
        }
      }

      framesRGBA.push(frameImg.bitmap.data.buffer);
    } else {
      framesRGBA.push(frameData.buffer);
    }

    if (f % 15 === 0 || f === numFrames - 1) {
      console.log(`Processed frame ${f + 1}/${numFrames}`);
    }
  }

  console.log('Encoding APNG (lossless 32-bit RGBA with full alpha channel)...');
  // UPNG.encode(bufs, w, h, cnum, [dels])
  // cnum = 0 -> Lossless RGBA (8-bit alpha, 24-bit color)
  const apngBuf = Buffer.from(UPNG.encode(framesRGBA, w, h, 0, delays));
  
  const targetPath = 'public/logo-besmindo-animated.png';
  fs.writeFileSync(targetPath, apngBuf);
  console.log(`Saved ${targetPath} (${(apngBuf.length / 1024).toFixed(1)} KB)`);

  // Also save with a unique cache-buster name:
  const v2Path = 'public/besmindo-transparent-animated.png';
  fs.writeFileSync(v2Path, apngBuf);
  console.log(`Saved ${v2Path}`);
}

generateAPNG().catch(console.error);
