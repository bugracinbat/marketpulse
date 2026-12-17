import { applyBid, createBidPatch, createSnapshot, type BidPatch, type Dataset, type Snapshot } from '../shared/market.ts';
export const datasets = ['standard','large'] as const;
export type BidInput = {listingId:string;amount:number;requestId:string;actor?:string};
export type BidResult = {patch:BidPatch;replayed:boolean};
export class BidError extends Error {
  readonly status:number;
  constructor(status:number,message:string){super(message);this.status=status;}
}
export function parseBid(value:unknown):BidInput {
  if (!value || typeof value !== 'object') throw new BidError(400,'Invalid bid.');
  const {listingId,amount,requestId}=value as BidInput;
  if (typeof listingId !== 'string' || !/^MP-\d{4}$/.test(listingId) || !Number.isSafeInteger(amount) || amount<1 || amount>1_000_000 ||
    typeof requestId !== 'string' || !/^[a-zA-Z0-9_-]{8,100}$/.test(requestId)) throw new BidError(400,'Provide a valid listing, whole-dollar amount and request ID.');
  return {listingId,amount,requestId};
}
export function calculateBid(snapshot:Snapshot,input:BidInput):{next:Snapshot;patch:BidPatch} {
  const listing=snapshot.listings.find(x=>x.id===input.listingId);
  if (!listing) throw new BidError(404,'Listing not found.');
  if (listing.closesAt<=Date.now()) throw new BidError(409,'Auction is closed.');
  if (input.amount<=listing.price) throw new BidError(409,'Bid must exceed the current price.');
  const next=applyBid(snapshot,listing.id,input.amount-listing.price);
  const patch=createBidPatch(snapshot,next);
  if (!patch) throw new BidError(409,'Auction is closed.');
  return {next,patch};
}
export interface MarketStore {
  snapshot(dataset:Dataset):Promise<Snapshot>;
  bid(dataset:Dataset,input:BidInput):Promise<BidResult>;
  patchesAfter(dataset:Dataset,revision:number):Promise<BidPatch[]>;
  health():Promise<void>;
  close():Promise<void>;
}
export class MemoryStore implements MarketStore {
  private markets={standard:createSnapshot(),large:createSnapshot(Date.now(),'large')};
  private events:Record<Dataset,BidPatch[]>={standard:[],large:[]};
  private requests:Record<Dataset,Map<string,BidPatch>>={standard:new Map(),large:new Map()};
  async snapshot(dataset:Dataset){return this.markets[dataset];}
  async bid(dataset:Dataset,input:BidInput){
    const requests=this.requests[dataset];
    const existing=requests.get(input.requestId);
    if(existing){
      if(existing.listing.id!==input.listingId || existing.event.amount!==input.amount) throw new BidError(409,'Request ID already used for another bid.');
      return {patch:existing,replayed:true};
    }
    const {next,patch}=calculateBid(this.markets[dataset],input);
    this.markets[dataset]=next;
    this.events[dataset].push(patch);
    if(this.events[dataset].length>200)this.events[dataset].shift();
    requests.set(input.requestId,patch);
    if(requests.size>10_000)requests.delete(requests.keys().next().value!);
    return {patch,replayed:false};
  }
  async patchesAfter(dataset:Dataset,revision:number){return this.events[dataset].filter(x=>x.revision>revision);}
  async health(){}
  async close(){}
}
