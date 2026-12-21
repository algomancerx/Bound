import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const LAYOUT_DIR = path.resolve('modules/bound-widgets/android/src/main/res/layout');
const XML_DIR = path.resolve('modules/bound-widgets/android/src/main/res/xml');

const REMOTEVIEWS_ALLOWLIST = new Set([
  'FrameLayout',
  'LinearLayout',
  'RelativeLayout',
  'GridLayout',
  'AdapterViewFlipper',
  'GridView',
  'ListView',
  'StackView',
  'ViewFlipper',
  'AnalogClock',
  'Button',
  'Chronometer',
  'ImageButton',
  'ImageView',
  'ProgressBar',
  'TextClock',
  'TextView',
  // API 31+
  'CheckBox',
  'RadioButton',
  'RadioGroup',
  'Switch',
]);

function stripXmlComments(xml: string): string {
  return xml.replace(/<!--[\s\S]*?-->/g, '');
}

test('all bound_*.xml RemoteViews layouts only use allowlisted view tags and forbid ?attr/ and style=', () => {
  const files = fs
    .readdirSync(LAYOUT_DIR)
    .filter((f) => f.startsWith('bound_') && f.endsWith('.xml'))
    .sort();

  assert.ok(files.length >= 3, `Expected at least 3 bound_*.xml layouts, found ${files.length}`);

  for (const file of files) {
    const fullPath = path.join(LAYOUT_DIR, file);
    const content = stripXmlComments(fs.readFileSync(fullPath, 'utf8'));

    // Find every opening XML tag (excluding <?xml ...?> and closing </...>)
    const tagMatches = content.matchAll(/<([A-Za-z][A-Za-z0-9._$]*)\b/g);
    const disallowed: string[] = [];
    for (const match of tagMatches) {
      const tag = match[1];
      if (!REMOTEVIEWS_ALLOWLIST.has(tag)) {
        disallowed.push(tag);
      }
    }
    assert.deepEqual(
      disallowed,
      [],
      `${file} contains disallowed RemoteViews tag(s): ${disallowed.join(', ')}`
    );

    assert.equal(
      /\?attr\//.test(content),
      false,
      `${file} must not reference ?attr/ theme attributes in RemoteViews`
    );

    assert.equal(
      /\bstyle\s*=/.test(content),
      false,
      `${file} must not use style= attributes in RemoteViews`
    );
  }
});

test('all bound_*_info.xml appwidget-provider descriptors declare existing initialLayout and previewLayout', () => {
  const files = fs
    .readdirSync(XML_DIR)
    .filter((f) => f.startsWith('bound_') && f.endsWith('_info.xml'))
    .sort();

  assert.ok(files.length >= 2, `Expected at least 2 provider XMLs, found ${files.length}`);

  for (const file of files) {
    const fullPath = path.join(XML_DIR, file);
    const content = stripXmlComments(fs.readFileSync(fullPath, 'utf8'));

    const initialMatch = content.match(/android:initialLayout="@layout\/([A-Za-z0-9_]+)"/);
    assert.ok(initialMatch, `${file} must declare android:initialLayout="@layout/..."`);
    const initialLayoutFile = path.join(LAYOUT_DIR, `${initialMatch[1]}.xml`);
    assert.equal(
      fs.existsSync(initialLayoutFile),
      true,
      `${file} initialLayout target does not exist: ${initialLayoutFile}`
    );

    const previewMatch = content.match(/android:previewLayout="@layout\/([A-Za-z0-9_]+)"/);
    assert.ok(previewMatch, `${file} must declare android:previewLayout="@layout/..."`);
    const previewLayoutFile = path.join(LAYOUT_DIR, `${previewMatch[1]}.xml`);
    assert.equal(
      fs.existsSync(previewLayoutFile),
      true,
      `${file} previewLayout target does not exist: ${previewLayoutFile}`
    );
  }
});
