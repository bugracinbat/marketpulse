import type { LucideIcon } from 'lucide-react';
export function Metric({label,value,note,icon:Icon}: {label:string;value:string;note:string;icon:LucideIcon}) {
  return <article className="metric"><div className="metric-top"><span>{label}</span><Icon size={17} aria-hidden="true"/></div><strong>{value}</strong><small>{note}</small></article>;
}
