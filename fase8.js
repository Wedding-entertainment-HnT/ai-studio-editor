/* AI Studio Editor — Fase 8: Teks → Video + Suara. Muat SETELAH mewah.js. Created by Hizul Wahyudin */
(() => {
const LS = (k,d) => { try{ return localStorage.getItem(k) || d; }catch(e){ return d; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VOICES = ['Kore','Puck','Charon','Aoede','Fenrir','Zephyr'];
const STYLES = {
  'Sinematik realistis':'cinematic photorealistic, dramatic lighting, shallow depth of field',
  'Ilustrasi kartun':'colorful flat cartoon illustration, clean outlines',
  'Anime':'anime style, vibrant, detailed background',
  'Foto dokumenter':'documentary photography, natural light, candid',
  '3D render':'3D render, soft studio lighting, high detail',
  'Cat air':'watercolor painting, soft pastel tones'
};
const G = {topic:'', n:5, lang:'Indonesia', ratio:'9:16', voice:'Kore', style:'Sinematik realistis', working:false};

/* ===== Panggilan Gemini (browser: pakai API key lokal; Apps Script: lewat geminiRaw) ===== */
function raw(model, body){
  if(hasGAS()) return new Promise((res,rej) => google.script.run
    .withSuccessHandler(s => { try{ res(JSON.parse(s)); }catch(e){ rej(new Error('Respons server tidak valid')); } })
    .withFailureHandler(rej).geminiRaw(model, JSON.stringify(body)));
  const key = LS('gemKey','');
  if(!key) return Promise.reject(new Error('Isi API key Gemini dulu (AI Tools → Pengaturan API Key)'));
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {method:'POST', headers:{'Content-Type':'application/json','x-goog-api-key':key}, body:JSON.stringify(body)}).then(r => r.json());
}
async function gem(model, body){
  for(let a=0;;a++){
    const j = await raw(model, body), e = j.error;
    if(!e) return j;
    if(a<2 && (e.code===429 || e.code===503)){ await sleep(8000*(a+1)); continue; }
    throw new Error(e.message);
  }
}
const inline = j => {
  const p = ((j.candidates||[])[0]?.content?.parts||[]).find(p => p.inlineData || p.inline_data);
  return p && (p.inlineData || p.inline_data);
};

/* ===== 1. Storyboard ===== */
async function storyboard(){
  const prompt = `Kamu sutradara video pendek. Input pengguna: ${JSON.stringify(G.topic)}.
Jika input sudah berupa naskah lengkap, bagi menjadi ${G.n} scene tanpa mengubah kata-katanya. Jika hanya topik/ide, tulis naskahnya sendiri dalam ${G.n} scene.
Bahasa narasi: ${G.lang}. Tiap narasi 1-2 kalimat (15-30 kata), enak dibacakan, scene pertama berupa hook yang menarik.
Balas HANYA JSON: {"judul":"maks 5 kata","scenes":[{"narasi":"...","visual":"deskripsi gambar dalam bahasa Inggris, konkret, tanpa teks di gambar"}]}`;
  const j = await gem(LS('gemModel','gemini-3.5-flash-lite'), {contents:[{parts:[{text:prompt}]}], generationConfig:{responseMimeType:'application/json', temperature:0.8}});
  const d = JSON.parse(String(j.candidates[0].content.parts[0].text).replace(/```json|```/g,'').trim());
  if(!Array.isArray(d.scenes) || !d.scenes.length) throw new Error('Storyboard kosong, coba ulangi');
  d.scenes = d.scenes.filter(s => s.narasi).slice(0, 12);
  return d;
}

/* ===== 2. Gambar ===== */
function fallbackCanvas(i){
  const c = document.createElement('canvas'), [rw,rh] = G.ratio.split(':').map(Number);
  c.width = 1080; c.height = Math.round(1080*rh/rw); const x = c.getContext('2d');
  const g = x.createLinearGradient(0,0,c.width,c.height); g.addColorStop(0,'#1d2b4f'); g.addColorStop(1,'#b8964f');
  x.fillStyle = g; x.fillRect(0,0,c.width,c.height); return c;
}
async function makeImg(visual, i){
  try{
    const j = await gem(LS('genImg','gemini-2.5-flash-image'), {
      contents:[{parts:[{text:`${visual}. Style: ${STYLES[G.style]}. No text, no letters, no watermark.`}]}],
      generationConfig:{responseModalities:['IMAGE'], imageConfig:{aspectRatio:G.ratio}}});
    const d = inline(j); if(!d) throw new Error('Tidak ada gambar di respons');
    return await new Promise((res,rej) => {
      const im = new Image();
      im.onload = () => { const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im,0,0); res(c); };
      im.onerror = () => rej(new Error('Gambar rusak'));
      im.src = `data:${d.mimeType||d.mime_type||'image/png'};base64,${d.data}`;
    });
  }catch(e){ console.warn('Gambar scene '+(i+1)+' gagal:', e); toast('Gambar scene '+(i+1)+' gagal, pakai latar polos'); return fallbackCanvas(i); }
}

/* ===== 3. Suara (TTS → WAV) ===== */
function pcmWav(b64){
  const pcm = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), n = pcm.length, sr = 24000;
  const h = new DataView(new ArrayBuffer(44)), w = (o,s) => [...s].forEach((q,i) => h.setUint8(o+i,q.charCodeAt(0)));
  w(0,'RIFF'); h.setUint32(4,36+n,true); w(8,'WAVEfmt '); h.setUint32(16,16,true); h.setUint16(20,1,true); h.setUint16(22,1,true);
  h.setUint32(24,sr,true); h.setUint32(28,sr*2,true); h.setUint16(32,2,true); h.setUint16(34,16,true); w(36,'data'); h.setUint32(40,n,true);
  const b = new Uint8Array(44+n); b.set(new Uint8Array(h.buffer)); b.set(pcm,44);
  let s = ''; for(let i=0;i<b.length;i+=0x8000) s += String.fromCharCode.apply(null, b.subarray(i,i+0x8000));
  return {url:'data:audio/wav;base64,'+btoa(s), dur:n/2/sr};
}
async function tts(text){
  const j = await gem(LS('genTts','gemini-2.5-flash-preview-tts'), {
    contents:[{parts:[{text:'Bacakan dengan nada ramah, jelas, dan bersemangat: ' + text}]}],
    generationConfig:{responseModalities:['AUDIO'], speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:G.voice}}}}});
  const d = inline(j); if(!d) throw new Error('Suara tidak dihasilkan');
  return pcmWav(d.data);
}

