import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/app.css';

const root = document.getElementById('root')!;

try {
  document.documentElement.dataset.theme = localStorage.getItem('smartoffice-cg-v2-theme') === 'dark' ? 'dark' : 'light';
} catch {
  document.documentElement.dataset.theme = 'light';
}

createRoot(root).render(<App />);
