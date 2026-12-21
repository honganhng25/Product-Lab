import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectIsMac,
  formatShortcut,
  formatTooltip,
  matchEditorShortcut,
  createHistory,
  pushHistory,
  undoHistory,
  redoHistory,
  canUndo,
  canRedo,
  normalizeLinkUrl,
  markdownToEditorHtml,
  htmlToPlainText,
  isHtmlEmpty,
  computeOverflowTier,
} from './richText';

test('detectIsMac distinguishes macOS/iOS from Windows/Linux', () => {
  assert.equal(detectIsMac({ platform: 'MacIntel', userAgent: '' }), true);
  assert.equal(detectIsMac({ platform: 'Win32', userAgent: '' }), false);
  assert.equal(detectIsMac({ platform: 'Linux x86_64', userAgent: '' }), false);
});

test('formatShortcut & formatTooltip produce OS-native shortcuts', () => {
  assert.equal(formatShortcut('bold', true), '⌘B');
  assert.equal(formatShortcut('bold', false), 'Ctrl+B');
  assert.equal(formatShortcut('strikethrough', true), '⌘⇧X');
  assert.equal(formatShortcut('strikethrough', false), 'Ctrl+Shift+X');
  assert.equal(formatShortcut('clearFormatting', true), '⌘\\');
  assert.equal(formatShortcut('clearFormatting', false), 'Ctrl+\\');
  assert.equal(formatShortcut('redo', true), '⌘⇧Z');
  assert.equal(formatShortcut('redo', false), 'Ctrl+Y');
  assert.equal(formatTooltip('Bold', 'bold', true), 'Bold (⌘B)');
  assert.equal(formatTooltip('Bold', 'bold', false), 'Bold (Ctrl+B)');
});

test('matchEditorShortcut matches core inline, link, clear, and history shortcuts on Mac and Windows', () => {
  const mac = (key: string, extra: Partial<Parameters<typeof matchEditorShortcut>[0]> = {}) =>
    matchEditorShortcut({ key, metaKey: true, ctrlKey: false, shiftKey: false, altKey: false, ...extra }, true);
  const win = (key: string, extra: Partial<Parameters<typeof matchEditorShortcut>[0]> = {}) =>
    matchEditorShortcut({ key, metaKey: false, ctrlKey: true, shiftKey: false, altKey: false, ...extra }, false);

  assert.equal(mac('b'), 'bold');
  assert.equal(mac('i'), 'italic');
  assert.equal(mac('u'), 'underline');
  assert.equal(mac('x', { shiftKey: true }), 'strikethrough');
  assert.equal(mac('k'), 'link');
  assert.equal(mac('\\', { code: 'Backslash' }), 'clearFormatting');
  assert.equal(mac('z'), 'undo');
  assert.equal(mac('z', { shiftKey: true }), 'redo');

  assert.equal(win('b'), 'bold');
  assert.equal(win('i'), 'italic');
  assert.equal(win('u'), 'underline');
  assert.equal(win('x', { shiftKey: true }), 'strikethrough');
  assert.equal(win('k'), 'link');
  assert.equal(win('\\', { code: 'Backslash' }), 'clearFormatting');
  assert.equal(win('z'), 'undo');
  assert.equal(win('z', { shiftKey: true }), 'redo');
  assert.equal(win('y'), 'redo');

  // Unmodified key should not trigger shortcuts
  assert.equal(
    matchEditorShortcut({ key: 'b', metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }, true),
    null,
  );
});

test('deterministic history stack tracks undo/redo and disabled states accurately', () => {
  let h = createHistory('<p>Initial</p>');
  assert.equal(canUndo(h), false);
  assert.equal(canRedo(h), false);

  // Duplicate push is ignored
  h = pushHistory(h, '<p>Initial</p>');
  assert.equal(canUndo(h), false);

  h = pushHistory(h, '<p><strong>Initial</strong></p>');
  assert.equal(canUndo(h), true);
  assert.equal(canRedo(h), false);

  h = pushHistory(h, '<p><strong>Initial</strong> edit</p>');
  const u1 = undoHistory(h);
  assert.equal(u1.html, '<p><strong>Initial</strong></p>');
  assert.equal(canUndo(u1.state), true);
  assert.equal(canRedo(u1.state), true);

  const r1 = redoHistory(u1.state);
  assert.equal(r1.html, '<p><strong>Initial</strong> edit</p>');
  assert.equal(canRedo(r1.state), false);

  // Editing after undo clears forward redo branch
  const branched = pushHistory(u1.state, '<p>Different branch</p>');
  assert.equal(canRedo(branched), false);
  assert.equal(canUndo(branched), true);
});

test('normalizeLinkUrl prefixes domains and rejects unsafe schemes', () => {
  assert.equal(normalizeLinkUrl('example.com/docs'), 'https://example.com/docs');
  assert.equal(normalizeLinkUrl('https://productlab.app'), 'https://productlab.app');
  assert.equal(normalizeLinkUrl('mailto:team@example.com'), 'mailto:team@example.com');
  assert.equal(normalizeLinkUrl('javascript:alert(1)'), null);
  assert.equal(normalizeLinkUrl('data:text/html,hi'), null);
  assert.equal(normalizeLinkUrl('   '), null);
});

test('markdownToEditorHtml, htmlToPlainText, and isHtmlEmpty preserve content and detect empty states', () => {
  const html = markdownToEditorHtml('## Product Discovery\n\nTalk to **users** and link [[Value Proposition]].');
  assert.ok(html.includes('<h2>Product Discovery</h2>'));
  assert.ok(html.includes('<strong>users</strong>'));
  assert.ok(html.includes('[[Value Proposition]]'));

  const plain = htmlToPlainText(html);
  assert.ok(plain.includes('Product Discovery'));
  assert.ok(plain.includes('[[Value Proposition]]'));

  assert.equal(isHtmlEmpty(''), true);
  assert.equal(isHtmlEmpty('<p><br></p>'), true);
  assert.equal(isHtmlEmpty('<div>&nbsp;</div>'), true);
  assert.equal(isHtmlEmpty('<p>Hello</p>'), false);
  assert.equal(isHtmlEmpty('<ul class="rte-checklist" data-checklist="true"><li><input type="checkbox"></li></ul>'), false);
});

test('computeOverflowTier selects full, compact, or minimal layout by toolbar width', () => {
  assert.equal(computeOverflowTier(620), 'full');
  assert.equal(computeOverflowTier(480), 'compact');
  assert.equal(computeOverflowTier(360), 'minimal');
});
