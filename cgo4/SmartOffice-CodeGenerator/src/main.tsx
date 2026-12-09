import { createRoot } from 'react-dom/client';
import WorkspaceApp from './workspace/WorkspaceApp';
import './styles/app.css';

const root = document.getElementById('root')!;

function updateDesignerScale() {
  root.style.setProperty('--designer-scale', String(window.innerWidth / 1365));
}

try {
  document.documentElement.dataset.theme = localStorage.getItem('mini-ui-theme') === 'dark' ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}

updateDesignerScale();
window.addEventListener('resize', updateDesignerScale);
createRoot(root).render(<WorkspaceApp />);
