import '@fontsource-variable/heebo';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { StoreProvider } from './store';

createRoot(document.getElementById('root')!).render(
  <StoreProvider>
    <App />
  </StoreProvider>,
);

// [diag] temporary: trace input events
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'click', 'touchcancel']) {
  document.addEventListener(
    type,
    (e) => {
      const t = e.target as HTMLElement | null;
      const stage = document.querySelector('.stage') as HTMLElement | null;
      console.log(`[diag] ${type} ${t?.tagName}#${t?.id || ''}.${String(t?.className || '').slice(0, 30)} inert=${stage?.inert} prevented=${e.defaultPrevented} vis=${document.visibilityState}`);
    },
    true,
  );
}
