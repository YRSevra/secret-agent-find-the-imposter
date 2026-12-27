import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyTheme, getSavedTheme } from './services/theme';
import './index.css';

// Apply saved theme immediately before first paint (defaults to warm-ivory light theme)
applyTheme(getSavedTheme());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
