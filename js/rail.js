/* 東京路線マスター */
const icon=(t,c)=>'<span class="'+(c||'')+'"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICONS[t]||ICONS.park)+'</svg></span>';

/* ===== 1. デコード ===== */
const WARDS={},LINES=[],ST=[];
for(const k in D.w)WARDS[k]=D.w[k].map(decPath);
D.s.forEach((r,i)=>ST.push({i:i,ja:r[0],lat:r[1],lon:r[2],ward:r[3]+'区',pax:r[4],
  rank:['easy','normal','hard'][r[5]],level:r[6],lines:[],spots:SPOTS[r[0]]||[]}));
D.l.forEach((r,li)=>{
  const L={i:li,ja:r[0],c:r[1],level:r[2],loop:!!r[3],st:r[4],paths:r[5].map(decPath),code:r[6]||'',op:r[7]||'',yomi:r[8]||'',pax:r[9]||0};
  LINES.push(L); L.st.forEach(s=>{if(ST[s].lines.indexOf(li)<0)ST[s].lines.push(li)});
});
const N=ST.length, PAXMAX=Math.max.apply(null,ST.map(s=>s.pax));
const rad=p=>+(3.2+4.9*Math.sqrt(p/PAXMAX)).toFixed(2);
/* pax は「千人／日」単位で保持している内部値。表示は日本語の慣用表記（万人）に直す */
function fmtPax(p){
  const man=p/10; // 千人→万人
  if(man<1)return Math.round(p*1000).toLocaleString()+'人';
  return (Math.round(man*10)/10).toLocaleString()+'万人';
}

/* ===== 2. グラフ（路線内の隣接＋同一駅での乗換） ===== */
const ADJ={};ST.forEach(s=>ADJ[s.i]=[]);
LINES.forEach(L=>{
  for(let k=0;k<L.st.length-1;k++){
    const a=L.st[k],b=L.st[k+1];
    ADJ[a].push({to:b,line:L.i});ADJ[b].push({to:a,line:L.i});
  }
  if(L.loop&&L.st.length>2){
    const a=L.st[L.st.length-1],b=L.st[0];
    ADJ[a].push({to:b,line:L.i});ADJ[b].push({to:a,line:L.i});
  }
});
/* 乗換回数を最優先、次に駅数で最短経路（ダイクストラ）
   状態=(駅,乗車中の路線)。line=-1 は「まだ乗っていない」= 最初の乗車は乗換に数えない */
const TR=1000;
function route(from,to,allow){
  const ok=l=>!allow||allow.has(l);
  const best={},prev={},key=(s,l)=>s+'@'+l;
  const pq=[];
  const push=(c,s,l)=>{pq.push([c,s,l]);let i=pq.length-1;
    while(i>0){const p=(i-1)>>1;if(pq[p][0]<=pq[i][0])break;const t=pq[p];pq[p]=pq[i];pq[i]=t;i=p}};
  const pop=()=>{const top=pq[0],last=pq.pop();if(pq.length){pq[0]=last;let i=0;
    for(;;){let l=2*i+1,r=l+1,m=i;
      if(l<pq.length&&pq[l][0]<pq[m][0])m=l;
      if(r<pq.length&&pq[r][0]<pq[m][0])m=r;
      if(m===i)break;const t=pq[m];pq[m]=pq[i];pq[i]=t;i=m}}return top};
  best[key(from,-1)]=0;push(0,from,-1);
  let goal=null;
  while(pq.length){
    const cur=pop(),c=cur[0],s=cur[1],l=cur[2];
    if(c>(best[key(s,l)]!==undefined?best[key(s,l)]:1e18))continue;
    if(s===to&&l!==-1){goal=key(s,l);break}
    const es=ADJ[s];
    for(let i=0;i<es.length;i++){
      const e=es[i];
      if(!ok(e.line))continue;
      const nc=c+1+((l===-1||e.line===l)?0:TR);
      const k2=key(e.to,e.line);
      if(best[k2]===undefined||nc<best[k2]){best[k2]=nc;prev[k2]=key(s,l);push(nc,e.to,e.line)}
    }
  }
  if(goal===null)return null;
  const path=[];let k=goal;
  while(k!==undefined){const p=k.split('@');path.unshift({st:+p[0],line:+p[1]});k=prev[k]}
  const legs=[];
  for(let i=1;i<path.length;i++){
    const pv=path[i-1],cu=path[i];
    if(!legs.length||legs[legs.length-1].line!==cu.line)
      legs.push({line:cu.line,from:pv.st,to:cu.st,hops:1,via:[pv.st,cu.st]});
    else{const L=legs[legs.length-1];L.to=cu.st;L.hops++;L.via.push(cu.st)}
  }
  return {legs:legs,hops:legs.reduce((a,l)=>a+l.hops,0),transfers:Math.max(0,legs.length-1)};
}
const hopsOf=(a,b,allow)=>{const r=route(a,b,allow);return r?r.hops:99};

/* ===== 路線シンボル =====
   駅ナンバリングで使われる「色＋アルファベット」を、実物の様式に合わせて描く。
   ・JR東日本／JR東海：line color の角丸四角に白抜き文字
   ・東京メトロ／都営／私鉄：line color の太いリング＋白地、文字は line color
   ・新交通・モノレール・臨海系：角丸四角
   実物の商標そのものを複製するのではなく、案内表示と同じ「色と記号」の
   組み合わせを再現している。現地の標識と同じ手がかりで見分けられる。 */
const SQ_OP=new Set(['JR東日本','JR東海','東京モノレール','ゆりかもめ','東京臨海高速鉄道',
                     '首都圏新都市鉄道','東京都交通局']);
function isDark(c){
  const r=parseInt(c.substr(1,2),16),g=parseInt(c.substr(3,2),16),b=parseInt(c.substr(5,2),16);
  return (r*299+g*587+b*114)/1000 < 150;
}
function logo(li,size){
  const L=LINES[li],s=size||18,code=L.code||'●';
  const sq=SQ_OP.has(L.op);
  const fs=(code.length>=3?s*0.34:(code.length===2?s*0.42:s*0.54));
  if(sq){
    const fg=isDark(L.c)?'#fff':'#1A2530';
    return '<span class="lgo lgo--sq" style="width:'+s+'px;height:'+s+'px;background:'+L.c
      +';color:'+fg+';font-size:'+fs.toFixed(1)+'px;border-radius:'+(s*0.17).toFixed(1)+'px" '
      +'title="'+L.ja+'">'+code+'</span>';
  }
  const bw=Math.max(2,s*0.155);
  return '<span class="lgo lgo--rg" style="width:'+s+'px;height:'+s+'px;border:'+bw.toFixed(1)+'px solid '
    +L.c+';color:'+(isDark(L.c)?L.c:'#3A3A3A')+';font-size:'+fs.toFixed(1)+'px" title="'+L.ja+'">'
    +code+'</span>';
}
const lineTag=(li,size)=>'<span class="ltag">'+logo(li,size)+'<span>'+LINES[li].ja+'</span></span>';
const lineChip=li=>'<span class="chip">'+logo(li,15)+LINES[li].ja+'</span>';

/* ===== 3. 投影・ビュー ===== */
const KC=Math.cos(35.70*Math.PI/180),ORG={lat:35.86,lon:139.53},SC=4600;
const px=lo=>(lo-ORG.lon)*KC*SC, py=la=>(ORG.lat-la)*SC;
const P=ST.map(s=>({x:+px(s.lon).toFixed(1),y:+py(s.lat).toFixed(1)}));
const enc=a=>a.map(q=>px(q[0]).toFixed(1)+','+py(q[1]).toFixed(1)).join(' ');
const AR_T=1.32, AR_W=0.54;
function crPath(pts,closed){
  const n=pts.length;
  if(n<3)return 'M'+pts.map(q=>q[0].toFixed(1)+' '+q[1].toFixed(1)).join('L');
  const at=i=>closed?pts[((i%n)+n)%n]:pts[Math.max(0,Math.min(n-1,i))],KK=0.16;
  let d='M'+pts[0][0].toFixed(1)+' '+pts[0][1].toFixed(1);
  const last=closed?n:n-1;
  for(let i=0;i<last;i++){
    const p0=at(i-1),p1=at(i),p2=at(i+1),p3=at(i+2);
    d+='C'+(p1[0]+(p2[0]-p0[0])*KK).toFixed(1)+' '+(p1[1]+(p2[1]-p0[1])*KK).toFixed(1)+','
      +(p2[0]-(p3[0]-p1[0])*KK).toFixed(1)+' '+(p2[1]-(p3[1]-p1[1])*KK).toFixed(1)+','
      +p2[0].toFixed(1)+' '+p2[1].toFixed(1);
  }
  return d+(closed?'Z':'');
}
const BOUND=(()=>{let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;
  for(const k in WARDS)WARDS[k].forEach(r=>r.forEach(q=>{
    const x=px(q[0]),y=py(q[1]);
    if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}));
  return[x0,y0,x1,y1]})();
function boxOf(idxs,ar,pad,minH){
  const xs=idxs.map(i=>P[i].x),ys=idxs.map(i=>P[i].y);
  const cx=(Math.min.apply(null,xs)+Math.max.apply(null,xs))/2;
  const cy=(Math.min.apply(null,ys)+Math.max.apply(null,ys))/2;
  let h=Math.max(Math.max.apply(null,ys)-Math.min.apply(null,ys)+pad*2,minH),w=h/ar;
  const nw=Math.max.apply(null,xs)-Math.min.apply(null,xs)+pad*2;
  if(w<nw){w=nw;h=w*ar}
  return[cx-w/2,cy-h/2,w,h];
}
const FULL=(()=>{let w=(BOUND[2]-BOUND[0])*1.06,h=w*AR_T;
  const bh=(BOUND[3]-BOUND[1])*1.06; if(h<bh){h=bh;w=h/AR_T}
  return[(BOUND[0]+BOUND[2])/2-w/2,(BOUND[1]+BOUND[3])/2-h/2,w,h]})();
function levelBox(lv,ar){
  const ids=ST.map((s,i)=>i).filter(i=>ST[i].level<=lv);
  return boxOf(ids,ar,70,200);
}
/* 海（区界の下に敷く。陸側は区ポリゴンが上書きするので概形でよい） */
const SEA=[[35.700,139.900],[35.660,139.878],[35.640,139.862],[35.620,139.800],[35.600,139.775],
[35.570,139.772],[35.540,139.800],[35.500,139.790],[35.460,139.740],[35.430,139.900],
[35.470,140.020],[35.700,140.030],[35.660,139.955],[35.628,139.908]];
const PREF=[['埼 玉 県',35.828,139.660],['千 葉 県',35.700,139.955],['神 奈 川 県',35.520,139.630]];
const WLBL=[['千代田',35.6885,139.7530],['中央',35.6740,139.7770],['港',35.6520,139.7480],['新宿',35.6960,139.7130],
['文京',35.7185,139.7440],['台東',35.7130,139.7810],['墨田',35.7130,139.8080],['江東',35.6700,139.8160],
['品川',35.6100,139.7350],['目黒',35.6330,139.7000],['大田',35.5700,139.7200],['世田谷',35.6400,139.6450],
['渋谷',35.6650,139.7060],['中野',35.7060,139.6700],['杉並',35.6980,139.6300],['豊島',35.7290,139.7150],
['北',35.7620,139.7330],['荒川',35.7360,139.7760],['板橋',35.7660,139.6870],['練馬',35.7450,139.6300],
['足立',35.7740,139.7960],['葛飾',35.7520,139.8500],['江戸川',35.7050,139.8700]];

/* ===== 4. 状態 ===== */
const MODES={map:{l:'地図タップ',d:'駅の位置'},quiz:{l:'4択クイズ',d:'路線・並び'},
 route:{l:'経路組み立て',d:'乗換ルート'},spot:{l:'スポット連想',d:'駅⇔名所'}};
const DIFF={easy:{l:'易しい',d:'主要駅のみ',r:['easy']},
 normal:{l:'ふつう',d:'標準的な駅まで',r:['easy','normal']},
 hard:{l:'上級',d:'全駅',r:['easy','normal','hard']}};
/* レベルの見出しは実データから生成する（路線の内訳とずれないように） */
const LV=(()=>{
  const T=['入門','都心の主要路線','私鉄・JR各線','23区コンプリート'];
  return [1,2,3,4].map(n=>{
    const add=LINES.filter(L=>L.level===n);
    const cumL=LINES.filter(L=>L.level<=n);
    const cs={};LINES.forEach(L=>{if(L.level<=n)L.st.forEach(x=>{cs[x]=1})});
    const names=add.map(L=>L.ja);
    return{n:n,t:T[n-1],
      d:'計'+cumL.length+'路線 '+Object.keys(cs).length+'駅　＋'
        +names.slice(0,3).join('・')+(names.length>3?' ほか'+(names.length-3)+'路線':''),
      add:names,lines:cumL.length,stations:Object.keys(cs).length};
  });
})();
const ROUND=10;
let state={user:null,isAdmin:false,admin:false,level:1,diff:'normal',modes:['map','quiz','route','spot'],off:{},
  progress:{unlocked:1,totalQ:0,totalOK:0,best:{},study:{}},session:null,check:null,dirty:false,openLines:false,t0:0,
  qLevel:null,qLine:null,quizLine:null,mixMode:false,mixOff:{},mixSort:'unlock',mixAsc:true};
function touch(){state.dirty=true;const b=document.getElementById('saveBtn');if(b)b.className='savebtn is-dirty'}
async function saveNow(){
  if(!state.user)return false;
  const a=await getAccounts();
  if(!a[state.user])return false;
  a[state.user].progress=state.progress;
  a[state.user].level=state.level;a[state.user].diff=state.diff;
  a[state.user].saved=new Date().toISOString();
  await putAccounts(a);
  try{await STORE.set(SKEY,state.user)}catch(e){}
  state.dirty=false;
  const b=document.getElementById('saveBtn');if(b)b.className='savebtn';
  return true;
}
function applyAccount(rec){
  state.progress=Object.assign(blankProgress(),rec.progress||{});
  state.qLevel=null;state.qLine=null;state.mixOff={};
  state.review=null;state.check=null;
  state.progress.study=state.progress.study||{};
  migrateStudy(state.progress);
  state.level=state.admin?(rec.level||1):Math.min(rec.level||1,state.progress.unlocked);
  state.diff=rec.diff||'normal';state.off={};state.dirty=false;
}
const save=()=>{touch()};

const activeLines=()=>{const s=new Set();LINES.forEach(L=>{if(L.level<=state.level&&!state.off[L.i])s.add(L.i)});return s};
const maxLevel=()=>state.admin?4:state.progress.unlocked;
function pool(){
  const al=activeLines(),rk=DIFF[state.diff].r;
  return ST.filter(s=>rk.indexOf(s.rank)>=0&&s.lines.some(l=>al.has(l)));
}
const poolIdx=()=>pool().map(s=>s.i);

/* ===== アカウント（簡易・端末内保存） =====
   パスワードは平文では保存せず、ハッシュ化した値だけを保存します。
   端末内の学習記録を分けるための簡易機能で、本格的な認証ではありません。 */
const AKEY='trm:accounts', SKEY='trm:lastUser';
/* 保存先：Claudeのアーティファクト内では window.storage、
   一般のWebサーバーに置いた場合は localStorage を使う */
const STORE=(()=>{
  const ws=(typeof window!=='undefined')&&window.storage&&typeof window.storage.get==='function';
  if(ws)return{
    kind:'artifact',
    get:async k=>{try{return await window.storage.get(k)}catch(e){return null}},
    set:async(k,v)=>{try{return await window.storage.set(k,v)}catch(e){return null}}
  };
  let ok=false;
  try{localStorage.setItem('trm:test','1');localStorage.removeItem('trm:test');ok=true}catch(e){}
  if(ok)return{
    kind:'local',
    get:async k=>{const v=localStorage.getItem(k);return v===null?null:{value:v}},
    set:async(k,v)=>{localStorage.setItem(k,v);return{}}
  };
  const mem={};
  return{kind:'memory',
    get:async k=>mem[k]===undefined?null:{value:mem[k]},
    set:async(k,v)=>{mem[k]=v;return{}}};
})();
async function sha(str){
  try{
    const b=new TextEncoder().encode(str+'::trm-salt');
    const h=await crypto.subtle.digest('SHA-256',b);
    return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }catch(e){
    let h=5381;for(let i=0;i<str.length;i++)h=((h<<5)+h+str.charCodeAt(i))|0;
    return 'f'+(h>>>0).toString(16);
  }
}
async function getAccounts(){
  try{const r=await STORE.get(AKEY);return r&&r.value?JSON.parse(r.value):{}}catch(e){return {}}
}
async function putAccounts(a){try{await STORE.set(AKEY,JSON.stringify(a))}catch(e){}}
/* stageDone・srs はここに入れない（古い記録と合わせたときに引き継ぎ済みと誤判定するため）。migrateStudy が作る */
function blankProgress(){return{unlocked:1,totalQ:0,totalOK:0,best:{},study:{},clear:{},unlockedLines:[]}}

/* 管理者判定：平文は保存せず、ハッシュ値の一致だけで判定する */
const ADMIN_NAME='オレオ';
const ADMIN_HASH=['3830b1910079e19bead526b23040c4ac802965adf723cb562ec20ccac9a1707f','f3b6d4ce3'];
const isAdminCred=(name,hash)=>name===ADMIN_NAME&&ADMIN_HASH.indexOf(hash)>=0;

