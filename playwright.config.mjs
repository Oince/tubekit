import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const ROOT = import.meta.dirname;
const DEVICE_DIR = resolve(ROOT, '.playwright');

const PROJECTS = [
  { name: 'windows-chrome', file: 'windows-chrome.json', scrollbar: 'space' },
  { name: 'macbook-safari', file: 'macbook-safari.json', scrollbar: 'overlay' },
  { name: 'ipad-landscape', file: 'ipad-landscape.json', scrollbar: 'overlay' },
  { name: 'ipad-portrait', file: 'ipad-portrait.json', scrollbar: 'overlay' },
  { name: 'iphone', file: 'iphone.json', scrollbar: 'overlay' },
];

function launchOptions(options) {
  if (!options?.executablePath) return options;
  const { executablePath, ...rest } = options;
  if (process.platform !== 'darwin') return { ...rest, channel: 'chrome' };
  return { ...rest, executablePath: resolve(ROOT, executablePath) };
}

function project({ name, file, scrollbar }) {
  const { browser } = JSON.parse(readFileSync(resolve(DEVICE_DIR, file), 'utf8'));
  return {
    name,
    grep: new RegExp(`@${name}(?![\\w-])`),
    use: {
      screenshot: 'only-on-failure',
      browserName: browser.browserName,
      ...browser.contextOptions,
      launchOptions: launchOptions(browser.launchOptions),
    },
    metadata: {
      scrollbar,
      contextOptions: browser.contextOptions,
      initPage: (browser.initPage || []).map(script => resolve(DEVICE_DIR, script)),
    },
  };
}

export default defineConfig({
  testDir: 'e2e',
  testMatch: '*.spec.js',
  outputDir: 'test-results/artifacts',
  reporter: [['list'], ['html', { open: 'never' }]],
  retries: 0,
  workers: 2,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  projects: PROJECTS.map(project),
});
