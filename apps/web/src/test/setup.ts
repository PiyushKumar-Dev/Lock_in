import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';

afterEach(() => {
  cleanup();
  localStorage.clear(); // a saved profile makes the app try the refresh cookie on load
});

// Pages load on first use, which can take over the default second when all test files start at once.
configure({ asyncUtilTimeout: 4000 });
