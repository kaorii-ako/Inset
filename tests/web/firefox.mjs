import assert from 'node:assert/strict'
import {start,page} from './bidi.mjs'
const n=process.argv[2]; const b=await start(n); let bad=0
console.log(n,b.version)
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const test=async(name,fn)=>{try{const p=await page(b,'http://localhost:5174/app');await p.ev(async()=>{for(let i=0;i<50&&!document.querySelector('aside');i++)await new Promise(r=>setTimeout(r,50))});await p.cev(()=>gBrowser.selectedBrowser.focus());await fn(p);console.log(' PASS',n,name)}catch(e){bad++;console.log(' FAIL',n,name,'|',e.message.split('\n').slice(0,5).join(' '))}}
const q=(p,s)=>p.ev(s=>{const e=document.querySelector(s);return e&&(e.innerText??e.textContent)},s)
const wins=p=>p.cev(()=>{let c=0;for(const w of Services.wm.getEnumerator(null))c++;return[c,gBrowser.tabs.length,gURLBar.focused]})
const press=(p,t)=>p.ev(t=>{[...document.querySelectorAll('button')].find(b=>b.innerText===t).click()},t)
const until=async(p,re)=>{for(let i=0;i<120;i++){const t=await q(p,'p[role=status]');if(re.test(t))return t;await wait(100)}throw new Error('never '+re+': '+await q(p,'p[role=status]'))}
await test('control: Ctrl+T is taken by the browser, so keys really pass through it',async p=>{const a=await wins(p);await p.real('Ctrl+T');await wait(400);const c=await wins(p);assert.ok(c[1]>a[1]||c[2],JSON.stringify([a,c]));await p.real('Escape')})
await test('all five shortcuts through the browser window, nothing leaks to it',async p=>{
  const a=await wins(p)
  await p.real('Alt+T');assert.equal(await q(p,'nav [aria-current]'),'New tab');assert.equal(await p.ev(()=>document.activeElement.getAttribute('aria-label')),'Search, or type a URL')
  await p.real('Alt+W');assert.notEqual(await q(p,'nav [aria-current]'),'New tab')
  await p.real('Alt+L');assert.equal(await p.ev(()=>document.activeElement.getAttribute('aria-label')),'Address')
  await p.real('Escape');assert.equal(await p.ev(()=>document.activeElement.tagName),'BODY')
  await p.real('Alt+J');assert.equal(await p.ev(()=>document.querySelectorAll('aside').length),0);await p.real('Alt+J');assert.equal(await p.ev(()=>document.querySelectorAll('aside').length),1)
  await p.real('Alt+B');assert.equal(await p.ev(()=>document.querySelector('nav').offsetWidth),52);await p.real('Alt+B');assert.equal(await p.ev(()=>document.querySelector('nav').offsetWidth),232)
  await wait(300);assert.deepEqual(await wins(p),a)
  assert.equal(await p.cev(()=>document.querySelectorAll('menupopup[state=open],panel[state=open]').length),0)})
await test('address field: click selects the full URL; suggestions run',async p=>{const r=await p.ev(()=>{const x=document.querySelector('[aria-label=Address]').getBoundingClientRect();return[x.x+x.width/2,x.y+16]});await p.click(...r);assert.equal(await p.ev(()=>{const e=document.activeElement;return e.value.slice(e.selectionStart,e.selectionEnd)}),'https://railnotes.example/kansai');await p.type('ledger.example');assert.match(await q(p,'[aria-selected=true]'),/^Go to/);await p.shot(`out/${n}-suggest.png`);await p.press('Enter');assert.equal(await q(p,'main h1'),'The Morning Ledger')})
await test('demo menu opens below its button and Escape closes it',async p=>{await press(p,'Demo');const r=await p.ev(()=>{const m=document.querySelector('#demo-menu').getBoundingClientRect(),b=document.querySelector('[popovertarget]').getBoundingClientRect();return[m.top-b.bottom,m.right-b.right,m.width]});assert.ok(r[0]>=0&&r[0]<=8&&Math.abs(r[1])<=1&&r[2]>=200,JSON.stringify(r));await p.press('Escape');assert.equal(await p.ev(()=>document.querySelector('#demo-menu').matches(':popover-open')),false)})
await test('full flow in real time: both guards hold, Pay now pays once',async p=>{
  await p.ev(()=>{[...document.querySelectorAll('aside button')].find(b=>/^Find and book/.test(b.innerText)).click()})
  await until(p,/Share your details/);await press(p,'Share details');assert.match(await q(p,'p[role=status]'),/^Needs/);await wait(700);await press(p,'Share details')
  await until(p,/Pay ฿11,240/);await press(p,'Pay ฿11,240');assert.match(await q(p,'p[role=status]'),/^Needs/)
  await p.shot(`out/${n}-pay.png`);await wait(700);await press(p,'Pay now');assert.equal(await until(p,/^Done/),'Done. Your details were shared. You paid ฿11,240 yourself. Confirmation NL4821.')})
