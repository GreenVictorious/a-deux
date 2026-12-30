import './donnees/partage.ts';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource/petit-formal-script/latin-400.css';
import '@fontsource/imperial-script/latin-400.css';
import './style/base.css';
import './style/pages.css';
import './style/ecrans.css';
import './style/ordinateur.css';
import './style/parures.css';
import { App } from './App.tsx';
import './donnees/installation.ts';
import { surveillerVersion } from './donnees/version.ts';

createRoot(document.getElementById('app')!).render(<App />);
if (import.meta.env.PROD && import.meta.env.MODE !== 'demo') surveillerVersion();
