import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../src/charting-replica.css',import.meta.url),'utf8');
const ind=readFileSync(new URL('../src/indicators-pro.css',import.meta.url),'utf8');
const chart=readFileSync(new URL('../src/chart.js',import.meta.url),'utf8');
test('ukuran mobile sama screenshot Charting',()=>{
  assert.match(css,/\.v5-legend-title\{font-size:15px;font-weight:600\}/);
  assert.match(css,/\.ohlc-line\{font-size:14px;gap:6px/);
  assert.match(css,/\.v5-mobile-bar \.v5-circle\{width:44px;height:44px/);
  assert.match(css,/\.v5-workspace-pill\{height:44px;font-size:16px\}/);
  assert.match(css,/@media\(min-width:412px\)[\s\S]*?button\.selected\{font-size:20px\}/);
  assert.match(ind,/\.ind-row\.indicator-chip\{min-height:30px;font-size:14px/);
  assert.match(ind,/\.ind-list-toggle\{min-height:28px;[^}]*font-size:13px/);
  assert.match(chart,/innerWidth<=760\?13:12/);
});
