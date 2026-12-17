import type { MarketEvent } from './market.ts';
export const activityContractVersion=1;
export type ActivityProps={
  events:readonly MarketEvent[];
  connection:'connecting'|'live'|'reconnecting'|'paused';
  paused:boolean;
};
