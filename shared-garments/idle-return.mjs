export function createIdleReturn({delay=15000,now=()=>performance.now(),schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),onIdle}){
 let timer=null,armed=false,last=0;
 function stop(){armed=false;if(timer!==null)cancel(timer);timer=null;}
 function activity(){if(!armed)return;last=now();if(timer!==null)cancel(timer);timer=schedule(check,delay);}
 function check(){if(!armed)return;const remaining=delay-(now()-last);if(remaining>0){timer=schedule(check,remaining);return;}stop();onIdle();}
 return{arm(){armed=true;activity();},activity,stop,get armed(){return armed;},get remaining(){return armed?Math.max(0,delay-(now()-last)):null;}};
}
