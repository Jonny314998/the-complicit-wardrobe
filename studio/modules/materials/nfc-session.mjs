// A visit owns a cursor from the moment Materials is opened, including its transition.
// Delivery is cursor based: a slow frame must never make a legitimate scan expire.
export class NfcSession {
 constructor({consume,onState=()=>{},fetcher=globalThis.fetch,now=Date.now,schedule=setTimeout,cancel=clearTimeout}){
  Object.assign(this,{consume,onState});this.fetcher=(...args)=>fetcher(...args);this.now=()=>now();this.schedule=(...args)=>schedule(...args);this.cancel=(...args)=>cancel(...args);this.active=false;this.epoch=0;this.cursor=-1;this.streamId='';this.since=0;this.timer=null;this.controller=null;this.armed=false;
 }
 arm(since=this.now()){this.armController?.abort();this.since=Number(since)||this.now();this.cursor=-1;this.streamId='';this.armed=true;this.boundaryReady=false;this.visitId=crypto.randomUUID();this.preparing=null;this.prepare().catch(()=>{});}
 async prepare(){
  if(this.boundaryReady)return;if(this.preparing)return this.preparing;
  const visit=this.visitId,controller=this.armController=new AbortController(),timeout=this.schedule(()=>controller.abort(),3000);
  const task=(async()=>{const response=await this.fetcher('/api/nfc/arm?visit='+encodeURIComponent(visit),{method:'POST',cache:'no-store',signal:controller.signal});if(!response.ok)throw Error('NFC session '+response.status);const boundary=await response.json();if(visit!==this.visitId)return;this.cursor=boundary.cursor;this.streamId=boundary.streamId;this.since=boundary.since;this.boundaryReady=true;})();
  this.preparing=task;try{return await task;}finally{this.cancel(timeout);if(this.preparing===task)this.preparing=null;}
 }
 setActive(value){this.epoch++;this.active=!!value;this.cancel(this.timer);this.controller?.abort();if(!this.active)return;if(!this.armed)this.arm();this.armed=false;this.poll(this.epoch);}
 stop(){this.setActive(false);}
 async poll(epoch){
  if(!this.active||epoch!==this.epoch)return;
  const controller=this.controller=new AbortController();let timeout=this.schedule(()=>controller.abort(),3000);
  try{
   await this.prepare();if(!this.active||epoch!==this.epoch)return;
   const params=new URLSearchParams({after:String(this.cursor),since:String(this.since),stream:this.streamId});
   const response=await this.fetcher('/api/nfc?'+params,{cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Error('NFC bridge '+response.status);
   const payload=await response.json();if(!this.active||epoch!==this.epoch)return;
   if(this.streamId&&payload.streamId!==this.streamId)this.cursor=-1;
   this.streamId=payload.streamId||this.streamId;this.onState(payload);
   for(const event of payload.events||[]){
    if(!this.active||epoch!==this.epoch)break;
    if(event.sequence<=this.cursor||Date.parse(event.scannedAt)<this.since)continue;
    const accepted=await this.consume({...event,streamId:this.streamId});
    if(accepted===false)break;
    this.cursor=event.sequence;
   }
  }catch(error){if(this.active&&epoch===this.epoch)this.onState({reader:'unavailable',error:error.message});}
  finally{this.cancel(timeout);if(this.active&&epoch===this.epoch)this.timer=this.schedule(()=>this.poll(epoch),320);}
 }
}
