import './donnees/partage.ts';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/instrument-sans/index.css';
import '@fontsource-variable/playwrite-fr-moderne/index.css';
import './style/base.css';
import './style/pages.css';
import './style/ecrans.css';
import './style/ordinateur.css';
import { App } from './App.tsx';
import './donnees/installation.ts';
import { surveillerVersion } from './donnees/version.ts';

createRoot(document.getElementById('app')!).render(<App />);
if (import.meta.env.PROD && import.meta.env.MODE !== 'demo') surveillerVersion();
