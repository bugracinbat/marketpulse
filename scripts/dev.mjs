import { spawn } from 'node:child_process';
const children = [
  spawn(process.execPath, ['--watch', 'server/index.ts'], {stdio:'inherit'}),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js'], {stdio:'inherit'}),
];
let stopped = false;
function stop(code = 0) { if (stopped) return; stopped = true; children.forEach(child => child.kill()); process.exitCode = code; }
children.forEach(child => child.on('exit', code => stop(code ?? 0)));
process.on('SIGINT', () => stop()); process.on('SIGTERM', () => stop());
