/* AI Studio Editor — Fase 7: perbaikan wajah (diproses di browser). Muat SETELAH fase6.js. Created by Hizul Wahyudin */
(() => {
const CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const ids = s => s.split(' ').map(Number);
const OVAL = ids('10 338 297 332 284 251 389 356 454 323 361 288 397 365 379 378 400 377 152 148 176 149 150 136 172 58 132 93 234 127 162 21 54 103 67 109');
const EYES = [ids('33 7 163 144 145 153 154 155 133 173 157 158 159 160 161 246'), ids('362 382 381 380 374 373 390 249 263 466 388 387 386 385 384 398')];
const BROWS = [ids('70 63 105 66 107 55 65 52 53 46'), ids('300 293 334 296 336 285 295 282 283 276')];
const LIPS = ids('61 146 91 181 84 17 314 405 321 375 291 409 270 269 267 0 37 39 40 185');
const MOUTH = ids('78 95 88 178 87 14 317 402 318 324 308 415 310 311 312 13 82 81 80 191');
const ITEMS = [['smooth','Haluskan kulit'],['bright','Cerahkan wajah'],['eyes','Perjelas mata'],['big','Perbesar mata'],['teeth','Putihkan gigi'],['lips','Warna bibir']];
const ZERO = {smooth:0,bright:0,eyes:0,big:0,teeth:0,lips:0,color:'#c2185b'};
let detector = null, working = false;

async function detect(c){
  if(c._lm) return c._lm;
  if(!detector){
    const v = await import(CDN + '/vision_bundle.mjs');
    const files = await v.FilesetResolver.forVisionTasks(CDN + '/wasm');
    detector = await v.FaceLandmarker.createFromOptions(files, {baseOptions:{modelAssetPath:MODEL}, runningMode:'IMAGE', numFaces:5});
  }
  return c._lm = detector.detect(c).faceLandmarks.map(f => f.map(p => [p.x*c.width, p.y*c.height]));
}
const canvas = (w,h) => Object.assign(document.createElement('canvas'), {width:w, height:h});
const path = (x,f,list) => { x.beginPath(); list.forEach((i,n) => x[n?'lineTo':'moveTo'](f[i][0], f[i][1])); x.closePath(); };

// gambar "efek" hanya di area wajah tertentu, tepinya dihaluskan
function layer(out, effect, faces, add, cut, feather, alpha, blend='source-over'){
  if(!alpha) return;
  const m = canvas(out.width,out.height), x = m.getContext('2d');
  x.filter = `blur(${feather}px)`;
  faces.forEach(f => add.forEach(l => { path(x,f,l); x.fill(); }));
  x.globalCompositeOperation = 'destination-out';
  faces.forEach(f => cut.forEach(l => { path(x,f,l); x.fill(); }));
  const t = canvas(out.width,out.height), y = t.getContext('2d');
  effect(y); y.globalCompositeOperation = 'destination-in'; y.drawImage(m,0,0);
  const o = out.getContext('2d'); o.save(); o.globalAlpha = alpha; o.globalCompositeOperation = blend; o.drawImage(t,0,0); o.restore();
}
function enlarge(c, f, eye, k){
  const pts = eye.map(i => f[i]), cx = pts.reduce((a,p) => a+p[0],0)/pts.length, cy = pts.reduce((a,p) => a+p[1],0)/pts.length;
  const R = Math.round(Math.max(...pts.map(p => Math.hypot(p[0]-cx,p[1]-cy)))*1.8), S2 = R*2;
  const x = c.getContext('2d'), x0 = Math.round(cx)-R, y0 = Math.round(cy)-R;
  const src = x.getImageData(x0,y0,S2,S2), dst = x.createImageData(S2,S2); dst.data.set(src.data);
  for(let y=0;y<S2-1;y++) for(let i=0;i<S2-1;i++){
    const dx = i-R, dy = y-R, d = Math.hypot(dx,dy)/R; if(d>=1) continue;
    const z = 1 - k*(1-d)*(1-d), sx = R+dx*z, sy = R+dy*z, ix = sx|0, iy = sy|0, ax = sx-ix, ay = sy-iy, p = (iy*S2+ix)*4, q = (y*S2+i)*4;
    for(let ch=0;ch<4;ch++) dst.data[q+ch] = (src.data[p+ch]*(1-ax)+src.data[p+4+ch]*ax)*(1-ay) + (src.data[p+S2*4+ch]*(1-ax)+src.data[p+S2*4+4+ch]*ax)*ay;
  }
  x.putImageData(dst,x0,y0);
}
async function apply(vals){
  if(working || !needSrc()) return; working = true;
  const cur = S.src, base = cur._face ? cur._face.base : cur;
  busy(true,'Memproses wajah...');
  try{
    const faces = await detect(base);
    if(!faces.length) toast('Wajah tidak terdeteksi. Pakai foto yang lebih jelas.');
    else {
      const out = canvas(base.width,base.height); out.getContext('2d').drawImage(base,0,0);
      faces.forEach(f => {
        const w = Math.hypot(f[454][0]-f[234][0], f[454][1]-f[234][1]), soft = Math.max(1,w*0.02), one = [f];
        const fx = filter => y => { y.filter = filter; y.drawImage(base,0,0); y.filter = 'none'; };
        layer(out, fx(`blur(${Math.max(1,w*0.012)}px)`), one, [OVAL], [...EYES,...BROWS,LIPS], soft, vals.smooth/100*0.85);
        layer(out, fx('brightness(1.18) saturate(1.04)'), one, [OVAL], [], soft*3, vals.bright/100);
        layer(out, fx('contrast(1.35) brightness(1.12)'), one, EYES, [], soft/3, vals.eyes/100);
        layer(out, fx('saturate(0.35) brightness(1.22)'), one, [MOUTH], [], soft/4, vals.teeth/100);
        layer(out, y => { y.fillStyle = vals.color; y.fillRect(0,0,base.width,base.height); }, one, [LIPS], [MOUTH], soft/3, vals.lips/100*0.8, 'soft-light');
        if(vals.big) EYES.forEach(e => enlarge(out, f, e, vals.big/100*0.25));
      });
      out._face = {base, vals};
      S.src = out; render();
    }
  }catch(e){ console.error(e); toast('Perbaikan wajah gagal: ' + e.message); }
  busy(false); working = false; renderPanel();
}
const vals = () => ({...ZERO, ...(S.src && S.src._face ? S.src._face.vals : {})});
window.FACE = {
  set(k,v){ if(!needSrc()) return; pushHistory(); apply({...vals(), [k]: k==='color' ? v : +v}); },
  auto(){ if(!needSrc()) return; pushHistory(); apply({...vals(), smooth:45, bright:25, eyes:30, teeth:35}); },
  reset(){ if(!S.src || !S.src._face) return; pushHistory(); S.src = S.src._face.base; render(); renderPanel(); }
};
const panel = () => { const v = vals(); return `<h3>Perbaikan Wajah</h3>
  <div class="card hero"><button class="pri" style="width:100%" onclick="FACE.auto()">✨ Percantik otomatis</button></div>
  ${ITEMS.map(([k,l]) => `<div class="row"><label>${l}<span id="f_${k}">${v[k]}</span></label><input type="range" min="0" max="100" value="${v[k]}" oninput="setLbl('f_${k}',this.value)" onchange="FACE.set('${k}',this.value)"></div>`).join('')}
  <div class="row"><label>Pilihan warna bibir</label><input type="color" value="${v.color}" onchange="FACE.set('color',this.value)"></div>
  <button onclick="FACE.reset()">Reset wajah</button>
  <p class="muted">Tahan tombol Sebelum untuk membandingkan.</p>`; };
const _dp = drawPhoto;
drawPhoto = (c,cx,o) => {
  const cur = S.src; if(!S.compare || !cur || !cur._face) return _dp(c,cx,o);
  S.src = cur._face.base; const r = _dp(c,cx,o); S.src = cur; return r;
};
TOOLS.photo.splice(1,0,['face','🙂','Wajah']);
const _panel = renderPanel;
renderPanel = () => { if(S.tool!=='face') return _panel(); $('#panel').innerHTML = panel(); $('#timeline').style.display = 'none'; };
setMode(S.mode);
})();
