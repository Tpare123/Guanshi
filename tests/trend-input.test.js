import test from 'node:test';
import assert from 'node:assert/strict';
import {analysisBars,historyCompatible,candleVersion} from '../shared/trend-input.js';
const bar=(time,close=100)=>({time,open:close,high:close+1,low:close-1,close,volume:10,confirmed:true});
const data=(bars,source='OKX',actualAdjustment='none')=>({bars,source,actualAdjustment});
test('Late historical replies never overwrite a chart candle or append future bars',()=>{
 const current=data([bar(120,120),bar(180,121)]),old=data([bar(60),bar(120),bar(180),bar(240)]);
 assert.deepEqual(analysisBars(current,old),[bar(60),bar(120,120),bar(180,121)]);
});
test('Sources and adjustment bases cannot mix, including a corporate action rebase',()=>{
 const current=data([bar(120),bar(180)],'腾讯财经','qfq');
 assert.equal(historyCompatible(data([bar(60)],'东方财富','qfq'),current),false);
 assert.equal(historyCompatible(data([bar(60)],'腾讯财经','none'),current),false);
 assert.equal(historyCompatible(data([bar(60),bar(120,110)],'腾讯财经','qfq'),current),false);
 assert.equal(analysisBars(current,data([bar(60)],'OKX')).length,2);
});
test('Candle generation includes confirmation and complete OHLCV, not only last price',()=>{
 const a=data([bar(60)]),b=structuredClone(a);b.bars[0].confirmed=false;
 assert.notEqual(candleVersion(a),candleVersion(b));b.bars[0].confirmed=true;b.bars[0].high++;
 assert.notEqual(candleVersion(a),candleVersion(b));
});
