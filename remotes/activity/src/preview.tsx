import { createRoot } from 'react-dom/client';
import ActivityPanel from './Panel';
import '../../../src/styles.css';
const events=Array.from({length:12},(_,i)=>({id:i,listingId:'MP-1001',title:'Studio monitor pair',amount:200-i*5,at:Date.now()-i*1000}));
createRoot(document.getElementById('root')!).render(<main style={{maxWidth:480,margin:'24px auto',padding:16}}><ActivityPanel events={events} connection="live" paused={false}/></main>);
