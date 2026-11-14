/* 東京地理マスター（23区クイズ） */
/* 23区クイズ（東京地理マスター）の地図の区の色 */
const WARD_FILL=['#5B9BD5','#70AD47','#D4A017','#C0504D','#8064A2','#4BACC6','#E08A3C','#6FA88A'];

/* ============================================================
   東京地理マスター（23区）
   ============================================================ */
/* 23区の隣接関係。国土数値情報のような一次データではなく、
   一般的な地理知識にもとづく手作りのリストです。お台場付近の
   港区・江東区のように水面をはさむ「際どい」境界は含めていますが、
   ごく短い接点（例: 世田谷区と中野区の一角）は誤りの余地がある
   ため、断定はしていません。 */
const WARD_ADJ = {
  '千代田':['中央','港','新宿','文京','台東'],
  '中央':['千代田','港','台東','江東'],
  '港':['千代田','中央','新宿','渋谷','品川','江東'],
  '新宿':['千代田','港','渋谷','中野','豊島','文京'],
  '文京':['千代田','新宿','豊島','北','台東'],
  '台東':['千代田','中央','文京','荒川','墨田'],
  '墨田':['台東','荒川','葛飾','江戸川','江東','足立'],
  '江東':['中央','港','墨田','江戸川'],
  '品川':['港','目黒','大田'],
  '目黒':['品川','大田','世田谷','渋谷'],
  '大田':['品川','目黒','世田谷'],
  '世田谷':['目黒','大田','渋谷','杉並'],
  '渋谷':['新宿','港','目黒','世田谷','中野','杉並'],
  '中野':['新宿','杉並','練馬','豊島','渋谷'],
  '杉並':['中野','練馬','世田谷','渋谷'],
  '豊島':['新宿','文京','北','板橋','練馬','中野'],
  '北':['文京','荒川','足立','板橋','豊島'],
  '荒川':['台東','北','足立','墨田'],
  '板橋':['豊島','北','練馬'],
  '練馬':['板橋','豊島','中野','杉並'],
  '足立':['北','荒川','葛飾','墨田'],
  '葛飾':['足立','墨田','江戸川'],
  '江戸川':['葛飾','墨田','江東']
};
const WARD_NAMES = Object.keys(WARDS).map(k=>k.replace(/区$/,''));

/* 区の見た目上のサイズ（画面上の外接矩形）に応じてラベルの文字サイズを決める。
   小さい区(中央区・台東区など)が隣の区の文字とぶつからないように、
   大きい区(足立区・世田谷区など)ほど大きく表示する。 */
/* bare は「区」を含まない名前（例:'千代田'）で統一して受け取る */
function wardBounds(bare){
  const rings = WARDS[bare+'区'][0];
  const xs = rings.map(c=>px(c[0])), ys = rings.map(c=>py(c[1]));
  const x0=Math.min.apply(null,xs), x1=Math.max.apply(null,xs);
  const y0=Math.min.apply(null,ys), y1=Math.max.apply(null,ys);
  return {cx:(x0+x1)/2, cy:(y0+y1)/2, w:x1-x0, h:y1-y0};
}
function wardFontSize(bare){
  const b = wardBounds(bare);
  return Math.max(10, Math.min(17, Math.min(b.w,b.h)*0.34));
}

/* 23区の地図。2つの役割を厳密に分ける：
   - mode:'browse'（既定）… タップすると区名が出るだけ。採点には一切関わらない「閲覧用」の地図。
   - mode:'answer'         … 区名は出さず、タップした区がそのまま解答になる。「解答用」の地図。
   どちらも render() は一切呼ばない（呼ぶと画面がスクロール位置ごと再構築され、
   タップのたびに画面が動いたり、答えた直後の表示が消えたりする原因になるため）。 */
