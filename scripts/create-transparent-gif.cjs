const fs = require('fs');
const path = require('path');
const { GifReader, GifWriter } = require('omggif');
const { Jimp, loadFont } = require('jimp');

async function processAllFrames() {
  console.log('Loading input GIF...');
  const inputBuf = fs.readFileSync('public/logo-besmindo-animated.BACKUP.gif');
  const reader = new GifReader(inputBuf);
  const w = reader.width;
  const h = reader.height;
  const numFrames = reader.numFrames();
  console.log(`Dimensions: ${w}x${h}, Total Frames: ${numFrames}`);

  const font16 = await loadFont('node_modules/@jimp/plugin-print/fonts/open-sans/open-sans-16-white/open-sans-16-white.fnt');
  const font8 = await loadFont('node_modules/@jimp/plugin-print/fonts/open-sans/open-sans-8-white/open-sans-8-white.fnt');

  const canvas = new Uint8ClampedArray(w * h * 4);
  const processedFrames = [];
  const delays = [];

  for (let f = 0; f < numFrames; f++) {
    reader.decodeAndBlitFrameRGBA(f, canvas);
    delays.push(reader.frameInfo(f).delay || 10);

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

    // Create frame buffer
    const frameData = Buffer.from(canvas);
    for (let i = 0; i < w * h; i++) {
      if (visited[i]) {
        frameData[i * 4 + 3] = 0; // alpha = 0 (transparent)
      }
    }

    // In frames where text appears (f >= 43)
    if (f >= 43) {
      // Clear bottom text area so we render sharp vector font
      for (let y = 195; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          frameData[idx + 3] = 0;
        }
      }

      // Fade factor for frames 43..48
      const fadeProgress = Math.min(1, (f - 42) / 6);

      const frameImg = new Jimp({ width: w, height: h, data: frameData });

      if (fadeProgress > 0.3) {
        // Title: BESMINDO MATERI SEWATAMA (white bold)
        const x1 = Math.round((w - 220) / 2);
        frameImg.print({ font: font16, x: x1, y: 198, text: "BESMINDO MATERI SEWATAMA" });
        frameImg.print({ font: font16, x: x1 + 1, y: 198, text: "BESMINDO MATERI SEWATAMA" }); // bold

        // Subtitle: Drilling & Workover Rig Services (cyan bold)
        const x2 = Math.round((w - 170) / 2);
        frameImg.print({ font: font8, x: x2, y: 220, text: "Drilling & Workover Rig Services" });
        frameImg.print({ font: font8, x: x2 + 1, y: 220, text: "Drilling & Workover Rig Services" }); // bold

        // Color subtitle to cyan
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

      processedFrames.push(frameImg.bitmap.data);
    } else {
      // In frames < 43, make sure bottom area is also clean
      for (let y = 195; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          frameData[idx + 3] = 0;
        }
      }
      processedFrames.push(frameData);
    }

    if (f % 15 === 0 || f === numFrames - 1) {
      console.log(`Processed frame ${f + 1}/${numFrames}`);
    }
  }

  // Now encode to transparent GIF using omggif
  console.log('Encoding animated GIF with transparency...');
  const outputBuf = Buffer.alloc(inputBuf.length * 3);
  const writer = new GifWriter(outputBuf, w, h, { loop: 0 });

  for (let f = 0; f < numFrames; f++) {
    const px = processedFrames[f];
    const delay = delays[f];

    // Palette with index 0 = transparent
    const palette = [0x000000];
    const indexed = new Uint8Array(w * h);
    const colorMap = new Map();

    let nextColorIdx = 1;

    for (let i = 0; i < w * h; i++) {
      const pi = i * 4;
      const r = px[pi];
      const g = px[pi + 1];
      const b = px[pi + 2];
      const a = px[pi + 3];

      if (a < 64) {
        indexed[i] = 0; // transparent
        continue;
      }

      // Quantize 5-bit per channel (32 levels each)
      const qr = (r >> 3) << 3;
      const qg = (g >> 3) << 3;
      const qb = (b >> 3) << 3;
      const key = `${qr},${qg},${qb}`;

      if (colorMap.has(key)) {
        indexed[i] = colorMap.get(key);
      } else {
        if (nextColorIdx < 255) {
          colorMap.set(key, nextColorIdx);
          palette.push((qr << 16) | (qg << 8) | qb);
          indexed[i] = nextColorIdx;
          nextColorIdx++;
        } else {
          // Find closest color
          let minDist = Infinity;
          let minIdx = 1;
          for (const [k, v] of colorMap.entries()) {
            const [kr, kg, kb] = k.split(',').map(Number);
            const dist = (r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2;
            if (dist < minDist) {
              minDist = dist;
              minIdx = v;
            }
          }
          indexed[i] = minIdx;
        }
      }
    }

    // Pad palette to power of 2
    let palSize = 2;
    while (palSize < palette.length) palSize *= 2;
    while (palette.length < palSize) palette.push(0x000000);
    if (palSize > 256) palSize = 256;

    writer.addFrame(0, 0, w, h, indexed, {
      palette: palette.slice(0, palSize),
      delay,
      transparent: 0,
      disposal: 2 // Clear frame to background between frames
    });
  }

  const endOffset = writer.end();
  const finalBuf = Buffer.from(outputBuf.buffer, 0, endOffset);
  fs.writeFileSync('public/logo-besmindo-animated-transparent.gif', finalBuf);
  console.log(`Saved public/logo-besmindo-animated-transparent.gif (${(finalBuf.length / 1024).toFixed(1)} KB)`);
}

processAllFrames().catch(console.error);
