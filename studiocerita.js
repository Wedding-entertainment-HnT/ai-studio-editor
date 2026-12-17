/* Studio Cerita — 3 adegan vertikal dengan narasi lokal */
(() => {
  const W = 720, H = 1280, FPS = 30;
  const scenes = Array.from({length: 3}, () => ({
    image: null, voice: null, caption: ''
  }));

  let running = false;
  let storyDraft = '';
  let mic = null;

  async function makeStoryIllustration(scene, i) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const cx = canvas.getContext('2d');

    const palettes = {
      danau: ['#19384d', '#edb77b', '#284b46'],
      hutan: ['#142e2a', '#a7b983', '#1c4034'],
      desa:  ['#543a53', '#f3b97a', '#654735'],
      kota:  ['#18243e', '#b98891', '#2f344e']
    };
    const [sky, glow, ground] = palettes[scene.setting] || palettes.desa;

    function ellipse(x, y, rx, ry, color) {
      cx.fillStyle = color;
      cx.beginPath();
      cx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      cx.fill();
    }

    function polygon(points, color) {
      cx.fillStyle = color;
      cx.beginPath();
      cx.moveTo(...points[0]);
      for (const point of points.slice(1)) cx.lineTo(...point);
      cx.closePath();
      cx.fill();
    }

    const gradient = cx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, sky);
    gradient.addColorStop(.65, glow);
    gradient.addColorStop(1, ground);
    cx.fillStyle = gradient;
    cx.fillRect(0, 0, W, H);
    ellipse(i === 1 ? 525 : 155, 315, 65, 65, '#ffe2a5');

    polygon([[0,690], [152,402], [288,660], [509,378], [720,672],
      [720,1280], [0,1280]], '#283d4b');
    polygon([[0,725], [189,600], [361,715], [630,570], [720,660],
      [720,1280], [0,1280]], ground);

    if (scene.setting === 'danau') {
      ellipse(365, 853, 428, 145, '#487c87');
      for (let j = 0; j < 7; j++) {
        ellipse(155 + j * 66, 790 + (j % 3) * 37, 43, 3, '#9fb9ab');
      }
    } else if (scene.setting === 'hutan') {
      for (let j = 0; j < 9; j++) {
        const x = 30 + j * 85;
        const y = 760 + (j % 3) * 47;
        polygon([[x - 57,y], [x,y - 212], [x + 57,y]], '#142c29');
      }
    } else {
      for (let j = 0; j < 6; j++) {
        const x = 25 + j * 119;
        const h = scene.setting === 'kota' ? 145 + (j % 3) * 55 : 78;
        const y = 790 - h;
        cx.fillStyle = '#283044';
        cx.fillRect(x, y, 84, h);
        if (scene.setting !== 'kota') {
          polygon([[x - 9,y], [x + 42,y - 43], [x + 93,y]], '#643f40');
        }
        cx.fillStyle = '#efb76f';
        cx.fillRect(x + 18, y + 20, 13, 18);
        cx.fillRect(x + 51, y + 20, 13, 18);
      }
    }

    // Tokoh utama yang sama di semua adegan yang menampilkannya.
    if (scene.pose === 'kiri' || scene.pose === 'kanan') {
      const x = scene.pose === 'kiri' ? 220 : 505;
      ellipse(x, 1010, 93, 16, 'rgba(0,0,0,.28)');
      polygon([[x-43,880], [x+43,880], [x+37,1006], [x+6,1006],
        [x,944], [x-8,1006], [x-39,1006]], '#202436');
      polygon([[x-43,766], [x+43,766], [x+65,893], [x-65,893]], '#aa513d');
      polygon([[x-27,765], [x+9,765], [x+45,891], [x+8,891]], '#e9af62');
      ellipse(x, 726, 38, 45, '#34292e');
      ellipse(x, 737, 30, 33, '#c48a65');
      ellipse(x - 11, 735, 3, 4, '#2c2530');
      ellipse(x + 11, 735, 3, 4, '#2c2530');
      ellipse(x - 7, 708, 33, 16, '#34292e');
    }

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(`Ilustrasi adegan ${i + 1} gagal dibuat.`);
    return new File([blob], `Ilustrasi-Adegan-${i + 1}.png`, {type: 'image/png'});
  }

  function splitStory(text) {
    // Jika ada tepat tiga blok, pakai pembagian yang ditulis pengguna.
    const blocks = text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    if (blocks.length === 3) return blocks;

    // Kalau tidak, bagi kalimat atau baris menjadi tiga kelompok berurutan.
    const parts = text.split(/\n+|(?<=[.!?])\s+/)
      .map(s => s.trim()).filter(Boolean);
    if (parts.length < 3) return null;

    return [0, 1, 2].map(i =>
      parts.slice(
        Math.floor(i * parts.length / 3),
        Math.floor((i + 1) * parts.length / 3)
      ).join(' ')
    );
  }

  function chooseSetting(text, fallback = 'desa') {
    const places = /\b(danau|telaga|hutan|rimba|pepohonan|kota|gedung|apartemen|desa|kampung|sawah)\b/gi;
    const matches = [...text.matchAll(places)];
    const word = matches.at(-1)?.[0].toLowerCase();
    if (!word) return fallback;
    if (['danau', 'telaga'].includes(word)) return 'danau';
    if (['hutan', 'rimba', 'pepohonan'].includes(word)) return 'hutan';
    if (['kota', 'gedung', 'apartemen'].includes(word)) return 'kota';
    return 'desa';
  }

  async function generateStory() {
    if (running || !stillInStory()) return;
    const story = storyDraft.trim();
    if (!story) return toast('Tulis naskahnya dulu.');

    const parts = splitStory(story);
    if (!parts) return toast('Tulis minimal tiga kalimat atau tiga blok adegan.');

    if (scenes.some(s => s.image || s.voice || s.caption) &&
        !window.confirm('Ganti draf 3 adegan? Gambar, rekaman, dan teks draf lama akan diganti. Timeline tidak berubah.')) {
      return;
    }

    running = true;
    try {
      busy(true, 'Membuat tiga ilustrasi dari naskah…');
      const next = [];
      let setting = 'desa';

      for (const [i, narration] of parts.entries()) {
        setting = chooseSetting(narration, setting);
        const image = await makeStoryIllustration({
          setting,
          pose: i === 1 ? 'kanan' : 'kiri'
        }, i);
        next.push({ image, voice: null, caption: '', narration });
      }

      if (!stillInStory()) return;
      scenes.splice(0, scenes.length, ...next);
      renderPanel();
      toast('Ilustrasi siap. Klik Rekam pada tiap adegan.');
    } catch (err) {
      toast(err.message || 'Ilustrasi gagal dibuat.');
    } finally {
      busy(false);
      running = false;
    }
  }

  function stopNarration() {
    if (mic?.state === 'recording') mic.stop();
  }

  async function recordNarration(i) {
    if (running || !stillInStory() || !scenes[i]) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      return toast('Perekaman mikrofon tidak tersedia. Buka lewat HTTPS atau unggah audio.');
    }

    let stream;
    let timer;
    const recordBtn = document.getElementById(`storyRecord${i}`);
    const stopBtn = document.getElementById(`storyStop${i}`);
    running = true;
    if (recordBtn) recordBtn.disabled = true;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!stillInStory()) return;

      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']
        .find(type => MediaRecorder.isTypeSupported(type));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      mic = recorder;

      const blob = await new Promise((resolve, reject) => {
        const chunks = [];
        recorder.ondataavailable = e => {
          if (e.data.size) chunks.push(e.data);
        };
        recorder.onerror = () => reject(new Error('Perekaman narasi gagal.'));
        recorder.onstop = () => resolve(new Blob(chunks, {
          type: chunks[0]?.type || recorder.mimeType
        }));

        recorder.start();
        if (stopBtn) stopBtn.disabled = false;
        toast('Sedang merekam… Klik Stop jika sudah selesai.');
        // Sisakan sedikit ruang untuk batas 30 detik pada fungsi prepare().
        timer = setTimeout(stopNarration, 29000);
      });

      if (!blob.size) throw new Error('Rekaman kosong. Coba rekam ulang.');
      const ext = blob.type.includes('mp4') ? 'm4a'
        : blob.type.includes('ogg') ? 'ogg' : 'webm';
      scenes[i].voice = new File([blob], `Narator-Adegan-${i + 1}.${ext}`, {
        type: blob.type
      });
      toast(`Rekaman adegan ${i + 1} tersimpan di draf.`);
    } catch (err) {
      toast(err.name === 'NotAllowedError'
        ? 'Izinkan akses mikrofon di browser, lalu coba lagi.'
        : err.message || 'Mikrofon tidak bisa digunakan.');
    } finally {
      clearTimeout(timer);
      if (mic?.state === 'recording') stopNarration();
      mic = null;
      stream?.getTracks().forEach(track => track.stop());
      running = false;
      if (stillInStory()) renderPanel();
    }
  }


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
    draft(value) { if (!running) storyDraft = value.slice(0, 2500); },
    generate: generateStory,    
    record: recordNarration,
    stopRecord: stopNarration,    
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
      <div class="card">
        <label for="storyDraft">Naskah cerita</label>
        <textarea id="storyDraft" class="inp" rows="5" maxlength="2500"
          placeholder="Contoh: Ceritakan legenda Danau Toba. Mulai dari janji si pemuda, lalu tunjukkan akibat ketika ia melanggarnya."
          oninput="STUDIOCERITA.draft(this.value)">${esc(storyDraft)}</textarea>
        <button type="button" class="pri" onclick="STUDIOCERITA.generate()">
          Susun 3 ilustrasi
        </button>
        <p class="muted">Tulis tiga blok naskah yang dipisahkan baris kosong
          agar pembagian adegan sesuai keinginan Anda. Ilustrasi dibuat
          di browser, lalu Anda bisa merekam narasi untuk tiap adegan.</p>
      </div>      
      <p class="muted">Tiga adegan vertikal. Gunakan gambar tegak agar tidak banyak terpotong.
        Unggahan hanya tersedia sampai halaman dimuat ulang.</p>
      ${scenes.map((scene, i) => `
        <div class="card">
          <b>Adegan ${i + 1} · ${['Pembuka', 'Kejadian utama', 'Penutup'][i]}</b>
          <label for="storyImage${i}">Foto / ilustrasi</label>
          <input id="storyImage${i}" class="inp" type="file" accept="image/*"
            onchange="STUDIOCERITA.file(${i}, 'image', this)">
          <p class="muted">${esc(scene.image?.name || 'Belum ada gambar')}</p>
          <div>
            <button id="storyRecord${i}" type="button"
              onclick="STUDIOCERITA.record(${i})">
              ${scene.voice ? 'Rekam ulang' : 'Rekam'}
            </button>
            <button id="storyStop${i}" type="button" disabled
              onclick="STUDIOCERITA.stopRecord()">Stop</button>
          </div>          
          <label for="storyVoice${i}">Rekaman narator</label>
          <input id="storyVoice${i}" class="inp" type="file" accept="audio/*,.mp3,.wav"
            onchange="STUDIOCERITA.file(${i}, 'voice', this)">
          <p class="muted">${esc(scene.voice?.name || 'Belum ada narasi')}</p>
          ${scene.narration
            ? `<p class="muted"><b>Naskah untuk dibaca:</b> ${esc(scene.narration)}</p>`
            : ''}          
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
