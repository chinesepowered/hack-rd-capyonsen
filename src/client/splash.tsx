import './styles/app.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { InlineView } from './InlineView';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <InlineView />
    </StrictMode>
  );
}
