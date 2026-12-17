import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { acceptSnapshot, isSnapshot, type Snapshot } from '../shared/market';
export type Connection = 'connecting' | 'live' | 'reconnecting' | 'paused';
const key = ['market'] as const;
export function useMarket(paused: boolean) {
  const client = useQueryClient();
  const query = useQuery({queryKey:key, queryFn:async ({signal}) => {
    const response = await fetch('/api/snapshot', {signal});
    if (!response.ok) throw new Error('Marketplace unavailable');
    const value: unknown = await response.json();
    if (!isSnapshot(value)) throw new Error('Invalid marketplace response');
    return acceptSnapshot(client.getQueryData<Snapshot>(key), value);
  }});
  const [connection,setConnection] = useState<Connection>('connecting');
  const ready = Boolean(query.data);
  useEffect(() => {
    if (!ready || paused) return;
    let stream: EventSource | undefined;
    function disconnect() { stream?.close(); stream = undefined; }
    function connect() {
      disconnect();
      if (!navigator.onLine) { setConnection('reconnecting'); return; }
      setConnection('connecting');
      stream = new EventSource('/api/events');
      stream.onopen = () => setConnection('live');
      stream.onerror = () => setConnection('reconnecting');
      stream.onmessage = event => {
        try {
          const value: unknown = JSON.parse(event.data);
          if (isSnapshot(value)) client.setQueryData<Snapshot>(key, previous => acceptSnapshot(previous, value));
        } catch { /* Ignore malformed events; the next full snapshot resynchronizes. */ }
      };
    }
    function offline() { disconnect(); setConnection('reconnecting'); }
    window.addEventListener('offline', offline);
    window.addEventListener('online', connect);
    connect();
    return () => { disconnect(); window.removeEventListener('offline', offline); window.removeEventListener('online', connect); };
  }, [client, paused, ready]);
  return {...query, connection:paused ? 'paused' as const : connection};
}
