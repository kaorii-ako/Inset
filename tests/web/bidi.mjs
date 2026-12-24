import {spawn} from 'node:child_process'
import {writeFileSync,mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../../out',import.meta.url))
export const builds={
  zen:[process.env.HOME+'/Apps/zen/zen',[],9411],
  firefox:['flatpak',['run','--env=MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1',`--filesystem=${root}`,'org.mozilla.firefox'],9412],
}
export async function start(name,tag=''){
  const [cmd,pre,port0]=builds[name]; const port=port0+(tag?Number(tag):0)
  const prof=`${root}/profile-${name}${tag}`; mkdirSync(prof,{recursive:true})
  writeFileSync(prof+'/user.js',['browser.shell.checkDefaultBrowser','app.update.enabled','datareporting.policy.dataSubmissionEnabled','toolkit.telemetry.enabled','browser.aboutwelcome.enabled','zen.welcome-screen.seen'].map(k=>`user_pref("${k}", ${k.includes('seen')});`).join('\n'))
  const proc=spawn(cmd,[...pre,'--headless','--no-remote','--profile',prof,`--remote-debugging-port=${port}`],{stdio:'ignore',env:{...process.env,MOZ_REMOTE_ALLOW_SYSTEM_ACCESS:'1',MOZ_HEADLESS_WIDTH:'1440',MOZ_HEADLESS_HEIGHT:'1000'}})
  const gone=new Promise(r=>proc.once('exit',r));process.on('exit',()=>proc.kill('SIGKILL'));process.once('SIGTERM',()=>process.exit(1))
  let ws; for(let i=0;i<120&&!ws;i++){await new Promise(r=>setTimeout(r,250));ws=await new Promise(r=>{const w=new WebSocket(`ws://127.0.0.1:${port}/session`);w.onopen=()=>r(w);w.onerror=()=>r()})}
  if(!ws)throw new Error(name+' did not open a debugging port')
  let id=0;const wait=new Map();const logs=[]
  ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.type==='event'){if(m.method==='log.entryAdded'&&['error','warn'].includes(m.params.level))logs.push(m.params.text);return}const w=wait.get(m.id);wait.delete(m.id);m.type==='error'?w[1](new Error(m.error+': '+m.message)):w[0](m.result)}
  const cmdSend=(method,params={})=>new Promise((a,b)=>{wait.set(++id,[a,b]);ws.send(JSON.stringify({id,method,params}))})
  const s=await cmdSend('session.new',{capabilities:{}})
  await cmdSend('session.subscribe',{events:['log.entryAdded']})
  const quit=async()=>{const wait3=()=>new Promise(r=>setTimeout(r,3000));await Promise.race([cmdSend('browser.close').catch(()=>{}),wait3()]);await Promise.race([gone,wait3()])}
  return {send:cmdSend,version:s.capabilities.browserName+' '+s.capabilities.browserVersion,logs,quit}
}
export async function page(br,url,{width=1440,height=900}={}){
  const {context}=await br.send('browsingContext.create',{type:'tab'})
  await br.send('browsingContext.setViewport',{context,viewport:{width,height}})
  await br.send('browsingContext.navigate',{context,url,wait:'complete'})
  const ev=async(fn,...args)=>{const r=await br.send('script.evaluate',{expression:`(async()=>JSON.stringify(await (${fn})(...${JSON.stringify(args)})))()`,target:{context},awaitPromise:true});if(r.type==='exception')throw new Error(r.exceptionDetails.text);return r.result.value===undefined?undefined:JSON.parse(r.result.value)}
  const keys=(...actions)=>br.send('input.performActions',{context,actions:[{type:'key',id:'k',actions}]})
  const K={Alt:'\uE00A',Ctrl:'\uE009',Enter:'\uE007',Escape:'\uE00C',Tab:'\uE004',Down:'\uE015',Up:'\uE013',Left:'\uE012',Right:'\uE014',Home:'\uE011',End:'\uE010',Space:' '}
  const press=async combo=>{const k=combo.split('+').map(x=>K[x]??x);await keys(...k.map(value=>({type:'keyDown',value})),...k.toReversed().map(value=>({type:'keyUp',value})))}
  const type=t=>keys(...[...t].flatMap(value=>[{type:'keyDown',value},{type:'keyUp',value}]))
  const mouse=(...actions)=>br.send('input.performActions',{context,actions:[{type:'pointer',id:'m',parameters:{pointerType:'mouse'},actions}]})
  const click=async(x,y)=>mouse({type:'pointerMove',x:Math.round(x),y:Math.round(y)},{type:'pointerDown',button:0},{type:'pointerUp',button:0})
  const shot=async path=>writeFileSync(path,Buffer.from((await br.send('browsingContext.captureScreenshot',{context})).data,'base64'))
  const tabs=async()=>(await br.send('browsingContext.getTree')).contexts.length
  const chrome=(await br.send('browsingContext.getTree',{'moz:scope':'chrome'})).contexts[0].context
  const cev=async(fn,...args)=>{const r=await br.send('script.evaluate',{expression:`(async()=>JSON.stringify(await (${fn})(...${JSON.stringify(args)})))()`,target:{context:chrome},awaitPromise:true});if(r.type==='exception')throw new Error('chrome: '+r.exceptionDetails.text);return r.result.value===undefined?undefined:JSON.parse(r.result.value)}
  const real=combo=>cev(async combo=>{
    const parts=combo.split('+'),k=parts.pop();const tip=Cc['@mozilla.org/text-input-processor;1'].createInstance(Ci.nsITextInputProcessor)
    tip.beginInputTransactionForTests(window)
    const mods=parts.map(m=>new KeyboardEvent('',{key:{Alt:'Alt',Ctrl:'Control'}[m],code:{Alt:'AltLeft',Ctrl:'ControlLeft'}[m],keyCode:{Alt:18,Ctrl:17}[m]}))
    const main=new KeyboardEvent('',k.length===1?{key:k.toLowerCase(),code:'Key'+k.toUpperCase(),keyCode:k.toUpperCase().charCodeAt(0)}:{key:k,code:k,keyCode:{Escape:27,Enter:13}[k]})
    for(const m of mods)tip.keydown(m); tip.keydown(main); tip.keyup(main); for(const m of mods.reverse())tip.keyup(m)
    await new Promise(r=>setTimeout(r,250))
  },combo)
  return {context,ev,press,type,mouse,click,shot,tabs,cev,real}
}
