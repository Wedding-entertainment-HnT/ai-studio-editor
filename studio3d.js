/* AI Studio Editor — Studio 3D Lokal. Muat setelah fase9.js. */
(() => {
  'use strict';

  const THREE_URL = 'https://esm.sh/three@0.170.0';
  const GLTF_URL = 'https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js';
  
  const assets3d = { raka: null, dina: null, preset: 'pagi' };
  const MAX_GLB_BYTES = 20 * 1024 * 1024;
  
  const SETS3D = {
    pagi: {
      name: 'Gudang Pagi',
      sky: 0x202b42, ambient: 0xfff2d7, ground: 0x64748b,
      ambientPower: 2.2, key: 0xffdb9a, keyPower: 3
    },
    malam: {
      name: 'Loading Malam',
      sky: 0x10182c, ambient: 0x9db9fb, ground: 0x253652,
      ambientPower: 1.45, key: 0xffc886, keyPower: 3.4
    }
  };
  
  function disposeModel(root) {
    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();
    const skeletons = new Set();
    const bitmaps = new Set();
  
    root.traverse(o => {
      if (o.geometry) geometries.add(o.geometry);
      if (o.skeleton) skeletons.add(o.skeleton);
      for (const m of [].concat(o.material || [])) {
        materials.add(m);
        for (const value of Object.values(m)) {
          if (value?.isTexture) textures.add(value);
        }
      }
    });
  
    textures.forEach(t => {
      const image = t.source?.data;
      if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) {
        bitmaps.add(image);
      }
      t.dispose();
    });
    bitmaps.forEach(b => b.close());
    materials.forEach(m => m.dispose());
    geometries.forEach(g => g.dispose());
    skeletons.forEach(s => s.dispose());
  }
  
  async function loadActor(T, file, x) {
    const data = await file.arrayBuffer();
    if (data.byteLength < 20 || new DataView(data).getUint32(0, true) !== 0x46546c67) {
      throw new Error(`${file.name} bukan file GLB yang valid.`);
    }
  
    const { GLTFLoader } = await import(GLTF_URL);
    const loader = new GLTFLoader(new T.LoadingManager());
  
    // Versi ini hanya menerima model mandiri: tekstur harus tertanam di GLB.
    loader.manager.setURLModifier(url => {
      if (/^(blob:|data:)/i.test(url)) return url;
      throw new Error('GLB merujuk aset eksternal. Ekspor ulang dengan tekstur tertanam.');
    });
  
    const gltf = await loader.parseAsync(data, '');
    const model = gltf.scene;
  
    try {
      const bounds = new T.Box3().setFromObject(model);
      const size = bounds.getSize(new T.Vector3());
      const center = bounds.getCenter(new T.Vector3());
  
      if (!Number.isFinite(size.y) || size.y <= 0 || size.y / Math.max(size.x, size.z) < 0.2) {
        throw new Error('Model tidak cocok untuk slot karakter. Gunakan model karakter berdiri.');
      }
  
      const scale = 1.98 / size.y;
      const fit = new T.Group();
      fit.scale.setScalar(scale);
      fit.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      fit.add(model);
  
      const root = new T.Group();
      root.position.x = x;
      root.add(fit);
  
      const mixer = new T.AnimationMixer(model);
      const find = names => gltf.animations.find(a => names.test(a.name));
      const idleClip = find(/idle|stand|diam/i);
      const talkClip = find(/talk|speak|gesture|bicara/i);
      const idle = idleClip ? mixer.clipAction(idleClip).play() : null;
      const talk = talkClip && talkClip !== idleClip
        ? mixer.clipAction(talkClip).play() : null;
  
      return {
        root,
        frame(t, active, direction) {
          root.rotation.y = direction * (active ? 0.12 : 0.25);
          // Tanpa animasi yang cocok, karakter tetap tampil dalam pose model.
          if (idle) idle.setEffectiveWeight(active && talk ? 0 : 1);
          if (talk) talk.setEffectiveWeight(active ? 1 : 0);
          mixer.setTime(t);
        },
        dispose() {
          mixer.stopAllAction();
          mixer.uncacheRoot(model);
          disposeModel(model);
        }
      };
    } catch (e) {
      disposeModel(model);
      throw e;
    }
  }
  const WIDTH = 960, HEIGHT = 540, FPS = 30, SECONDS = 6;
  let script3d = '';
  const audio3dFiles = new Map();
  
  function dialog3dKey(segment, i) {
    return JSON.stringify([i, segment.speaker, segment.dialogue]);
  }
  
  function render3dAudioSlots() {
    const host = $('#studio3dAudioSlots');
    if (!host) return;
  
    let segments;
    try {
      segments = build3dPlan(script3d).segments;
    } catch (e) {
      host.textContent = e.message;
      return;
    }
  
    host.innerHTML = segments.map((segment, i) => {
      const file = audio3dFiles.get(dialog3dKey(segment, i));
      const name = segment.speaker === 'raka' ? 'Raka' : 'Dina';
  
      return `<div class="row">
        <label for="studio3dAudio-${i}">${i + 1}. ${name}</label>
        <p class="muted">${esc(segment.dialogue)}</p>
        <input id="studio3dAudio-${i}" class="inp" type="file" accept="audio/*"
          onchange="STUDIO3D.audio(${i}, this)">
        <p class="muted">${file ? esc(file.name) : 'Tanpa suara'}</p>
        ${file ? `<button onclick="STUDIO3D.removeAudio(${i})">Hapus audio</button>` : ''}
      </div>`;
    }).join('');
  }
  
  async function prepare3dAudio(plan, context) {
    const segments = [];
    let duration = 0;
  
    for (const [i, segment] of plan.segments.entries()) {
      const file = audio3dFiles.get(dialog3dKey(segment, i));
      let buffer = null;
  
      if (file) {
        try {
          buffer = await context.decodeAudioData(await file.arrayBuffer());
        } catch {
          throw new Error(`Audio baris ${i + 1} tidak bisa dibaca. Coba MP3 atau WAV.`);
        }
      }
  
      const length = buffer
        ? Math.max(0.8, buffer.duration + 0.25)
        : segment.end - segment.start;
  
      segments.push({...segment, start: duration, end: duration + length, buffer});
      duration += length;
  
      if (duration > 60) {
        throw new Error('Total durasi dengan audio melebihi 60 detik. Bagi menjadi dua klip.');
      }
    }
  
    return {segments, duration: duration || plan.duration};
  }
  
  let libraryBusy = false;
  
    function build3dPlan(text) {
    const lines = text.split(/\r?\n/).map((text, i) => ({
      text: text.trim(), line: i + 1
    })).filter(x => x.text);

    if (lines.length > 12) {
      throw new Error('Maksimal 12 baris dialog per klip.');
    }

    let duration = 0;
    const segments = lines.map(({text, line}) => {
      const match = /^(raka|dina)\s*(?:\[\s*([a-z]+)\s*\]\s*)?:\s*(.+)$/i.exec(text);
      if (!match || !match[3].trim()) {
        throw new Error(`Baris ${line}: pakai Raka: dialog atau Dina [sedang]: dialog.`);
      }

      const shot = match[2]?.toLowerCase() || 'auto';
      if (!['auto', 'lebar', 'sedang', 'raka', 'dina'].includes(shot)) {
        throw new Error(`Baris ${line}: kamera "${shot}" tidak dikenal. Pilih lebar, sedang, raka, atau dina.`);
      }

      const dialogue = match[3].trim();
      if (dialogue.length > 120) {
        throw new Error(`Baris ${line}: maksimal 120 karakter. Pecah dialog yang panjang.`);
      }

      const speaker = match[1].toLowerCase();
      const start = duration;
      duration += Math.max(2.2, dialogue.split(/\s+/).length / 2.7 + 0.45);
      return {speaker, dialogue, shot, start, end: duration};
    });

    if (duration > 60) {
      throw new Error('Durasi maksimal 60 detik per klip. Bagi naskah jadi dua klip.');
    }

    return {segments, duration: duration || SECONDS};
  }
  
  // Database terpisah: tidak mengubah autosave proyek editor.
  async function studio3dLibrary(mode, data) {
    const db = await new Promise((resolve, reject) => {
      const req = indexedDB.open('aistudio-studio3d', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('presets');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('presets', mode);
        const store = tx.objectStore('presets');
        const req = mode === 'readwrite'
          ? store.put(data, 'utama') : store.get('utama');
  
        tx.oncomplete = () => resolve(req.result);
        tx.onabort = () => reject(tx.error || new Error('Penyimpanan dibatalkan.'));
        tx.onerror = () => reject(tx.error || new Error('Penyimpanan gagal.'));
      });
    } finally {
      db.close();
    }
  }
  
  async function save3dLibrary() {
    if (libraryBusy || working) return;
    libraryBusy = true;
    try {
      const config = {...assets3d, script: script3d};
      await studio3dLibrary('readwrite', config);
      toast('Model, suasana, dan naskah disimpan di browser ini.');
    } catch (e) {
      toast('Pustaka gagal disimpan: ' + e.message);
    } finally {
      libraryBusy = false;
    }
  }
  
  async function load3dLibrary() {
    if (libraryBusy || working) return;
    libraryBusy = true;
    try {
      const saved = await studio3dLibrary('readonly');
      if (!saved) return toast('Belum ada preset yang disimpan.');
      if (S.mode !== 'video' || S.tool !== 'studio3d') return;
  
      if (!confirm('Muat model, suasana, dan naskah tersimpan ke panel Studio 3D?')) {
        return;
      }
  
      assets3d.raka = saved.raka || null;
      assets3d.dina = saved.dina || null;
      assets3d.preset = Object.hasOwn(SETS3D, saved.preset) ? saved.preset : 'pagi';
      script3d = typeof saved.script === 'string' ? saved.script : '';
      audio3dFiles.clear();
      renderPanel();
      toast('Pustaka Studio 3D dimuat. Timeline tidak berubah.');
    } catch (e) {
      toast('Pustaka gagal dimuat: ' + e.message);
    } finally {
      libraryBusy = false;
    }
  }
  

  let threePromise;
  let preview = null;
  let working = false;

  function loadThree() {
    if (!threePromise) {
      threePromise = import(THREE_URL).catch(err => {
        threePromise = null;
        throw err;
      });
    }
    return threePromise;
  }

  async function makeStage(T, config = { ...assets3d }, plan = build3dPlan('')) {
    const look = SETS3D[config.preset] || SETS3D.pagi;
    const scene = new T.Scene();
    scene.background = new T.Color(look.sky);
    scene.fog = new T.Fog(look.sky, 13, 27);

    const camera = new T.PerspectiveCamera(40, WIDTH / HEIGHT, 0.1, 50);
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.style.cssText = 'display:block;width:100%;border-radius:8px';

    scene.add(new T.HemisphereLight(look.ambient, look.ground, look.ambientPower));
    const key = new T.DirectionalLight(look.key, look.keyPower);
    key.position.set(4, 8, 5);
    scene.add(key);

    const materials = new Map();
    const cube = new T.BoxGeometry(1, 1, 1);
    const sphere = new T.SphereGeometry(1, 20, 14);

    function mesh(parent, geom, color, sx, sy, sz, x, y, z) {
      if (!materials.has(color)) {
        materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.8 }));
      }
      const m = new T.Mesh(geom, materials.get(color));
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    }
    const box = (parent, ...args) => mesh(parent, cube, ...args);
    const ball = (parent, ...args) => mesh(parent, sphere, ...args);

    // Gudang: lantai, pintu loading, marka, dan rak.
    box(scene, 0x4b5563, 24, 0.2, 22, 0, -0.1, 0);
    box(scene, 0x29354a, 20, 7, 0.25, 0, 3.5, -5);
    box(scene, 0x121c2e, 5, 4.4, 0.12, 0, 2.2, -4.83);

    for (let i = 0; i < 10; i++) {
      box(scene, 0x46546b, 4.8, 0.035, 0.08, 0, 0.3 + i * 0.43, -4.73);
    }

    for (const x of [-4.1, 4.1]) {
      box(scene, 0xe9b949, 0.08, 0.015, 10, x * 0.54, 0.012, 0);
      for (const dx of [-1, 1]) {
        box(scene, 0x355276, 0.12, 3.6, 0.12, x + dx, 1.8, -3.4);
      }
      for (let level = 0; level < 3; level++) {
        const y = 0.45 + level * 1.05;
        box(scene, 0x355276, 2.15, 0.11, 0.85, x, y, -3.4);
        box(scene, 0xba7c4f, 0.8, 0.58, 0.7, x - 0.5, y + 0.35, -3.4);
        box(scene, 0xddab73, 0.68, 0.48, 0.7, x + 0.45, y + 0.29, -3.4);
      }
    }

    function character(x, jacket, skin) {
      const root = new T.Group();
      root.position.set(x, 0, 0);
      scene.add(root);

      for (const side of [-1, 1]) {
        box(root, 0x1d273a, 0.23, 0.65, 0.26, side * 0.15, 0.43, 0);
        box(root, 0x131823, 0.25, 0.14, 0.4, side * 0.15, 0.08, 0.07);
      }

      box(root, jacket, 0.65, 0.75, 0.4, 0, 1.09, 0);
      box(root, 0xf1c75b, 0.64, 0.08, 0.41, 0, 0.94, 0);

      const arms = [-1, 1].map(side => {
        const arm = new T.Group();
        arm.position.set(side * 0.42, 1.39, 0);
        root.add(arm);
        box(arm, jacket, 0.18, 0.46, 0.2, 0, -0.23, 0);
        ball(arm, skin, 0.085, 0.11, 0.085, 0, -0.49, 0);
        return arm;
      });

      const head = new T.Group();
      head.position.set(0, 1.73, 0);
      root.add(head);
      ball(head, skin, 0.235, 0.28, 0.22, 0, 0, 0);
      ball(head, 0xf2bf49, 0.26, 0.13, 0.24, 0, 0.16, 0);
      box(head, 0xe5ac30, 0.53, 0.055, 0.49, 0, 0.095, 0.025);

      for (const side of [-1, 1]) {
        ball(head, 0x202432, 0.026, 0.034, 0.022, side * 0.08, 0.02, 0.204);
      }
      const mouth = ball(head, 0x663b35, 0.052, 0.016, 0.019, 0, -0.09, 0.207);
      return { root, arms, head, mouth };
    }

    const raka = character(-0.84, 0x225583, 0xc68c62);
    const dina = character( 0.84, 0x237568, 0xe0a982);

    const imported = [];
    
    try {
      for (const [file, fallback, x] of [
        [config.raka, raka, -0.84],
        [config.dina, dina, 0.84]
      ]) {
        if (!file) continue;
    
        const actor = await loadActor(T, file, x);
        imported.push(actor);
        fallback.root.visible = false;
        scene.add(actor.root);
      }
    } catch (e) {
      imported.forEach(a => a.dispose());
      cube.dispose();
      sphere.dispose();
      materials.forEach(m => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      throw e;
    }
    
    const output = plan.segments.length ? document.createElement('canvas') : null;
    let outputCtx = null;
    
    if (output) {
      output.width = WIDTH;
      output.height = HEIGHT;
      output.style.cssText = renderer.domElement.style.cssText;
      outputCtx = output.getContext('2d');
    }
    
    function draw3dSubtitle(line) {
      const ctx = outputCtx;
      ctx.drawImage(renderer.domElement, 0, 0);
    
      const name = line.speaker === 'raka' ? 'Raka' : 'Dina';
      const text = `${name}: ${line.dialogue}`;
    
      ctx.font = '600 28px system-ui, sans-serif';
      const lines = [];
      let row = '';
    
      // Pecah berdasarkan lebar tampilan, termasuk kata yang terlalu panjang.
      for (const char of text) {
        if (row && ctx.measureText(row + char).width > WIDTH - 180) {
          lines.push(row.trim());
          row = char.trimStart();
        } else {
          row += char;
        }
      }
      if (row) lines.push(row.trim());
    
      const rowHeight = 35;
      const boxHeight = lines.length * rowHeight + 24;
      const y = HEIGHT - boxHeight - 22;
    
      ctx.fillStyle = 'rgba(12, 19, 34, 0.88)';
      ctx.fillRect(64, y, WIDTH - 128, boxHeight);
      ctx.fillStyle = '#d9bc7a';
      ctx.fillRect(64, y, 4, boxHeight);
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
    
      lines.forEach((value, i) => {
        ctx.fillText(value, WIDTH / 2, y + 12 + rowHeight * (i + 0.5));
      });
    }

    function frame(t) {
      const line = plan.segments.find(s => t < s.end) || plan.segments.at(-1);
      const first = line ? line.speaker === 'raka' : t < SECONDS / 2;


      for (const [c, active, direction] of [[raka, first, 1], [dina, !first, -1]]) {
        c.root.rotation.y = direction * (active ? 0.12 : 0.25);
        c.head.rotation.x = Math.sin(t * 5) * (active ? 0.08 : 0.025);
        c.mouth.scale.y = active ? 0.015 + Math.abs(Math.sin(t * 16)) * 0.027 : 0.012;
        c.arms[0].rotation.z = -0.12;
        c.arms[1].rotation.z = 0.12;
        c.arms[1].rotation.x = active ? -0.7 - Math.sin(t * 4) * 0.22 : 0;
      }

      const u = Math.min(1, t / plan.duration);
      const focus = line ? (first ? -0.52 : 0.52) : 0;
      
      camera.position.set(2.6 - u * 4.7 + focus * 0.5, 2.35, 6.6 - u * 0.9);
      camera.lookAt(focus, 1.12, -0.35);

      for (const actor of imported) {
        const left = actor.root.position.x < 0;
        actor.frame(t, left ? first : !first, left ? 1 : -1);
      } 
      renderer.render(scene, camera);
      if (outputCtx && line) draw3dSubtitle(line);
    }

    return {
      canvas: output || renderer.domElement,
      duration: plan.duration,
      presetName: look.name,
      frame,
      dispose() {
        imported.forEach(actor => actor.dispose());
        cube.dispose();
        sphere.dispose();
        materials.forEach(m => m.dispose());
        renderer.dispose();
        renderer.forceContextLoss();
      }
    };
  }

  function stopPreview() {
    if (!preview) return;
    const p = preview;
    preview = null;
    cancelAnimationFrame(p.raf);
    p.stage.dispose();
    p.host.replaceChildren();
  }

  async function showPreview() {
    stopPreview();
    const host = $('#studio3dPreview');
    if (!host || working) return;

    host.textContent = 'Menyiapkan adegan 3D…';
    try {
      const T = await loadThree();
      if (!host.isConnected || working) return;
      stopPreview();
      const plan = build3dPlan(script3d);
      const stage = await makeStage(T, { ...assets3d }, plan);
      if (!host.isConnected || working) {
        stage.dispose();
        return;
      }
      const p = { stage, host, raf: 0 };
      preview = p;
      host.replaceChildren(stage.canvas);
      const start = performance.now();

      function tick(now) {
        if (preview !== p) return;
        if (!host.isConnected) return stopPreview();
        stage.frame(((now - start) / 1000) % stage.duration);
        p.raf = requestAnimationFrame(tick);
      }
      p.raf = requestAnimationFrame(tick);
    } catch (e) {
      host.replaceChildren();
      toast('Preview 3D gagal: ' + e.message);
    }
  }

  async function recordStage(stage, audioContext, plan) {
    const canvas = stage?.canvas;
  
    if (!canvas || typeof stage.frame !== 'function') {
      throw new Error(
        'Adegan 3D belum siap. Cek await makeStage(T) dan nilai return makeStage().'
      );
    }
  
    if (!window.MediaRecorder || typeof canvas.captureStream !== 'function') {
      throw new Error('Browser belum mendukung rekam Canvas. Coba Chrome atau Edge desktop.');
    }

    const mimeType = (audioContext
      ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']
      : ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']
    ).find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('Rekaman WebM tidak didukung di browser ini.');

    stage.frame(0);
    const stream = canvas.captureStream(FPS);
    let raf = 0, timeout = 0, recorder;

    try {
      const destination = audioContext?.createMediaStreamDestination();
      if (destination) {
        destination.stream.getAudioTracks().forEach(track => stream.addTrack(track));
      }
      recorder = new MediaRecorder(stream, { mimeType });
      return await new Promise((resolve, reject) => {
        const chunks = [];
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onerror = e => reject(e.error || new Error('Rekaman 3D gagal.'));
        recorder.onstop = () => {
          if (!chunks.length) return reject(new Error('Rekaman 3D kosong.'));
          resolve(new File(chunks, `Studio 3D - ${stage.presetName}.webm`, {
            type: 'video/webm'
          }));
        };

        recorder.start();
        const start = performance.now();
        if (destination) {
          const audioStart = audioContext.currentTime;
        
          for (const segment of plan.segments) {
            if (!segment.buffer) continue;
            const source = audioContext.createBufferSource();
            source.buffer = segment.buffer;
            source.connect(destination);
            source.start(audioStart + segment.start);
          }
        }
        timeout = setTimeout(() => reject(new Error(
          'Render terlalu lama. Biarkan tab editor tetap terlihat saat merekam.'
        )), (stage.duration + 8) * 1000);

        function tick(now) {
          try {
            const t = (now - start) / 1000;
            stage.frame(Math.min(t, stage.duration));
            if (t >= stage.duration) recorder.stop();
            else raf = requestAnimationFrame(tick);
          } catch (e) {
            reject(e);
          }
        }
        raf = requestAnimationFrame(tick);
      });
    } finally {
      cancelAnimationFrame(raf);
      clearTimeout(timeout);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      stream.getTracks().forEach(track => track.stop());
    }
  }

  async function addToTimeline() {
    if (working || S.mode !== 'video') return;
    working = true;
    stopPreview();
    pause();
    busy(true, 'Merender adegan 3D… Biarkan tab ini tetap terbuka.');
    let stage, audioContext;
    
    try {
      const scriptPlan = build3dPlan(script3d);
      const hasAudio = scriptPlan.segments.some((segment, i) =>
        audio3dFiles.has(dialog3dKey(segment, i))
      );
    
      if (hasAudio) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) throw new Error('Browser belum mendukung audio lokal.');
        audioContext = new AudioContextClass();
        await audioContext.resume();
      }
    
      const plan = hasAudio
        ? await prepare3dAudio(scriptPlan, audioContext)
        : scriptPlan;
    
      const T = await loadThree();
      stage = await makeStage(T, {...assets3d}, plan);
      const file = await recordStage(stage, audioContext, plan);
      const clip = await makeVideoClip(file);


      if (S.mode !== 'video') {
        clip.el.remove();
        URL.revokeObjectURL(clip.url);
        return toast('Mode berubah. Buka mode Video untuk memasukkan klip.');
      }

      const start = S.clips.length
        ? total() - Math.min(
            S.clips.at(-1).tr.type === 'none' ? 0 : S.clips.at(-1).tr.dur,
            clipLen(S.clips.at(-1)) / 2,
            clipLen(clip) / 2
          )
        : 0;

      clip.mute = !hasAudio;
      clip.tr = { type: 'none', dur: 0 };
      pushHistory();
      S.clips.push(clip);
      S.selClip = S.clips.length - 1;
      S.T = start;
      setTool('clips');
      syncMedia();
      render();
      toast('Klip Studio 3D ditambahkan. Tekan Undo untuk membatalkan.');
    } catch (e) {
      console.error(e);
      toast('Studio 3D gagal: ' + e.message);
    } finally {
      stage?.dispose();
      if (audioContext) audioContext.close().catch(console.warn);
      working = false;
      busy(false);
    }
  }

  window.STUDIO3D = {
    preview: showPreview,
    stop: stopPreview,
    add: addToTimeline,
    script(value) {
      if (working) return;
      script3d = value;
      render3dAudioSlots();
    },
    
    audio(i, input) {
      if (working) return;
      const file = input.files?.[0];
      if (!file) return;
    
      if (file.size > 10 * 1024 * 1024) {
        input.value = '';
        return toast('Audio maksimal 10 MB per baris.');
      }
    
      const segment = build3dPlan(script3d).segments[i];
      if (!segment) return;
      audio3dFiles.set(dialog3dKey(segment, i), file);
      render3dAudioSlots();
    },
    
    removeAudio(i) {
      if (working) return;
      const segment = build3dPlan(script3d).segments[i];
      if (!segment) return;
      audio3dFiles.delete(dialog3dKey(segment, i));
      render3dAudioSlots();
    },

    saveLibrary: save3dLibrary,
    loadLibrary: load3dLibrary,
    
  
    upload(slot, input) {
      if (working || !['raka', 'dina'].includes(slot)) return;
      const file = input.files?.[0];
      if (!file) return;
  
      if (!/\.glb$/i.test(file.name) || file.size > MAX_GLB_BYTES) {
        input.value = '';
        return toast('Pilih file .glb dengan ukuran maksimal 20 MB.');
      }
  
      assets3d[slot] = file;
      renderPanel();
    },
  
    reset(slot) {
      if (working || !['raka', 'dina'].includes(slot)) return;
      assets3d[slot] = null;
      renderPanel();
    },
  
    preset(value) {
      if (working || !Object.hasOwn(SETS3D, value)) return;
      assets3d.preset = value;
      renderPanel();
    }
  };


  TOOLS.video.splice(2, 0, ['studio3d',
    '<svg viewBox="0 0 24 24"><path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/></svg>',
    'Studio 3D'
  ]);

  const basePanel = renderPanel;
  
  renderPanel = () => {
    stopPreview();
  
    if (S.mode !== 'video' || S.tool !== 'studio3d') {
      return basePanel();
    }
  
    $('#panel').innerHTML = `
      <h3>Studio 3D Lokal</h3>
  
      <div class="card">
        <b>Karakter &amp; suasana</b>
  
        <div class="row">
          <label for="studio3dPreset">Preset suasana</label>
          <select id="studio3dPreset" class="inp"
            onchange="STUDIO3D.preset(this.value)">
            ${Object.entries(SETS3D).map(([id, set]) => `
              <option value="${id}" ${assets3d.preset === id ? 'selected' : ''}>
                ${esc(set.name)}
              </option>
            `).join('')}
          </select>
        </div>
  
        ${['raka', 'dina'].map(slot => `
          <div class="row">
            <label for="studio3d-${slot}">
              ${slot === 'raka' ? 'Raka · kiri' : 'Dina · kanan'}
            </label>
            <p class="muted">${esc(assets3d[slot]?.name || 'Karakter bawaan')}</p>
            <input id="studio3d-${slot}" class="inp" type="file" accept=".glb"
              onchange="STUDIO3D.upload('${slot}', this)">
            ${assets3d[slot] ? `
              <button onclick="STUDIO3D.reset('${slot}')">Kembali ke bawaan</button>
            ` : ''}
          </div>
        `).join('')}
      </div>
  
      <div class="card">
        <b>Naskah &amp; pustaka</b>
  
        <div class="row">
          <label for="studio3dScript">Naskah dialog lokal</label>
          <textarea id="studio3dScript" class="inp" rows="5" maxlength="2000"
            placeholder="Raka: Barang sudah siap?&#10;Dina: Sudah. Tinggal cek surat jalan."
            oninput="STUDIO3D.script(this.value)">${esc(script3d)}</textarea>
            <details>
              <summary>Audio per baris dialog</summary>
              <p class="muted">Unggah MP3 atau WAV. Suara ikut klip saat dirender,
                tetapi tidak disimpan ke Pustaka.</p>
              <div id="studio3dAudioSlots"></div>
            </details>
          <p class="muted">
            Tulis satu pembicara per baris. Kosongkan untuk demo 6 detik.
            Kalau ada naskah, subtitle ikut masuk ke klip. Klip masih tanpa suara.
          </p>
        </div>
  
        <button onclick="STUDIO3D.saveLibrary()">Simpan Pustaka</button>
        <button onclick="STUDIO3D.loadLibrary()">Muat Pustaka</button>
      </div>
  
      <div class="card">
        <b>Preview &amp; timeline</b>
        <button onclick="STUDIO3D.preview()">Preview 3D</button>
        <button onclick="STUDIO3D.stop()">Stop</button>
        <div id="studio3dPreview" style="margin:10px 0"></div>
        <button class="pri" onclick="STUDIO3D.add()">Masukkan ke Timeline</button>
        <p class="muted">960 × 540 · tanpa API key. Three.js dimuat saat pertama dipakai.</p>
      </div>
    `;
    render3dAudioSlots();
    $('#timeline').style.display = S.clips.length ? 'block' : 'none';
  };

  setMode(S.mode);
})();
