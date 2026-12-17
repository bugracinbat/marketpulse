import { useState } from 'react';
import { Button } from '../../components/Button';
import { optionalColumns, toggleColumn, defaultTable, saveView, type Workspace, type SavedView } from './workspace';
import type { Filters } from '../../../shared/market';

const columnLabels = { category: 'Category', bids: 'Bid count' };
export function WorkspaceControls({ workspace, filters, onChange, onApply }: { workspace: Workspace; filters: Filters; onChange: (value: Workspace) => void; onApply: (view: SavedView) => void }) {
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  return <details className="workspace-controls">
    <summary>Customize table and saved views</summary>
    <div className="workspace-options">
      <fieldset><legend>Table layout</legend>
        <label>Row density <select value={workspace.table.density} onChange={e => onChange({...workspace, table: {...workspace.table, density: e.target.value === 'compact' ? 'compact' : 'comfortable'}})}>
          <option value="comfortable">Comfortable</option><option value="compact">Compact</option>
        </select></label>
        <div className="column-options">{optionalColumns.map(col => <label key={col}><input type="checkbox" checked={workspace.table.columns.includes(col)} onChange={() => onChange({...workspace, table: toggleColumn(workspace.table, col)})}/>{columnLabels[col]}</label>)}</div>
        <Button onClick={() => onChange({...workspace, table: defaultTable})}>Reset layout</Button>
      </fieldset>
      <fieldset><legend>Saved views</legend>
        <form className="save-view" onSubmit={e => { e.preventDefault(); const next = saveView(workspace, name, filters); if (!next) { setMessage('Enter a name of up to 40 characters. You can store eight views.'); return; } onChange(next); setName(''); setMessage('View saved on this device.'); }}>
          <label>View name <input value={name} onChange={e => setName(e.target.value)} required maxLength={40} placeholder="e.g. Closing soon"/></label>
          <Button variant="primary" type="submit">Save view</Button>
        </form>
        {workspace.views.length > 0 && <ul className="saved-views">{workspace.views.map(view => <li key={view.name}>
          <Button onClick={() => {onApply(view);setMessage('Applied '+view.name+'.');}} aria-label={'Apply view '+view.name}>{view.name}</Button>
          <Button aria-label={'Delete view '+view.name} onClick={() => {onChange({...workspace, views: workspace.views.filter(item => item.name !== view.name)});setMessage('View deleted.');}}>Delete</Button>
        </li>)}</ul>}
        {message && <p className="workspace-message" role="status">{message}</p>}
      </fieldset>
    </div>
  </details>;
}
