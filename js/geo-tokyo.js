/* 東京地理マスター（23区クイズ・23区外クイズ・有名な地名クイズ） */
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

/* ---------- 23区外（多摩・島しょ） ----------
   データ（data/tama.js）：国土数値情報（行政区域 N03-20260101、東京都）を加工。
   mapshaper で市町村ごとに融合し、許容誤差50mで簡略化（23区と同じ）。隣接は、簡略化前の
   境界線を実際に共有している組だけを計算で求めた。
   島は面積0.15km²未満の小島・岩を省き、小笠原村は父島列島・母島列島だけを描く
   （聟島列島・硫黄島・西之島・南鳥島などは離れすぎているため省略）。
   島は多摩から遠いので、下の3つの枠に分けて描く（枠の中の縮尺は3つとも同じ）。 */
const TAMA = (()=>{
  const W = 2760, X0 = px(138.925), Y0 = py(35.915), MAIN_H = 1960;   // 上段：多摩
  const KM = 15.5, BY = Y0+MAIN_H, BH = 2030;                         // 下段：島（1km = 15.5）
  /* 枠：左端・幅・枠の中央に置く経度・上端の緯度・見出し */
  const BOX = [
    {x:0,    w:1240, lon:139.400, lat:34.915, t:'伊豆諸島の北側', m:['大島町','利島村','新島村','神津島村','三宅村','御蔵島村']},
    {x:1260, w:740,  lon:139.767, lat:33.260, t:'伊豆諸島の南側', m:['八丈町','青ヶ島村']},
    {x:2020, w:740,  lon:142.185, lat:27.300, t:'南へ約1,000km', m:['小笠原村']}];
  const boxOfIsland = {};
  BOX.forEach(b=>b.m.forEach(n=>{boxOfIsland[n]=b}));
  const proj = n=>{
    const b = boxOfIsland[n];
    if(!b) return q=>[px(q[0]), py(q[1])];
    const c = Math.cos(b.lat*Math.PI/180)*111.32*KM;
    return q=>[X0+b.x+b.w/2+(q[0]-b.lon)*c, BY+(b.lat-q[1])*111*KM];
  };
  const names = Object.keys(TAMA_PACKED), rings = {}, label = {}, box = {}, color = {};
  /* 正解＝緑・不正解＝赤と紛れないよう、緑・赤を除いた色。隣り合う市町村は別の色にする */
  const PAL = ['#5B9BD5','#D4A017','#8064A2','#4BACC6','#E08A3C'];
  names.forEach((n,i)=>{
    const f = proj(n);
    rings[n] = TAMA_PACKED[n].map(s=>decPath(s).map(f));
    label[n] = f(TAMA_LABEL[n]);
    const xs = [].concat(...rings[n].map(r=>r.map(p=>p[0]))), ys = [].concat(...rings[n].map(r=>r.map(p=>p[1])));
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    box[n] = {cx:(x0+x1)/2, cy:(y0+y1)/2, w:x1-x0, h:y1-y0};
    const used = (TAMA_ADJ[n]||[]).map(m=>color[m]);
    color[n] = PAL.map((c,k)=>PAL[(i+k)%PAL.length]).find(c=>used.indexOf(c)<0) || PAL[i%PAL.length];
  });
  return {W:W, X0:X0, Y0:Y0, MAIN_H:MAIN_H, BY:BY, BH:BH, BOX:BOX, names:names, rings:rings, label:label,
    box:box, color:color, proj:proj, isIsland:n=>!!boxOfIsland[n], view:[X0, Y0, W, MAIN_H+BH+20]};
})();

/* 地図のセット。クイズ・確認用の地図・解説は、どのセットでも同じ処理を使う。
   names：出題する名前／adjNames：隣接の問題に使う名前／full：画面に出す名前／near：隣と紛らわしい組か */
