/* AI Studio Editor — Fase 9: storyboard editable, banyak suara, klip gerak (Gemini Omni), musik otomatis.
   Muat SETELAH mewah.js. Menggantikan fase8.js. Created by Hizul Wahyudin */
(() => {
const API = 'https://generativelanguage.googleapis.com/v1beta';
const LS = (k,d) => { try{ return localStorage.getItem(k) || d; }catch(e){ return d; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const FEM = ['Kore','Aoede','Leda','Zephyr','Autonoe','Despina','Sulafat','Callirrhoe'];
const MAL = ['Charon','Puck','Fenrir','Orus','Algenib','Iapetus','Alnilam','Umbriel'];
const ALLV = [...MAL, ...FEM, 'Enceladus','Algieba','Erinome','Rasalgethi','Laomedeia','Achernar','Schedar','Gacrux','Pulcherrima','Achird','Zubenelgenubi','Vindemiatrix','Sadachbia','Sadaltager'];
const STYLES = {
  'Sinematik realistis':'cinematic photorealistic, dramatic lighting, shallow depth of field',
  'Ilustrasi kartun':'colorful flat cartoon illustration, clean outlines',
  'Anime':'anime style, vibrant, detailed background',
  'Foto dokumenter':'documentary photography, natural light, candid',
  '3D render':'3D render, soft studio lighting, high detail',
  'Cat air':'watercolor painting, soft pastel tones'
};
const MOODS = {
  Tenang:  {bpm:68, root:57, minor:false, pad:'triangle', cut:2200, arp:8, drums:false},
  Ceria:   {bpm:112,root:60, minor:false, pad:'triangle', cut:4500, arp:8, drums:true},
  Dramatis:{bpm:84, root:53, minor:true,  pad:'sawtooth', cut:1400, arp:4, drums:true},
  Epik:    {bpm:96, root:50, minor:true,  pad:'sawtooth', cut:2600, arp:8, drums:true},
  Sedih:   {bpm:60, root:57, minor:true,  pad:'triangle', cut:1800, arp:4, drums:false}
};
const COLORS = ['#ffffff','#ffe14d','#7dd3fc','#fda4af','#a7f3d0','#e9d5ff'];
const G = {topic:'', n:5, lang:'Indonesia', ratio:'9:16', style:'Sinematik realistis', cast:true, narrator:'Charon',
  motion:'none', vres:'360p', music:'lyria', mood:'auto', plan:null, working:false, cancel:false};
const chk = () => { if(G.cancel) throw new Error('Dibatalkan'); };

/* ===== API ===== */
const gas = (fn, ...a) => new Promise((res,rej) => google.script.run.withSuccessHandler(res).withFailureHandler(rej)[fn](...a));
function need(){ const k = LS('gemKey',''); if(!k) throw new Error('Isi API key Gemini dulu (AI Tools → Pengaturan API Key)'); return k; }
const fail = e => Object.assign(new Error(e.message || 'Permintaan API gagal'), {code:e.code});
async function gen(model, body){            // generateContent (untuk storyboard teks)
  const j = hasGAS() ? JSON.parse(await gas('geminiRaw', model, JSON.stringify(body)))
    : await (await fetch(`${API}/models/${model}:generateContent`, {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':need()}, body:JSON.stringify(body)})).json();
  if(j.error) throw fail(j.error);
  return j;
}
async function inter(body, rev){            // Interactions API (gambar, suara, video, musik)
  let j;
  if(hasGAS()) j = JSON.parse(await gas('geminiInteractions', JSON.stringify(body), rev || ''));
  else {
    const h = {'Content-Type':'application/json', 'x-goog-api-key':need()}; if(rev) h['Api-Revision'] = rev;
    const send = () => fetch(`${API}/interactions`, {method:'POST', headers:h, body:JSON.stringify(body)});
    let r; try{ r = await send(); }catch(e){ if(!rev) throw e; delete h['Api-Revision']; r = await send(); }
    j = await r.json();
  }
  if(j.error) throw fail(j.error);
  return j;
}
async function retry(fn){
  for(let a=0;;a++){
    try{ return await fn(); }
    catch(e){
      if(G.cancel) throw e;
      const sibuk = e.code===429 || e.code===503 || /high demand|overloaded|unavailable/i.test(e.message || '');
      if(a<4 && sibuk){
        for(let s=6*(a+1); s>0; s--){ chk(); busy(true,`Server Google sibuk, mencoba lagi dalam ${s} dtk (${a+1}/4)...`,true); await sleep(1000); }
        continue;
      }
      throw e;
    }
  }
}
const outs = (j,type) => (j.steps||[]).filter(s => s.type==='model_output').flatMap(s => s.content||[]).filter(c => c.type===type);
const blobOf = async (b64, type) => (await fetch(`data:${type};base64,${b64}`)).blob();

/* ===== 1. Storyboard ===== */
function assignVoices(tokoh){
  const used = new Set([G.narrator]), v = {}; let fi = 0, mi = 0;
  const pick = (pool, i) => { const f = pool.find(x => !used.has(x)) || pool[i % pool.length]; used.add(f); return f; };
  tokoh.forEach((t,i) => {
    if(/narat/i.test(t.nama)) v[t.nama] = G.narrator;
    else if(t.gender==='wanita') v[t.nama] = pick(FEM, fi++);
    else if(t.gender==='pria') v[t.nama] = pick(MAL, mi++);
    else v[t.nama] = (i%2 ? pick(FEM, fi++) : pick(MAL, mi++));
  });
  return v;
}
async function storyboard(){
  const prompt = `Kamu sutradara video pendek. Input pengguna: ${JSON.stringify(G.topic)}.
Jika input sudah berupa naskah atau dialog lengkap, bagi menjadi ${G.n} scene tanpa mengubah kata-katanya. Jika hanya topik/ide, tulis naskahnya sendiri dalam ${G.n} scene.
Bahasa ucapan: ${G.lang}. Tiap scene 1-2 kalimat (15-30 kata), enak diucapkan, scene pertama berupa hook.
${G.cast ? 'Buat 2-4 tokoh berkepribadian berbeda (boleh ditambah "Narator"). Scene boleh berupa dialog antar tokoh. Isi "pembicara" persis dengan nama tokoh.' : 'Hanya ada satu pembicara bernama "Narator".'}
Balas HANYA JSON: {"judul":"maks 5 kata","gaya_visual":"deskripsi Inggris singkat yang menjaga tampilan tokoh/lokasi konsisten di semua gambar","mood":"Tenang|Ceria|Dramatis|Epik|Sedih","musik":"deskripsi musik latar dalam bahasa Inggris",
"tokoh":[{"nama":"","gender":"pria|wanita|netral"}],
"scenes":[{"pembicara":"","emosi":"gaya bicara bahasa Inggris, mis. warm and excited","narasi":"","visual":"deskripsi gambar bahasa Inggris, konkret, tanpa teks di gambar","gerak":"gerakan kamera/subjek bahasa Inggris untuk dianimasikan"}]}`;
  const j = await retry(() => gen(LS('gemModel','gemini-3.5-flash-lite'), {contents:[{parts:[{text:prompt}]}], generationConfig:{responseMimeType:'application/json', temperature:0.8}}));
  const d = JSON.parse(String(j.candidates[0].content.parts[0].text).replace(/```json|```/g,'').trim());
  d.scenes = (Array.isArray(d.scenes) ? d.scenes : []).filter(s => s && s.narasi).slice(0,12);
  if(!d.scenes.length) throw new Error('Storyboard kosong, coba ulangi');
  d.tokoh = G.cast && Array.isArray(d.tokoh) && d.tokoh.length ? d.tokoh.filter(t => t && t.nama) : [{nama:'Narator', gender:'netral'}];
  if(!d.tokoh.length) d.tokoh = [{nama:'Narator', gender:'netral'}];
  const names = d.tokoh.map(t => t.nama);
  d.scenes.forEach(s => { if(!names.includes(s.pembicara)) s.pembicara = names[0]; });
  d.voices = assignVoices(d.tokoh);
  return d;
}

/* ===== 2. Gambar ===== */
function fallbackCanvas(){
  const c = document.createElement('canvas'), [rw,rh] = G.ratio.split(':').map(Number);
  c.width = 1080; c.height = Math.round(1080*rh/rw); const x = c.getContext('2d');
  const g = x.createLinearGradient(0,0,c.width,c.height); g.addColorStop(0,'#1d2b4f'); g.addColorStop(1,'#b8964f');
  x.fillStyle = g; x.fillRect(0,0,c.width,c.height); return c;
}
const decodeImg = d => new Promise((res,rej) => {
  const im = new Image();
  im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im,0,0); res(c); };
  im.onerror = () => rej(new Error('Gambar rusak'));
  im.src = `data:${d.mime_type||'image/png'};base64,${d.data}`;
});
async function makeImg(s,i){
  const look = G.plan.gaya_visual ? G.plan.gaya_visual + '. ' : '';
  const prompt = `${look}${s.visual || s.narasi}. Style: ${STYLES[G.style]}. No text, no letters, no watermark.`;
  const refs = [...new Set(s.characterIds || [])].map(id => {
    const ref = characterRefs.get(id);
    const name = G.plan.tokoh[id]?.nama;
    if (!name || !ref?.approved) {
      throw new Error(`Scene ${i + 1}: setujui ulang referensi tokoh sebelum produksi.`);
    }
    return {name, data: ref.data};
  });

  const input = refs.length ? [
    ...refs.flatMap(ref => [
      {type: 'text', text: `The next image is the visual reference for ${JSON.stringify(ref.name)}.`},
      {type: 'image', data: ref.data, mime_type: 'image/jpeg'}
    ]),
    {type: 'text', text:
      `${prompt}\nUse the provided references for the visible characters. ` +
      `Preserve each character's facial identity, hairstyle, and clothing. ` +
      `Adapt the pose, lighting, and camera angle to the scene. ` +
      `Do not swap identities or put character names on the image.`}
  ] : prompt;
  const models = [...new Set([LS('genImg','gemini-nano-banana-2.1'), 'gemini-3.1-flash-image'])];
  let last;
  for(const model of models){
  if (refs.length) {
    throw new Error(
      `Scene ${i + 1}: gambar dengan referensi gagal. ` +
      `Cek model gambar atau kuota Gemini. ${last?.message || ''}`
    );
  }     
    try{
      const j = await retry(() => inter({model, input, response_format:{type:'image', aspect_ratio:G.ratio}}));
      const d = outs(j,'image').pop();
      if(!d) throw new Error('Respons tanpa gambar: ' + JSON.stringify(j).slice(0,300));
      return await decodeImg(d);
    }catch(e){ if(G.cancel) throw e; last = e; console.warn(`Gambar scene ${i+1} gagal (${model}):`, e); }
  }
  toast(`Gambar scene ${i+1} gagal: ${last.message}`.slice(0,150));
  return fallbackCanvas();
}

/* ===== 3. Suara per tokoh ===== */
function pcmWav(b64){
  const pcm = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), n = pcm.length, sr = 24000;
  const h = new DataView(new ArrayBuffer(44)), w = (o,s) => [...s].forEach((q,i) => h.setUint8(o+i,q.charCodeAt(0)));
  w(0,'RIFF'); h.setUint32(4,36+n,true); w(8,'WAVEfmt '); h.setUint32(16,16,true); h.setUint16(20,1,true); h.setUint16(22,1,true);
  h.setUint32(24,sr,true); h.setUint32(28,sr*2,true); h.setUint16(32,2,true); h.setUint16(34,16,true); w(36,'data'); h.setUint32(40,n,true);
  const b = new Uint8Array(44+n); b.set(new Uint8Array(h.buffer)); b.set(pcm,44);
  let s = ''; for(let i=0;i<b.length;i+=0x8000) s += String.fromCharCode.apply(null, b.subarray(i,i+0x8000));
  return {url:'data:audio/wav;base64,'+btoa(s), dur:n/2/sr};
}
async function tts(s){
  const voice = G.plan.voices[s.pembicara] || G.narrator;
  const t = {type:'text', text:s.narasi}; if(s.emosi) t.annotations = [{type:'speech_metadata', style:s.emosi}];
  const j = await retry(() => inter({model:LS('genTts','gemini-3.8-flash-lite-tts'),
    input:[{type:'user_input', content:[t]}],
    response_format:{type:'audio', mime_type:'audio/l16', sample_rate:24000},
    generation_config:{speech_config:[{voice}]}}));
  const a = outs(j,'audio').pop(); if(!a) throw new Error('Suara tidak dihasilkan');
  return pcmWav(a.data);
}

/* ===== 4. Klip gerak (Gemini Omni) ===== */
const jpeg = (c,max=1280) => {
  const k = Math.min(1, max/Math.max(c.width,c.height)), t = document.createElement('canvas');
  t.width = Math.round(c.width*k); t.height = Math.round(c.height*k); t.getContext('2d').drawImage(c,0,0,t.width,t.height);
  return t.toDataURL('image/jpeg',.88).split(',')[1];
};
async function omni(canvas, s){
  const tall = G.ratio==='9:16' || G.ratio==='4:5', viaUri = G.vres!=='360p' && !hasGAS();
  const fmt = {type:'video', aspect_ratio: tall ? '9:16' : '16:9', resolution:G.vres}; if(viaUri) fmt.delivery = 'uri';
  const text = `<FIRST_FRAME> Bring this image to life: ${s.gerak || 'slow cinematic camera push-in with subtle natural motion'}. One continuous shot, no scene cuts, no text on screen, no dialogue, no music.`;
  const j = await retry(() => inter({model:LS('genVid','gemini-omni-1.1-flash'),
    input:[{type:'image', data:jpeg(canvas), mime_type:'image/jpeg'}, {type:'text', text}], response_format:fmt}));
  const v = outs(j,'video').pop(); if(!v) throw new Error('Video tidak dihasilkan (mungkin diblokir filter)');
  if(v.data) return blobOf(v.data, v.mime_type || 'video/mp4');
  const id = ((v.uri||'').match(/files\/([^:\/?#]+)/)||[])[1]; if(!id) throw new Error('URI video tidak dikenali');
  const key = encodeURIComponent(need());
  for(let k=0;k<72;k++){
    chk(); const f = await (await fetch(`${API}/files/${id}?key=${key}`)).json();
    if(f.state==='ACTIVE') break; if(f.state==='FAILED') throw new Error('Pembuatan video gagal'); await sleep(5000);
  }
  const r = await fetch(`${API}/files/${id}:download?alt=media&key=${key}`);
  if(!r.ok) throw new Error('Unduh video gagal (' + r.status + '). Coba resolusi 360p');
  return r.blob();
}

/* ===== 5. Musik latar ===== */
function wavBlob(buf){
  const ch = buf.numberOfChannels, n = buf.length, v = new DataView(new ArrayBuffer(44+n*ch*2));
  const w = (o,s) => [...s].forEach((c,i) => v.setUint8(o+i, c.charCodeAt(0)));
  w(0,'RIFF'); v.setUint32(4,36+n*ch*2,true); w(8,'WAVEfmt '); v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,ch,true);
  v.setUint32(24,buf.sampleRate,true); v.setUint32(28,buf.sampleRate*ch*2,true); v.setUint16(32,ch*2,true); v.setUint16(34,16,true); w(36,'data'); v.setUint32(40,n*ch*2,true);
  const d = Array.from({length:ch}, (_,c) => buf.getChannelData(c)); let o = 44;
  for(let i=0;i<n;i++) for(let c=0;c<ch;c++){ v.setInt16(o, Math.max(-1,Math.min(1,d[c][i]))*32767, true); o += 2; }
  return new Blob([v], {type:'audio/wav'});
}
async function synth(mood, secs){
  const m = MOODS[mood] || MOODS.Tenang, sr = 32000, oc = new OfflineAudioContext(2, Math.ceil(secs*sr), sr);
  const master = oc.createGain(); master.connect(oc.destination);
  master.gain.setValueAtTime(0.0001,0); master.gain.linearRampToValueAtTime(.55,1.5);
  master.gain.setValueAtTime(.55, Math.max(2, secs-3)); master.gain.linearRampToValueAtTime(0, secs);
  const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = m.cut; lp.connect(master);
  const hz = n => 440*Math.pow(2,(n-69)/12);
  const prog = m.minor ? [[0,3,7],[8,12,15],[3,7,10],[10,14,17]] : [[0,4,7],[7,11,14],[9,12,16],[5,9,12]];
  const note = (dest,type,f,t,d,g,a=.02,r=.25) => {
    const o = oc.createOscillator(), e = oc.createGain(); o.type = type; o.frequency.value = f;
    e.gain.setValueAtTime(0.0001,t); e.gain.linearRampToValueAtTime(g,t+a);
    e.gain.setValueAtTime(g, t+Math.max(a,d-r)); e.gain.linearRampToValueAtTime(0.0001,t+d);
    o.connect(e); e.connect(dest); o.start(t); o.stop(t+d+.05);
  };
  const nb = oc.createBuffer(1, sr, sr), nd = nb.getChannelData(0); for(let i=0;i<sr;i++) nd[i] = Math.random()*2-1;
  const kick = t => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(130,t); o.frequency.exponentialRampToValueAtTime(42,t+.12);
    g.gain.setValueAtTime(.35,t); g.gain.exponentialRampToValueAtTime(.001,t+.28); o.connect(g); g.connect(master); o.start(t); o.stop(t+.3); };
  const hat = t => { const s = oc.createBufferSource(), hp = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = nb; hp.type = 'highpass'; hp.frequency.value = 7000;
    g.gain.setValueAtTime(.05,t); g.gain.exponentialRampToValueAtTime(.001,t+.05); s.connect(hp); hp.connect(g); g.connect(master); s.start(t); s.stop(t+.06); };
  const bar = 60/m.bpm*4, beat = bar/4;
  for(let b=0; b*bar<secs; b++){
    const t = b*bar, ch = prog[b%4];
    ch.forEach(s => { note(lp, m.pad, hz(m.root+s), t, bar*1.04, .07, .5, .8); note(lp, 'sine', hz(m.root+s+12), t, bar*1.04, .025, .6, .8); });
    note(master, 'sine', hz(m.root-12+ch[0]), t, bar*.98, .2, .03, .3);
    if(m.arp){ const st = bar/m.arp; for(let k=0;k<m.arp;k++) note(lp, 'triangle', hz(m.root+12+ch[k%3]+(k%6>=3?12:0)), t+k*st, st*1.6, .05, .01, .15); }
    if(m.drums) for(let q=0;q<4;q++){ kick(t+q*beat); hat(t+q*beat+beat/2); }
  }
  return wavBlob(await oc.startRendering());
}
async function musicLyria(secs, plan, mood){
  const j = await retry(() => inter({model:LS('genMus','lyria-3.5'),
    input:`Instrumental background music for a short video, no vocals, no lyrics. Mood: ${mood}. ${plan.musik || ''} About ${secs} seconds long, gentle enough to sit under spoken narration, smooth ending.`}, '2026-05-20'));
  const a = outs(j,'audio').pop(); if(!a) throw new Error('Musik tidak dihasilkan');
  return blobOf(a.data, a.mime_type || 'audio/mpeg');
}
const probe = url => new Promise(res => { const a = new Audio(); a.onloadedmetadata = () => res(isFinite(a.duration) ? a.duration : 0); a.onerror = () => res(0); a.src = url; });

/* ===== 6. Produksi ===== */
const chunks = (text, max=8) => {
  const w = text.trim().split(/\s+/), k = Math.ceil(w.length/max), per = Math.ceil(w.length/k), out = [];
  for(let i=0;i<w.length;i+=per) out.push(w.slice(i,i+per).join(' '));
  return out;
};
const motionCount = n => G.motion==='all' ? n : G.motion==='first' ? 1 : 0;

async function draft(){
  if(G.working) return;
  if(!G.topic.trim()) return toast('Tulis topik atau naskah dulu');
  if(!hasKey()) return toast('Isi API key Gemini dulu (AI Tools → Pengaturan API Key)');
  G.working = true; G.cancel = false;
   try{
     busy(true,'Menyusun storyboard...');
     const plan = await storyboard();
     characterRefs.clear();
     G.plan = plan;
   }
  catch(e){ console.error(e); toast('Storyboard gagal: ' + (e.message||e)); }
  busy(false); G.working = false; renderPanel();
}

async function produce(){
  if(G.working) return;
  if(!G.plan && !G.topic.trim()) return toast('Tulis topik atau naskah dulu');
  if(!hasKey()) return toast('Isi API key Gemini dulu (AI Tools → Pengaturan API Key)');
  if(S.clips.length && !confirm('Timeline saat ini akan diganti. Lanjutkan?')) return;
  G.working = true; G.cancel = false; pause();
  try{
    if(!G.plan){ busy(true,'Menyusun storyboard...',true); G.plan = await storyboard(); }
    const plan = G.plan, total0 = plan.scenes.length, mN = motionCount(total0), built = [];
    const mood = G.mood==='auto' ? (MOODS[plan.mood] ? plan.mood : 'Tenang') : G.mood;
    let musicP = null;
    if(G.music==='lyria') musicP = musicLyria(total0*7+8, plan, mood).catch(e => { console.warn('Lyria gagal:', e); return null; });

    for(let i=0;i<total0;i++){
      chk(); const s = plan.scenes[i];
      busy(true,`Scene ${i+1}/${total0}: gambar & suara...`,true);
      let el, vo;
      try{ [el, vo] = await Promise.all([makeImg(s,i), tts(s)]); }
      catch(e){
        if(built.length && !G.cancel){ toast(`Scene ${i+1} gagal (${e.message}). Memakai ${built.length} scene yang sudah jadi.`); break; }
        throw e;
      }
      let vid = null;
      if(i < mN){
        busy(true,`Scene ${i+1}/${total0}: membuat gerakan (bisa 1-3 menit)...`,true);
        try{ vid = await omni(el, s); }
        catch(e){ if(G.cancel) throw e; console.warn(e); toast(`Gerakan scene ${i+1} gagal, pakai gambar diam: ${e.message}`); }
      }
      built.push({el, vo, vid, s});
    }

    busy(true,'Menyusun timeline...');
    const n = built.length, clips = [];
    for(let i=0;i<n;i++){
      const b = built[i], need = +(b.vo.dur + (i<n-1 ? 0.9 : 0.8)).toFixed(2), tr = {type:i<n-1?'fade':'none', dur:0.5};
      if(b.vid){
        const c = await makeVideoClip(new File([b.vid], `Scene ${i+1}.mp4`, {type:'video/mp4'}));
        c.name = `Scene ${i+1}`; c.mute = true; c.in = 0; c.tr = tr;
        if(c.srcDur >= need) c.out = need; else { c.out = c.srcDur; c.speed = Math.max(0.5, c.srcDur/need); }
        clips.push(c);
      } else clips.push({id:uid(), type:'image', name:`Scene ${i+1}`, el:b.el, poster:makePoster(b.el,b.el.width,b.el.height),
        w:b.el.width, h:b.el.height, dur:need, kb:true, tr});
    }
    if(S.mode!=='video') setMode('video');
    pushHistory();
    S.clips = clips;
    const e = E(); e.crop = G.ratio; e.texts = e.texts.filter(t => !t.gen); S.vos = [];
    const L = layout(), speakers = plan.tokoh.map(t => t.nama); let vend = 0;
    built.forEach((b,i) => {
      const vs = +Math.max(L[i].start + 0.15, vend + 0.1).toFixed(2); vend = vs + b.vo.dur;
      S.vos.push({id:'g'+Date.now().toString(36)+i, url:b.vo.url, dur:b.vo.dur, start:vs, vol:100, duck:true});
      const who = b.s.pembicara, color = COLORS[Math.max(0, speakers.indexOf(who)) % COLORS.length];
      const parts = chunks(b.s.narasi), tw = parts.join(' ').split(/\s+/).length; let acc = 0;
      parts.forEach((p,k) => {
        const wc = p.split(/\s+/).length, t0 = vs + acc/tw*b.vo.dur; acc += wc;
        const t1 = vs + acc/tw*b.vo.dur, label = (k===0 && speakers.length>1 && !/narat/i.test(who)) ? `${who}: ${p}` : p;
        e.texts.push({text:label, font:'Arial', color, size:4.5, x:50, y:82, bold:true, shadow:false, style:'box',
          t0:+t0.toFixed(2), t1:+t1.toFixed(2), anim:'fade', gen:true});
      });
    });
    const last = S.clips[S.clips.length-1], over = vend + 0.6 - total();
    if(over > 0 && !isVid(last)) last.dur = +(last.dur + over).toFixed(2);

    let musicNote = '';
    if(G.music!=='none'){
      busy(true,'Menyiapkan musik latar...');
      const tot = total(); let blob = musicP ? await musicP : null, name = 'Musik AI (Lyria)';
      if(!blob){
        if(G.music==='lyria') toast('Lyria gagal, memakai musik sintesis lokal');
        blob = await synth(mood, tot + 1); name = `Musik lokal (${mood})`;
      }
      const url = URL.createObjectURL(blob), dur = (await probe(url)) || tot + 1;
      S.music = {url, name, dur, vol:60, offset:0, fadeIn:true, fadeOut:true}; musicNote = ' + musik';
    }
    S.selClip = 0; S.T = 0; setTool('clips'); syncMedia(); render();
    toast(`Video "${plan.judul||'baru'}" siap${musicNote}. Tekan Play, lalu Export.`);
  }catch(err){
    console.error(err); toast(G.cancel ? 'Dibatalkan' : 'Gagal membuat video: ' + (err.message||err));
  }
  busy(false); G.working = false; G.cancel = false;
}
const _stop = stopRecord;
stopRecord = () => { if(G.working){ G.cancel = true; busy(true,'Membatalkan...'); } else _stop(); };

/* ===== 7. Panel ===== */
const sel = (label, key, list, cur, num) => `<div class="row"><label>${label}</label><select class="inp" onchange="GEN2.s('${key}',${num?'+this.value':'this.value'})">${
  list.map(v => { const [val,txt] = Array.isArray(v) ? v : [v,v]; return `<option value="${esc(val)}" ${String(val)===String(cur)?'selected':''}>${esc(txt)}</option>`; }).join('')}</select></div>`;
/* ===== Kunci Karakter — referensi visual per storyboard ===== */
const characterRefs = new Map();
const CHARACTER_MAX_EDGE = 768;
const CHARACTER_MAX_BYTES = 10 * 1024 * 1024;

async function readCharacterRef(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Pakai gambar JPG, PNG, atau WebP.');
  }
  if (file.size > CHARACTER_MAX_BYTES) {
    throw new Error('Ukuran gambar maksimal 10 MB.');
  }

  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();

    const scale = Math.min(1, CHARACTER_MAX_EDGE /
      Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f4f2ed';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL('image/jpeg', 0.86).split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

window.CHAR9 = {
  async upload(i, input) {
    const file = input.files?.[0], plan = G.plan;
    if (!file || !plan?.tokoh[i] || G.working) return;
    input.disabled = true;
    try {
      const data = await readCharacterRef(file);
      if (G.plan !== plan || G.working) return;
      characterRefs.set(i, {data, approved: false});
      renderPanel();
    } catch (e) {
      toast('Referensi gagal dimuat: ' + e.message);
    } finally {
      input.disabled = false;
      input.value = '';
    }
  },

  approve(i) {
    const ref = characterRefs.get(i);
    if (!G.working && ref) {
      ref.approved = true;
      renderPanel();
    }
  },

  remove(i) {
    if (G.working || !G.plan) return;
    characterRefs.delete(i);
    G.plan.scenes.forEach(s => {
      s.characterIds = (s.characterIds || []).filter(id => id !== i);
    });
    renderPanel();
  },

  cast(sceneIndex, select) {
    if (G.working || !G.plan?.scenes[sceneIndex]) return;
    G.plan.scenes[sceneIndex].characterIds = Array.from(
      select.selectedOptions,
      option => Number(option.value)
    ).filter(i => characterRefs.get(i)?.approved);
  }
};

function characterCards(plan) {
  return `<div class="card">
    <b>Kunci Karakter</b>
    <p class="muted">Unggah satu gambar yang memperlihatkan wajah dan pakaian
    tiap tokoh. Setujui gambarnya, lalu pilih tokoh yang terlihat di tiap scene.
    Referensi hanya disimpan selama halaman ini terbuka. Gambar yang disetujui
    dan dipilih akan dikirim ke Gemini saat produksi.</p>
    ${plan.tokoh.map((t, i) => {
      const ref = characterRefs.get(i);
      return `<div class="row">
        <label>${esc(t.nama)}<span>${ref?.approved ? 'Disetujui' :
          ref ? 'Perlu ditinjau' : 'Belum ada'}</span></label>
        ${ref ? `<img src="data:image/jpeg;base64,${ref.data}"
          alt="Referensi ${esc(t.nama)}"
          style="display:block;max-width:100%;max-height:140px;margin-bottom:8px">` : ''}
        <input class="inp" type="file" accept="image/jpeg,image/png,image/webp"
          onchange="CHAR9.upload(${i},this)">
        ${ref && !ref.approved ? `<button onclick="CHAR9.approve(${i})">
          Setujui referensi</button>` : ''}
        ${ref ? `<button onclick="CHAR9.remove(${i})">Hapus referensi</button>` : ''}
      </div>`;
    }).join('')}
  </div>`;
}

function characterSceneSelect(plan, scene, sceneIndex) {
  const options = plan.tokoh.flatMap((t, i) =>
    characterRefs.get(i)?.approved
      ? [`<option value="${i}" ${(scene.characterIds || []).includes(i) ?
          'selected' : ''}>${esc(t.nama)}</option>`]
      : []
  ).join('');

  if (!options) return '';
  return `<div class="row">
    <label for="char9-${sceneIndex}">Tokoh yang terlihat di gambar</label>
    <select id="char9-${sceneIndex}" class="inp" multiple
      onchange="CHAR9.cast(${sceneIndex},this)">${options}</select>
    <p class="muted">Boleh kosong, misalnya untuk scene produk atau pemandangan.
    Di desktop, tahan Ctrl/Cmd untuk memilih beberapa tokoh.</p>
  </div>`;
}

function planUI(){
  const p = G.plan; if(!p) return '';
  const names = p.tokoh.map(t => t.nama);
  return `<h3>Storyboard: ${esc(p.judul||'')}</h3>
    ${characterCards(p)}
    <div class="card"><b>Suara tokoh</b>${p.tokoh.map((t,i) => `<div class="row"><label>${esc(t.nama)}<span>${esc(t.gender||'')}</span></label>
      <select class="inp" onchange="GEN2.voice(${i},this.value)">${ALLV.map(v => `<option ${p.voices[t.nama]===v?'selected':''}>${v}</option>`).join('')}</select></div>`).join('')}</div>
    ${p.scenes.map((s,i) => `<div class="card"><b>Scene ${i+1}</b>
      <select class="inp" onchange="GEN2.sc(${i},'pembicara',this.value)">${names.map(n => `<option ${n===s.pembicara?'selected':''}>${esc(n)}</option>`).join('')}</select>
      ${characterSceneSelect(p, s, i)}
      <textarea class="inp" rows="3" oninput="GEN2.sc(${i},'narasi',this.value)">${esc(s.narasi)}</textarea>
      <details><summary>Visual &amp; gerakan (Inggris)</summary>
        <textarea class="inp" rows="3" oninput="GEN2.sc(${i},'visual',this.value)">${esc(s.visual||'')}</textarea>
        <textarea class="inp" rows="2" oninput="GEN2.sc(${i},'gerak',this.value)">${esc(s.gerak||'')}</textarea></details></div>`).join('')}`;
}
function panel(){
  const n = G.plan ? G.plan.scenes.length : G.n, mN = motionCount(n);
  return `<h3>Teks → Video</h3>
  <div class="card hero"><b>Topik atau naskah</b>
    <textarea class="inp" rows="5" placeholder="mis. dialog lucu dua sahabat soal kopi, atau tempel naskah lengkap" oninput="GEN2.s('topic',this.value)">${esc(G.topic)}</textarea>
    ${sel('Jumlah scene','n',[3,4,5,6,8,10],G.n,true)}
    ${sel('Bahasa ucapan','lang',['Indonesia','English','Jawa','Sunda'],G.lang)}
    ${sel('Rasio video','ratio',['9:16','16:9','1:1','4:5'],G.ratio)}
    ${sel('Gaya visual','style',Object.keys(STYLES),G.style)}
    <label><input type="checkbox" ${G.cast?'checked':''} onchange="GEN2.s('cast',this.checked)"> Banyak karakter (dialog)</label>
    ${sel('Suara narator','narrator',ALLV,G.narrator)}</div>
  <div class="card"><b>Gerakan visual (Gemini Omni)</b>
    ${sel('Klip bergerak untuk','motion',[['none','Tidak ada (gambar + Ken Burns)'],['first','Scene pertama saja'],['all','Semua scene']],G.motion)}
    ${sel('Kualitas klip','vres',[['360p','360p (cepat, langsung)'],['720p','720p (via unduhan)']],G.vres)}
    <p class="muted">Tiap klip bergerak memakan waktu dan kuota lebih besar daripada gambar. Cek halaman harga Google sebelum memilih "Semua scene".</p></div>
  <div class="card"><b>Musik latar</b>
    ${sel('Sumber','music',[['lyria','Lyria 3.5 (AI)'],['local','Sintesis lokal (gratis)'],['none','Tanpa musik']],G.music)}
    ${sel('Suasana','mood',[['auto','Otomatis dari AI'],...Object.keys(MOODS)],G.mood)}</div>
  <div class="card"><button style="width:100%" onclick="GEN2.draft()">1. Susun storyboard (bisa diedit)</button>
    <button class="pri" style="width:100%;margin-top:8px" onclick="GEN2.go()">${G.plan?'2. Buat video dari storyboard ini':'Langsung buat video'}</button>
    ${G.plan?`<button style="width:100%;margin-top:8px" onclick="GEN2.reset()">Buang storyboard</button>`:''}
    <p class="muted">Perkiraan panggilan API: ${n} gambar, ${n} suara${mN?`, ${mN} klip gerak`:''}${G.music==='lyria'?', 1 musik':''}.</p></div>
  ${planUI()}
  <details><summary>Model (lanjutan)</summary>
    ${[['genImg','Gambar','gemini-nano-banana-2.1'],['genTts','Suara (TTS)','gemini-3.8-flash-lite-tts'],['genVid','Video','gemini-omni-1.1-flash'],['genMus','Musik','lyria-3.5']]
      .map(([k,l,d]) => `<input class="inp" value="${esc(LS(k,d))}" placeholder="Model ${l}" onchange="GEN2.m('${k}',this.value)">`).join('')}</details>`;
}
window.GEN2 = {
  s(k,v){ G[k] = v; if(k==='n' || k==='motion' || k==='music') renderPanel(); },
  m(k,v){ try{ localStorage.setItem(k, v.trim()); }catch(e){} },
  voice(i,v){ G.plan.voices[G.plan.tokoh[i].nama] = v; },
  sc(i,k,v){ G.plan.scenes[i][k] = v; },
   reset(){
     if (G.working) return;
     characterRefs.clear();
     G.plan = null;
     renderPanel();
   },
  draft, go: produce
};

const hide = TOOLS.video.findIndex(t => t[0]==='gen'); if(hide>=0) TOOLS.video.splice(hide,1);   // sembunyikan menu Fase 8
TOOLS.video.splice(1,0,['gen2','<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3zM10 9l5 3-5 3z"/></svg>','Buat Video']);
const _panel = renderPanel;
renderPanel = () => {
  if(S.tool!=='gen2') return _panel();
  $('#panel').innerHTML = panel(); $('#timeline').style.display = S.clips.length ? 'block' : 'none';
};
setMode(S.mode);
})();
