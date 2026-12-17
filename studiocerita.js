/* Studio Cerita — 3 adegan vertikal dengan narasi lokal */
(() => {
  const W = 720, H = 1280, FPS = 30;
  const scenes = Array.from({length: 3}, () => ({
    image: null, voice: null, caption: ''
  }));

  let running = false;

  function canvasFrame(canvas, image, caption) {
    const cx = canvas.getContext('2d');
    const k = Math.max(W / image.width, H / image.height);
    const w = image.width * k, h = image.height * k;

    cx.imageSmoothingQuality = 'high';
    cx.drawImage(image, (W - w) / 2, (H - h) / 2, w, h);

    const text = caption.trim().replace(/\s+/g, ' ');
    if (!text) return;

    cx.font = '600 36px system-ui, sans-serif';
    const lines = [];
    let line = '';

    // Pecah juga kata panjang agar teks tidak melewati tepi.
    for (const ch of text) {
      if (line && cx.measureText(line + ch).width > W - 144) {
        lines.push(line.trimEnd());
        line = ch.trimStart();
      } else {
        line += ch;
      }
    }
    if (line) lines.push(line);

    const lineH = 46;
    const boxH = lines.length * lineH + 28;
    const y = Math.round(H * .79) - boxH;

    cx.fillStyle = 'rgba(12, 18, 30, .86)';
    cx.fillRect(50, y, W - 100, boxH);
    cx.fillStyle = '#fff';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    lines.forEach((row, i) => {
      cx.fillText(row, W / 2, y + 14 + lineH * (i + .5));
    });
  }

  async function prepare(ctx, scene, i) {
    if (!scene.image || !scene.voice) {
      throw new Error(`Adegan ${i + 1}: pilih gambar dan rekaman narator.`);
    }

    let voice;
    try {
      voice = await ctx.decodeAudioData(await scene.voice.arrayBuffer());
    } catch {
      throw new Error(`Adegan ${i + 1}: audio tidak terbaca. Coba MP3 atau WAV.`);
    }

    if (!(voice.duration > 0) || voice.duration > 30) {
      throw new Error(`Adegan ${i + 1}: durasi narasi maksimal 30 detik.`);
    }

    const image = await loadImageCanvas(scene.image, 1920);
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    canvasFrame(canvas, image, scene.caption);
    return {canvas, image, voice, caption: scene.caption};
  }

  function playVoice(ctx, voice, destination) {
    const source = ctx.createBufferSource();
    source.buffer = voice;
    source.connect(destination);
    return source;
  }

  async function recordScene(ctx, scene, i) {
    const stream = scene.canvas.captureStream(FPS);
    let mix, rec, source, raf = 0, timer = 0;

    try {
      mix = ctx.createMediaStreamDestination();
      mix.stream.getAudioTracks().forEach(track => stream.addTrack(track));

      const candidates = [
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4'
      ];
      const mimeType = candidates.find(type => MediaRecorder.isTypeSupported(type));
      const options = {videoBitsPerSecond: 6_000_000};
      if (mimeType) options.mimeType = mimeType;
      rec = new MediaRecorder(stream, options);

      return await new Promise((resolve, reject) => {
        const chunks = [];

        rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
        rec.onerror = e => reject(e.error || new Error('Rekaman adegan gagal.'));
        rec.onstop = () => {
          if (!chunks.length) return reject(new Error('Hasil rekaman kosong.'));
          const type = chunks.find(chunk => chunk.type)?.type || rec.mimeType;
          const base = type.split(';')[0].trim().toLowerCase();
          const ext = {'video/mp4': 'mp4', 'video/webm': 'webm'}[base];
          if (!ext) return reject(new Error('Format hasil rekaman tidak dikenali.'));
          resolve(new File(chunks, `Cerita - Adegan ${i + 1}.${ext}`, {type}));
        };

        function repaint() {
          try {
            canvasFrame(scene.canvas, scene.image, scene.caption);
            raf = requestAnimationFrame(repaint);
          } catch (err) {
            reject(err);
          }
        }

        source = playVoice(ctx, scene.voice, mix);
        source.onended = () => {
          if (rec.state === 'recording') rec.stop();
        };

        rec.start();
        source.start();
        repaint();
        timer = setTimeout(() => {
          reject(new Error('Render terlalu lama. Biarkan tab editor tetap aktif.'));
        }, (scene.voice.duration + 8) * 1000);
      });
    } finally {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      if (source) {
        source.onended = null;
        try { source.stop(); } catch {}
        source.disconnect();
      }
      if (rec && rec.state !== 'inactive') {
        try { rec.stop(); } catch {}
      }
      stream.getTracks().forEach(track => track.stop());
      mix?.stream.getTracks().forEach(track => track.stop());
    }
  }

  function stillInStory() {
    return S.mode === 'video' && S.tool === 'cerita';
  }

  // Proyek memakai ukuran klip pertama. Tambahkan hanya ke timeline
  // kosong atau proyek yang keluarannya sudah vertikal 9:16.
  function canAppend() {
    if (!S.clips.length) return true;
    const p = projSize();
    return p && Math.abs(p.W / p.H - 9 / 16) < .003;
  }

  async function run(previewIndex = null) {
    if (running || !stillInStory()) return;
    const previewOnly = previewIndex !== null;

    if (!previewOnly && !canAppend()) {
      return toast('Gunakan timeline kosong atau atur proyek yang ada ke 9:16 dulu.');
    }
    if (!previewOnly && (!window.MediaRecorder ||
        typeof HTMLCanvasElement.prototype.captureStream !== 'function')) {
      return toast('Browser ini belum mendukung rekaman Studio Cerita.');
    }

    const AudioClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioClass) return toast('Browser ini belum mendukung audio lokal.');

    const snapshot = scenes.map(scene => ({...scene}));
    let ctx;
    let committed = false;
    const clips = [];
    running = true;
    pause();

    try {
      ctx = new AudioClass();
      await ctx.resume();

      if (previewOnly) {
        const scene = await prepare(ctx, snapshot[previewIndex], previewIndex);
        const host = document.getElementById('storyPreview');
        if (!host || !stillInStory()) return;

        scene.canvas.style.cssText = 'display:block;width:100%;max-width:240px;margin:8px auto';
        host.replaceChildren(scene.canvas);

        const source = playVoice(ctx, scene.voice, ctx.destination);
        await new Promise(resolve => {
          source.onended = resolve;
          source.start();
        });
        source.disconnect();
        return;
      }

      busy(true, 'Memeriksa gambar dan narasi…');
      const prepared = [];
      for (const [i, scene] of snapshot.entries()) {
        prepared.push(await prepare(ctx, scene, i));
      }

      for (const [i, scene] of prepared.entries()) {
        if (!stillInStory()) throw new Error('Panel Cerita sudah ditutup.');
        busy(true, `Merender adegan ${i + 1} dari 3… Jangan pindah tab.`);
        const file = await recordScene(ctx, scene, i);
        const clip = await makeVideoClip(file);
        clip.tr = {type: 'none', dur: 0};
        clips.push(clip);
      }

      if (!stillInStory() || !canAppend()) {
        throw new Error('Proyek berubah saat render. Belum ada klip yang ditambahkan.');
      }

      pushHistory();
      if (!S.clips.length) {
        E().crop = '9:16';
        E().rot = 0;
      } else {
        // Hilangkan overlap antara proyek lama dan awal narasi baru.
        S.clips.at(-1).tr = {type: 'none', dur: 0};
      }
      const start = total();
      const first = S.clips.length;
      S.clips.push(...clips);
      committed = true;
      S.selClip = first;
      S.T = start;
      setTool('clips');
      syncMedia();
      render();
      toast('3 adegan masuk timeline. Tekan Undo sekali untuk membatalkan.');
    } catch (err) {
      console.warn('Studio Cerita:', err);
      toast(err.message || 'Studio Cerita gagal.');
    } finally {
      if (!committed) {
        clips.forEach(clip => {
          clip.el.remove();
          URL.revokeObjectURL(clip.url);
        });
      }
      if (ctx) await ctx.close().catch(() => {});
      if (!previewOnly) busy(false);
      running = false;
    }
  }

  window.STUDIOCERITA = {
    file(i, key, input) {
      const file = input.files?.[0];
      if (running || !file || !scenes[i] || !['image', 'voice'].includes(key)) return;
      if (file.size > 20 * 1024 * 1024) {
        input.value = '';
        return toast('Ukuran maksimal 20 MB per file.');
      }
      scenes[i][key] = file;
      renderPanel();
    },
    caption(i, text) {
      if (!running && scenes[i]) scenes[i].caption = text.slice(0, 180);
    },
    preview(i) { return run(i); },
    add() { return run(); }
  };

  TOOLS.video.push(['cerita', '📖', 'Cerita']);

  const previousPanel = renderPanel;
  renderPanel = () => {
    if (!stillInStory()) return previousPanel();

    $('#panel').innerHTML = `
      <h3>Studio Cerita</h3>
      <p class="muted">Tiga adegan vertikal. Gunakan gambar tegak agar tidak banyak terpotong.
        Unggahan hanya tersedia sampai halaman dimuat ulang.</p>
      ${scenes.map((scene, i) => `
        <div class="card">
          <b>Adegan ${i + 1} · ${['Pembuka', 'Kejadian utama', 'Penutup'][i]}</b>
          <label for="storyImage${i}">Foto / ilustrasi</label>
          <input id="storyImage${i}" class="inp" type="file" accept="image/*"
            onchange="STUDIOCERITA.file(${i}, 'image', this)">
          <p class="muted">${esc(scene.image?.name || 'Belum ada gambar')}</p>
          <label for="storyVoice${i}">Rekaman narator</label>
          <input id="storyVoice${i}" class="inp" type="file" accept="audio/*,.mp3,.wav"
            onchange="STUDIOCERITA.file(${i}, 'voice', this)">
          <p class="muted">${esc(scene.voice?.name || 'Belum ada narasi')}</p>
          <label for="storyCaption${i}">Teks layar (opsional)</label>
          <textarea id="storyCaption${i}" class="inp" maxlength="180" rows="2"
            oninput="STUDIOCERITA.caption(${i}, this.value)">${esc(scene.caption)}</textarea>
          <button type="button" onclick="STUDIOCERITA.preview(${i})">
            Putar adegan ${i + 1}
          </button>
        </div>`).join('')}
      <div id="storyPreview"></div>
      <button type="button" class="pri" onclick="STUDIOCERITA.add()">
        Masukkan 3 adegan ke timeline
      </button>`;
  };

  if (S.mode === 'video') renderTools();
})();
