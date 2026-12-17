import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { acceptSnapshot, applyBidPatch, isBidPatch, isSnapshot, type Snapshot, type Dataset } from '../shared/market';
export type Connection = 'connecting' | 'live' | 'reconnecting' | 'paused';
export function useMarket(paused: boolean, dataset: Dataset) {
  const client = useQueryClient();
  const query = useQuery({queryKey:['market',dataset], queryFn:async ({signal}) => {
    const response = await fetch('/api/snapshot?dataset='+dataset, {signal});
    if(response.status===401)void client.invalidateQueries({queryKey:['session']});
    if (!response.ok) throw new Error('Marketplace unavailable');
    const value: unknown = await response.json();
    if (!isSnapshot(value)) throw new Error('Invalid marketplace response');
    return acceptSnapshot(client.getQueryData<Snapshot>(['market',dataset]), value);
  }});
  const [connection,setConnection] = useState<Connection>('connecting');
  const ready = Boolean(query.data);
  useEffect(() => {
    if (!ready || paused) return;
    const key = ['market',dataset];
    let stream: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function disconnect() { stream?.close(); stream = undefined; clearTimeout(retry); }
    function resync() {
      disconnect();
      setConnection('reconnecting');
      retry = setTimeout(connect,1000);
    }
    function connect() {
      disconnect();
      if (!navigator.onLine) { setConnection('reconnecting'); return; }
      setConnection('connecting');
      stream = new EventSource('/api/events?dataset='+dataset);
      stream.onopen = () => setConnection('live');
      stream.onerror = () => setConnection('reconnecting');
      stream.onmessage = event => {
        try {
          const value: unknown = JSON.parse(event.data);
          if (isSnapshot(value)) {
            client.setQueryData<Snapshot>(key, previous => acceptSnapshot(previous, value));
            return;
          }
          const previous = client.getQueryData<Snapshot>(key);
          if (!previous || !isBidPatch(value)) { resync(); return; }
          const next = applyBidPatch(previous,value);
          if (!next) { resync(); return; }
          client.setQueryData(key,next);
        } catch { resync(); }
      };
    }
    function offline() { disconnect(); setConnection('reconnecting'); }
    window.addEventListener('offline', offline);
    window.addEventListener('online', connect);
    connect();
    return () => { disconnect(); window.removeEventListener('offline', offline); window.removeEventListener('online', connect); };
  }, [client, paused, ready, dataset]);
  return {...query, connection:paused ? 'paused' as const : ready ? connection : 'connecting' as const};
}
