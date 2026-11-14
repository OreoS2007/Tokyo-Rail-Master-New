/* 共用：全ゲームで使う小さな道具と画面切り替え（render）。変えたら全ゲームを確認する */
function decPath(s){
  const out=[];let i=0,lat=0,lon=0;
  while(i<s.length){
    let r=0,sh=0,b;
    do{b=s.charCodeAt(i++)-63;r|=(b&0x1f)<<sh;sh+=5}while(b>=0x20);
    lat+=(r&1)?~(r>>1):(r>>1);
    r=0;sh=0;
    do{b=s.charCodeAt(i++)-63;r|=(b&0x1f)<<sh;sh+=5}while(b>=0x20);
    lon+=(r&1)?~(r>>1):(r>>1);
    out.push([lon/1e5,lat/1e5]);
  }
  return out;
}

const $=s=>document.querySelector(s);
const el=(t,c,h)=>{const n=document.createElement(t);if(c)n.className=c;if(h!=null)n.innerHTML=h;return n};
const pick=a=>a[Math.floor(Math.random()*a.length)];
const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;const t=b[i];b[i]=b[j];b[j]=t}return b};
const NS='http://www.w3.org/2000/svg';
const sv=(t,a)=>{const n=document.createElementNS(NS,t);for(const k in a)n.setAttribute(k,a[k]);return n};
const tx=(x,y,c,t,an,ex)=>{const n=sv('text',Object.assign({x:x,y:y,class:'lbl '+c,'text-anchor':an||'middle'},ex||{}));n.textContent=t;return n};
const cap=t=>el('p','map-cap',t);

let view='login',vd=null;
/* 画面内の確認ダイアログ。ブラウザ標準の confirm() は、アプリ内ブラウザなど
   環境によって表示されずに常にキャンセル扱いになり、画面を移動できなくなるため使わない */
function askConfirm(msg, okLabel){
  return new Promise(resolve=>{
    const ov = el('div');
    ov.style.cssText = 'position:fixed;inset:0;z-index:100;background:rgba(10,18,24,.55);'
      + 'display:flex;align-items:center;justify-content:center;padding:16px';
    const box = el('div','card');
    /* .card のふわっと出る動きは付けない（途中で止まると箱が半透明のまま読みにくいため） */
    box.style.cssText = 'max-width:360px;width:100%;margin:0;animation:none';
    box.appendChild(el('p',null,msg));
    const yes = el('button','btn',okLabel||'はい');
    const no = el('button','btn btn--gh','キャンセル'); no.style.marginTop='10px';
    const close = v=>{ ov.remove(); resolve(v); };
    yes.onclick = ()=>close(true);
    no.onclick = ()=>close(false);
    ov.onclick = e=>{ if(e.target===ov) close(false); };
    box.appendChild(yes); box.appendChild(no); ov.appendChild(box);
    document.body.appendChild(ov);
  });
}
/* クイズ・確認テストの途中で別の画面へ移るときの確認。移ってよければ true */
async function leaveOk(){
  if(state.session && !await askConfirm('進行中のクイズを中断します。よろしいですか？','中断する')) return false;
  if(state.check && !await askConfirm('進行中の確認テストを中断します。よろしいですか？','中断する')) return false;
  return true;
}
function render(v,d,keep){
  const sy=keep?window.scrollY:0;
  if(v){view=v;vd=d}
  removeCheckMap();   // 路線マスターの確認テストの地図ボタン（確認テストの画面なら screenCheck が出し直す）
  const wrap=$('#screen');wrap.innerHTML='';
  const topBar=$('#topBar');
  topBar.style.display=OUTER_VIEWS[view]?'none':'';
  const bar=$('#userBar');
  if(view==='login'||OUTER_VIEWS[view]){bar.style.display='none'}
  else{
    bar.style.display='flex';
    bar.innerHTML='';
    const who=el('span','ub__who',state.user?('👤 '+state.user+(state.admin?'　⚙管理者':'')):'👤 ゲスト（保存されません）');
    bar.appendChild(who);
    if(state.user){
      const sb=el('button','savebtn'+(state.dirty?' is-dirty':''),'保存');
      sb.id='saveBtn';
      sb.onclick=async()=>{sb.textContent='保存中…';
        const ok=await saveNow();sb.textContent=ok?'保存しました':'保存できません';
        setTimeout(()=>{sb.textContent='保存'},1400)};
      bar.appendChild(sb);
      const lo=el('button','ub__lo','ログアウト');lo.onclick=logout;bar.appendChild(lo);
    }else{
      const li=el('button','ub__lo','ログイン');li.onclick=()=>render('login');bar.appendChild(li);
    }
  }
  $('#sigL').innerHTML='<b>Lv.'+state.level+'</b>'+LV[state.level-1].t;
  const nav=$('#navBar');
  if(view==='login'||OUTER_VIEWS[view]){nav.style.display='none'}
  else{
    nav.style.display='flex';nav.innerHTML='';
    const inAdmin=(view==='admin');
    const items=inAdmin
      ? [['admin','管理トップ','⚙'],['learn','学習','📖'],['quizsetup','クイズ','✎'],['study','路線図','🗺'],['__exit','通常表示','↩']]
      : [['home','ホーム','⌂'],['learn','学習','📖'],['quizsetup','クイズ','✎'],['mix','総合','🎲'],['study','路線図','🗺'],['stats','記録','📊']];
    if(inAdmin)nav.className='nav nav--adm';else nav.className='nav';
    items.forEach(it=>{
      const b=el('button','nav__b'+(view===it[0]?' is-cur':''),'<i>'+it[2]+'</i>'+it[1]);
      b.onclick=async()=>{
        if(!await leaveOk())return;
        stopTimer();state.session=null;state.check=null;state.review=null;
        if(it[0]==='__exit'){state.admin=false;
          state.level=Math.min(state.level,state.progress.unlocked);render('home');return}
        render(it[0]);
      };
      nav.appendChild(b);
    });
  }
  const f=SCREENS[view];if(f)wrap.appendChild(f());
  if(keep)window.scrollTo({top:sy});else window.scrollTo({top:0});
}
window.addEventListener('beforeunload',e=>{if(state.dirty){e.preventDefault();e.returnValue=''}});
