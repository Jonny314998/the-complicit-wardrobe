// Mild spatial sharpening only. Unit DC gain preserves flat colours and the
// original alpha; no retouching, saturation, lighting or animation changes.
const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
svg.setAttribute('width','0');svg.setAttribute('height','0');svg.setAttribute('aria-hidden','true');
svg.style.cssText='position:absolute;pointer-events:none';
svg.innerHTML='<defs><filter id="character-display-clarity" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feConvolveMatrix order="3" kernelMatrix="0 -.08 0 -.08 1.32 -.08 0 -.08 0" divisor="1" bias="0" edgeMode="duplicate" preserveAlpha="true"/></filter></defs>';
document.body.append(svg);
const style=document.createElement('style');
style.textContent='#stage>img:not([src$=".svg"]),#stage canvas[data-frame],#swing-assembly>img{filter:url(#character-display-clarity);image-rendering:auto}';
document.head.append(style);
