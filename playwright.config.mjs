import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const DEVICE_DIR = resolve(import.meta.dirname, '.playwright');

const PROJECTS = [
  { name: 'desktop-chrome', file: 'desktop-chrome.json' },
  { name: 'desktop-safari', file: 'desktop-safari.json' },
  { name: 'ipad-landscape', file: 'ipad-landscape.json' },
  { name: 'ipad-portrait', file: 'ipad-portrait.json' },
  { name: 'iphone', file: 'iphone.json' },
];

function project({ name, file }) {
  const { browser } = JSON.parse(readFileSync(resolve(DEVICE_DIR, file), 'utf8'));
  return {
    name,
    grep: new RegExp(`@${name}(?![\\w-])`),
    use: {
      screenshot: 'only-on-failure',
      browserName: browser.browserName,
      ...browser.contextOptions,
      launchOptions: browser.launchOptions,
    },
    metadata: {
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
