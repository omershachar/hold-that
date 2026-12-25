import { test } from 'node:test';
import assert from 'node:assert/strict';
test('this fails on purpose, to prove that main refuses it', () => assert.equal(1, 2));
