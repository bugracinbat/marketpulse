import { Pool, type PoolClient } from 'pg';
import { readFile } from 'node:fs/promises';
import { createSnapshot, type BidPatch, type Dataset, type Listing, type MarketEvent } from '../shared/market.ts';
import { BidError, calculateBid, datasets, type BidInput, type MarketStore } from './store.ts';
const columns='id,title,category,seller,price,bids,change,closes_at::float8 AS "closesAt"';
export class PostgresStore implements MarketStore {
  private pool:Pool;
  constructor(url:string){this.pool=new Pool({connectionString:url,connectionTimeoutMillis:5000,statement_timeout:5000,query_timeout:6000,max:10});this.pool.on('error',error=>console.error(JSON.stringify({event:'postgres.pool_error',errorType:error.name})));}
  private async transaction<T>(fn:(client:PoolClient)=>Promise<T>,begin='BEGIN'):Promise<T>{
    const client=await this.pool.connect();
    try{await client.query(begin);const result=await fn(client);await client.query('COMMIT');return result;}
    catch(error){await client.query('ROLLBACK').catch(()=>{});throw error;}
    finally{client.release();}
  }
  async initialize(){
    const schema=await readFile(new URL('./schema.sql',import.meta.url),'utf8');
    await this.transaction(async client=>{
      await client.query('SELECT pg_advisory_xact_lock(48201935)');
      await client.query(schema);
      for(const dataset of datasets){
        const seed=createSnapshot(Date.now(),dataset);
        const result=await client.query('INSERT INTO markets(dataset,revision) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING dataset',[dataset,seed.revision]);
        if(!result.rowCount)continue;
        await client.query('INSERT INTO listings(dataset,id,title,category,seller,price,bids,change,closes_at) SELECT $1,id,title,category,seller,price,bids,change,"closesAt" FROM jsonb_to_recordset($2::jsonb) AS x(id text,title text,category text,seller text,price int,bids int,change int,"closesAt" bigint)',[dataset,JSON.stringify(seed.listings)]);
      }
    });
  }
  async snapshot(dataset:Dataset){
    return this.transaction(async client=>{
      const market=await client.query<{revision:number}>('SELECT revision::float8 FROM markets WHERE dataset=$1',[dataset]);
      const listings=await client.query<Listing>('SELECT '+columns+' FROM listings WHERE dataset=$1 ORDER BY id',[dataset]);
      const events=await client.query<{event:MarketEvent}>("SELECT patch->'event' AS event FROM bid_events WHERE dataset=$1 ORDER BY revision DESC LIMIT 20",[dataset]);
      return {revision:market.rows[0].revision,listings:listings.rows,events:events.rows.map(x=>x.event)};
    },'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  }
  async bid(dataset:Dataset,input:BidInput){
    return this.transaction(async client=>{
      const market=await client.query<{revision:number}>('SELECT revision::float8 FROM markets WHERE dataset=$1 FOR UPDATE',[dataset]);
      const prior=await client.query<{patch:BidPatch}>('SELECT patch FROM bid_events WHERE dataset=$1 AND request_id=$2',[dataset,input.requestId]);
      if(prior.rowCount){
        const patch=prior.rows[0].patch;
        if(patch.listing.id!==input.listingId || patch.event.amount!==input.amount)throw new BidError(409,'Request ID already used for another bid.');
        return {patch,replayed:true};
      }
      const listing=await client.query<Listing>('SELECT '+columns+' FROM listings WHERE dataset=$1 AND id=$2',[dataset,input.listingId]);
      const {patch}=calculateBid({revision:market.rows[0].revision,listings:listing.rows,events:[]},input);
      await client.query('UPDATE listings SET price=$3,bids=$4,change=$5 WHERE dataset=$1 AND id=$2',[dataset,input.listingId,patch.listing.price,patch.listing.bids,patch.listing.change]);
      await client.query('UPDATE markets SET revision=$2 WHERE dataset=$1',[dataset,patch.revision]);
      await client.query('INSERT INTO bid_events(dataset,request_id,listing_id,revision,patch,actor) VALUES($1,$2,$3,$4,$5,$6)',[dataset,input.requestId,input.listingId,patch.revision,JSON.stringify(patch),input.actor??"demo"]);
      return {patch,replayed:false};
    });
  }
  async patchesAfter(dataset:Dataset,revision:number){
    const result=await this.pool.query<{patch:BidPatch}>('SELECT patch FROM bid_events WHERE dataset=$1 AND revision>$2 ORDER BY revision LIMIT 200',[dataset,revision]);
    return result.rows.map(x=>x.patch);
  }
  async health(){await this.pool.query('SELECT 1');}
  async close(){await this.pool.end();}
}
