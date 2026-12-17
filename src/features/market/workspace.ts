import { categories, type Filters } from '../../../shared/market.ts';

export const defaultFilters: Filters = { search: '', category: 'All categories', watchedOnly: false, sort: 'activity' };
export const optionalColumns = ['category', 'bids'] as const;
export type OptionalColumn = typeof optionalColumns[number];
export type TablePreferences = { density: 'comfortable' | 'compact'; columns: OptionalColumn[] };
export type SavedView = { name: string; filters: Filters; table: TablePreferences };
export type Workspace = { version: 1; table: TablePreferences; views: SavedView[] };
export const storageKey = 'marketpulse-workspace-v1';
export const defaultTable: TablePreferences = { density: 'comfortable', columns: [...optionalColumns] };
export const defaultWorkspace: Workspace = { version: 1, table: defaultTable, views: [] };
const maxViews = 8;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function parseTable(value: unknown): TablePreferences {
  if (!isRecord(value)) return defaultTable;
  return {
    density: value.density === 'compact' ? 'compact' : 'comfortable',
    columns: Array.isArray(value.columns) ? optionalColumns.filter(col => (value.columns as unknown[]).includes(col)) : [...optionalColumns],
  };
}
function parseFilters(value: unknown): Filters | undefined {
  if (!isRecord(value) || typeof value.search !== 'string' || typeof value.watchedOnly !== 'boolean') return;
  if (typeof value.category !== 'string' || !['All categories', ...categories].includes(value.category)) return;
  if (value.sort !== 'activity' && value.sort !== 'price' && value.sort !== 'closing') return;
  return { search: value.search.slice(0, 120), watchedOnly: value.watchedOnly, category: value.category, sort: value.sort };
}
export function parseWorkspace(raw: string | null): Workspace {
  try {
    if (!raw || raw.length > 32_768) return defaultWorkspace;
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value) || value.version !== 1) return defaultWorkspace;
    const views: SavedView[] = [];
    if (Array.isArray(value.views)) for (const entry of value.views.slice(0, maxViews)) {
      if (!isRecord(entry) || typeof entry.name !== 'string') continue;
      const name = entry.name.trim();
      const filters = parseFilters(entry.filters);
      if (!name || name.length > 40 || !filters || views.some(view => view.name.toLowerCase() === name.toLowerCase())) continue;
      views.push({ name, filters, table: parseTable(entry.table) });
    }
    return { version: 1, table: parseTable(value.table), views };
  } catch { return defaultWorkspace; }
}
export function saveView(workspace: Workspace, name: string, filters: Filters): Workspace | undefined {
  const cleanName = name.trim();
  if (!cleanName || cleanName.length > 40) return;
  const existing = workspace.views.findIndex(view => view.name.toLowerCase() === cleanName.toLowerCase());
  if (existing < 0 && workspace.views.length >= maxViews) return;
  const view = { name: cleanName, filters: { ...filters, search: filters.search.slice(0, 120) }, table: { ...workspace.table, columns: [...workspace.table.columns] } };
  return { ...workspace, views: existing < 0 ? [...workspace.views, view] : workspace.views.map((old, index) => index === existing ? view : old) };
}
export function toggleColumn(table: TablePreferences, column: OptionalColumn): TablePreferences {
  return { ...table, columns: optionalColumns.filter(item => item === column ? !table.columns.includes(item) : table.columns.includes(item)) };
}
