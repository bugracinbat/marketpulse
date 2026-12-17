import type { Meta, StoryObj } from '@storybook/react-vite';
import { Activity as ActivityIcon, Layers } from 'lucide-react';
import { Metric } from './Metric';
const meta = {title:'UI/Metric',component:Metric,args:{label:'Active listings',value:'1,200',note:'Across all categories',icon:Layers}} satisfies Meta<typeof Metric>;
export default meta;
type Story=StoryObj<typeof meta>;
export const Default:Story={};
export const Activity:Story={args:{label:'Total bids',value:'48,216',note:'Cumulative simulated bids',icon:ActivityIcon}};
