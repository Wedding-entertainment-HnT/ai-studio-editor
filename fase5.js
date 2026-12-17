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
/* ===== 5. Preset Gaya Klien (video, lokal) ===== */
const clientStyleKey5 = 'aistudio.clientStyles.v1';
const subtitleStyleKeys5 = [
  'font', 'size', 'color', 'x', 'y', 'bold', 'shadow', 'style'
];
let clientStyles5 = [];
let selectedClientStyle5 = '';

const own5 = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

try{
  const stored = JSON.parse(localStorage.getItem(clientStyleKey5) || '[]');
  if(Array.isArray(stored)){
    clientStyles5 = stored.filter(p =>
      p && typeof p.id === 'string' && typeof p.name === 'string' &&
      p.adj && typeof p.adj === 'object' && own5(RATIOS, p.crop)
    );
  }
}catch(e){
  console.warn('Preset Gaya Klien tidak bisa dibaca:', e);
}

function writeClientStyles5(next){
  try{
    localStorage.setItem(clientStyleKey5, JSON.stringify(next));
    clientStyles5 = next;
    return true;
  }catch(e){
    console.warn('Preset Gaya Klien gagal disimpan:', e);
    toast('Penyimpanan browser tidak tersedia atau penuh');
    return false;
  }
}

function copyClientColors5(source){
  const result = {};
  for(const key of Object.keys(DEF_ADJ)){
    const value = source?.[key];
    result[key] = Number.isFinite(value) ? value : DEF_ADJ[key];
  }
  return result;
}

function copyClientSubtitle5(source){
  const result = {};
  if(!source || typeof source !== 'object') return result;

  for(const key of subtitleStyleKeys5){
    if(!own5(source, key)) continue;
    const value = source[key];
    if(key === 'size' || key === 'x' || key === 'y'){
      if(Number.isFinite(value)) result[key] = value;
    }else if(key === 'bold' || key === 'shadow'){
      if(typeof value === 'boolean') result[key] = value;
    }else if(key === 'style'){
      if(own5(STYLES, value)) result[key] = value;
    }else if(typeof value === 'string'){
      result[key] = value;
    }
  }
  return result;
}

function canEditClientStyle5(){
  if(S.mode !== 'video' || !S.clips.length){
    toast('Buka proyek video dengan minimal satu klip dulu');
    return false;
  }
  if(S.playing || scanning || recording || videoExportPending){
    toast('Tunggu pemutaran atau proses video selesai');
    return false;
  }
  return true;
}

window.clientStyleSelect5 = id => {
  selectedClientStyle5 = clientStyles5.some(p => p.id === id) ? id : '';
};

window.clientStyleSave5 = () => {
  if(!canEditClientStyle5()) return;

  const name = (document.getElementById('clientStyleName5')?.value || '').trim();
  if(!name) return toast('Isi nama gaya klien dulu');

  const e = E();
  const selected = e.texts[e.selText];
  const reference = selected?.t0 != null
    ? selected
    : e.texts.find(t => t.t0 != null);

  const existing = clientStyles5.find(p => p.name.toLowerCase() === name.toLowerCase());
  if(existing && !confirm(`Ganti preset "${existing.name}" dengan gaya saat ini?`)) return;

  const preset = {
    id: existing?.id || newKey(),
    name,
    adj: copyClientColors5(e.adj),
    crop: own5(RATIOS, e.crop) ? e.crop : 'free',
    subtitle: reference
      ? copyClientSubtitle5({...reference, style:reference.style || 'none'})
      : null
  };

  const next = existing
    ? clientStyles5.map(p => p.id === existing.id ? preset : p)
    : [...clientStyles5, preset];

  if(!writeClientStyles5(next)) return;
  selectedClientStyle5 = preset.id;
  renderPanel();
  toast(reference ? 'Gaya klien disimpan' : 'Warna dan rasio disimpan tanpa gaya subtitle');
};

window.clientStyleApply5 = () => {
  if(!canEditClientStyle5()) return;

  const preset = clientStyles5.find(p => p.id === selectedClientStyle5);
  if(!preset) return toast('Pilih gaya klien dulu');

  const e = E();
  const subtitle = copyClientSubtitle5(preset.subtitle);
  let count = 0;

  pushHistory();
  e.adj = {...e.adj, ...copyClientColors5(preset.adj)};
  e.crop = preset.crop;
  if(Object.keys(subtitle).length){
    for(const t of e.texts){
      if(t.t0 == null) continue;
      Object.assign(t, subtitle);
      count++;
    }
  }

  render();
  renderPanel();
  toast(count
    ? `Gaya diterapkan ke video dan ${count} teks bertempo`
    : 'Warna dan rasio diterapkan; tidak ada teks bertempo yang diubah');
};

