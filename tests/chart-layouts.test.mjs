import test from 'node:test';
import assert from 'node:assert/strict';
import {CHART_LAYOUTS,LAYOUT_GROUPS,layoutById,normalizeChartLayout,normalizeLayoutSync,layoutPreviewRects,logicalToTime,timeToLogical,syncedRange,barAtTime,MAX_PANELS} from '../src/chart-layouts.js';
import {normalizeUiPreferences} from '../src/ui-preferences.js';
test('layouts: 1, 2, 3, 4, 6, 8 panels; every panel has a grid area; previews match',()=>{
 assert.deepEqual(LAYOUT_GROUPS.map(g=>layoutById(g[0]).n),[1,2,3,4,6,8]);
 assert.equal(LAYOUT_GROUPS.flat().length,CHART_LAYOUTS.length);
 for(const l of CHART_LAYOUTS){assert.ok(l.n<=MAX_PANELS);const cells=l.areas.join(' ').split(' ');for(let i=0;i<l.n;i++)assert.ok(cells.includes('p'+i),l.id+' p'+i);
  const r=layoutPreviewRects(l);assert.equal(r.length,l.n);for(const x of r)assert.ok(x.x>=0&&x.y>=0&&x.x+x.w<=18.01&&x.y+x.h<=18.01)}
 assert.deepEqual(layoutPreviewRects(layoutById('3l'))[0],{x:0,y:0,w:8.25,h:18},'big left panel spans both rows');
 assert.equal(normalizeChartLayout('99'),'1');assert.equal(normalizeChartLayout('4'),'4');
});
test('layout prefs persist with defaults',()=>{
 assert.deepEqual(normalizeLayoutSync(null),{symbol:false,interval:false,crosshair:true,time:false,range:false});
 assert.deepEqual(normalizeLayoutSync({symbol:true,crosshair:false,junk:1}),{symbol:true,interval:false,crosshair:false,time:false,range:false});
 const p=normalizeUiPreferences({chartLayout:'6',layoutSync:{interval:true}});assert.equal(p.chartLayout,'6');assert.equal(p.layoutSync.interval,true);
 assert.equal(normalizeUiPreferences({}).chartLayout,'1');assert.equal(normalizeUiPreferences({}).showEconBadges,true);
});
test('time sync maths across intervals',()=>{
 const h=[0,1,2,3,4,5,6,7,8,9].map(i=>i*3600),m15=Array.from({length:40},(_,i)=>i*900);
 assert.equal(logicalToTime(h,4.5,3600),4.5*3600);assert.equal(logicalToTime(h,12,3600),12*3600,'extrapolated past the last bar');
 assert.equal(timeToLogical(m15,7200,900),8);assert.equal(timeToLogical(m15,39*900+1800,900),41);
 const r=syncedRange({src:{from:2,to:6},srcTimes:h,srcPeriod:3600,dstTimes:m15,dstPeriod:900,dstRange:{from:0,to:10},mode:'time'});
 assert.deepEqual(r,{from:14,to:24},'Waktu: same right-edge time, own span');
 assert.deepEqual(syncedRange({src:{from:2,to:6},srcTimes:h,srcPeriod:3600,dstTimes:m15,dstPeriod:900,dstRange:{from:0,to:10},mode:'range'}),{from:8,to:24},'Rentang tanggal: same dates on both edges');
 assert.equal(barAtTime(m15.map(t=>({time:t})),1000).time,900);assert.equal(barAtTime([{time:5}],1),null);
});