const GEO_SETS = {
  ku:{title:'23区クイズ', unit:'区', names:WARD_NAMES, adjNames:WARD_NAMES, adj:WARD_ADJ,
    full:n=>n+'区', near:()=>false, adjNote:()=>'', view:FULL},
  tama:{title:'23区外クイズ', unit:'市町村', names:TAMA.names, adjNames:TAMA.names.filter(n=>!TAMA.isIsland(n)), adj:TAMA_ADJ,
    full:n=>n, near:(a,b)=>TAMA_NEAR.some(p=>p.indexOf(a)>=0 && p.indexOf(b)>=0),
    adjNote:n=>TAMA_KU[n] ? '（23区では'+TAMA_KU[n].join('、')+'とも接しています）' : '', view:TAMA.view}
};
/* 有名な地名クイズ（地図・区市町村名は、上の2つのセットと同じものを使う） */
GEO_SETS.placeKu = Object.assign({}, GEO_SETS.ku, {title:'有名な地名クイズ（23区）', places:PLACES_KU});
GEO_SETS.placeTama = Object.assign({}, GEO_SETS.tama, {title:'有名な地名クイズ（23区外）', places:PLACES_TAMA});
const geoSet = ()=>GEO_SETS[state.geo.set];
const buildGeoMap = o=>geoSet().view===TAMA.view ? buildTamaMap(o) : buildWardMap(o);

/* 有名な地名クイズの解説の地図に重ねる、地名の印と答えの区市町村名。
   区市町村名は、印やほかの名前と重ならない場所を順に探して置く（小さい区市町村は、形を隠さないよう外側に） */
function placeLayout(o, view, boxOf, full){
  const U = view[2]/340, p = o.place, right = view[0]+view[2];
  const isle = TAMA_PACKED[p[2][0]] && TAMA.isIsland(p[2][0]);
  const at = isle ? TAMA.proj(p[2][0])([p[3],p[4]]) : [px(p[3]), py(p[4])];
  const rect = (x,y,n,s)=>[x-n*s*.54, y-s*.6, x+n*s*.54, y+s*.6];
  const cross = (a,b)=>a[0]<b[2] && b[0]<a[2] && a[1]<b[3] && b[1]<a[3];
  const items = [], rects = [[at[0]-6*U, at[1]-18*U, at[0]+6*U, at[1]+U]];
  const add = (s,x,y,size,color)=>{ items.push({s,x,y,size,color}); rects.push(rect(x,y,s.length,size)); };
  const S = 12*U, half = p[0].length*S*.54;
  const x = at[0]+9*U+half*2 < right-3*U ? at[0]+9*U+half : at[0]-9*U-half;
  add(p[0], x, at[1]-11*U, S, '#FFE27A');
  const boxRect = b=>[b.cx-b.w/2, b.cy-b.h/2, b.cx+b.w/2, b.cy+b.h/2], lines = [];
  o.marks.forEach(m=>{
    const b = boxOf(m.key), own = boxRect(b), s = full(m.key), h = 11*U, w = s.length*h*.54;
    const roomy = b.w > w*2.2 && b.h > h*2.2;        // 名前が中に収まる大きさか
    const others = o.marks.filter(k=>k.key!==m.key).map(k=>boxRect(boxOf(k.key)));
    let best = null;
    for(let dx=-90; dx<=90; dx+=6) for(let dy=-90; dy<=90; dy+=6){
      const x = b.cx+dx*U, y = b.cy+dy*U, r = rect(x,y,s.length,h);
      if(r[0]<view[0]+2*U || r[2]>right-2*U || r[1]<view[1]+2*U || r[3]>view[1]+view[3]-2*U || rects.some(t=>cross(r,t))) continue;
      const cost = Math.hypot(dx,dy) + (others.some(t=>cross(r,t)) ? 45 : 0) + (!roomy && cross(r,own) ? 30 : 0);
      if(!best || cost<best.cost) best = {x,y,r,cost};
    }
    best = best || {x:b.cx, y:b.cy, r:rect(b.cx,b.cy,s.length,h)};
    /* 名前を形の外に置いたときは、形と線で結ぶ */
    if(best.x<own[0] || best.x>own[2] || best.y<own[1] || best.y>own[3])
      lines.push([Math.max(best.r[0],Math.min(best.r[2],b.cx)), Math.max(best.r[1],Math.min(best.r[3],b.cy)), b.cx, b.cy]);
    add(s, best.x, best.y, h, '#fff');
  });
  return {
    items:items, rects:rects, at:at,
    hits:(x,y,n,size)=>rects.some(t=>cross(rect(x,y,n,size),t)),
    draw:svg=>{
      const [X,Y] = at, f = v=>v.toFixed(1);
      lines.forEach(l=>{
        svg.appendChild(sv('line',{x1:f(l[0]),y1:f(l[1]),x2:f(l[2]),y2:f(l[3]),stroke:'#fff','stroke-width':f(1.1*U)}));
        svg.appendChild(sv('circle',{cx:f(l[2]),cy:f(l[3]),r:f(2*U),fill:'#fff'}));
      });
      svg.appendChild(sv('path',{class:'geo-pin', d:'M'+f(X)+' '+f(Y)+'C'+f(X-2*U)+' '+f(Y-5*U)+' '+f(X-5.5*U)+' '+f(Y-7*U)+' '+f(X-5.5*U)+' '+f(Y-11*U)
        +'A'+f(5.5*U)+' '+f(5.5*U)+' 0 1 1 '+f(X+5.5*U)+' '+f(Y-11*U)+'C'+f(X+5.5*U)+' '+f(Y-7*U)+' '+f(X+2*U)+' '+f(Y-5*U)+' '+f(X)+' '+f(Y)+'Z',
        fill:'#FFD23F', stroke:'#0B1319', 'stroke-width':f(1.2*U)}));
      svg.appendChild(sv('circle',{cx:f(X), cy:f(Y-11*U), r:f(2*U), fill:'#0B1319'}));
      items.forEach(i=>{
        const t = tx(i.x, i.y+i.size*.36, 'geo-wardname', i.s);
        t.setAttribute('font-size', f(i.size)+'px');
        t.style.strokeWidth = f(3*U)+'px'; t.style.fill = i.color;
        svg.appendChild(t);
      });
    }
  };
}


