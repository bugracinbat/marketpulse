import { Pause, Play } from 'lucide-react';
import type { Connection } from '../useMarket';
export function ConnectionStatus({ connection, paused, onToggle }: {connection:Connection;paused:boolean;onToggle:()=>void}) {
  return <div className="top-actions"><span className={'connection '+connection} role="status"><span className="status-dot"/>{connection==='live'?'Live connection':connection==='paused'?'Updates paused':connection==='reconnecting'?'Reconnecting':'Connecting'}</span><button className="outline" onClick={onToggle}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'Resume':'Pause'}</button></div>;
}
