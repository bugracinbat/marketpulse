import type { Meta, StoryObj } from '@storybook/react-vite';
import { ConnectionStatus } from './ConnectionStatus';
const meta={title:'UI/ConnectionStatus',component:ConnectionStatus,args:{connection:'live',paused:false,onToggle:()=>{}}} satisfies Meta<typeof ConnectionStatus>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Live:Story={};
export const Reconnecting:Story={args:{connection:'reconnecting'}};
export const Paused:Story={args:{connection:'paused',paused:true}};
