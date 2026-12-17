export type Role='viewer'|'bidder'|'operator';
export type SessionStatus={required:boolean;role:Role|'demo'|null;expiresAt:number|null};
export function isSessionStatus(value:unknown):value is SessionStatus{
  if(!value||typeof value!=='object')return false;
  const s=value as SessionStatus;
  return typeof s.required==='boolean'&&['viewer','bidder','operator','demo',null].includes(s.role)&&(s.expiresAt===null||Number.isFinite(s.expiresAt));
}
