(() => {
  'use strict';

  const SIZE = 8;
  const TYPES = 6;
  const STORAGE_KEY = 'sugarNovaProgressV1';
  const SETTINGS_KEY = 'sugarNovaSettingsV1';

  const $ = (s) => document.querySelector(s);
  const els = {
    boot: $('#bootScreen'), map: $('#mapScreen'), game: $('#gameScreen'), mapPath: $('#mapPath'),
    board: $('#board'), particleLayer: $('#particleLayer'), modalBackdrop: $('#modalBackdrop'), modal: $('#modal'),
    levelNumber: $('#levelNumber'), score: $('#scoreText'), moves: $('#movesText'), target: $('#targetText'),
    objective: $('#objectiveBanner'), totalStars: $('#totalStars'), completed: $('#completedLevels'),
    soundBtn: $('#soundBtn'), settingsBtn: $('#settingsBtn'), back: $('#backToMapBtn'), reset: $('#resetProgressBtn'),
    combo: $('#comboBadge'), meter: $('#starMeterFill'), transition: $('#transition'), transitionText: $('#transitionText'),
    toast: $('#toast'), bootText: $('#bootText'), installBtn: $('#installBtn')
  };

  const LEVELS = Array.from({length: 30}, (_, i) => {
    const n = i + 1;
    const base = 1800 + n * 620;
    const palette = n < 6 ? 4 : n < 13 ? 5 : 6;
    let objective = { type: 'score', target: base, label: `${base.toLocaleString('tr-TR')} puana ulaş` };
    if (n % 5 === 0) {
      const candy = n % TYPES;
      objective = { type: 'collect', candy, target: 18 + Math.floor(n * .7), label: `${18 + Math.floor(n * .7)} adet ${candyName(candy)} topla` };
    } else if (n % 4 === 0) {
      objective = { type: 'combo', target: 3 + Math.floor(n / 8), label: `${3 + Math.floor(n / 8)} zincir reaksiyon yap` };
    }
    return {
      id: n, moves: Math.max(14, 23 - Math.floor(n / 5)), palette,
      targetScore: base, stars: [Math.floor(base * .72), base, Math.floor(base * 1.38)], objective,
      world: n <= 10 ? 'Dreamy Trail' : n <= 20 ? 'Neon Orchard' : 'Cosmic Sundae'
    };
  });

  let progress = loadProgress();
  let settings = loadSettings();
  let board = [];
  let currentLevel = LEVELS[0];
  let score = 0, moves = 0, collected = {}, bestCascade = 0, cascadeNow = 0;
  let selected = null, busy = false, audio = null, deferredInstall = null;

  function candyName(type) {
    return ['Pembe Kalp','Mor Kristal','Mavi Damla','Altın Yıldız','Yeşil Yaprak','Kırmızı Küp'][type] || 'Şeker';
  }

  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { unlocked: 1, stars: {}, scores: {} }; }
    catch { return { unlocked: 1, stars: {}, scores: {} }; }
  }
  function saveProgress() { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); }
  function loadSettings() {
    try { return {...{sound:true,music:true,vibration:true}, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {})}; }
    catch { return {sound:true,music:true,vibration:true}; }
  }
  function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

  class AudioEngine {
    constructor(){ this.ctx = null; this.musicTimer = null; }
    ensure(){
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (settings.music && !this.musicTimer) this.startMusic();
    }
    tone(freq=440,dur=.08,type='sine',vol=.05,offset=0){
      if (!settings.sound) return;
      this.ensure();
      const o=this.ctx.createOscillator(),g=this.ctx.createGain(),t=this.ctx.currentTime+offset;
      o.type=type;o.frequency.setValueAtTime(freq,t);g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
      o.connect(g).connect(this.ctx.destination);o.start(t);o.stop(t+dur+.02);
    }
    swap(){ this.tone(270,.06,'sine',.028); }
    bad(){ this.tone(150,.12,'triangle',.04); }
    pop(combo=1){ this.tone(470+combo*45,.09,'sine',.04); this.tone(720+combo*34,.07,'sine',.025,.035); }
    win(){ [523,659,784,1046].forEach((f,i)=>this.tone(f,.25,'sine',.05,i*.09)); }
    startMusic(){
      if (!this.ctx || this.musicTimer || !settings.music) return;
      let i=0; const notes=[261.6,329.6,392,523.3,392,329.6,293.7,440];
      this.musicTimer=setInterval(()=>{ if(document.visibilityState==='visible'&&settings.music){
        const o=this.ctx.createOscillator(),g=this.ctx.createGain(); o.type='sine'; o.frequency.value=notes[i++%notes.length]/2;
        g.gain.value=.008; g.gain.exponentialRampToValueAtTime(.0001,this.ctx.currentTime+.8); o.connect(g).connect(this.ctx.destination);o.start();o.stop(this.ctx.currentTime+.82);
      }},720);
    }
    stopMusic(){ clearInterval(this.musicTimer);this.musicTimer=null; }
  }
  audio = new AudioEngine();

  function init() {
    buildMap();
    bindEvents();
    updateSoundIcon();
    registerSW();
    bootSequence();
  }

  function bootSequence(){
    const words=['Noveira.','Noveira..','Noveira...']; let i=0;
    const timer=setInterval(()=> els.bootText.textContent=words[(++i)%words.length], 360);
    setTimeout(()=>{clearInterval(timer);showScreen('map');},1900);
  }

  function showScreen(name){
    [els.boot,els.map,els.game].forEach(e=>e.classList.remove('active'));
    els[name].classList.add('active');
    if(name==='map'){ buildMap(); window.scrollTo({top:0,behavior:'smooth'}); }
  }

  async function transitionTo(fn, text='Noveira...'){
    els.transitionText.textContent=text; els.transition.classList.remove('hidden');
    await wait(430); fn(); await wait(260); els.transition.classList.add('hidden');
  }

  function buildMap(){
    els.mapPath.innerHTML='';
    LEVELS.forEach((lvl,i)=>{
      const node=document.createElement('button');
      node.className='level-node'; if(lvl.id>progress.unlocked) node.classList.add('locked'); if(progress.stars[lvl.id]) node.classList.add('completed');
      const top = 40 + i * 49.5;
      node.style.top = `${top}px`;
      const stars=progress.stars[lvl.id]||0;
      node.innerHTML=`<span class="num">${lvl.id}</span><span class="stars">${[1,2,3].map(x=>`<span class="${stars>=x?'on':''}">★</span>`).join('')}</span>${lvl.id>progress.unlocked?'<span class="lock">🔒</span>':''}`;
      node.title=`Bölüm ${lvl.id} • ${lvl.objective.label}`;
      node.addEventListener('click',()=>{ if(lvl.id<=progress.unlocked){ audio.ensure(); transitionTo(()=>startLevel(lvl),'Bölüm hazırlanıyor...'); } else toast('Önce önceki bölümü tamamla.'); });
      els.mapPath.appendChild(node);
    });
    const total=Object.values(progress.stars).reduce((a,b)=>a+b,0);
    els.totalStars.textContent=total; els.completed.textContent=Object.keys(progress.stars).length;
  }

  function startLevel(level){
    currentLevel=level; score=0;moves=level.moves;collected={};bestCascade=0;cascadeNow=0;selected=null;busy=false;
    board=createStableBoard(level.palette);
    els.levelNumber.textContent=level.id;
    $('.level-title .eyebrow').textContent=level.world.toUpperCase();
    renderBoard(true); updateHUD(); showScreen('game');
  }

  function createStableBoard(palette){
    const b=Array.from({length:SIZE},()=>Array(SIZE).fill(null));
    for(let r=0;r<SIZE;r++) for(let c=0;c<SIZE;c++){
      let t; do{t=rand(palette)}while((c>=2&&b[r][c-1]?.type===t&&b[r][c-2]?.type===t)||(r>=2&&b[r-1][c]?.type===t&&b[r-2][c]?.type===t));
      b[r][c]=piece(t);
    }
    if(!hasPossibleMove(b)) return createStableBoard(palette);
    return b;
  }
  function piece(type,special=null){return {id:crypto.randomUUID?.()||Math.random().toString(36).slice(2),type,special}}
  function rand(max){return Math.floor(Math.random()*max)}

  function renderBoard(drop=false){
    els.board.innerHTML='';
    for(let r=0;r<SIZE;r++) for(let c=0;c<SIZE;c++){
      const cell=document.createElement('div');cell.className='cell';cell.dataset.r=r;cell.dataset.c=c;
      const p=board[r][c]; if(p){
        const candy=document.createElement('button');candy.className='candy'; candy.dataset.type=p.type; candy.dataset.r=r;candy.dataset.c=c;
        if(p.special)candy.classList.add(p.special); if(drop)candy.classList.add('drop');
        candy.setAttribute('aria-label',`${candyName(p.type)} ${r+1}, ${c+1}`);
        cell.appendChild(candy);
      }
      els.board.appendChild(cell);
    }
  }

  function bindEvents(){
    let dragStart=null;
    els.board.addEventListener('pointerdown',e=>{ const c=e.target.closest('.candy'); if(!c||busy)return; audio.ensure(); dragStart={r:+c.dataset.r,c:+c.dataset.c,x:e.clientX,y:e.clientY}; c.setPointerCapture?.(e.pointerId); });
    els.board.addEventListener('pointerup',e=>{
      const c=e.target.closest('.candy'); if(!dragStart||busy){dragStart=null;return;}
      const dx=e.clientX-dragStart.x,dy=e.clientY-dragStart.y; let target=null;
      if(Math.hypot(dx,dy)>18){ target={r:dragStart.r+(Math.abs(dy)>Math.abs(dx)?Math.sign(dy):0),c:dragStart.c+(Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):0)}; }
      else if(c) target={r:+c.dataset.r,c:+c.dataset.c};
      if(target) handleSelectOrSwap(dragStart,target); dragStart=null;
    });
    els.board.addEventListener('click',e=>{ const c=e.target.closest('.candy'); if(!c||busy)return; if(!dragStart) handleTap({r:+c.dataset.r,c:+c.dataset.c}); });
    els.back.addEventListener('click',()=>transitionTo(()=>showScreen('map'),'Haritaya dönülüyor...'));
    els.soundBtn.addEventListener('click',()=>{settings.sound=!settings.sound;settings.music=settings.sound;saveSettings();if(settings.music){audio.ensure();audio.startMusic();}else audio.stopMusic();updateSoundIcon();});
    els.settingsBtn.addEventListener('click',showSettings);
    els.reset.addEventListener('click',confirmReset);
    window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;els.installBtn.classList.remove('hidden')});
    els.installBtn.addEventListener('click',async()=>{if(!deferredInstall)return;deferredInstall.prompt();await deferredInstall.userChoice;deferredInstall=null;els.installBtn.classList.add('hidden')});
  }

  function handleTap(pos){
    if(selected && isAdjacent(selected,pos)){ const from=selected;clearSelected(); attemptSwap(from,pos); return; }
    clearSelected(); selected=pos; candyEl(pos)?.classList.add('selected');
  }
  function handleSelectOrSwap(from,to){
    if(to.r<0||to.r>=SIZE||to.c<0||to.c>=SIZE)return;
    if(from.r===to.r&&from.c===to.c){handleTap(from);return;}
    if(isAdjacent(from,to)){clearSelected();attemptSwap(from,to);}
  }
  function clearSelected(){document.querySelectorAll('.candy.selected').forEach(x=>x.classList.remove('selected'));selected=null}
  function isAdjacent(a,b){return Math.abs(a.r-b.r)+Math.abs(a.c-b.c)===1}
  function candyEl(pos){return els.board.querySelector(`.candy[data-r="${pos.r}"][data-c="${pos.c}"]`)}

  async function attemptSwap(a,b){
    if(busy||moves<=0)return;busy=true;audio.swap();
    swap(board,a,b);renderBoard();await wait(120);
    let matches=findMatches(board);
    if(!matches.length && !isColorBombSwap(a,b)){
      swap(board,a,b);renderBoard(); [candyEl(a),candyEl(b)].forEach(x=>x?.classList.add('shake')); audio.bad(); await wait(250); busy=false;return;
    }
    moves--;cascadeNow=0;
    if(isColorBombSwap(a,b)) matches=colorBombMatches(a,b);
    await resolve(matches,{a,b});
    updateHUD();
    if(checkObjective()) return finishLevel(true);
    if(moves<=0) return finishLevel(false);
    if(!hasPossibleMove(board)){toast('Tahta karıştırıldı ✦');shuffleBoard();}
    busy=false;
  }

  function isColorBombSwap(a,b){return board[a.r][a.c]?.special==='color-bomb'||board[b.r][b.c]?.special==='color-bomb'}
  function colorBombMatches(a,b){
    const pa=board[a.r][a.c],pb=board[b.r][b.c]; const target=pa.special==='color-bomb'?pb.type:pa.type;
    const set=new Set(); for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++)if(board[r][c]?.type===target)set.add(`${r},${c}`);
    set.add(`${a.r},${a.c}`);set.add(`${b.r},${b.c}`);return [{cells:set,dir:'bomb'}];
  }

  async function resolve(initialMatches,swapInfo){
    let matches=initialMatches;
    while(matches.length){
      cascadeNow++;bestCascade=Math.max(bestCascade,cascadeNow);
      const cells=new Set(); matches.forEach(m=>m.cells.forEach(k=>cells.add(k)));
      expandSpecials(cells);
      const specialCreation=chooseSpecialCreation(matches,swapInfo);
      const count=cells.size; score += count * 90 * cascadeNow + Math.max(0,count-3)*60;
      if(cascadeNow>1) showCombo(cascadeNow);
      cells.forEach(k=>{const [r,c]=k.split(',').map(Number);const p=board[r][c];if(p){collected[p.type]=(collected[p.type]||0)+1; candyEl({r,c})?.classList.add('pop'); burstAt(r,c,p.type);}});
      audio.pop(cascadeNow); if(settings.vibration&&navigator.vibrate) navigator.vibrate(cascadeNow>1?18:8);
      updateHUD(); await wait(300);
      cells.forEach(k=>{const [r,c]=k.split(',').map(Number);board[r][c]=null;});
      if(specialCreation && cells.has(`${specialCreation.r},${specialCreation.c}`)) board[specialCreation.r][specialCreation.c]=piece(specialCreation.type,specialCreation.special);
      collapse();renderBoard(true);await wait(330);
      matches=findMatches(board); swapInfo=null;
    }
  }

  function findMatches(b){
    const groups=[];
    for(let r=0;r<SIZE;r++){
      let start=0; for(let c=1;c<=SIZE;c++) if(c===SIZE||!b[r][c]||!b[r][start]||b[r][c].type!==b[r][start].type){ if(c-start>=3){const s=new Set();for(let x=start;x<c;x++)s.add(`${r},${x}`);groups.push({cells:s,dir:'row',len:c-start,type:b[r][start].type});} start=c; }
    }
    for(let c=0;c<SIZE;c++){
      let start=0; for(let r=1;r<=SIZE;r++) if(r===SIZE||!b[r]?.[c]||!b[start]?.[c]||b[r][c].type!==b[start][c].type){ if(r-start>=3){const s=new Set();for(let x=start;x<r;x++)s.add(`${x},${c}`);groups.push({cells:s,dir:'col',len:r-start,type:b[start][c].type});} start=r; }
    }
    return groups;
  }

  function chooseSpecialCreation(matches,swapInfo){
    if(!swapInfo)return null;
    const candidate=[swapInfo.b,swapInfo.a].find(p=>matches.some(m=>m.cells.has(`${p.r},${p.c}`))); if(!candidate)return null;
    const crossing=matches.filter(m=>m.cells.has(`${candidate.r},${candidate.c}`));
    if(crossing.length>=2) return {...candidate,type:board[candidate.r][candidate.c].type,special:'color-bomb'};
    const m=crossing[0]; if(!m)return null;
    if(m.len>=5)return {...candidate,type:board[candidate.r][candidate.c].type,special:'color-bomb'};
    if(m.len===4)return {...candidate,type:m.type,special:m.dir==='row'?'special-row':'special-col'};
    return null;
  }

  function expandSpecials(cells){
    let changed=true;
    while(changed){changed=false; [...cells].forEach(k=>{const [r,c]=k.split(',').map(Number);const p=board[r][c]; if(!p)return;
      if(p.special==='special-row') for(let x=0;x<SIZE;x++){const q=`${r},${x}`;if(!cells.has(q)){cells.add(q);changed=true}}
      if(p.special==='special-col') for(let x=0;x<SIZE;x++){const q=`${x},${c}`;if(!cells.has(q)){cells.add(q);changed=true}}
      if(p.special==='color-bomb') for(let rr=0;rr<SIZE;rr++)for(let cc=0;cc<SIZE;cc++){const q=`${rr},${cc}`;if(Math.random()<.28&&!cells.has(q)){cells.add(q);changed=true}}
    })}
  }

  function collapse(){
    for(let c=0;c<SIZE;c++){
      const arr=[];for(let r=SIZE-1;r>=0;r--)if(board[r][c])arr.push(board[r][c]);
      for(let r=SIZE-1;r>=0;r--) board[r][c]=arr[SIZE-1-r]||piece(rand(currentLevel.palette));
    }
  }
  function swap(b,a,c){[b[a.r][a.c],b[c.r][c.c]]=[b[c.r][c.c],b[a.r][a.c]]}

  function hasPossibleMove(b){
    const dirs=[[0,1],[1,0]];
    for(let r=0;r<SIZE;r++)for(let c=0;c<SIZE;c++)for(const[dR,dC]of dirs){const rr=r+dR,cc=c+dC;if(rr>=SIZE||cc>=SIZE)continue;swap(b,{r,c},{r:rr,c:cc});const ok=findMatches(b).length>0;swap(b,{r,c},{r:rr,c:cc});if(ok)return true;}
    return false;
  }
  function shuffleBoard(){
    const all=board.flat();for(let i=all.length-1;i>0;i--){const j=rand(i+1);[all[i],all[j]]=[all[j],all[i]]}
    board=Array.from({length:SIZE},(_,r)=>all.slice(r*SIZE,(r+1)*SIZE));
    if(findMatches(board).length||!hasPossibleMove(board)) board=createStableBoard(currentLevel.palette);renderBoard(true);
  }

  function updateHUD(){
    els.score.textContent=score.toLocaleString('tr-TR');els.moves.textContent=moves;
    const obj=currentLevel.objective;
    if(obj.type==='score'){els.target.textContent=obj.target.toLocaleString('tr-TR');els.objective.innerHTML=`Hedef: <strong>${obj.label}</strong>`;}
    if(obj.type==='collect'){const got=collected[obj.candy]||0;els.target.textContent=`${got}/${obj.target}`;els.objective.innerHTML=`Hedef: <strong>${candyName(obj.candy)}</strong> ${got}/${obj.target}`;}
    if(obj.type==='combo'){els.target.textContent=`${bestCascade}/${obj.target}`;els.objective.innerHTML=`Hedef: <strong>${obj.target} zincir reaksiyon</strong> • En iyi: ${bestCascade}`;}
    els.meter.style.width=`${Math.min(100,score/currentLevel.stars[2]*100)}%`;
    document.querySelectorAll('.star-meter b').forEach((b,i)=>b.style.color=score>=currentLevel.stars[i]?'var(--gold)':'#514962');
  }
  function checkObjective(){const o=currentLevel.objective;if(o.type==='score')return score>=o.target;if(o.type==='collect')return (collected[o.candy]||0)>=o.target;if(o.type==='combo')return bestCascade>=o.target;return false}
  function starsEarned(){let s=0;currentLevel.stars.forEach(t=>{if(score>=t)s++});return Math.max(checkObjective()?1:0,s)}

  function finishLevel(win){
    busy=true;const stars=win?starsEarned():0;
    if(win){progress.stars[currentLevel.id]=Math.max(progress.stars[currentLevel.id]||0,stars);progress.scores[currentLevel.id]=Math.max(progress.scores[currentLevel.id]||0,score);progress.unlocked=Math.max(progress.unlocked,Math.min(LEVELS.length,currentLevel.id+1));saveProgress();audio.win();}
    showResult(win,stars);
  }

  function showResult(win,stars){
    const starHtml=[1,2,3].map(i=>`<span class="${stars>=i?'on':''}">★</span>`).join('');
    els.modal.innerHTML=`<h3>${win?'Harika!':'Hamle Bitti'}</h3><p>${win?`Bölüm ${currentLevel.id} tamamlandı. Skorun <strong>${score.toLocaleString('tr-TR')}</strong>.`:'Hedefe çok yaklaştın. Bir kez daha dene.'}</p><div class="modal-stars">${starHtml}</div><div class="modal-actions"><button id="modalMap" class="secondary-btn">Harita</button><button id="modalPrimary" class="primary-btn">${win&&currentLevel.id<LEVELS.length?'Sonraki Bölüm':'Tekrar Oyna'}</button></div>`;
    els.modalBackdrop.classList.remove('hidden');
    $('#modalMap').onclick=()=>{closeModal();transitionTo(()=>showScreen('map'),'Harita açılıyor...')};
    $('#modalPrimary').onclick=()=>{closeModal();const next=win&&currentLevel.id<LEVELS.length?LEVELS[currentLevel.id]:currentLevel;transitionTo(()=>startLevel(next),'Şekerler hazırlanıyor...')};
  }

  function showSettings(){
    els.modal.innerHTML=`<h3>Ayarlar</h3><p>Deneyimi istediğin gibi ayarla.</p><div class="settings-grid">
      ${settingRow('Ses Efektleri','sound',settings.sound)}${settingRow('Arka Plan Müziği','music',settings.music)}${settingRow('Titreşim','vibration',settings.vibration)}
    </div><div class="modal-actions"><button id="closeSettings" class="primary-btn">Tamam</button></div>`;
    els.modalBackdrop.classList.remove('hidden');
    els.modal.querySelectorAll('.switch').forEach(btn=>btn.onclick=()=>{const key=btn.dataset.key;settings[key]=!settings[key];btn.classList.toggle('on',settings[key]);saveSettings();if(key==='music'){settings.music? (audio.ensure(),audio.startMusic()):audio.stopMusic()}updateSoundIcon()});
    $('#closeSettings').onclick=closeModal;
  }
  function settingRow(name,key,value){return `<div class="setting-row"><span>${name}</span><button class="switch ${value?'on':''}" data-key="${key}" aria-label="${name}"></button></div>`}
  function confirmReset(){
    els.modal.innerHTML=`<h3>İlerleme sıfırlansın mı?</h3><p>Tüm yıldızlar, skorlar ve açılan bölümler silinecek.</p><div class="modal-actions"><button id="cancelReset" class="secondary-btn">Vazgeç</button><button id="doReset" class="primary-btn">Sıfırla</button></div>`;
    els.modalBackdrop.classList.remove('hidden');$('#cancelReset').onclick=closeModal;$('#doReset').onclick=()=>{progress={unlocked:1,stars:{},scores:{}};saveProgress();closeModal();buildMap();toast('İlerleme sıfırlandı.')};
  }
  function closeModal(){els.modalBackdrop.classList.add('hidden')}

  function showCombo(n){els.combo.textContent=n>=5?'NOVA!':n===4?'Delicious!':n===3?'Juicy!':`Sweet x${n}`;els.combo.classList.remove('show');void els.combo.offsetWidth;els.combo.classList.add('show')}
  function burstAt(r,c,type){
    const rect=els.board.getBoundingClientRect(),cell=rect.width/SIZE;const colors=['#ff69a8','#8875ff','#5ee5ff','#ffd36a','#65e48e','#ff665d'];
    for(let i=0;i<7;i++){const p=document.createElement('i');p.className='particle';p.style.left=`${c*cell+cell/2}px`;p.style.top=`${r*cell+cell/2}px`;p.style.color=colors[type];p.style.setProperty('--dx',`${(Math.random()-.5)*90}px`);p.style.setProperty('--dy',`${(Math.random()-.5)*90}px`);els.particleLayer.appendChild(p);setTimeout(()=>p.remove(),700)}
  }
  function updateSoundIcon(){els.soundBtn.textContent=settings.sound?'🔊':'🔇'}
  function toast(msg){els.toast.textContent=msg;els.toast.classList.add('show');setTimeout(()=>els.toast.classList.remove('show'),1800)}
  function wait(ms){return new Promise(r=>setTimeout(r,ms))}

  function registerSW(){if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}))}

  init();
})();
