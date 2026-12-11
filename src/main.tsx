import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

const root = createRoot(document.getElementById('root')!);

// App loads the Supabase client, which stops the app when its settings are missing.
// Show why on the page, rather than leaving it blank.
import('./App')
  .then(({ default: App }) => root.render(<React.StrictMode><App /></React.StrictMode>))
  .catch((error: unknown) =>
    root.render(
      <main style={{ maxWidth: '40rem', margin: '4rem auto', padding: '0 1.5rem' }}>
        <h1>The app can't start</h1>
        <p role="alert">{error instanceof Error ? error.message : String(error)}</p>
      </main>,
    ),
  );
