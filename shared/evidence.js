// Wilson score intervals for descriptive historical frequencies. Serial dependence
// means they should not be read as calibrated trade probabilities.
export function interval(wins,total){
 if(!total)return [null,null];
 const z=1.96,p=wins/total,d=1+z*z/total,center=(p+z*z/(2*total))/d;
 const margin=z*Math.sqrt(p*(1-p)/total+z*z/(4*total*total))/d;
 return [Math.max(0,center-margin),Math.min(1,center+margin)];
}
export function directionEvidence(review,direction){
 const sample=review.combined.byDirection[direction];
 if(!sample)return null;
 if(sample.count<30)return {count:sample.count,summary:'同方向历史检验仅 '+sample.count+' 次，证据不足'};
 const baseline=direction==='up'?review.upFraction:review.downFraction;
 const [lower,upper]=interval(sample.hits,sample.count);
 const summary=sample.accuracy<=baseline?'同向命中率未超过该方向自然出现频率':
  lower<=baseline?'同向命中率高于基线，但区间仍覆盖基线':'同向历史命中率区间高于基线';
 return {count:sample.count,summary,baseline,lower,upper,accuracy:sample.accuracy};
}
