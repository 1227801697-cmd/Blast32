const $=s=>document.querySelector(s),board=$('main'),modal=$('dialog'),colors=["红","蓝","黄","绿","紫"],desc=['其他人各摸 3 张','指定一人摸 10 张','与一人交换手牌','指定一人跳过 3 个回合','与一人单挑 5 轮，期间其他人暂停','所有在场手牌洗匀重发','自己弃到只剩 1 张','向全桌公开一人的手牌，直到对方下次出牌。原始明牌保留在对局记录中','查看牌顶 10 张并选取 1 张','抢出可抵消技能、跳过或反转。自己受罚时可清空累计罚牌。主动打出可选色。','查看下家手牌并拿走 1 张','本局后续 +2 和 +4 的数值永久翻倍，可累乘'],symbols=['☂','+10','⇄','❄','⚔','⟳','1','◎','★','✦','✋','×2'],paths=['M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14','M3 4q5-2 9 1 4-3 9-1v15q-5-2-9 1-4-3-9-1zM12 5v15','M3 11a9 9 0 1 1 2 7M3 4v7h7','M4 7h16l-4-4M20 17H4l4 4','M13 2 4 14h7l-1 8 10-13h-8z','M4 6h16M4 12h16M4 18h16','M4 7h16M4 12h11M4 17h6','M3 9h4l5-4v14l-5-4H3z M16 9l6 6M16 15l6-6']
function icon(i){return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[i]+'"/></svg>'}
let names=[],sound=true,ctx,seq=0,H,D,P,T,C,dir,debt,mult,skip,dead,reveal,duel,log,busy,end,sort=false
function beep(f=440){if(!sound||!window.AudioContext)return;ctx??=new AudioContext();let a=ctx.createOscillator(),v=ctx.createGain();a.frequency.value=f;a.type='triangle';a.connect(v);v.connect(ctx.destination);v.gain.value=.09;v.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.14);a.start();a.stop(ctx.currentTime+.15)}
function guide(){
 hideTip()
 const g=$('#guide')
 g.innerHTML='<div class="guideHead"><h2>技能图鉴 <small>'+skills.length+' 张</small></h2><button aria-label="关闭图鉴" onclick="this.parentNode.parentNode.close()">×</button></div><p>紫色技能牌可跟任意颜色，生效后由出牌人指定下家颜色。<b>承担罚牌时，只有净化可以作为技能牌打出。</b></p><section>'+skills.map((x,j)=>'<article><div class="mini">'+symbols[j]+'</div><div><h3>'+x+'</h3>'+desc[j]+'</div></article>').join('')+'</section>'
 g.showModal()
 g.scrollTop=0
}
function nav(){$('nav').innerHTML=(online?'<button id="chatButton" type="button" onclick="toggleChat()" aria-controls="chatPanel" aria-expanded="'+!chatPanel.hidden+'">聊天<sup id="chatBadge" hidden></sup></button>':'')+'<button class="net" onclick="hub()">'+(online?'我的房间':'联机大厅')+'</button><button class="guideButton" onclick="guide()"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" width="19" height="19"><rect x="8" y="3" width="13" height="18" rx="2"/><path d="M5 5H3v14h2M15 7l1.5 3.5L19 12l-2.5 1.5L15 17l-1.5-3.5L11 12l2.5-1.5z"/></svg>技能图鉴</button>'+['音效','规则',...(online?[]:['重新开始'])].map((x,i)=>'<button aria-label="'+x+'" onclick="menu('+i+')">'+icon(!i&&!sound?7:i)+'<span>'+(!i&&!sound?'静音':x)+'</span></button>').join('')}
function ask(title,options,body='',close=false,blocked=()=>false){return new Promise(resolve=>{modal.classList.toggle('choose',title.includes('指定下家颜色'));modal.innerHTML='<h2>'+title+'</h2>'+body+'<div class="pick">'+options.map((x,i)=>'<button '+(blocked(x)?'disabled ':'')+'class="'+(x.c!=null?'c'+x.c:'')+'" '+hint(x)+' data-i="'+i+'">'+(x.v!=null?name(x):x)+'</button>').join('')+'</div>';modal.oncancel=e=>{e.preventDefault();if(close){hideTip();modal.close();resolve(-1)}};modal.onclick=e=>{let b=e.target.closest('button');if(b){hideTip();modal.close();resolve(+b.dataset.i)}};hideTip();modal.showModal()})}
async function menu(i){if(!i){sound=!sound;beep();nav();return}if(i===2)return setup();await ask('玩法与技能',['回到牌桌'],'<p>率先清空手牌或成为最后一名幸存者获胜。手牌达到 32 张立即爆牌。点击亮起的牌出牌，点闪电牌堆摸一张并结束回合。手牌多时可点击理牌旁的列表选牌。</p><p>跟随当前颜色或相同数字、符号。↻ 反转方向，⊘ 跳过下家。+2 和 +4 可相互叠加，轮到你承担罚牌时，技能牌中只有净化可以打出。你可以用净化清空本次累计罚牌并指定颜色，也可以继续叠加 +2 或 +4，或摸足罚牌。4 张 +4 都是万能牌，可跟任意颜色。每次打出 +4（包括叠加时）都由出牌人指定颜色，累计罚牌仍然生效。</p><p>紫色技能可随任意颜色打出，计作一次出牌。每张技能牌生效后，出牌人指定下家颜色。若被净化，则由打出净化的人选色。结算后检查胜负。罚牌不会因翻倍追溯增加。牌堆耗尽时回收旧弃牌。</p>'+skills.map((x,j)=>'<p><b>'+x+'</b>　'+desc[j]+'</p>').join(''),true)}
function name(x){return (x.v==='+4'?'万能':x.c===4?'':colors[x.c]) +x.v}
function card(x,i){if(!x)return '<div class="card back"><div class="bolt"></div></div>';let v=symbols[x.i]||x.v;return '<'+(i==null?'div':'button onclick="play('+i+')" '+(busy||T||!valid(x)||end?'disabled':''))+' class="card c'+x.c+'" '+hint(x)+'><i>'+v+'</i><b class="'+(v.length>1||x.i!=null?'symbol':'')+'">'+v+'</b>'+(x.i!=null?'<small>'+x.v+'</small>':'')+'<i>'+v+'</i></'+(i==null?'div':'button')+'>'}
function face(i){i%=4;let p=['01100110/00111100/01111110/11111111/11011011/11111111/01000010/10000001','00001000/01011000/01111101/11111111/11011011/11111111/01111110/00111100','10000001/11000011/11111111/11111111/10111101/11111111/01100110/11000011','00111100/01111110/11111111/11011011/11111111/01111110/01011010/10011001'][i];return '<svg class="face" viewBox="0 0 8 8" fill="'+['#ccff49','#ff8069','#be86ff','#55d9ff'][i]+'">'+[...p.replaceAll('/','')].map((x,j)=>+x?'<rect x="'+j%8+'" y="'+(j>>3)+'" width="1" height="1"/>':'').join('')+'</svg>'}
function draw(){if(!state||state.stage==="lobby")return;hideTip();let h=H[0],n=h.length,w=innerWidth<761?Math.min(innerWidth*.18,90):Math.max(92,Math.min(innerWidth*.09,innerHeight*.14,136)),m=Math.min(5,(innerWidth*.91-n*w)/Math.max(2,2*n))
board.className=names.length>4?'crowd':'';board.innerHTML='<div class="ring"><i></i><i></i><i></i><i></i></div><div class="stats"><div>'+icon(3)+(dir===1?'顺时针':'逆时针')+'</div><div>'+icon(4)+'罚牌倍率<b>×'+mult+'</b></div></div><button class="event" onclick="historyBox()">'+icon(5)+'　对局记录</button>'+opponents()+'<div class="center"><div><button aria-label="摸牌" class="card back" onclick="takeTurn()" '+(busy||T||end?'disabled':'')+'><div class="bolt"></div></button><label>'+(debt?'摸 '+debt+' 张':'摸牌 · '+D.length)+'</label></div><div>'+card(P.at(-1))+'<label><span style="color:'+['#ff506f','#45b5ff','#ffcc36','#45dfa1'][C]+'">●</span> 当前'+colors[C]+'色</label></div></div><div class="turn '+(T?'waiting':'')+'">'+(end||((T?names[T]+' 的回合':'你的回合')+(debt?' · 待摸 '+debt+' 张'+(!T&&innerWidth>520?' · 仅可叠加或净化':''):duel?' · 决斗 '+duel.left:'')))+'</div><div id="hand" style="--m:'+m+'px">'+h.map((x,i)=>card(x,i).replace('class="card','style="rotate:'+((i-(n-1)/2)*Math.min(2,14/n))+'deg" class="card')).join('')+'</div><footer>'+profile(0)+'<div class="meter"><div style="width:'+n/32*100+'%"></div></div><span style="font:14px monospace">'+n+'/32</span><button class="small" onclick="tidy()">'+icon(6)+'理牌</button><button onclick="show(0)" aria-label="手牌列表">'+icon(5)+'</button></footer>'+extras()}
function historyBox(){ask('对局记录',['关闭'],log.slice(0,60).map(x=>'<p>'+x+'</p>').join(''),true)}
function hint(x){
 if(x.v==='+4')return 'aria-label="万能 +4，打出后指定颜色" title="万能 +4 · 可叠加，打出后指定颜色"'
 if(x.i==null)return x.v!=null?'aria-label="'+name(x)+'"':''
 return 'data-skill="'+x.i+'" aria-label="'+x.v+'，'+desc[x.i]+'，指定下家颜色"'
}
const tip=document.createElement('aside')
tip.id='tip'
tip.setAttribute('popover','manual')
document.body.append(tip)
let anchor
function hideTip(){anchor=null;if(tip.matches(':popover-open'))tip.hidePopover()}
function showTip(e){
 const el=e.target.closest('[data-skill]')
 if(!el)return hideTip()
 if(anchor===el)return
 anchor=el
 const i=+el.dataset.skill,b=el.getBoundingClientRect()
 tip.innerHTML='<strong>'+skills[i]+'</strong><div>'+desc[i]+'</div><small>生效后指定下家颜色</small>'
 tip.showPopover()
 tip.style.left=Math.max(8,Math.min(innerWidth-tip.offsetWidth-8,b.left+(b.width-tip.offsetWidth)/2))+'px'
 tip.style.top=(b.top>tip.offsetHeight+32?b.top-tip.offsetHeight-25:Math.min(innerHeight-tip.offsetHeight-8,b.bottom+8))+'px'
}
document.addEventListener('pointerover',showTip,true)
document.addEventListener('focusin',showTip,true)
document.addEventListener('focusout',hideTip,true)
document.addEventListener('scroll',hideTip,true)
document.addEventListener('pointerout',e=>{if(!e.relatedTarget)hideTip()},true)
window.addEventListener('blur',hideTip)
let online=false,state,local,code='',token='',timer,refreshing=false,sending=false,order=[],round=0,seen=0,mode=0,roomRev=0
const msg=$('#notice')
function toast(s){msg.textContent=s;msg.hidden=false;clearTimeout(msg.timer);msg.timer=setTimeout(()=>msg.hidden=true,3200)}
function cancelBox(){delete modal.dataset.phase;hideTip();if(modal.open)modal.close();modal.className='';modal.onclick=null;modal.oncancel=null}
function box(html){cancelBox();modal.innerHTML=html;modal.showModal()}
function valid(x){return legal(x,debt,C,P[0])}
function profile(i){return '<div class="profile '+(T===i?'active':'')+'">'+face(i)+'<span class="nick">'+names[i]+'</span><span class="count">'+(dead[i]?'爆牌':skip[i]?'冻 '+skip[i]:H[i].length)+'</span></div>'}
function tiles(cards){return cards.map(x=>'<span class="tile c'+x.c+'">'+x.v+'</span>').join('')}
function opponents(){
 let n=names.length
 return '<div class="opps">'+names.map((_,i)=>{
 if(!i)return ''
 const pos=n===2?2:n===3?(i===1?1:3):i
 let count=Math.min(7,H[i].length)
 const backs='<div class="fan">'+Array.from({length:count},(_,j)=>card().replace('class=', 'style="rotate:'+((j-(count-1)/2)*7)+'deg" class=')).join('')+'</div>'
 return '<div class="player p'+pos+'">'+profile(i)+(dead[i]?'':reveal[i]?'<button class="spread" onclick="show('+i+')">明牌 '+tiles(H[i])+'</button>':backs)+'</div>'
 }).join('')+'</div>'
}
function extras(){
 let exposed=state.exposed
 return (reveal[0]?'<div class="publicTag">你的手牌已公开</div>':'')+(online?'<button class="roomTag" onclick="hub()">房间 '+code+'</button>':'')+(exposed?'<button class="last" onclick="snapshot()">透视记录</button>':'')+(end?'<button class="again" onclick="again()">'+(online?'返回房间':'再来一局')+'</button>':'')+(busy&&!end&&state.who===state.me?'<button class="again" onclick="promptPhase()">继续选择</button>':'')
}
function snapshot(){
 let a=state.exposed
 if(a)ask('透视 · '+state.players[a.seat].name,['知道了'],'<p>发动时向全桌公开的 '+a.cards.length+' 张手牌</p><div class="tiles">'+tiles(a.cards)+'</div>',true)
}
function arrange(){
 H[0].sort((a,b)=>mode===1?a.c-b.c||a.v.localeCompare(b.v):mode===2?Number(valid(b))-Number(valid(a)):0)
}
function tidy(){mode=mode===1?2:1;arrange();draw()}
async function show(i){
 let list=H[i].slice(),id=round
 let j=await ask(names[i]+'的手牌',[...list,'关闭'],'<p>'+list.filter(x=>x.i!=null).map(x=>x.v+' · '+desc[x.i]).join('<br>')+'</p>',true,x=>!i&&x.v!=null&&(T||busy||end||!valid(x)))
 if(!i&&id===round&&list[j])play(H[0].indexOf(list[j]))
}
function play(i){let x=H[0][i];if(!T&&!busy&&!end&&x&&valid(x))act({card:x.id})}
function takeTurn(){if(!T&&!busy&&!end)act({draw:true})}
function act(m){if(sending)return;beep(520);if(online)return request('move',m);if(move(local,0,m))render(view(local,0))}
function again(){if(!online)start();else if(state.host===state.me)request('lobby');else hub()}
function start(n=local?.players.length||4,demo=false){
 clearTimeout(timer);online=false;resetChat();code='';seen=0;mode=0;cancelBox()
 local={host:0,players:['你','小焰','阿紫','泡泡','小橘','星尘','小七','阿蓝'].slice(0,n).map((name,i)=>({name,bot:i!==0}))}
 deal(local,demo);nav();render(view(local,0))
}
function setup(){
 box('<h2>单机对战</h2><p>选择电脑人数，重新发牌将结束当前对局。</p><div class="options">'+Array.from({length:7},(_,i)=>'<button onclick="start('+(i+2)+')">'+(i+1)+' 名电脑</button>').join('')+'</div><button onclick="cancelBox()">取消</button>')
}
function render(v){
 round++;state=v;clearTimeout(timer)
 if(modal.open&&modal.dataset.phase==='yes')cancelBox()
 if(v.stage==='lobby'){cancelBox();lobby();$('.net').textContent='复制邀请链接';return}
 if(online)$('.net').textContent='我的房间'
 order=v.players.map((_,i)=>(i+v.me)%v.players.length)
 names=order.map(i=>i===v.me?'你':v.players[i].name)
 H=order.map(i=>v.hands[i]?.slice()||Array(v.counts[i]))
 skip=order.map(i=>v.skip[i]);dead=order.map(i=>v.dead[i]);reveal=order.map(i=>v.reveal[i])
 T=order.indexOf(v.who);C=v.color;debt=v.debt;mult=v.mult;dir=v.dir;duel=v.duel;log=v.history;D={length:v.left};P=[v.top]
 busy=!!v.phase;end=v.stage==='done'?(v.winner===v.me?'你':v.players[v.winner].name)+'获胜！':''
 arrange();draw()
 if(v.exposed&&seen!==v.exposed.id){
  seen=v.exposed.id
  if(!modal.open&&!$('#guide').open&&!(busy&&!T))snapshot()
  else toast('透视已公开手牌，可点击「透视记录」查看')
 }
 if(end){if(!modal.open)ask(end,[online?'查看房间':'再来一局','查看牌桌'],'<p>'+log.slice(0,4).join('<br>')+'</p>',true).then(j=>{if(j===0&&v===state)again()});return}
 if(busy&&!T)promptPhase()
 if(!online&&T)timer=setTimeout(function advance(){
  if(online||state!==v)return
  if(modal.open||$('#guide').open){timer=setTimeout(advance,250);return}
  robot(local);render(view(local,0))
 },busy?350:1000)
}
async function promptPhase(){
 const v=state,q=v.phase
 if(!q||v.me!==q.who||sending)return
 if($('#guide').open)$('#guide').close()
 cancelBox()
 const titles={counter:'抢出净化？',target:v.top.v+' · 选择目标',keep:'保留一张手牌',treasure:'选一张加入手牌',steal:'从下家手中拿走一张',color:v.top.v+' · 指定下家颜色'}
 let options=q.options
 if(q.kind==='target')options=options.map(i=>v.players[i].name+' · '+v.counts[i]+' 张')
 if(q.kind==='counter')options=['放行','净化并选色']
 if(q.kind==='color')options=colors.slice(0,4).map((_,c)=>({c,v:'色'}))
 let body='<p>'+v.history[0]+'</p>'
 if(q.kind==='color'&&v.top.i===7&&v.exposed)body+='<div class="tiles">'+tiles(v.exposed.cards)+'</div>'
 modal.dataset.phase='yes'
 const j=await ask(titles[q.kind],options,body)
 delete modal.dataset.phase
 if(state===v)act({choice:j})
}
function hub(){
 if(online){
  if(state.stage==='lobby')return copyRoom()
  box('<h2>房间 '+code+'</h2><p>'+state.players.map(p=>p.name+(p.bot?'（电脑）':'')).join(' · ')+'</p><p>每次操作限时 90 秒，超时由电脑代选一次。中途退出后由电脑接管座位。</p><button class="primary" onclick="cancelBox()">继续对局</button>'+(state.stage==='done'&&state.host===state.me?'<button onclick="again()">返回大厅</button>':'')+'<button onclick="leave()">退出房间</button>')
  return
 }
 box('<h2>联机大厅</h2><p>2–8 人对战 · 房主可以自由增减电脑</p><label>昵称<input id="nickname" maxlength="8" placeholder="输入昵称" autocomplete="off"></label><button class="primary full" onclick="connect(true)">创建房间</button><div class="join"><input id="roomInput" maxlength="8" placeholder="8 位房间码" aria-label="房间码"><button onclick="connect(false)">加入房间</button></div><p id="problem"></p><button onclick="setup()">单机人数设置</button><button onclick="cancelBox()">返回牌桌</button>')
 $('#nickname').value=localStorage.blastNick||''
 $('#roomInput').value=location.hash.slice(1,9)
}
function lobby(){
 const host=state.host===state.me,a=state.players
 board.className='lobby'
 board.innerHTML='<section class="panel"><div class="row"><h2>等待开局</h2><b>'+a.length+' / 8</b><button onclick="leave()">退出房间</button></div><div class="invite"><div>房间码<div id="code">'+code+'</div></div><button onclick="copyRoom()">复制邀请链接</button></div><div class="seats">'+a.map((p,i)=>'<div class="seat">'+face(i)+'<div>'+p.name+(i===state.me?'（你）':'')+'<small>'+(i===state.host?'房主':p.bot?'电脑':'玩家')+'</small></div>'+(host&&p.bot?'<button aria-label="移除'+p.name+'" onclick="request(\'remove\',{index:'+i+'})">×</button>':'')+'</div>').join('')+(host&&a.length<8?'<button class="add" onclick="request(\'add\')">＋ 添加电脑</button>':'')+'</div><p>把链接或房间码发给朋友。开局后无法加入，每次操作限时 90 秒，超时由电脑代选。</p>'+(host?'<button class="primary full" onclick="request(\'start\')" '+(a.length<2?'disabled':'')+'>开始游戏</button>':'<p>等待房主开始游戏…</p>')+'</section>'
}
async function copyRoom(){try{await navigator.clipboard.writeText(location.origin+'/#'+code);toast('邀请链接已复制')}catch{toast('请分享房间码 '+code)}}
function connect(create){
 let name=$('#nickname').value.trim()
 if(!/^[\p{L}\p{N}_-]{1,8}$/u.test(name))return $('#problem').textContent='昵称限 1–8 个字，可用文字、数字、下划线和短横线'
 localStorage.blastNick=name
 code=create?'':$('#roomInput').value.trim().toUpperCase()
 token=(!create&&sessionStorage.getItem('seat'+code))||crypto.randomUUID()
 request(create?'create':'join',{name})
}
async function leave(){
 if(state.stage==='play'&&await ask('退出房间？',['取消','确认退出'],'<p>电脑将接管你的座位。</p>',true)!==1)return
 request('leave')
}
function resetRoom(){sessionStorage.removeItem('seat'+code);history.replaceState(null,'','/');start()}
async function request(op,data={}){
 const poll=op==='poll'
 if(poll&&(refreshing||sending||!online))return
 if(!poll&&sending)return
 if(poll)refreshing=true;else sending=true
 const key=token
 try{
  const res=await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,token,op,rev:roomRev,...data}),signal:AbortSignal.timeout(10000)})
  if(!res.ok)throw Error()
  const v=await res.json()
  if(key!==token||poll&&(!online||sending))return
  if(v.error){
   if(poll){resetRoom();toast(v.error)}
   else if($('#problem')&&modal.open)$('#problem').textContent=v.error
   else toast(v.error)
   return
  }
  if(v.departed){resetRoom();return}
  if(online&&op!=='poll'&&v.rev>roomRev+1)toast('房间已更新，请确认操作结果');if(v.same||online&&v.rev<=roomRev)return
  if(!online){
   cancelBox();online=true;code=v.code;seen=0;nav()
   sessionStorage.setItem('seat'+code,token);history.replaceState(null,'','/#'+code)
   syncChat()
  }
  roomRev=v.rev
  if(!poll)sending=false
  render(v)
 }catch{if($('#problem')&&modal.open)$('#problem').textContent='连接失败，请重试';else toast('网络连接中断，请稍后重试')}
 finally{if(poll)refreshing=false;else sending=false}
}
const chatPanel=$('#chatPanel'), chatInput=$('#chatInput'), chatThread=$('#chatThread')
const chatForm=$('#chatForm'), chatStatus=$('#chatStatus')
let chatMessages=[], chatSeen=null, chatFetching=false, chatSending=false, chatGeneration=0

