import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { context, propagation, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api';
import { TracerProvider, BatchSpanProcessor } from '@opentelemetry/sdk-trace';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
const tracerName='marketpulse';
const endpoint=process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT;
const provider=endpoint?new TracerProvider({resource:resourceFromAttributes({'service.name':tracerName}),spanProcessors:[new BatchSpanProcessor({exporter:new OTLPTraceExporter({url:endpoint})})]}):undefined;
if(provider){
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  trace.setGlobalTracerProvider(provider);
}
export const tracer=trace.getTracer(tracerName);
export async function closeTelemetry(){try{await provider?.shutdown();}finally{if(provider)context.disable();}}
export function log(event:string,fields:Record<string,unknown>={}){
  if(process.env.LOG_LEVEL==='silent')return;
  console.log(JSON.stringify({time:new Date().toISOString(),event,...fields}));
}
const routes=new Set(['/api/session','/api/login','/api/logout','/api/snapshot','/api/events','/api/bids','/health/live','/health/ready','/metrics']);
const bounds=[.005,.01,.025,.05,.1,.25,.5,1,2.5,5];
type Bucket={count:number;sum:number;bins:number[]};
const observations=new Map<string,Bucket>();
const bids={accepted:0,replayed:0,rejected:0};
export function countBid(outcome:keyof typeof bids){bids[outcome]++;}
export function beginRequest(req:IncomingMessage,res:ServerResponse,pathname:string){
  const id=randomUUID();
  const route=routes.has(pathname)?pathname:pathname.startsWith('/api/')?'/api/other':'static';
  const method=['GET','POST','HEAD','OPTIONS','PUT','DELETE','PATCH'].includes(req.method??'')?req.method!:'OTHER';
  const start=performance.now();
  const parent=propagation.extract(context.active(),req.headers);
  const span=tracer.startSpan(method+' '+route,{kind:SpanKind.SERVER,attributes:{'http.request.method':method,'http.route':route}},parent);
  const active=trace.setSpan(parent,span);
  res.setHeader('X-Request-Id',id);
  let ended=false;
  function finish(){
    if(ended)return;ended=true;
    const status=res.headersSent?res.statusCode:499;
    const duration=(performance.now()-start)/1000;
    const key=JSON.stringify({method,route,status:String(status)});
    const observation=observations.get(key)??{count:0,sum:0,bins:bounds.map(()=>0)};
    observation.count++;observation.sum+=duration;
    bounds.forEach((bound,i)=>{if(duration<=bound)observation.bins[i]++;});
    observations.set(key,observation);
    span.setAttribute('http.response.status_code',status);
    if(status>=500)span.setStatus({code:SpanStatusCode.ERROR});
    const traceId=span.spanContext().traceId;
    if(route!=='static')log('http.request',{requestId:id,method,route,status,durationMs:Math.round(duration*1000),...(traceId!=='00000000000000000000000000000000'?{traceId}:{})});
    span.end();
  }
  res.once('finish',finish);res.once('close',finish);
  return {id,finish,run:<T>(fn:()=>T)=>context.with(active,fn)};
}
export function renderMetrics(activeStreams:number){
  const lines=['# TYPE marketpulse_http_requests_total counter','# TYPE marketpulse_http_request_duration_seconds histogram'];
  for(const [key,value] of observations){
    const {method,route,status}=JSON.parse(key);
    const labels='method="'+method+'",route="'+route+'",status="'+status+'"';
    lines.push('marketpulse_http_requests_total{'+labels+'} '+value.count);
    bounds.forEach((bound,index)=>lines.push('marketpulse_http_request_duration_seconds_bucket{'+labels+',le="'+bound+'"} '+value.bins[index]));
    lines.push('marketpulse_http_request_duration_seconds_bucket{'+labels+',le="+Inf"} '+value.count,'marketpulse_http_request_duration_seconds_sum{'+labels+'} '+value.sum,'marketpulse_http_request_duration_seconds_count{'+labels+'} '+value.count);
  }
  lines.push('# TYPE marketpulse_bid_requests_total counter',...Object.entries(bids).map(([outcome,value])=>'marketpulse_bid_requests_total{outcome="'+outcome+'"} '+value),'# TYPE marketpulse_sse_connections gauge','marketpulse_sse_connections '+activeStreams);
  return lines.join('\n')+'\n';
}
