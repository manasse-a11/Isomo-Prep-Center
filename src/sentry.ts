import * as Sentry from '@sentry/react';

// Configure the public browser SDK only when a project DSN is supplied.
// Keep PII collection disabled; add no replay or feedback capture by default.
const dsn = import.meta.env.VITE_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration()],
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 1.0,
    sendDefaultPii: false,
  });
}

export { Sentry };
