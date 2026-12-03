import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', 'docs/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['paquetes/compartido/src/**/*.ts', 'paquetes/nucleo/src/**/*.ts'],
    rules: {
      'no-var': 'error',
      'prefer-const': 'error',
      'no-param-reassign': 'error',
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: 'Prohibido en código funcional puro: inyectar marcaTiempo vía ContextoEjecucion.' },
        { name: 'setTimeout', message: 'Prohibido en código funcional puro: los temporizadores pertenecen al Imperative Shell.' },
        { name: 'setInterval', message: 'Prohibido en código funcional puro: los temporizadores pertenecen al Imperative Shell.' },
        { name: 'console', message: 'Prohibido en código funcional puro: delegar logs al consumidorAuditoria.' },
        { name: 'process', message: 'Prohibido en código funcional puro.' },
        { name: 'window', message: 'Prohibido en código funcional puro.' },
        { name: 'document', message: 'Prohibido en código funcional puro.' },
        { name: 'fetch', message: 'Prohibido en código funcional puro.' },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Prohibido en código funcional puro: inyectar IDs/valores desde el Imperative Shell.',
        },
        {
          object: 'crypto',
          property: 'randomUUID',
          message: 'Prohibido en código funcional puro: inyectar IDs desde ContextoEjecucion.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'VariableDeclaration[kind="let"]',
          message: 'Evitar let en paquetes funcionales puros; usar const y transformaciones inmutables.',
        },
        {
          selector: 'ThrowStatement',
          message: 'Prohibido lanzar excepciones en dominio puro; devolver fallo(error) con Resultado<T, E>.',
        },
        {
          selector: 'UnaryExpression[operator="delete"]',
          message: 'Prohibido usar delete; crear una copia nueva del objeto sin la propiedad.',
        },
        {
          selector: 'CallExpression[callee.property.name=/^(push|pop|splice|shift|unshift|sort|reverse)$/]',
          message: 'Prohibido usar métodos mutadores de arreglos en paquetes funcionales puros.',
        },
      ],
    },
  },
);
