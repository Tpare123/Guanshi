import test from 'node:test';import assert from 'node:assert/strict';
import {sma,ema,boll,macd,kdj,rsi} from '../shared/indicators.js';
test('MA warmup and rolling values match hand calculation',()=>assert.deepEqual(sma([1,2,3,4,5],3),[null,null,2,3,4]));
test('EMA seeds first close and applies multiplier',()=>assert.deepEqual(ema([10,12,14],3),[10,11,12.5]));
test('BOLL uses population standard deviation',()=>{const b=boll([1,2,3],3,2)[2];assert.equal(b.mid,2);assert.ok(Math.abs(b.upper-(2+2*Math.sqrt(2/3)))<1e-12);assert.equal(boll([5,5,5],3,2)[2].lower,5);});
test('MACD market profiles differ only by histogram multiplier',()=>{const a=macd([1,2,4,3],2,3,2,2),b=macd([1,2,4,3],2,3,2,1);assert.equal(a[0].hist,0);a.forEach((x,i)=>{assert.equal(x.hist,b[i].hist*2);assert.equal(x.dif,b[i].dif);});assert.ok(Math.abs(b[1].dif-1/6)<1e-12);});
test('KDJ handles flat candles and matches recursive calculation',()=>{const rows=[{high:10,low:0,close:10},{high:10,low:0,close:0}];const k=kdj(rows,9,3,3);assert.ok(Math.abs(k[0].k-200/3)<1e-10);assert.ok(Math.abs(k[0].d-500/9)<1e-10);assert.equal(kdj([{high:5,low:5,close:5}],9,3,3)[0].j,50);});
test('RSI: rising 100, falling 0, flat 50; OKX Wilder seed warmup',()=>{assert.equal(rsi([1,2,3,4],2,'okx')[2],100);assert.equal(rsi([4,3,2,1],2,'okx')[2],0);assert.equal(rsi([1,1,1],2,'okx')[2],50);assert.equal(rsi([1,2],2,'okx')[1],null);assert.equal(rsi([1,2],6,'cn')[1],100);assert.ok(Math.abs(rsi([10,12,11],2,'okx')[2]-200/3)<1e-10);});
