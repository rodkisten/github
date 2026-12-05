import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  inspectComponentExports,
} from '../architecture/component-exports.mjs';

const inspect = source =>
  inspectComponentExports('example.tsx', source);

test('one public component with types and helpers is valid', () => {
  assert.deepEqual(inspect(`
    export interface Props { label: string }
    export const VERSION = 1;
    export function useLabel() { return 'hello'; }
    export function Button(props: Props) {
      return <button>{props.label}</button>;
    }
  `), []);
});

test('multiple public components are rejected', () => {
  const result = inspect(`
    export function Button() { return <button />; }
    export const Input = () => <input />;
  `);

  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'Input');
  assert.equal(result[0].count, 2);
});

test('local declarations exported later are recognized', () => {
  const result = inspect(`
    const Button = () => <button />;
    const Input = () => <input />;
    export { Button, Input };
  `);

  assert.equal(result.length, 1);
});

test('default exports and memo wrappers are recognized', () => {
  const result = inspect(`
    export default function Button() { return <button />; }
    export const Input = memo(() => <input />);
  `);

  assert.equal(result.length, 1);
});

test('export aliases do not count the same component twice', () => {
  assert.deepEqual(inspect(`
    const Button = () => <button />;
    export { Button, Button as PrimaryButton };
    export default Button;
  `), []);
});

test('barrel re-exports are not component declarations', () => {
  assert.deepEqual(inspect(`
    export { Button } from './Button';
    export { Input } from './Input';
  `), []);
});

test('private components are not public exports', () => {
  assert.deepEqual(inspect(`
    const Icon = () => <svg />;
    export const Button = () => <button><Icon /></button>;
  `), []);
});
