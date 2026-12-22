import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', 'coverage/'] },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // O código ainda usa `any` em muitos pontos (mocks, respostas externas).
      // Ligar esta regra é um trabalho à parte.
      '@typescript-eslint/no-explicit-any': 'off',
      // `const { senha, ...resto } = obj` e nomes com "_" são descartes de propósito.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { ignoreRestSiblings: true, argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
