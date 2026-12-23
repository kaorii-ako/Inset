import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
import {audit} from './audit.mjs'
import {launch,open,until,toShare,toPay,sample,tick,errors} from './lib.mjs'
const [w,h]=process.argv[2].split('x').map(Number); const out=process.argv[3]
const dir=fileURLToPath(new URL('../../screenshots/web',import.meta.url)); if(out)mkdirSync(dir,{recursive:true})
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
const demo=async(p,x)=>{await btn(p,'Demo').click();await btn(p,x).click();await tick(p,500)}
const states={
 idle:async()=>{},
 results:async p=>{await sample(p);await tick(p,1000+900+1400+300)},
 'approval-share':toShare,'approval-pay':toPay,
 'new-tab':p=>p.keyboard.press('Alt+KeyT'),
 suggestions:async p=>{await p.keyboard.press('Alt+KeyL');await p.keyboard.type('osaka weather')},
 failed:p=>demo(p,"Site doesn't load"),
 stopped:async p=>{await toShare(p);await btn(p,'Stop').click()},
 offline:async p=>{await sample(p);await tick(p,3500);await demo(p,'Go offline')},
 'model-stopped':async p=>{await sample(p);await tick(p,3500);await demo(p,'Stop the model')},
 'pay-520':async p=>{await toPay(p);await p.getByRole('separator').focus();await p.keyboard.press('End')},
 'pay-320':async p=>{await toPay(p);await p.getByRole('separator').focus();await p.keyboard.press('Home')},
 'menu-closes':async p=>{for(const x of ['Stop the model','Go offline']){await demo(p,x);if(await p.locator('#demo-menu').isVisible())throw new Error('menu still open after '+x)}},
 'demo-menu':p=>btn(p,'Demo').click(),
 'approval-other-tab':async p=>{await toShare(p);await tick(p,750);await btn(p,'Share details').click();await p.locator('nav li button',{hasText:'The Morning Ledger'}).first().click();await until(p,/Pay ฿/)},
 tight:async p=>{await toPay(p);await p.getByRole('separator').focus();await p.keyboard.press('End');if(w<1100)await p.keyboard.press('Alt+KeyB')},
 thai:p=>p.locator('nav li button').nth(6).click(),
}
const keep=new Set(['approval-share','approval-pay','new-tab','suggestions','failed','stopped','offline','model-stopped','approval-other-tab'])
const b=await launch();const cuts=new Set();let n=0,min=[99],bad=0
await Promise.all(['light','dark'].map(async colorScheme=>{for(const [name,go] of Object.entries(states)){
  try{const p=await open(b,{viewport:{width:w,height:h},colorScheme});await go(p);await p.waitForTimeout(220)
  const r=await p.evaluate(audit);n++;r.cut.forEach(x=>cuts.add(x));if(r.min[0]<min[0])min=r.min
  if(r.bad.length){bad++;console.log('FAIL',w,colorScheme,name,r.bad)}
  if(out&&keep.has(name))await p.screenshot({path:`${dir}/${name}-${w}x${h}-${colorScheme}.png`,animations:'disabled'})
  await p.close()}catch(e){bad++;console.log('FAIL',w,colorScheme,name,e.message.split('\n')[0])}}}))
process.exitCode=bad||errors.length?1:0;console.log(`${w}x${h}: ${n} views checked, ${bad} failed, lowest text contrast ${min[0].toFixed(2)} (${min[1]}), errors ${errors.length}; ellipsis: ${[...cuts].join(' | ')}`);await b.close()
