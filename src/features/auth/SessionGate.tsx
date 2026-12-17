import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity } from 'lucide-react';
import { App } from '../../App';
import { isSessionStatus, type Role, type SessionStatus } from '../../../shared/session';

export function SessionGate(){
  const client=useQueryClient();
  const session=useQuery({queryKey:['session'],queryFn:async({signal})=>{
    const response=await fetch('/api/session',{signal});
    if(!response.ok)throw new Error('Session unavailable.');
    const value:unknown=await response.json();
    if(!isSessionStatus(value))throw new Error('Invalid session response.');
    return value;
  },refetchInterval:query=>query.state.data?.required?15000:false,refetchOnWindowFocus:true,retry:1});
  const [role,setRole]=useState<Role>('viewer');
  const [key,setKey]=useState('');
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const expiry=session.data?.expiresAt;
  const sessionRole=session.data?.role;
  useEffect(()=>{if(sessionRole===null){void client.cancelQueries({queryKey:['market']});client.removeQueries({queryKey:['market']});}},[sessionRole,client]);
  useEffect(()=>{
    if(!expiry)return;
    const timer=setTimeout(()=>void client.invalidateQueries({queryKey:['session']}),Math.max(0,expiry-Date.now()));
    return ()=>clearTimeout(timer);
  },[expiry,client]);
  async function login(){
    setError('');setPending(true);
    try{
      const response=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role,key})});
      const value:unknown=await response.json();
      if(!response.ok||!isSessionStatus(value)){setError((value as {error?:string})?.error??'Unable to sign in.');return;}
      await client.cancelQueries({queryKey:['session']});
      client.removeQueries({queryKey:['market']});
      client.setQueryData<SessionStatus>(['session'],value);
    }catch{setError('Unable to connect. Try again.');}
    finally{setKey('');setPending(false);}
  }
  async function logout(){
    setError('');setPending(true);
    try{
      const response=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'}});
      if(!response.ok)throw new Error('Sign out failed.');
      await client.cancelQueries({queryKey:['session']});
      client.setQueryData<SessionStatus>(['session'],{required:true,role:null,expiresAt:null});
      await client.cancelQueries({queryKey:['market']});client.removeQueries({queryKey:['market']});
    }catch{setError('Unable to sign out. Try again.');}
    finally{setPending(false);}
  }
  if(session.data?.role)return <App key={session.data.role} role={session.data.role} onSignOut={session.data.required?()=>void logout():undefined} sessionError={error} sessionPending={pending}/>;
  return <main className="auth-page"><section className="panel auth-panel" aria-labelledby="auth-heading">
    <div className="brand"><div className="logo"><Activity size={25}/></div><div>market<span>pulse</span><small>OPERATIONS CONSOLE</small></div></div>
    {session.isPending?<p role="status">Checking session…</p>:session.isError?<><h1 id="auth-heading">Connection unavailable</h1><button className="outline" onClick={()=>void session.refetch()}>Try again</button></>:<>
      <h1 id="auth-heading">Sign in to MarketPulse</h1><p>Use a configured demo role and access key.</p>
      <form onSubmit={event=>{event.preventDefault();void login();}}>
        <label>Role<select value={role} onChange={event=>setRole(event.target.value as Role)}><option value="viewer">Viewer · read only</option><option value="bidder">Bidder · submit simulated bids</option><option value="operator">Operator · bids and metrics</option></select></label>
        <label>Access key<input type="password" autoComplete="current-password" required value={key} onChange={event=>setKey(event.target.value)} disabled={pending}/></label>
        {error&&<p role="alert">{error}</p>}
        <button className="outline" disabled={pending}>{pending?'Signing in…':'Sign in'}</button>
      </form>
      <small>Synthetic marketplace data only. No real transactions.</small>
    </>}
  </section></main>;
}
