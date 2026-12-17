import { useQueryClient } from '@tanstack/react-query';
import { useState, useRef } from 'react';
import { currency, type Dataset, type Listing } from '../../../shared/market';
export function BidForm({listing,dataset,onClose,onAccepted}:{listing:Listing;dataset:Dataset;onClose:()=>void;onAccepted:()=>void}){
  const client=useQueryClient();
  const [amount,setAmount]=useState(String(listing.price+5));
  const [status,setStatus]=useState('');
  const [pending,setPending]=useState(false);
  const request=useRef<{amount:number;id:string}|null>(null);
  async function submit(){
    const value=Number(amount);
    if(!Number.isSafeInteger(value)||value<1||value>1_000_000){setStatus('Enter a whole-dollar bid between $1 and $1,000,000.');return;}
    if(request.current?.amount!==value)request.current={amount:value,id:crypto.randomUUID()};
    setPending(true);setStatus('');
    try{
      const response=await fetch('/api/bids?dataset='+dataset,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({listingId:listing.id,amount:value,requestId:request.current.id})});
      if(response.status===401)void client.invalidateQueries({queryKey:['session']});
      const body=await response.json();
      if(!response.ok){setStatus(body.error??'Unable to place bid.');return;}
      setStatus('Simulated bid accepted: '+currency.format(value)+'.');
      onAccepted();
    }catch{setStatus('Connection interrupted. Retry the same amount to safely check your bid.');}
    finally{setPending(false);}
  }
  return <form className="bid-form" aria-label="Simulated bid" onSubmit={e=>{e.preventDefault();void submit();}}>
    <div><strong>{listing.title}</strong><p>Current bid: {currency.format(listing.price)} · No real money</p></div>
    <label>Bid amount ($)<input type="number" min="1" max="1000000" step="1" required value={amount} disabled={pending} onChange={e=>setAmount(e.target.value)}/></label>
    <button className="outline" disabled={pending}>{pending?'Submitting…':'Submit simulated bid'}</button>
    <button className="outline" type="button" disabled={pending} onClick={onClose}>Close</button>
    {status&&<p role="status" className="bid-status">{status}</p>}
  </form>;
}
