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
