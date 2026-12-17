import { memo } from 'react';
import { Clock, Star } from 'lucide-react';
import type { OptionalColumn } from './workspace';
import { currency, type Listing } from '../../../shared/market';
export function timeLeft(closesAt:number,now:number) {
  const minutes=Math.max(0,Math.ceil((closesAt-now)/60_000));
  return minutes===0?'Closed':minutes<60?minutes+'m':Math.floor(minutes/60)+'h '+minutes%60+'m';
}
function ItemIcon({category}: {category:Listing['category']}) {
  const icons={'Electronics':'EL','Equipment':'EQ','Collectibles':'CO','Home & design':'HD'};
  return <span className={'item-icon '+category.split(' ')[0].toLowerCase()} aria-hidden="true">{icons[category]}</span>;
}
export const ListingRow=memo(function ListingRow({listing,watched,onToggle,now,index,measure,onBid,columns,pendingAmount,bidPending}: {listing:Listing;watched:boolean;onToggle:(id:string)=>void;now:number;index:number;onBid?:(id:string)=>void;measure?:(node:HTMLTableRowElement|null)=>void;columns:readonly OptionalColumn[];pendingAmount?:number;bidPending?:boolean}) {
  return <tr ref={measure} data-index={index} aria-rowindex={index+2}><td><button type="button" className={'star '+(watched?'selected':'')} aria-label={(watched?'Remove ':'Watch ')+listing.title} aria-pressed={watched} onClick={()=>onToggle(listing.id)}><Star size={18} fill={watched?'currentColor':'none'}/></button></td>
    <td><div className="listing"><ItemIcon category={listing.category}/><div><strong>{listing.title}</strong><small>{listing.id} · {listing.seller}</small></div></div></td>
    {columns.includes('category')&&<td><span className="category">{listing.category}</span></td>}<td className="money">{currency.format(listing.price)}{listing.change>0&&<small className="positive">+{currency.format(listing.change)}</small>}{pendingAmount!==undefined&&<small className="pending-bid">Pending {currency.format(pendingAmount)}</small>}</td>
    {columns.includes('bids')&&<td className="number">{listing.bids}</td>}<td><span className="closing"><Clock size={14}/>{timeLeft(listing.closesAt,now)}</span>{onBid&&<button type="button" className="outline bid-button" disabled={listing.closesAt<=now||bidPending} aria-label={"Bid on "+listing.title} onClick={()=>onBid(listing.id)}>Bid</button>}</td></tr>;
});
