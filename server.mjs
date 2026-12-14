import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {room} from './room.mjs'
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8')
const db=new DatabaseSync(process.env.DB_FILE||'rooms.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, rev INTEGER NOT NULL, state TEXT NOT NULL,updated INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS room_time ON rooms(updated)')
const adapter={prepare(sql){const stmt=db.prepare(sql);return {bind(...values){return {first:()=>stmt.get(...values),run:()=>({meta:stmt.run(...values)})}}}}}
const html=read('index.html'),js=read('engine.mjs').replaceAll('export ','')+'\n'+read('base.js')
createServer(async(req,res)=>{
 function send(type,data,status=200){res.writeHead(status,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'});res.end(data)}
 try{
 const path=req.url.split('?')[0]
 if(path==='/')return send('text/html',html)
 if(path==='/game.js')return send('text/javascript',js)
 if(path==='/room'&&req.method==='POST'&&req.headers['content-type']?.startsWith('application/json')){
 let data='';req.setEncoding('utf8');for await(const chunk of req){data+=chunk;if(data.length>2048)return send('text/plain','Too large',413)}
 return send('application/json',JSON.stringify(await room(adapter,JSON.parse(data))))}
 send('text/plain','Not found',404)
 }catch{send('text/plain','Invalid request',400)}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')
