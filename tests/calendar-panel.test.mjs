import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {normalizeCalendarFilters,DEFAULT_CAL_FILTERS,filterCalendarEvents,matchesCalendarFilters,impactTier,impactLabel,parseCalendarNumber,lowerIsBetter,actualTone,actualText,valueText} from '../src/calendar-panel-model.js';
import {normalizeUiPreferences} from '../src/ui-preferences.js';

const ev=(currency,impact,extra={})=>({title:'X',currency,country:currency,time:1000,impact,actual:null,forecast:null,previous:null,...extra});

test('calendar filters: defaults, normalisation and persistence in UI prefs',()=>{
 assert.deepEqual(DEFAULT_CAL_FILTERS,{impact:'medium',currency:'all'});
 assert.deepEqual(normalizeCalendarFilters(null),{impact:'medium',currency:'all'});
 assert.deepEqual(normalizeCalendarFilters({impact:'high',currency:'major'}),{impact:'high',currency:'major'});
 assert.deepEqual(normalizeCalendarFilters({impact:'x',currency:'eur'}),{impact:'medium',currency:'all'});
 assert.deepEqual(normalizeUiPreferences({}).calendarFilters,{impact:'medium',currency:'all'});
 assert.deepEqual(normalizeUiPreferences({calendarFilters:{impact:'all',currency:'usd'}}).calendarFilters,{impact:'all',currency:'usd'});
});

test('calendar filters: impact and currency',()=>{
 const items=[ev('USD','High'),ev('EUR','Medium'),ev('GBP','Low'),ev('JPY','Holiday'),ev('AUD','High'),ev('usd','Low')];
 assert.equal(filterCalendarEvents(items,{impact:'all',currency:'all'}).length,6);
 assert.deepEqual(filterCalendarEvents(items,{impact:'high',currency:'all'}).map(e=>e.currency),['USD','AUD']);
 assert.deepEqual(filterCalendarEvents(items,{impact:'medium',currency:'all'}).map(e=>e.currency),['USD','EUR','AUD']);
 assert.deepEqual(filterCalendarEvents(items,{impact:'all',currency:'usd'}).map(e=>e.currency),['USD','usd']);
 assert.deepEqual(filterCalendarEvents(items,{impact:'all',currency:'major'}).map(e=>e.currency),['USD','EUR','GBP','JPY','usd']);
 assert.deepEqual(filterCalendarEvents(items,{impact:'medium',currency:'major'}).map(e=>e.currency),['USD','EUR']);
 assert.equal(matchesCalendarFilters({country:'USD',impact:'High'},{impact:'high',currency:'usd'}),true,'falls back to country');
 assert.deepEqual(filterCalendarEvents(null,{}),[]);
});

test('impact tiers and labels',()=>{
 assert.equal(impactTier('High'),'high');assert.equal(impactTier('Medium'),'medium');
 assert.equal(impactTier('Low'),'low');assert.equal(impactTier('Holiday'),'low');assert.equal(impactTier(undefined),'low');
 assert.equal(impactLabel('High'),'Tinggi');assert.equal(impactLabel('Medium'),'Sedang');assert.equal(impactLabel('Low'),'Rendah');assert.equal(impactLabel('Holiday'),'Libur');
});

test('number parsing with units',()=>{
 assert.equal(parseCalendarNumber('4.0%'),4);
 assert.equal(parseCalendarNumber('23.9K'),23900);
 assert.equal(parseCalendarNumber('-25.5B'),-25.5e9);
 assert.equal(parseCalendarNumber('3340.2B'),3340.2e9);
 assert.equal(parseCalendarNumber('-1.355M'),-1.355e6);
 assert.equal(parseCalendarNumber('1.2T'),1.2e12);
 assert.equal(parseCalendarNumber('1,234.5'),1234.5);
 assert.equal(parseCalendarNumber('<0.25%'),0.25);
 assert.equal(parseCalendarNumber('107.78'),107.78);
 assert.equal(parseCalendarNumber(5),5);
 for(const v of [null,undefined,'','–','Segera','abc','1.2.3','NaN'])assert.equal(parseCalendarNumber(v),null,String(v));
});

test('actual vs forecast tone, with lower-is-better indicators',()=>{
 assert.equal(actualTone({title:'Non-Farm Employment Change',actual:'23.9K',forecast:'1.3K'}),'better');
 assert.equal(actualTone({title:'CPI y/y',actual:'2.9%',forecast:'3.1%'}),'worse');
 assert.equal(actualTone({title:'Unemployment Rate',actual:'4.0%',forecast:'4.1%'}),'better');
 assert.equal(actualTone({title:'Unemployment Rate',actual:'4.3%',forecast:'4.1%'}),'worse');
 assert.equal(actualTone({title:'Initial Jobless Claims',actual:'210K',forecast:'225K'}),'better');
 assert.equal(actualTone({title:'Claimant Count Change',actual:'30.1K',forecast:'20.0K'}),'worse');
 assert.equal(actualTone({title:'EIA Crude Oil Stocks Change',actual:'-1.2M',forecast:'0.5M'}),'better');
 assert.equal(actualTone({title:'GDP q/q',actual:'0.2%',forecast:'0.2%'}),'neutral','equal');
 assert.equal(actualTone({title:'GDP q/q',actual:'0.2%',forecast:null}),'neutral','no forecast');
 assert.equal(actualTone({title:'GDP q/q',actual:null,forecast:'0.2%'}),'neutral','no actual');
 assert.equal(lowerIsBetter('Employment Change'),false);
 assert.equal(lowerIsBetter('Unemployment Change'),true);
});

test('aktual text: value, Segera for future, dash for past',()=>{
 assert.equal(actualText({actual:'4.0%',time:10},100),'4.0%');
 assert.equal(actualText({actual:null,time:200},100),'Segera');
 assert.equal(actualText({actual:'',time:50},100),'–');
 assert.equal(valueText(null),'–');assert.equal(valueText(' '),'–');assert.equal(valueText('1.3K'),'1.3K');
});

test('calendar panel markup: filter bar, cards, scoped CSS, API untouched',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),css=readFileSync(new URL('../src/calendar-panel.css',import.meta.url),'utf8');
 for(const k of ['all','high','medium'])assert.match(html,new RegExp('data-cal-impact="'+k+'"'));
 for(const k of ['all','usd','major'])assert.match(html,new RegExp('data-cal-currency="'+k+'"'));
 assert.match(html,/href="\.\/src\/calendar-panel\.css"/);
 assert.match(app,/class="cal-row1"/);assert.match(app,/class="cal-row3"/);assert.match(app,/cal-badge-/);assert.doesNotMatch(app,/' · Dampak '\+/);
 assert.match(css,/--cal-high:#ef4444;--cal-medium:#f59e0b;--cal-low:#334155/);
 assert.match(css,/border-left:3px solid/);
 for(const rule of css.replace(/\/\*[\s\S]*?\*\//g,'').split('}').map(r=>r.trim()).filter(Boolean)){const sel=rule.split('{')[0].trim();if(sel)assert.match(sel,/#calendarView|#calendarRows/,sel)}
 assert.match(readFileSync(new URL('../src/market.js',import.meta.url),'utf8'),/EDGE_ORIGIN\+'\/api\/calendar'/);
});
