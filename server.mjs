import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {room} from './room.mjs'
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const db=new DatabaseSync(process.env.DB_FILE||'rooms.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, rev INTEGER NOT NULL, state TEXT NOT NULL,updated INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS room_time ON rooms(updated)')
db.exec(`
 CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL, sender TEXT NOT NULL,
  name TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL
 );
 CREATE INDEX IF NOT EXISTS chat_room ON chat_messages(code, id);
 CREATE TRIGGER IF NOT EXISTS delete_room_chat AFTER DELETE ON rooms
 BEGIN DELETE FROM chat_messages WHERE code = OLD.code; END;
`)
const chatRoom = db.prepare('SELECT state, updated FROM rooms WHERE code = ?')
const chatLatest = db.prepare('SELECT created FROM chat_messages WHERE code = ? AND sender = ? ORDER BY id DESC LIMIT 1')
const chatAdd = db.prepare('INSERT INTO chat_messages (code, sender, name, body, created) VALUES (?, ?, ?, ?, ?)')
const chatClean = db.prepare('DELETE FROM chat_messages WHERE code = ? AND id <= (SELECT id FROM chat_messages WHERE code = ? ORDER BY id DESC LIMIT 1 OFFSET 50)')
const chatList = db.prepare('SELECT id, name, body, created, sender = ? AS mine FROM chat_messages WHERE code = ? ORDER BY id DESC LIMIT 50')

function chat({code, token, message}) {
 if(typeof code !== 'string' || !/^[A-Z2-9]{8}$/.test(code) ||
    typeof token !== 'string' || !/^[a-f0-9-]{36}$/.test(token)){
  return {error:'请先加入房间'}
 }
 const row = chatRoom.get(code)
 const now = Date.now()
 const player = row && now-row.updated<86400000 &&
  JSON.parse(row.state).players.find(p=>!p.bot && p.token===token)
 if(!player)return {error:'请先加入房间'}
 if(message!==undefined){
  const body=typeof message==='string'?message.trim():''
  if(!body || body.length>200)return {error:'消息长度须为 1–200 字'}
  const latest=chatLatest.get(code,token)
  if(latest && now-latest.created<800)return {error:'发得太快，请稍后再试'}
  chatAdd.run(code,token,player.name,body,now)
  chatClean.run(code,code)
 }
 return {messages:chatList.all(token,code).reverse()}
}
const adapter={prepare(sql){const stmt=db.prepare(sql);return {bind(...values){return {first:()=>stmt.get(...values),run:()=>({meta:stmt.run(...values)})}}}}}
const html=read('index.html'),js=read('engine.mjs').replaceAll('export ','')+'\n'+read('base.js')
createServer(async(req,res)=>{
 function send(type,data,status=200){res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end(data)}
 try{
 const path=req.url.split('?')[0]
 if(path==='/')return send('text/html',html)
 if(path==='/game.js')return send('text/javascript',js)
 if((path==='/room'||path==='/chat')&&req.method==='POST'&&req.headers['content-type']?.startsWith('application/json')){
 let data='';req.setEncoding('utf8');for await(const chunk of req){data+=chunk;if(data.length>2048)return send('text/plain','Too large',413)}
 const payload=JSON.parse(data)
 return send('application/json',JSON.stringify(path==='/chat'?chat(payload):await room(adapter,payload)))}
 send('text/plain','Not found',404)
 }catch{send('text/plain','Invalid request',400)}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')
