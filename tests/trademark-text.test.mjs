import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const visible=html.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<style[\s\S]*?<\/style>/g,'');
const text=[...visible.matchAll(/>([^<>]+)</g)].map(m=>m[1]).join('\n');
const attrs=[...visible.matchAll(/(?:placeholder|aria-label|title|content)="([^"]*)"/g)].map(m=>m[1]).join('\n');

test('UI text uses Tradingwise names instead of Pine/Supercharts/TradingView™',()=>{
 assert.ok(text.includes('Tradingwise Workspace • LUMAVUN'));
 assert.ok(/data-panel="pine">Script Editor /.test(html));
 assert.ok(/data-ai-tab="pine"[^>]*>Chart Script</.test(html));
 assert.ok(text.includes('sintaks skrip indikator Tradingwise'));
 for(const bad of [/Pine/,/Supercharts/,/TradingView™/]){assert.ok(!bad.test(text),'visible text: '+bad);assert.ok(!bad.test(attrs),'attributes: '+bad);}
});

test('canvas engine sendiri, tanpa library chart pihak ketiga',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.ok(app.includes('LM Chart Engine'),'status bar engine label');
 assert.ok(!html.includes('lightweight-charts'),'no CDN library chart');
 const notices=readFileSync(new URL('../THIRD_PARTY_NOTICES.md',import.meta.url),'utf8');
 assert.ok(notices.includes('LM Chart Engine')&&!notices.includes('Lightweight Charts'));
});
