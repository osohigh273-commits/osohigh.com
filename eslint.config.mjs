import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'private_media/**/*', 'public_assets/**/*', 'private_data/**/*']
  },
  firebaseRulesPlugin.configs['flat/recommended']
];
