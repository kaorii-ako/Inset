import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
export const exe=process.env.HOME+'/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell'
export const base='http://localhost:5174'
export const launch=()=>chromium.launch({executablePath:exe})
export const errors=[]
export const open=async(b,{path='/app',...o}={})=>{for(let k=0;;k++){const p=await b.newPage({viewport:{width:1440,height:900},...o});p.setDefaultTimeout(6000);try{await p.clock.install();await p.goto(base+path);await p.waitForSelector(path.startsWith('/app')?'nav':'main');if(path==='/')await p.frameLocator('iframe').locator('nav').first().waitFor({state:'attached',timeout:3000});await p.evaluate(()=>document.fonts.ready);p.on('console',m=>['error','warning'].includes(m.type())&&errors.push(m.text()));p.on('pageerror',e=>errors.push('PAGEERROR '+e.message));return p}catch(e){if(k===2||!/ERR_ABORTED|Timeout/.test(e.message))throw e;console.log('   (page load dropped by Chromium, retried)');await p.close();await new Promise(r=>setTimeout(r,500))}}}
export const live=async p=>{await p.waitForTimeout(40);return p.locator('p.sr-only[role=status]').innerText()}
export const says=async(p,text)=>{for(let i=0;i<50&&await live(p)!==text;i++);assert.equal(await live(p),text)}
export const until=async(p,re,max=60)=>{for(let i=0;i<max;i++){if(re.test(await live(p)))return;await p.clock.runFor(250)}throw new Error('never saw '+re+', last: '+await live(p))}
export const sample=p=>p.locator('aside button',{hasText:'Find and book'}).click()
export const toShare=async p=>{await sample(p);await until(p,/Share your details/)}
export const toPay=async p=>{await toShare(p);await p.clock.runFor(700);await p.getByRole('button',{name:'Share details'}).click();await until(p,/Pay ฿/)}
export const tick=async(p,ms)=>{for(let t=0;t<ms;t+=250)await p.clock.runFor(250)}
export const pool=async(jobs,n=4)=>{const q=[...jobs];await Promise.all(Array.from({length:n},async()=>{while(q.length)await q.shift()()}))}
export const payments=p=>p.evaluate(()=>{const r=document.getElementById('root');let f=r[Object.keys(r).find(k=>k.startsWith('__reactContainer'))];const q=[f.stateNode.current];while(q.length){const n=q.pop();if(!n)continue;let h=n.memoizedState;while(h&&typeof h==='object'&&'next'in h){if(h.memoizedState?.site?.payments)return h.memoizedState.site.payments;h=h.next}q.push(n.sibling,n.child)}return null})