/* ===== 復習（間隔反復） ===== */
const REVIEW_DAYS=[1,3,7,16,35,90];
const DAY=86400000;
/* 記録は2種類（2026-09-29 に作り直し）
   progress.stageDone["路線:区間番号"]=合格した時刻 …… 区間に合格したか（進み具合の表示用）
   progress.srs["路線:駅"]={n,last,next} …………… 復習の予定は駅ごとに1つ。どの区間で合格しても同じ記録を更新する
   復習は「重ならない区間」の単位で出す（全線通しの区間は復習に出さない）ので、同じ駅を二重に復習しない */
const srsKey=(li,g)=>li+':'+g;
const stRange=(li,si)=>{const L=LINES[li],r=stagesOf(L)[si];return r?L.st.slice(r[0],r[1]):[]};
const isFullStage=(li,si)=>{const L=LINES[li],r=stagesOf(L)[si];return !!r&&stagesOf(L).length>1&&r[0]===0&&r[1]===L.st.length};
/* 区間の駅の記録をまとめたもの（いちばん早い復習日・いちばん低い段階）。記録がなければ null */
function stRec(li,si){
  const s=state.progress.srs||{};let n=99,next=Infinity,any=false;
  stRange(li,si).forEach(g=>{const v=s[srsKey(li,g)];if(v){any=true;n=Math.min(n,v.n);next=Math.min(next,v.next)}});
  return any?{n:n,next:next}:null;
}
function markCleared(li,si,ok){
  const p=state.progress,now=Date.now();
  p.srs=p.srs||{};p.stageDone=p.stageDone||{};
  stRange(li,si).forEach(g=>{
    const k=srsKey(li,g),cur=p.srs[k];
    if(ok){
      /* 初めて → 1段目。復習日が来ていた駅だけ間隔を伸ばす（来ていない駅はそのまま） */
      if(!cur)p.srs[k]={n:0,last:now,next:now+REVIEW_DAYS[0]*DAY};
      else if(cur.next<=now){const n=Math.min(REVIEW_DAYS.length-1,cur.n+1);
        p.srs[k]={n:n,last:now,next:now+REVIEW_DAYS[n]*DAY}}
    }else if(cur){
      /* 不合格：すでに覚えていた駅は間隔を最初に戻す（まだ覚えていない駅は記録しない） */
      p.srs[k]={n:0,last:now,next:now+REVIEW_DAYS[0]*DAY};
    }
  });
  if(ok){
    p.stageDone[stKey(li,si)]=now;
    /* 全線通しに合格したら、6駅ずつの区間もすべて合格扱いにする */
    if(isFullStage(li,si))stagesOf(LINES[li]).forEach((r,j)=>{if(!p.stageDone[stKey(li,j)])p.stageDone[stKey(li,j)]=now});
  }
  touch();
}
function dueList(){
  const out=[],now=Date.now(),s=state.progress.srs||{};
  LINES.forEach(L=>{
    if(L.level>state.level&&!state.admin)return;
    stagesOf(L).forEach((r,si)=>{
      if(!stDone(L.i,si)||isFullStage(L.i,si))return;
      let over=-1,n=99;
      stRange(L.i,si).forEach(g=>{const v=s[srsKey(L.i,g)];
        if(v&&v.next<=now){over=Math.max(over,Math.floor((now-v.next)/DAY));n=Math.min(n,v.n)}});
      if(over>=0)out.push({li:L.i,si:si,over:over,n:n});
    });
  });
  return out.sort((a,b)=>b.over-a.over);
}
/* 以前の区間の刻み方（6→12→24駅…と重なる）。古い記録を引き継ぐときだけ使う */
function oldStagesOf(L){
  const n=L.st.length,out=[];
  if(n<=6)return[[0,n]];
  let size=6;
  while(true){
    for(let s=0;s<n;s+=size){
      let e=Math.min(n,s+size);
      if(n-e>0&&n-e<6)e=n;
      if(e-s>=2)out.push([s,e]);
      if(e>=n)break;
    }
    if(size>=n)break;
    size=Math.min(n,size*2);
  }
  const last=out[out.length-1];
  if(!last||last[1]-last[0]<n)out.push([0,n]);
  const seen={},uniq=[];
  out.forEach(x=>{const k=x[0]+'-'+x[1];if(!seen[k]){seen[k]=1;uniq.push(x)}});
  return uniq;
}
/* 古い記録（progress.study：区間ごとの復習予定）を、駅ごとの記録と新しい区間の合格に引き継ぐ。
   古い記録は消さずに残す（stageDone がすでにあれば何もしない） */
function migrateStudy(p){
  if(p.stageDone)return;
  p.stageDone={};p.srs={};
  const old=p.study||{},now=Date.now();
  const fullDone={};
  for(const k in old){
    const a=k.split(':'),li=+a[0],si=+a[1],L=LINES[li];
    if(!L)continue;
    const r=oldStagesOf(L)[si];if(!r)continue;
    let v=old[k];
    if(v===1||v===true||!v||typeof v!=='object')v={n:0,last:now,next:now+REVIEW_DAYS[0]*DAY};
    if(r[0]===0&&r[1]===L.st.length)fullDone[li]=1;
    for(let j=r[0];j<r[1];j++){
      const sk=srsKey(li,L.st[j]),cur=p.srs[sk];
      if(!cur||v.n>cur.n||(v.n===cur.n&&v.next<cur.next))p.srs[sk]={n:v.n,last:v.last||now,next:v.next};
    }
  }
  LINES.forEach(L=>{
    stagesOf(L).forEach((r,si)=>{
      const full=isFullStage(L.i,si);
      const ok=full?!!fullDone[L.i]:L.st.slice(r[0],r[1]).every(g=>p.srs[srsKey(L.i,g)]);
      if(ok)p.stageDone[stKey(L.i,si)]=now;
    });
  });
}
const fmtDue=ms=>{const d=Math.ceil((ms-Date.now())/DAY);
  return d<=0?'今すぐ':(d===1?'明日':d+'日後')};

/* ===== 5. 地図 ===== */
/* 路線マスターの地図の区の色：路線の色が主役になるよう、落ち着いた暗い青灰色の1系統にし、
   隣り合う区（WARD_ADJ）は明るさを変えて区別する。隣接の多い区から順に貪欲彩色 */
const RAIL_WARD_LIGHT = [15, 20, 25, 30];
let RAIL_WARD_FILL = null;
function railWardFill(k){
  if(!RAIL_WARD_FILL){
    const shade = {}, names = Object.keys(WARD_ADJ)
      .sort((a,b)=>WARD_ADJ[b].length-WARD_ADJ[a].length);
    names.forEach(n=>{
      const used = new Set(WARD_ADJ[n].map(m=>shade[m]).filter(v=>v!==undefined));
      let s = 0; while(used.has(s)) s++;
      shade[n] = s;
    });
    RAIL_WARD_FILL = {};
    names.forEach(n=>RAIL_WARD_FILL[n+'区'] = 'hsl(205,16%,'+RAIL_WARD_LIGHT[shade[n] % RAIL_WARD_LIGHT.length]+'%)');
  }
  return RAIL_WARD_FILL[k] || 'hsl(205,16%,20%)';
}

function buildMap(o){
  o=Object.assign({labels:'auto',interactive:false,onTap:null,ar:AR_T,view:null,marks:[],
    legend:false,maxVh:0,lv:state.level,routeLegs:null,focusLine:null,locked:false,hlWard:null,
    hideNames:false},o||{});
  /* hideNames：駅名を伏せておき、駅を押すとその駅名を出す（もう一度押すと伏せる）。学習の確認テストのヒント地図用 */
  const view=o.view||levelBox(o.lv,o.ar);
  let locked=!!o.locked;
  const wrap=el('div','map-wrap');
  if(o.maxVh)wrap.style.maxWidth=(o.maxVh/o.ar).toFixed(1)+'vh';
  /* 固定中は指の操作をページに渡す。操作モードのときだけ地図が受け取る */
  const setTouch=()=>{wrap.style.touchAction=locked?'auto':'none'};
  setTouch();
  let vb=view.slice();
  const svg=sv('svg',{viewBox:vb.join(' '),preserveAspectRatio:'xMidYMid meet'});

  PREF.forEach(p=>svg.appendChild(tx(px(p[2]),py(p[1]),'lbl--pref',p[0])));
  svg.appendChild(sv('polygon',{points:enc(SEA.map(q=>[q[1],q[0]])),fill:'var(--sea)'}));
  svg.appendChild(tx(px(139.885),py(35.560),'lbl--geo','東 京 湾'));
  let wi=0;
  for(const k in WARDS){
    const hl=(o.hlWard===k);
    const f=hl?'#4FA85A':railWardFill(k);wi++;
    WARDS[k].forEach(r=>svg.appendChild(sv('polygon',
      {points:enc(r),fill:f,stroke:hl?'var(--yamanote)':'var(--wardline)',
       'stroke-width':hl?2.4:1.1,'stroke-linejoin':'round'})));
  }
  WLBL.forEach(w=>svg.appendChild(tx(px(w[2]),py(w[1]),
    (o.hlWard===w[0]||o.hlWard===w[0]+'区')?'wardname wardname--hl':'wardname',w[0]+'区')));

  const al=activeLines();
  const shown=LINES.filter(L=>L.level<=o.lv);
  const legSet={};
  if(o.routeLegs)o.routeLegs.forEach(g=>{legSet[g.line]=1});
  const relLine={};
  if(o.marks.length||o.focusLine!=null){
    if(o.focusLine!=null)relLine[o.focusLine]=1;
    o.marks.forEach(m=>ST[m.idx].lines.forEach(l=>{
      if(o.focusLine==null||l===o.focusLine)relLine[l]=1}));
  }
  const hasRelLine=Object.keys(relLine).length>0;
  shown.forEach(L=>{
    let on=al.has(L.i), hi=legSet[L.i];
    if(o.focusLine!==null&&o.focusLine!==undefined){hi=(L.i===o.focusLine);on=hi}
    if(hasRelLine&&!relLine[L.i]){on=false;hi=false}
    L.paths.forEach(pp=>{
      if(pp.length<2)return;
      svg.appendChild(sv('path',{d:crPath(pp.map(q=>[px(q[0]),py(q[1])]),false),fill:'none',
        stroke:L.c,'stroke-width':hi?4.4:(on?2.6:1.35),'stroke-linecap':'round','stroke-linejoin':'round',
        opacity:hi?1:(on?.85:(hasRelLine?.13:.28))}));
    });
  });

  const mkOf=i=>{for(let k=0;k<o.marks.length;k++)if(o.marks[k].idx===i)return o.marks[k];return null};
  const vis=ST.map((s,i)=>i).filter(i=>ST[i].level<=o.lv);
  const scale=vb[2]/700;
  const gapY=Math.max(9,11*scale), placed=[];
  /* この問題に関係する路線・駅（解説地図で強弱をつけるため） */
  const relSet={};
  if(o.marks.length||o.focusLine!=null){
    if(o.focusLine!=null&&LINES[o.focusLine])LINES[o.focusLine].st.forEach(x=>{relSet[x]=1});
    o.marks.forEach(m=>{
      relSet[m.idx]=1;
      ST[m.idx].lines.forEach(l=>{
        if(o.focusLine!=null&&l!==o.focusLine)return;
        LINES[l].st.forEach(x=>{if(relSet[x]===undefined)relSet[x]=1});
      });
    });
  }
  const hasRel=Object.keys(relSet).length>0;
  /* ラベルのおおよその幅（世界座標）。強調ラベルは大きいので広く取る */
  const wOf=i=>{const mk=mkOf(i);
    return (mk?12.5:9)*scale*ST[i].ja.length*0.62+(rad(ST[i].pax)+6)*scale};
  const showL={};
  if(o.labels!=='none'){
    const fl=o.focusLine;
    const order=vis.slice().sort((a,b)=>{
      const A=mkOf(a)?1:0,B=mkOf(b)?1:0; if(A!==B)return B-A;
      if(hasRel){const X=relSet[a]!==undefined?1:0,Y=relSet[b]!==undefined?1:0;if(X!==Y)return Y-X}
      if(fl!==null&&fl!==undefined){
        const X=ST[a].lines.indexOf(fl)>=0?1:0,Y=ST[b].lines.indexOf(fl)>=0?1:0;
        if(X!==Y)return Y-X;}
      return ST[b].pax-ST[a].pax});
    order.forEach(i=>{
      if(o.labels==='marks'&&!mkOf(i))return;
      const p=P[i],mk=mkOf(i),half=wOf(i)/2;
      const vGap=mk?gapY*1.55:gapY;
      const free=d=>!placed.some(q=>Math.abs(q.y-(p.y+d))<Math.max(vGap,q.v)
        &&Math.abs(q.x-p.x)<(q.half+half)*0.66);
      let dy=null;
      const cand=mk?[0,gapY*1.5,-gapY*1.5]:[0,gapY*1.3,-gapY*1.3,gapY*2.4,-gapY*2.4];
      for(let z=0;z<cand.length;z++)if(free(cand[z])){dy=cand[z];break}
      if(dy===null&&mk)dy=0;
      if(dy!==null){showL[i]=dy;placed.push({x:p.x,y:p.y+dy,half:half,v:vGap})}
    });
  }
  const groups={};
  vis.forEach(i=>{
    const s=ST[i];
    let on=s.lines.some(l=>al.has(l));
    if(o.focusLine!==null&&o.focusLine!==undefined)on=(s.lines.indexOf(o.focusLine)>=0);
    const mk=mkOf(i);
    const g=sv('g',{class:'st-g','data-idx':i});
    if((o.interactive&&on)||o.hideNames)g.setAttribute('data-tap','1');
    g.appendChild(sv('circle',{cx:P[i].x,cy:P[i].y,r:16,class:'st-hit'}));
    g.appendChild(sv('circle',{cx:P[i].x,cy:P[i].y,r:rad(s.pax),class:'st-dot',
      opacity:mk?1:(hasRel&&relSet[i]===undefined?.17:(on?1:.35))}));
    if(showL[i]!==undefined){
      const lf=P[i].x<(vb[0]+vb[2]/2),off=rad(s.pax)+4;
      /* 問題で扱う駅＝強調、関係する路線の駅＝通常、それ以外＝参照できる程度に薄く */
      const cls=mk?'lbl--mk':(hasRel&&relSet[i]===undefined?'lbl--far':'lbl--st');
      const labelText=(mk&&mk.kind==='blank'&&!o.hideNames)?'？':s.ja;
      const t=tx(P[i].x+(lf?-off:off),P[i].y+3.5+showL[i],cls+(mk&&mk.kind==='blank'&&!o.hideNames?' lbl--blank':''),labelText,lf?'end':'start');
      if(o.hideNames)t.setAttribute('visibility','hidden');
      g.appendChild(t);
    }
    if(mk)g.setAttribute('class','st-g '+(mk.kind==='right'?'is-r':(mk.kind==='blank'?'is-blank':'is-w')));
    svg.appendChild(g);groups[i]=g;
  });
  wrap.appendChild(svg);
  if(o.hideNames){
    o.interactive=true;
    o.onTap=(i,g)=>{
      let t=g.querySelector('text');
      if(!t){   // 混み合って名前の場所がなかった駅は、駅のすぐ横に出す
        const lf=P[i].x<(vb[0]+vb[2]/2),off=rad(ST[i].pax)+4;
        t=tx(P[i].x+(lf?-off:off),P[i].y+3.5,mkOf(i)?'lbl--mk':'lbl--st',ST[i].ja,lf?'end':'start');
        t.setAttribute('visibility','hidden');g.appendChild(t);
      }
      const show=t.getAttribute('visibility')==='hidden';
      t.setAttribute('visibility',show?'visible':'hidden');
      if(show)svg.appendChild(g);   // 出した名前がほかの駅に隠れないよう前面へ
    };
  }

  const pts=new Map();let last=null,pinch=null,moved=0,downG=null;
  const apply=()=>svg.setAttribute('viewBox',vb.map(v=>v.toFixed(1)).join(' '));
  const rect=()=>svg.getBoundingClientRect();
  const toS=(cx,cy)=>{const r=rect();return{x:vb[0]+(cx-r.left)/r.width*vb[2],y:vb[1]+(cy-r.top)/r.height*vb[3]}};
  const zoomAt=(f,cx,cy)=>{const nw=Math.min(FULL[2]*1.25,Math.max(60,vb[2]*f)),k=nw/vb[2],p=toS(cx,cy);
    vb[0]=p.x-(p.x-vb[0])*k;vb[1]=p.y-(p.y-vb[1])*k;vb[2]=nw;vb[3]=nw*o.ar;apply()};
  const zc=f=>{const r=rect();zoomAt(f,r.left+r.width/2,r.top+r.height/2)};
  const clearDrag=()=>{pts.clear();last=null;pinch=null;downG=null;wrap.classList.remove('is-drag')};
  svg.addEventListener('pointerdown',e=>{
    if(locked){downG=e.target.closest?e.target.closest('.st-g[data-tap]'):null;
      if(downG&&o.interactive&&o.onTap){o.onTap(+downG.getAttribute('data-idx'),downG);downG=null}return}
    pts.set(e.pointerId,e);
    if(pts.size===1){last={x:e.clientX,y:e.clientY};moved=0;wrap.classList.add('is-drag');
      downG=e.target.closest?e.target.closest('.st-g[data-tap]'):null}
    if(pts.size===2){const a=[...pts.values()];pinch=Math.hypot(a[0].clientX-a[1].clientX,a[0].clientY-a[1].clientY);downG=null}});
  svg.addEventListener('pointermove',e=>{
    if(locked)return;
    /* ボタンが押されていないのに移動が来たら、外でクリックが離されている */
    if(e.buttons===0&&e.pointerType!=='touch'){if(pts.size)clearDrag();return}
    if(!pts.has(e.pointerId))return;
    pts.set(e.pointerId,e);
    if(pts.size===2&&pinch){const a=[...pts.values()];
      const d=Math.hypot(a[0].clientX-a[1].clientX,a[0].clientY-a[1].clientY);
      if(d>0){zoomAt(pinch/d,(a[0].clientX+a[1].clientX)/2,(a[0].clientY+a[1].clientY)/2);pinch=d;moved=99}return}
    if(pts.size===1&&last){const r=rect();
      const dx=(e.clientX-last.x)/r.width*vb[2],dy=(e.clientY-last.y)/r.height*vb[3];
      moved+=Math.abs(dx)+Math.abs(dy);vb[0]-=dx;vb[1]-=dy;apply();last={x:e.clientX,y:e.clientY}}});
  const fin=()=>{wrap.classList.remove('is-drag');
    if(moved<9&&downG&&o.interactive&&o.onTap)o.onTap(+downG.getAttribute('data-idx'),downG);
    downG=null;last=null;pinch=null};
  ['pointerup','pointercancel'].forEach(ev=>svg.addEventListener(ev,e=>{
    pts.delete(e.pointerId);if(pts.size===0)fin();else if(pts.size<2)pinch=null}));
  /* 地図の外でクリックを離した場合も確実に終了させる */
  const winUp=e=>{if(!pts.size)return;pts.delete(e.pointerId);if(pts.size===0)clearDrag()};
  window.addEventListener('pointerup',winUp);
  window.addEventListener('pointercancel',winUp);
  window.addEventListener('blur',()=>{if(pts.size)clearDrag()});
  svg.addEventListener('pointerleave',()=>{if(pts.size===1&&last)lastLeave=true});
  let lastLeave=false;
  svg.addEventListener('pointerenter',e=>{
    if(lastLeave&&e.buttons===0){clearDrag()}
    lastLeave=false});
  svg.addEventListener('wheel',e=>{if(locked)return;e.preventDefault();zoomAt(e.deltaY>0?1.14:0.88,e.clientX,e.clientY)},{passive:false});

  const tl=el('div','map-tools');
  const mb=(s2,fn,l)=>{const b=el('button',null,s2);b.setAttribute('aria-label',l);
    b.onclick=ev=>{ev.stopPropagation();fn()};return b};
  tl.appendChild(mb('＋',()=>zc(0.76),'拡大'));
  tl.appendChild(mb('－',()=>zc(1.3),'縮小'));
  tl.appendChild(mb('⤢',()=>{vb=FULL.slice();vb[3]=vb[2]*(vb[2]?o.ar:o.ar);apply()},'23区全体'));
  tl.appendChild(mb('⟲',()=>{vb=view.slice();apply()},'既定表示'));
  wrap.appendChild(tl);
  if(o.locked){
    tl.style.display='none';
    const lk=el('button','maplock','🔒 地図を操作する');
    lk.onclick=ev=>{ev.stopPropagation();
      locked=!locked;
      lk.className=locked?'maplock':'maplock is-on';
      lk.textContent=locked?'🔒 地図を操作する':'✋ 操作中（押すと固定）';
      tl.style.display=locked?'none':'flex';
      setTouch();};
    wrap.appendChild(lk);
  }
  if(o.legend){
    const ls=shown.filter(L=>al.has(L.i)).slice(0,5);
    wrap.appendChild(el('div','map-legend',
      ls.map(L=>'<span style="color:'+L.c+'">━</span> '+L.ja).join('　')
      +(shown.length>5?' ほか'+(shown.length-5)+'路線':'')
      +'<br><u></u><u class="s"></u> 丸の大きさ＝乗降客数'));
  }
  return {wrap:wrap,svg:svg,groups:groups};
}
/* 対象駅の前後1駅までを含めて範囲を決める */
function withNeighbors(idxs,li){
  const set={},add=i=>{if(i!=null&&i>=0)set[i]=1};
  idxs.forEach(add);
  idxs.forEach(i=>{
    const ls=(li!=null&&ST[i].lines.indexOf(li)>=0)?[li]:ST[i].lines;
    ls.forEach(l=>{
      const L=LINES[l],k=L.st.indexOf(i);
      if(k<0)return;
      let a=k-1,b=k+1;
      if(L.loop){a=(a+L.st.length)%L.st.length;b=b%L.st.length}
      if(a>=0&&a<L.st.length)add(L.st[a]);
      if(b>=0&&b<L.st.length)add(L.st[b]);
    });
  });
  return Object.keys(set).map(Number);
}
/* 範囲の形に合わせて縦横比を決める（極端な縮尺にはしない） */
function wardKey(name){
  if(!name)return null;
  if(WARDS[name])return name;
  if(WARDS[name+'区'])return name+'区';
  const t=name.replace(/区$/,'');
  return WARDS[t]?t:null;
}
function wardPts(name){
  const k=wardKey(name),out=[];
  if(k)WARDS[k].forEach(r=>r.forEach(c=>out.push({x:px(c[0]),y:py(c[1])})));
  return out;
}
function fitBox(idxs,extra){
  const pts=idxs.map(i=>P[i]).concat(extra||[]);
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
  const x0=Math.min.apply(null,xs),x1=Math.max.apply(null,xs);
  const y0=Math.min.apply(null,ys),y1=Math.max.apply(null,ys);
  let w=x1-x0,h=y1-y0;
  const pad=Math.max(38,Math.max(w,h)*0.16);
  w+=pad*2;h+=pad*2;
  const MINW=120;
  if(w<MINW){h+=MINW-w;w=MINW}
  if(h<MINW*0.42){h=MINW*0.42}
  let ar=h/w;
  const AR_MIN=0.34,AR_MAX=1.15;      // 横長すぎ・縦長すぎを防ぐ
  if(ar<AR_MIN){ar=AR_MIN;h=w*ar}
  else if(ar>AR_MAX){ar=AR_MAX;w=h/ar}
  return{box:[(x0+x1)/2-w/2,(y0+y1)/2-h/2,w,h],ar:ar};
}
function miniMap(idxs,marks,legs,li,ward,extra){
  const ids=withNeighbors(idxs,li);
  const f=fitBox(ids,wardPts(ward));
  return buildMap(Object.assign({view:f.box,ar:f.ar,labels:'auto',marks:marks,routeLegs:legs,
    lv:Math.max(state.level,Math.max.apply(null,ids.map(i=>ST[i].level))),locked:true,
    hlWard:wardKey(ward)},extra||{})).wrap;
}

