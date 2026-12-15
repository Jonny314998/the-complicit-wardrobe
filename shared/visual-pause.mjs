let sequence=0;
export function pauseBackground(){
 const token='stitched-overlay-'+Date.now()+'-'+(++sequence),windows=[];let root=window;
 try{if(top.location.origin===location.origin)root=top;}catch{}
 function visit(view){try{view.Experience?.setVisualPaused(token,true);windows.push(view);for(let i=0;i<view.frames.length;i++)visit(view.frames[i]);}catch{}}
 visit(root);return()=>{for(const view of windows)try{view.Experience?.setVisualPaused(token,false);}catch{}};
}
