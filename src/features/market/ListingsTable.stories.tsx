import type { Meta, StoryObj } from '@storybook/react-vite';
import { createSnapshot } from '../../../shared/market';
import { ListingsTable } from './ListingsTable';
const now=Date.now(),small=createSnapshot(now),large=createSnapshot(now,'large');
const meta={title:'Marketplace/ListingsTable',component:ListingsTable,args:{listings:small.listings,total:small.listings.length,watched:new Set(),onToggle:()=>{},now,watchedOnly:false,onReset:()=>{}}} satisfies Meta<typeof ListingsTable>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Standard:Story={};
export const LargeInventory:Story={args:{listings:large.listings,total:large.listings.length}};
export const Empty:Story={args:{listings:[],watchedOnly:true}};

export const Compact:Story={args:{preferences:{density:'compact',columns:['category']}}};
export const PendingBid:Story={args:{pendingBid:{id:small.listings[0].id,amount:small.listings[0].price+50}}};