/* ===== 6. 駅名標 ===== */
function plate(s,o){
  o=Object.assign({left:null,right:null,blank:false},o||{});
  const p=el('div','plate'+(o.blank?' plate--blank':'')),b=el('div','plate__b');
  if(!o.blank){
    const ln=el('div','plate__n');
    ln.innerHTML=s.lines.slice(0,7).map(l=>logo(l,19)).join('');
    b.appendChild(ln); b.appendChild(el('div','plate__w',s.ward));
  }
  b.appendChild(el('div','plate__name',o.blank?'？':s.ja));
  b.appendChild(el('div','plate__r',o.blank?'':(s.pax?fmtPax(s.pax)+'／日':'')));
  if(o.left!==null||o.right!==null){
    const nb=el('div','plate__nb');
    nb.appendChild(el('span',o.left==='?'?'q':'',o.left?'← '+o.left:''));
    nb.appendChild(el('span',o.right==='?'?'q':'',o.right?o.right+' →':''));
    b.appendChild(nb);
  }
  p.appendChild(b);
  const bar=el('div','plate__bar');
  const cs=o.blank?['#C9CFC8']:(s.lines.length?s.lines.map(l=>LINES[l].c):['#C9CFC8']);
  cs.forEach(c=>{const i=el('i');i.style.background=c;bar.appendChild(i)});
  p.appendChild(bar); return p;
}
/* ===== 7. 出題 ===== */
const row=(m,n,note,ic)=>'<div class="row"><span class="mk '+m+'">'+(m==='r'?'○':'×')+'</span>'
  +(ic?icon(ic,'ic-sm'):'')+'<span><b>'+n+'</b>　'+note+'</span></div>';
const lineOf=i=>{const al=activeLines();return ST[i].lines.filter(l=>al.has(l))};
/* 出題する駅の選び方：まだ出ていない駅・間違えた駅・しばらく出ていない駅を優先する。
   1回のクイズの中では同じ駅を出さない（候補が足りないときだけ重複を許す）。
   記録は stats.byStation[駅]=[出題数,正解数,最後に出た時刻,最後に正解したら1] */
function stWeight(i,now){
  const s=state.progress.stats,t=s&&s.byStation&&s.byStation[i];
  if(!t||!t[0])return 4;
  let w=1+4*(t[0]-t[1])/t[0];
  if(t[3]===0)w+=4;
  if(t[2]){
    w+=Math.min(3,(now-t[2])/DAY/2);
    if(t[3]===1&&now-t[2]<10*60000)w*=0.3;
  }else w+=1.5;
  return w;
}
function wPick(cands){
  const used=state.session&&state.session.used;
  let c=used?cands.filter(i=>!used.has(i)):cands.slice();
  if(!c.length)c=cands.slice();
  const now=Date.now(),ws=c.map(i=>stWeight(i,now));
  let r=Math.random()*ws.reduce((a,b)=>a+b,0);
  for(let k=0;k<c.length;k++){r-=ws[k];if(r<=0)return c[k]}
  return c[c.length-1];
}
function genMap(){const t=ST[wPick(poolIdx())];
  return{mode:'map',target:t.i,plate:plate(t),text:'この駅は地図のどこ？　丸をタップしてください。'}}
function genQuiz(){
  const ps=poolIdx(),al=[...activeLines()];
  const kinds=al.length>1?['line','next','ward','near']:['next','ward','near'];
  const k=pick(kinds), o4=(c,from)=>shuffle([c].concat(shuffle(from.filter(x=>x!==c)).slice(0,3)));
  if(k==='line'){
    const i=wPick(ps),ls=lineOf(i);if(!ls.length)return genQuiz();
    const ans=pick(ls),others=al.filter(l=>ST[i].lines.indexOf(l)<0);
    if(others.length<3)return genQuiz();
    return{mode:'quiz',kind:k,subject:i,answer:ans,options:o4(ans,others),optType:'line',
      plate:plate(ST[i],{}),text:ST[i].ja+'駅を通っている路線はどれ？'};
  }
  if(k==='ward'){
    const i=wPick(ps),ws=[...new Set(ST.filter(s=>s.level<=state.level).map(s=>s.ward))];
    if(ws.length<4)return genQuiz();
    return{mode:'quiz',kind:k,subject:i,answer:ST[i].ward,options:o4(ST[i].ward,ws),optType:'ward',
      plate:plate(ST[i],{blank:false}),text:ST[i].ja+'駅があるのは何区？'};
  }
  if(k==='next'){
    const cs=new Set(LINES.filter(L=>activeLines().has(L.i)&&L.st.length>3).map(L=>L.i));
    const subs=ps.filter(i=>ST[i].lines.some(l=>cs.has(l)));
    if(!subs.length)return genQuiz();
    const s0=wPick(subs),L=LINES[pick(ST[s0].lines.filter(l=>cs.has(l)))],n=L.st.length,at=L.st.indexOf(s0);
    const dir=pick([1,-1]);let nx=at+dir;
    if(L.loop)nx=(nx+n)%n; else if(nx<0||nx>=n)nx=at-dir;
    if(nx===at)return genQuiz();
    const sub=L.st[at],ans=L.st[nx];
    const pool2=L.st.filter(x=>x!==sub&&x!==ans);
    if(pool2.length<3)return genQuiz();
    return{mode:'quiz',kind:k,subject:sub,line:L.i,answer:ans,options:o4(ans,pool2),optType:'st',
      plate:plate(ST[sub],dir>0?{right:'?'}:{left:'?'}),
      text:L.ja+'で '+ST[sub].ja+' の'+(dir>0?'次':'ひとつ前')+'の駅は？'};
  }
  const b=wPick(ps),cs=shuffle(ps.filter(x=>x!==b)).slice(0,4);
  const al2=activeLines();
  const hs=cs.map(x=>({x:x,h:hopsOf(b,x,al2)}));
  hs.sort((p,q)=>p.h-q.h);
  if(hs[0].h>=90||hs[0].h===hs[1].h)return genQuiz();
  return{mode:'quiz',kind:'near',subject:b,answer:hs[0].x,options:shuffle(cs),optType:'st',hops:hs,
    plate:plate(ST[b]),text:ST[b].ja+'から駅数が最も少ないのはどれ？'};
}
function genRoute(){
  const ps=poolIdx(),al=activeLines();
  /* 路線が1本だけ（路線ごとのクイズ）だと答えが必ずその路線になり、選択肢も1つしか作れないので出さない */
  if(al.size<2)return genQuiz();
  /* 出発駅を優先度で選び、行き先はランダム。うまく作れなければ出発駅もランダムにする */
  let a=wPick(ps),b,r,g=0;
  do{b=pick(ps);r=(a!==b)?route(a,b,al):null;g++}
  while((!r||r.hops<3)&&g<40);
  if(!r||r.hops<3){g=0;
    do{a=pick(ps);b=pick(ps);r=(a!==b)?route(a,b,al):null;g++}
    while((!r||r.hops<3)&&g<60);
  }
  if(!r)return genQuiz();
  const first=r.legs[0].line;
  const others=[...al].filter(l=>l!==first&&ST[a].lines.indexOf(l)<0);
  const at=ST[a].lines.filter(l=>al.has(l)&&l!==first);
  const opts=shuffle([first].concat(shuffle(at).slice(0,2)).concat(shuffle(others).slice(0,3))).slice(0,4);
  if(opts.indexOf(first)<0)opts[0]=first;
  /* 選んだ路線が少なくて4つに満たないときは、出発駅を通らないほかの路線で補う */
  if(opts.length<4){
    const extra=shuffle(LINES.map(L=>L.i).filter(l=>opts.indexOf(l)<0&&ST[a].lines.indexOf(l)<0));
    while(opts.length<4&&extra.length)opts.push(extra.shift());
  }
  return{mode:'route',from:a,to:b,r:r,answer:first,options:shuffle(opts),optType:'line',
    plate:plate(ST[a],{right:'?'}),
    text:ST[a].ja+' から '+ST[b].ja+' へ。まず何線に乗る？'};
}
function genSpot(){
  const ps=pool().filter(s=>s.spots.length);
  if(ps.length<4)return genQuiz();
  const dir=pick(['toSpot','toStation']),s=ST[wPick(ps.map(x=>x.i))],sp=pick(s.spots);
  if(dir==='toSpot'){
    /* 同じ名所が複数駅の近くに登録されていることがある（例:明治神宮）ので、
       名前で重複排除し、正解と同名の候補も除外する */
    const cand=shuffle(ps.filter(x=>x.i!==s.i).reduce((a,x)=>a.concat(x.spots),[]));
    const seen=new Set([sp[0]]),oth=[];
    for(const p2 of cand){ if(seen.has(p2[0]))continue; seen.add(p2[0]); oth.push(p2[0]); if(oth.length===3)break; }
    if(oth.length<3)return genQuiz();
    return{mode:'spot',dir:dir,station:s.i,answerText:sp[0],icon:sp[1],optType:'text',
      options:shuffle([sp[0]].concat(oth)),plate:plate(s),text:s.ja+'駅の近くにあるのは？'};
  }
  const oth=shuffle(ps.filter(x=>x.i!==s.i)).slice(0,3).map(x=>x.i);
  return{mode:'spot',dir:dir,answer:s.i,spotText:sp[0],icon:sp[1],optType:'st',
    options:shuffle([s.i].concat(oth)),plate:plate(s,{blank:true}),text:'「'+sp[0]+'」の最寄り駅は？'};
}
const GEN={map:genMap,quiz:genQuiz,route:genRoute,spot:genSpot};
const SPOT_IX={};ST.forEach(s=>s.spots.forEach(p=>SPOT_IX[p[0]]={st:s.i,ic:p[1]}));

/* ===== 学習モード ===== */
/* 区間の刻み方：重ならない6駅以下の区間を積み上げ、最後に全線を通しで1回。
   7駅以下の路線は区間を分けず1回で覚える。2区間の路線（8〜12駅）は、2つ目の区間の
   「つながり」問題で全線がつながるので、全線通しは付けない
   （例：大江戸線38駅 → 6駅前後×7区間＋全線通し＝8ステージ） */
