import { useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { Listing } from '../../../shared/market';
import { defaultTable, type TablePreferences } from './workspace';
import { ListingRow } from './ListingRow';
const PAGE_SIZE=50;
type Props={listings:Listing[];total:number;watched:ReadonlySet<string>;onToggle:(id:string)=>void;now:number;watchedOnly:boolean;onReset:()=>void;onBid?:(id:string)=>void;preferences?:TablePreferences;pendingBid?:{id:string;amount:number}};
export function ListingsTable({listings,total,watched,onToggle,now,watchedOnly,onReset,onBid,preferences=defaultTable,pendingBid}:Props) {
  const [view,setView]=useState<'virtual'|'pages'>('virtual');
  const [page,setPage]=useState(0);
  const scrollRef=useRef<HTMLDivElement>(null);
  const large=listings.length>PAGE_SIZE;
  const virtual=large&&view==='virtual';
  const pageCount=Math.max(1,Math.ceil(listings.length/PAGE_SIZE));
  const currentPage=Math.min(page,pageCount-1);
  const rowVirtualizer=useVirtualizer({count:listings.length,getScrollElement:()=>scrollRef.current,estimateSize:()=>preferences.density==='compact'?43:61,overscan:6,enabled:virtual,getItemKey:i=>listings[i].id});
  const items=virtual?rowVirtualizer.getVirtualItems():[];
  const top=items.length?items[0].start:0;
  const bottom=items.length?Math.max(0,rowVirtualizer.getTotalSize()-items[items.length-1].end):0;
  const visible=virtual?items.map(item=>({listing:listings[item.index],index:item.index})):
    (large?listings.slice(currentPage*PAGE_SIZE,(currentPage+1)*PAGE_SIZE):listings).map((listing,i)=>({listing,index:(large?currentPage*PAGE_SIZE:0)+i}));
  function switchView(next:'virtual'|'pages'){setView(next);setPage(0);scrollRef.current?.scrollTo({top:0});}
  function goPage(next:number){setPage(next);scrollRef.current?.scrollTo({top:0});}
  return <>
    {large&&<div className="table-controls"><p>Large dataset · {listings.length.toLocaleString()} matches</p><label>Table view <select aria-label="Table view" value={view} onChange={e=>switchView(e.target.value==='pages'?'pages':'virtual')}><option value="virtual">Virtual scrolling</option><option value="pages">Paged table</option></select></label></div>}
    <div className={'table-scroll density-'+preferences.density} ref={scrollRef} role="region" aria-label="Auction listings" tabIndex={0}>
      <table aria-label="Marketplace listings" aria-rowcount={listings.length+1}><thead><tr aria-rowindex={1}><th scope="col"><span className="sr-only">Watchlist</span></th><th scope="col">Listing</th>{preferences.columns.includes('category')&&<th scope="col">Category</th>}<th scope="col">Current bid</th>{preferences.columns.includes('bids')&&<th scope="col">Bids</th>}<th scope="col">Closes in</th></tr></thead>
        <tbody>{virtual&&top>0&&<tr aria-hidden="true" className="spacer-row"><td colSpan={4+preferences.columns.length} style={{height:top}}/></tr>}
          {visible.map(({listing,index})=><ListingRow key={listing.id} listing={listing} watched={watched.has(listing.id)} onToggle={onToggle} onBid={onBid} now={now} index={index} columns={preferences.columns} pendingAmount={pendingBid?.id===listing.id?pendingBid.amount:undefined} bidPending={Boolean(pendingBid)} measure={virtual?rowVirtualizer.measureElement:undefined}/>)}
          {virtual&&bottom>0&&<tr aria-hidden="true" className="spacer-row"><td colSpan={4+preferences.columns.length} style={{height:bottom}}/></tr>}</tbody>
      </table>
      {!listings.length&&<div className="empty"><Search size={28}/><h3>No listings found</h3><p>{watchedOnly?'Watch a listing to see it here.':'Try adjusting your filters.'}</p><button className="outline" onClick={onReset}>View all listings</button></div>}
    </div>
    <div className="table-footer table-footer-flex"><span>{virtual?'Virtualized · '+visible.length+' rows rendered':large?'Showing '+(currentPage*PAGE_SIZE+1)+'–'+Math.min((currentPage+1)*PAGE_SIZE,listings.length):'Showing '+listings.length} of {large?listings.length.toLocaleString()+' matching':total+' total'} listings</span>
      {large&&view==='pages'&&<div className="pagination"><button className="outline" aria-label="Previous page" disabled={currentPage===0} onClick={()=>goPage(currentPage-1)}><ChevronLeft size={15}/></button><span>Page {currentPage+1} of {pageCount}</span><button className="outline" aria-label="Next page" disabled={currentPage===pageCount-1} onClick={()=>goPage(currentPage+1)}><ChevronRight size={15}/></button></div>}
    </div>
  </>;
}
