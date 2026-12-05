'use strict';
// CineVault Family - private movie sharing site. Only Node.js needed (no npm install).
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),crypto=require('crypto');
const PORT=+process.env.PORT||3000,ROOT=__dirname;
const DATA=path.join(ROOT,'data'),MOVIES=path.join(ROOT,'movies'),POSTERS=path.join(ROOT,'posters');
const MAX=(+process.env.MAX_GB||20)*1024**3,TOTAL=(+process.env.MAX_TOTAL_GB||0)*1024**3;
const VEXT={'.mp4':'video/mp4','.m4v':'video/mp4','.webm':'video/webm','.mkv':'video/x-matroska','.mov':'video/quicktime','.avi':'video/x-msvideo','.wmv':'video/x-ms-wmv','.flv':'video/x-flv','.mpg':'video/mpeg','.mpeg':'video/mpeg','.ts':'video/mp2t'};
const IEXT={'image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp'},IMIME={'.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
const CATS=['English Movies','Tamil Movies','Tamil Dub Movies','Web Series'];
[DATA,MOVIES,POSTERS].forEach(d=>fs.mkdirSync(d,{recursive:true}));
const jf=n=>path.join(DATA,n);
const load=(n,d)=>{try{return JSON.parse(fs.readFileSync(jf(n),'utf8'))}catch(e){return d}};
const store=(n,o)=>{const t=jf(n)+'.tmp';fs.writeFileSync(t,JSON.stringify(o,null,1));fs.renameSync(t,jf(n))};
let users=load('users.json',{}),movies=load('movies.json',{}),sessions=load('sessions.json',{}),cfg=load('config.json',null);
if(!cfg){cfg={invite:crypto.randomBytes(3).toString('hex')};store('config.json',cfg)}
if(process.env.INVITE_CODE)cfg.invite=process.env.INVITE_CODE;
const send=(res,c,o)=>{res.writeHead(c,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(o))};
const err=(res,c,m)=>send(res,c,{error:m});
const dec=s=>{try{return decodeURIComponent(s||'')}catch(e){return ''}};
const clean=n=>path.basename(String(n)).replace(/[\\\/:*?"<>|\x00-\x1f]/g,'_').replace(/^\.+/,'').slice(0,150);
const hash=(pw,salt)=>crypto.scryptSync(pw,salt,64).toString('hex');
const same=(a,b)=>{const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&crypto.timingSafeEqual(x,y)};
const cookies=req=>{const o={};(req.headers.cookie||'').split(';').forEach(p=>{const i=p.indexOf('=');if(i>0)o[p.slice(0,i).trim()]=p.slice(i+1).trim()});return o};
function auth(req){const t=cookies(req).cv,s=t&&sessions[t];if(!s||Date.now()-s.t>30*864e5)return null;const u=users[s.u];return u?{name:u.name,key:s.u,admin:!!u.admin}:null}
function startSession(res,k){const t=crypto.randomBytes(24).toString('hex'),now=Date.now();
  for(const x in sessions)if(now-sessions[x].t>30*864e5)delete sessions[x];
  sessions[t]={u:k,t:now};store('sessions.json',sessions);
  res.setHeader('Set-Cookie','cv='+t+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000')}
const tries={};
const blocked=ip=>{const t=tries[ip];return t&&t.n>=10&&Date.now()-t.t<6e5};
const fail=ip=>{const t=tries[ip];if(!t||Date.now()-t.t>6e5)tries[ip]={n:1,t:Date.now()};else t.n++};
const body=(req,max=1e5)=>new Promise((ok,no)=>{let b='',n=0;req.on('data',c=>{n+=c.length;if(n>max){req.destroy();no(new Error('big'))}else b+=c});
  req.on('end',()=>{try{ok(JSON.parse(b||'{}'))}catch(e){no(e)}});req.on('error',no)});
const rawBody=(req,max)=>new Promise((ok,no)=>{const c=[];let n=0;req.on('data',d=>{n+=d.length;if(n>max){req.destroy();no(new Error('big'))}else c.push(d)});req.on('end',()=>ok(Buffer.concat(c)));req.on('error',no)});
const used=()=>Object.values(movies).reduce((a,m)=>a+m.size,0);
function serve(req,res,fp,type,extra){
  let s;try{s=fs.statSync(fp)}catch(e){res.writeHead(404);return res.end('Not found')}
  const h=Object.assign({'Content-Type':type,'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff'},extra||{});
  const r=/bytes=(\d*)-(\d*)/.exec(req.headers.range||'');let st;
  if(r&&(r[1]||r[2])){
    const a=r[1]?+r[1]:s.size-(+r[2]);let b=r[1]&&r[2]?+r[2]:s.size-1;b=Math.min(b,s.size-1);
    if(a<0||a>b){res.writeHead(416,{'Content-Range':'bytes */'+s.size});return res.end()}
    h['Content-Range']=`bytes ${a}-${b}/${s.size}`;h['Content-Length']=b-a+1;res.writeHead(206,h);st=fs.createReadStream(fp,{start:a,end:b});
  }else{h['Content-Length']=s.size;res.writeHead(200,h);st=fs.createReadStream(fp)}
  st.on('error',()=>res.end());res.on('close',()=>st.destroy());st.pipe(res);
}
async function route(req,res){
  const u0=new URL(req.url,'http://x'),p=u0.pathname,m=req.method,user=auth(req),ip=req.socket.remoteAddress;
  if(m==='GET'&&(p==='/'||p==='/index.html')){
    return fs.readFile(path.join(ROOT,'public','index.html'),(e,d)=>{if(e){res.writeHead(500);return res.end('public/index.html missing')}
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(d)});}
  if(m==='GET'&&p==='/favicon.ico'){res.writeHead(204);return res.end()}
  if(m!=='GET'&&req.headers['x-requested-with']!=='cv'){req.resume();return err(res,403,'Bad request')}
  if(m==='GET'&&p==='/api/me')return send(res,200,{user:user&&{name:user.name,admin:user.admin},cats:CATS});
  if(m==='POST'&&p==='/api/register'){
    if(blocked(ip)){req.resume();return err(res,429,'Too many attempts. Try again in a few minutes.')}
    const b=await body(req),name=String(b.username||'').trim(),pw=String(b.password||''),k=name.toLowerCase();
    if(!/^[A-Za-z0-9_.-]{3,24}$/.test(name))return err(res,400,'Username must be 3-24 characters (letters, numbers, . _ -)');
    if(pw.length<6)return err(res,400,'Password must be at least 6 characters');
    if(String(b.invite||'').trim().toLowerCase()!==String(cfg.invite).toLowerCase()){fail(ip);return err(res,403,'Invalid family invite code')}
    if(users[k])return err(res,409,'That username is already taken');
    const salt=crypto.randomBytes(16).toString('hex');
    users[k]={name,salt,hash:hash(pw,salt),admin:!Object.keys(users).length,created:Date.now()};store('users.json',users);
    startSession(res,k);return send(res,200,{ok:1});
  }
  if(m==='POST'&&p==='/api/login'){
    if(blocked(ip)){req.resume();return err(res,429,'Too many attempts. Try again in a few minutes.')}
    const b=await body(req),k=String(b.username||'').trim().toLowerCase(),us=users[k];
    if(!us||!same(hash(String(b.password||''),us.salt),us.hash)){fail(ip);return err(res,401,'Wrong username or password')}
    startSession(res,k);return send(res,200,{ok:1});
  }
  if(m==='POST'&&p==='/api/logout'){const t=cookies(req).cv;if(t&&sessions[t]){delete sessions[t];store('sessions.json',sessions)}
    res.setHeader('Set-Cookie','cv=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');return send(res,200,{ok:1})}
  if(!user){req.resume();if(p.startsWith('/api/'))return err(res,401,'Please sign in');res.writeHead(401);return res.end('Please sign in')}
  if(m==='GET'&&p==='/api/movies')return send(res,200,Object.values(movies).sort((a,b)=>b.date-a.date).map(x=>({id:x.id,title:x.title,desc:x.desc,cat:x.cat,by:x.by,size:x.size,date:x.date,poster:!!x.poster,ext:path.extname(x.file).slice(1),can:user.admin||x.by===user.name})));
  if(m==='POST'&&p==='/api/upload'){
    const orig=clean(dec(req.headers['x-filename'])),ext=path.extname(orig).toLowerCase(),len=+req.headers['content-length']||0;
    if(!VEXT[ext]){req.resume();return err(res,400,'Unsupported file type (use mp4, mkv, avi, mov, webm...)')}
    if(len>MAX){req.resume();return err(res,413,'File is too large (limit '+(MAX/1024**3)+' GB)')}
    if(TOTAL&&used()+len>TOTAL){req.resume();return err(res,507,'Server storage is full')}
    const cat=CATS.includes(dec(req.headers['x-cat']))?dec(req.headers['x-cat']):CATS[0];
    const title=dec(req.headers['x-title']).trim().slice(0,120)||orig.replace(/\.[^.]+$/,'').replace(/[._]+/g,' ').trim()||'Untitled';
    const desc=dec(req.headers['x-desc']).trim().slice(0,500);
    const id=crypto.randomBytes(5).toString('hex'),file=id+ext,tmp=path.join(MOVIES,file+'.part'),ws=fs.createWriteStream(tmp);
    let size=0,bad=false;const drop=()=>{ws.destroy();fs.unlink(tmp,()=>{})};
    req.on('data',c=>{size+=c.length;if(size>MAX&&!bad){bad=true;drop();err(res,413,'File is too large');req.destroy()}});
    req.on('close',()=>{if(!req.complete&&!bad)drop()});req.on('error',drop);
    ws.on('error',()=>{if(!res.headersSent)err(res,500,'Could not save file (disk full?)')});
    ws.on('finish',()=>{if(bad)return;fs.renameSync(tmp,path.join(MOVIES,file));
      movies[id]={id,file,orig,title,desc,cat,by:user.name,size,date:Date.now(),poster:''};store('movies.json',movies);send(res,200,{ok:1,id})});
    return req.pipe(ws);
  }
  let mm=/^\/(stream|poster)\/([a-f0-9]{10})$/.exec(p);
  if(m==='GET'&&mm){const x=movies[mm[2]];if(!x){res.writeHead(404);return res.end('Not found')}
    if(mm[1]==='poster'){if(!x.poster){res.writeHead(404);return res.end('No poster')}
      return serve(req,res,path.join(POSTERS,x.poster),IMIME[path.extname(x.poster)],{'Cache-Control':'private, max-age=3600'})}
    const ex=u0.searchParams.get('dl')?{'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(x.orig)}:{};
    return serve(req,res,path.join(MOVIES,x.file),VEXT[path.extname(x.file)]||'application/octet-stream',ex);}
  if(m==='POST'&&p==='/api/poster'){
    const x=movies[u0.searchParams.get('id')],ext=IEXT[String(req.headers['content-type']).split(';')[0]];
    if(!x||!ext||!(user.admin||x.by===user.name)){req.resume();return err(res,400,'Poster must be a JPG, PNG or WEBP image')}
    let buf;try{buf=await rawBody(req,3*1024*1024)}catch(e){return err(res,413,'Poster is too large (max 3 MB)')}
    if(x.poster)fs.unlink(path.join(POSTERS,x.poster),()=>{});
    x.poster=x.id+ext;fs.writeFileSync(path.join(POSTERS,x.poster),buf);store('movies.json',movies);return send(res,200,{ok:1});
  }
  mm=/^\/api\/movies\/([a-f0-9]{10})$/.exec(p);
  if(m==='DELETE'&&mm){const x=movies[mm[1]];if(!x)return err(res,404,'Not found');
    if(!(user.admin||x.by===user.name))return err(res,403,'You can only delete your own uploads');
    fs.unlink(path.join(MOVIES,x.file),()=>{});if(x.poster)fs.unlink(path.join(POSTERS,x.poster),()=>{});
    delete movies[x.id];store('movies.json',movies);return send(res,200,{ok:1});}
  if(p.startsWith('/api/admin')){
    if(!user.admin)return err(res,403,'Admin only');
    if(m==='GET'&&p==='/api/admin'){const cnt={};Object.values(movies).forEach(x=>cnt[x.by]=(cnt[x.by]||0)+1);
      return send(res,200,{invite:cfg.invite,used:used(),users:Object.values(users).map(x=>({name:x.name,admin:!!x.admin,created:x.created,uploads:cnt[x.name]||0}))})}
    if(m==='POST'&&p==='/api/admin/invite'){cfg.invite=crypto.randomBytes(3).toString('hex');store('config.json',cfg);return send(res,200,{invite:cfg.invite})}
  }
  err(res,404,'Not found');
}
const server=http.createServer((req,res)=>{route(req,res).catch(e=>{console.error(e);if(!res.headersSent)err(res,500,'Server error');else res.end()})});
server.requestTimeout=0;server.timeout=0;
process.on('uncaughtException',e=>console.error('Error:',e.message));
server.listen(PORT,'0.0.0.0',()=>{
  console.log('\n🎬 CineVault Family is running!\n');
  console.log('   This computer     : http://localhost:'+PORT);
  Object.values(os.networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal).forEach(i=>console.log('   Family / friends  : http://'+i.address+':'+PORT));
  console.log('\n🔑 FAMILY INVITE CODE : '+cfg.invite+'   (needed to create an account)');
  console.log(Object.keys(users).length?'':'👑 First account you create becomes the Admin.');
  console.log('📁 Movies folder : '+MOVIES+'\n');
});