const MIN_SEG=6;
const STAGE_CACHE={};
function stagesOf(L){
  if(STAGE_CACHE[L.i])return STAGE_CACHE[L.i];
  const n=L.st.length,out=[];
  if(n<=MIN_SEG+1)out.push([0,n]);
  else{
    const k=Math.ceil(n/MIN_SEG);
    for(let j=0;j<k;j++)out.push([Math.round(j*n/k),Math.round((j+1)*n/k)]);
    if(k>=3)out.push([0,n]);
  }
  return STAGE_CACHE[L.i]=out;
}
const stKey=(li,si)=>li+':'+si;
const stDone=(li,si)=>!!(state.progress.stageDone&&state.progress.stageDone[stKey(li,si)]);
/* 復習どき：合格済みの（全線通し以外の）区間に、復習日が来た駅があるとき */
const stDue=(li,si)=>{
  if(!stDone(li,si)||isFullStage(li,si))return false;
  const s=state.progress.srs||{},now=Date.now();
  return stRange(li,si).some(g=>{const v=s[srsKey(li,g)];return v&&v.next<=now});
};
function lineProgress(L){
  const sg=stagesOf(L);
  let n=0,rev=0;
  sg.forEach((s,i)=>{if(stDone(L.i,i)){n++;if(stDue(L.i,i))rev++}});
  return{done:n,total:sg.length,stages:sg,pct:Math.round(n/sg.length*100),due:rev};
}
function ring(pct,size){
  const r=(size-4)/2,c=2*Math.PI*r,off=c*(1-pct/100);
  return '<svg class="ring" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'">'
   +'<circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="#E2E6DF" stroke-width="3"/>'
   +'<circle cx="'+size/2+'" cy="'+size/2+'" r="'+r+'" fill="none" stroke="'+(pct===100?'#E0A030':'#9ACD32')
   +'" stroke-width="3" stroke-linecap="round" stroke-dasharray="'+c.toFixed(1)+'" '
   +'stroke-dashoffset="'+off.toFixed(1)+'" transform="rotate(-90 '+size/2+' '+size/2+')"/>'
   +'<text x="'+size/2+'" y="'+(size/2+3.5)+'" text-anchor="middle" font-size="'+(size*0.3)+'" '
   +'font-family="ui-monospace,monospace" fill="#1A2530">'+pct+'</text></svg>';
}
function bar(pct){return '<span class="pbar"><i style="width:'+pct+'%"></i></span>'}

function screenLearn(){
  const w=el('div');
  const c=el('div','card');
  c.appendChild(el('div','eyebrow','Learn — インプット'));
  c.appendChild(el('p','hint','路線を選ぶと、駅の並びと路線図を見ながら覚えられます。6駅ずつ「見て覚える → 確認」を繰り返して前の区間とつなげ、最後に全線を通しで確認します。'));
  w.appendChild(c);

  const due=dueList();
  if(due.length){
    const rc=el('div','card rev');
    rc.appendChild(el('div','eyebrow','Review — 復習'));
    rc.appendChild(el('p','hint','一度覚えた区間は、忘れかけた頃に出し直します。いま '+due.length+' 区間が復習どきです。'));
    const gl=el('div','stages');
    due.slice(0,8).forEach(x=>{
      const L=LINES[x.li],sg=stagesOf(L)[x.si];
      const b=el('button','stage is-due');
      b.innerHTML='<span class="stage__i">↻</span><span class="stage__t">'
        +'<u style="display:inline-block;width:4px;height:12px;border-radius:2px;background:'+L.c+';margin-right:6px"></u>'
        +L.ja+'　'+ST[L.st[sg[0]]].ja+'〜'+ST[L.st[sg[1]-1]].ja+'</span>'
        +'<span class="stage__n">'+(x.over>0?x.over+'日超過':'今日')+'</span>';
      b.onclick=()=>startCheck(x.li,x.si);
      gl.appendChild(b);
    });
    rc.appendChild(gl);
    const all=el('button','btn btn--learn','復習をまとめて始める（'+Math.min(due.length,8)+'区間）');
    all.style.marginTop='10px';
    all.onclick=()=>startReview(due.slice(0,8));
    rc.appendChild(all);
    w.appendChild(rc);
  }
  const av=LINES.filter(L=>L.level<=state.level||state.admin);
  const byLv={};av.forEach(L=>{(byLv[L.level]=byLv[L.level]||[]).push(L)});
  Object.keys(byLv).sort().forEach(lv=>{
    const box=el('div','card');
    box.appendChild(el('div','eyebrow','Lv.'+lv+' — '+LV[lv-1].t));
    byLv[lv].sort((a,b)=>b.st.length-a.st.length).forEach(L=>{
      const p=lineProgress(L),b=el('button','lvl'+(p.pct===100?' is-master':''));
      b.innerHTML='<span class="lvl__no" style="border:none;padding:0">'+logo(L.i,26)+'</span>'
        +'<span style="flex:1"><span class="lvl__t">'+L.ja
        +(p.pct===100?' <em class="badge">制覇</em>':(p.due?' <em class="badge b-due">復習'+p.due+'</em>':''))
        +'</span><br><span class="lvl__d">'+L.st.length+'駅 ／ '+ST[L.st[0]].ja+'〜'+ST[L.st[L.st.length-1]].ja
        +'</span>'+bar(p.pct)+'</span>'+ring(p.pct,34);
      b.onclick=()=>render('line',{li:L.i});
      box.appendChild(b);
    });
    w.appendChild(box);
  });
  const bk=el('button','btn btn--gh','ホームに戻る');bk.onclick=()=>render('home');w.appendChild(bk);
  return w;
}

function screenLine(d){
  const L=LINES[d.li],w=el('div'),p=lineProgress(L);
  const c=el('div','card');
  c.innerHTML='<div class="eyebrow">Line</div><div style="display:flex;align-items:center;gap:11px">'
    +logo(L.i,34)
    +'<div style="flex:1"><div style="font-size:18px;font-weight:600">'+L.ja
    +(p.pct===100?' <em class="badge">制覇</em>':'')+'</div>'
    +'<div class="hint">'+L.st.length+'駅　'+ST[L.st[0]].ja+' 〜 '+ST[L.st[L.st.length-1]].ja
    +(L.loop?'（環状）':'')+'</div>'+bar(p.pct)+'</div>'+ring(p.pct,46)+'</div>'
    +'<p class="hint" style="margin-top:9px">'+p.done+' / '+p.total+' ステージ完了'
    +(p.pct===100?'　この路線は完全に覚えました。':(p.pct>=50?'　折り返しです。':''))
    +(p.due?'　／ 復習どき '+p.due+'区間':'')+'</p>';
  w.appendChild(c);

  const m=buildMap({labels:'auto',interactive:true,maxVh:46,lv:state.level,
    view:boxOf(L.st,AR_T,60,180),focusLine:L.i,onTap:(i,g)=>{
      const old=w.querySelector('.info-pop');if(old)old.remove();
      const s=ST[i],pop=el('div','info-pop');
      pop.innerHTML='<h4>'+s.ja+'</h4><div class="r">'+s.ward+'　'+fmtPax(s.pax)+'／日</div><p>'
        +s.lines.map(l=>lineChip(l)).join('')+'</p>';
      m.wrap.appendChild(pop)}});
  w.appendChild(m.wrap);

  const list=el('div','card');
  list.appendChild(el('div','eyebrow','駅の並び'));
  const seq=el('div','seq');
  L.st.forEach((g,i)=>{
    const s=ST[g],r=el('div','seq__row');
    r.innerHTML='<span class="seq__n">'+(i+1)+'</span><u style="background:'+L.c+'"></u>'
      +'<span class="seq__nm">'+s.ja+'</span><span class="seq__w">'+s.ward+'</span>'
      +(s.lines.length>1?'<span class="seq__t">乗換'+(s.lines.length-1)+'</span>':'');
    seq.appendChild(r);
  });
  list.appendChild(seq);
  w.appendChild(list);

  const sc=el('div','card');
  sc.appendChild(el('div','eyebrow','Stages — 区間ごとに覚える'));
  sc.appendChild(el('p','hint',p.stages.length===1?'この路線は短いので、全駅を1回で覚えます。'
    :'上から順に。6駅ずつ覚えて前の区間とつなげ'
      +(isFullStage(L.i,p.stages.length-1)?'、最後に全線を通しで確認します。':'ます。')));
  const gl=el('div','stages');
  p.stages.forEach((sg,i)=>{
    const done=stDone(L.i,i),len=sg[1]-sg[0],full=isFullStage(L.i,i);
    const due=stDue(L.i,i),rec=stRec(L.i,i);
    const b=el('button','stage'+(done?(due?' is-due':' is-done'):''));
    b.innerHTML='<span class="stage__i">'+(done?(due?'↻':'✓'):(i+1))+'</span>'
      +'<span class="stage__t">'+(full?'全線通し　':'')+ST[L.st[sg[0]]].ja+' 〜 '+ST[L.st[sg[1]-1]].ja+'</span>'
      +'<span class="stage__n">'+(done?(due?'復習':(rec?fmtDue(rec.next):'✓')):len+'駅')+'</span>';
    b.onclick=()=>render('memo',{li:L.i,si:i});
    gl.appendChild(b);
  });
  sc.appendChild(gl);w.appendChild(sc);

  const b1=el('button','btn','最初の未完了ステージへ');
  b1.onclick=()=>{let t=0;for(let i=0;i<p.stages.length;i++){if(!stDone(L.i,i)){t=i;break}}render('memo',{li:L.i,si:t})};
  w.appendChild(b1);
  const b2=el('button','btn btn--gh','路線一覧に戻る');b2.style.marginTop='10px';
  b2.onclick=()=>render('learn');w.appendChild(b2);
  return w;
}

/* --- 暗記フェーズ：区間の駅を見せる --- */
function screenMemo(d){
  const L=LINES[d.li],sg=stagesOf(L)[d.si],ids=L.st.slice(sg[0],sg[1]);
  const full=isFullStage(d.li,d.si),prevSt=(!full&&sg[0]>0)?L.st[sg[0]-1]:null;
  const w=el('div');
  const c=el('div','card');
  c.innerHTML='<div class="eyebrow">Step 1 — 見て覚える</div>'
    +'<div style="font-size:15px;font-weight:600">'+L.ja+'　'+(full?'全線通し　':'')+ST[ids[0]].ja+' 〜 '+ST[ids[ids.length-1]].ja+'</div>'
    +'<p class="hint">'+(full?'これまでの区間をつなげて、全'+ids.length+'駅を通しで確認します。'
      :'この'+ids.length+'駅の順番を覚えてください。'
        +(prevSt?'前の区間の最後「'+ST[prevSt].ja+'」からのつながりも確認テストに出ます。':''))
    +'声に出す、指でなぞるなど、体を使うと定着します。</p>';
  w.appendChild(c);
  const f=fitBox(withNeighbors(ids,L.i));
  const m=buildMap({labels:'auto',lv:state.level,view:f.box,ar:f.ar,
    marks:ids.map(i=>({idx:i,kind:'right'})),focusLine:L.i,locked:true});
  w.appendChild(m.wrap);
  w.appendChild(cap('この区間の'+ids.length+'駅（前後1駅も表示）'));
  const list=el('div','card');
  const seq=el('div','seq');
  if(prevSt!=null){
    const r=el('div','seq__row');r.style.opacity='.5';
    r.innerHTML='<span class="seq__n">'+sg[0]+'</span><u style="background:'+L.c+'"></u>'
      +'<span class="seq__nm">'+ST[prevSt].ja+'</span><span class="seq__w">前の区間の最後</span>';
    seq.appendChild(r);
  }
  ids.forEach((g,i)=>{
    const s=ST[g],r=el('div','seq__row');
    r.innerHTML='<span class="seq__n">'+(sg[0]+i+1)+'</span><u style="background:'+L.c+'"></u>'
      +'<span class="seq__nm">'+s.ja+'</span><span class="seq__w">'+s.ward+'</span>';
    seq.appendChild(r)});
  list.appendChild(seq);w.appendChild(list);
  const b=el('button','btn','覚えた　→　確認テストへ');
  b.onclick=()=>startCheck(d.li,d.si);w.appendChild(b);
  const b2=el('button','btn btn--gh','路線ページに戻る');b2.style.marginTop='10px';
  b2.onclick=()=>render('line',{li:d.li});w.appendChild(b2);
  return w;
}

/* --- 確認フェーズ：この区間だけを出題 --- */
function buildCheck(li,si){
  const L=LINES[li],sg=stagesOf(L)[si],ids=L.st.slice(sg[0],sg[1]);
  const qs=[];
  /* 前の区間の最後の駅（2つ目以降の区間）。つながりを確認するのに使う */
  const prevSt=(!isFullStage(li,si)&&sg[0]>0)?L.st[sg[0]-1]:null;
  // 1. 並べ替え（順番に選ぶ）。前の区間があれば、その最後の駅を置いた状態から始める
  qs.push(prevSt!=null?{t:'order',ids:[prevSt].concat(ids),anchor:true,li:li}:{t:'order',ids:ids.slice(),li:li});
  // 1b. つながり：前の区間の最後の駅の次は？（必ず出す）
  let link=null;
  if(prevSt!=null&&ids.length>=3){
    const k=sg[0]-1,n=L.st.length;
    const term=L.loop?L.st[(k+4)%n]:L.st[n-1];
    link={t:'next',subject:prevSt,answer:ids[0],li:li,dirName:ST[term].ja,
      options:shuffle([ids[0]].concat(shuffle(ids.slice(1)).slice(0,3)))};
  }
  // 2. 隣の駅（各駅について）
  const inner=ids.length>2?ids.slice(0,ids.length-1):ids;
  shuffle(inner).slice(0,Math.min(4,inner.length)).forEach(g=>{
    const k=L.st.indexOf(g),dir=pick([1,-1]);let nx=k+dir;
    if(L.loop)nx=(nx+L.st.length)%L.st.length;
    if(nx<0||nx>=L.st.length)return;
    const ans=L.st[nx];
    /* 「次」は向きに依存するので、実在の駅名で方向を示す（○○方面） */
    const term=L.loop?L.st[((k+dir*4)%L.st.length+L.st.length)%L.st.length]
      :L.st[dir>0?L.st.length-1:0];
    const dis=shuffle(ids.filter(x=>x!==g&&x!==ans)).slice(0,3);
    if(dis.length<2)return;
    qs.push({t:'next',subject:g,answer:ans,options:shuffle([ans].concat(dis)),li:li,
      dirName:ST[term].ja});
  });
  // 3. この区間に含まれるか（範囲外の駅を混ぜる）
  const outside=L.st.filter(x=>ids.indexOf(x)<0);
  if(outside.length>=3){
    const inn=pick(ids);
    const dis=shuffle(outside).slice(0,3);
    qs.push({t:'member',answer:inn,options:shuffle([inn].concat(dis)),
      range:[ST[ids[0]].ja,ST[ids[ids.length-1]].ja],li:li});
  }
  // 4. 地図の穴埋め（区間の地図を見せ、１駅だけ名前を隠す）
  if(ids.length>=4){
    const blank=pick(ids);
    const dis2=shuffle(ids.filter(x=>x!==blank)).slice(0,3);
    if(dis2.length===3){
      qs.push({t:'mapfill',li:li,blank:blank,ids:ids.slice(),
        options:shuffle([blank].concat(dis2))});
    }
  }
  /* 並べ替え（qs[0]）とつながりは必ず残し、残りから6問になるまで選ぶ */
  const must=[qs[0]].concat(link?[link]:[]);
  const rest=shuffle(qs.slice(1).filter(Boolean)).slice(0,6-must.length);
  return shuffle(must.concat(rest));
}
function startCheck(li,si,inReview){
  state.t0=Date.now();
  state.check={li:li,si:si,qs:buildCheck(li,si),i:0,ok:0,ans:false,rev:!!inReview};
  render('check');
}
function screenCheck(){
  const C=state.check,L=LINES[C.li],q=C.qs[C.i],w=el('div');
  const pr=el('div','prog'),bs=el('div','prog__b');
  for(let i=0;i<C.qs.length;i++)bs.appendChild(el('i',i<C.i?'ok':(i===C.i?'now':'')));
  pr.appendChild(bs);
  const ab=el('button',null,'やめる');ab.onclick=()=>render('line',{li:C.li});pr.appendChild(ab);
  w.appendChild(pr);
  const c=el('div','card');
  c.appendChild(el('div','eyebrow','Step 2 — 確認　'+L.ja));
  mountCheckMapBtn(q,C);   // ホームボタンの下に地図ボタンを出す
  const area=el('div');area.id='chk';c.appendChild(area);
  w.appendChild(c);
  setTimeout(()=>buildCheckUI(q,area),0);
  return w;
}
function buildCheckUI(q,area){
  area.innerHTML='';
  const L=LINES[q.li];
  if(q.t==='mapfill'){
    area.appendChild(el('p','q-text','地図の「？」に当てはまる駅はどれ？'));
    const marks=q.ids.map(i=>({idx:i,kind:i===q.blank?'blank':'right'}));
    const f=fitBox(withNeighbors(q.ids,q.li));
    const mapEl=buildMap({view:f.box,ar:f.ar,labels:'all',marks:marks,
      lv:Math.max(state.level,L.level),locked:true,focusLine:q.li}).wrap;
    area.appendChild(mapEl);
    area.appendChild(cap('橙の点線が「？」の駅'));
    q.options.forEach((o,n)=>{
      const b=el('button','opt');
      b.innerHTML='<span class="opt__k">'+(n+1)+'</span>'+ST[o].ja+'<span class="opt__sub">'+ST[o].ward+'</span>';
      b.onclick=()=>{
        if(state.check.ans)return;
        const l=area.querySelectorAll('.opt');
        for(let i=0;i<l.length;i++){l[i].disabled=true;const v=q.options[i];
          if(v===q.blank)l[i].classList.add('is-r');else if(v===o)l[i].classList.add('is-w')}
        finCheck(o===q.blank,o===q.blank?'正解です。':'正解は <b>'+ST[q.blank].ja+'</b> でした。',q.ids);
      };
      area.appendChild(b);
    });
    return;
  }
  if(q.t==='order'){
    area.appendChild(el('p','q-text',q.anchor
      ?'前の区間の最後「'+ST[q.ids[0]].ja+'」に続けて、この区間の駅を順にタップしてください。'
      :'この区間の駅を、'+ST[q.ids[0]].ja+' から順にタップしてください。'));
    const tray=el('div','tray'),slot=el('div','slots');
    area.appendChild(slot);area.appendChild(tray);
    let picked=q.anchor?[q.ids[0]]:[],hadMistake=false;
    const redraw=()=>{
      slot.innerHTML='';picked.forEach((g,i)=>{
        const t=el('span','tag is-ok',(i+1)+'. '+ST[g].ja);slot.appendChild(t)});
      if(!picked.length)slot.appendChild(el('span','hint','ここに順番が入ります'));
    };
    redraw();
    shuffle(q.anchor?q.ids.slice(1):q.ids.slice()).forEach(g=>{
      const b=el('button','tag',ST[g].ja);
      b.onclick=()=>{
        if(b.disabled)return;
        const want=q.ids[picked.length];
        if(g===want){
          picked.push(g);b.disabled=true;b.className='tag is-used';redraw();
          if(picked.length===q.ids.length){
            finCheck(!hadMistake,
              hadMistake
                ? '最後まで並べられましたが、途中で間違いがありました。正しい順は '
                  +q.ids.map(x=>ST[x].ja).join(' › ')+' です。'
                : '順番どおりに並べられました。',
              q.ids);
          }
        }else{
          /* 間違えても終了させず、その場でやり直せるようにする。判定は不正解として記録する */
          hadMistake=true;
          const prev=b.className;
          b.className='tag is-bad';
          setTimeout(()=>{ if(!b.disabled) b.className=prev; },450);
        }
      };
      tray.appendChild(b);
    });
    return;
  }
  if(q.t==='next'){
    area.appendChild(el('p','q-text',L.ja+'で '+ST[q.subject].ja+' から '+q.dirName+' 方面へひとつ隣の駅は？'));
  }else{
    area.appendChild(el('p','q-text','この区間（'+q.range[0]+'〜'+q.range[1]+'）に含まれるのはどれ？'));
  }
  q.options.forEach((o,n)=>{
    const b=el('button','opt');
    b.innerHTML='<span class="opt__k">'+(n+1)+'</span>'+ST[o].ja+'<span class="opt__sub">'+ST[o].ward+'</span>';
    b.onclick=()=>{
      if(state.check.ans)return;
      const l=area.querySelectorAll('.opt');
      for(let i=0;i<l.length;i++){l[i].disabled=true;const v=q.options[i];
        if(v===q.answer)l[i].classList.add('is-r');else if(v===o)l[i].classList.add('is-w')}
      const ok=o===q.answer;
      let msg='';
      if(q.t==='next'){
        const k=L.st.indexOf(q.subject);
        const around=[];for(let d2=-1;d2<=2;d2++){let j=k+d2;
          if(L.loop)j=(j+L.st.length)%L.st.length;
          if(j>=0&&j<L.st.length)around.push(ST[L.st[j]].ja)}
        msg='並びは '+around.join(' › ')+' です。';
      }else{
        msg='<b>'+ST[q.answer].ja+'</b> がこの区間の駅です。';
      }
      finCheck(ok,msg,q.t==='next'?[q.subject,q.answer]:[q.answer]);
    };
    area.appendChild(b);
  });
  const u=el('button','btn btn--gh btn--sm','わからない');u.style.marginTop='4px';
  u.onclick=()=>{
    if(state.check.ans)return;
    const l=area.querySelectorAll('.opt');
    for(let i=0;i<l.length;i++){l[i].disabled=true;if(q.options[i]===q.answer)l[i].classList.add('is-r')}
    finCheck(false,'<b>'+ST[q.answer].ja+'</b> が正解です。',
      q.t==='next'?[q.subject,q.answer]:[q.answer]);
  };
  area.appendChild(u);
}
/* ===== 確認テストのヒント地図 =====
   地図ボタンは画面上部（スクロールしても残る #topBar）の、ホームボタンのすぐ下に置く。
   押すと、解説と同じ表示範囲の地図を、駅の強調なし・駅名を伏せて重ねて開く（駅を押すと名前が出る）。
   開くときは地図ボタンから広がり、閉じるときは地図ボタンに向かって縮む。
   確認テスト以外の画面に移るときは render() が removeCheckMap() で片付ける */
