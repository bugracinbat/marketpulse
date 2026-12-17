import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { defaultFilters, defaultWorkspace, type Workspace } from './workspace';
import { WorkspaceControls } from './WorkspaceControls';
function Example(){const [workspace,setWorkspace]=useState<Workspace>(defaultWorkspace);return <WorkspaceControls workspace={workspace} filters={defaultFilters} onChange={setWorkspace} onApply={view=>setWorkspace(prev=>({...prev,table:view.table}))}/>;}
const meta={title:'Marketplace/Workspace controls',component:Example} satisfies Meta<typeof Example>;
export default meta;
export const Interactive:StoryObj<typeof meta>={};
