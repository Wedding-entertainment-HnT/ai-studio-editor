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
      : `<div class="card"><b>Sutradara AI</b><p class="muted">Menyusun urutan klip, transisi, dan judul pembuka.</p><button onclick="AI.director()">Susun otomatis</button><button class="pri" onclick="DIR6.generate()">Bandingkan 3 versi</button><div id="dir6Results"></div></div>`}
    <div class="card"><b>Terjemahkan teks</b><select id="aiLang" class="inp"><option>Inggris</option><option>Indonesia</option><option>Mandarin</option><option>Jepang</option><option>Arab</option></select><button onclick="AI.translate()">Terjemahkan semua</button></div>`
    + _ai().replace('<h3>AI Tools</h3>','<h3>Alat cepat</h3>').replace(/<b>🤖 Saran Edit AI[\s\S]*?(<details)/, '<b>Koneksi Gemini</b>$1');
};
/* ===== Sutradara AI — 3 versi edit ===== */
const DIR6_NAMES = {
  hook: 'Hook Cepat',
  story: 'Alur Cerita',
  premium: 'Premium'
};

let dir6Result = null;
let dir6Preview = null;
let dir6Working = false;

const dir6Signature = () => JSON.stringify(S.clips.map(c => [
  c.id, c.in, c.out, c.speed, c.dur, c.tr?.type, c.tr?.dur
]));

function dir6Stop() {
  if (!dir6Preview) return;
  const p = dir6Preview;
  dir6Preview = null;
  clearTimeout(p.timer);
  if (p.video) {
    p.video.pause();
    p.video.removeAttribute('src');
    p.video.load();
  }
  if (p.host.isConnected) p.host.replaceChildren();
}

function dir6Show() {
  const host = $('#dir6Results');
  if (!host) return;
  if (!dir6Result || dir6Result.signature !== dir6Signature()) {
    host.replaceChildren();
    return;
  }
  host.innerHTML = dir6Result.versions.map((v, i) => `
    <div class="card">
      <b>${DIR6_NAMES[v.key]} · ${v.duration.toFixed(1)} dtk</b>
      <p class="muted">${esc(v.reason)}</p>
      <p class="muted">Urutan: ${v.order.map(j => j + 1).join(' → ')}</p>
      <button onclick="DIR6.preview(${i})">▶ Preview</button>
      <button onclick="DIR6.apply(${i})">Terapkan</button>
      <div id="dir6Preview${i}"></div>
    </div>`).join('');
}

function dir6Validate(data, source) {
  if (!Array.isArray(data?.versions) || data.versions.length !== 3) {
    throw new Error('Gemini belum mengembalikan tiga versi lengkap. Coba lagi.');
  }

  const versions = Object.keys(DIR6_NAMES).map(key => {
    const v = data.versions.find(x => x?.key === key);
    const seen = new Set();

    if (!Array.isArray(v?.clips) || v.clips.length !== source.length) {
      throw new Error(`Daftar klip ${DIR6_NAMES[key]} tidak lengkap.`);
    }

    const order = [];
    const clips = v.clips.map((p, i) => {
      const j = p?.clip - 1;
      if (!Number.isInteger(p?.clip) || !source[j] || seen.has(j)) {
        throw new Error(`Nomor klip ${DIR6_NAMES[key]} tidak valid.`);
      }
      seen.add(j);
      order.push(j);

      const c = source[j], len = clipLen(c);
      const min = Math.min(0.4, len);
      const start = isVid(c) && Number.isFinite(p.start)
        ? clamp(p.start, 0, len - min) : 0;
      const end = Number.isFinite(p.end)
        ? clamp(p.end, start + min, len) : len;
      const type = i < source.length - 1 && Object.hasOwn(TRANS, p.transition)
        ? p.transition : 'none';

      return {
        ...c,
        ...(isVid(c)
          ? {in: c.in + start * c.speed, out: Math.min(c.out, c.in + end * c.speed)}
          : {dur: end}),
        tr: {type, dur: type === 'none' ? 0 : 0.35}
      };
    });

    const duration = clips.reduce((sum, c, i) => {
      const next = clips[i + 1];
      const overlap = next && c.tr.type !== 'none'
        ? Math.min(c.tr.dur, clipLen(c) / 2, clipLen(next) / 2) : 0;
      return sum + clipLen(c) - overlap;
    }, 0);

    return {key, order, clips, duration, reason: String(v.reason || '').slice(0, 350)};
  });

  const editKey = v => JSON.stringify(v.clips.map(c => [
    c.id, c.in?.toFixed(2), c.out?.toFixed(2), c.dur?.toFixed(2), c.tr.type
  ]));
  if (new Set(versions.map(editKey)).size !== 3) {
    throw new Error('Gemini memberi versi edit yang sama. Coba lagi.');
  }

  return versions;
}

window.DIR6 = {
  async generate() {
    if (dir6Working || S.mode !== 'video') return;
    if (S.clips.length < 2 || S.clips.length > 12) {
      return toast('Gunakan 2–12 klip untuk membandingkan versi.');
    }
    dir6Stop();
    const signature = dir6Signature();
    const source = cloneClips(S.clips);

    dir6Working = true;
    try {
      await run('Menyusun 3 versi edit...', async () => {
        const sheet = document.createElement('canvas');
        sheet.width = 960;
        sheet.height = Math.ceil(source.length / 4) * 135;
        const ctx = sheet.getContext('2d');
        ctx.font = 'bold 22px Arial';

        source.forEach((c, i) => {
          const x = (i % 4) * 240, y = Math.floor(i / 4) * 135;
          ctx.fillStyle = '#141c2f';
          ctx.fillRect(x, y, 240, 135);
          if (c.poster?.width && c.poster?.height) {
            const k = Math.min(240 / c.poster.width, 135 / c.poster.height);
            const w = c.poster.width * k, h = c.poster.height * k;
            ctx.drawImage(c.poster, x + (240 - w) / 2, y + (135 - h) / 2, w, h);
          }
          ctx.fillStyle = '#141c2f';
          ctx.fillRect(x, y, 42, 30);
          ctx.fillStyle = '#fff';
          ctx.fillText(i + 1, x + 6, y + 23);
        });

        const info = source.map((c, i) => ({
          clip: i + 1,
          type: isVid(c) ? 'video' : 'foto',
          duration: clipLen(c)
        }));

        const data = await ask(
          `Kamu editor video. Nilai thumbnail bernomor dan metadata ini: ${JSON.stringify(info)}.