/* タップしたときの動き（23区・23区外で共通）。
   地図には2つの役割があり、厳密に分ける：
   - mode:'browse'（既定）… タップすると名前が出るだけ。採点には一切関わらない「閲覧用」の地図。
   - mode:'answer'         … 名前は出さず、タップした場所がそのまま解答になる。「解答用」の地図。
   どちらも render() は一切呼ばない（呼ぶと画面がスクロール位置ごと再構築され、
   タップのたびに画面が動いたり、答えた直後の表示が消えたりする原因になるため）。 */
function bindGeoTap(svg, o, drawLabel){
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

/* 23区の地図 */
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
  /* 有名な地名クイズの解説：地名の印と答えの区名を大きく出し、それに重なる小さい区名は出さない */
  const pin = o.place && placeLayout(o, view, wardBounds, n=>n+'区');
  for(const k in WARDS){
    const bare = k.replace(/区$/,'');
    if(o.mode==='browse' && o.revealed && o.revealed.has(bare)) drawLabel(bare);
    if(o.mode==='reveal'){ // 解説用：全区名を最初から表示
      if(pin){ const b = wardBounds(bare); if(markOf(bare) || pin.hits(b.cx, b.cy, bare.length+1, wardFontSize(bare))) continue; }
      drawLabel(bare);
    }
  }
  if(pin) pin.draw(svg);
  wrap.appendChild(svg);
  if(o.interactive) bindGeoTap(svg, o, drawLabel);
  return {wrap:wrap, svg:svg, showLabel:drawLabel};
}

/* 23区外の地図（使い方・返り値は buildWardMap と同じ）。
   mode:'reveal'（解説用）は、答えの名前を大きく、ほかを小さく出す */
