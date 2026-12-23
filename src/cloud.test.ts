import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldEnableGoogleSignIn } from './cloud';

test('shouldEnableGoogleSignIn stays off in dev and AI Studio preview hosts, and on for GitHub Pages / prod', () => {
  // Dev session (AI Studio dev server or local vite dev)
  assert.equal(shouldEnableGoogleSignIn(true, 'localhost'), false);
  assert.equal(
    shouldEnableGoogleSignIn(true, 'ais-dev-voungceeb6qgkz2vwjzug7-378957575740.asia-east1.run.app'),
    false,
  );

  // AI Studio shared preview host even in production build
  assert.equal(
    shouldEnableGoogleSignIn(false, 'ais-pre-voungceeb6qgkz2vwjzug7-378957575740.asia-east1.run.app'),
    false,
  );

  // GitHub Pages & custom production domains keep Google Sign-In enabled
  assert.equal(shouldEnableGoogleSignIn(false, 'example.github.io'), true);
  assert.equal(shouldEnableGoogleSignIn(false, 'productlab.app'), true);
  assert.equal(shouldEnableGoogleSignIn(false, 'localhost'), true);
});