/* ===== 4. Rakit ke timeline ===== */
function chunks(text, max=8){
  const w = text.trim().split(/\s+/), k = Math.ceil(w.length/max), per = Math.ceil(w.length/k), out = [];
  for(let i=0;i<w.length;i+=per) out.push(w.slice(i,i+per).join(' '));
  return out;
}
async function generate(){
  if(G.working) return;
  if(!G.topic.trim()) return toast('Tulis topik atau naskah dulu');
  if(!hasKey()) return toast('Isi API key Gemini dulu (AI Tools → Pengaturan API Key)');
  if(S.clips.length && !confirm('Timeline saat ini akan diganti. Lanjutkan?')) return;
  G.working = true; pause();
  try{
    busy(true,'Menyusun storyboard...');
    const plan = await storyboard(), n = plan.scenes.length, built = [];
    for(let i=0;i<n;i++){
      const s = plan.scenes[i];
      busy(true,`Scene ${i+1}/${n}: membuat gambar...`);
      const el = await makeImg(s.visual || s.narasi, i);
      busy(true,`Scene ${i+1}/${n}: membuat suara...`);
      const vo = await tts(s.narasi);
      built.push({el, vo, narasi:s.narasi});
    }
    if(S.mode!=='video') setMode('video');
    pushHistory();
    S.clips = built.map((b,i) => ({id:uid(), type:'image', name:`Scene ${i+1}`, el:b.el, poster:makePoster(b.el,b.el.width,b.el.height),
      w:b.el.width, h:b.el.height, dur:+(b.vo.dur + (i<n-1 ? 0.9 : 0.8)).toFixed(2), kb:true, tr:{type:i<n-1?'fade':'none', dur:0.5}}));
    const e = E(); e.crop = G.ratio; e.texts = e.texts.filter(t => !t.gen); S.vos = [];
    const L = layout();
    built.forEach((b,i) => {
      const vs = +(L[i].start + 0.15).toFixed(2);
      S.vos.push({id:'g'+Date.now().toString(36)+i, url:b.vo.url, dur:b.vo.dur, start:vs, vol:100, duck:true});
      const parts = chunks(b.narasi), tw = parts.join(' ').split(/\s+/).length; let acc = 0;
      parts.forEach(p => {
        const wc = p.split(/\s+/).length, t0 = vs + acc/tw*b.vo.dur; acc += wc;
        const t1 = vs + acc/tw*b.vo.dur;
        e.texts.push({text:p, font:'Arial', color:'#ffffff', size:4.5, x:50, y:82, bold:true, shadow:false, style:'box',
          t0:+t0.toFixed(2), t1:+t1.toFixed(2), anim:'fade', gen:true});
      });
    });
    S.selClip = 0; S.T = 0; setTool('clips'); syncMedia(); render();
    toast(`Video "${plan.judul||'baru'}" siap. Tekan Play untuk melihat, lalu Export.`);
  }catch(err){ console.error(err); toast('Gagal membuat video: ' + (err.message||err)); }
  busy(false); G.working = false;
}

