import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const relaxedRules = {
  '@typescript-eslint/no-explicit-any': 'off',
  '@typescript-eslint/no-unused-vars': 'off',
  'react/no-unescaped-entities': 'off',
  'react-hooks/exhaustive-deps': 'off',
  'react-hooks/set-state-in-effect': 'off',
  '@next/next/no-img-element': 'off',
};

const config = [
  {
    ignores: [
      '.next/**',
      '.open-next/**',
      '.vercel/**',
      '.wrangler/**',
      'node_modules/**',
      'out/**',
      'next-env.d.ts',
    ],
  },
  ...compat.extends('next/core-web-vitals', 'next/typescript'),
  {
    rules: relaxedRules,
  },
];

export default config;
