(()=>{
 addEventListener('message',event=>{
  if(event.origin!==location.origin||event.source!==parent||event.data?.type!=='atelier:context')return;
  const context=event.data.context;if(!context||context.version!==1)return;
  document.body.dataset.choiceContext=JSON.stringify(context);
  dispatchEvent(new CustomEvent('atelier:context',{detail:context}));
 });
})();