function buildTamaMap(o){
  o = Object.assign({revealed:null,interactive:true,onTap:null,marks:[],mode:'browse'}, o||{});
  const T = TAMA, view = T.view, U = T.W/340;   // U：スマホの幅（約340px）で見たときの 1px
  const wrap = el('div','map-wrap geo-map');
  const svg = sv('svg',{viewBox:view.map(v=>v.toFixed(1)).join(' '),preserveAspectRatio:'xMidYMid meet'});
  const pts = r=>r.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' ');
  const text = (x,y,cls,s,size,an)=>{
    const t = tx(x,y,cls,s,an);
    t.style.fontSize = (size*U).toFixed(1)+'px';
    svg.appendChild(t); return t;
  };
  /* 位置の目安：まわりの県と23区（タップできない） */
  for(const k in WARDS) WARDS[k].forEach(r=>svg.appendChild(sv('polygon',{points:enc(r),fill:'#22323E',stroke:'none'})));
  text(px(139.40),py(35.850),'lbl--pref','埼玉県',9);
  text(px(139.30),py(35.540),'lbl--pref','神奈川県',9);
  text(px(138.995),py(35.660),'lbl--pref','山梨県',9);
  /* 島の枠 */
  svg.appendChild(sv('rect',{x:view[0],y:T.BY,width:view[2],height:view[1]+view[3]-T.BY,fill:'var(--land)'}));
  T.BOX.forEach(b=>{
    svg.appendChild(sv('rect',{x:T.X0+b.x+10,y:T.BY,width:b.w-20,height:T.BH,rx:24,fill:'var(--sea)',
      stroke:'var(--wardline)','stroke-width':0.8*U}));
    text(T.X0+b.x+b.w/2,T.BY+13*U,'geo-boxname',b.t,b.w>1000?9:8);
  });
  const markOf = k=>o.marks.find(m=>m.key===k);
  T.names.forEach(n=>{
    const mk = markOf(n), b = T.box[n];
    const tap = e=>{ if(o.interactive){ e.style.cursor='pointer'; e.setAttribute('data-ward',n); } svg.appendChild(e); };
    /* 島は小さくて押しにくいので、まわりの円も押せるようにする */
    if(T.isIsland(n)) tap(sv('ellipse',{cx:b.cx.toFixed(1),cy:b.cy.toFixed(1),rx:Math.max(12*U,b.w/2+5*U).toFixed(1),ry:Math.max(12*U,b.h/2+4*U).toFixed(1),
      fill:mk?(mk.kind==='right'?'rgba(79,168,90,.45)':'rgba(213,85,90,.45)'):'rgba(255,255,255,.07)',
      stroke:'rgba(255,255,255,.28)','stroke-width':0.6*U,'stroke-dasharray':(2*U)+' '+(2*U)}));
    T.rings[n].forEach(r=>tap(sv('polygon',{points:pts(r),
      fill:mk?(mk.kind==='right'?'#4FA85A':'#D5555A'):T.color[n],
      stroke:mk?'var(--yamanote)':'var(--wardline)','stroke-width':(mk?1.2:.5)*U,'stroke-linejoin':'round'})));
  });
  const drawn = {};
  /* 名前の中心の位置。島は島のすぐ下（父島・母島に分かれる小笠原村は、そのあいだ）に置いて、島を隠さない。
     解説の答えが小さい市町村のときは、名前で隠れないよう上か下にずらす */
  function labelPos(n, size, k){
    const b = T.box[n], h = size*k, mk = markOf(n);
    if(T.isIsland(n)) return b.h>400 ? [b.cx, b.cy] : [b.cx, b.cy+b.h/2+h*.8];
    if(o.mode==='reveal' && mk && b.w < n.length*h*1.6){
      const up = !o.marks.some(m=>m.key!==n && T.box[m.key].cy < b.cy);
      return [Math.min(b.cx, view[0]+view[2]-n.length*h*.55), up ? b.cy-b.h/2-h*.7 : b.cy+b.h/2+h*.7];
    }
    return T.label[n];
  }
  function label(n, size, sw, k){
    drawn[n] = true;
    const p = labelPos(n, size, k), t = tx(p[0], p[1]+size*k*.36, 'geo-wardname', n);
    t.setAttribute('font-size', (size*k).toFixed(1)+'px');
    t.style.strokeWidth = (sw*k).toFixed(1)+'px';
    svg.appendChild(t);
  }
  function drawLabel(n){
    if(drawn[n]) return;
    const cw = svg.clientWidth;      // まだ画面に出ていないときは描かない（buildWardMap と同じ）
    if(cw) label(n, 13, 3, view[2]/cw);
  }
  if(o.mode==='reveal'){
    /* 答えの名前と重なるほかの名前は出さない */
    const size = n=>markOf(n) ? 12 : (T.isIsland(n) ? 8 : Math.max(5.5, Math.min(8, T.box[n].w/U/n.length*.8)));
    const area = n=>{const p = labelPos(n, size(n), U), s = size(n)*U; return [p[0]-n.length*s/2, p[1]-s*.6, p[0]+n.length*s/2, p[1]+s*.6]};
    const pin = o.place && placeLayout(o, view, n=>T.box[n], n=>n);
    const big = pin ? [] : T.names.filter(markOf), hit = (a,b)=>a[0]<b[2] && b[0]<a[2] && a[1]<b[3] && b[1]<a[3];
    T.names.filter(n=>!markOf(n) && !big.some(m=>hit(area(n),area(m)))
      && !(pin && pin.hits(...labelPos(n, size(n), U), n.length, size(n)*U))).forEach(n=>label(n, size(n), 1.8, U));
    big.forEach(n=>label(n, 12, 3, U));
    if(pin) pin.draw(svg);
  }
  wrap.appendChild(svg);
  if(o.interactive) bindGeoTap(svg, o, drawLabel);
  return {wrap:wrap, svg:svg, showLabel:drawLabel};
}

