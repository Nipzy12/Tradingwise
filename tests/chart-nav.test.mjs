import test from 'node:test';
import assert from 'node:assert/strict';
import {zoomRange,scrollRange,NAV_ZOOM_STEP} from '../src/chart-nav.js';

test('chart nav: zoom keeps the right edge and clamps the span',()=>{
 const r={from:100,to:200};
 assert.deepEqual(zoomRange(r,NAV_ZOOM_STEP),{from:120,to:200});
 assert.deepEqual(zoomRange(r,1/NAV_ZOOM_STEP),{from:75,to:200});
 assert.deepEqual(zoomRange({from:0,to:6},10),{from:1,to:6},'minimum 5 bars');
 assert.equal(zoomRange(null,2),null);
});
test('chart nav: scroll moves by a fraction of the visible span',()=>{
 assert.deepEqual(scrollRange({from:100,to:200},-1),{from:80,to:180});
 assert.deepEqual(scrollRange({from:100,to:200},1),{from:120,to:220});
 assert.deepEqual(scrollRange({from:0,to:2},1),{from:1,to:3},'at least one bar');
});
