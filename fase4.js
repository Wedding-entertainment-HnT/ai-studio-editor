/* AI Studio Editor — Fase 4. Muat SETELAH script utama. Created by Hizul Wahyudin */
(() => {
/* ===== 1. Shadow, Highlight, Ketajaman, Grain (WebGL) ===== */
const EXTRA = {shadows:0, highlights:0, sharpen:0, grain:0};
[DEF_ADJ, S.ed.photo.adj, S.ed.video.adj].forEach(a => Object.assign(a, EXTRA));
SLIDERS.push(['shadows','Shadow',-100,100], ['highlights','Highlight',-100,100], ['sharpen','Ketajaman',0,100], ['grain','Grain',0,100]);

const gc = document.createElement('canvas');
const gl = gc.getContext('webgl', {premultipliedAlpha:false, preserveDrawingBuffer:true});
let U = {}, curAdj = DEF_ADJ, seed = 0;
if(gl){
  const prog = gl.createProgram();
  const add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); };
  add(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}');
  add(gl.FRAGMENT_SHADER, `precision mediump float;varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float sh,hi,sp,gr,seed,gs;
  void main(){
    vec4 c=texture2D(t,v);
    vec3 n=texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb;
    vec3 r=c.rgb+(c.rgb*4.-n)*sp;
    float l=dot(r,vec3(.2126,.7152,.0722));
    r+=sh*.35*(1.-smoothstep(0.,.6,l))+hi*.35*smoothstep(.4,1.,l);
    vec2 q=mod(floor(gl_FragCoord.xy/gs)+seed*17.,289.);
    r+=(fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453)-.5)*gr*.3;
    gl_FragColor=vec4(clamp(r,0.,1.),c.a);
  }`);
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE));
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR));
  ['px','sh','hi','sp','gr','seed','gs'].forEach(n => U[n] = gl.getUniformLocation(prog,n));
}
function applyPro(cx,W,H,a){
  if(!gl || !(a.shadows || a.highlights || a.sharpen || a.grain)) return;
  if(Math.max(W,H) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return;
  if(gc.width!==W) gc.width=W; if(gc.height!==H) gc.height=H;
  if(gl.drawingBufferWidth!==W || gl.drawingBufferHeight!==H) return;
  gl.viewport(0,0,W,H);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,cx.canvas);
  gl.uniform2f(U.px,1/W,1/H); gl.uniform1f(U.sh,a.shadows/100); gl.uniform1f(U.hi,a.highlights/100);
  gl.uniform1f(U.sp,a.sharpen/100*.8); gl.uniform1f(U.gr,a.grain/100);
  gl.uniform1f(U.seed,seed); gl.uniform1f(U.gs,Math.max(1,Math.min(W,H)/1080));
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  cx.save(); cx.setTransform(1,0,0,1,0,0); cx.filter='none'; cx.globalCompositeOperation='copy'; cx.drawImage(gc,0,0); cx.restore();
}
const _photo = drawPhoto, _video = drawVideoFrame, _vig = drawVignette;
drawPhoto = (c,cx,o={}) => { curAdj = o.adj || E().adj; seed = 0; return _photo(c,cx,o); };
drawVideoFrame = (c,cx,o={}) => { curAdj = o.adj || E().adj; seed = Math.floor((o.T ?? S.T)*24)%100; return _video(c,cx,o); };
drawVignette = (cx,W,H,v) => { applyPro(cx,W,H,curAdj); _vig(cx,W,H,v); };

