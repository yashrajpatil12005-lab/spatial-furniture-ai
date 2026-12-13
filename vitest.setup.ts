import '@testing-library/jest-dom/vitest';

import { beforeEach, afterEach, vi } from 'vitest';

function blockedFetch(): Promise<Response> {
  return Promise.reject(
    new Error(
      'Unexpected network request in general unit test. Mock fetch explicitly.'
    )
  );
}

globalThis.fetch = blockedFetch;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(blockedFetch));
});

afterEach(() => {
  vi.unstubAllGlobals();
  globalThis.fetch = blockedFetch;
});