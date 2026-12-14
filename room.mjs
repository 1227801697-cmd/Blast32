import {deal,actor,move,robot,view} from './engine.mjs'
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function randomCode(){return Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>alphabet[n%32]).join('')}
const fail=error=>({error})
const day=86400000
function human(name,token){return {name,token,bot:false}}
export async function room(db,m){
 const {op,token,rev}=m
 if(!/^[a-f0-9-]{36}$/.test(String(token))||typeof token!=='string')return fail('请重新进入房间')
 const name=String(m.name||'').trim()
 if(['create','join'].includes(op)&&!/^[\p{L}\p{N}_-]{1,8}$/u.test(name))return fail('昵称限 1–8 个字，可用文字、数字、下划线和短横线')
 const now=Date.now()
 if(op==='create'){
  const code=randomCode(),r={stage:'lobby',host:0,players:[human(name,token)]}
  await db.prepare('DELETE FROM rooms WHERE code IN (SELECT code FROM rooms WHERE updated < ? LIMIT 30)').bind(now-day).run()
  await db.prepare('INSERT INTO rooms (code,rev,state,updated) VALUES (?,1,?,?)').bind(code,JSON.stringify(r),now).run()
  return {code,rev:1,...view(r,0)}
 }
 const code=String(m.code||'').toUpperCase()
 if(!/^[A-Z2-9]{8}$/.test(code))return fail('请输入 8 位房间码')
 for(let retry=0;retry<3;retry++){
  let row=await db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first()
  if(!row||row.updated<now-day)return fail('房间不存在或已过期')
  let r=JSON.parse(row.state),a=r.players,i=a.findIndex(p=>p.token===token),changed=false
  if(i<0){
   if(op!=='join')return fail('你已离开房间')
   if(r.stage!=='lobby')return fail('对局已经开始，请等待房主返回大厅')
   if(a.length>=8)return fail('房间已满，请房主移除一名电脑')
   if(a.some(p=>p.name===name))return fail('昵称已被占用')
   i=a.length;a.push(human(name,token));changed=true
  }else if(op==='leave'){
   if(r.stage==='lobby'){a.splice(i,1);if(r.host>i)r.host--}
   else a[i]={name:a[i].name,bot:true}
   if(!a[r.host]||a[r.host].bot||i===r.host)r.host=a.findIndex(p=>!p.bot)
   changed=true
  }else if(op==='poll'||op==='join'){
   if(r.stage==='play'){
    const bot=a[actor(r)].bot
    if(now-r.at>=(bot?(r.phase?250:950):90000)){
     if(!bot)r.history.unshift(a[actor(r)].name+' 超时，本次操作由电脑代选')
     robot(r);changed=true
    }
   }
  }else if(rev===row.rev||op==='add'&&r.stage==='lobby'){
   if(op==='move'){
    if(!move(r,i,m))return fail('当前不能这样出牌')
   }else{
    if(i!==r.host)return fail('只有房主可以操作')
    if(op==='lobby'&&r.stage==='done'){r={host:r.host,stage:'lobby',players:a}}
    else if(r.stage!=='lobby')return fail('对局已开始')
    else if(op==='add'&&a.length<8){let n=1;while(a.some(p=>p.name==='电脑'+n))n++;a.push({name:'电脑'+n,bot:true})}
    else if(op==='remove'&&Number.isInteger(m.index)&&a[m.index]?.bot){a.splice(m.index,1);if(r.host>m.index)r.host--;i=r.host}
    else if(op==='start'&&a.length>=2)deal(r)
    else return fail('需要 2–8 名玩家')
   }
   changed=true
  }
  if(changed){
   const q=r.host<0?db.prepare('DELETE FROM rooms WHERE code=? AND rev=?').bind(code,row.rev):db.prepare('UPDATE rooms SET state=?,rev=rev+1,updated=? WHERE code=? AND rev=?').bind(JSON.stringify(r),now,code,row.rev)
   if(!(await q.run()).meta.changes)continue
   row.rev++
   if(op==='leave')return {departed:true}
  }
  if(!changed&&op==='poll'&&rev===row.rev)return {same:true}
  return {code,rev:row.rev,...view(r,i)}
 }
 return fail('房间刚刚发生变化，请重试')
}
