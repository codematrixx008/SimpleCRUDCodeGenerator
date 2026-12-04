import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  plugins: [react()],
  build: {
    lib: { entry: { index: fileURLToPath(new URL('./src/index.ts', import.meta.url)), 'enterprise-grid': fileURLToPath(new URL('./src/components/controls/customcomponent/BsEnterpriseDataGrid/index.ts', import.meta.url)), actions: fileURLToPath(new URL('./src/components/controls/customcomponent/BsActionToolbar/index.ts', import.meta.url)), 'navigation-core':fileURLToPath(new URL('./src/navigation/core/index.ts', import.meta.url)), 'navigation-redux':fileURLToPath(new URL('./src/navigation/adapters/redux/index.ts', import.meta.url)), navigation:fileURLToPath(new URL('./src/navigation/index.ts', import.meta.url)), 'navigation-zustand':fileURLToPath(new URL('./src/navigation/adapters/zustand/index.ts', import.meta.url)), 'navigation-routing':fileURLToPath(new URL('./src/navigation/core/routing/index.ts', import.meta.url)), forms:fileURLToPath(new URL('./src/forms/index.ts', import.meta.url)), modules:fileURLToPath(new URL('./src/modules/index.ts', import.meta.url)), 'page-framework':fileURLToPath(new URL('./src/page-framework/index.ts', import.meta.url)), 'grid-contracts':fileURLToPath(new URL('./src/grid-contracts/index.ts', import.meta.url)), 'enterprise-grid-contracts':fileURLToPath(new URL('./src/components/controls/customcomponent/BsEnterpriseDataGrid/core/types.ts', import.meta.url)), popover: fileURLToPath(new URL('./src/components/controls/customcomponent/BsAnchoredPopover/index.ts', import.meta.url)) }, name: 'MyBSControls', formats: ['es'], fileName: (_format, entry) => entry + '.js' },
    rollupOptions: {
      external: ['react','react-dom','react/jsx-runtime','lucide-react','@reduxjs/toolkit','zustand','zustand/vanilla','clsx','date-fns','@tanstack/react-table','@tanstack/react-virtual','@tanstack/react-query', /^react-icons(\/.*)?$/],
      output: { globals: { react: 'React', 'react-dom': 'ReactDOM' } }
    },
    cssCodeSplit: true,
    sourcemap: false
  }
});