/* ===== 2. Template ===== */
const T = (text,y,size,color='#ffffff',font='Arial',at='all') => ({text,y,size,color,font,at});
const TPL = {
  'Reels Promo':{crop:'9:16',look:'Vivid',tr:'slide',texts:[T('PROMO SPESIAL',14,6,'#ffe14d','Impact','start'),T('Cek sekarang!',82,4,'#ffffff','Arial','end')]},
  'TikTok Hook':{crop:'9:16',look:'Drama',tr:'flash',texts:[T('Tunggu sampai akhir 👀',18,4,'#ffffff','Trebuchet MS','start'),T('Follow untuk lanjutannya',78,3.5,'#22d3ee','Arial','end')]},
  'Story Quote':{crop:'9:16',look:'Pudar',tr:'fade',frame:'double',texts:[T('“Tulis kutipanmu”',48,4.5,'#ffffff','Georgia'),T('— Nama kamu',56,2.8,'#ffffff','Georgia')]},
  'Story Vlog':{crop:'9:16',look:'Hangat',tr:'wipe',texts:[T('A day in my life ✨',16,4.5,'#ffffff','Georgia','start')]},
  'Feed 4:5':{crop:'4:5',look:'Sinematik',tr:'dip',frame:'polaroid',texts:[T('Momen hari ini',94,4,'#222222','Georgia')]}
};
function pTpl(){
  return `<h3>Template Siap Pakai</h3><div class="grid">${Object.keys(TPL).map(n=>`<button data-tpl="${n}">${n}</button>`).join('')}</div>
    <p class="muted" style="margin-top:10px">Teks template bisa diubah di menu Teks.</p>`;
}
function applyTpl(n){
  if(!needSrc()) return; const t = TPL[n]; pushHistory(); const e = E(), vm = S.mode==='video';
  Object.assign(e, {crop:t.crop, adj:{...DEF_ADJ,...PRESETS[t.look]}, frame:t.frame||'none', frameC:'#ffffff'});
  e.texts = e.texts.filter(x => !x.tpl);
  if(vm) S.clips.forEach(c => c.tr = {type:t.tr, dur:0.5});
  const end = vm ? total() : 0;
  t.texts.forEach(({at,...x}) => {
    const o = {...x, x:50, bold:true, shadow:x.color!=='#222222', tpl:true};
    if(vm) Object.assign(o, {t0: at==='end' ? Math.max(0,end-3) : 0, t1: at==='start' ? Math.min(3,end) : end, anim:'pop'});
    e.texts.push(o);
  });
  e.selText = e.texts.length-1; render(); toast('Template ' + n + ' diterapkan');
}
TOOLS.photo.splice(2,0,['tpl','📋','Template']); TOOLS.video.splice(3,0,['tpl','📋','Template']);
const _panel = renderPanel;
renderPanel = () => {
  if(S.tool!=='tpl') return _panel();
  $('#panel').innerHTML = pTpl(); $('#timeline').style.display = S.mode==='video' && S.clips.length ? 'block' : 'none';
};
$('#panel').addEventListener('click', e => { const n = e.target.dataset.tpl; if(n) applyTpl(n); });