window.clientStyleDelete5 = () => {
  const preset = clientStyles5.find(p => p.id === selectedClientStyle5);
  if(!preset) return toast('Pilih gaya klien dulu');
  if(!confirm(`Hapus preset "${preset.name}" dari browser ini?`)) return;

  if(!writeClientStyles5(clientStyles5.filter(p => p.id !== preset.id))) return;
  selectedClientStyle5 = '';
  renderPanel();
  toast('Preset dihapus; proyek tidak berubah');
};
/* ===== 5a. Cadangan dan impor Gaya Klien ===== */
window.clientStyleBackup5 = () => {
  if(!clientStyles5.length) return toast('Belum ada gaya klien untuk dicadangkan');

  const backup = {
    format: 'aistudio-client-styles',
    version: 1,
    presets: clientStyles5.map(p => ({
      name: p.name,
      crop: p.crop,
      adj: copyClientColors5(p.adj),
      subtitle: p.subtitle ? copyClientSubtitle5(p.subtitle) : null
    }))
  };

  try{
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json'
    });
    download(blob, 'gaya-klien-ai-studio.json');
    toast(`Cadangan dibuat: ${backup.presets.length} preset`);
  }catch(e){
    console.warn('Cadangan Gaya Klien gagal:', e);
    toast('Cadangan gagal dibuat');
  }
};

