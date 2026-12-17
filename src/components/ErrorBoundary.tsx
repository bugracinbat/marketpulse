import { Component, type ReactNode } from 'react';
export class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(this.state.failed)return <main className="fatal-error" role="alert"><h1>Marketplace unavailable</h1><p>The interface encountered an unexpected error. Your local watchlist remains saved.</p><button className="outline" onClick={()=>window.location.reload()}>Reload dashboard</button></main>;
    return this.props.children;
  }
}
