import { createClient } from 'redis';
import type { Dataset } from '../shared/market.ts';
const channel='marketpulse:bid:v1';
export async function connectFanout(url:string,onSignal:(dataset:Dataset)=>void){
  const publisher=createClient({url,disableOfflineQueue:true,socket:{connectTimeout:5000,reconnectStrategy:retries=>Math.min(1000*2**retries,10000)}});
  const subscriber=publisher.duplicate();
  publisher.on('error',error=>console.error(JSON.stringify({event:'redis.publisher',errorType:error.name})));
  subscriber.on('error',error=>console.error(JSON.stringify({event:'redis.subscriber',errorType:error.name})));
  // Redis is an optional acceleration layer. The database polling path still delivers events.
  void publisher.connect().catch(error=>console.error(JSON.stringify({event:'redis.connect',errorType:error.name})));
  void subscriber.connect().then(()=>subscriber.subscribe(channel,message=>{if(message==='standard'||message==='large')onSignal(message as Dataset);})).catch(error=>console.error(JSON.stringify({event:'redis.subscribe',errorType:error.name})));
  return {
    ready(){return publisher.isReady&&subscriber.isReady;},
    async publish(dataset:Dataset){if(publisher.isReady)await publisher.publish(channel,dataset).catch(error=>console.error(JSON.stringify({event:'redis.publish',errorType:error.name})));},
    close(){if(publisher.isOpen)publisher.destroy();if(subscriber.isOpen)subscriber.destroy();}
  };
}
