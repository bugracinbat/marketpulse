import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, ArrowDownUp, ArrowUpRight, BarChart3, CircleDot, Clock, Database, Layers, Pause, Play, Search, Star, X } from 'lucide-react';
import { categories, currency, selectListings, type Filters, type Listing } from '../shared/market';
import { useMarket } from './useMarket';

const initialFilters: Filters = {search:'', category:'All categories', watchedOnly:false, sort:'activity'};
function loadWatchlist(): Set<string> {
  try { const value: unknown = JSON.parse(localStorage.getItem('marketpulse-watchlist') ?? '[]');
    return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  } catch { return new Set(); }
}
function timeLeft(closesAt: number, now: number) {
  const minutes = Math.max(0, Math.ceil((closesAt - now)/60_000));
  return minutes === 0 ? 'Closed' : minutes < 60 ? minutes + 'm' : Math.floor(minutes/60) + 'h ' + minutes%60 + 'm';
}
function ItemIcon({category}: {category: string}) {
  const icons = {'Electronics': 'EL', 'Equipment':'EQ', 'Collectibles':'CO', 'Home & design':'HD'};
  return <span className={'item-icon ' + category.split(' ')[0].toLowerCase()} aria-hidden="true">{icons[category as keyof typeof icons]}</span>;
}
function Metric({label, value, note, icon: Icon}: {label:string; value:string; note:string; icon:typeof Activity}) {
  return <article className="metric"><div className="metric-top"><span>{label}</span><Icon size={17} aria-hidden="true"/></div><strong>{value}</strong><small>{note}</small></article>;
}
function ListingRow({listing, watched, onToggle, now}: {listing:Listing; watched:boolean; onToggle:()=>void; now:number}) {
  return <tr><td><button type="button" className={'star '+(watched?'selected':'')} aria-label={(watched?'Remove ':'Watch ')+listing.title} aria-pressed={watched} onClick={onToggle}><Star size={18} fill={watched?'currentColor':'none'}/></button></td>
    <td><div className="listing"><ItemIcon category={listing.category}/><div><strong>{listing.title}</strong><small>{listing.id} · {listing.seller}</small></div></div></td>
    <td><span className="category">{listing.category}</span></td><td className="money">{currency.format(listing.price)}{listing.change>0&&<small className="positive">+{currency.format(listing.change)}</small>}</td>
    <td className="number">{listing.bids}</td><td><span className="closing"><Clock size={14}/>{timeLeft(listing.closesAt,now)}</span></td></tr>;
}
export function App() {
  const [filters,setFilters] = useState(initialFilters);
  const [watched,setWatched] = useState(loadWatchlist);
  const [paused,setPaused] = useState(false);
  const [now,setNow] = useState(Date.now);
  const searchRef = useRef<HTMLInputElement>(null);
  const {data,isPending,isError,refetch,connection} = useMarket(paused);
  useEffect(() => { try { localStorage.setItem('marketpulse-watchlist',JSON.stringify([...watched])); } catch { /* Storage is optional. */ } },[watched]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()),15_000); return () => clearInterval(timer); },[]);
  useEffect(() => { const keydown = (e:KeyboardEvent) => {
    const el=e.target; if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement || (el instanceof HTMLElement && el.isContentEditable)) return;
    if(e.key==='/' && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); searchRef.current?.focus(); }
  }; window.addEventListener('keydown',keydown); return () => window.removeEventListener('keydown',keydown); },[]);
  const listings=useMemo(()=>selectListings(data?.listings??[],filters,watched),[data,filters,watched]);
  const active=data?.listings.filter(x=>x.closesAt>now)??[];
  const total=active.reduce((sum,x)=>sum+x.price,0);
  const bidCount=data?.listings.reduce((sum,x)=>sum+x.bids,0)??0;
  const counts=categories.map(category=>({category,count:active.filter(x=>x.category===category).reduce((sum,x)=>sum+x.bids,0)}));
  const maxCount=Math.max(1,...counts.map(x=>x.count));
  function toggle(id:string) { setWatched(previous=> { const next=new Set(previous); if(next.has(id)) next.delete(id); else next.add(id); return next; }); }
  function changeFilter<K extends keyof Filters>(key:K,value:Filters[K]) {setFilters(prev=>({...prev,[key]:value}));}
  return <div className="shell">
    <a href="#main-content" className="skip-link">Skip to main content</a>
    <aside className="sidebar"><div className="brand"><div className="logo"><Activity size={25}/></div><div>market<span>pulse</span><small>OPERATIONS CONSOLE</small></div></div>
      <nav aria-label="Workspace"><div className="nav-label">WORKSPACE</div><button className={!filters.watchedOnly?'nav active':'nav'} onClick={()=>{setFilters(initialFilters);}}><Layers size={18}/> Marketplace</button><button className={filters.watchedOnly?'nav active':'nav'} onClick={()=>setFilters({...initialFilters,watchedOnly:true})}><Star size={18}/> Watchlist <span className="nav-count">{watched.size}</span></button><a className="nav" href="#activity"><Activity size={18}/> Live activity</a></nav>
      <div className="sidebar-bottom"><div className="environment"><span className="environment-icon"><Database size={17}/></span><div>Demo environment<small>Synthetic marketplace data</small></div></div><div className="version">MarketPulse v0.1</div></div>
    </aside>
    <main id="main-content"><header className="topbar"><span>Workspace <span className="slash">/</span> Marketplace overview</span><div className="top-actions"><span className={'connection '+connection} role="status"><span className="status-dot"/>{connection==='live'?'Live connection':connection==='paused'?'Updates paused':connection==='reconnecting'?'Reconnecting':'Connecting'}</span><button className="outline" onClick={()=>setPaused(p=>!p)}>{paused?<Play size={15}/>:<Pause size={15}/>} {paused?'Resume':'Pause'}</button></div></header>
      <div className="content"><div className="heading"><div><p className="eyebrow">MARKETPLACE INTELLIGENCE</p><h1>Market overview</h1><p className="subtitle">Monitor auctions, track activity, and follow listings in real time.</p></div><span className="demo"><CircleDot size={13}/> Simulated market</span></div>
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
        <div className="filters"><label className="search"><Search size={17}/><input ref={searchRef} aria-label="Search listings" placeholder="Search listings…" value={filters.search} onChange={e=>changeFilter('search',e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){changeFilter('search',''); e.currentTarget.blur();}}}/>{filters.search?<button aria-label="Clear search" onClick={()=>changeFilter('search','')}><X size={16}/></button>:<kbd>/</kbd>}</label><label className="select"><span className="sr-only">Filter by category</span><select value={filters.category} onChange={e=>changeFilter('category',e.target.value)}>{['All categories',...categories].map(c=><option key={c}>{c}</option>)}</select></label><label className="select sort"><ArrowDownUp size={15}/><span className="sr-only">Sort listings</span><select value={filters.sort} onChange={e=>changeFilter('sort',e.target.value as Filters['sort'])}><option value="activity">Most bids</option><option value="price">Highest price</option><option value="closing">Closing soon</option></select></label></div>
        <div className="table-scroll"><table><thead><tr><th scope="col"><span className="sr-only">Watchlist</span></th><th scope="col">Listing</th><th scope="col">Category</th><th scope="col">Current bid</th><th scope="col">Bids</th><th scope="col">Closes in</th></tr></thead><tbody>{listings.map(listing=><ListingRow key={listing.id} listing={listing} watched={watched.has(listing.id)} onToggle={()=>toggle(listing.id)} now={now}/>)}</tbody></table>{!listings.length&&<div className="empty"><Search size={28}/><h3>No listings found</h3><p>{filters.watchedOnly?'Watch a listing to see it here.':'Try adjusting your filters.'}</p><button className="outline" onClick={()=>setFilters(initialFilters)}>View all listings</button></div>}</div>
        <div className="table-footer">Showing {listings.length} of {data.listings.length} total listings</div></section>
        <div className="right-column"><section className="panel category-panel"><div className="panel-header"><div><h2>Bid activity</h2><p>By category</p></div><BarChart3 size={19}/></div><div className="bars">{counts.map(c=><div key={c.category}><div className="bar-label"><span>{c.category}</span><strong>{c.count}</strong></div><div className="bar-track"><div className="bar-fill" style={{width:(c.count/maxCount*100)+'%'}}/></div></div>)}</div></section>
        <section className="panel activity-panel" id="activity"><div className="panel-header"><div><h2>Live activity</h2><p>Latest simulated bids</p></div><span className={'activity-indicator '+connection}><span className="status-dot"/> {paused?'Paused':'Stream'}</span></div><div className="events">{data.events.length===0?<p className="event-empty">Waiting for the next bid…</p>:data.events.slice(0,8).map(event=><article className="event" key={event.id}><span className="event-icon"><ArrowUpRight size={16}/></span><div><strong>{event.title}</strong><small>Bid updated · {new Date(event.at).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</small></div><span className="event-amount">{currency.format(event.amount)}</span></article>)}</div></section></div></div>
      </>}
      <footer>MarketPulse · Original portfolio demonstration · No real transactions or financial data.</footer></div>
    </main></div>;
}
