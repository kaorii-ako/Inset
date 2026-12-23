import {fileURLToPath} from 'node:url'
import {audit} from './audit.mjs'
import {launch,open,tick,errors} from './lib.mjs'
const [w,h]=process.argv[2].split('x').map(Number)
const dir=fileURLToPath(new URL('../../screenshots/web',import.meta.url))
const btn=(p,n)=>p.getByRole('button',{name:n,exact:true})
const settings=async p=>{await btn(p,'Settings').click();await p.getByRole('heading',{name:'Settings'}).waitFor();await p.mouse.move(w/2,2)}
const views={
 landing:{path:'/',go:async p=>{await p.frameLocator('iframe').getByRole('heading',{name:/^Pay/}).waitFor();await p.waitForTimeout(300)},full:true},
 settings:{path:'/app',go:settings},
 'settings-end':{path:'/app',go:async p=>{await settings(p);await p.locator('main').evaluate(e=>e.scrollTo(0,9999))}},
 'settings-model-stopped':{path:'/app',go:async p=>{await settings(p);await btn(p,'Stop model').click()}},
 'settings-dialog':{path:'/app',go:async p=>{await settings(p);await btn(p,'Clear data').click()}},
}
const b=await launch();let n=0,bad=0,min=[99]
await Promise.all(['light','dark'].map(async colorScheme=>{for(const [name,v] of Object.entries(views)){try{
  const p=await open(b,{path:v.path,viewport:{width:w,height:h},colorScheme});await v.go(p);await p.waitForTimeout(220)
  for(const f of p.frames()){const r=await f.evaluate(audit);n++;if(r.min[0]<min[0])min=r.min;if(r.bad.length){bad++;console.log('FAIL',w,colorScheme,name,f===p.mainFrame()?'':'(in frame)',r.bad)}}
  await p.screenshot({path:`${dir}/${name}-${w}x${h}-${colorScheme}.png`,fullPage:!!v.full,animations:'disabled'});await p.close()
}catch(e){bad++;console.log('FAIL',w,colorScheme,name,e.message.split('\n')[0])}}}))
process.exitCode=bad||errors.length?1:0;console.log(`${w}x${h}: ${n} checked, ${bad} failed, lowest contrast ${min[0].toFixed(2)} (${min[1]}), errors ${errors.length} ${errors.slice(0,2)}`);await b.close()
