import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { fileURLToPath } from 'node:url';
import { shared } from '../../federation.shared.ts';
export default defineConfig({
  root:fileURLToPath(new URL('.',import.meta.url)),
  base:'/remotes/activity/',
  plugins:[federation({name:'marketpulse_activity',filename:'remoteEntry.js',exposes:{'./Panel':'./src/Panel.tsx'},shared,dts:false}),react()],
  build:{target:'esnext',outDir:fileURLToPath(new URL('../../dist-activity',import.meta.url)),emptyOutDir:true},
});
