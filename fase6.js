/* AI Studio Editor — Fase 6: tampilan baru + AI lanjutan. Muat SETELAH fase5.js. Created by Hizul Wahyudin */
(() => {
/* ===== Tampilan: abu netral (warna foto tidak bias), aksen amber ===== */
document.head.appendChild(Object.assign(document.createElement('link'), {rel:'stylesheet', crossOrigin:'anonymous', href:'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap'}));
document.head.appendChild(document.createElement('style')).textContent = `
:root{--bg:#121212;--panel:#1c1c1c;--panel2:#272727;--line:#363636;--text:#f2f2f2;--muted:#a3a3a3;--acc:#ffb347;--acc2:#6ee7d8}
html,body{font-family:'Plus Jakarta Sans',system-ui,sans-serif}
#app{grid-template-columns:88px minmax(0,1fr) 340px;grid-template-rows:60px minmax(0,1fr) auto;gap:8px;padding:8px;height:100dvh}
header,#tools,#panel,#timeline,#stageWrap{border:1px solid var(--line);border-radius:16px}
#stageWrap{background:#0a0a0a}
.logo{font-weight:800;font-size:17px}
button,select,.inp{border-radius:10px;padding:8px 12px;transition:background .15s,border-color .15s}
button:hover{background:#323232;border-color:#555}
button:focus-visible,select:focus-visible,.inp:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
button.pri,.tabs button.on{background:var(--acc);border-color:var(--acc);color:#1b1205;font-weight:600}
button.pri:hover{background:#ffc470}
#tools button{border-radius:12px;font-size:11px}
#tools button.on{background:var(--panel2);color:var(--acc);box-shadow:inset 3px 0 var(--acc)}
h3{text-transform:none;letter-spacing:0;font-size:15px;color:var(--text)}
.card{border-radius:14px;padding:14px}
input[type=range]{appearance:none;height:4px;border-radius:4px;background:var(--line)}
input[type=range]::-webkit-slider-thumb{appearance:none;width:16px;height:16px;border-radius:50%;background:var(--acc)}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}.chips button{font-size:11.5px;padding:5px 10px;border-radius:99px}
.hero{border-color:var(--acc2)}
@media(max-width:820px){
#app{grid-template-columns:minmax(0,1fr);grid-template-rows:56px minmax(0,1fr) 36dvh auto auto;gap:6px;padding:6px}
header{grid-column:1;grid-row:1}#stageWrap{grid-column:1;grid-row:2;padding:8px}#panel{grid-column:1;grid-row:3}#timeline{grid-column:1;grid-row:4}
#tools{grid-column:1;grid-row:5;flex-direction:row}#tools button{min-width:62px}#tools button.on{box-shadow:inset 0 -3px var(--acc)}
header>*{flex-shrink:0}}`;

/* ===== AI lanjutan ===== */
let out = '', fix = null, lastCmd = '';
const ADJ_INFO = SLIDERS.map(([k,,mn,mx]) => `${k}(${mn}..${mx}, normal ${DEF_ADJ[k]})`).join(', ');
const ask = async (prompt, img) => JSON.parse(String(await callGemini(img || frameB64(768), prompt + ' Balas HANYA JSON.')).replace(/```json|```/g,'').trim());
async function run(label, fn){
  if(!needSrc()) return; pause(); busy(true,label);
  try{ await fn(); renderPanel(); render(); }catch(e){ console.error(e); toast('AI gagal: ' + (e.message||e)); }
  busy(false);
}
const setAdjs = a => SLIDERS.forEach(([k,,mn,mx]) => { if(a && typeof a[k]==='number') E().adj[k] = Math.round(clamp(a[k],mn,mx)); });
const num = (v,d,a,b) => typeof v==='number' ? clamp(v,a,b) : d;

window.AI = {
  cmd(text){
    lastCmd = text || $('#aiCmd').value.trim(); if(!lastCmd) return toast('Tulis perintahnya dulu');
    run('AI sedang mengedit...', async () => {
      const j = await ask(`Kamu editor ${S.mode==='video'?'video':'foto'} profesional. Perintah: ${JSON.stringify(lastCmd)}. Sertakan hanya yang perlu diubah: `
        + `{"adj":{${ADJ_INFO}},"crop":"${Object.keys(RATIOS).join('|')}","frame":"${Object.keys(FRAMES).join('|')}","fx":"${Object.keys(FX).join('|')}","transisi":"${Object.keys(TRANS).join('|')}",`
        + `"teks":[{"text":"","y":0-100,"size":3-10,"color":"#rrggbb","style":"none|box|highlight|outline|neon","anim":"fade|pop|up|type|bounce|zoom|slide"}],"note":"penjelasan singkat bahasa Indonesia"}.`);
      pushHistory(); const e = E(), vm = S.mode==='video';
      setAdjs(j.adj);
      if(j.crop in RATIOS) e.crop = j.crop;
      if(j.frame in FRAMES) e.frame = j.frame;
      if(vm && j.fx in FX) e.fx = j.fx;
      if(vm && j.transisi in TRANS) S.clips.forEach(c => c.tr = {type:j.transisi, dur:0.5});
      (Array.isArray(j.teks) ? j.teks : []).slice(0,5).forEach(t => {
        if(!t.text) return;
        e.texts.push({text:String(t.text), font:'Arial', color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:'#ffffff', size:num(t.size,6,2,20), x:50, y:num(t.y,80,5,95), bold:true, shadow:true, style:String(t.style||'none'),
          ...(vm ? {t0:0, t1:+total().toFixed(1), anim:t.anim in TEXT_ANIM ? t.anim : 'fade'} : {})});
        e.selText = e.texts.length-1;
      });
      out = String(j.note || 'Selesai. Pakai Undo kalau kurang cocok.'); fix = null;
    });
  },
  caption(){
    const p = $('#aiPlat').value;
    run('Menulis caption...', async () => {
      const j = await ask(`Buat caption ${p} bahasa Indonesia yang menarik untuk gambar ini: {"caption":"","hashtag":["#..."]}. Maksimal 10 hashtag.`);
      out = j.caption + '\n\n' + [].concat(j.hashtag || []).join(' '); fix = null;
    });
  },
  review(){
    run('Menilai karya...', async () => {
      const j = await ask(`Nilai komposisi, cahaya, dan warna gambar ini secara jujur: {"skor":1-10,"kelebihan":"","saran":"","adj":{${ADJ_INFO}}}. Bahasa Indonesia.`);
      out = `Skor ${j.skor}/10\nKelebihan: ${j.kelebihan}\nSaran: ${j.saran}`; fix = j.adj;
    });
  },
  applyFix(){ pushHistory(); setAdjs(fix); fix = null; renderPanel(); render(); },
  director(){
    if(S.clips.length<2) return toast('Butuh minimal 2 klip');
    run('AI menyusun cerita...', async () => {
      const n = Math.min(12,S.clips.length), c = document.createElement('canvas'); c.width = 960; c.height = Math.ceil(n/4)*135;
      const x = c.getContext('2d'); x.font = 'bold 28px Arial';
      S.clips.slice(0,n).forEach((k,i) => { const px = i%4*240, py = Math.floor(i/4)*135; x.drawImage(k.poster,px,py,240,135); x.fillStyle='#000'; x.fillRect(px,py,40,34); x.fillStyle='#fff'; x.fillText(i+1,px+6,py+27); });
      const j = await ask(`Gambar berisi ${n} klip bernomor. Susun urutan cerita terbaik: {"urutan":[nomor],"transisi":"${Object.keys(TRANS).join('|')}","judul":"maks 5 kata","note":""}. Bahasa Indonesia.`, c.toDataURL('image/jpeg',.85).split(',')[1]);
      const order = [...new Set(j.urutan)].filter(i => i>=1 && i<=n);
      if(order.length!==n) throw new Error('Urutan dari AI tidak lengkap, coba lagi');
      pushHistory(); S.clips = [...order.map(i => S.clips[i-1]), ...S.clips.slice(n)];
      if(j.transisi in TRANS) S.clips.forEach(k => k.tr = {type:j.transisi, dur:0.6});
      if(j.judul) E().texts.push({text:String(j.judul), font:'Georgia', color:'#ffffff', size:7, x:50, y:50, bold:true, shadow:true, t0:0, t1:Math.min(3,total()), anim:'zoom'});
      S.selClip = 0; S.T = 0; syncMedia(); out = String(j.note || 'Urutan klip sudah disusun'); fix = null;
    });
  },
  translate(){
    const lang = $('#aiLang').value;
    if(!E().texts.length) return toast('Belum ada teks/subtitle');
    run('Menerjemahkan...', async () => {
      const src = E().texts.map(t => t.text);
      const j = await ask(`Terjemahkan tiap string ke bahasa ${lang}, jumlah dan urutan tetap: ${JSON.stringify(src)}. Format {"teks":[]}.`);
      if(!Array.isArray(j.teks) || j.teks.length!==src.length) throw new Error('Jumlah terjemahan tidak cocok');
      pushHistory(); E().texts.forEach((t,i) => t.text = String(j.teks[i])); out = `${src.length} teks diterjemahkan`; fix = null;
    });
  },
  async portrait(){
    if(!needSrc()) return; const orig = S.src;
    await removeBg(); const cut = S.src; if(cut===orig) return;
    const c = document.createElement('canvas'); c.width = orig.width; c.height = orig.height;
    const x = c.getContext('2d'); x.filter = `blur(${Math.round(Math.max(c.width,c.height)/100)}px)`; x.drawImage(orig,0,0);
    x.filter = 'none'; x.drawImage(cut,0,0,c.width,c.height); S.src = c; render(); toast('Latar diburamkan');
  }
};
const CHIPS = ['Sinematik teal & orange','Cerah dan segar','Vintage film 90an','Poster promo + judul','Siap untuk Reels'];
const _ai = pAI;
pAI = () => {
  const photo = S.mode==='photo';
  return `<h3>Asisten AI</h3><div class="card hero"><b>Edit dengan perintah</b>
    <div class="chips">${CHIPS.map(c => `<button onclick="AI.cmd(this.textContent)">${c}</button>`).join('')}</div>
    <textarea id="aiCmd" class="inp" rows="3" placeholder="mis. buat hangat, rasio 9:16, tambah judul Diskon 50%">${esc(lastCmd)}</textarea>
    <button class="pri" onclick="AI.cmd()">Jalankan</button></div>
    ${out ? `<div class="card"><p style="white-space:pre-wrap;margin-top:0">${esc(out)}</p><button onclick="navigator.clipboard.writeText(this.previousElementSibling.textContent).then(()=>toast('Disalin'))">Salin</button> ${fix?'<button class="pri" onclick="AI.applyFix()">Terapkan perbaikan</button>':''}</div>` : ''}
    <div class="card"><b>Caption & hashtag</b><select id="aiPlat" class="inp"><option>Instagram</option><option>TikTok</option><option>YouTube</option><option>WhatsApp Status</option></select>
    <button onclick="AI.caption()">Buat caption</button> <button onclick="AI.review()">Nilai karya</button></div>
    ${photo ? `<div class="card"><b>Mode potret</b><p class="muted">Buramkan latar belakang, objek tetap tajam.</p><button onclick="AI.portrait()">Buramkan latar</button></div>`
      : `<div class="card"><b>Sutradara AI</b><p class="muted">Menyusun urutan klip, transisi, dan judul pembuka.</p><button onclick="AI.director()">Susun otomatis</button></div>`}
    <div class="card"><b>Terjemahkan teks</b><select id="aiLang" class="inp"><option>Inggris</option><option>Indonesia</option><option>Mandarin</option><option>Jepang</option><option>Arab</option></select><button onclick="AI.translate()">Terjemahkan semua</button></div>`
    + _ai().replace('<h3>AI Tools</h3>','<h3>Alat cepat</h3>').replace(/<b>🤖 Saran Edit AI[\s\S]*?(<details)/, '<b>Koneksi Gemini</b>$1');
};
setMode(S.mode);
})();
