import { useState } from 'react';
import type { ActivityProps } from '../../../shared/activity-contract';
import { activityContractVersion } from '../../../shared/activity-contract';
import { currency } from '../../../shared/market';
export const contractVersion=activityContractVersion;
export default function ActivityPanel({events,connection,paused}:ActivityProps){
  const [expanded,setExpanded]=useState(false);
  const shown=events.slice(0,expanded?20:8);
  return <section className="panel activity-panel" id="activity" data-module="federated-activity" aria-labelledby="activity-title">
    <div className="panel-header"><div><h2 id="activity-title">Live activity</h2><p>Latest simulated bids</p></div><span className={'activity-indicator '+connection}><span className="status-dot"/> {paused?'Paused':'Stream'}</span></div>
    <div className="events">{shown.length===0?<p className="event-empty">Waiting for the next bid…</p>:shown.map(event=><article className="event" key={event.id}><span className="event-icon" aria-hidden="true">↗</span><div><strong>{event.title}</strong><small>Bid updated · {new Date(event.at).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</small></div><span className="event-amount">{currency.format(event.amount)}</span></article>)}</div>
    {events.length>8&&<div className="activity-controls"><button type="button" className="outline" aria-expanded={expanded} onClick={()=>setExpanded(value=>!value)}>{expanded?'Show fewer bids':'Show all recent bids'}</button></div>}
  </section>;
}
