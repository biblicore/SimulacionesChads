const http=require('http'), crypto=require('crypto'); const R={};
const PAGE=require('fs').readFileSync(__dirname+'/index.html'), PAGE_GZ=require('zlib').gzipSync(PAGE);
const code=()=>crypto.randomBytes(3).toString('hex').toUpperCase();
function turn(d){ const n=d.order.length, i=d.picks.length, r=Math.floor(i/n); return d.order[r%2 ? n-1-(i%n) : i%n]; }   // serpiente
const ops={
  create(b){ const c=code(), pid=code(); R[c]={t:Date.now(), host:pid, players:{[pid]:b.name}, draft:null, ask:null}; return {code:c,pid}; },
  join(b,r){ if(Object.keys(r.players).length>=5) throw 'La sala está llena (5)'; const pid=code(); r.players[pid]=b.name; return {code:b.code,pid}; },
  start(b,r){ if(b.pid!==r.host) throw 'Solo el anfitrión'; const order=Object.keys(r.players);
    r.draft={leagues:b.leagues, pool:b.pool, order, picks:[], total:b.leagues.reduce((a,l)=>a+l.free,0)};
    r.draft.owner=Object.fromEntries(b.leagues.map((l,i)=>[l.key, order[i%order.length]])); return {}; },
  pick(b,r){ const d=r.draft; if(!d||d.picks.length>=d.total) throw 'No hay reparto activo'; if(turn(d)!==b.pid) throw 'No es tu turno';
    const l=d.leagues.find(x=>x.key===b.key); if(!l || !d.pool.some(f=>f.id===b.id) || d.picks.some(p=>p.id===b.id)) throw 'No disponible';
    if(d.picks.filter(p=>p.key===b.key).length>=l.free) throw 'Liga completa';
    d.picks.push({pid:b.pid,key:b.key,id:b.id}); return {}; },
  ask(b,r){ if(b.pid!==r.host) throw 'Solo el anfitrión'; r.ask={n:Date.now(), a:b.a, b:b.b, votes:{}}; return {n:r.ask.n}; },
  vote(b,r){ if(!r.ask||r.ask.closed||r.ask.n!==b.n||!['A','B','R'].includes(b.v)) throw 'Votación cerrada'; r.ask.votes[b.pid]=b.v; return {}; },
  close(b,r){ if(b.pid===r.host && r.ask) r.ask.closed=true; return {}; },
  snap(b,r){ if(b.pid!==r.host) throw 'Solo el anfitrión'; r.snap=b.snap; r.v=(r.v||0)+1; return {}; },
  assets(b,r){ if(b.pid!==r.host) throw 'Solo el anfitrión'; r.assets=r.assets||{}; r.size=r.size||0;
    for(const [k,v] of Object.entries(b.assets)){ if(!r.assets[k] && r.size<6e7){ r.assets[k]=String(v); r.size+=v.length; } } return {}; },
  see(b,r){ return r.v && r.v!==b.v ? {v:r.v, snap:r.snap} : {}; },
  get(b,r){ return {assets:Object.fromEntries(b.ids.map(k=>[k,(r.assets||{})[k]]))}; },
  state(b,r){ const d=r.draft; return {players:r.players, host:r.host, ask:r.ask, draft:d&&{...d, turn:d.picks.length<d.total?turn(d):null}}; },
};
http.createServer((q,s)=>{
  s.setHeader('Access-Control-Allow-Origin','*'); s.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(q.method==='OPTIONS'){ s.writeHead(204); return s.end(); }
  if(q.method!=='POST'){
    if(!['/','/index.html'].includes(q.url.split('?')[0])){ s.writeHead(404); return s.end(); }
    const gz=/gzip/.test(q.headers['accept-encoding']||'');
    s.writeHead(200,{'Content-Type':'text/html; charset=utf-8', ...(gz?{'Content-Encoding':'gzip'}:{})}); return s.end(gz?PAGE_GZ:PAGE); }
  let raw=''; q.on('data',c=>{ raw+=c; if(raw.length>8e6) q.destroy(); });
  q.on('end',()=>{ let out;
    try{ const b=JSON.parse(raw), r=R[b.code];
      if(!Object.hasOwn(ops,b.op)) throw 'Operación desconocida';
      if(b.op!=='create'){ if(!r) throw 'Sala no encontrada'; if(b.op!=='join' && !Object.hasOwn(r.players,b.pid)) throw 'No estás en la sala'; r.t=Date.now(); }
      out=ops[b.op](b,r);
    }catch(e){ out={error:String(e.message||e)}; }
    s.setHeader('Content-Type','application/json'); const j=JSON.stringify(out);
    if(j.length>2000 && /gzip/.test(q.headers['accept-encoding']||'')){ s.setHeader('Content-Encoding','gzip'); return s.end(require('zlib').gzipSync(j)); } s.end(j); });
}).listen(process.env.PORT||3000);
setInterval(()=>{ for(const c in R) if(Date.now()-R[c].t>6*3600e3) delete R[c]; }, 600e3);
