import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownUp, BarChart3, CircleDot, Database, Layers, Search, Star, X } from 'lucide-react';
import { categories, currency, selectListings, type Filters, type Dataset } from '../shared/market';
import type { Role } from '../shared/session';
import { useMarket } from './useMarket';
import { Metric } from './components/Metric';
import { ConnectionStatus } from './components/ConnectionStatus';
import { BidForm } from './features/market/BidForm';
import { FederatedActivity } from './features/activity/FederatedActivity';
import { ListingsTable } from './features/market/ListingsTable';

import { WorkspaceControls } from './features/market/WorkspaceControls';
import { defaultFilters as initialFilters, defaultWorkspace, parseWorkspace, storageKey } from './features/market/workspace';

function loadWorkspace() {
  try { return parseWorkspace(localStorage.getItem(storageKey)); }
  catch { return defaultWorkspace; }
}
function loadWatchlist(): Set<string> {
  try { const value: unknown = JSON.parse(localStorage.getItem('marketpulse-watchlist') ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
export function App({role='demo',onSignOut,sessionError,sessionPending}: {role?:Role|'demo';onSignOut?:()=>void;sessionError?:string;sessionPending?:boolean}) {
  const [filters,setFilters] = useState(initialFilters);
  const [workspace,setWorkspace] = useState(loadWorkspace);
  const [pendingBid,setPendingBid] = useState<{id:string;amount:number}>();
  const [watched,setWatched] = useState(loadWatchlist);
  const [paused,setPaused] = useState(false);
  const [dataset,setDataset] = useState<Dataset>('standard');
  const [bidId,setBidId]=useState<string>();
  const [now,setNow] = useState(Date.now);
  const searchRef = useRef<HTMLInputElement>(null);
  const {data,isPending,isError,refetch,connection} = useMarket(paused,dataset);
  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(workspace)); } catch { /* Storage is optional. */ } },[workspace]);
  useEffect(() => { try { localStorage.setItem('marketpulse-watchlist',JSON.stringify([...watched])); } catch { /* Storage is optional. */ } },[watched]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()),15_000); return () => clearInterval(timer); },[]);
  useEffect(() => { const keydown = (e:KeyboardEvent) => {
    const el=e.target; if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable)) return;
    if(e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); searchRef.current?.focus(); }
  }; window.addEventListener('keydown',keydown); return () => window.removeEventListener('keydown',keydown); },[]);
  const listings=useMemo(()=>selectListings(data?.listings??[],filters,watched),[data,filters,watched]);
  const bidListing=data?.listings.find(x=>x.id===bidId);
  const active=data?.listings.filter(x=>x.closesAt>now)??[];
  const total=active.reduce((sum,x)=>sum+x.price,0);
  const bidCount=data?.listings.reduce((sum,x)=>sum+x.bids,0)??0;
  const counts=categories.map(category=>({category,count:active.filter(x=>x.category===category).reduce((sum,x)=>sum+x.bids,0)}));
  const maxCount=Math.max(1,...counts.map(x=>x.count));
  const toggle = useCallback((id:string) => { setWatched(previous=> { const next=new Set(previous); if(next.has(id)) next.delete(id); else next.add(id); return next; }); },[]);
  function changeFilter<K extends keyof Filters>(key:K,value:Filters[K]) {setFilters(prev=>({...prev,[key]:value}));}
  return <div className="shell">
    <a href="#main-content" className="skip-link">Skip to main content</a>
    <aside className="sidebar"><div className="brand"><div className="logo"><Activity size={25}/></div><div>market<span>pulse</span><small>OPERATIONS CONSOLE</small></div></div>
      <nav aria-label="Workspace"><div className="nav-label">WORKSPACE</div><button className={!filters.watchedOnly?'nav active':'nav'} aria-pressed={!filters.watchedOnly} onClick={()=>{setFilters(initialFilters);}}><Layers size={18}/> Marketplace</button><button className={filters.watchedOnly?'nav active':'nav'} aria-pressed={filters.watchedOnly} onClick={()=>setFilters({...initialFilters,watchedOnly:true})}><Star size={18}/> Watchlist <span className="nav-count">{watched.size}</span></button><a className="nav" href="#activity"><Activity size={18}/> Live activity</a></nav>
      <div className="sidebar-bottom"><div className="environment"><span className="environment-icon"><Database size={17}/></span><div>Demo environment<small>Synthetic marketplace data</small></div></div><div className="version">MarketPulse v1.0.0</div></div>
    </aside>
    <main id="main-content"><header className="topbar"><span>Workspace <span className="slash">/</span> Marketplace overview</span><div className="session-controls">{onSignOut&&<><span className="session-role">{role}</span>{role==='operator'&&<a className="outline" href="/metrics" target="_blank" rel="noopener noreferrer">Metrics</a>}<button className="outline" onClick={onSignOut} disabled={sessionPending}>Sign out</button></>}<ConnectionStatus connection={connection} paused={paused} onToggle={()=>setPaused(p=>!p)}/></div></header>
      <div className="content">{sessionError&&<p role="alert">{sessionError}</p>}<div className="heading"><div><p className="eyebrow">MARKETPLACE INTELLIGENCE</p><h1>Market overview</h1><p className="subtitle">Monitor auctions, track activity, and follow listings in real time.</p></div><div className="dataset-control"><span className="demo"><CircleDot size={13}/> Simulated market</span><label>Dataset <select aria-label="Dataset" disabled={Boolean(pendingBid)} value={dataset} onChange={e=>{setBidId(undefined);setDataset(e.target.value==='large'?'large':'standard');setFilters(initialFilters);}}><option value="standard">Standard · 24</option><option value="large">Stress demo · 1,200</option></select></label></div></div>
      {isPending&&!data&&<div className="message" role="status">Connecting to the marketplace…</div>}
      {isError&&!data&&<div className="message" role="alert">Unable to load the marketplace. <button onClick={()=>void refetch()}>Try again</button></div>}
      {data&&<>
        <section className="metrics" aria-label="Marketplace metrics">
          <Metric label="Active listings" value={String(active.length)} note="Across all categories" icon={Layers}/>
          <Metric label="Current bid value" value={currency.format(total)} note="Combined active listing value" icon={BarChart3}/>
          <Metric label="Total bids" value={bidCount.toLocaleString()} note="Cumulative simulated bids" icon={Activity}/>
          <Metric label="Your watchlist" value={String(watched.size)} note="Saved on this device" icon={Star}/>
        </section>
        <div className="dashboard-grid"><section className="panel table-panel" aria-labelledby="listing-heading"><div className="panel-header"><div><h2 id="listing-heading">{filters.watchedOnly?'Your watchlist':'Active marketplace'}</h2><p>Browse and monitor live auction listings</p></div><span className="count">{listings.length} listings</span></div>
        <div className="filters"><label className="search"><Search size={17}/><input ref={searchRef} aria-label="Search listings" placeholder="Search listings…" maxLength={120} value={filters.search} onChange={e=>changeFilter('search',e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){changeFilter('search',''); e.currentTarget.blur();}}}/>{filters.search?<button aria-label="Clear search" onClick={()=>changeFilter('search','')}><X size={16}/></button>:<kbd>/</kbd>}</label><label className="select"><span className="sr-only">Filter by category</span><select value={filters.category} onChange={e=>changeFilter('category',e.target.value)}>{['All categories',...categories].map(c=><option key={c}>{c}</option>)}</select></label><label className="select sort"><ArrowDownUp size={15}/><span className="sr-only">Sort listings</span><select value={filters.sort} onChange={e=>changeFilter('sort',e.target.value as Filters['sort'])}><option value="activity">Most bids</option><option value="price">Highest price</option><option value="closing">Closing soon</option></select></label></div>
        <WorkspaceControls workspace={workspace} filters={filters} onChange={setWorkspace} onApply={view=>{setFilters(view.filters);setWorkspace(prev=>({...prev,table:view.table}));}}/>
        {bidListing&&<BidForm key={dataset+bidListing.id} listing={bidListing} dataset={dataset} onClose={()=>setBidId(undefined)} onAccepted={()=>{void refetch();}} onPending={amount=>setPendingBid(amount===undefined?undefined:{id:bidListing.id,amount})}/>}
        <ListingsTable onBid={role==='viewer'?undefined:setBidId} key={JSON.stringify([dataset,filters,workspace.table])} preferences={workspace.table} pendingBid={pendingBid} listings={listings} total={data.listings.length} watched={watched} onToggle={toggle} now={now} watchedOnly={filters.watchedOnly} onReset={()=>setFilters(initialFilters)}/></section>
        <div className="right-column"><section className="panel category-panel"><div className="panel-header"><div><h2>Bid activity</h2><p>By category</p></div><BarChart3 size={19}/></div><div className="bars">{counts.map(c=><div key={c.category}><div className="bar-label"><span>{c.category}</span><strong>{c.count}</strong></div><div className="bar-track"><div className="bar-fill" style={{width:(c.count/maxCount*100)+'%'}}/></div></div>)}</div></section>
        <FederatedActivity events={data.events} connection={connection} paused={paused}/></div></div>
      </>}
      <footer>MarketPulse · Original portfolio demonstration · No real transactions or financial data.</footer></div>
    </main></div>;
}
