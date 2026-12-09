import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccount,openPosition,placePendingOrder,modifyPendingOrder,modifyPositionLevels,levelSideError,pnlAtLevel,styledChartMarkers} from '../src/paper-trading.js';
import {editEstimate,readEditForm,positionEditHtml} from '../src/position-edit.js';
import {overlayItems,levelText} from '../src/paper-chart-overlay.js';

const priceOf=()=>3760;
test('side rule for TP/SL vs entry (drag-to-create + Edit Posisi)',()=>{
 assert.equal(levelSideError('buy',3760,'tp',3775),null);
 assert.equal(levelSideError('buy',3760,'tp',3750),'TP harus di atas entry untuk Long');
 assert.equal(levelSideError('buy',3760,'sl',3770),'SL harus di bawah entry untuk Long');
 assert.equal(levelSideError('sell',3760,'tp',3770),'TP harus di bawah entry untuk Short');
 assert.equal(levelSideError('sell',3760,'sl',3750),'SL harus di atas entry untuk Short');
 assert.equal(levelSideError('sell',3760,'sl',3770),null);
 assert.equal(levelSideError('buy',3760,'tp',3760),'TP harus di atas entry untuk Long','equal to entry is not valid');
});
test('estimated P&L at a level uses the position size (quote currency)',()=>{
 const item={side:'buy',qty:0.5,entry:3760};
 assert.equal(pnlAtLevel(item,3775),7.5);
 assert.equal(pnlAtLevel({side:'sell',qty:0.5,entry:3760},3775),-7.5);
 assert.equal(pnlAtLevel(item,''),null);
});
test('Edit Posisi estimate + form read',()=>{
 const item={kind:'position',side:'buy',qty:0.5,entry:3760};
 assert.deepEqual(editEstimate(item,'tp','',{tick:0.01}),{state:'empty',text:'Belum diatur',pnl:null});
 const ok=editEstimate(item,'tp','3775',{tick:0.01});
 assert.equal(ok.state,'ok');assert.equal(ok.text,'Estimasi +$7.50 · 1500 tick');
 assert.equal(editEstimate(item,'sl','3750',{tick:0.01}).text,'Estimasi -$5.00 · 1000 tick');
 assert.equal(editEstimate(item,'sl','3770').state,'error');
 assert.equal(editEstimate(item,'tp','abc').text,'Take profit tidak valid');
 assert.deepEqual(readEditForm(item,{tp:'3775',sl:''}),{tp:3775,sl:null});
 assert.throws(()=>readEditForm(item,{tp:'3700',sl:''}),/TP harus di atas entry/);
 // Pending order: TP/SL are checked against the edited order price.
 const order={kind:'order',side:'buy',qty:1,entry:3700};
 assert.deepEqual(readEditForm(order,{price:'3720',tp:'3730',sl:'3710'}),{tp:3730,sl:3710,price:3720});
 assert.throws(()=>readEditForm(order,{price:'3720',tp:'3715',sl:''}),/TP harus di atas/);
});
test('modifyPendingOrder keeps the Limit/Stop rule against the live price',()=>{
 const acc=createAccount(10000);
 const o=placePendingOrder(acc,{symbol:'X',type:'buy_limit',qty:1,price:3700,leverage:1},priceOf);
 modifyPendingOrder(acc,o.id,{price:3710,tp:3750,sl:3690},priceOf);
 assert.equal(acc.orders[0].price,3710);assert.equal(acc.orders[0].tp,3750);assert.equal(acc.orders[0].sl,3690);
 assert.throws(()=>modifyPendingOrder(acc,o.id,{price:3770},priceOf),/Buy Limit harus di bawah/);
 assert.throws(()=>modifyPendingOrder(acc,o.id,{tp:3705},priceOf),/Take profit harus di atas/);
 modifyPendingOrder(acc,o.id,{tp:null,sl:null},priceOf);assert.equal(acc.orders[0].tp,null);assert.equal(acc.orders[0].sl,null);
 assert.equal(modifyPendingOrder(acc,'nope',{},priceOf),null);
});
test('overlay items group markers per position; level label text',()=>{
 const acc=createAccount(10000);
 const p=openPosition(acc,{symbol:'X',side:'buy',qty:0.01,price:3760,tp:3775,sl:null,leverage:1},priceOf);
 const fmt=(pos,m)=>{const v=(m-pos.entry)*pos.qty;return (v<0?'-$':'+$')+Math.abs(v).toFixed(2)};
 const markers=styledChartMarkers(acc,'X',3759,{},fmt);
 assert.ok(markers.every(m=>m.id===p.id));
 const items=overlayItems(markers,acc.positions);
 assert.equal(items.length,1);assert.equal(items[0].entryLabel,'Sim LONG 0.01 -$0.01');assert.equal(items[0].tpPnl,'+$0.15');assert.equal(items[0].sl,null,'SL handle shown when no SL');
 assert.equal(levelText('tp','3,775.00','+$10.78'),'TP 3,775.00 (+$10.78)');
 modifyPositionLevels(acc,p.id,{tp:null});
 assert.equal(overlayItems(styledChartMarkers(acc,'X',3759,{},fmt),acc.positions)[0].tp,null);
 assert.deepEqual(overlayItems(styledChartMarkers(acc,'X',3759,{positions:false},fmt),acc.positions),[],'positions off → no overlay');
});
test('Edit Posisi markup: entry, TP/SL steppers, clear buttons, Simpan',()=>{
 const html=positionEditHtml({item:{kind:'position',id:'P1',side:'buy',qty:0.01,entry:3760,tp:3775,sl:null,label:'XAUUSD'},mark:3761,format:v=>Number(v).toFixed(2)});
 for(const s of ['Entry','3760.00','data-pe-step="tp"','data-pe-step="sl"','data-pe-clear="tp"','data-pe-clear="sl"','data-pe-save','Take Profit (TP)','Stop Loss (SL)','value="3775"'])assert.ok(html.includes(s),s);
 assert.ok(!html.includes('data-pe-input="price"'),'positions have no order-price field');
 const order=positionEditHtml({item:{kind:'order',id:'O1',side:'sell',qty:1,entry:3800,tp:null,sl:null,label:'XAUUSD',typeLabel:'SELL LIMIT'},mark:3761,format:String});
 assert.ok(order.includes('data-pe-input="price"')&&order.includes('SELL LIMIT'));
});
