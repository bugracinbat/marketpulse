import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
export default tseslint.config(
  {ignores:['dist','dist-activity','.__mf__temp','**/.__mf__temp','node_modules','test-results','playwright-report','storybook-static']},
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {files:['src/**/*.ts','src/**/*.tsx'], plugins:{'react-hooks':hooks}, rules: {'react-hooks/rules-of-hooks':'error','react-hooks/exhaustive-deps':'error'}},
  {files:['scripts/*.mjs'], languageOptions:{globals:{process:'readonly'}}}
);
