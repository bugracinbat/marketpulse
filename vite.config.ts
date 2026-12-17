import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { federation } from '@module-federation/vite';
import { shared } from './federation.shared.ts';
export default defineConfig({
  plugins:[federation({name:'marketpulse_host',remotes:{activity:{type:'module',name:'marketpulse_activity',entry:process.env.VITE_ACTIVITY_REMOTE_URL??'/remotes/activity/remoteEntry.js'}},shared,dts:false}),react()],
  build:{target:'esnext'},
  server:{host:'127.0.0.1',strictPort:true,proxy:{'/api':'http://127.0.0.1:4174','/health':'http://127.0.0.1:4174','/metrics':'http://127.0.0.1:4174','/remotes/activity':'http://127.0.0.1:4174'}}
});
