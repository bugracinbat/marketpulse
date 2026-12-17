import pkg from './package.json' with {type:'json'};
export const shared={
  react:{singleton:true,requiredVersion:pkg.dependencies.react},
  'react/':{singleton:true,requiredVersion:pkg.dependencies.react},
  'react-dom':{singleton:true,requiredVersion:pkg.dependencies['react-dom']},
  'react-dom/':{singleton:true,requiredVersion:pkg.dependencies['react-dom']},
};