await test('sidebar: no ring after a real mouse click; ring inside the row by keyboard',async p=>{
  const at=(s,t)=>p.ev((s,t)=>{const e=[...document.querySelectorAll(s)].find(x=>!t||(x.innerText||x.getAttribute('aria-label')).includes(t)).getBoundingClientRect();return[e.x+e.width/2,e.y+e.height/2]},s,t)
  const ring=()=>p.ev(()=>[...document.querySelectorAll('nav *')].filter(e=>e.matches(':focus-visible')).map(e=>e.innerText||e.getAttribute('aria-label')))
  for(const [s,t] of [['nav li button','Osaka in March'],['nav summary','Osaka trip'],['nav summary','Osaka trip'],['nav li button','Mail'],['nav li button','Close The Morning Ledger']]){await p.click(...await at(s,t));assert.deepEqual(await ring(),[],t)}
  await p.real('Alt+J');assert.deepEqual(await ring(),[],'shortcut after mouse');await p.real('Alt+J')
  await p.click(...await at('nav li button','Osaka in March'));await p.press('Tab');await p.press('Tab');assert.deepEqual(await p.ev(()=>{const c=getComputedStyle(document.activeElement);return[document.activeElement.matches(':focus-visible'),c.outlineWidth,c.outlineOffset]}),[true,'2px','-2px'])})
await test('approval from another tab: blocked, Show tab, then works once',async p=>{
  await p.ev(()=>{[...document.querySelectorAll('aside button')].find(b=>/^Find and book/.test(b.innerText)).click()});await until(p,/^Working/);await wait(300)
  await p.ev(()=>{[...document.querySelectorAll('nav li button')].find(b=>b.innerText==='The Morning Ledger').click()});const card=await until(p,/Share your/)
  await wait(700);await press(p,'Share details');assert.equal(await q(p,'p[role=status]'),card);await press(p,'Show tab');assert.equal(await q(p,'p[role=status]'),card);await wait(700);await press(p,'Share details');await until(p,/Pay ฿11,240/)})
await test('collapsed group shows the dot; narrow sidebar reaches its tabs',async p=>{await p.ev(()=>{[...document.querySelectorAll('aside button')].find(b=>/^Find and book/.test(b.innerText)).click()});await until(p,/^Working/);await wait(300);await p.ev(()=>document.querySelector('nav summary').click());await wait(100);assert.equal(await p.ev(()=>getComputedStyle(document.querySelector('nav summary'),'::after').width),'6px');await p.real('Alt+B');const r=await p.ev(()=>{const e=[...document.querySelectorAll('nav li button')].find(b=>/Osaka in March/.test(b.textContent)).getBoundingClientRect();return[e.x+e.width/2,e.y+e.height/2,e.height]});assert.equal(r[2],32);await p.click(r[0],r[1]);assert.equal(await q(p,'main h1'),'Osaka in March')})
await test('settings theme survives a reload; landing shows the demo at the pay step',async p=>{
  await press(p,'Settings');await p.ev(()=>{[...document.querySelectorAll('main label')].find(l=>l.innerText==='Dark').click()});const bg=()=>p.ev(()=>getComputedStyle(document.querySelector('main').parentElement).backgroundColor);assert.equal(await bg(),'rgb(20, 21, 23)')
  await b.send('browsingContext.reload',{context:p.context,wait:'complete'});await wait(300);assert.equal(await bg(),'rgb(20, 21, 23)');await p.ev(()=>localStorage.clear())
  await b.send('browsingContext.navigate',{context:p.context,url:'http://localhost:5174/',wait:'complete'});await wait(800);assert.equal(await p.ev(()=>document.querySelector('iframe').contentDocument.querySelector('aside h2').innerText),'Pay ฿11,240 to Northline Air?');assert.deepEqual(await p.ev(()=>[document.activeElement.tagName,scrollY]),['BODY',0]);await p.shot(`out/${n}-landing.png`)})
process.exitCode=bad?1:0;console.log(n,'console errors',b.logs.length,b.logs.slice(0,3),'failed',bad); await b.quit(); process.exit()
