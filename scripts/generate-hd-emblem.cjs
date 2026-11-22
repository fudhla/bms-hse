const fs = require('fs');
const UPNG = require('upng-js');
const { GifReader } = require('omggif');

async function generateHDEmblem() {
  console.log('Generating Ultra-HD 3D Emblem APNG (without baked-in raster text)...');
  const inputBuf = fs.readFileSync('public/logo-besmindo-animated.BACKUP.gif');
  const reader = new GifReader(inputBuf);
  const origW = reader.width;
  const origH = reader.height;
  const numFrames = reader.numFrames();

  // Crop: Keep full width origW = 306, crop height to 192 (above the raster text)
  const cropH = 192;
  console.log(`Original: ${origW}x${origH}, Cropped Emblem: ${origW}x${cropH}, Frames: ${numFrames}`);

  const canvas = new Uint8ClampedArray(origW * origH * 4);
  const croppedFrames = [];
  const delays = [];

  for (let f = 0; f < numFrames; f++) {
    reader.decodeAndBlitFrameRGBA(f, canvas);
    const delayMs = (reader.frameInfo(f).delay || 10) * 10;
    delays.push(delayMs);

    // BFS Flood Fill from edges to detect outside background
    const visited = new Uint8Array(origW * origH);
    const queue = [];

    // Outer border pixels
    for (let x = 0; x < origW; x++) {
      queue.push(x, 0);
      queue.push(x, origH - 1);
    }
    for (let y = 0; y < origH; y++) {
      queue.push(0, y);
      queue.push(origW - 1, y);
    }

    function isBg(x, y) {
      const idx = (y * origW + x) * 4;
      const r = canvas[idx], g = canvas[idx+1], b = canvas[idx+2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      return lum >= 165;
    }

    let head = 0;
    while (head < queue.length) {
      const x = queue[head++];
      const y = queue[head++];
      const pos = y * origW + x;
      if (visited[pos]) continue;
      visited[pos] = 1;

      if (!isBg(x, y)) continue;

      if (x > 0 && !visited[pos - 1] && isBg(x - 1, y)) queue.push(x - 1, y);
      if (x < origW - 1 && !visited[pos + 1] && isBg(x + 1, y)) queue.push(x + 1, y);
      if (y > 0 && !visited[pos - origW] && isBg(x, y - 1)) queue.push(x, y - 1);
      if (y < origH - 1 && !visited[pos + origW] && isBg(x, y + 1)) queue.push(x, y + 1);
    }

    // Now copy only the cropped emblem area (y: 0 to cropH) into a new buffer
    const croppedBuffer = new Uint8Array(origW * cropH * 4);

    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < origW; x++) {
        const origIdx = (y * origW + x) * 4;
        const cropIdx = (y * origW + x) * 4;
        const pos = y * origW + x;

        if (visited[pos]) {
          // Transparent
          croppedBuffer[cropIdx + 3] = 0;
        } else {
          croppedBuffer[cropIdx] = canvas[origIdx];
          croppedBuffer[cropIdx + 1] = canvas[origIdx + 1];
          croppedBuffer[cropIdx + 2] = canvas[origIdx + 2];
          croppedBuffer[cropIdx + 3] = canvas[origIdx + 3];

          // Soft edge feathering / antialiasing for boundary pixels
          let hasTransparentNeighbor = false;
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < origW && ny >= 0 && ny < origH && visited[ny * origW + nx]) {
              hasTransparentNeighbor = true;
              break;
            }
          }
          if (hasTransparentNeighbor) {
            const lum = 0.299 * canvas[origIdx] + 0.587 * canvas[origIdx + 1] + 0.114 * canvas[origIdx + 2];
            if (lum > 140) {
              const alphaFactor = Math.max(0, Math.min(1, (165 - lum) / 25));
              croppedBuffer[cropIdx + 3] = Math.round(alphaFactor * 255);
            }
          }
        }
      }
    }

    croppedFrames.push(croppedBuffer.buffer);
    if (f % 15 === 0 || f === numFrames - 1) {
      console.log(`Processed frame ${f + 1}/${numFrames}`);
    }
  }

  console.log('Encoding optimized APNG (256 colors with 8-bit alpha)...');
  const apngBuf = Buffer.from(UPNG.encode(croppedFrames, origW, cropH, 256, delays));

  const targetPath = 'public/besmindo-3d-animated.png';
  fs.writeFileSync(targetPath, apngBuf);
  console.log(`Saved ${targetPath} (${(apngBuf.length / 1024).toFixed(1)} KB)`);

  // Also save a fallback copy
  fs.writeFileSync('public/logo-besmindo-animated.png', apngBuf);
}

generateHDEmblem().catch(console.error);