let checkMapPlace=null;
window.addEventListener('resize',()=>{if(checkMapPlace)checkMapPlace()});
function removeCheckMap(){
  const b=$('#checkMapBtn');if(b)b.remove();
  const ov=$('#checkMapOv');if(ov)ov.remove();
  const ub=$('#userBar');if(ub)ub.style.paddingLeft='';
  checkMapPlace=null;
}
function mountCheckMapBtn(q,C){
  removeCheckMap();
  const top=$('#topBar'),nav=$('#navBar'),home=nav&&nav.querySelector('.nav__b');
  if(!top||!home)return;
  const b=el('button','nav__b','<i>🗺</i>地図');
  b.id='checkMapBtn';b.setAttribute('aria-label','地図を開く（駅名は伏せてあります）');
  b.style.cssText='position:absolute;z-index:41;flex:none;box-shadow:0 2px 7px rgba(10,18,24,.18)';
  /* ホームボタンと同じ幅で、そのすぐ下。下の名前の欄は、ボタンに重ならないよう左を空ける */
  checkMapPlace=()=>{
    b.style.left=home.offsetLeft+'px';b.style.width=home.offsetWidth+'px';
    b.style.top=(nav.offsetTop+nav.offsetHeight+6)+'px';
    const ub=$('#userBar');if(ub)ub.style.paddingLeft=(home.offsetWidth+20)+'px';
  };
  b.onclick=()=>openCheckMap(q,C,b);
  top.appendChild(b);checkMapPlace();
}
function openCheckMap(q,C,btn){
  if($('#checkMapOv'))return;
  /* 地図は問題ごとに1回だけ作り、開き直しても出した駅名はそのまま残す */
  if(!q._hintMap){
    const wrap=miniMap(checkFocus(q,C),[],null,C.li,null,{hideNames:true,focusLine:C.li});
    const vb=wrap.querySelector('svg').getAttribute('viewBox').split(' ').map(Number);
    /* 横長・背の低い画面でも「閉じる」まで一度に収まるよう、地図の幅を画面の高さで抑える */
    wrap.style.maxWidth='max(240px, calc((100vh - 190px) / '+(vb[3]/vb[2]).toFixed(3)+'))';
    wrap.style.margin='0 auto';
    q._hintMap=wrap;
  }
  const ov=el('div');ov.id='checkMapOv';
  ov.style.cssText='position:fixed;inset:0;z-index:100;background:rgba(10,18,24,.55);'
    +'display:flex;align-items:center;justify-content:center;padding:12px';
  const box=el('div','card');
  box.style.cssText='max-width:560px;width:100%;max-height:100%;overflow:auto;margin:0;animation:none';
  box.appendChild(el('div','eyebrow','地図（駅名は伏せてあります）'));
  box.appendChild(q._hintMap);
  box.appendChild(cap('駅を押すと名前が出ます。もう一度押すと伏せます'));
  const still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T_OPEN=still?0:300,T_CLOSE=still?0:240;
  /* 地図ボタンの位置・大きさに重なる形（毎回そのときの位置から計算する） */
  const atButton=()=>{
    const r=box.getBoundingClientRect(),a=btn.getBoundingClientRect();
    if(!r.width||!a.width)return 'scale(.9)';
    const dx=(a.left+a.width/2)-(r.left+r.width/2),dy=(a.top+a.height/2)-(r.top+r.height/2);
    const s=Math.max(a.width/r.width,a.height/r.height);
    return 'translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px) scale('+s.toFixed(3)+')';
  };
  const play=open=>{
    if(!box.animate)return;
    const small=atButton();
    if(open){
      ov.animate([{opacity:0},{opacity:1}],{duration:T_OPEN,easing:'ease-out',fill:'both'});
      box.animate([{transform:small,opacity:0},{opacity:1,offset:.3},{transform:'none',opacity:1}],
        {duration:T_OPEN,easing:'cubic-bezier(.2,.8,.3,1)',fill:'both'});
    }else{
      ov.animate([{opacity:1},{opacity:0}],{duration:T_CLOSE,easing:'ease-in',fill:'both'});
      box.animate([{transform:'none',opacity:1},{opacity:1,offset:.7},{transform:small,opacity:0}],
        {duration:T_CLOSE,easing:'cubic-bezier(.5,0,.75,.3)',fill:'both'});
    }
  };
  let closing=false;
  const shut=()=>{
    if(closing)return;closing=true;
    btn.classList.remove('is-cur');
    play(false);setTimeout(()=>ov.remove(),T_CLOSE);
  };
  const close=el('button','btn','閉じる');close.style.marginTop='10px';
  close.onclick=shut;
  ov.onclick=e=>{if(e.target===ov)shut()};
  box.appendChild(close);ov.appendChild(box);
  document.body.appendChild(ov);
  btn.classList.add('is-cur');
  play(true);
}
/* 解説の地図で強調する駅（buildCheckUI が finCheck に渡すものと同じ）。ヒント地図もこれを使う */
function checkFocus(q,C){
  if(q.t==='mapfill'||q.t==='order')return q.ids.slice();
  if(q.t==='next')return[q.subject,q.answer];
  if(q.t==='member')return[q.answer];
  return stRange(C.li,C.si);
}
function finCheck(ok,msg,focus){
  const C=state.check;if(C.ans)return;C.ans=true;if(ok)C.ok++;
  recordAnswer(ok,{line:C.li,mode:'learn',st:null});
  const card=el('div','card');
  card.appendChild(el('div','verdict '+(ok?'ok':'ng'),ok?'正解':'もう一度覚えよう'));
  card.appendChild(el('div','explain',msg));
  const L=LINES[C.li],sg=stagesOf(L)[C.si];
  const ids=focus&&focus.length?focus:L.st.slice(sg[0],sg[1]);
  const mk=ids.map(i=>({idx:i,kind:'right'}));
  const mb=el('div');mb.style.marginTop='14px';
  mb.appendChild(el('div','eyebrow','位置を確認'));
  mb.appendChild(miniMap(ids,mk,null,C.li));
  mb.appendChild(cap('この区間と前後1駅'));
  card.appendChild(mb);
  const b=el('button','btn',C.i+1>=C.qs.length?'結果を見る':'次へ');
  b.onclick=()=>{C.i++;C.ans=false;
    if(C.i>=C.qs.length)doneCheck();else render('check')};
  card.appendChild(b);
  $('#screen').appendChild(card);
  card.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function doneCheck(){
  const C=state.check,pct=Math.round(C.ok/C.qs.length*100);
  const passed=pct>=50;
  markCleared(C.li,C.si,passed);
  stopTimer();
  state.check=null; // 終わったテストを「進行中」のまま残さない（残るとナビで中断確認が出続ける）
  if(C.rev&&state.review){state.review.done++;if(passed)state.review.ok++;nextReview();return}
  render('checkdone',{pct:pct,ok:C.ok,n:C.qs.length,passed:passed,li:C.li,si:C.si});
}
function screenCheckDone(d){
  const L=LINES[d.li],sg=stagesOf(L),w=el('div'),c=el('div','card');
  c.appendChild(el('div','eyebrow','Check result — '+L.ja));
  c.innerHTML+='<div class="score">'+d.ok+'<small> / '+d.n+'　'+d.pct+'%</small></div>';
  const m=el('p','hint');m.style.marginTop='10px';
  const rec=stRec(d.li,d.si),lp=lineProgress(L);
  if(d.passed){
    c.innerHTML+='<div style="display:flex;align-items:center;gap:12px;margin-top:12px">'
      +ring(lp.pct,52)+'<div style="flex:1"><div style="font-size:13px;font-weight:600">'
      +L.ja+' の達成度</div>'+bar(lp.pct)
      +'<div class="hint">'+lp.done+' / '+lp.total+' ステージ</div></div></div>';
    if(lp.pct===100)c.innerHTML+='<p class="cheer">🎉 '+L.ja+' 制覇！全'+L.st.length+'駅を覚えました。</p>';
    else if(lp.pct>=50&&lp.pct-Math.round(100/lp.total)<50)c.innerHTML+='<p class="cheer">半分を超えました。</p>';
  }
  m.innerHTML=d.passed?('<b>この区間はクリアです。</b>'
    +(rec?'次の復習は'+fmtDue(rec.next)+'（'+(rec.n+1)+'回目）に出します。':''))
    :'50%以上でクリアです。もう一度、駅の並びを見てから挑戦してみてください。';
  c.appendChild(m);w.appendChild(c);
  if(d.passed&&d.si+1<sg.length){
    const b=el('button','btn',isFullStage(d.li,d.si+1)?'最後のステージへ（全線通し）'
      :'次のステージへ（'+ST[L.st[sg[d.si+1][0]]].ja+'〜）');
    b.onclick=()=>render('memo',{li:d.li,si:d.si+1});w.appendChild(b);
  }else if(d.passed){
    const b=el('button','btn',L.ja+' 制覇！　路線一覧へ');b.onclick=()=>render('learn');w.appendChild(b);
  }else{
    const b=el('button','btn','もう一度覚える');b.onclick=()=>render('memo',{li:d.li,si:d.si});w.appendChild(b);
  }
  const b2=el('button','btn btn--gh','路線ページに戻る');b2.style.marginTop='10px';
  b2.onclick=()=>render('line',{li:d.li});w.appendChild(b2);
  return w;
}

/* --- まとめ復習：複数区間を連続で --- */
function startReview(list){
  state.review={queue:list.slice(),done:0,ok:0};
  nextReview();
}
function nextReview(){
  const R=state.review;
  if(!R||!R.queue.length){const n=R?R.done:0,o=R?R.ok:0;state.review=null;
    render('revdone',{n:n,ok:o});return}
  const x=R.queue.shift();
  startCheck(x.li,x.si,true);
}
function screenRevDone(d){
  const w=el('div'),c=el('div','card');
  c.appendChild(el('div','eyebrow','Review done'));
  c.innerHTML+='<div class="score">'+d.ok+'<small> / '+d.n+' 区間クリア</small></div>';
  c.appendChild(el('p','hint',d.ok===d.n?'すべて定着しています。次の復習日にまた出します。'
    :'クリアできなかった区間は、間隔をリセットして近いうちにまた出します。'));
  w.appendChild(c);
  const b=el('button','btn','学習トップへ');b.onclick=()=>render('learn');w.appendChild(b);
  return w;
}

/* ===== 記録（Stats） ===== */
function recordAnswer(ok,ctx){
  const p=state.progress;
  p.stats=p.stats||{byLine:{},byMode:{},byStation:{},days:{},streak:0,bestStreak:0,ms:0};
  const s=p.stats;
  const day=new Date().toISOString().slice(0,10);
  s.days[day]=s.days[day]||[0,0];
  s.days[day][0]++; if(ok)s.days[day][1]++;
  if(ctx&&ctx.line!=null){
    const b=s.byLine[ctx.line]=s.byLine[ctx.line]||[0,0];
    b[0]++; if(ok)b[1]++;
  }
  if(ctx&&ctx.mode){
    const m=s.byMode[ctx.mode]=s.byMode[ctx.mode]||[0,0];
    m[0]++; if(ok)m[1]++;
  }
  if(ctx&&ctx.st!=null){
    const t=s.byStation[ctx.st]=s.byStation[ctx.st]||[0,0];
    t[0]++; if(ok)t[1]++;
    t[2]=Date.now(); t[3]=ok?1:0;   // 出題の優先度（stWeight）に使う
  }
  if(ok){s.streak++;if(s.streak>s.bestStreak)s.bestStreak=s.streak}else s.streak=0;
}
function screenStats(){
  const w=el('div'),p=state.progress,s=p.stats||{byLine:{},byMode:{},byStation:{},days:{},bestStreak:0,ms:0};
  const acc=p.totalQ?Math.round(p.totalOK/p.totalQ*100):0;
  const c=el('div','card');
  c.appendChild(el('div','eyebrow','Record — 記録'));
  const mins=Math.round((s.ms||0)/60000);
  c.innerHTML+='<div class="stats"><div>累計正答率<b>'+acc+'%</b></div>'
   +'<div>出題数<b>'+p.totalQ+'</b></div><div>正解数<b>'+p.totalOK+'</b></div>'
   +'<div>連続正解の最高<b>'+(s.bestStreak||0)+'</b></div>'
   +'<div>学習時間<b>'+(mins>=60?Math.floor(mins/60)+'時間'+(mins%60)+'分':mins+'分')+'</b></div></div>';
  w.appendChild(c);

  // 学習の進み
  const c0=el('div','card');
  c0.appendChild(el('div','eyebrow','Study — 路線ごとの達成度'));
  const ls=LINES.filter(L=>L.level<=maxLevel()).map(L=>({L:L,p:lineProgress(L)}))
    .filter(x=>x.p.done>0).sort((a,b)=>b.p.pct-a.p.pct);
  if(!ls.length)c0.appendChild(el('p','hint','まだ学習記録がありません。学習モードから始めてみてください。'));
  else ls.slice(0,10).forEach(x=>{
    const r=el('div','srow');
    r.innerHTML=logo(x.L.i,17)+'<span class="srow__n">'+x.L.ja+'</span>'+bar(x.p.pct)
      +'<span class="srow__v">'+x.p.pct+'%</span>';
    c0.appendChild(r)});
  w.appendChild(c0);

  // 路線別の正答率
  const c1=el('div','card');
  c1.appendChild(el('div','eyebrow','Lines — 得意・苦手な路線'));
  const rows=Object.keys(s.byLine).map(k=>({i:+k,n:s.byLine[k][0],ok:s.byLine[k][1]}))
    .filter(x=>x.n>=3&&LINES[x.i]).map(x=>{x.pct=Math.round(x.ok/x.n*100);return x});
  if(rows.length<2)c1.appendChild(el('p','hint','クイズを解くと、路線ごとの成績がここに出ます（3問以上から）。'));
  else{
    rows.sort((a,b)=>a.pct-b.pct);
    c1.appendChild(el('p','hint','苦手なほう'));
    rows.slice(0,4).forEach(x=>{const r=el('div','srow');
      r.innerHTML=logo(x.i,17)+'<span class="srow__n">'+LINES[x.i].ja+'</span>'
        +'<span class="pbar"><i style="width:'+x.pct+'%;background:'+(x.pct<50?'#D0353F':'#E0A030')+'"></i></span>'
        +'<span class="srow__v">'+x.pct+'%<em>'+x.n+'問</em></span>';c1.appendChild(r)});
    const good=rows.slice().reverse().slice(0,3);
    c1.appendChild(el('p','hint','得意なほう'));
    good.forEach(x=>{const r=el('div','srow');
      r.innerHTML=logo(x.i,17)+'<span class="srow__n">'+LINES[x.i].ja+'</span>'+bar(x.pct)
        +'<span class="srow__v">'+x.pct+'%<em>'+x.n+'問</em></span>';c1.appendChild(r)});
  }
  w.appendChild(c1);

  // 形式別
  const c2=el('div','card');
  c2.appendChild(el('div','eyebrow','Types — 出題形式ごとの成績'));
  const mk=Object.keys(MODES).filter(k=>s.byMode[k]&&s.byMode[k][0]);
  if(!mk.length)c2.appendChild(el('p','hint','まだデータがありません。'));
  else mk.forEach(k=>{const v=s.byMode[k],pc=Math.round(v[1]/v[0]*100);
    const r=el('div','srow');
    r.innerHTML='<span class="srow__n" style="flex:0 0 96px">'+MODES[k].l+'</span>'+bar(pc)
      +'<span class="srow__v">'+pc+'%<em>'+v[0]+'問</em></span>';c2.appendChild(r)});
  w.appendChild(c2);

  // 間違えやすい駅
  const c3=el('div','card');
  c3.appendChild(el('div','eyebrow','Stations — つまずきやすい駅'));
  const st=Object.keys(s.byStation).map(k=>({i:+k,n:s.byStation[k][0],ok:s.byStation[k][1]}))
    .filter(x=>x.n>=2&&ST[x.i]).map(x=>{x.pct=Math.round(x.ok/x.n*100);return x})
    .filter(x=>x.pct<100).sort((a,b)=>a.pct-b.pct||b.n-a.n);
  if(!st.length)c3.appendChild(el('p','hint','まだありません。2回以上出題された駅から集計します。'));
  else st.slice(0,8).forEach(x=>{const r=el('div','srow');
    r.innerHTML='<span class="srow__n">'+ST[x.i].ja+'<em style="color:var(--muted)"> '+ST[x.i].ward+'</em></span>'
      +'<span class="srow__v">'+x.ok+'/'+x.n+'</span>';c3.appendChild(r)});
  w.appendChild(c3);

  // 日ごと
  const c4=el('div','card');
  c4.appendChild(el('div','eyebrow','Days — 直近の取り組み'));
  const ds=Object.keys(s.days).sort().slice(-14);
  if(!ds.length)c4.appendChild(el('p','hint','まだ記録がありません。'));
  else{
    const mx=Math.max.apply(null,ds.map(d=>s.days[d][0]));
    const g=el('div','spark');
    ds.forEach(d=>{const v=s.days[d],h=Math.max(6,Math.round(v[0]/mx*44));
      const b=el('span','spark__b');b.style.height=h+'px';
      b.title=d+'　'+v[1]+'/'+v[0];
      b.innerHTML='<i style="height:'+Math.round(h*(v[1]/Math.max(1,v[0])))+'px"></i>';
      g.appendChild(b)});
    c4.appendChild(g);
    c4.appendChild(el('p','hint',ds.length+'日分　濃い部分が正解数'));
  }
  w.appendChild(c4);
  return w;
}

/* ===== 路線の解放と難易度バッジ ===== */
/* 解放順＝レベル→乗降客数の多い順。1路線クリアするごとに次が開く */
const LINE_ORDER=LINES.map(L=>L.i).sort((a,b)=>
  LINES[a].level-LINES[b].level || LINES[b].pax-LINES[a].pax);
const DIFF_RANK={easy:1,normal:2,hard:3};
const BADGE={
  easy:{n:'若葉',svg:'<path d="M12 21c0-5 3-8 8-8-1 5-4 8-8 8z" fill="#8CC63F"/><path d="M12 21c0-5-3-8-8-8 1 5 4 8 8 8z" fill="#F5D000"/><path d="M12 21v-3" stroke="#5A8A22" stroke-width="1.6" fill="none"/>'},
  normal:{n:'眼鏡',svg:'<circle cx="7" cy="13" r="4.2" fill="none" stroke="#2F6FB5" stroke-width="1.8"/><circle cx="17" cy="13" r="4.2" fill="none" stroke="#2F6FB5" stroke-width="1.8"/><path d="M11.2 13h1.6M2.8 12l-1-2.4M21.2 12l1-2.4" stroke="#2F6FB5" stroke-width="1.8" fill="none" stroke-linecap="round"/>'},
  hard:{n:'王冠の書',svg:'<path d="M4 9v11l8-1.4 8 1.4V9l-8 1.4z" fill="#8A5A12"/><path d="M12 10.4V19" stroke="#5E3C08" stroke-width="1.2"/><path d="M6.5 6.4l1.7 1.8L12 3.6l3.8 4.6 1.7-1.8-.5 3.2H7z" fill="#E8B923"/>'}
};
function badgeSvg(d,size){
  const s=size||18;
  return '<span class="bdg" title="'+BADGE[d].n+'"><svg viewBox="0 0 24 24" width="'+s+'" height="'+s+'">'
    +BADGE[d].svg+'</svg></span>';
}
function lineClears(li){
  const c=(state.progress.clear||{})[li];
  return c||{};
}
function bestDiff(li){
  const c=lineClears(li);
  let b=null;
  ['easy','normal','hard'].forEach(d=>{if(c[d]&&(!b||DIFF_RANK[d]>DIFF_RANK[b]))b=d});
  return b;
}
/* 上位難易度をクリアしていれば下位もクリア扱い */
function diffCleared(li,d){
  const b=bestDiff(li);
  return b!==null && DIFF_RANK[b]>=DIFF_RANK[d];
}
/* レベル単位で解放する。同じレベルの中は好きな路線から始められる。
   そのレベルの路線の半数（切り上げ）をクリアすると、次のレベルが開く。 */
const linesOfLevel=n=>LINES.filter(L=>L.level===n).map(L=>L.i);
const needToAdvance=n=>Math.ceil(linesOfLevel(n).length/2);
function clearedInLevel(n){
  const c=state.progress.clear||{};
  return linesOfLevel(n).filter(i=>c[i]&&Object.keys(c[i]).length).length;
}
function openLevel(){
  if(state.admin)return 4;
  let lv=1;
  while(lv<4&&clearedInLevel(lv)>=needToAdvance(lv))lv++;
  return Math.max(lv,state.progress.unlocked||1);
}
function unlockedLines(){
  const top=openLevel();
  return new Set(LINES.filter(L=>L.level<=top).map(L=>L.i));
}
function ensureUnlock(){
  const p=state.progress;
  p.clear=p.clear||{};
  p.unlocked=Math.max(p.unlocked||1,openLevel());
}
/* 路線をクリアする。レベルが上がったらそのレベル番号を返す */
function clearLine(li,diff){
  const p=state.progress;
  p.clear=p.clear||{};
  const before=openLevel();
  p.clear[li]=p.clear[li]||{};
  p.clear[li][diff]=1;
  const after=openLevel();
  p.unlocked=Math.max(p.unlocked||1,after);
  return after>before?after:null;
}

/* ===== クイズ設定ページ ===== */
function screenQuizSetup(){
  ensureUnlock();
  const w=el('div'),un=unlockedLines();

  // 1. 出題形式（最上段）
  const c1=el('div','card');
  c1.appendChild(el('div','eyebrow','① Question type — 出題形式'));
  const s2=el('div','seg');
  Object.keys(MODES).forEach(k=>{const v=MODES[k],b=el('button',null,v.l+'<small>'+v.d+'</small>');
    b.setAttribute('aria-pressed',String(state.modes.indexOf(k)>=0));
    b.onclick=()=>{const i=state.modes.indexOf(k);
      if(i<0)state.modes.push(k);else if(state.modes.length>1)state.modes.splice(i,1);
      render(null,null,true)};s2.appendChild(b)});
  c1.appendChild(s2);
  w.appendChild(c1);

  // 2. レベル → 路線 → 難易度
  const c2=el('div','card');
  c2.appendChild(el('div','eyebrow','② Level — レベルを選ぶ'));
  const lv=el('div','levels');
  LV.forEach(L=>{
    const inLv=LINES.filter(x=>x.level===L.n);
    const open=L.n<=openLevel();
    const done=clearedInLevel(L.n),need=needToAdvance(L.n);
    const b=el('button','lvl'+(state.qLevel===L.n?' is-open':''));
    b.disabled=!open;
    b.setAttribute('aria-pressed',String(state.qLevel===L.n));
    b.innerHTML='<span class="lvl__no">Lv.'+L.n+'</span><span style="flex:1">'
      +'<span class="lvl__t">'+L.t+'</span><br><span class="lvl__d">'
      +inLv.length+'路線　クリア '+done+' / '+inLv.length
      +(L.n<4&&open?'　（あと'+Math.max(0,need-done)+'路線でLv.'+(L.n+1)+'解放）':'')
      +'</span></span><span class="lvl__s">'+(open?(state.qLevel===L.n?'▲':'▼'):'🔒')+'</span>';
    b.onclick=()=>{state.qLevel=(state.qLevel===L.n?null:L.n);state.qLine=null;render(null,null,true)};
    lv.appendChild(b);
    if(state.qLevel===L.n){
      const box=el('div','sublist');
      inLv.slice().sort((a,b2)=>b2.pax-a.pax).forEach(L2=>{
        const ok=open,bd=bestDiff(L2.i);
        const r=el('button','lrow'+(state.qLine===L2.i?' is-sel':'')+(ok?'':' is-lock'));
        r.disabled=!ok;
        r.innerHTML='<span class="lrow__b">'+(bd?badgeSvg(bd,19):'<i class="dot"></i>')+'</span>'
          +logo(L2.i,20)+'<span class="lrow__n">'+L2.ja+'</span>'
          +'<span class="lrow__x">'+L2.st.length+'駅</span>';
        r.onclick=()=>{state.qLine=(state.qLine===L2.i?null:L2.i);render(null,null,true)};
        box.appendChild(r);
        if(state.qLine===L2.i){
          const dbox=el('div','diffbox');
          dbox.appendChild(el('div','diffbox__t','③ Difficulty — 難易度を選ぶ'));
          const seg=el('div','seg');
          Object.keys(DIFF).forEach(k=>{
            const v=DIFF[k],cl=diffCleared(L2.i,k);
            const bb=el('button','dbtn'+(cl?' is-clear':''));
            bb.setAttribute('aria-pressed',String(state.diff===k));
            bb.innerHTML=(cl?'<span class="chk">✓</span>':'')+v.l+'<small>'+v.d+'</small>';
            bb.onclick=()=>{state.diff=k;render(null,null,true)};
            seg.appendChild(bb)});
          dbox.appendChild(seg);
          const n=poolFor(L2.i,state.diff).length;
        
          const go=el('button','btn','この設定ではじめる（全10問）');
          go.style.marginTop='10px';
          go.onclick=()=>startLineSession(L2.i);
          dbox.appendChild(go);
          box.appendChild(dbox);
        }
      });
      lv.appendChild(box);
    }
  });
  c2.appendChild(lv);
  if(!state.qLevel)c2.appendChild(el('p','hint','レベルを押すと、その中の路線が出ます。路線を選ぶと難易度を選べます。'));
  w.appendChild(c2);

  const c3=el('div','card');
  c3.appendChild(el('div','eyebrow','Progress — 解放状況'));
  const top=openLevel();
  c3.innerHTML+='<div class="stats"><div>選べる路線<b>'+un.size+' / '+LINES.length+'</b></div>'
    +'<div>クリア済み<b>'+Object.keys(state.progress.clear||{}).length+'</b></div>'
    +'<div>到達レベル<b>Lv.'+top+'</b></div></div>';
  if(top<4)c3.appendChild(el('p','hint','Lv.'+top+' の路線をあと '
    +Math.max(0,needToAdvance(top)-clearedInLevel(top))+' 路線クリアすると Lv.'+(top+1)+' が開きます。'));
  w.appendChild(c3);

  const b9=el('button','btn btn--gh','総合クイズへ（解放した路線から自由に出題）');
  b9.onclick=()=>render('mix');w.appendChild(b9);
  return w;
}
/* 路線を固定した出題プール */
function poolFor(li,diff){
  const rk=DIFF[diff].r;
  return LINES[li].st.filter(i=>rk.indexOf(ST[i].rank)>=0).map(i=>ST[i]);
}
function startLineSession(li){
  state.quizLine=li; state.mixMode=false;
  state.off={}; LINES.forEach(L=>{if(L.i!==li)state.off[L.i]=1});
  state.level=Math.max(state.level,LINES[li].level);
  state.session=newSession();state.t0=Date.now();next();
}

/* ===== 総合クイズ ===== */
const SORTS=[
  {k:'op',   l:'会社別',   dir:false},
  {k:'pax',  l:'利用者数', dir:true},
  {k:'yomi', l:'五十音',   dir:true},
  {k:'unlock',l:'解放順',  dir:true}
];
function screenMix(){
  ensureUnlock();
  const un=unlockedLines(),w=el('div');
  const c0=el('div','card');
  c0.appendChild(el('div','eyebrow','総合クイズ'));
  c0.appendChild(el('p','hint','「クイズ」で解放した路線から、好きな組み合わせで出題します。解放済み '+un.size+' 路線。'));
  w.appendChild(c0);

  const c1=el('div','card');
  c1.appendChild(el('div','eyebrow','出題形式'));
  const s2=el('div','seg');
  Object.keys(MODES).forEach(k=>{const v=MODES[k],b=el('button',null,v.l+'<small>'+v.d+'</small>');
    b.setAttribute('aria-pressed',String(state.modes.indexOf(k)>=0));
    b.onclick=()=>{const i=state.modes.indexOf(k);
      if(i<0)state.modes.push(k);else if(state.modes.length>1)state.modes.splice(i,1);
      render(null,null,true)};s2.appendChild(b)});
  c1.appendChild(s2);
  const s3=el('div','seg');s3.style.marginTop='9px';
  Object.keys(DIFF).forEach(k=>{const v=DIFF[k],b=el('button',null,v.l+'<small>'+v.d+'</small>');
    b.setAttribute('aria-pressed',String(state.diff===k));
    b.onclick=()=>{state.diff=k;render(null,null,true)};s3.appendChild(b)});
  c1.appendChild(s3);
  w.appendChild(c1);

  const c2=el('div','card');
  c2.appendChild(el('div','eyebrow','路線を選ぶ'));
  const sb=el('div','sortbar');
  SORTS.forEach(s=>{
    const cur=state.mixSort===s.k;
    const b=el('button','sortb'+(cur?' is-on':''));
    b.innerHTML=s.l+(cur&&s.dir?'<i>'+(state.mixAsc?'▲':'▼')+'</i>':'');
    b.onclick=()=>{
      if(cur&&s.dir)state.mixAsc=!state.mixAsc;
      else{state.mixSort=s.k;state.mixAsc=(s.k==='yomi'||s.k==='unlock')}
      render(null,null,true)};
    sb.appendChild(b)});
  c2.appendChild(sb);

  const list=[...un].map(i=>LINES[i]);
  const key=state.mixSort||'unlock';
  const asc=state.mixAsc;
  if(key==='op')list.sort((a,b)=>a.op.localeCompare(b.op,'ja')||b.pax-a.pax);
  else if(key==='pax')list.sort((a,b)=>asc?a.pax-b.pax:b.pax-a.pax);
  else if(key==='yomi')list.sort((a,b)=>asc?a.yomi.localeCompare(b.yomi,'ja'):b.yomi.localeCompare(a.yomi,'ja'));
  else list.sort((a,b)=>{const x=LINE_ORDER.indexOf(a.i)-LINE_ORDER.indexOf(b.i);return asc?x:-x});

  const box=el('div','lines-box');box.style.maxHeight='300px';
  let lastOp=null;
  list.forEach(L=>{
    if(key==='op'&&L.op!==lastOp){lastOp=L.op;
      const h=el('div','opgrp',L.op);box.appendChild(h)}
    const lb=el('label','lchk');
    const cb=document.createElement('input');
    cb.type='checkbox'; cb.checked=!state.mixOff[L.i];
    cb.onchange=()=>{
      if(!cb.checked)state.mixOff[L.i]=1;else delete state.mixOff[L.i];
      if(![...un].some(i=>!state.mixOff[i])){delete state.mixOff[L.i];cb.checked=true}
      const bx=document.querySelector('.lines-box'),sv=bx?bx.scrollTop:0;
      render(null,null,true);
      const nb=document.querySelector('.lines-box');if(nb)nb.scrollTop=sv};
    lb.appendChild(cb);
    const rest=document.createElement('span');
    rest.className='lchk__r';
    rest.innerHTML=logo(L.i,17)+'<span class="lchk__n">'+L.ja+'</span><em>'
      +(key==='pax'?fmtPax(L.pax)+'／日':L.st.length+'駅')+'</em>';
    lb.appendChild(rest);
    box.appendChild(lb)});
  c2.appendChild(box);
  const bar=el('div');bar.style.cssText='display:flex;gap:8px;margin-top:8px';
  const ba=el('button','btn btn--gh btn--sm','全部オン');
  ba.onclick=()=>{state.mixOff={};render(null,null,true)};
  const bn=el('button','btn btn--gh btn--sm','全部オフ');
  bn.onclick=()=>{const a=[...un];a.forEach((i,k)=>{if(k)state.mixOff[i]=1});render(null,null,true)};
  bar.appendChild(ba);bar.appendChild(bn);c2.appendChild(bar);
  w.appendChild(c2);

  const sel=[...un].filter(i=>!state.mixOff[i]);
  const go=el('button','btn','総合クイズをはじめる（'+sel.length+'路線・全10問）');
  go.onclick=()=>startMixSession(sel);
  w.appendChild(go);
  return w;
}
function startMixSession(sel){
  state.quizLine=null; state.mixMode=true;
  state.off={}; LINES.forEach(L=>{if(sel.indexOf(L.i)<0)state.off[L.i]=1});
  state.level=4;
  state.session=newSession();state.t0=Date.now();next();
}

/* ===== ホーム：入口だけを見せる ===== */
function screenHome(){
  const w=el('div');
  const due=dueList().length;
  const hero=el('div','hero');
  const p=state.progress;
  const acc=p.totalQ?Math.round(p.totalOK/p.totalQ*100):null;
  let learned=0,tot=0;
  LINES.forEach(L=>{if(L.level<=maxLevel()){const sg=stagesOf(L);tot+=sg.length;
    sg.forEach((x,i)=>{if(stDone(L.i,i))learned++})}});
  const pct=tot?Math.round(learned/tot*100):0;
  hero.innerHTML='<div class="hero__t">'+(state.user?state.user+' さん':'ようこそ')+'</div>'
    +'<div class="hero__s">Lv.'+state.level+'　'+LV[state.level-1].t+'</div>'
    +'<div class="hero__row">'+ring(pct,54)
    +'<div><div class="hero__k">学習の進み具合</div><div class="hero__v">'+learned+' / '+tot+' 区間</div>'
    +bar(pct)+'</div>'
    +'<div><div class="hero__k">クイズ正答率</div><div class="hero__v">'
    +(acc!==null?acc+'%':'—')+'</div><div class="hero__k">'+p.totalQ+'問</div></div></div>';
  w.appendChild(hero);

  if(due){
    const r=el('button','pick pick--rev');
    r.innerHTML='<span class="pick__i">↻</span><span class="pick__b"><b>復習が'+due+'区間たまっています</b>'
      +'<em>忘れかけた頃に出し直します。まずここから。</em></span><span class="pick__a">›</span>';
    r.onclick=()=>render('learn');w.appendChild(r);
  }
  const items=[
    ['learn','📖','学習モード','路線ごとに駅の並びを覚える。区間を区切って、見て → 確認。'],
    ['quizsetup','✎','クイズ','路線をひとつずつ攻略して解放していく。'],
    ['mix','🎲','総合クイズ','解放した路線を自由に組み合わせて出題。'],
    ['study','🗺','路線図を見る','23区の全路線を地図で自由に眺める。'],
    ['stats','📊','記録','正答率や苦手な路線を振り返る。']
  ];
  items.forEach(it=>{
    const b=el('button','pick');
    b.innerHTML='<span class="pick__i">'+it[1]+'</span><span class="pick__b"><b>'+it[2]+'</b><em>'+it[3]
      +'</em></span><span class="pick__a">›</span>';
    b.onclick=()=>render(it[0]);w.appendChild(b);
  });
  if(state.isAdmin){
    const a=el('button','pick pick--adm');
    a.innerHTML='<span class="pick__i">⚙</span><span class="pick__b"><b>管理者ページ</b>'
      +'<em>レベル解放を無視して全路線を確認する。</em></span><span class="pick__a">›</span>';
    a.onclick=()=>{state.admin=true;render('admin')};w.appendChild(a);
  }
  return w;
}


/* ===== 管理者ページ ===== */
function screenAdmin(){
  const w=el('div');
  const c=el('div','card admin');
  c.appendChild(el('div','eyebrow','Admin — 管理者ページ'));
  c.appendChild(el('p','hint','レベル解放の条件を無視して、すべての路線・すべての学習ステージを閲覧できます。ここでの操作も通常どおり「保存」ボタンで記録されます。'));
  w.appendChild(c);

  const c1=el('div','card');
  c1.appendChild(el('div','eyebrow','全レベルを閲覧'));
  const seg=el('div','seg');
  LV.forEach(L=>{const b=el('button',null,'Lv.'+L.n+'<small>'+L.t+'</small>');
    b.setAttribute('aria-pressed',String(state.level===L.n));
    b.onclick=()=>{state.level=L.n;state.off={};render()};seg.appendChild(b)});
  c1.appendChild(seg);
  const row=el('div');row.style.cssText='display:flex;gap:8px;margin-top:10px;flex-wrap:wrap';
  const b1=el('button','btn btn--gh btn--sm','学習モードへ');b1.onclick=()=>render('learn');
  const b2=el('button','btn btn--gh btn--sm','クイズ設定へ');b2.onclick=()=>render('quizsetup');
  const b3=el('button','btn btn--gh btn--sm','路線図');b3.onclick=()=>render('study');
  [b1,b2,b3].forEach(b=>{b.style.flex='1';row.appendChild(b)});
  c1.appendChild(row);
  w.appendChild(c1);

  const c2=el('div','card');
  c2.appendChild(el('div','eyebrow','Data — 収録内容'));
  let tot=0,cleared=0;
  LINES.forEach(L=>{const sg=stagesOf(L);tot+=sg.length;
    sg.forEach((x,i)=>{if(stDone(L.i,i))cleared++})});
  const due=dueList().length;
  c2.innerHTML+='<div class="stats"><div>路線<b>'+LINES.length+'</b></div>'
    +'<div>駅<b>'+ST.length+'</b></div><div>学習ステージ<b>'+tot+'</b></div>'
    +'<div>クリア済み<b>'+cleared+'</b></div><div>復習待ち<b>'+due+'</b></div>'
    +'<div>区界ポリゴン<b>'+Object.keys(WARDS).reduce((a,k)=>a+WARDS[k].length,0)+'</b></div></div>';
  w.appendChild(c2);

  const c3=el('div','card');
  c3.appendChild(el('div','eyebrow','Lines — 全'+LINES.length+'路線'));
  const box=el('div','lines-box');box.style.maxHeight='300px';
  LINES.slice().sort((a,b)=>a.level-b.level||b.st.length-a.st.length).forEach(L=>{
    const sg=stagesOf(L);let dn=0;sg.forEach((x,i)=>{if(stDone(L.i,i))dn++});
    const r=el('div','lchk');r.style.cursor='pointer';
    r.innerHTML='<span class="lchk__r">'+logo(L.i,17)+'<span class="lchk__n">'+L.ja+'</span>'
      +'<em>Lv'+L.level+'　'+L.st.length+'駅　'+dn+'/'+sg.length+'</em></span>';
    r.onclick=()=>render('line',{li:L.i});
    box.appendChild(r)});
  c3.appendChild(box);w.appendChild(c3);

  const c4=el('div','card');
  c4.appendChild(el('div','eyebrow','Progress — 記録の操作'));
  const rw=el('div');rw.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
  const r1=el('button','btn btn--gh btn--sm','全レベルを解放');
  r1.onclick=()=>{state.progress.unlocked=4;touch();render()};
  const r2=el('button','btn btn--gh btn--sm','復習を今すぐ全部出す');
  r2.onclick=()=>{const s2=state.progress.srs||{};
    for(const k in s2)s2[k].next=Date.now()-1;
    touch();render('learn')};
  const r3=el('button','btn btn--gh btn--sm','学習記録をリセット');
  r3.onclick=()=>{if(!confirm('この アカウントの学習記録をすべて消します。よろしいですか？'))return;
    state.progress.study={};state.progress.stageDone={};state.progress.srs={};touch();render()};
  [r1,r2,r3].forEach(b=>{b.style.flex='1 1 45%';rw.appendChild(b)});
  c4.appendChild(rw);
  c4.appendChild(el('p','hint','変更は「保存」を押すまで確定しません。'));
  w.appendChild(c4);

  const bk=el('button','btn btn--gh','管理者モードを解除して通常表示に戻る');
  bk.onclick=()=>{state.admin=false;state.level=Math.min(state.level,state.progress.unlocked);
    render('home')};w.appendChild(bk);
  return w;
}

/* ===== ログイン画面 ===== */
function screenLogin(msg){
  const w=el('div');
  const back=el('button','btn btn--gh btn--sm','← ゲーム選択に戻る');
  back.style.marginBottom='10px';
  back.onclick=()=>render('gameselect');
  w.appendChild(back);
  const c=el('div','card');
  c.appendChild(el('div','eyebrow','Account'));
  c.appendChild(el('p','hint','名前とパスワードを決めると、学習の進み具合を保存できます。'));
  const warn=el('div','warn');
  warn.innerHTML='<b>先に知っておいてください</b>'
   +'<ul><li><b>この端末の中だけの記録です。</b>別の端末やブラウザから同じ名前でログインしても、進度は引き継がれません。同期はできません。</li>'
   +'<li><b>自動保存はしません。</b>画面上部の「保存」ボタンを押したときだけ記録されます。未保存の変更があるとボタンが赤く点滅するので、そのときは押してから閉じてください。</li>'
   +'<li>パスワードはハッシュ化して保存し、元の文字列は残しません。ただし端末内の簡易的な仕組みなので、他で使っているパスワードは避けてください。</li></ul>'
   +'<div class="warn__k">保存先：'+({artifact:'この会話のアーティファクト内',local:'このブラウザ（localStorage）',
      memory:'なし（このページを閉じると消えます）'}[STORE.kind])+'</div>';
  c.appendChild(warn);
  const f=el('div');f.style.marginTop='12px';
  f.innerHTML='<label class="fld"><span>名前</span><input id="acName" type="text" autocomplete="username" maxlength="20"></label>'
   +'<label class="fld"><span>パスワード（4文字以上）</span><input id="acPw" type="password" autocomplete="current-password" maxlength="40"></label>';
  c.appendChild(f);
  const adm=el('label','toggle admchk');adm.style.marginTop='4px';
  adm.innerHTML='<input type="checkbox" id="acAdm"> 管理者ページを使う';
  adm.style.display='none';adm.id='acAdmWrap';
  c.appendChild(adm);
  const err=el('p','err');err.id='acErr';if(msg)err.textContent=msg;c.appendChild(err);
  setTimeout(()=>{
    const n=document.getElementById('acName'),p2=document.getElementById('acPw');
    const upd=async()=>{
      const h=p2.value.length>=4?await sha(p2.value):'';
      document.getElementById('acAdmWrap').style.display=isAdminCred(n.value.trim(),h)?'flex':'none';
    };
    n.addEventListener('input',upd);p2.addEventListener('input',upd);
  },0);
  const row=el('div');row.style.cssText='display:flex;gap:9px;margin-top:12px';
  const b1=el('button','btn','ログイン');
  const b2=el('button','btn btn--gh','新規作成');
  b1.onclick=()=>doLogin(false);b2.onclick=()=>doLogin(true);
  row.appendChild(b1);row.appendChild(b2);c.appendChild(row);
  w.appendChild(c);

  const g=el('button','btn btn--gh','アカウントなしで遊ぶ（保存されません）');
  g.onclick=()=>{state.user=null;state.progress=blankProgress();render('home')};
  w.appendChild(g);

  const box=el('div','card');box.style.marginTop='16px';
  box.appendChild(el('div','eyebrow','Saved accounts'));
  const ul=el('div');ul.id='acList';ul.innerHTML='<p class="hint">読み込み中…</p>';
  box.appendChild(ul);w.appendChild(box);
  getAccounts().then(a=>{
    const ks=Object.keys(a);
    ul.innerHTML='';
    if(!ks.length){ul.appendChild(el('p','hint','まだアカウントがありません。名前とパスワードを入れて「新規作成」を押してください。'));return}
    ks.forEach(k=>{
      const r=el('div','acrow');
      const p=a[k].progress||{};
      r.innerHTML='<b>'+k+'</b><span>Lv.'+(a[k].level||1)+'　'
        +Object.keys(p.stageDone||p.study||{}).length+'区間クリア</span>';
      const del=el('button',null,'削除');
      del.onclick=async()=>{if(!confirm(k+' の記録を削除します。よろしいですか？'))return;
        const acc=await getAccounts();delete acc[k];await putAccounts(acc);render('login')};
      r.appendChild(del);ul.appendChild(r);
    });
  });
  return w;
}
async function doLogin(isNew){
  const n=document.getElementById('acName').value.trim();
  const p=document.getElementById('acPw').value;
  const e=document.getElementById('acErr');
  const fail=t=>{e.textContent=t};
  if(!n)return fail('名前を入れてください。');
  if(p.length<4)return fail('パスワードは4文字以上にしてください。');
  const a=await getAccounts(),h=await sha(p);
  const admBox=document.getElementById('acAdm');
  const wantAdmin=isAdminCred(n,h)&&admBox&&admBox.checked;
  state.isAdmin=isAdminCred(n,h); state.admin=wantAdmin;
  if(isNew){
    if(a[n])return fail('その名前はすでに使われています。ログインするか、別の名前にしてください。');
    a[n]={pw:h,progress:blankProgress(),level:1,diff:'normal',created:new Date().toISOString()};
    await putAccounts(a);
    state.user=n;applyAccount(a[n]);await saveNow();render(wantAdmin?'admin':'home');
  }else{
    if(!a[n])return fail('その名前のアカウントが見つかりません。新規作成しますか？');
    if(a[n].pw!==h)return fail('パスワードが違います。');
    state.user=n;applyAccount(a[n]);
    try{await STORE.set(SKEY,n)}catch(err){}
    render(wantAdmin?'admin':'home');
  }
}
async function logout(){
  if(state.dirty&&!await askConfirm('保存していない進捗があります。保存せずにログアウトしますか？','ログアウトする'))return;
  state.user=null;state.isAdmin=false;state.admin=false;state.progress=blankProgress();
  try{await STORE.set(SKEY,'')}catch(e){}
  render('login');
}

/* ===== 8. 画面 ===== */
function screenStudy(){
  const w=el('div'),c=el('div','card');
  c.appendChild(el('div','eyebrow','Route map'));
  c.appendChild(el('p','hint','ドラッグで移動、ホイールまたはピンチで拡大。駅をタップすると詳細が出ます。⤢で23区全体。'));
  w.appendChild(c);
  const m=buildMap({labels:'auto',interactive:true,legend:true,maxVh:62,onTap:(i,g)=>{
    for(const k in m.groups)m.groups[k].classList.remove('is-r');
    g.classList.add('is-r');
    const old=m.wrap.querySelector('.info-pop');if(old)old.remove();
    const s=ST[i],pop=el('div','info-pop');
    pop.innerHTML='<h4>'+s.ja+'</h4><div class="r">'+s.ward+'　'+fmtPax(s.pax)+'／日</div><p>'
      +s.lines.map(l=>lineChip(l)).join('')
      +(s.spots.length?'<br>周辺：'+s.spots.map(x=>x[0]).join('、'):'')+'</p>';
    m.wrap.appendChild(pop)}});
  w.appendChild(m.wrap);
  w.appendChild(cap('丸の大きさ＝1日あたりの乗降客数（2024年度）'));
  const b=el('button','btn btn--gh','設定に戻る');b.onclick=()=>render('home');w.appendChild(b);
  return w;
}
/* used：この回にすでに出した駅（同じ駅を続けて出さないため）
   wrong：間違えた問題（結果画面の「間違えた問題だけもう一度」用）
   fixed：出す問題が決まっているとき（やり直し）。n はこの回の問題数 */
const newSession=fixed=>({i:0,res:[],q:null,ans:false,used:new Set(),wrong:[],
  fixed:fixed||null,n:fixed?fixed.length:ROUND});
function startSession(){state.session=newSession();state.t0=Date.now();next()}
function startRetry(qs){state.session=newSession(qs.slice());state.t0=Date.now();next()}
function stopTimer(){if(state.t0){const d=Date.now()-state.t0;
  if(d<40*60000){state.progress.stats=state.progress.stats||{byLine:{},byMode:{},byStation:{},days:{},bestStreak:0,ms:0};
    state.progress.stats.ms=(state.progress.stats.ms||0)+d}
  state.t0=0}}
function next(){const s=state.session;if(s.i>=s.n){finish();return}
  let q=null,g=0;
  if(s.fixed){q=s.fixed[s.i];if(q.options)q.options=shuffle(q.options)}   // 選択肢の位置は並べ直す
  else do{q=GEN[pick(state.modes)]();g++}while(!q&&g<20);
  s.q=q;s.ans=false;render('quiz')}
function grade(ok,ex){const s=state.session;if(s.ans)return;
  s.ans=true;s.res.push(ok);state.progress.totalQ++;if(ok)state.progress.totalOK++;
  const q=s.q;
  if(!ok)s.wrong.push(q);
  let li=null,sti=null;
  if(q.line!=null)li=q.line;
  else if(q.mode==='route'&&q.r&&q.r.legs.length)li=q.r.legs[0].line;
  else{const t=(q.target!=null?q.target:(q.subject!=null?q.subject:(q.station!=null?q.station:q.answer)));
    if(typeof t==='number'&&ST[t]&&ST[t].lines.length)li=ST[t].lines[0]}
  /* 経路問題の answer は路線番号なので、駅としては出発駅を記録する */
  const t2=q.mode==='route'?q.from
    :(q.target!=null?q.target:(q.subject!=null?q.subject:(q.station!=null?q.station:q.answer)));
  if(typeof t2==='number'&&ST[t2])sti=t2;
  if(sti!=null&&s.used)s.used.add(sti);
  recordAnswer(ok,{line:li,mode:q.mode,st:sti});
  touch();fb(ok,ex||{})}
async function finish(){const s=state.session,ok=s.res.filter(Boolean).length,pct=Math.round(ok/s.n*100);
  /* やり直し（間違えた問題だけ）は、クリアや最高記録には数えない */
  if(s.fixed){stopTimer();touch();state.session=null;
    render('result',{ok:ok,n:s.n,pct:pct,li:state.quizLine,diff:state.diff,retry:true,wrong:s.wrong});return}
  if(pct>(state.progress.best[state.level]||0))state.progress.best[state.level]=pct;
  let newly=null,li=state.quizLine;
  /* レベルが開くのは clearLine の中だけ（そのレベルの路線の半数をクリアしたとき）。
     以前はここで1回50%を取るだけで次のレベルを開けていた */
  if(pct>=50&&li!=null)newly=clearLine(li,state.diff);
  stopTimer();touch();
  state.session=null; // 終わったクイズを「進行中」のまま残さない
  render('result',{ok:ok,n:s.n,pct:pct,li:li,diff:state.diff,newly:newly,mix:state.mixMode,wrong:s.wrong})}
function abort(){stopTimer();state.session=null;render('home')}

function screenQuiz(){
  const s=state.session,q=s.q,w=el('div');
  const pr=el('div','prog'),bs=el('div','prog__b');
  for(let i=0;i<s.n;i++)bs.appendChild(el('i',i<s.res.length?(s.res[i]?'ok':'ng'):(i===s.i?'now':'')));
  pr.appendChild(bs);const ab=el('button',null,'中断する');ab.onclick=abort;pr.appendChild(ab);
  w.appendChild(pr);w.appendChild(q.plate);w.appendChild(el('p','q-text',q.text));
  const area=el('div');area.id='ans';w.appendChild(area);
  setTimeout(()=>buildAns(q,area),0);return w;
}
const unkBtn=fn=>{const b=el('button','btn btn--gh btn--sm','わからない（答えを見る）');
  b.style.marginTop='4px';b.onclick=fn;return b};
function optLabel(q,v){
  if(q.optType==='line')return[lineTag(v,20),''];
  if(q.optType==='ward')return[v,''];
  if(q.optType==='text')return[v,''];
  return[ST[v].ja,'<span class="opt__sub">'+ST[v].ward+'</span>'];
}
function buildAns(q,area){
  area.innerHTML='';
  if(q.mode==='map'){
    const m=buildMap({interactive:true,legend:true,maxVh:60,labels:'none',onTap:(i,g)=>{
      if(state.session.ans)return;
      const ok=i===q.target;
      m.groups[q.target].setAttribute('class','st-g is-r');
      if(!ok)g.setAttribute('class','st-g is-w');
      const u=area.querySelector('.btn--sm');if(u)u.remove();
      grade(ok,{picked:i})}});
    area.appendChild(m.wrap);area.appendChild(cap('丸の大きさ＝乗降客数'));
    area.appendChild(unkBtn(()=>{if(state.session.ans)return;
      m.groups[q.target].setAttribute('class','st-g is-r');
      const u=area.querySelector('.btn--sm');if(u)u.remove();grade(false,{unknown:1})}));
    return;
  }
  const correct=(q.optType==='text')?q.answerText:(q.optType==='ward'?q.answer:q.answer);
  q.options.forEach((o,n)=>{
    const b=el('button','opt'),L=optLabel(q,o);
    b.innerHTML='<span class="opt__k">'+(n+1)+'</span>'+L[0]+L[1];
    b.onclick=()=>{if(state.session.ans)return;reveal(area,q,correct,o);grade(o===correct,{picked:o})};
    area.appendChild(b)});
  area.appendChild(unkBtn(()=>{if(state.session.ans)return;reveal(area,q,correct,null);grade(false,{unknown:1})}));
}
function reveal(area,q,correct,picked){
  const l=area.querySelectorAll('.opt');
  for(let i=0;i<l.length;i++){l[i].disabled=true;const v=q.options[i];
    if(v===correct)l[i].classList.add('is-r');
    else if(picked!==null&&v===picked)l[i].classList.add('is-w')}
  const u=area.querySelector('.btn--sm');if(u)u.remove();
}
function routeView(r){
  const d=el('div','route');
  r.legs.forEach((g,i)=>{
    const n=el('div','node');
    n.innerHTML='<i></i><b>'+ST[g.from].ja+'</b>'+(i>0?' <span style="font-size:11px">で乗換</span>':'');
    d.appendChild(n);
    const L=el('div','leg');
    L.innerHTML='<u style="background:'+LINES[g.line].c+'"></u><span class="nm">'+LINES[g.line].ja
      +'</span><span class="sub">'+g.hops+'駅</span>';
    d.appendChild(L);
  });
  const last=r.legs[r.legs.length-1];
  const n=el('div','node');n.innerHTML='<i></i><b>'+ST[last.to].ja+'</b>';d.appendChild(n);
  return d;
}

/* ===== 9. 解説 ===== */
function fb(ok,ex){
  const q=state.session.q,card=el('div','card');
  card.appendChild(el('div','verdict '+(ok?'ok':'ng'),ex.unknown?'答えあわせ':(ok?'正解':'不正解')));
  const body=el('div','explain');let focus=[],marks=[],why='',legs=null,fline=null,hlWard=null;
  const chip=l=>lineChip(l);

  if(q.mode==='map'){
    const t=ST[q.target];
    body.innerHTML='<b>'+t.ja+'</b>（'+t.ward+'・'+fmtPax(t.pax)+'／日）<br>'
      +t.lines.map(chip).join('')+(t.spots.length?'<br>周辺：'+t.spots.map(x=>x[0]).join('、'):'');
    focus=[q.target];marks=[{idx:q.target,kind:'right'}];
    if(ex.picked!=null&&ex.picked!==q.target){
      const p=ST[ex.picked];focus.push(ex.picked);marks.push({idx:ex.picked,kind:'wrong'});
      const r=route(q.target,ex.picked,activeLines());
      why=row('w',p.ja,'こちらは'+p.ward+'。'+t.ja+'から'+(r?r.hops+'駅離れています':'別方面です'));
    }
  }
  else if(q.mode==='route'){
    const r=q.r;
    body.appendChild(el('div',null,'<b>'+ST[q.from].ja+'</b> から <b>'+ST[q.to].ja
      +'</b>　計'+r.hops+'駅・乗換'+r.transfers+'回'));
    body.appendChild(routeView(r));
    const p=el('p','hint');p.style.marginTop='8px';
    p.innerHTML='このゲームでは「乗換が少ない→次に駅数が少ない」順で最適ルートを計算しています。';
    body.appendChild(p);
    focus=[q.from,q.to];marks=[{idx:q.from,kind:'right'},{idx:q.to,kind:'right'}];
    r.legs.forEach(g=>{if(focus.indexOf(g.from)<0){focus.push(g.from);marks.push({idx:g.from,kind:'right'})}});
    legs=r.legs;fline=r.legs[0].line;
    why=q.options.filter(o=>o!==q.answer).map(o=>{
      const alt=ST[q.from].lines.indexOf(o)>=0;
      return row('w',LINES[o].ja, alt?(ST[q.from].ja+'に乗り入れていますが、この経路では遠回りになります')
        :(ST[q.from].ja+'は通っていません（'+ST[LINES[o].st[0]].ja+'方面の路線）'));
    }).join('');
  }
  else if(q.mode==='spot'){
    if(q.dir==='toSpot'){
      const s=ST[q.station];
      body.innerHTML='<div class="spot-hero"><span class="ic">'+icon(q.icon)+'</span><div><h4>'
        +q.answerText+'</h4><p>'+s.ja+'駅（'+s.ward+'）</p></div></div>'+s.lines.map(chip).join('');
      focus=[q.station];marks=[{idx:q.station,kind:'right'}];
      why=q.options.filter(o=>o!==q.answerText).map(o=>{const f=SPOT_IX[o];if(!f)return '';
        focus.push(f.st);marks.push({idx:f.st,kind:'wrong'});
        return row('w',o,'こちらは'+ST[f.st].ja+'駅の近く（'+ST[f.st].ward+'）',f.ic)}).join('');
    }else{
      const s=ST[q.answer];
      body.innerHTML='<div class="spot-hero"><span class="ic">'+icon(q.icon)+'</span><div><h4>'
        +q.spotText+'</h4><p>最寄りは '+s.ja+'駅（'+s.ward+'）</p></div></div>'+s.lines.map(chip).join('');
      focus=[q.answer];marks=[{idx:q.answer,kind:'right'}];
      why=q.options.filter(o=>o!==q.answer).map(o=>{focus.push(o);marks.push({idx:o,kind:'wrong'});
        const t=ST[o],r=route(q.answer,o,activeLines());
        return row('w',t.ja,(t.spots.length?'周辺は'+t.spots.map(x=>x[0]).join('、')+'。':'')
          +(r?s.ja+'から'+r.hops+'駅':''),t.spots[0]?t.spots[0][1]:null)}).join('');
    }
  }
  else{
    if(q.kind==='line'){
      const s=ST[q.subject];
      body.innerHTML='<b>'+s.ja+'</b>（'+s.ward+'）を通るのは<br>'+s.lines.map(chip).join('');
      focus=[q.subject];marks=[{idx:q.subject,kind:'right'}];
      why=q.options.filter(o=>o!==q.answer).map(o=>{
        const L=LINES[o],e=L.st[0],f=L.st[L.st.length-1];
        return row('w',L.ja,e!==undefined?ST[e].ja+'〜'+ST[f].ja+'の路線で、'+s.ja+'は通りません':'')}).join('');
    }else if(q.kind==='ward'){
      hlWard=q.answer;
      const s=ST[q.subject];
      body.innerHTML='<b>'+s.ja+'</b>駅は<b>'+s.ward+'</b>にあります。'+
        '<br>'+s.lines.map(chip).join('');
      focus=[q.subject];marks=[{idx:q.subject,kind:'right'}];
      why=q.options.filter(o=>o!==q.answer).map(o=>{
        const ex2=ST.filter(x=>x.ward===o&&x.level<=state.level).sort((a,b)=>b.pax-a.pax).slice(0,3);
        return row('w',o,ex2.length?'この区の主な駅は'+ex2.map(x=>x.ja).join('、'):'')}).join('');
    }else if(q.kind==='next'){
      fline=q.line;
      const s=ST[q.subject],a=ST[q.answer],L=LINES[q.line];
      const k=L.st.indexOf(q.subject);
      const seq=[];for(let d=-2;d<=2;d++){let j=k+d;
        if(L.loop)j=(j+L.st.length)%L.st.length;
        if(j>=0&&j<L.st.length)seq.push(ST[L.st[j]].ja)}
      body.innerHTML='<b>'+a.ja+'</b>（'+a.ward+'）<br>'+chip(q.line)+'の並び：'+seq.join(' › ');
      focus=[q.subject,q.answer];marks=[{idx:q.subject,kind:'right'},{idx:q.answer,kind:'right'}];
      why=q.options.filter(o=>o!==q.answer).map(o=>{
        const j=L.st.indexOf(o),d=Math.abs(j-k);
        focus.push(o);marks.push({idx:o,kind:'wrong'});
        return row('w',ST[o].ja,j>=0?(s.ja+'から'+L.ja+'で'+Math.min(d,L.st.length-d)+'駅離れています'):'この路線上にありません')}).join('');
    }else{
      const b=ST[q.subject],a=ST[q.answer];
      const hm={};q.hops.forEach(h=>hm[h.x]=h.h);
      body.innerHTML='<b>'+a.ja+'</b>が最短で、'+b.ja+'から<b>'+hm[q.answer]+'駅</b>です。';
      focus=[q.subject,q.answer];marks=[{idx:q.subject,kind:'right'},{idx:q.answer,kind:'right'}];
      why=q.options.filter(o=>o!==q.answer).map(o=>{focus.push(o);marks.push({idx:o,kind:'wrong'});
        return row('w',ST[o].ja,hm[o]>=90?'この路線範囲では行けません':(hm[o]+'駅で、'+a.ja+'より'+(hm[o]-hm[q.answer])+'駅ぶん遠いです'))}).join('');
    }
  }
  card.appendChild(body);
  if(why)card.appendChild(el('div','why','<h5>選択肢のふりかえり</h5>'+why));
  const mb=el('div');mb.style.marginTop='15px';
  mb.appendChild(el('div','eyebrow','位置を確認'));
  const uq=[];focus.forEach(f=>{if(uq.indexOf(f)<0)uq.push(f)});
  mb.appendChild(miniMap(uq,marks,legs,fline,hlWard));
  mb.appendChild(cap(hlWard?('白抜きが今回の駅／緑の範囲が'+hlWard):'白抜きが今回の問題の駅／前後1駅まで表示'));
  card.appendChild(mb);
  const btn=el('button','btn',state.session.i+1>=state.session.n?'結果を見る':'次の問題へ');
  btn.onclick=()=>{state.session.i++;next()};card.appendChild(btn);
  const ab=el('button','btn btn--gh btn--sm','中断してホームに戻る');
  ab.style.marginTop='8px';ab.onclick=abort;card.appendChild(ab);
  $('#screen').appendChild(card);card.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function screenResult(d){
  const w=el('div'),c=el('div','card');
  c.appendChild(el('div','eyebrow','Result — '+(d.li!=null?LINES[d.li].ja:'総合クイズ')+' / '+DIFF[d.diff].l
    +(d.retry?'（やり直し）':'')));
  c.innerHTML+='<div class="score">'+d.ok+'<small> / '+d.n+'　正答率 '+d.pct+'%</small></div>';
  const m=el('p','hint');m.style.marginTop='12px';
  if(d.retry){
    m.innerHTML=d.wrong.length?'まだ間違えた問題が '+d.wrong.length+' 問あります。':'<b>間違えた問題をすべて解けました。</b>';
  }else if(d.li==null){
    m.innerHTML='総合クイズは路線のクリアやレベル解放には数えません。';
  }else if(d.pct>=50){
    const lv=openLevel();
    let t='<b>'+LINES[d.li].ja+' を「'+DIFF[d.diff].l+'」でクリアしました。</b>';
    if(d.newly)t+='<br><b>Lv.'+d.newly+' が解放されました。</b>';
    else if(lv<4)t+='<br>Lv.'+lv+' の路線をあと '+Math.max(0,needToAdvance(lv)-clearedInLevel(lv))
      +' 路線クリアすると Lv.'+(lv+1)+' が開きます。';
    m.innerHTML=t;
  }else{
    m.innerHTML='クリアの条件は正答率50%です。難易度を下げるか、学習モードで予習してから再挑戦を。';
  }
  c.appendChild(m);w.appendChild(c);
  if(d.wrong&&d.wrong.length){
    const b0=el('button','btn','間違えた問題だけもう一度（'+d.wrong.length+'問）');
    b0.onclick=()=>startRetry(d.wrong);w.appendChild(b0);
  }
  const b1=el('button','btn'+(d.wrong&&d.wrong.length?' btn--gh':''),d.retry?'新しい10問に挑戦（同じ設定）':'もう一度（同じ設定）');
  b1.style.marginTop='10px';b1.onclick=startSession;w.appendChild(b1);
  const b2=el('button','btn btn--gh','設定を変える');b2.style.marginTop='10px';
  b2.onclick=()=>render('home');w.appendChild(b2);return w;
}