function resetChat(){
 chatGeneration++
 chatMessages=[]
 chatSeen=null
 chatFetching=false
 chatSending=false
 chatPanel.hidden=true
 chatInput.value=''
 chatForm.querySelector('button').disabled=false
 chatStatus.textContent=''
 chatThread.replaceChildren()
}
function badgeChat(){
 const badge=$('#chatBadge')
 if(!badge)return
 const unread=chatMessages.filter(m=>!m.mine&&m.id>chatSeen).length
 badge.hidden=!unread
 badge.textContent=unread
}
function drawChat(){
 const follow=chatThread.scrollHeight-chatThread.scrollTop-chatThread.clientHeight<35
 const messages=chatMessages.map(m=>{
  const item=document.createElement('li')
  if(m.mine)item.className='mine'
  const name=document.createElement('strong')
  name.textContent=m.mine?m.name+'（你）':m.name
  const body=document.createElement('p')
  body.textContent=m.body
  item.append(name,body)
  return item
 })
 if(!messages.length){
  const empty=document.createElement('li')
  empty.textContent='还没有消息'
  messages.push(empty)
 }
 chatThread.replaceChildren(...messages)
 if(follow)chatThread.scrollTop=chatThread.scrollHeight
}
function toggleChat(){
 if(!online)return
 chatPanel.hidden=!chatPanel.hidden
 $('#chatButton').setAttribute('aria-expanded',String(!chatPanel.hidden))
 if(chatPanel.hidden){$('#chatButton').focus();return}
 chatSeen=chatMessages.at(-1)?.id??0
 badgeChat()
 drawChat()
 chatThread.scrollTop=chatThread.scrollHeight
 chatInput.focus()
}
async function syncChat(message){
 const send=message!==undefined
 if(!online||chatSending||(!send&&chatFetching))return false
 const generation=chatGeneration
 if(send)chatSending=true
 else chatFetching=true
 try{
  const response=await fetch('/chat',{
   method:'POST', headers:{'Content-Type':'application/json'},
   body:JSON.stringify({code,token,message}), signal:AbortSignal.timeout(7000)
  })
  if(!response.ok)throw Error()
  const data=await response.json()
  if(generation!==chatGeneration)return false
  if(!send&&chatSending)return false
  if(data.error){
   if(send)chatStatus.textContent=data.error
   return false
  }
  const last=data.messages.at(-1)?.id??0
  if(last<(chatMessages.at(-1)?.id??0))return true
  const changed=last!==(chatMessages.at(-1)?.id??0)
  chatMessages=data.messages
  if(chatSeen===null||!chatPanel.hidden)chatSeen=last
  if(changed&&!chatPanel.hidden)drawChat()
  badgeChat()
  return true
 }catch{
  if(send&&generation===chatGeneration)chatStatus.textContent='消息未确认发送，请稍后重试'
  return false
 }finally{
  if(generation===chatGeneration){
   if(send)chatSending=false
   else chatFetching=false
  }
 }
}
chatForm.addEventListener('submit',async event=>{
 event.preventDefault()
 const draft=chatInput.value
 if(!draft.trim()||chatSending)return
 const button=chatForm.querySelector('button'), generation=chatGeneration
 button.disabled=true
 chatStatus.textContent=''
 const sent=await syncChat(draft.trim())
 if(generation!==chatGeneration)return
 button.disabled=false
 if(sent&&chatInput.value===draft)chatInput.value=''
})
$('#chatClose').addEventListener('click',toggleChat)
chatPanel.addEventListener('keydown',event=>{
 if(event.key==='Escape'){event.preventDefault();toggleChat()}
})
setInterval(()=>{if(online)request('poll')},1250)
setInterval(()=>{if(online)syncChat()},1600)
start(4,true)
window.onresize=()=>draw()
if(location.hash.length>1){
 code=location.hash.slice(1,9).toUpperCase();token=sessionStorage.getItem('seat'+code)
 hub();if(token)request('join',{name:localStorage.blastNick||'玩家'})
}