function buildWardMap(o){
  o = Object.assign({revealed:null,interactive:true,onTap:null,marks:[],mode:'browse'}, o||{});
  const wrap = el('div','map-wrap geo-map');
  const view = FULL;
  const svg = sv('svg',{viewBox:view.join(' '),preserveAspectRatio:'xMidYMid meet'});
  PREF.forEach(p=>svg.appendChild(tx(px(p[2]),py(p[1]),'lbl--pref',p[0])));
  svg.appendChild(sv('polygon',{points:enc(SEA.map(q=>[q[1],q[0]])),fill:'var(--sea)'}));
  svg.appendChild(tx(px(139.885),py(35.560),'lbl--geo','東 京 湾'));
  const markOf = k => o.marks.find(m=>m.key===k);
  const drawn = {};
  let wi=0;
  for(const k in WARDS){
    const bare = k.replace(/区$/,'');
    const mk = markOf(bare);
    const f = mk ? (mk.kind==='right'?'#4FA85A':(mk.kind==='wrong'?'#D5555A':WARD_FILL[wi%WARD_FILL.length])) : WARD_FILL[wi%WARD_FILL.length];
    wi++;
    WARDS[k].forEach(r=>{
      const pg = sv('polygon',{points:enc(r),fill:f,stroke:mk?'var(--yamanote)':'var(--wardline)',
        'stroke-width':mk?2.2:1.1,'stroke-linejoin':'round'});
      if(o.interactive){
        pg.style.cursor='pointer';
        pg.setAttribute('data-ward',bare);
      }
      svg.appendChild(pg);
    });
  }
  /* bare（「区」を含まない名前）で統一して扱う */
  function drawLabel(bare){
    if(drawn[bare]) return;
    /* 確認用（browse）は、画面上で読める大きさ（約13px）にそろえる。
       地図の表示幅が分からない（まだ画面に出ていない）ときは描かない。
       画面に出したあとで、返り値の showLabel で描く */
    let fs = wardFontSize(bare), sw = null;
    if(o.mode==='browse'){
      const cw = svg.clientWidth;
      if(!cw) return;
      const k = view[2]/cw;
      fs = 13*k; sw = 3*k;
    }
    drawn[bare] = true;
    const b = wardBounds(bare);
    const t = tx(b.cx, b.cy, 'geo-wardname', bare+'区');
    t.setAttribute('font-size', fs.toFixed(1)+'px');
    if(sw) t.style.strokeWidth = sw.toFixed(2)+'px';
    svg.appendChild(t);
  }
  for(const k in WARDS){
    const bare = k.replace(/区$/,'');
    if(o.mode==='browse' && o.revealed && o.revealed.has(bare)) drawLabel(bare);
    if(o.mode==='reveal') drawLabel(bare); // 解説用：全区名を最初から表示
  }
  wrap.appendChild(svg);
  if(o.interactive){
    svg.addEventListener('click', e=>{
      const t = e.target.getAttribute && e.target.getAttribute('data-ward');
      if(!t) return;
      if(o.mode==='browse'){
        if(o.revealed) o.revealed.add(t);
        drawLabel(t);              // ← DOMに直接追加するだけ。render()は呼ばない
      } else if(o.mode==='answer'){
        if(o.onTap) o.onTap(t);    // 解答用は名前を出さず、コールバックにまかせる
      }
    });
  }
  return {wrap:wrap, svg:svg, showLabel:drawLabel};
}

/* ---------- クイズ本体 ---------- */
const GEO_ROUND = 10;
function genGeoQ(){
  const kind = pick(['where','adj']);
  if(kind==='where'){
    const target = pick(WARD_NAMES);
    return {t:'where', target:target, text: target+'区はどこ？　地図から選んでください。'};
  }
  const target = pick(WARD_NAMES);
  const adj = WARD_ADJ[target]||[];
  if(!adj.length) return genGeoQ();
  const answer = pick(adj);
  const notAdj = shuffle(WARD_NAMES.filter(w=>w!==target && adj.indexOf(w)<0)).slice(0,3);
  if(notAdj.length<3) return genGeoQ();
  return {t:'adj', target:target, answer:answer,
    options:shuffle([answer].concat(notAdj)),
    text: target+'区に隣接するのは？'};
}
function startGeoSession(){
  state.geo = {i:0, res:[], q:null, ans:false, revealed:new Set()};
  nextGeoQ();
}
function nextGeoQ(){
  const G = state.geo;
  if(G.i>=GEO_ROUND){ finishGeo(); return; }
  G.q = genGeoQ(); G.ans=false; G.revealed=new Set();
  render('geoQuiz');
}
function finishGeo(){
  const G = state.geo, ok = G.res.filter(Boolean).length;
  render('geoResult', {ok:ok, pct:Math.round(ok/GEO_ROUND*100)});
}
function gradeGeo(ok, extra){
  const G = state.geo;
  if(G.ans) return;
  G.ans = true; G.res.push(ok);
  geoFeedback(ok, extra||{});
}
/* 確認用の地図（画面に重ねて表示）。区名の確認だけが目的で、タップしても採点には一切影響しない。
   出した区名は G.revealed に残るので、同じ問題のあいだは開き直しても消えない */
