import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import type { TextItemLite } from '../lib/pdf/types';
import { fakePdf } from './fake-pdf';

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
  try {
    localStorage.clear();
  } catch {
    /* storage unavailable */
  }
});

// jsdom has no <dialog> methods
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.show = function show(this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

// pdf.js does not run in jsdom: every test gets a three-page fake PDF unless it replaces openPdf
vi.mock('../lib/pdf/open-pdf', () => {
  const page = (str: string): TextItemLite[] => [{ str, x: 0, y: 100, width: 50, height: 10 }];
  return {
    openPdf: vi.fn(async () => fakePdf([page('Điều 1'), page('giết người'), page('giết')])),
  };
});
