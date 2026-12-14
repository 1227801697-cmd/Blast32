export const skills=['暴雨','重击','换手','冻结','决斗','重洗','极限','透视','寻宝','净化','夺取','翻倍']
const hues=['红','蓝','黄','绿']
const label=x=>(hues[x.c]||'')+x.v
const seats=r=>r.players.map((_,i)=>i)
function mix(a){for(let i=a.length-1;i;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
export function deal(r,demo=false){
 const deck=[]
 for(let c=0;c<4;c++)for(let v of ['0',...'123456789',...'123456789','+2','+2','↻','↻','⊘','⊘'])deck.push({c,v})
 for(let j=0;j<4;j++)deck.push({c:5,v:"+4"})
 skills.forEach((v,i)=>deck.push({c:4,v,i}))
 deck.forEach((x,id)=>x.id=id)
 const hands=seats(r).map(()=>[])
 if(demo)for(let [c,v] of [[0,'3'],[1,'7'],[2,'5'],[3,'↻'],[0,'+2'],[4,'透视'],[4,'翻倍']])hands[0].push(deck.splice(deck.findIndex(x=>x.c===c&&x.v===v),1)[0])
 mix(deck)
 for(const h of hands)while(h.length<7)h.push(deck.pop())
 Object.assign(r,{stage:'play',deck,hands,pile:[{c:0,v:'7',id:117}],turn:0,dir:1,color:0,debt:0,mult:1,dead:[],skip:seats(r).map(()=>0),reveal:[],duel:null,phase:null,history:['新一局开始'],exposed:null,at:Date.now(),winner:null})
}
export function legal(x,debt,color,top){return debt?x.i===9||['+2','+4'].includes(x.v):x.v==="+4"||x.c===4||x.c===color||x.v===top.v}
export function actor(r){return r.phase?.who??r.turn}
export function move(r,me,action){
 const {hands:H,deck:D,pile:P,players:L,dead,skip}=r,t=r.turn,h=H[t],q=r.phase
 if(r.stage!=='play'||actor(r)!==me)return false
 const name=i=>L[i].name,alive=()=>seats(r).filter(i=>!dead[i]),others=()=>alive().filter(i=>i!==t)
 function note(s){r.history.unshift(s);r.history.length=Math.min(60,r.history.length)}
 function next(i){
  if(r.duel&&r.duel.p.every(j=>!dead[j])&&r.duel.p.includes(i))return r.duel.p.find(j=>j!==i)
  do{i=(i+L.length+r.dir)%L.length}while(dead[i]);return i
 }
 function pull(){if(!D.length&&P.length>1)D.push(...mix(P.splice(0,P.length-1)));return D.pop()}
 function take(i,n){let count=0;while(count<n){let x=pull();if(!x)break;H[i].push(x);count++;if(H[i].length>=32){dead[i]=true;P.unshift(...H[i].splice(0));note(name(i)+' 爆牌出局');break}}note(name(i)+' 摸了 '+count+' 张')}
 function finish(jump=false){
  r.phase=null
  const a=alive(),win=a.find(i=>H[i].length===0)
  if(win!=null||a.length===1){r.winner=win??a[0];r.stage='done';note(name(r.winner)+' 获胜');return}
  if(r.duel&&(--r.duel.left<=0||r.duel.p.some(i=>dead[i])))r.duel=null
  let i=jump?next(t):t
  i=next(i)
  while(skip[i]){skip[i]--;note(name(i)+' 冻结，跳过回合');i=next(i)}
  r.turn=i
 }
 function phase(kind,who=t,options=[]){r.phase={kind,who,options}}
 function resolve(x,u){
  const k=x.i
  if(k==null){if(x.v==='↻')r.dir*=-1;if(['+2','+4'].includes(x.v))r.debt+=Number(x.v)*r.mult;if(x.v==='+4')return phase('color');return finish(x.v==='⊘')}
  if([1,2,3,4,7].includes(k)&&u==null)return phase('target',t,others())
  switch(k){
   case 0:others().forEach(i=>take(i,3));break
   case 1:take(u,10);break
   case 2:[H[t],H[u]]=[H[u],h];note(name(t)+' 与 '+name(u)+' 交换手牌');break
   case 3:skip[u]+=3;note(name(u)+' 被冻结 3 回合');break
   case 4:r.duel={p:[t,u],left:11};note(name(t)+' 与 '+name(u)+' 决斗');break
   case 5:{const a=alive(),pool=mix(a.flatMap(i=>H[i].splice(0)));pool.forEach((v,j)=>H[a[j%a.length]].push(v));break}
   case 6:if(h.length>1)return phase('keep',t,h.slice());break
   case 7:r.reveal[u]=true;r.exposed={seat:u,cards:H[u].slice(),id:Date.now()};note(name(u)+' 公开手牌 · '+H[u].map(label).join('、'));break
   case 8:{let pool=Array.from({length:10},pull).filter(Boolean);if(pool.length)return phase('treasure',t,pool);break}
   case 9:if(r.debt)note(name(t)+' 抵消 '+r.debt+' 张罚牌');r.debt=0;break
   case 10:return phase('steal',t,H[next(t)].slice())
   case 11:r.mult*=2;break
  }
  phase('color')
 }
 if(q){
  let j=action.choice
  if(!Number.isInteger(j)||j<0||j>=({color:4,counter:2}[q.kind]??q.options.length))return false
  let option=q.options[j]
  switch(q.kind){
   case 'counter':
    if(j){let hand=H[me];P.push(...hand.splice(hand.findIndex(x=>x.i===9),1));r.reveal[me]=false;note(name(me)+' 抢出净化');phase('color',me)}
    else resolve(P.at(-1))
    break
   case 'target':resolve(P.at(-1),option);break
   case 'color':r.color=j;note(name(me)+' 指定'+hues[j]+'色');finish();break
   case 'keep':P.unshift(...h.filter((_,k)=>k!==j));H[t]=[option];phase('color');break
   case 'treasure':h.push(...q.options.splice(j,1));D.push(...q.options.reverse());phase('color');break
   case 'steal':h.push(...H[next(t)].splice(j,1));phase('color');break
  }
 }else if(action.draw===true){take(t,r.debt||1);r.debt=0;finish()}
 else{
  let j=h.findIndex(x=>x.id===action.card),x=h[j]
  if(!x||!legal(x,r.debt,r.color,P.at(-1)))return false
  h.splice(j,1);P.push(x);r.reveal[t]=false;note(name(t)+' 打出 '+label(x))
  if(x.c<4&&x.v!=='+4')r.color=x.c
  let guard=others().find(i=>H[i].some(y=>y.i===9))
  if(guard!=null&&((x.i!=null&&x.i!==9)||['⊘','↻'].includes(x.v)))phase('counter',guard)
  else resolve(x)
 }
 r.at=Date.now()
 return true
}
export function robot(r){
 const i=actor(r),h=r.hands[i],q=r.phase
 if(q){
  let choice=0
  if(q.kind==='color')choice=[0,1,2,3].sort((a,b)=>h.filter(x=>x.c===b).length-h.filter(x=>x.c===a).length)[0]
  if(q.kind==='counter')choice=Number(h.length===1||Math.random()<.35)
  if(q.kind==='target')choice=q.options.map(j=>r.hands[j].length).reduce((a,v,j)=>v<r.hands[q.options[a]].length?j:a,0)
  return move(r,i,{choice})
 }
 let x=h.find(x=>legal(x,r.debt,r.color,r.pile.at(-1)))
 return move(r,i,x?{card:x.id}:{draw:true})
}
export function view(r,me){
 const {stage,players,host,turn,dir,color,debt,mult,dead,skip,reveal,duel,history,exposed,winner,phase,at}=r
 let base={stage,players:players.map(({name,bot})=>({name,bot})),host,me}
 if(stage==='lobby')return base
 const who=actor(r)
 const visible=x=>x.v==='+4'?{...x,c:5}:x
 return {...base,turn,dir,color,debt,mult,dead,skip,reveal,duel,history,exposed,winner,who,at,
  top:visible(r.pile.at(-1)),left:r.deck.length,counts:r.hands.map(h=>h.length),
  hands:r.hands.map((h,i)=>i===me||reveal[i]?h.map(visible):null),
  phase:phase&&(who===me?phase:{kind:'wait',who})}
}
