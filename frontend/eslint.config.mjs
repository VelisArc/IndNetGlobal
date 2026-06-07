import nextVitals from 'eslint-config-next/core-web-vitals.js';
import nextTypescript from 'eslint-config-next/typescript.js';

const relaxedRules = {
  '@typescript-eslint/no-explicit-any': 'off',
  '@typescript-eslint/no-unused-vars': [
    'warn',
    {
      argsIgnorePattern: '^_',
      varsIgnorePattern: '^_',
      caughtErrorsIgnorePattern: '^_',
    },
  ],
  'react/no-unescaped-entities': 'off',
  'react-hooks/set-state-in-effect': 'off',
  '@next/next/no-img-element': 'off',
};

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    rules: relaxedRules,
  },
];

export default config;
