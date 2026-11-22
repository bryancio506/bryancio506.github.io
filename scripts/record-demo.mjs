// Records the LLM Topography demo loop for LinkedIn and the Selected works card.
//
//   npm run dev                        # or serve ./out after `npm run build`
//   npm run record-demo                # BASE_URL=http://localhost:3000 by default
//
// The page runs on a virtual clock (window.__clock): each frame is advanced by exactly
// 1/FPS s and screenshotted, so the video is smooth and loops exactly on any machine.
// Chromium's own screen recorder is not used: it captures a black canvas when WebGL runs on the GPU.
// Needs the full Chromium build once: npx playwright install chromium --no-shell
// Output: public/projects/llm-topography.mp4 (1080x1080, H.264, faststart) + poster JPG.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const SIZE = 1080;
const FPS = 25;
const LOOP_MS = 16000; // 4 routes x 4 s, matches DEMO_STEP_MS in LLMTopographyPlanner
const TMP = './.video-tmp';
const OUT = 'public/projects/llm-topography.mp4';
const POSTER = 'public/projects/llm-topography-poster.jpg';

rmSync(TMP, { recursive: true, force: true });
mkdirSync(TMP, { recursive: true });

// GPU by default; SWIFTSHADER=1 for machines without one (slower, same output).
const gpuArgs = process.env.SWIFTSHADER === '1'
  ? ['--use-gl=angle', '--use-angle=swiftshader']
  : ['--enable-gpu', '--use-angle=gl-egl'];
const browser = await chromium.launch({ channel: 'chromium', args: [...gpuArgs, '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
await page.addInitScript(() => { window.__clock = 0; });
await page.goto(`${BASE_URL}/llm-topography/?demo=true`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__demoReady);
await page.waitForTimeout(800); // fonts + shader compilation, with the clock still at 0

const frames = (LOOP_MS / 1000) * FPS;
const nextFrame = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
for (let f = 0; f < frames; f++) {
  await page.evaluate((t) => { window.__clock = t; }, (f * 1000) / FPS);
  await nextFrame(); // React commits the route change, Three.js draws the frame
  await page.screenshot({ path: `${TMP}/${String(f).padStart(4, '0')}.png` });
  if (f % FPS === 0) process.stdout.write(`\r${f}/${frames} frames`);
}
await browser.close();

const ff = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
ff('-framerate', String(FPS), '-i', `${TMP}/%04d.png`,
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '22', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT);
ff('-i', `${TMP}/0060.png`, '-q:v', '3', POSTER);
rmSync(TMP, { recursive: true, force: true });
console.log(`\nWrote ${OUT} and ${POSTER}`);
