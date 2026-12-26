import {analyzeWithReview} from '../shared/order-history.js';
self.onmessage=({data:input})=>{
 try{self.postMessage({result:analyzeWithReview(input)});}
 catch(e){self.postMessage({error:e.message});}
};