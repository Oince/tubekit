const { spawn } = require('node:child_process');
const { dirname, join } = require('node:path');

let silenced = null;

function silenceWindowsWebkit() {
  const { webkit } = require('@playwright/test');
  return new Promise((resolve, reject) => {
    const muter = spawn('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', join(__dirname, 'mute-windows.ps1'),
      '-ParentId', String(process.pid),
      '-BrowserFolder', dirname(webkit.executablePath()),
    ], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let errors = '';
    muter.stderr.on('data', chunk => { errors += chunk; });
    muter.once('error', reject);
    muter.once('exit', () => reject(new Error(`Device setup: the browser could not be muted\n${errors}`)));
    muter.stdout.once('data', () => {
      muter.unref();
      muter.stdout.unref();
      muter.stderr.unref();
      resolve();
    });
  });
}

exports.default = async ({ page }) => {
  if (process.platform === 'win32') await (silenced ??= silenceWindowsWebkit());
  await page.addInitScript(() => {
    const muted = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted');
    Object.defineProperty(HTMLMediaElement.prototype, 'muted', {
      configurable: true,
      enumerable: muted.enumerable,
      get() {
        return muted.get.call(this);
      },
      set() {
        muted.set.call(this, true);
      },
    });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      muted.set.call(this, true);
      return play.apply(this, args);
    };
    for (const type of ['loadstart', 'play', 'playing']) {
      document.addEventListener(type, (event) => {
        if (event.target instanceof HTMLMediaElement) muted.set.call(event.target, true);
      }, true);
    }
  });
};