/* ---------- クイズ本体 ---------- */
const GEO_ROUND = 10;
function genGeoQ(){
  const S = geoSet();
  if(S.places){
    /* 有名な地名：1回の中では同じ地名を出さない */
    const p = state.geo.deck.pop();
    return {t:'place', place:p, target:p[2][0], answers:p[2], text: p[0]+'はどの'+S.unit+'？　地図から選んでください。'};
  }
  const kind = pick(['where','adj']);
  if(kind==='where'){
    const target = pick(S.names);
    return {t:'where', target:target, text: S.full(target)+'はどこ？　地図から選んでください。'};
  }
  const target = pick(S.adjNames);
  const adj = S.adj[target]||[];
  if(!adj.length) return genGeoQ();
  const answer = pick(adj);
  const notAdj = shuffle(S.adjNames.filter(w=>w!==target && adj.indexOf(w)<0 && !S.near(target,w))).slice(0,3);
  if(notAdj.length<3) return genGeoQ();
  return {t:'adj', target:target, answer:answer,
    options:shuffle([answer].concat(notAdj)),
    text: S.full(target)+'に隣接するのは？'};
}
/* set：'ku'（23区）か 'tama'（23区外） */
function startGeoSession(set){
  state.geo = {set:set||'ku', i:0, res:[], q:null, ans:false, revealed:new Set()};
  const P = geoSet().places;
  if(P) state.geo.deck = shuffle(P);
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
  const G = state.geo, S = geoSet();
  const ov = el('div');
  ov.style.cssText = 'position:fixed;inset:0;z-index:100;background:rgba(10,18,24,.55);'
    + 'display:flex;align-items:center;justify-content:center;padding:12px';
  const box = el('div','card');
  box.style.cssText = 'max-width:560px;width:100%;max-height:100%;overflow:auto;margin:0;animation:none';
  box.appendChild(el('div','eyebrow','確認用の地図'));
  const map = buildGeoMap({revealed:G.revealed, interactive:true, mode:'browse'});
  /* 横長・背の低い画面でも「閉じる」まで一度に収まるよう、地図の幅を画面の高さで抑える */
  map.wrap.style.maxWidth = 'max(260px, calc((100vh - 210px) / '+(S.view[3]/S.view[2]).toFixed(3)+'))';
  box.appendChild(map.wrap);
  box.appendChild(cap(S.unit+'をタップすると名前が表示されます（次の問題で再び隠れます）／この地図は確認用で、解答には使いません'));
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
  const G = state.geo, q = G.q, S = geoSet(), w = el('div');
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

  if(q.t==='where' || q.t==='place'){
    /* 解答は別の地図で行う：こちらは名前を出さない */
    w.appendChild(el('p','hint','下の地図をタップして解答してください。'));
    const answerMap = buildGeoMap({interactive:true, mode:'answer', onTap:(wardName)=>{
      if(G.ans) return;
      gradeGeo((q.answers||[q.target]).indexOf(wardName)>=0, {picked:wardName});
    }});
    w.appendChild(answerMap.wrap);
  }
  if(q.t==='adj'){
    q.options.forEach((o,n)=>{
      const b = el('button','opt');
      b.innerHTML = '<span class="opt__k">'+(n+1)+'</span>'+S.full(o);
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
  const G = state.geo, q = G.q, S = geoSet();
  const card = el('div','card');
  card.appendChild(el('div','verdict '+(ok?'ok':'ng'), ok?'正解':'不正解'));
  const body = el('div','explain');
  const marks = [];
  if(q.t==='where'){
    marks.push({key:q.target, kind:'right'});
    if(ex.picked && ex.picked!==q.target) marks.push({key:ex.picked, kind:'wrong'});
    body.innerHTML = '<b>'+S.full(q.target)+'</b>の位置はここです。'
      + (ex.picked && ex.picked!==q.target ? 'タップしたのは <b>'+S.full(ex.picked)+'</b> でした。' : '');
  } else if(q.t==='place'){
    const p = q.place, names = q.answers.map(n=>'<b>'+S.full(n)+'</b>').join('・');
    q.answers.forEach(n=>marks.push({key:n, kind:'right'}));
    if(!ok) marks.push({key:ex.picked, kind:'wrong'});
    body.innerHTML = '<b>'+p[0]+'</b>（'+p[1]+'）は、'+names+(q.answers.length>1 ? 'にまたがっています（どれを押しても正解）。' : 'にあります。')
      + (ok ? '' : 'タップしたのは <b>'+S.full(ex.picked)+'</b> でした。') + '<br>' + p[5];
  } else {
    marks.push({key:q.target, kind:'right'}); marks.push({key:q.answer, kind:'right'});
    body.innerHTML = '<b>'+S.full(q.target)+'</b>に隣接するのは '
      + (S.adj[q.target]||[]).map(S.full).join('、') + ' です。' + S.adjNote(q.target);
  }
  card.appendChild(body);
  const mb = el('div'); mb.style.marginTop='14px';
  mb.appendChild(el('div','eyebrow','位置を確認'));
  mb.appendChild(buildGeoMap({mode:'reveal', interactive:false, marks:marks, place:q.place}).wrap);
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
  const set = state.geo.set, w = el('div'), c = el('div','card');
  c.appendChild(el('div','eyebrow','東京地理マスター — '+GEO_SETS[set].title));
  c.innerHTML += '<div class="score">'+d.ok+'<small> / '+GEO_ROUND+'　正答率 '+d.pct+'%</small></div>';
  w.appendChild(c);
  const b1 = el('button','btn','もう一度');
  b1.onclick = ()=>startGeoSession(set);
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
  b1.onclick = ()=>startGeoSession('ku');
  w.appendChild(b1);
  const b2 = el('button','pick');
  b2.innerHTML = '<span class="pick__i">⛰️</span><span class="pick__b"><b>23区外クイズ</b>'
    + '<em>多摩の30市町村と、伊豆・小笠原の島の9町村を地図で答える。</em></span><span class="pick__a">›</span>';
  b2.onclick = ()=>startGeoSession('tama');
  w.appendChild(b2);
  const b3 = el('button','pick');
  b3.innerHTML = '<span class="pick__i">📍</span><span class="pick__b"><b>有名な地名クイズ（23区）</b>'
    + '<em>「田園調布はどの区？」など、区の名前になっていない有名な地名を地図で答える。</em></span><span class="pick__a">›</span>';
  b3.onclick = ()=>startGeoSession('placeKu');
  w.appendChild(b3);
  const b4 = el('button','pick');
  b4.innerHTML = '<span class="pick__i">🏞️</span><span class="pick__b"><b>有名な地名クイズ（23区外）</b>'
    + '<em>「吉祥寺はどの市町村？」など、多摩と島の有名な地名を地図で答える。</em></span><span class="pick__a">›</span>';
  b4.onclick = ()=>startGeoSession('placeTama');
  w.appendChild(b4);
  w.appendChild(cap('地名の位置は目安です（国土数値情報の駅の位置と、国土地理院の住所検索をもとに作成）'));
  return w;
}
