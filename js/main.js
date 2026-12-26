/* 起動：ゲーム選択画面と画面の一覧（SCREENS）。全ゲームのファイルを読み込んだあとで読み込む */
/* ===== ゲーム選択（最初の画面） ===== */
function screenGameSelect(){
  const w=el('div');
  const hero=el('div','hero');
  hero.innerHTML='<div class="hero__t">地理マスター</div><div class="hero__s">遊びたいゲームを選んでください</div>';
  w.appendChild(hero);
  const b1=el('button','pick');
  b1.innerHTML='<span class="pick__i">🚃</span><span class="pick__b"><b>東京路線マスター</b>'
    +'<em>23区の鉄道路線・駅を、クイズと学習モードで覚える。</em></span><span class="pick__a">›</span>';
  b1.onclick=enterRailMaster;
  w.appendChild(b1);
  const b2=el('button','pick');
  b2.innerHTML='<span class="pick__i">🗼</span><span class="pick__b"><b>東京地理マスター</b>'
    +'<em>23区と多摩・島の市町村、有名な地名の場所を、地図クイズで覚える。</em></span><span class="pick__a">›</span>';
  b2.onclick=()=>render('geoTokyo');
  w.appendChild(b2);
  const b3=el('button','pick');
  b3.innerHTML='<span class="pick__i">🗾</span><span class="pick__b"><b>全国地理マスター</b>'
    +'<em>47都道府県と旧国名の場所を、地図クイズで覚える。</em></span><span class="pick__a">›</span>';
  b3.onclick=()=>render('geoNational');
  w.appendChild(b3);
  return w;
}
/* 東京路線マスターに入る（既存の自動ログイン判定はここで行う） */
async function enterRailMaster(){
  let last='';
  try{const r=await STORE.get(SKEY);last=r&&r.value?r.value:''}catch(e){}
  if(last){const a=await getAccounts();
    if(a[last]){state.user=last;state.isAdmin=isAdminCred(last,a[last].pw);
      state.admin=false;applyAccount(a[last]);render('home');return}}
  render('login');
}
const SCREENS={login:()=>screenLogin(),home:screenHome,study:screenStudy,quiz:screenQuiz,
 result:()=>screenResult(vd),learn:screenLearn,line:()=>screenLine(vd),memo:()=>screenMemo(vd),
 check:screenCheck,checkdone:()=>screenCheckDone(vd),
 admin:screenAdmin,revdone:()=>screenRevDone(vd),
 quizsetup:screenQuizSetup,stats:screenStats,mix:screenMix,
 gameselect:screenGameSelect,geoNational:screenGeoNational,geoTokyo:screenGeoTokyo,
 geoQuiz:screenGeoQuiz,geoResult:()=>screenGeoResult(vd),
 geoPrefQuiz:screenGeoPrefQuiz,geoPrefResult:()=>screenGeoPrefResult(vd),
 geoKuniQuiz:screenGeoKuniQuiz,geoKuniResult:()=>screenGeoKuniResult(vd)};
const OUTER_VIEWS={gameselect:1,geoNational:1,geoTokyo:1,geoQuiz:1,geoResult:1,
 geoPrefQuiz:1,geoPrefResult:1,geoKuniQuiz:1,geoKuniResult:1};
document.getElementById('signRow').addEventListener('click',async()=>{
  if(!await leaveOk())return;
  stopTimer();state.session=null;state.check=null;state.review=null;
  render('gameselect');
});

(async()=>{
  render('gameselect');
})();

