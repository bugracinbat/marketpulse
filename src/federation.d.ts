declare module 'activity/Panel' {
  import type { ComponentType } from 'react';
  import type { ActivityProps } from '../shared/activity-contract';
  export const contractVersion:number;
  const Panel:ComponentType<ActivityProps>;
  export default Panel;
}
