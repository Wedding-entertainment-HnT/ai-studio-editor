/* AI Studio Editor — Studio 3D Lokal. Muat setelah fase9.js. */
(() => {
  'use strict';

  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
  const WIDTH = 960, HEIGHT = 540, FPS = 30, SECONDS = 6;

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

  function makeStage(T) {
    const scene = new T.Scene();
    scene.background = new T.Color(0x202b42);
    scene.fog = new T.Fog(0x202b42, 13, 27);

    const camera = new T.PerspectiveCamera(40, WIDTH / HEIGHT, 0.1, 50);
    const renderer = new T.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.domElement.style.cssText = 'display:block;width:100%;border-radius:8px';

    scene.add(new T.HemisphereLight(0xfff2d7, 0x64748b, 2.2));
    const key = new T.DirectionalLight(0xffdb9a, 3);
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

    function frame(t) {
      const first = t < SECONDS / 2;

      for (const [c, active, direction] of [[raka, first, 1], [dina, !first, -1]]) {
        c.root.rotation.y = direction * (active ? 0.12 : 0.25);
        c.head.rotation.x = Math.sin(t * 5) * (active ? 0.08 : 0.025);
        c.mouth.scale.y = active ? 0.015 + Math.abs(Math.sin(t * 16)) * 0.027 : 0.012;
        c.arms[0].rotation.z = -0.12;
        c.arms[1].rotation.z = 0.12;
        c.arms[1].rotation.x = active ? -0.7 - Math.sin(t * 4) * 0.22 : 0;
      }

      const u = Math.min(1, t / SECONDS);
      camera.position.set(2.6 - u * 4.7, 2.35, 6.6 - u * 0.9);
      camera.lookAt(0, 1.12, -0.35);
      renderer.render(scene, camera);
    }

    return {
      canvas: renderer.domElement,
      frame,
      dispose() {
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
      const stage = makeStage(T);
      const p = { stage, host, raf: 0 };
      preview = p;
      host.replaceChildren(stage.canvas);
      const start = performance.now();

      function tick(now) {
        if (preview !== p) return;
        if (!host.isConnected) return stopPreview();
        stage.frame(((now - start) / 1000) % SECONDS);
        p.raf = requestAnimationFrame(tick);
      }
      p.raf = requestAnimationFrame(tick);
    } catch (e) {
      host.replaceChildren();
      toast('Preview 3D gagal: ' + e.message);
    }
  }

  async function recordStage(stage) {
    if (!window.MediaRecorder || !stage.canvas.captureStream) {
      throw new Error('Browser belum mendukung rekam Canvas. Coba Chrome atau Edge desktop.');
    }

    const mimeType = ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error('Rekaman WebM tidak didukung di browser ini.');

    stage.frame(0);
    const stream = stage.canvas.captureStream(FPS);
    let raf = 0, timeout = 0, recorder;

    try {
      recorder = new MediaRecorder(stream, { mimeType });
      return await new Promise((resolve, reject) => {
        const chunks = [];
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        recorder.onerror = e => reject(e.error || new Error('Rekaman 3D gagal.'));
        recorder.onstop = () => {
          if (!chunks.length) return reject(new Error('Rekaman 3D kosong.'));
          resolve(new File(chunks, 'Studio 3D - Gudang Pagi.webm', {
            type: 'video/webm'
          }));
        };

        recorder.start();
        const start = performance.now();
        timeout = setTimeout(() => reject(new Error(
          'Render terlalu lama. Biarkan tab editor tetap terlihat saat merekam.'
        )), (SECONDS + 8) * 1000);

        function tick(now) {
          try {
            const t = (now - start) / 1000;
            stage.frame(Math.min(t, SECONDS));
            if (t >= SECONDS) recorder.stop();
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
    let stage;

    try {
      const T = await loadThree();
      stage = makeStage(T);
      const file = await recordStage(stage);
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

      clip.mute = true;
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
      working = false;
      busy(false);
    }
  }

  window.STUDIO3D = { preview: showPreview, stop: stopPreview, add: addToTimeline };

  TOOLS.video.splice(2, 0, ['studio3d',
    '<svg viewBox="0 0 24 24"><path d="m12 3 9 5v8l-9 5-9-5V8zM3 8l9 5 9-5M12 13v8"/></svg>',
    'Studio 3D'
  ]);

  const basePanel = renderPanel;
  renderPanel = () => {
    stopPreview();
    if (S.mode !== 'video' || S.tool !== 'studio3d') return basePanel();

    $('#panel').innerHTML = `
      <h3>Studio 3D Lokal</h3>
      <div class="card">
        <b>Gudang Pagi</b>
        <p class="muted">Raka dan Dina · 6 detik · 960 × 540 · tanpa suara</p>
        <button onclick="STUDIO3D.preview()">Preview 3D</button>
        <button onclick="STUDIO3D.stop()">Stop</button>
        <div id="studio3dPreview" style="margin:10px 0"></div>
        <button class="pri" onclick="STUDIO3D.add()">Masukkan ke Timeline</button>
        <p class="muted">Tidak perlu API key. Three.js dimuat saat pertama dipakai.</p>
      </div>`;
    $('#timeline').style.display = S.clips.length ? 'block' : 'none';
  };

  setMode(S.mode);
})();
