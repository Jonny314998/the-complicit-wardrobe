// Footfall phase follows distance travelled, so looking around cannot affect it.
export class WalkingGait {
 phase=0;
 strength=0;
 height=0;
 sway=0;
 pitch=0;
 contactPhase=0;
 contacts=[];
 pace(){return 1-.12*Math.cos(this.phase*2);}
 update(distance,dt){
  const advance=distance/.62*Math.PI,previous=Math.floor((this.contactPhase-Math.PI*.75)/Math.PI);
  this.contactPhase+=advance;this.contacts.length=0;
  const current=Math.floor((this.contactPhase-Math.PI*.75)/Math.PI);
  for(let index=previous+1;index<=current;index++)this.contacts.push({foot:index%2});
  this.phase=(this.phase+advance)%(Math.PI*2);
  const motion=Math.min(1,distance/Math.max(.001,dt*.95));
  this.strength+=(motion-this.strength)*(1-Math.exp(-8*dt));
  this.height=Math.sin(this.phase*2)*.014*this.strength;
  this.sway=Math.sin(this.phase)*.003*this.strength;
  this.pitch=Math.sin(this.phase*2+Math.PI/3)*.0012*this.strength;
  return this.contacts;
 }
 reset(){this.strength=this.height=this.sway=this.pitch=0;this.contacts.length=0;}
}