/* ===== 5. Panel ===== */
const opt = (list, cur) => list.map(v => `<option ${v===cur?'selected':''}>${v}</option>`).join('');
const panel = () => `<h3>Teks → Video</h3>
  <div class="card hero"><b>Topik atau naskah</b>
    <textarea class="inp" rows="5" placeholder="mis. 5 fakta unik tentang Komodo, atau tempel naskah lengkap Anda" oninput="GEN.s('topic',this.value)">${esc(G.topic)}</textarea>
    <div class="row"><label>Jumlah scene</label><select class="inp" onchange="GEN.s('n',+this.value)">${[3,4,5,6,8,10].map(v=>`<option ${v===G.n?'selected':''}>${v}</option>`).join('')}</select></div>
    <div class="row"><label>Bahasa narasi</label><select class="inp" onchange="GEN.s('lang',this.value)">${opt(['Indonesia','English','Jawa','Sunda'],G.lang)}</select></div>
    <div class="row"><label>Rasio video</label><select class="inp" onchange="GEN.s('ratio',this.value)">${opt(['9:16','16:9','1:1','4:5'],G.ratio)}</select></div>
    <div class="row"><label>Suara</label><select class="inp" onchange="GEN.s('voice',this.value)">${opt(VOICES,G.voice)}</select></div>
    <div class="row"><label>Gaya visual</label><select class="inp" onchange="GEN.s('style',this.value)">${opt(Object.keys(STYLES),G.style)}</select></div>
    <button class="pri" style="width:100%" onclick="GEN.run()">Buat video</button>
    <p class="muted">Tiap scene memakai 1 pemanggilan gambar + 1 suara. Hasil bisa diedit di Klip, Teks, dan Audio.</p></div>
  <details><summary>Model (lanjutan)</summary>
    <input class="inp" value="${esc(LS('genImg','gemini-2.5-flash-image'))}" onchange="GEN.m('genImg',this.value)" placeholder="Model gambar">
    <input class="inp" value="${esc(LS('genTts','gemini-2.5-flash-preview-tts'))}" onchange="GEN.m('genTts',this.value)" placeholder="Model suara (TTS)"></details>`;

window.GEN = {
  s(k,v){ G[k] = v; },
  m(k,v){ try{ localStorage.setItem(k, v.trim()); }catch(e){} },
  run: generate
};

TOOLS.video.splice(1,0,['gen','<svg viewBox="0 0 24 24"><path d="M3 5h18v14H3zM10 9l5 3-5 3z"/></svg>','Buat Video']);
const _panel = renderPanel;
renderPanel = () => {
  if(S.tool!=='gen') return _panel();
  $('#panel').innerHTML = panel(); $('#timeline').style.display = S.clips.length ? 'block' : 'none';
};
setMode(S.mode);
})();
