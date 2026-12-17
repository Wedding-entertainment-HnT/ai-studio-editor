/* AI Studio Editor — Fase 5. Muat SETELAH fase4.js. Created by Hizul Wahyudin */
(() => {
const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2,8);

/* ===== 1. Banyak voice-over + timeline + Undo ===== */
S.vos = [];
// setiap rekaman dari fase4 (S.vo = ...) ditambahkan ke daftar
Object.defineProperty(S, 'vo', {get:() => null, set:v => { if(v){ pushHistory(); S.vos.push({...v, id:newKey()}); } }});
const players = new Map();
const copyVos = a => (a||[]).map(v => ({...v}));
const _snap = snap, _restore = restore, _sync = syncMedia, _pause = pause, _tl = drawTimeline, _audio = pAudio;
snap = () => ({..._snap(), vos:copyVos(S.vos)});
restore = s => { players.forEach(p => p.pause()); S.vos = copyVos(s.vos); _restore(s); };
pause = () => { players.forEach(p => p.pause()); _pause(); };
syncMedia = () => {
  _sync(); if(scanning) return;
  let duck = false;
  players.forEach((p,id) => { if(!S.vos.some(v => v.id===id)) p.pause(); });
  S.vos.forEach(v => {
    let p = players.get(v.id); if(!p){ p = new Audio(v.url); players.set(v.id,p); }
    route(p); setGain(p, v.vol/100);
    const t = S.T - v.start;
    if(!S.playing || t<0 || t>=v.dur) return p.pause();
    if(p.paused || Math.abs(p.currentTime-t)>0.3){ p.currentTime = t; p.play().catch(()=>{}); }
    duck = duck || v.duck;
  });
  if(duck && S.music){ if(musicEl._gain) musicEl._gain.gain.value *= 0.3; else musicEl.volume *= 0.3; }
};
drawTimeline = () => {
  _tl(); const cv = $('#tl'), W = cv.clientWidth, tot = total(); if(!W || !tot) return;
  const x = cv.getContext('2d');
  x.fillStyle = '#ec4899';
  S.vos.forEach(v => x.fillRect(v.start/tot*W, 75, Math.max(3, Math.min(v.dur,tot-v.start)/tot*W), 8));
  x.fillStyle = '#fff'; x.fillRect(S.T/tot*W-1, 0, 2, 84);
};
window.voSet = (i,k,v) => { S.vos[i][k] = v; };
window.voDel = i => { pushHistory(); S.vos.splice(i,1); renderPanel(); syncMedia(); };
pAudio = () => _audio() + `<h3>Daftar Voice-over (${S.vos.length})</h3>` + S.vos.map((v,i) => `<div class="card"><b>🎙 Rekaman ${i+1} (${v.dur.toFixed(1)}s)</b>
  ${rng('Mulai','vs'+i,0,total().toFixed(1),0.1,v.start,`voSet(${i},'start',+this.value);setLbl('vs${i}',fmt(+this.value))`,fmt)}
  ${rng('Volume','vv'+i,0,200,1,v.vol,`voSet(${i},'vol',+this.value);setLbl('vv${i}',this.value)`)}
  <label><input type="checkbox" ${v.duck?'checked':''} onchange="pushHistory();voSet(${i},'duck',this.checked)"> Kecilkan musik</label>
  <button onclick="voDel(${i})">Hapus</button></div>`).join('');

/* ===== 2. Simpan otomatis (IndexedDB) ===== */
const dbp = new Promise((res,rej) => { const r = indexedDB.open('aistudio',1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const db = async (mode, fn) => { const d = await dbp; return new Promise((res,rej) => { const tx = d.transaction('kv',mode), q = fn(tx.objectStore('kv')); tx.oncomplete = () => res(q.result); tx.onerror = tx.onabort = () => rej(tx.error); }); };
const urlKeys = new Map();
const urlKey = u => urlKeys.get(u) || (urlKeys.set(u,newKey()), urlKeys.get(u));
let lastSig = '', saving = false, canSave = false;
async function autoSave(){
  if(!canSave || saving || S.playing || scanning || (!S.src && !S.clips.length)) return;
  const media = new Map();
  const canvas = c => { c._k = c._k || newKey(); media.set(c._k, () => new Promise(r => c.toBlob(r))); return c._k; };
  const file = u => { const k = urlKey(u); media.set(k, () => fetch(u).then(r => r.blob())); return k; };
  const data = {mode:S.mode, ed:S.ed, vos:S.vos, origVol:S.origVol,
    photo: S.src ? canvas(S.src) : null,
    music: S.music ? {...S.music, k:file(S.music.url)} : null,
    clips: S.clips.map(c => { const {el,poster,url,...m} = c; return {...m, k: isVid(c) ? file(url) : canvas(el)}; })};
  const sig = JSON.stringify(data); if(sig===lastSig) return;
  saving = true;
  try{
    const have = await db('readonly', s => s.getAllKeys());
    for(const [k,get] of media) if(!have.includes(k)){ const b = await get(); await db('readwrite', s => s.put(b,k)); }
    await db('readwrite', s => s.put(JSON.parse(sig),'project'));
    for(const k of have) if(k!=='project' && !media.has(k)) await db('readwrite', s => s.delete(k));
    lastSig = sig;
  }catch(e){ console.warn(e); toast('Simpan otomatis gagal (penyimpanan penuh?)'); canSave = false; }
  saving = false;
}
async function recover(){
  const d = await db('readonly', s => s.get('project'));
  if(!d || !confirm('Lanjutkan proyek terakhir?')) return;
  busy(true,'Memulihkan proyek...');
  try{
    const get = k => db('readonly', s => s.get(k)), urls = {};
    const url = async k => { if(!urls[k]){ urls[k] = URL.createObjectURL(await get(k)); urlKeys.set(urls[k],k); } return urls[k]; };
    const image = async k => { const c = await loadImageCanvas(await get(k)); c._k = k; return c; };
    const clips = [];
    for(const {k,...m} of d.clips){
      const c = {...m, id:uid()};
      if(c.type==='video'){ c.url = await url(k); c.el = await newVideo(c.url); await seekEl(c.el, Math.min(0.5,c.srcDur/2)); c.poster = makePoster(c.el,c.w,c.h); }
      else { c.el = await image(k); c.poster = makePoster(c.el,c.w,c.h); }
      clips.push(c);
    }
    const music = d.music ? {...d.music, url:await url(d.music.k)} : null;
    const src = d.photo ? await image(d.photo) : null;
    Object.assign(S, {ed:d.ed, vos:d.vos, origVol:d.origVol, clips, music, src, selClip:clips.length?0:-1, T:0});
    setMode(d.mode); syncMedia(); toast('Proyek dipulihkan');
  }catch(e){ console.error(e); toast('Gagal memulihkan proyek'); }
  busy(false);
}
recover().catch(console.warn).finally(() => { canSave = true; setInterval(autoSave, 5000); });

/* ===== 3. Kualitas export ===== */
const Q = {res:0, fps:30, mbps:10};
try{ Object.assign(Q, JSON.parse(localStorage.getItem('expQ'))); }catch(e){}

window.setQ = (k,v) => {
  Q[k] = +v;
  try{ localStorage.setItem('expQ', JSON.stringify(Q)); }catch(e){}
  render();
  renderPanel();
};

window.getVideoExportTargetFps = () => Q.fps;

const _size = projSize, _cap = stage.captureStream && stage.captureStream.bind(stage);
projSize = () => {
  const p = _size();
  if(!p || !Q.res) return p;
  const k = Q.res/Math.min(p.W,p.H);
  return {W:Math.round(p.W*k/2)*2, H:Math.round(p.H*k/2)*2};
};

if(_cap) stage.captureStream = () => _cap(Q.fps);
if(window.MediaRecorder) window.MediaRecorder = class extends MediaRecorder {
  constructor(s,o={}){
    super(s, s.getVideoTracks().length ? {...o, videoBitsPerSecond:Q.mbps*1e6} : o);
  }
};

const pick = (label,k,opts) => `<div class="row"><label>${label}</label><select class="inp" onchange="setQ('${k}',this.value)">${opts.map(([v,t]) => `<option value="${v}" ${Q[k]===v?'selected':''}>${t}</option>`).join('')}</select></div>`;

const _proj = pProject;
pProject = () => {
  if(S.mode !== 'video') return _proj();

  const p = S.clips.length ? projSize() : null;
  const size = p ? `${p.W} × ${p.H}` : 'Tambahkan klip dulu';
  const canRecord = window.MediaRecorder && typeof stage.captureStream === 'function';
  const candidate = canRecord
    ? (videoExportFormat(videoExportMimeCandidate())?.label || 'Otomatis (pilihan browser)')
    : 'Tidak didukung browser ini';

  return `<h3>Kualitas Export</h3><div class="card">
    ${pick('Resolusi','res',[[0,'Otomatis'],[480,'480p'],[720,'720p'],[1080,'1080p']])}
    ${pick('Target FPS','fps',[[24,'24'],[30,'30'],[60,'60']])}
    ${pick('Bitrate','mbps',[[5,'Hemat (5 Mbps)'],[10,'Standar (10 Mbps)'],[20,'Tinggi (20 Mbps)'],[30,'Detail tinggi (30 Mbps)']])}
    <div><b>Resolusi ekspor:</b> ${size}</div>
    <div><b>Format kandidat:</b> ${candidate}</div>
    <small>FPS adalah target. Format hasil ditampilkan setelah rekaman selesai.</small>
  </div>` + _proj();
};

/* ===== 4. Gaya subtitle & animasi teks ===== */
const STYLES = {none:'Polos', box:'Kotak gelap', highlight:'Stabilo kuning', outline:'Garis tepi', neon:'Neon'};
Object.assign(TEXT_ANIM, {type:'Mesin ketik', bounce:'Pantul', zoom:'Zoom masuk', slide:'Geser dari kiri'});
let curT = 0;
const _video = drawVideoFrame;
drawVideoFrame = (c,cx,o={}) => { curT = o.T ?? S.T; return _video(c,cx,o); };
drawText = (cx,t,W,H,o={}) => {
  let a = o.a ?? 1, s = o.s || 1, dx = 0, dy = o.dy || 0, text = t.text;
  if(S.mode==='video' && t.t0!=null){
    const p = Math.max(0, curT-t.t0), k = clamp(p/0.5,0,1);
    if(t.anim==='type') text = Array.from(text).slice(0, Math.ceil(p*18)).join('');
    else if(t.anim==='bounce') dy -= Math.abs(Math.sin(k*Math.PI*2))*(1-k)*H*0.08;
    else if(t.anim==='zoom'){ s *= 2-ease(k); a *= k; }
    else if(t.anim==='slide') dx = -(1-ease(k))*W;
  }
  const fs = t.size/100*H*s, x = t.x/100*W+dx, y = t.y/100*H+dy, st = t.style || 'none';
  cx.save(); cx.globalAlpha = a;
  cx.font = `${t.bold?'700':'400'} ${fs}px "${t.font}"`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  if(st==='box' || st==='highlight'){
    const w = cx.measureText(t.text).width + fs*0.7;
    cx.fillStyle = st==='box' ? 'rgba(0,0,0,.65)' : '#ffe14d'; cx.fillRect(x-w/2, y-fs*0.7, w, fs*1.4);
  }
  if(st==='outline'){ cx.lineWidth = fs*0.16; cx.lineJoin = 'round'; cx.strokeStyle = '#000'; cx.strokeText(text,x,y); }
  if(st==='neon'){ cx.shadowColor = t.color; cx.shadowBlur = fs*0.5; }
  else if(st==='none' && t.shadow){ cx.shadowColor = 'rgba(0,0,0,.65)'; cx.shadowBlur = fs*0.15; cx.shadowOffsetY = fs*0.04; }
  cx.fillStyle = st==='highlight' ? '#111' : t.color; cx.fillText(text,x,y);
  cx.restore();
};
window.styleAll = () => {
  const e = E(), t = e.texts[e.selText]; if(!t) return; pushHistory();
  e.texts.forEach(x => { Object.assign(x, {style:t.style, font:t.font, color:t.color, size:t.size}); if(x.t0!=null) x.anim = t.anim; });
  render(); toast('Gaya diterapkan ke semua teks');
};
const _text = pText;
pText = () => {
  const t = E().texts[E().selText];
  return _text() + (t ? `<div class="card" style="margin-top:12px"><b>Gaya teks / subtitle</b>
    <select class="inp" onchange="pushHistory();setText('style',this.value)">${Object.entries(STYLES).map(([k,v]) => `<option value="${k}" ${(t.style||'none')===k?'selected':''}>${v}</option>`).join('')}</select>
    <button onclick="styleAll()">Terapkan ke semua teks</button></div>` : '');
};
setMode(S.mode);
})();