window.clientStyleImport5 = async input => {
  const file = input.files?.[0];
  input.value = '';
  if(!file) return;
  if(file.size > 1024 * 1024) return toast('File cadangan melebihi batas 1 MB');

  try{
    const data = JSON.parse(await file.text());
    if(data?.format !== 'aistudio-client-styles' ||
       data.version !== 1 || !Array.isArray(data.presets)){
      return toast('Pilih file cadangan Gaya Klien versi 1, bukan JSON proyek');
    }

    const names = new Set(clientStyles5.map(p => p.name.trim().toLowerCase()));
    const added = [];
    let duplicates = 0;
    let invalid = 0;

    for(const p of data.presets){
      const name = typeof p?.name === 'string' ? p.name.trim() : '';
      if(!name || name.length > 60 ||
         typeof p.crop !== 'string' || !own5(RATIOS, p.crop) ||
         !p.adj || typeof p.adj !== 'object' || Array.isArray(p.adj) ||
         !Object.keys(DEF_ADJ).every(key => Number.isFinite(p.adj[key]))){
        invalid++;
        continue;
      }

      const key = name.toLowerCase();
      if(names.has(key)){
        duplicates++;
        continue;
      }

      const subtitle = copyClientSubtitle5(p.subtitle);
      // Abaikan properti tampilan yang tidak sesuai dengan editor.
      if(!FONTS.includes(subtitle.font)) delete subtitle.font;
      if(!/^#[0-9a-f]{6}$/i.test(subtitle.color || '')) delete subtitle.color;
      for(const pos of ['x', 'y']){
        if(subtitle[pos] < 0 || subtitle[pos] > 100) delete subtitle[pos];
      }
      if(subtitle.size <= 0 || subtitle.size > 100) delete subtitle.size;

      added.push({
        id: newKey(),
        name,
        crop: p.crop,
        adj: copyClientColors5(p.adj),
        subtitle: Object.keys(subtitle).length ? subtitle : null
      });
      names.add(key);
    }

    if(added.length){
      if(!writeClientStyles5([...clientStyles5, ...added])) return;
      selectedClientStyle5 = added[0].id;
      if(S.mode === 'video' && S.tool === 'project') renderPanel();
    }

    toast(`Impor: ${added.length} ditambahkan, ${duplicates} nama sama, ${invalid} tidak valid`);
  }catch(e){
    console.warn('Impor Gaya Klien gagal:', e);
    toast('Impor gagal: file tidak bisa dibaca sebagai cadangan Gaya Klien');
  }
};

/* ===== 5b. Gaya default untuk subtitle baru ===== */
const clientSubtitleDefaultKey5 = 'aistudio.clientSubtitleDefault.v1';
let clientSubtitleDefaultId5 = '';

try{
  clientSubtitleDefaultId5 = localStorage.getItem(clientSubtitleDefaultKey5) || '';
}catch(e){
  console.warn('Default subtitle tidak bisa dibaca:', e);
}

function getClientSubtitleDefault5(){
  return clientStyles5.find(p => p.id === clientSubtitleDefaultId5) || null;
}

window.setClientSubtitleDefault5 = (enabled) => {
  if(S.mode !== 'video') return;

  const preset = enabled
    ? clientStyles5.find(p => p.id === selectedClientStyle5)
    : null;

  if(enabled && !preset) return toast('Pilih gaya klien dulu');
  if(enabled && !Object.keys(copyClientSubtitle5(preset.subtitle)).length){
    return toast('Preset ini tidak punya gaya subtitle. Simpan gaya dari proyek yang punya teks bertempo.');
  }

  try{
    if(enabled){
      localStorage.setItem(clientSubtitleDefaultKey5, preset.id);
    }else{
      localStorage.removeItem(clientSubtitleDefaultKey5);
    }
  }catch(e){
    console.warn('Default subtitle gagal disimpan:', e);
    return toast('Pilihan default tidak bisa disimpan di browser ini');
  }

  clientSubtitleDefaultId5 = preset?.id || '';
  renderPanel();
  toast(preset ? `Default subtitle: ${preset.name}` : 'Default subtitle dimatikan');
};

window.applyClientSubtitleDefault5 = (text) => {
  if(S.mode !== 'video' || text?.t0 == null) return text;

  const preset = getClientSubtitleDefault5();
  if(preset) Object.assign(text, copyClientSubtitle5(preset.subtitle));
  return text;
};
  
const projectBeforeClientStyle5 = pProject;
pProject = () => {
  const base = projectBeforeClientStyle5();
  if(S.mode !== 'video') return base;

  const options = clientStyles5.map(p =>
    `<option value="${esc(p.id)}" ${p.id === selectedClientStyle5 ? 'selected' : ''}>${esc(p.name)}</option>`
  ).join('');

  return base + `<h3>Gaya Klien</h3><div class="card">
    <label for="clientStyleName5">Nama gaya baru</label>
    <input id="clientStyleName5" class="inp" maxlength="60"
      placeholder="Contoh: Kopi Senja — Promo Reels">
    <button type="button" class="pri" onclick="clientStyleSave5()">Simpan gaya</button>
    <p class="muted">Warna dan rasio diambil dari proyek ini. Gaya subtitle diambil dari teks bertempo yang dipilih, atau dari teks bertempo pertama.</p>

    <label for="clientStyleList5">Preset tersimpan</label>
    <select id="clientStyleList5" class="inp" onchange="clientStyleSelect5(this.value)">
      <option value="">${clientStyles5.length ? 'Pilih gaya klien…' : 'Belum ada gaya tersimpan'}</option>
      ${options}
    </select>
    <button type="button" onclick="clientStyleApply5()">Terapkan gaya</button>
    <button type="button" onclick="clientStyleDelete5()">Hapus gaya</button>

    <div class="row" style="margin-top:12px">
      <b>Default untuk subtitle baru</b>
      <p class="muted">Aktif: ${esc(getClientSubtitleDefault5()?.name || 'Tidak aktif')}</p>
      <button type="button" onclick="setClientSubtitleDefault5(true)">Jadikan default</button>
      <button type="button" onclick="setClientSubtitleDefault5(false)">Matikan default</button>
      <p class="muted">Berlaku untuk teks video manual dan subtitle otomatis yang baru dibuat.</p>
    </div>

    <details>
      <summary>Cadangkan / pindahkan preset</summary>
      <button type="button" onclick="clientStyleBackup5()">Unduh cadangan</button>
      <button type="button" onclick="document.getElementById('clientStyleImportFile5').click()">
        Impor cadangan
      </button>
      <input id="clientStyleImportFile5" type="file"
        accept=".json,application/json" hidden onchange="clientStyleImport5(this)">
      <p class="muted">File hanya berisi preset, bukan klip, audio, atau isi subtitle.
        Nama yang sudah ada tidak ditimpa.</p>
    </details>    
    <p class="muted">Terapkan menyalin tampilan ke teks bertempo yang sudah ada, tanpa mengganti isi, durasi, atau animasinya. Preset tersimpan di browser ini.</p>
  </div>`;
};

setMode(S.mode);
})();

