// Only consecutive, fresh camera observations can confirm withdrawal.
export function createWithdrawalConfirmation(delay=1600){
  let armed=false, absentSince=null, lastObservation=null, confirmed=false;
  return {
    arm(){if(!confirmed)armed=true},
    observe(hasHand,now){
      if(confirmed)return false;
      if(lastObservation!==null&&now-lastObservation>500)absentSince=null;
      lastObservation=now;
      if(hasHand){absentSince=null;return false}
      if(!armed)return false;
      if(absentSince===null)absentSince=now;
      if(now-absentSince<delay)return false;
      confirmed=true;return true;
    }
  };
}
