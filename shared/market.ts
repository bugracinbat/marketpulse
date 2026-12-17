export type Category = 'Electronics' | 'Equipment' | 'Collectibles' | 'Home & design';
export type Listing = { id: string; title: string; category: Category; seller: string; price: number; bids: number; change: number; closesAt: number };
export type MarketEvent = { id: number; listingId: string; title: string; amount: number; at: number };
export type Snapshot = { revision: number; listings: Listing[]; events: MarketEvent[] };
export type Dataset = 'standard' | 'large';
export type BidPatch = { kind: 'bid'; baseRevision: number; revision: number; listing: Listing; event: MarketEvent };
export type Filters = { search: string; category: string; watchedOnly: boolean; sort: 'activity' | 'price' | 'closing' };
const names: Record<Category, string[]> = {
  Electronics: ['Studio monitor pair', 'Mirrorless camera kit', 'Mechanical keyboard', 'Portable projector', 'Wireless headphones', 'Analog synthesizer'],
  Equipment: ['Industrial tool chest', 'Precision drill press', 'Commercial espresso machine', 'Workshop lighting kit', 'Laser measuring kit', 'Compact generator'],
  Collectibles: ['Vintage chronograph', 'First edition design book', 'Limited print collection', 'Classic film camera', 'Signed art poster', 'Vintage record collection'],
  'Home & design': ['Oak lounge chair', 'Modular floor lamp', 'Ceramic table set', 'Mid-century desk', 'Woven wool rug', 'Architect-designed shelf'],
};
export const categories = Object.keys(names) as Category[];
export const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export function createSnapshot(now = Date.now(), dataset: Dataset = 'standard'): Snapshot {
  const listings = categories.flatMap((category, group) => names[category].map((title, i) => ({
    id: 'MP-' + (1001 + group * 6 + i), title, category, seller: ['Northline Supply', 'Studio Meridian', 'Atlas Exchange', 'Cove Goods'][group],
    price: 120 + ((group * 371 + i * 127) % 1390), bids: 3 + ((group * 13 + i * 7) % 36), change: 0, closesAt: now + (17 + group * 22 + i * 11) * 60_000,
  })));
  if (dataset === 'large') {
    const seeds = [...listings];
    for (let i = seeds.length; i < 1200; i += 1) {
      const base = seeds[i % seeds.length];
      listings.push({...base, id: 'MP-' + (1001 + i), title: base.title + ' · Lot ' + (i + 1),
        price: base.price + (i % 19) * 12, bids: (base.bids + i) % 80,
        closesAt: now + (30 + (i % 180)) * 60_000});
    }
  }
  return {revision: now, listings, events: []};
}
export function applyBid(snapshot: Snapshot, id: string, increment: number, now = Date.now()): Snapshot {
  const listing = snapshot.listings.find(x => x.id === id);
  if (!listing || listing.closesAt <= now || !Number.isFinite(increment) || increment <= 0) return snapshot;
  const amount = listing.price + increment;
  const revision = Math.max(now, snapshot.revision + 1);
  return {revision, listings: snapshot.listings.map(x => x.id === id ? {...x, price: amount, bids: x.bids + 1, change: increment} : x),
    events: [{id: revision, listingId: id, title: listing.title, amount, at: now}, ...snapshot.events].slice(0, 20)};
}
export function selectListings(listings: Listing[], filters: Filters, watched: ReadonlySet<string>): Listing[] {
  const search = filters.search.trim().toLowerCase();
  return listings.filter(x => (!filters.watchedOnly || watched.has(x.id)) && (filters.category === 'All categories' || x.category === filters.category) &&
    (!search || [x.id, x.title, x.seller, x.category].some(v => v.toLowerCase().includes(search))))
    .sort((a, b) => (filters.sort === 'price' ? b.price - a.price : filters.sort === 'closing' ? a.closesAt - b.closesAt : b.bids - a.bids) || a.id.localeCompare(b.id));
}
export function acceptSnapshot(previous: Snapshot | undefined, next: Snapshot): Snapshot {
  return previous && previous.revision >= next.revision ? previous : next;
}
export function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== 'object') return false;
  const s = value as Snapshot;
  return Number.isSafeInteger(s.revision) && Array.isArray(s.listings) && Array.isArray(s.events) &&
    s.listings.every(x => x && typeof x.id === 'string' && typeof x.title === 'string' && typeof x.seller === 'string' && categories.includes(x.category) &&
      [x.price, x.bids, x.change, x.closesAt].every(Number.isFinite)) &&
    s.events.every(e => e && Number.isSafeInteger(e.id) && typeof e.listingId === 'string' && typeof e.title === 'string' && Number.isFinite(e.amount) && Number.isFinite(e.at));
}

export function createBidPatch(previous: Snapshot, next: Snapshot): BidPatch | undefined {
  if (next === previous || next.revision <= previous.revision) return;
  const event = next.events[0];
  const listing = event && next.listings.find(item => item.id === event.listingId);
  if (!listing || !event || event.id !== next.revision) return;
  return {kind: 'bid', baseRevision: previous.revision, revision: next.revision, listing, event};
}
export function isBidPatch(value: unknown): value is BidPatch {
  if (!value || typeof value !== 'object') return false;
  const p = value as BidPatch;
  return p.kind === 'bid' && Number.isSafeInteger(p.baseRevision) && Number.isSafeInteger(p.revision) &&
    p.revision > p.baseRevision && isSnapshot({revision:p.revision,listings:[p.listing],events:[p.event]}) &&
    p.event.id === p.revision && p.event.listingId === p.listing.id && p.event.amount === p.listing.price;
}
export function applyBidPatch(previous: Snapshot, patch: BidPatch): Snapshot | undefined {
  if (patch.revision <= previous.revision) return previous; // Duplicate or stale.
  if (patch.baseRevision !== previous.revision || !previous.listings.some(x => x.id === patch.listing.id)) return;
  return {revision:patch.revision, listings:previous.listings.map(x => x.id === patch.listing.id ? patch.listing : x),
    events:[patch.event,...previous.events].slice(0,20)};
}
