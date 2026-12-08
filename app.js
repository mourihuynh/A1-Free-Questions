(function () {
  const KEY = "a1quiz-lab-v1";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  const PHASES = [
    { id: 1, name: "Sống sót & làm quen", desc: "Bài 1–4 · chào hỏi, chữ cái, ngày tháng, gia đình" },
    { id: 2, name: "Đời sống hàng ngày", desc: "Bài 5–8 · giờ giấc, nghề, đồ ăn, đường đi, can/can't" },
    { id: 3, name: "Mở rộng & củng cố", desc: "Bài 9–12 · mua sắm, sở thích, quá khứ, lời mời, test cuối" }
  ];
  const TYPE = { mc: "Trắc nghiệm", tf: "Đúng / Sai", order: "Sắp xếp câu", listen: "Nghe và chọn", match: "Nối cặp" };

  const load = () => {
    try { return Object.assign({ name: "", mute: false, dark: false, slow: false, best: {}, wrong: {}, progress: {}, streak: 0, lastDate: "" }, JSON.parse(localStorage.getItem(KEY) || "{}")); }
    catch (e) { return { name: "", mute: false, dark: false, slow: false, best: {}, wrong: {}, progress: {}, streak: 0, lastDate: "" }; }
  };
  let store = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} };
  const ymd = (d) => {
    const z = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate());
  };
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return ymd(d); };

  let actx;
  function tone(freq, dur, type, gain) {
    if (store.mute) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type || "sine";
      o.frequency.value = freq;
      g.gain.value = gain || 0.05;
      o.connect(g); g.connect(actx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
      o.stop(actx.currentTime + dur);
    } catch (e) {}
  }
  const sndOk = () => { tone(523, 0.08); setTimeout(() => tone(784, 0.12), 90); };
  const sndBad = () => tone(180, 0.18, "triangle", 0.04);
  function speak(text) {
    if (!window.speechSynthesis || store.mute) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.rate = store.slow ? 0.68 : 0.92;
    speechSynthesis.speak(u);
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function starsOf(score, total) {
    const r = total ? score / total : 0;
    if (r >= 0.9) return 3;
    if (r >= 0.7) return 2;
    if (r >= 0.5) return 1;
    return 0;
  }
  const starTxt = (n) => "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n);
  function xp() {
    const best = Object.values(store.best).reduce((s, n) => s + n, 0);
    const perfect = Object.values(store.best).filter((n) => n >= 30).length;
    return best * 10 + perfect * 30;
  }
  function confetti() {
    const layer = document.createElement("div");
    layer.className = "confetti";
    const colors = ["#ff5a36", "#ffd166", "#0b947f", "#6a45f5", "#fff"];
    for (let i = 0; i < 70; i++) {
      const s = document.createElement("i");
      s.style.left = Math.random() * 100 + "%";
      s.style.background = colors[i % colors.length];
      s.style.animationDuration = (1.6 + Math.random() * 1.5) + "s";
      s.style.animationDelay = Math.random() * 0.3 + "s";
      layer.appendChild(s);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 3200);
  }

  const S = { view: "home", lesson: 0, mode: "full", i: 0, log: [], combo: 0, bestCombo: 0, life: true, checked: false, ok: false, picked: null, prep: [], hide: [], bank: [], built: [], left: [], right: [], selL: null, selR: null, locked: {}, miss: 0, flash: null, modal: null, spokenFor: -1, token: 0 };

  const lesson = () => A1.lessons[S.lesson];
  const idOf = () => String(S.lesson + 1);
  const queue = () => (S.mode === "full" ? A1.bank[S.lesson] : S.queue);
  const current = () => queue()[S.i];

  function enterQuestion() {
    const q = current();
    S.checked = false;
    S.ok = false;
    S.picked = null;
    S.hide = [];
    S.built = [];
    S.flash = null;
    if (!q) return;
    if (q.t === "mc" || q.t === "listen") {
      S.prep = q.opts.map((text) => ({ text, ok: text === q.a }));
      shuffle(S.prep);
    }
    if (q.t === "order") {
      S.bank = q.words.map((w, i) => ({ w, i }));
      shuffle(S.bank);
    }
    if (q.t === "match") {
      S.left = q.pairs.map((p, i) => ({ t: p[0], i }));
      S.right = q.pairs.map((p, i) => ({ t: p[1], i }));
      shuffle(S.left); shuffle(S.right);
      S.selL = null; S.selR = null; S.locked = {}; S.miss = 0;
    }
  }

  function saveProgress() {
    if (S.mode !== "full") return;
    store.progress[idOf()] = { log: S.log, combo: S.combo, life: S.life, bestCombo: S.bestCombo };
    save();
  }

  function canCheck() {
    const q = current();
    if (!q || S.checked) return false;
    if (q.t === "mc" || q.t === "listen") return S.picked !== null && !S.hide.includes(S.picked);
    if (q.t === "tf") return S.picked === true || S.picked === false;
    if (q.t === "order") return S.built.length === q.words.length;
    if (q.t === "match") return Object.keys(S.locked).length === q.pairs.length;
    return false;
  }

  function yours(q) {
    if (q.t === "mc" || q.t === "listen") return S.prep[S.picked] ? S.prep[S.picked].text : "";
    if (q.t === "tf") return S.picked ? "Đúng" : "Sai";
    if (q.t === "order") return S.built.map((i) => q.words[i]).join(" ");
    return S.miss ? "Nối còn " + S.miss + " lần chọn nhầm" : "Nối đúng hết các cặp";
  }
  function correctText(q) {
    if (q.t === "tf") return q.a ? "Đúng" : "Sai";
    if (q.t === "order") return q.words.join(" ");
    if (q.t === "match") return q.pairs.map((p) => p[0] + " → " + p[1]).join(" · ");
    return q.a;
  }
  function grade(q) {
    if (q.t === "mc" || q.t === "listen") return !!(S.prep[S.picked] && S.prep[S.picked].ok);
    if (q.t === "tf") return S.picked === q.a;
    if (q.t === "order") return S.built.map((i) => q.words[i]).join(" ") === q.words.join(" ");
    return S.miss === 0;
  }

  function commit() {
    if (!canCheck()) return;
    const q = current();
    const ok = grade(q);
    S.log.push({ ok, q: q.q, yours: yours(q), correct: correctText(q), why: q.why, say: q.say || "" });
    S.combo = ok ? S.combo + 1 : 0;
    S.bestCombo = Math.max(S.bestCombo, S.combo);
    S.checked = true;
    S.ok = ok;
    ok ? sndOk() : sndBad();
    saveProgress();
    render();
  }

  function bumpStreak() {
    const today = ymd(new Date());
    if (store.lastDate === today) return;
    store.streak = store.lastDate === yesterday() ? (store.streak || 0) + 1 : 1;
    store.lastDate = today;
  }

  function finish() {
    const total = S.log.length;
    const score = S.log.filter((x) => x.ok).length;
    if (S.mode === "full") {
      const id = idOf();
      if (score > (store.best[id] || 0)) store.best[id] = score;
      store.wrong[id] = S.log.map((x, i) => x.ok ? null : i).filter((i) => i !== null);
      delete store.progress[id];
      bumpStreak();
      save();
    }
    S.view = "result";
    S.score = score;
    S.total = total;
    if (total && score / total >= 0.7) confetti();
    render();
  }

  function next() {
    if (!S.checked) return;
    if (S.i + 1 >= queue().length) { finish(); return; }
    S.i += 1;
    S.spokenFor = -1;
    enterQuestion();
    saveProgress();
    render();
  }

  function begin(resume) {
    const saved = store.progress[idOf()];
    S.mode = "full";
    S.queue = null;
    if (resume && saved && saved.log && saved.log.length < A1.bank[S.lesson].length) {
      S.log = saved.log;
      S.i = saved.log.length;
      S.combo = saved.combo || 0;
      S.life = saved.life !== false;
      S.bestCombo = saved.bestCombo || 0;
    } else {
      S.log = []; S.i = 0; S.combo = 0; S.life = true; S.bestCombo = 0;
    }
    S.view = "quiz";
    S.spokenFor = -1;
    enterQuestion();
    saveProgress();
    render();
  }

  function beginWrong() {
    const idxs = store.wrong[idOf()] || [];
    S.queue = idxs.map((i) => A1.bank[S.lesson][i]).filter(Boolean);
    if (!S.queue.length) return;
    S.mode = "wrong";
    S.log = []; S.i = 0; S.combo = 0; S.life = true; S.bestCombo = 0;
    S.view = "quiz";
    S.spokenFor = -1;
    enterQuestion();
    render();
  }

  function fifty() {
    const q = current();
    if (!q || S.checked || !S.life) return;
    if (q.t !== "mc" && q.t !== "listen") return;
    const wrong = S.prep.map((o, i) => o.ok ? null : i).filter((i) => i !== null);
    shuffle(wrong);
    S.hide = wrong.slice(0, Math.min(2, wrong.length));
    S.life = false;
    if (S.hide.includes(S.picked)) S.picked = null;
    tone(660, 0.06);
    saveProgress();
    render();
  }

  function openLesson(i) { S.lesson = i; S.view = "intro"; S.modal = null; render(); }
  function goHome() { S.view = "home"; S.modal = null; try { speechSynthesis.cancel(); } catch (e) {} render(); }

  function renderHome() {
    const doneLessons = A1.lessons.filter((_, i) => (store.best[String(i + 1)] || 0) > 0).length;
    let cont = null;
    A1.lessons.forEach((_, i) => {
      const p = store.progress[String(i + 1)];
      if (!cont && p && p.log && p.log.length) cont = { i, n: p.log.length };
    });
    if (!cont) {
      const nxt = A1.lessons.findIndex((_, i) => starsOf(store.best[String(i + 1)] || 0, 30) < 3);
      cont = { i: nxt < 0 ? 0 : nxt, n: null };
    }
    const L = A1.lessons[cont.i];
    return `
      <header class="wrap top">
        <div class="brand"><div class="logo">A1</div><div>Quiz Lab</div></div>
        <div class="grow"></div>
        <div class="pills">
          <span class="pill">⚡ ${xp()} XP</span>
          <span class="pill">🔥 ${store.streak || 0} ngày</span>
          <button class="icon-btn" data-act="dark" title="Giao diện">${store.dark ? "☀️" : "🌙"}</button>
          <button class="icon-btn" data-act="mute" title="Âm thanh">${store.mute ? "🔇" : "🔊"}</button>
        </div>
      </header>
      <section class="wrap hero">
        <div class="hero-row">
          <div>
            <span class="tag">Từ mất gốc lên A1 · 12 bài</span>
            <h1>Luyện phản xạ, từng câu một.</h1>
            <p>360 câu bám giáo án: chào hỏi, gia đình, thói quen, mua sắm và lời mời. Chọn đáp án, xếp câu, nghe và nối từ — có giải thích ngay.</p>
            <div class="stats"><span>${doneLessons}/12 bài đã làm</span><span>30 câu / bài</span><span>Điểm cao được lưu trên máy</span></div>
          </div>
          <button class="cta" data-act="open" data-i="${cont.i}">${cont.n ? "Tiếp tục bài " + (cont.i + 1) + " · câu " + (cont.n + 1) : "Vào bài " + (cont.i + 1) + " · " + esc(L.title)}</button>
        </div>
      </section>
      <main class="wrap">
        ${PHASES.map((ph) => `
          <div class="phase"><h2>${esc(ph.name)}</h2><p>${esc(ph.desc)}</p></div>
          <div class="grid">
            ${A1.lessons.map((ls, i) => {
              if (ls.phase !== ph.id) return "";
              const best = store.best[String(i + 1)] || 0;
              const total = (A1.bank[i] || []).length;
              const st = starsOf(best, total || 30);
              const prog = store.progress[String(i + 1)];
              const mid = prog && prog.log ? prog.log.length : 0;
              return `<button class="card p${ls.phase}" data-act="open" data-i="${i}">
                <div class="top-line"><div class="badge">${ls.icon}</div><div class="stars" aria-label="${st} sao">${starTxt(st)}</div></div>
                <h3>Bài ${i + 1}. ${esc(ls.title)}</h3>
                <div class="vi">${esc(ls.vi)}</div>
                <div class="bar"><i style="width:${Math.round((best / (total || 30)) * 100)}%"></i></div>
                <div class="score-line"><span>${mid ? "Đang làm câu " + (mid + 1) : best ? best + "/" + total : total + " câu"}</span><span>${esc(ls.sessions)}</span></div>
              </button>`;
            }).join("")}
          </div>`).join("")}
      </main>
      <footer class="note">Nội dung theo giáo án A1 · 24 buổi gom thành 12 bài · làm trên trình duyệt, không cần mạng sau khi mở trang.</footer>`;
  }

  function renderIntro() {
    const ls = lesson();
    const saved = store.progress[idOf()];
    const mid = saved && saved.log ? saved.log.length : 0;
    const best = store.best[idOf()] || 0;
    return `
      <div class="panel p${ls.phase}">
        <div class="quiz-top">
          <button class="secondary" data-act="home">← Bản đồ</button>
          <div class="meta"><b>Bài ${S.lesson + 1} · ${esc(ls.sessions)}</b><span class="muted">${esc(ls.vi)}</span></div>
        </div>
        <article class="qcard">
          <div class="kicker">Sẵn sàng</div>
          <h2>${ls.icon} ${esc(ls.title)}</h2>
          <div class="intro-can"><b>Can-do.</b> ${esc(ls.can)}</div>
          <div class="types"><span>30 câu</span><span>Trắc nghiệm</span><span>Đúng/Sai</span><span>Sắp xếp</span><span>Nghe</span><span>Nối từ</span></div>
          <p class="muted">Phím 1–4 chọn đáp án, Enter để kiểm tra. Một lần 50:50 mỗi bài. Giải thích bằng tiếng Việt sau mỗi câu.</p>
          <div class="score-line"><span>Điểm cao nhất: ${best ? best + "/30" : "chưa có"}</span><span>${starTxt(starsOf(best, 30))}</span></div>
          <div class="actions">
            ${mid ? `<button class="primary" data-act="resume">Tiếp tục câu ${mid + 1}</button><button class="secondary" data-act="restart">Làm lại từ đầu</button>` : `<button class="primary" data-act="restart">Bắt đầu</button>`}
          </div>
        </article>
      </div>`;
  }

  function renderQuiz() {
    const ls = lesson();
    const q = current();
    const total = queue().length;
    const n = S.i + 1;
    if (!q) return `<div class="panel"><p>Bài này chưa có câu hỏi.</p></div>`;
    let body = "";
    if (q.t === "mc" || q.t === "listen") {
      if (q.t === "listen") body += `<button class="speak" data-act="speak">🔊 Nghe lại</button>`;
      body += `<div class="opts">${S.prep.map((o, i) => {
        if (S.hide.includes(i)) return "";
        let cls = "opt";
        if (!S.checked && S.picked === i) cls += " pick";
        if (S.checked && o.ok) cls += " good";
        if (S.checked && S.picked === i && !o.ok) cls += " bad";
        return `<button class="${cls}" data-act="pick" data-i="${i}"><span class="key">${i + 1}</span><span>${esc(o.text)}</span></button>`;
      }).join("")}</div>`;
    } else if (q.t === "tf") {
      const btn = (val, label, key) => {
        let cls = "judge";
        if (!S.checked && S.picked === val) cls += " pick";
        if (S.checked && q.a === val) cls += " good";
        if (S.checked && S.picked === val && q.a !== val) cls += " bad";
        return `<button class="${cls}" data-act="tf" data-v="${val ? 1 : 0}"><span class="key">${key}</span> ${label}</button>`;
      };
      body = `<div class="judges">${btn(true, "Đúng", "1")}${btn(false, "Sai", "2")}</div>`;
    } else if (q.t === "order") {
      const used = {};
      S.built.forEach((i) => { used[i] = true; });
      body = `<div class="tray">${S.built.map((i) => `<button class="chip" data-act="unword" data-i="${i}">${esc(q.words[i])}</button>`).join("") || '<span class="muted">Bấm các từ bên dưới theo đúng thứ tự.</span>'}</div>
        <div class="bank">${S.bank.map((item) => `<button class="chip ${used[item.i] ? "used" : ""}" data-act="word" data-i="${item.i}" ${used[item.i] ? "disabled" : ""}>${esc(item.w)}</button>`).join("")}</div>`;
    } else if (q.t === "match") {
      const cell = (item, side) => {
        const locked = !!S.locked[item.i];
        const on = (side === "L" ? S.selL : S.selR) === item.i;
        const flash = S.flash && (S.flash[0] === item.i || S.flash[1] === item.i) && !locked;
        return `<button class="pair ${locked ? "lock" : ""} ${on ? "on" : ""} ${flash ? "flash" : ""}" data-act="pair" data-side="${side}" data-i="${item.i}">${esc(item.t)}</button>`;
      };
      body = `<div class="cols"><div class="opts">${S.left.map((item) => cell(item, "L")).join("")}</div><div class="opts">${S.right.map((item) => cell(item, "R")).join("")}</div></div>`;
    }
    const fb = S.checked ? `<div class="feedback ${S.ok ? "good" : "bad"}"><b>${S.ok ? "Chính xác." : "Chưa đúng."}</b>${q.say ? "Bạn nghe: <b>" + esc(q.say) + "</b><br>" : ""}Đáp án: ${esc(correctText(q))}<br>${esc(q.why)}</div>` : "";
    const lifeOk = S.life && (q.t === "mc" || q.t === "listen") && !S.checked;
    return `
      <div class="panel p${ls.phase}">
        <div class="quiz-top">
          <button class="secondary" data-act="back">←</button>
          <div class="meta"><b>Bài ${S.lesson + 1} · ${esc(ls.title)}</b><span class="muted">Câu ${n}/${total}${S.mode === "wrong" ? " · ôn câu sai" : ""}</span></div>
          <span class="combo">${S.combo >= 2 ? "🔥 " + S.combo : ""}</span>
          <button class="icon-btn" data-act="slow" title="Tốc độ nghe">${store.slow ? "🐢" : "🐇"}</button>
        </div>
        <div class="track"><i style="width:${Math.round((S.i / total) * 100)}%"></i></div>
        <article class="qcard">
          <div class="kicker">${TYPE[q.t] || "Câu hỏi"}${S.combo >= 5 ? " · Đang rất chắc tay" : ""}</div>
          <h2>${esc(q.q)}</h2>
          ${body}
          ${fb}
          <div class="actions">
            ${S.checked
              ? `<button class="primary" data-act="next">${S.i + 1 >= total ? "Xem kết quả" : "Câu tiếp theo"}</button>`
              : `<button class="primary" data-act="check" ${canCheck() ? "" : "disabled"}>Kiểm tra</button>`}
            ${lifeOk ? `<button class="secondary" data-act="fifty">50:50</button>` : ""}
            <button class="secondary" data-act="speak">🔊 Đọc câu</button>
          </div>
        </article>
      </div>
      ${S.modal === "exit" ? `<div class="modal"><div class="card"><h3>Rời bài quiz?</h3><p class="muted">Tiến độ bài đầy đủ được lưu trên máy này. Bạn có thể tiếp tục sau.</p><div class="actions"><button class="primary" data-act="home">Về bản đồ</button><button class="secondary" data-act="stay">Ở lại</button></div></div></div>` : ""}`;
  }

  function renderResult() {
    const ls = lesson();
    const score = S.score;
    const total = S.total;
    const st = starsOf(score, total);
    const wrongs = S.log.filter((x) => !x.ok);
    const perfect = S.mode === "full" && score === total && total === 30;
    const cert = S.lesson === 11 && S.mode === "full" && score >= 24;
    return `
      <div class="panel p${ls.phase}">
        <div class="quiz-top"><button class="secondary" data-act="home">← Bản đồ</button><div class="meta"><b>Kết quả · Bài ${S.lesson + 1}</b><span class="muted">${esc(ls.title)}</span></div></div>
        <article class="qcard" style="text-align:center">
          <div class="kicker">${S.mode === "wrong" ? "Ôn câu sai" : "Hoàn thành"}</div>
          <div class="result-score" style="--p:${Math.round((score / (total || 1)) * 100)}"><span>${score}/${total}</span></div>
          <div class="stars" style="font-size:28px">${starTxt(st)}</div>
          <h2>${score === total ? "Sạch câu sai." : st >= 2 ? "Bạn đang dùng được phần này." : "Ôn lại vài chỗ rồi làm thêm một lượt."}</h2>
          <p class="muted">Chuỗi đúng dài nhất: ${S.bestCombo}. ${S.mode === "full" ? "Điểm cao nhất của bài: " + (store.best[idOf()] || score) + "/30." : "Lượt ôn này không ghi đè điểm cao."}</p>
          ${perfect ? `<p><b>+30 XP thưởng bài sạch.</b></p>` : ""}
          <div class="actions" style="justify-content:center">
            <button class="primary" data-act="restart">Làm lại cả bài</button>
            ${wrongs.length && S.mode === "full" ? `<button class="secondary" data-act="wrongs">Ôn ${wrongs.length} câu sai</button>` : ""}
            ${S.lesson < 11 ? `<button class="secondary" data-act="open" data-i="${S.lesson + 1}">Bài tiếp</button>` : ""}
          </div>
        </article>
          ${cert ? `<article class="qcard"><div class="kicker">Chứng nhận</div><h2>A1 Quiz hoàn thành</h2><p>Bài cuối khóa đạt ${score}/30. Ghi tên học viên để lưu trên máy này.</p><div class="name-row"><input id="learner" value="${esc(store.name)}" placeholder="Tên học viên" aria-label="Tên học viên"></div><p><b id="cert-name">${esc(store.name || "Học viên")}</b> đã hoàn thành 12 bài Quiz Lab.</p></article>` : ""}
        ${wrongs.length ? `<div class="review">${wrongs.map((w) => `<details><summary>${esc(w.q)}</summary><p>Bạn chọn: ${esc(w.yours)}<br>Đáp án: ${esc(w.correct)}<br>${esc(w.why)}</p></details>`).join("")}</div>` : `<article class="qcard">Không có câu cần xem lại.</article>`}
      </div>`;
  }

  function render() {
    document.body.classList.toggle("dark", !!store.dark);
    const app = $("#app");
    app.innerHTML = S.view === "home" ? renderHome() : S.view === "intro" ? renderIntro() : S.view === "result" ? renderResult() : renderQuiz();
    const q = S.view === "quiz" ? current() : null;
    if (q && q.t === "listen" && !S.checked && S.spokenFor !== S.i) {
      S.spokenFor = S.i;
      setTimeout(() => speak(q.say), 180);
    }
  }

  function onClick(e) {
    const t = e.target.closest("[data-act]");
    if (!t) return;
    const act = t.dataset.act;
    if (act === "dark") { store.dark = !store.dark; save(); render(); return; }
    if (act === "mute") { store.mute = !store.mute; save(); render(); return; }
    if (act === "slow") { store.slow = !store.slow; save(); render(); return; }
    if (act === "home") { goHome(); return; }
    if (act === "stay") { S.modal = null; render(); return; }
    if (act === "open") { openLesson(+t.dataset.i); return; }
    if (act === "resume") { begin(true); return; }
    if (act === "restart") { begin(false); return; }
    if (act === "wrongs") { beginWrong(); return; }
    if (act === "back") {
      if (S.view === "quiz" && (S.log.length || S.picked !== null || S.built.length)) { S.modal = "exit"; render(); }
      else goHome();
      return;
    }
    if (act === "speak") {
      const q = current();
      if (!q) return;
      if (q.t === "listen") speak(q.say);
      else if (q.t === "order" && S.checked) speak(q.words.join(" "));
      else if (typeof q.a === "string" && S.checked) speak(q.a);
      return;
    }
    if (act === "fifty") { fifty(); return; }
    if (act === "check") { commit(); return; }
    if (act === "next") { next(); return; }
    if (S.checked) return;
    if (act === "pick") { S.picked = +t.dataset.i; render(); return; }
    if (act === "tf") { S.picked = t.dataset.v === "1"; render(); return; }
    if (act === "word") {
      const i = +t.dataset.i;
      if (!S.built.includes(i)) S.built.push(i);
      render(); return;
    }
    if (act === "unword") {
      const i = +t.dataset.i;
      const at = S.built.lastIndexOf(i);
      if (at >= 0) S.built.splice(at, 1);
      render(); return;
    }
    if (act === "pair") {
      const q = current();
      const side = t.dataset.side;
      const idx = +t.dataset.i;
      if (S.locked[idx]) return;
      if (side === "L") S.selL = idx; else S.selR = idx;
      if (S.selL !== null && S.selR !== null) {
        if (S.selL === S.selR) {
          S.locked[S.selL] = true;
          tone(620, 0.05);
          S.selL = null; S.selR = null;
        } else {
          S.miss += 1;
          const a = S.selL, b = S.selR;
          S.flash = [a, b];
          sndBad();
          const token = ++S.token;
          setTimeout(() => {
            if (token !== S.token) return;
            S.flash = null;
            if (S.selL === a) S.selL = null;
            if (S.selR === b) S.selR = null;
            render();
          }, 420);
        }
      }
      render();
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && S.modal) { S.modal = null; render(); return; }
    if (S.view !== "quiz" || S.modal) return;
    const q = current();
    if (!q) return;
    if (S.checked) {
      if (e.key === "Enter") { e.preventDefault(); next(); }
      return;
    }
    if ((q.t === "mc" || q.t === "listen") && "1234".includes(e.key)) {
      const n = +e.key - 1;
      if (S.prep[n] && !S.hide.includes(n)) { S.picked = n; render(); }
    }
    if (q.t === "tf" && (e.key === "1" || e.key === "2")) {
      S.picked = e.key === "1"; render();
    }
    if (e.key === "Enter") { e.preventDefault(); commit(); }
    if (e.key.toLowerCase() === "f") fifty();
  });
  document.getElementById("app").addEventListener("input", (e) => {
    if (e.target.id === "learner") {
      store.name = e.target.value.slice(0, 40);
      save();
      const name = document.getElementById("cert-name");
      if (name) name.textContent = store.name || "Học viên";
    }
  });
  document.getElementById("app").addEventListener("click", onClick);
  A1.bank.forEach((b, i) => { if (!b || b.length !== 30) console.warn("Lesson", i + 1, "has", b && b.length); });
  render();
})();
