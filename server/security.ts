import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { SignJWT, jwtVerify } from 'jose';
import { BidError } from './store.ts';
import type { Role } from '../shared/session.ts';
export const roles=['viewer','bidder','operator'] as const;
export type Session={role:Role|'demo';id:string;expiresAt:number};
const cookieName='marketpulse_session';
const digest=(value:string)=>createHash('sha256').update(value).digest();
export function securityConfig(env:NodeJS.ProcessEnv=process.env){
  const mode=env.AUTH_MODE??'demo';
  if(mode!=='demo'&&mode!=='required')throw new Error('AUTH_MODE must be demo or required.');
  const required=mode==='required';
  const secret=env.AUTH_SESSION_SECRET??'';
  const keys=Object.fromEntries(roles.map(role=>[role,env['AUTH_'+role.toUpperCase()+'_KEY']??''])) as Record<Role,string>;
  const ttl=Number(env.AUTH_SESSION_TTL_SECONDS??900);
  if(!Number.isInteger(ttl)||ttl<60||ttl>86400)throw new Error('AUTH_SESSION_TTL_SECONDS must be 60–86400.');
  if(required&&(Buffer.byteLength(secret)<32||roles.some(role=>Buffer.byteLength(keys[role])<24)||new Set([secret,...Object.values(keys)]).size!==4))
    throw new Error('Required auth needs a unique 32+ byte session secret and three distinct 24+ byte role keys.');
  const port=env.PORT??'4174';
  const origins=new Set(env.AUTH_ORIGIN?[env.AUTH_ORIGIN]:['http://127.0.0.1:'+port,'http://localhost:'+port,'http://127.0.0.1:5173','http://localhost:5173']);
  for(const origin of origins){const parsed=new URL(origin);if(parsed.origin!==origin||!['http:','https:'].includes(parsed.protocol))throw new Error('AUTH_ORIGIN must be an exact HTTP(S) origin.');}
  const secure=env.AUTH_COOKIE_SECURE==='1'||[...origins].some(origin=>origin.startsWith('https:'));
  if(required&&env.AUTH_ORIGIN&&new URL(env.AUTH_ORIGIN).protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(new URL(env.AUTH_ORIGIN).hostname))throw new Error('Required auth needs HTTPS for a non-loopback origin.');
  const signingKey=new TextEncoder().encode(secret);
  function cookie(token:string,maxAge:number){return cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+maxAge+(secure?'; Secure':'');}
  return {
    required,
    checkOrigin(req:IncomingMessage){
      const origin=req.headers.origin;
      if((origin&&!origins.has(origin))||(required&&!origin))throw new BidError(403,'Origin not allowed.');
    },
    async authenticate(req:IncomingMessage):Promise<Session|null>{
      if(!required)return {role:'demo',id:'demo',expiresAt:Infinity};
      const token=req.headers.cookie?.split(';').map(item=>item.trim()).find(item=>item.startsWith(cookieName+'='))?.slice(cookieName.length+1);
      if(!token||token.length>2048)return null;
      try{
        const {payload}=await jwtVerify(token,signingKey,{algorithms:['HS256'],issuer:'marketpulse',audience:'marketpulse-browser',requiredClaims:['exp','iat','sub','jti']});
        if(!roles.includes(payload.sub as Role)||typeof payload.jti!=='string'||typeof payload.exp!=='number')return null;
        return {role:payload.sub as Role,id:payload.jti,expiresAt:payload.exp*1000};
      }catch{return null;}
    },
    async login(role:unknown,key:unknown,res:ServerResponse):Promise<Session>{
      if(!required)throw new BidError(404,'Authentication is disabled in demo mode.');
      if(!roles.includes(role as Role)||typeof key!=='string'||key.length>512||!timingSafeEqual(digest(key),digest(keys[role as Role])))throw new BidError(401,'Invalid role or access key.');
      const id=randomUUID();const expiresAt=Math.floor(Date.now()/1000)+ttl;
      const token=await new SignJWT({}).setProtectedHeader({alg:'HS256',typ:'JWT'}).setSubject(role as Role).setJti(id).setIssuer('marketpulse').setAudience('marketpulse-browser').setIssuedAt().setExpirationTime(expiresAt).sign(signingKey);
      res.setHeader('Set-Cookie',cookie(token,ttl));
      return {role:role as Role,id,expiresAt:expiresAt*1000};
    },
    logout(res:ServerResponse){res.setHeader('Set-Cookie',cookie('',0));},
  };
}
export function bidRequestId(role:Session['role'],requestId:string){return role==='demo'?requestId:createHash('sha256').update(role+'\0'+requestId).digest('hex');}
export function canBid(session:Session){return session.role!=='viewer';}
export function securityHeaders(res:ServerResponse,remoteOrigin?:string){
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  // Dynamic layout styles are required by the virtual table and charts.
  const trusted=remoteOrigin?' '+remoteOrigin:'';
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'"+trusted+"; style-src 'self' 'unsafe-inline'"+trusted+"; img-src 'self' data:; connect-src 'self'"+trusted+"; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
}
export class RateLimiter {
  private buckets=new Map<string,{count:number;until:number}>();
  private lastSweep=0;
  private capacity:number;
  constructor(capacity=10000){this.capacity=capacity;}
  take(key:string,limit:number,windowMs:number,now=Date.now()):number{
    if(now-this.lastSweep>=windowMs){for(const [id,bucket] of this.buckets)if(bucket.until<=now)this.buckets.delete(id);this.lastSweep=now;}
    let bucket=this.buckets.get(key);
    if(!bucket||bucket.until<=now){
      if(!bucket&&this.buckets.size>=this.capacity)return Math.ceil(windowMs/1000);
      bucket={count:0,until:now+windowMs};this.buckets.set(key,bucket);
    }
    if(bucket.count>=limit)return Math.max(1,Math.ceil((bucket.until-now)/1000));
    bucket.count++;return 0;
  }
}
export async function readJson(req:IncomingMessage):Promise<unknown>{
  if(req.headers['content-type']?.split(';')[0].trim().toLowerCase()!=='application/json')throw new BidError(415,'Use application/json.');
  const chunks:Buffer[]=[];let length=0;
  for await(const chunk of req.iterator({destroyOnReturn:false})){
    const buffer=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);
    length+=buffer.length;
    if(length>4096){req.resume();throw new BidError(413,'Request too large.');}
    chunks.push(buffer);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'));}catch{throw new BidError(400,'Invalid JSON.');}
}
