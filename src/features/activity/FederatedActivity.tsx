import { Component, lazy, Suspense, type ReactNode } from 'react';
import { activityContractVersion, type ActivityProps } from '../../../shared/activity-contract';
import { currency } from '../../../shared/market';
async function loadActivity(){
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const remote=await Promise.race([import('activity/Panel'),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Activity module timed out')),8000);})]);
    if(remote.contractVersion!==activityContractVersion)throw new Error('Activity contract mismatch');
    return {default:remote.default};
  }finally{clearTimeout(timer);}
}
const Activity=lazy(loadActivity);
function LocalActivity({events,paused,connection}:ActivityProps){
  return <section className="panel activity-panel" id="activity" data-module="local-fallback"><div className="panel-header"><div><h2>Live activity</h2><p>Activity module unavailable · showing local feed</p></div><span className={'activity-indicator '+connection}>{paused?'Paused':'Stream'}</span></div><div className="events">{events.length===0?<p className="event-empty">Waiting for the next bid…</p>:events.slice(0,8).map(event=><article className="event" key={event.id}><div><strong>{event.title}</strong><small>Simulated bid</small></div><span className="event-amount">{currency.format(event.amount)}</span></article>)}</div></section>;
}
class ActivityBoundary extends Component<{children:ReactNode;fallback:ReactNode},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){return this.state.failed?this.props.fallback:this.props.children;}
}
export function FederatedActivity(props:ActivityProps){
  return <ActivityBoundary fallback={<LocalActivity {...props}/>}><Suspense fallback={<section className="panel activity-panel" id="activity"><div className="panel-header"><div><h2>Live activity</h2><p>Loading activity module…</p></div></div></section>}><Activity {...props}/></Suspense></ActivityBoundary>;
}
