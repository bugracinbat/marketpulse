export type Sample = { ms: number; status: number };

export function summarize(samples: Sample[], elapsedMs: number) {
  if (!samples.length || !Number.isFinite(elapsedMs) || elapsedMs <= 0) throw new Error('Measurements require samples and positive elapsed time.');
  if (samples.some(sample => !Number.isFinite(sample.ms) || sample.ms < 0)) throw new Error('Invalid duration.');
  const sorted = samples.map(sample => sample.ms).sort((a,b) => a-b);
  const round = (value: number) => Math.round(value * 100) / 100;
  const percentile = (p: number) => round(sorted[Math.max(0, Math.ceil(sorted.length * p)-1)]);
  const statuses: Record<string, number> = {};
  for (const {status} of samples) statuses[String(status)] = (statuses[String(status)] ?? 0) + 1;
  return { samples:samples.length, p50Ms:percentile(.5), p95Ms:percentile(.95), p99Ms:percentile(.99), maxMs:round(sorted.at(-1)!), elapsedMs:round(elapsedMs), operationsPerSecond:round(samples.length*1000/elapsedMs), statuses };
}

export async function pool<T>(count: number, concurrency: number, operation: (index: number) => Promise<T>): Promise<T[]> {
  if (!Number.isSafeInteger(count) || count<1 || !Number.isSafeInteger(concurrency) || concurrency<1 || concurrency>count) throw new Error('Invalid pool bounds.');
  const results: T[] = new Array(count);
  let next=0;
  await Promise.all(Array.from({length:concurrency},async()=>{
    while(next<count){const index=next++;results[index]=await operation(index);}
  }));
  return results;
}