function openGeoHelpMap(){
  const G = state.geo;
  const ov = el('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100;background:rgba(10,18,24,.55);'
    + 'display:flex;align-items:center;justify-content:center;padding:12px';
  const box = el('div','card');
  box.style.cssText = 'max-width:560px;width:100%;max-height:100%;overflow:auto;margin:0;animation:none';
  box.appendChild(el('div','eyebrow','確認用の地図'));
  const map = buildWardMap({revealed:G.revealed, interactive:true, mode:'browse'});
  /* 横長・背の低い画面でも「閉じる」まで一度に収まるよう、地図の幅を画面の高さで抑える */
  map.wrap.style.maxWidth = 'max(260px, calc((100vh - 210px) / '+(FULL[3]/FULL[2]).toFixed(3)+'))';
  box.appendChild(map.wrap);
  box.appendChild(cap('区をタップすると名前が表示されます（次の問題で再び隠れます）／この地図は確認用で、解答には使いません'));
  /* 開くときは左上の地図ボタンから広がり、閉じるときは地図ボタンに向かって縮んでいく */
  const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const T_OPEN = still ? 0 : 300, T_CLOSE = still ? 0 : 240;
  /* 地図ボタンの位置・大きさに重なる形（毎回その時の位置から計算する） */
  const atButton = ()=>{
    const b = document.querySelector('.geo-mapbtn'), r = box.getBoundingClientRect();
    if(!b || !r.width) return 'scale(.9)';
    const a = b.getBoundingClientRect();
    const dx = (a.left+a.width/2) - (r.left+r.width/2), dy = (a.top+a.height/2) - (r.top+r.height/2);
    const s = Math.max(a.width/r.width, a.height/r.height);
    return 'translate('+dx.toFixed(1)+'px,'+dy.toFixed(1)+'px) scale('+s.toFixed(3)+')';
  };
  const play = open=>{
    const small = atButton();
    if(open){
      ov.animate([{opacity:0},{opacity:1}], {duration:T_OPEN, easing:'ease-out', fill:'both'});
      box.animate([{transform:small, opacity:0},{opacity:1, offset:.3},{transform:'none', opacity:1}],
        {duration:T_OPEN, easing:'cubic-bezier(.2,.8,.3,1)', fill:'both'});
    } else {
      ov.animate([{opacity:1},{opacity:0}], {duration:T_CLOSE, easing:'ease-in', fill:'both'});
      box.animate([{transform:'none', opacity:1},{opacity:1, offset:.7},{transform:small, opacity:0}],
        {duration:T_CLOSE, easing:'cubic-bezier(.5,0,.75,.3)', fill:'both'});
    }
  };
  let closing = false;
  const shut = ()=>{
    if(closing) return; closing = true;
    play(false); setTimeout(()=>ov.remove(), T_CLOSE);
  };
  const close = el('button','btn','閉じる'); close.style.marginTop='10px';
  close.onclick = shut;
  ov.onclick = e=>{ if(e.target===ov) shut(); };
  box.appendChild(close); ov.appendChild(box);
  document.body.appendChild(ov);
  G.revealed.forEach(b=>map.showLabel(b));  // 画面に出てから描く（文字の大きさを表示幅から決めるため）
  play(true);
}
function screenGeoQuiz(){
  const G = state.geo, q = G.q, w = el('div');
  const pr = el('div','prog geo-prog'), bs = el('div','prog__b');
  /* 左上の地図ボタン（この行ごと画面上部に固定し、スクロールしても押せるようにする）：押したときだけ確認用の地図を重ねて表示する */
  const mb = el('button','geo-mapbtn');
  mb.setAttribute('aria-label','確認用の地図を開く');
  mb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">'
    + '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>地図';
  mb.onclick = openGeoHelpMap;
  pr.appendChild(mb);
  for(let i=0;i<GEO_ROUND;i++) bs.appendChild(el('i', i<G.res.length ? (G.res[i]?'ok':'ng') : (i===G.i?'now':'')));
  pr.appendChild(bs);
  const ab = el('button', null, 'やめる');
  ab.onclick=()=>render('geoTokyo');
  pr.appendChild(ab);
  w.appendChild(pr);

  w.appendChild(el('p','q-text',q.text));

  if(q.t==='where'){
    /* 解答は別の地図で行う：こちらは名前を出さない */
    w.appendChild(el('p','hint','下の地図をタップして解答してください。'));
    const answerMap = buildWardMap({interactive:true, mode:'answer', onTap:(wardName)=>{
      if(G.ans) return;
      gradeGeo(wardName===q.target, {picked:wardName});
    }});
    w.appendChild(answerMap.wrap);
  }
  if(q.t==='adj'){
    q.options.forEach((o,n)=>{
      const b = el('button','opt');
      b.innerHTML = '<span class="opt__k">'+(n+1)+'</span>'+o+'区';
      b.onclick=()=>{
        if(G.ans) return;
        const l = w.querySelectorAll('.opt');
        for(let i=0;i<l.length;i++){ l[i].disabled=true;
          if(q.options[i]===q.answer) l[i].classList.add('is-r');
          else if(q.options[i]===o) l[i].classList.add('is-w'); }
        gradeGeo(o===q.answer, {picked:o});
      };
      w.appendChild(b);
    });
  }
  return w;
}
function geoFeedback(ok, ex){
  const G = state.geo, q = G.q;
  const card = el('div','card');
  card.appendChild(el('div','verdict '+(ok?'ok':'ng'), ok?'正解':'不正解'));
  const body = el('div','explain');
  const marks = [];
  if(q.t==='where'){
    marks.push({key:q.target, kind:'right'});
    if(ex.picked && ex.picked!==q.target) marks.push({key:ex.picked, kind:'wrong'});
    body.innerHTML = '<b>'+q.target+'区</b>の位置はここです。'
      + (ex.picked && ex.picked!==q.target ? 'タップしたのは <b>'+ex.picked+'区</b> でした。' : '');
  } else {
    marks.push({key:q.target, kind:'right'}); marks.push({key:q.answer, kind:'right'});
    body.innerHTML = '<b>'+q.target+'区</b>に隣接するのは '
      + (WARD_ADJ[q.target]||[]).map(x=>x+'区').join('、') + ' です。';
  }
  card.appendChild(body);
  const mb = el('div'); mb.style.marginTop='14px';
  mb.appendChild(el('div','eyebrow','位置を確認'));
  mb.appendChild(buildWardMap({mode:'reveal', interactive:false, marks:marks}).wrap);
  card.appendChild(mb);
  const btn = el('button','btn', G.i+1>=GEO_ROUND ? '結果を見る' : '次の問題へ');
  btn.onclick=()=>{ G.i++; nextGeoQ(); };
  card.appendChild(btn);
  /* 上部に固定した地図ボタンの行と同じ入れ物に入れる（別にすると、ここまでスクロールしたとき固定が外れる） */
  const host = $('#screen .geo-prog');
  (host ? host.parentNode : $('#screen')).appendChild(card);
  card.scrollIntoView({behavior:'smooth',block:'nearest'});
}
function screenGeoResult(d){
  const w = el('div'), c = el('div','card');
  c.appendChild(el('div','eyebrow','東京地理マスター — 23区クイズ'));
  c.innerHTML += '<div class="score">'+d.ok+'<small> / '+GEO_ROUND+'　正答率 '+d.pct+'%</small></div>';
  w.appendChild(c);
  const b1 = el('button','btn','もう一度');
  b1.onclick = startGeoSession;
  w.appendChild(b1);
  const b2 = el('button','btn btn--gh','戻る');
  b2.style.marginTop='10px';
  b2.onclick = ()=>render('geoTokyo');
  w.appendChild(b2);
  return w;
}

/* ---------- 東京地理マスターのトップ ---------- */
function screenGeoTokyo(){
  const w = el('div');
  const back = el('button','btn btn--gh btn--sm','← ゲーム選択に戻る');
  back.style.marginBottom='10px';
  back.onclick = ()=>render('gameselect');
  w.appendChild(back);
  const hero = el('div','hero');
  hero.innerHTML = '<div class="hero__t">東京地理マスター</div><div class="hero__s">遊びたいものを選んでください</div>';
  w.appendChild(hero);
  const b1 = el('button','pick');
  b1.innerHTML = '<span class="pick__i">🧭</span><span class="pick__b"><b>23区クイズ</b>'
    + '<em>「○○区はどこ？」「隣接する区は？」を地図で答える。</em></span><span class="pick__a">›</span>';
  b1.onclick = startGeoSession;
  w.appendChild(b1);
  return w;
}
