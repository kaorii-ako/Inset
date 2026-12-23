export const audit=()=>{
  const lum=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]}
  const bad=[],cut=new Set();let min=[99];
  if(document.documentElement.scrollWidth>innerWidth)bad.push('page scrolls sideways')
  for(const e of document.querySelectorAll('*')){const c=getComputedStyle(e);if(/auto|scroll/.test(c.overflowX)&&e.scrollWidth>e.clientWidth+1&&!e.closest('.sr-only'))bad.push('sideways scroll in '+e.tagName+' '+e.className)
    if(e.tagName==='INPUT'&&e.type==='text'&&e.scrollWidth>e.clientWidth+1&&document.activeElement!==e)bad.push('input clipped '+e.value)}
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  while(walk.nextNode()){const n=walk.currentNode,p=n.parentElement;const t=n.data.trim();if(!t||p.closest('.sr-only,script,style'))continue
    let hidden=false;for(let a=p;a;a=a.parentElement){const c=getComputedStyle(a);if(c.opacity==='0'||c.visibility==='hidden'||c.display==='none')hidden=true}if(hidden)continue
    const r=document.createRange();r.selectNodeContents(n);const rs=[...r.getClientRects()];if(!rs.length)continue
    for(let a=p;a;a=a.parentElement){const c=getComputedStyle(a);if(c.position==='fixed')break;const b=a.getBoundingClientRect();
      const x=c.overflowX!=='visible'&&rs.some(q=>q.right>b.right+1||q.left<b.left-1),y=c.overflowY!=='visible'&&rs.some(q=>q.bottom>b.bottom+1||q.top<b.top-1)
      if(x){if(c.textOverflow==='ellipsis'){cut.add(t);break}bad.push('clipped sideways: '+t.slice(0,40)+' in '+a.className)}
      if(y&&!/auto|scroll/.test(c.overflowY))bad.push('clipped vertically: '+t.slice(0,40)+' in '+a.className)
      if(/auto|scroll/.test(c.overflowY))break}
    if(!p.closest('aside,[popover],ul[role=listbox]'))for(const q of rs)for(const X of [q.left+2,q.right-2]){const Y=q.top+q.height/2;if(X<0||Y<0||X>innerWidth||Y>innerHeight)continue;const o=document.elementFromPoint(X,Y);if(o&&o.closest('aside'))bad.push('covered by agent pane: '+t.slice(0,40))}
    let g=p;while(g&&/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(g).backgroundColor))g=g.parentElement
    const l1=lum(getComputedStyle(p).color),l2=lum(getComputedStyle(g||document.body).backgroundColor);const k=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);if(k<min[0])min=[k,t.slice(0,30)]}
  if(min[0]<4.5)bad.push('contrast '+min)
  return{bad:[...new Set(bad)],cut:[...cut],min}}
