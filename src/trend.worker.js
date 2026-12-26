import {analyzeWithReview} from '../shared/order-history.js';
self.onmessage=({data:{id,scope,version,input}})=>{
 const start=performance.now();
 try{self.postMessage({id,scope,version,result:analyzeWithReview(input),computeMs:performance.now()-start});}
 catch(error){self.postMessage({id,scope,version,error:error.message});}
};
