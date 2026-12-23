// A dedicated, stateless opponent. The dealer sends only a redacted
// snapshot and the public match settings. No full deal ever enters this worker.
import {decide} from './bot.js';
self.onmessage=({data:{id,request}})=>{
 self.postMessage({id,choice:decide(request)});
};