/* ===== 3. Voice-over & Equalizer ===== */
const voEl = new Audio(); let mic = null;
const EQ = {low:0, mid:0, high:0}; let eqNodes = null;
function eqChain(){
  if(eqNodes) return eqNodes.low;
  const mk = type => Object.assign(audioCtx.createBiquadFilter(), {type});
  eqNodes = {};
  [['low','lowshelf',200],['mid','peaking',1500],['high','highshelf',5000]].forEach(([k,type,f]) => {
    const n = mk(type); n.frequency.value = f; n.gain.value = EQ[k]; eqNodes[k] = n;
  });
  eqNodes.low.connect(eqNodes.mid); eqNodes.mid.connect(eqNodes.high);
  eqNodes.high.connect(audioCtx.destination); eqNodes.high.connect(audioDest);
  return eqNodes.low;
}
route = el => {
  if(!audioCtx || el._gain) return;
  const s = audioCtx.createMediaElementSource(el); el._gain = audioCtx.createGain();
  s.connect(el._gain); el._gain.connect(eqChain());
};
window.setEq = (k,v) => { EQ[k] = +v; if(eqNodes) eqNodes[k].gain.value = +v; setLbl('eq_'+k, v+' dB'); };
window.eqPreset = (l,m,h) => { setEq('low',l); setEq('mid',m); setEq('high',h); renderPanel(); };
window.toggleVO = async () => {
  if(mic) return pause();
  if(!S.clips.length) return toast('Tambahkan klip dulu');
  pause(); ensureAudio();
  let stream;
  try{ stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:true}}); }
  catch(e){ return toast('Izin mikrofon ditolak / tidak tersedia'); }
  if(S.T >= total()-0.05) S.T = 0;
  const start = S.T, chunks = [], rec = new MediaRecorder(stream);
  rec.ondataavailable = e => chunks.push(e.data);
  rec.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    try{
      const buf = await audioCtx.decodeAudioData(await new Blob(chunks).arrayBuffer());
      S.vo = {url:'data:audio/wav;base64,'+wavB64(buf,0,buf.duration), dur:buf.duration, start, vol:100, duck:true};
      toast('Voice-over tersimpan');
    }catch(e){ toast('Rekaman gagal diproses'); }
    renderPanel();
  };
  mic = rec; rec.start(); togglePlay(); renderPanel();
};
const _pause = pause;
pause = () => { voEl.pause(); const r = mic; mic = null; if(r) r.stop(); _pause(); };
const _sync = syncMedia;
syncMedia = () => {
  _sync(); const v = S.vo; if(scanning || !v || mic) return voEl.pause();
  if(voEl._url!==v.url){ voEl.src = v.url; voEl._url = v.url; }
  route(voEl); setGain(voEl, v.vol/100);
  const t = S.T - v.start;
  if(!S.playing || t<0 || t>=v.dur) return voEl.pause();
  if(voEl.paused){ voEl.currentTime = t; voEl.play().catch(()=>{}); }
  if(v.duck && S.music){ if(musicEl._gain) musicEl._gain.gain.value *= 0.3; else musicEl.volume *= 0.3; }
};
const _audio = pAudio;
pAudio = () => {
  const v = S.vo;
  return `<h3>Voice-over</h3><div class="card"><p class="muted">Rekaman mulai dari posisi playhead. Pakai headset agar suara video tidak ikut terekam.</p>
    <button class="pri" onclick="toggleVO()">${mic?'⏹ Stop rekam':'🎙 Rekam suara'}</button>
    ${v ? `<p class="muted">Mulai ${fmt(v.start)}, durasi ${fmt(v.dur)}</p>
    ${rng('Volume suara','vo_vol',0,200,1,v.vol,`S.vo.vol=+this.value;setLbl('vo_vol',this.value+'%')`,x=>x+'%')}
    <label><input type="checkbox" ${v.duck?'checked':''} onchange="S.vo.duck=this.checked"> Kecilkan musik saat suara</label><br>
    <button onclick="S.vo=null;renderPanel()">Hapus voice-over</button>` : ''}</div>
    <h3>Equalizer</h3><div class="card">${[['low','Bass'],['mid','Mid'],['high','Treble']].map(([k,l]) => rng(l,'eq_'+k,-12,12,1,EQ[k],`setEq('${k}',this.value)`,x=>x+' dB')).join('')}
    <button onclick="eqPreset(0,0,0)">Normal</button> <button onclick="eqPreset(-4,5,2)">Suara jelas</button> <button onclick="eqPreset(7,0,0)">Bass boost</button></div>` + _audio();
};

/* ===== 4. PWA ===== */
const head = (tag,attr) => document.head.appendChild(Object.assign(document.createElement(tag), attr));
if(!hasGAS() && 'serviceWorker' in navigator){
  head('link',{rel:'manifest', href:'manifest.webmanifest'});
  head('link',{rel:'apple-touch-icon', href:'icon-192.png'});
  head('meta',{name:'theme-color', content:'#171a21'});
  navigator.serviceWorker.register('sw.js').catch(console.warn);
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    const b = Object.assign(document.createElement('button'), {textContent:'📲 Install'});
    b.onclick = () => { e.prompt(); b.remove(); };
    $('header .sp').after(b);
  });
}
setMode(S.mode);
})();
