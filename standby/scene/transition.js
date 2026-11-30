import { timing } from "./config.js";
export function transition(outgoing, incoming, glass, returning, reduced) {
  const duration = timing(reduced ? "--reduced-ms" : returning ? "--return-ms" : "--enter-ms");
  const options = { duration, fill: "forwards", easing: "ease-in-out" };
  const animations = reduced ? [
    outgoing.animate([{opacity:1},{opacity:0}], options),
    incoming.animate([{opacity:0},{opacity:1}], options)
  ] : [
    outgoing.animate([
      {opacity:1, transform:"scale(1)", filter:"blur(0px)",offset:0},
      {opacity:1, transform:"scale(1.03)",filter:"blur(0px)",offset:.34},
      {opacity:0, transform:"scale(1.035)",filter:"blur(1.5px)",offset:.66},
      {opacity:0, transform:"scale(1.035)",filter:"blur(1.5px)",offset:1}], options),
    incoming.animate([
      {opacity:0,transform:"scale(1.02)",filter:"blur(1.5px)",offset:0},
      {opacity:0,transform:"scale(1.02)",filter:"blur(1.5px)",offset:.34},
      {opacity:1,transform:"scale(1.015)",filter:"blur(1px)",offset:.66},
      {opacity:1,transform:"scale(1)",filter:"blur(0px)",offset:1}], options),
    glass.animate([{opacity:0},{opacity:.08,offset:.4},{opacity:.04,offset:.65},{opacity:0}], options)
  ];
  return { finished: Promise.all(animations.map(a => a.finished)).catch(() => {}),
    cancel() { animations.forEach(a => a.cancel()); } };
}
