import react from '@vitejs/plugin-react';
import { defaultClientConditions, defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  plugins: [react()],
  resolve: {
    // Dev serves @ayoungvest/shared from its TS sources; the production build uses its dist.
    conditions:
      command === 'serve'
        ? ['development', ...defaultClientConditions]
        : [...defaultClientConditions],
  },
  server: { port: 5173, strictPort: true },
}));

export const broken = ;
