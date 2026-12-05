import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeUiPreferences,DEFAULT_UI_PREFS} from '../src/ui-preferences.js';

test('floating favorites bar is hidden by default and for older saved prefs',()=>{
 assert.equal(DEFAULT_UI_PREFS.showFavoritesBar,false);
 assert.equal(normalizeUiPreferences({}).showFavoritesBar,false);
 assert.equal(normalizeUiPreferences({showFavoritesBar:true}).showFavoritesBar,false,'pre-v2 saved true is migrated to hidden');
 const on=normalizeUiPreferences({favoritesBarVersion:2,showFavoritesBar:true});
 assert.equal(on.showFavoritesBar,true,'user can re-enable it in Chart Settings');
 assert.equal(normalizeUiPreferences(on).showFavoritesBar,true,'re-enabled choice survives a round trip');
});

test('SMC stats badge text is no longer rendered, warnings still are',()=>{
 const src=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.ok(!src.includes('plans · ${'),'no stats badge template');
 assert.ok(src.includes("$('smcNotice').textContent=result.warning||''"));
});
