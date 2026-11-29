import { chromium } from 'playwright';

export const HEADLESS_WEBGL_ARGS = [
  '--enable-unsafe-swiftshader',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows',
];

export async function launchHeadlessWebGLBrowser() {
  try {
    return await chromium.launch({ headless: true, args: HEADLESS_WEBGL_ARGS });
  } catch {
    return await chromium.launch({ channel: 'chrome', headless: true, args: HEADLESS_WEBGL_ARGS });
  }
}
