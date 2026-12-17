import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionGate } from './features/auth/SessionGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles.css';
const client = new QueryClient({defaultOptions:{queries:{retry:2, refetchOnWindowFocus:false, staleTime:Infinity}}});
createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><QueryClientProvider client={client}><SessionGate /></QueryClientProvider></ErrorBoundary></StrictMode>);