Buat tiga versi yang benar-benar berbeda: hook (pembuka kuat dan ritme cepat),
story (alur jelas), premium (visual terbaik diberi waktu dan transisi lembut).
Untuk tiap versi pakai semua klip tepat sekali. start dan end dalam detik relatif
terhadap awal klip yang sudah dipotong, 0 <= start < end <= duration.
Untuk foto, start selalu 0. Pilih transition dari: ${Object.keys(TRANS).join(', ')}.
Jangan mengklaim tahu isi dialog atau momen di luar thumbnail. Beri alasan
singkat dalam Bahasa Indonesia, terutama kenapa klip pertama dipilih.
Format: {"versions":[{"key":"hook","reason":"...","clips":[{"clip":1,"start":0,"end":2,"transition":"none"}]}]}.
Sertakan juga key "story" dan "premium" di array yang sama.`,
          sheet.toDataURL('image/jpeg', 0.82).split(',')[1]
        );

        if (S.mode !== 'video' || signature !== dir6Signature()) {
          return toast('Timeline sudah berubah. Buat ulang saran AI.');
        }
        dir6Result = {signature, versions: dir6Validate(data, source)};
      });
    } finally {
      dir6Working = false;
      dir6Show();
    }
  },

  preview(i) {
    const v = dir6Result?.versions[i];
    const host = $(`#dir6Preview${i}`);
    if (!v || !host || dir6Result.signature !== dir6Signature()) {
      return toast('Timeline sudah berubah. Buat ulang saran AI.');
    }

    dir6Stop();
    const p = {host, timer: null, video: null};
    dir6Preview = p;

    const stop = document.createElement('button');
    stop.textContent = '■ Stop preview';
    stop.onclick = dir6Stop;
    const media = document.createElement('div');
    host.replaceChildren(stop, media);

    const alive = () => dir6Preview === p && host.isConnected;
    const fail = () => {
      if (alive()) toast('Preview klip gagal dimuat.');
      if (dir6Preview === p) dir6Stop();
    };

    function play(j) {
      if (!alive() || j >= v.clips.length) {
        if (dir6Preview === p) dir6Stop();
        return;
      }

      clearTimeout(p.timer);
      if (p.video) {
        p.video.pause();
        p.video.removeAttribute('src');
        p.video.load();
        p.video = null;
      }
      media.replaceChildren();
      const c = v.clips[j];
      const label = document.createElement('p');
      label.className = 'muted';
      label.textContent = `Klip ${v.order[j] + 1} · ${j + 1}/${v.clips.length}`;
      media.append(label);

      if (!isVid(c)) {
        const cv = document.createElement('canvas');
        const k = Math.min(1, 360 / c.w, 220 / c.h);
        cv.width = Math.max(1, Math.round(c.w * k));
        cv.height = Math.max(1, Math.round(c.h * k));
        cv.style.maxWidth = '100%';
        cv.getContext('2d').drawImage(c.el, 0, 0, cv.width, cv.height);
        media.append(cv);
        p.timer = setTimeout(() => play(j + 1), clipLen(c) * 1000);
        return;
      }

      const video = document.createElement('video');
      p.video = video;
      video.muted = true;
      video.playsInline = true;
      video.style.cssText = 'width:100%;max-height:220px;background:#000';
      media.append(video);

      const active = () => alive() && p.video === video;
      const next = () => { if (active()) play(j + 1); };
      video.onerror = () => { if (active()) fail(); };
      video.onended = next;
      video.onloadedmetadata = () => {
        if (!active()) return;
        video.currentTime = c.in;
        video.playbackRate = c.speed;
        video.play().catch(() => { if (active()) fail(); });
      };
      video.ontimeupdate = () => {
        if (active() && video.currentTime >= c.out - 0.03) next();
      };
      p.timer = setTimeout(() => {
        if (!active()) {
          if (dir6Preview === p) dir6Stop();
          return;
        }
        if (video.currentTime < c.out - 0.1) fail();
        else next();
      }, clipLen(c) * 1000 + 12000);
      video.src = c.url;
    }

    play(0);
  },

  apply(i) {
    const v = dir6Result?.versions[i];
    if (S.mode !== 'video' || !v || dir6Result.signature !== dir6Signature()) {
      return toast('Timeline sudah berubah. Buat ulang saran AI.');
    }

    // Jangan geser cerita tanpa ikut menggeser teks atau rekaman yang terkunci waktu.
    if (E().texts.length || S.vos?.length || S.vo) {
      return toast('Timeline punya teks atau voice-over. Preview bisa, tetapi Terapkan belum didukung untuk timeline ini.');
    }

    dir6Stop();
    pause();
    pushHistory();
    S.clips = cloneClips(v.clips);
    S.selClip = 0;
    S.T = 0;
    dir6Result = null;
    renderPanel();
    syncMedia();
    render();
    toast(`${DIR6_NAMES[v.key]} diterapkan. Tekan Undo untuk kembali.`);
  }
};

// Hentikan preview saat panel dirender ulang; tampilkan lagi kartu yang masih valid.
const dir6BasePanel = renderPanel;
renderPanel = () => {
  dir6Stop();
  dir6BasePanel();
  dir6Show();
};
setMode(S.mode);
})();
