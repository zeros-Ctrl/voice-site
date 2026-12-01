// Voice Chimes SPA — True HTML5 History API Routing + Persistent Audio Player

const state = {
  authenticated: false,
  presets: [],
  tags: [],
  categories: [],
  status: null,
  currentTag: null,
  playingTagId: null,
  isPlaying: false,
  pollTimer: null,
};

const $ = (sel, root = document) => root.querySelector(sel);
const viewRoot = $("#view-root");
const audioEl = $("#global-audio");
const playerBar = $("#player-bar");

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------
function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

function fmtDate(ts) {
  if (!ts) return "-";
  const d = new Date(ts * 1000);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  $("#toast-root").appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    setTimeout(() => el.remove(), 260);
  }, 2800);
}

async function api(url, opts = {}) {
  const res = await fetch(url, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    ...opts,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `请求失败 (${res.status})`);
  }
  return data;
}

// ---------------------------------------------------------------------------
// Global Audio Player
// ---------------------------------------------------------------------------
function playTag(tag) {
  if (!tag || tag.status !== "ready" || !tag.audio_url) {
    toast("该标签音频尚未合成就绪");
    return;
  }
  if (state.playingTagId === tag.id && audioEl.src) {
    if (audioEl.paused) {
      audioEl.play().catch(() => {});
    } else {
      audioEl.pause();
    }
    return;
  }

  state.playingTagId = tag.id;
  audioEl.src = tag.audio_url;
  audioEl.currentTime = 0;

  $("#player-title").textContent = tag.title;
  $("#player-title").setAttribute("href", `/tag/${tag.id}`);
  const badge = $("#player-badge");
  badge.textContent = tag.preset_short || tag.voice_preset;
  badge.className = `badge accent-${tag.accent || "dny"}`;
  $("#player-download").href = tag.audio_url;
  $("#player-download").setAttribute("download", `${tag.title}.wav`);
  $("#player-dur").textContent = fmtTime(tag.audio_duration);
  playerBar.classList.remove("hidden");

  audioEl.play().catch((err) => {
    toast("浏览器拦截了自动播放，请再次点击播放按钮");
    console.warn(err);
  });
  syncPlayingUI();
}

function syncPlayingUI() {
  const icon = $("#player-icon");
  icon.textContent = state.isPlaying ? "❚❚" : "▶";
  document.querySelectorAll(".tag-card").forEach((card) => {
    const id = Number(card.dataset.tagId);
    const active = id === state.playingTagId && state.isPlaying;
    card.classList.toggle("is-playing", active);
    const btn = card.querySelector(".play-btn");
    if (btn && !btn.disabled) {
      btn.innerHTML = active
        ? `<span class="eq-bars"><i></i><i></i><i></i></span><span>暂停</span>`
        : `<span>▶</span><span>朗读播放</span>`;
    }
  });
  const detailBtn = $("#detail-play-btn");
  if (detailBtn && state.currentTag) {
    const active = state.currentTag.id === state.playingTagId && state.isPlaying;
    detailBtn.innerHTML = active
      ? `<span class="eq-bars"><i></i><i></i><i></i></span><span>暂停播放</span>`
      : `<span>▶</span><span>播放语音</span>`;
  }
}

audioEl.addEventListener("play", () => {
  state.isPlaying = true;
  syncPlayingUI();
});
audioEl.addEventListener("pause", () => {
  state.isPlaying = false;
  syncPlayingUI();
});
audioEl.addEventListener("ended", () => {
  state.isPlaying = false;
  syncPlayingUI();
});
audioEl.addEventListener("timeupdate", () => {
  if (audioEl.duration && !Number.isNaN(audioEl.duration)) {
    $("#player-cur").textContent = fmtTime(audioEl.currentTime);
    $("#player-dur").textContent = fmtTime(audioEl.duration);
    $("#player-seek").value = ((audioEl.currentTime / audioEl.duration) * 100).toFixed(1);
  }
});

$("#player-toggle").addEventListener("click", () => {
  if (!audioEl.src) return;
  if (audioEl.paused) audioEl.play().catch(() => {});
  else audioEl.pause();
});
$("#player-seek").addEventListener("input", (e) => {
  if (audioEl.duration) {
    audioEl.currentTime = (Number(e.target.value) / 100) * audioEl.duration;
  }
});
$("#player-close").addEventListener("click", () => {
  audioEl.pause();
  audioEl.removeAttribute("src");
  state.playingTagId = null;
  state.isPlaying = false;
  playerBar.classList.add("hidden");
  syncPlayingUI();
});

// ---------------------------------------------------------------------------
// Auth UI & Modal
// ---------------------------------------------------------------------------
function updateAuthUI() {
  const pill = $("#auth-pill");
  const txt = $("#auth-pill-text");
  pill.classList.toggle("is-admin", state.authenticated);
  txt.textContent = state.authenticated ? "管理员已登录" : "管理员登录";
}

function openLoginModal() {
  $("#login-error").classList.add("hidden");
  $("#login-password").value = "";
  $("#login-modal").classList.remove("hidden");
  setTimeout(() => $("#login-password").focus(), 40);
}

function closeLoginModal() {
  $("#login-modal").classList.add("hidden");
}

$("#auth-pill").addEventListener("click", () => {
  if (state.authenticated) {
    navigate("/admin");
  } else {
    openLoginModal();
  }
});
$("#login-close").addEventListener("click", closeLoginModal);
$("#login-cancel").addEventListener("click", closeLoginModal);
$("#login-modal").addEventListener("click", (e) => {
  if (e.target === $("#login-modal")) closeLoginModal();
});
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pwd = $("#login-password").value;
  const errEl = $("#login-error");
  errEl.classList.add("hidden");
  try {
    await api("/api/auth/login", { method: "POST", body: JSON.stringify({ password: pwd }) });
    state.authenticated = true;
    updateAuthUI();
    closeLoginModal();
    toast("管理员登录成功");
    renderCurrentRoute();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
});

// Zen wallpaper toggle
$("#zen-btn").addEventListener("click", () => {
  document.body.classList.add("zen-mode");
  $("#zen-restore").classList.remove("hidden");
});
$("#zen-restore").addEventListener("click", () => {
  document.body.classList.remove("zen-mode");
  $("#zen-restore").classList.add("hidden");
});

// ---------------------------------------------------------------------------
// SPA Router (History API — F5 refresh ALWAYS stays on current route!)
// ---------------------------------------------------------------------------
function clearPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
}

function navigate(path, { replace = false } = {}) {
  if (replace) {
    history.replaceState({}, "", path);
  } else if (window.location.pathname + window.location.search !== path) {
    history.pushState({}, "", path);
  }
  renderCurrentRoute();
}

document.addEventListener("click", (e) => {
  const link = e.target.closest("a[data-link]");
  if (!link) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  navigate(link.getAttribute("href"));
});

window.addEventListener("popstate", () => {
  renderCurrentRoute();
});

function setActiveNav(routeName) {
  document.querySelectorAll(".nav-link").forEach((el) => {
    el.classList.toggle("active", el.dataset.route === routeName);
  });
}

async function renderCurrentRoute() {
  clearPolling();
  const pathname = window.location.pathname;

  if (pathname === "/" || pathname === "/wall") {
    setActiveNav("wall");
    await renderWallView();
    return;
  }

  const tagMatch = pathname.match(/^\/tag\/(\d+)$/);
  if (tagMatch) {
    setActiveNav("wall");
    await renderTagDetailView(Number(tagMatch[1]));
    return;
  }

  if (pathname === "/compose") {
    setActiveNav("compose");
    await renderComposeView(null);
    return;
  }

  const editMatch = pathname.match(/^\/edit\/(\d+)$/);
  if (editMatch) {
    setActiveNav("compose");
    await renderComposeView(Number(editMatch[1]));
    return;
  }

  if (pathname === "/admin") {
    setActiveNav("admin");
    await renderAdminView();
    return;
  }

  // Fallback unknown path -> render wall without breaking URL history
  setActiveNav("wall");
  await renderWallView();
}

// ---------------------------------------------------------------------------
// View 1: Voice Tag Wall (/wall)
// ---------------------------------------------------------------------------
function statusLabel(status) {
  if (status === "ready") return "秒播就绪";
  if (status === "synthesizing") return "合成中…";
  if (status === "queued") return "排队中";
  return "合成失败";
}

async function renderWallView() {
  const params = new URLSearchParams(window.location.search);
  const voice = params.get("voice") || "";
  const category = params.get("category") || "";
  const q = params.get("q") || "";

  const [listData, st] = await Promise.all([
    api(`/api/tags?voice=${encodeURIComponent(voice)}&category=${encodeURIComponent(category)}&q=${encodeURIComponent(q)}`),
    api("/api/status"),
  ]);
  state.tags = listData.tags || [];
  state.categories = listData.categories || [];
  state.status = st;
  state.authenticated = st.authenticated;
  updateAuthUI();

  const activeJob = st.queue?.active_tag_id;
  const pendingCount = st.queue?.pending_ids?.length || 0;

  viewRoot.innerHTML = `
    <section class="hero-panel glass">
      <div class="hero-top">
        <div class="hero-title">
          <h1>风铃音声标签墙</h1>
          <p>每一张便签都可以用 <strong>dny（中文 v2Pro）</strong> 或 <strong>雪乃（日文 v1）</strong> 本地模型合成并秒播留存。</p>
        </div>
        <div class="hero-stats">
          <span class="stat-chip">共 ${st.tags_total} 条标签 · ${st.tags_ready} 条秒播</span>
          ${activeJob ? `<span class="stat-chip">⏳ 标签 #${activeJob} 合成中 (${st.queue.active_elapsed_sec}s)${pendingCount ? ` · 队列 +${pendingCount}` : ""}</span>` : `<span class="stat-chip">● Orange Pi 5 待命中</span>`}
        </div>
      </div>

      <div class="filter-bar">
        <div class="filter-pills">
          <button class="pill-btn ${voice === "" ? "active" : ""}" data-voice="">全部角色</button>
          <button class="pill-btn ${voice === "dny" ? "active" : ""}" data-voice="dny">dny · 中文</button>
          <button class="pill-btn yukino ${voice === "yukino" ? "active" : ""}" data-voice="yukino">雪乃 · 日文</button>
          ${state.categories.map((c) => `
            <button class="pill-btn ${category === c ? "active" : ""}" data-cat="${esc(c)}"># ${esc(c)}</button>
          `).join("")}
        </div>
        <div class="search-box">
          <input id="wall-search" type="search" value="${esc(q)}" placeholder="搜索标签标题或正文…" />
          ${state.authenticated ? `<a href="/compose" data-link class="primary-btn" style="padding:8px 14px;font-size:13px;white-space:nowrap;">+ 贴标签</a>` : ""}
        </div>
      </div>
    </section>

    ${state.tags.length === 0 ? `
      <div class="empty-state glass">
        <h3>当前筛选下还没有语音标签</h3>
        <p>${state.authenticated ? "点击右上角「贴新标签」创建你的第一条语音便签吧。" : "你可以清空筛选条件，或使用管理员登录贴上新的文字标签。"}</p>
      </div>
    ` : `
      <section class="tag-grid">
        ${state.tags.map((t) => `
          <article class="tag-card glass accent-${esc(t.accent)}" data-tag-id="${t.id}">
            <div>
              <div class="card-head">
                <div class="card-badges">
                  <span class="badge accent-${esc(t.accent)}">${esc(t.preset_short)}</span>
                  <span class="badge cat">${esc(t.category)}</span>
                </div>
                <span class="status-pill ${esc(t.status)}">${statusLabel(t.status)}</span>
              </div>
              <a href="/tag/${t.id}" data-link class="card-title">${esc(t.title)}</a>
              <p class="card-text">${esc(t.text)}</p>
            </div>

            <div class="card-foot">
              <button class="play-btn accent-${esc(t.accent)}" type="button" data-play-id="${t.id}" ${t.status !== "ready" ? "disabled" : ""}>
                <span>▶</span><span>${t.status === "ready" ? "朗读播放" : statusLabel(t.status)}</span>
              </button>
              <div class="card-meta-right">
                ${t.audio_duration ? `<span>${t.audio_duration.toFixed(1)}s</span>` : ""}
                <a href="/tag/${t.id}" data-link class="ghost-btn small">详情</a>
              </div>
            </div>
          </article>
        `).join("")}
      </section>
    `}
  `;

  // Bind filter buttons (sync to URL query so refresh stays on exact filter!)
  viewRoot.querySelectorAll("[data-voice]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = new URLSearchParams(window.location.search);
      const v = btn.dataset.voice;
      if (v) next.set("voice", v);
      else next.delete("voice");
      const qs = next.toString();
      navigate(qs ? `/wall?${qs}` : "/wall");
    });
  });

  viewRoot.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = new URLSearchParams(window.location.search);
      const c = btn.dataset.cat;
      if (next.get("category") === c) next.delete("category");
      else next.set("category", c);
      const qs = next.toString();
      navigate(qs ? `/wall?${qs}` : "/wall");
    });
  });

  let searchTimer = null;
  $("#wall-search")?.addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const next = new URLSearchParams(window.location.search);
      const val = e.target.value.trim();
      if (val) next.set("q", val);
      else next.delete("q");
      const qs = next.toString();
      navigate(qs ? `/wall?${qs}` : "/wall", { replace: true });
    }, 320);
  });

  viewRoot.querySelectorAll("[data-play-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = Number(btn.dataset.playId);
      const tag = state.tags.find((x) => x.id === id);
      if (tag) playTag(tag);
    });
  });

  syncPlayingUI();

  // Poll automatically if any tag is queued or synthesizing
  const hasPending = state.tags.some((t) => t.status === "queued" || t.status === "synthesizing");
  if (hasPending) {
    state.pollTimer = setInterval(() => {
      if (window.location.pathname === "/" || window.location.pathname === "/wall") {
        renderWallView().catch(() => {});
      }
    }, 3000);
  }
}

// ---------------------------------------------------------------------------
// View 2: Single Tag Detail (/tag/:id)
// ---------------------------------------------------------------------------
async function renderTagDetailView(tagId) {
  let tag;
  try {
    tag = await api(`/api/tags/${tagId}`);
  } catch (err) {
    viewRoot.innerHTML = `
      <section class="stage-card glass">
        <h2>找不到该语音标签 (#${tagId})</h2>
        <p class="muted">${esc(err.message)}</p>
        <a href="/wall" data-link class="primary-btn">返回标签墙</a>
      </section>
    `;
    return;
  }
  state.currentTag = tag;

  const isWorking = tag.status === "queued" || tag.status === "synthesizing";

  viewRoot.innerHTML = `
    <section class="stage-card glass">
      <div class="breadcrumb-row">
        <a href="/wall" data-link class="ghost-btn small">← 返回标签墙</a>
        <div class="card-badges">
          <span class="badge accent-${esc(tag.accent)}">${esc(tag.preset_name)}</span>
          <span class="badge cat"># ${esc(tag.category)}</span>
          <span class="status-pill ${esc(tag.status)}">${statusLabel(tag.status)}</span>
        </div>
      </div>

      <h1 style="margin:0 0 8px;font-size:24px;">${esc(tag.title)}</h1>

      ${isWorking ? `
        <div class="synth-banner">
          <div class="spinner"></div>
          <div>
            <strong>${tag.status === "synthesizing" ? `Orange Pi 5 正在用 ${esc(tag.preset_short)} 合成语音（已耗时 ${tag.live_elapsed_sec || 0}s）…` : `正在队列中等待合成（第 ${tag.queue_position || 1} 位）…`}</strong>
            <div style="font-size:12px;opacity:0.85;margin-top:2px;">首次合成完成后将自动缓存到香橙派本地，之后任意人点击都可秒播。刷新本页面仍会停留在当前进度。</div>
          </div>
        </div>
      ` : ""}

      ${tag.status === "failed" ? `
        <div class="synth-banner failed">
          <div>
            <strong>合成失败：</strong> ${esc(tag.error_msg || "未知错误")}
          </div>
        </div>
      ` : ""}

      <div class="detail-text-box">${esc(tag.text)}</div>

      <div class="detail-actions">
        <button id="detail-play-btn" class="play-btn accent-${esc(tag.accent)}" type="button" ${tag.status !== "ready" ? "disabled" : ""}>
          <span>▶</span><span>播放语音</span>
        </button>
        ${tag.status === "ready" ? `<a href="${esc(tag.audio_url)}" download="${esc(tag.title)}.wav" class="ghost-btn">下载 WAV</a>` : ""}
        <button id="copy-link-btn" class="ghost-btn" type="button">复制本页链接</button>
        ${state.authenticated ? `
          <a href="/edit/${tag.id}" data-link class="ghost-btn">编辑标签</a>
          <button id="resynth-btn" class="ghost-btn" type="button">重新合成</button>
          <button id="delete-btn" class="ghost-btn danger" type="button">删除</button>
        ` : ""}
      </div>

      <div class="detail-meta-grid">
        <div class="meta-tile">
          <small>选用语音模型</small>
          <strong>${esc(tag.preset_name)}</strong>
        </div>
        <div class="meta-tile">
          <small>文本语种 / 语速</small>
          <strong>${esc(tag.text_lang)} · ${Number(tag.speed_factor).toFixed(2)}x</strong>
        </div>
        <div class="meta-tile">
          <small>音频时长 / 合成耗时</small>
          <strong>${tag.audio_duration ? `${tag.audio_duration.toFixed(2)}s` : "-"} / ${tag.synth_seconds ? `${tag.synth_seconds.toFixed(1)}s` : "预缓存"}</strong>
        </div>
        <div class="meta-tile">
          <small>更新时间</small>
          <strong>${fmtDate(tag.updated_at)}</strong>
        </div>
      </div>
    </section>
  `;

  $("#detail-play-btn")?.addEventListener("click", () => playTag(tag));
  $("#copy-link-btn")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast("已复制当前标签路由链接");
    } catch {
      toast(window.location.href);
    }
  });
  $("#resynth-btn")?.addEventListener("click", async () => {
    try {
      await api(`/api/tags/${tag.id}/resynthesize`, { method: "POST" });
      toast("已加入重新合成队列");
      renderTagDetailView(tag.id);
    } catch (err) {
      toast(err.message);
    }
  });
  $("#delete-btn")?.addEventListener("click", async () => {
    if (!confirm(`确定删除标签「${tag.title}」吗？`)) return;
    try {
      await api(`/api/tags/${tag.id}`, { method: "DELETE" });
      toast("标签已删除");
      navigate("/wall");
    } catch (err) {
      toast(err.message);
    }
  });

  syncPlayingUI();

  if (isWorking) {
    state.pollTimer = setInterval(() => {
      if (window.location.pathname === `/tag/${tagId}`) {
        renderTagDetailView(tagId).catch(() => {});
      }
    }, 2500);
  }
}

// ---------------------------------------------------------------------------
// View 3: Compose / Edit Tag (/compose, /edit/:id)
// ---------------------------------------------------------------------------
async function renderComposeView(editId) {
  if (!state.authenticated) {
    viewRoot.innerHTML = `
      <section class="stage-card glass" style="max-width:520px;text-align:center;">
        <h2 style="margin-top:0;">贴新标签需要管理员登录</h2>
        <p class="muted">为避免公网访问时被随意触发 CPU 语音合成，新建与编辑标签需先验证管理员密码。</p>
        <button id="inline-login-btn" class="primary-btn" type="button" style="margin-top:8px;">输入管理员密码登录</button>
      </section>
    `;
    $("#inline-login-btn").addEventListener("click", openLoginModal);
    return;
  }

  let editing = null;
  if (editId) {
    try {
      editing = await api(`/api/tags/${editId}`);
    } catch (err) {
      toast(err.message);
      navigate("/wall");
      return;
    }
  }

  let selectedPreset = editing?.voice_preset || "dny_normal";
  let selectedLang = editing?.text_lang || (state.presets.find((p) => p.id === selectedPreset)?.default_text_lang || "zh");

  viewRoot.innerHTML = `
    <section class="stage-card glass">
      <div class="breadcrumb-row">
        <a href="${editing ? `/tag/${editing.id}` : "/wall"}" data-link class="ghost-btn small">← 返回</a>
        <span class="badge cat">${editing ? `编辑标签 #${editing.id}` : "新建语音标签"}</span>
      </div>
      <h2 style="margin:0 0 6px;">${editing ? "编辑文字标签" : "贴一张新语音标签"}</h2>
      <p class="muted" style="margin:0 0 18px;">请手动选择使用 <strong>dny（中文 v2Pro）</strong> 或 <strong>雪乃（日文 v1）</strong>，提交后香橙派会自动在后台合成并缓存音频。</p>

      <form id="compose-form" class="form-stack">
        <div class="field">
          <span>1. 手动选择语音模型与语气</span>
          <div class="preset-grid" id="preset-grid">
            ${state.presets.map((p) => `
              <button type="button" class="preset-card accent-${esc(p.accent)} ${p.id === selectedPreset ? "selected" : ""}" data-preset-id="${esc(p.id)}">
                <span class="badge accent-${esc(p.accent)}">${esc(p.badge)}</span>
                <strong>${esc(p.name)}</strong>
                <p>${esc(p.description)}</p>
              </button>
            `).join("")}
          </div>
        </div>

        <div class="form-row">
          <label class="field">
            <span>2. 标签标题（可选，留空自动提取）</span>
            <input id="f-title" type="text" maxlength="80" value="${esc(editing?.title || "")}" placeholder="例如：晚安留言 / 雪乃早安" />
          </label>
          <label class="field">
            <span>3. 分类标签</span>
            <input id="f-category" type="text" maxlength="24" value="${esc(editing?.category || "日常")}" placeholder="日常 / 语录 / 日文 / 提醒" />
            <div class="chip-row">
              ${["日常", "语录", "问候", "日文", "提醒", "故事"].map((c) => `<button type="button" class="mini-chip" data-quick-cat="${c}">${c}</button>`).join("")}
            </div>
          </label>
        </div>

        <label class="field">
          <span>4. 朗读正文（最多 600 字）</span>
          <textarea id="f-text" maxlength="600" required placeholder="在这里贴入想让模型朗读的中文或日文文本…">${esc(editing?.text || "")}</textarea>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);">
            <span id="char-count">0 / 600 字</span>
            <span>香橙派 CPU 首次合成约需 15～35 秒，合成后永久缓存秒播</span>
          </div>
        </label>

        <div class="form-row">
          <label class="field">
            <span>文本语种（随所选模型自动匹配，可手动覆盖）</span>
            <select id="f-lang">
              <option value="zh" ${selectedLang === "zh" ? "selected" : ""}>中文 / 中英混合 (zh)</option>
              <option value="ja" ${selectedLang === "ja" ? "selected" : ""}>日文 / 日英混合 (ja)</option>
              <option value="en" ${selectedLang === "en" ? "selected" : ""}>英文 (en)</option>
              <option value="auto" ${selectedLang === "auto" ? "selected" : ""}>多语种自动切分 (auto)</option>
            </select>
          </label>
          <label class="field">
            <span>朗读语速：<strong id="speed-val">${Number(editing?.speed_factor || 1.0).toFixed(2)}x</strong></span>
            <input id="f-speed" type="range" min="0.8" max="1.3" step="0.05" value="${Number(editing?.speed_factor || 1.0).toFixed(2)}" style="margin-top:10px;accent-color:var(--accent-dny);" />
          </label>
        </div>

        <div id="compose-error" class="form-error hidden"></div>

        <div style="display:flex;gap:12px;justify-content:flex-end;margin-top:4px;">
          <a href="${editing ? `/tag/${editing.id}` : "/wall"}" data-link class="ghost-btn">取消</a>
          <button id="compose-submit" type="submit" class="primary-btn">
            ${editing ? "保存并更新语音" : "贴上标签并合成语音"}
          </button>
        </div>
      </form>
    </section>
  `;

  const textArea = $("#f-text");
  const updateCount = () => {
    $("#char-count").textContent = `${textArea.value.length} / 600 字`;
  };
  textArea.addEventListener("input", updateCount);
  updateCount();

  $("#f-speed").addEventListener("input", (e) => {
    $("#speed-val").textContent = `${Number(e.target.value).toFixed(2)}x`;
  });

  viewRoot.querySelectorAll("[data-quick-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      $("#f-category").value = btn.dataset.quickCat;
    });
  });

  viewRoot.querySelectorAll("[data-preset-id]").forEach((card) => {
    card.addEventListener("click", () => {
      selectedPreset = card.dataset.presetId;
      viewRoot.querySelectorAll("[data-preset-id]").forEach((c) => c.classList.remove("selected"));
      card.classList.add("selected");
      const preset = state.presets.find((p) => p.id === selectedPreset);
      if (preset) {
        $("#f-lang").value = preset.default_text_lang;
      }
    });
  });

  $("#compose-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("#compose-error");
    errEl.classList.add("hidden");
    const submitBtn = $("#compose-submit");
    submitBtn.disabled = true;

    const payload = {
      title: $("#f-title").value.trim(),
      text: $("#f-text").value.trim(),
      voice_preset: selectedPreset,
      text_lang: $("#f-lang").value,
      speed_factor: Number($("#f-speed").value),
      category: $("#f-category").value.trim() || "日常",
    };

    try {
      const saved = editing
        ? await api(`/api/tags/${editing.id}`, { method: "PUT", body: JSON.stringify(payload) })
        : await api("/api/tags", { method: "POST", body: JSON.stringify(payload) });
      toast(editing ? "标签已保存" : "标签已贴出，香橙派开始合成语音…");
      navigate(`/tag/${saved.id}`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
      submitBtn.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------------
// View 4: Admin & System Telemetry (/admin)
// ---------------------------------------------------------------------------
async function renderAdminView() {
  const [st, listData] = await Promise.all([api("/api/status"), api("/api/tags")]);
  state.status = st;
  state.tags = listData.tags || [];
  state.authenticated = st.authenticated;
  updateAuthUI();

  const loadedLabels = st.loaded_models.length
    ? st.loaded_models.map((g) => (g === "dny_v2pro" ? "dny (v2Pro)" : "雪乃 (v1)")).join(" · ")
    : "尚未常驻（首次合成时自动加载）";

  viewRoot.innerHTML = `
    <section class="telemetry-grid">
      <div class="telemetry-card glass">
        <small>运行设备</small>
        <div class="big-num" style="font-size:18px;">${esc(st.device)}</div>
      </div>
      <div class="telemetry-card glass">
        <small>内存占用</small>
        <div class="big-num">${st.ram_used_gb} / ${st.ram_total_gb} GB</div>
      </div>
      <div class="telemetry-card glass">
        <small>TF 卡剩余空间</small>
        <div class="big-num">${st.disk_free_gb} GB</div>
      </div>
      <div class="telemetry-card glass">
        <small>语音标签 / 合成队列</small>
        <div class="big-num">${st.tags_ready} / ${st.tags_total} 就绪</div>
      </div>
    </section>

    <section class="stage-card glass" style="max-width:none;margin-bottom:20px;">
      <div class="breadcrumb-row" style="margin-bottom:10px;">
        <h2 style="margin:0;font-size:19px;">模型驻留与管理员控制</h2>
        ${state.authenticated
          ? `<button id="logout-btn" class="ghost-btn danger small" type="button">退出管理员登录</button>`
          : `<button id="admin-login-btn" class="primary-btn" style="padding:8px 16px;font-size:13px;" type="button">登录管理员</button>`}
      </div>
      <p class="muted" style="margin:0 0 14px;">当前内存常驻模型：<strong>${esc(loadedLabels)}</strong></p>

      ${state.authenticated ? `
        <div class="detail-actions">
          <button class="ghost-btn" id="warm-dny" type="button">预热 dny (中文 v2Pro)</button>
          <button class="ghost-btn" id="warm-yukino" type="button">预热雪乃 (日文 v1)</button>
          <button class="ghost-btn danger" id="unload-models" type="button">释放常驻模型内存</button>
          <a href="/compose" data-link class="primary-btn" style="padding:8px 16px;font-size:13px;">+ 贴新标签</a>
        </div>
      ` : `<p class="muted">登录后可在此管理标签、预热或释放香橙派内存中的语音模型。</p>`}
    </section>

    <section class="glass table-wrap">
      <table class="admin-table">
        <thead>
          <tr>
            <th>#</th>
            <th>标题</th>
            <th>语音模型</th>
            <th>状态</th>
            <th>时长 / 耗时</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          ${state.tags.map((t) => `
            <tr>
              <td>${t.id}</td>
              <td><a href="/tag/${t.id}" data-link style="font-weight:600;">${esc(t.title)}</a></td>
              <td><span class="badge accent-${esc(t.accent)}">${esc(t.preset_short)}</span></td>
              <td><span class="status-pill ${esc(t.status)}">${statusLabel(t.status)}</span></td>
              <td>${t.audio_duration ? `${t.audio_duration.toFixed(1)}s` : "-"} / ${t.synth_seconds ? `${t.synth_seconds.toFixed(1)}s` : "缓存"}</td>
              <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${t.status === "ready" ? `<button class="ghost-btn small" data-tbl-play="${t.id}" type="button">播放</button>` : ""}
                  ${state.authenticated ? `
                    <a href="/edit/${t.id}" data-link class="ghost-btn small">编辑</a>
                    <button class="ghost-btn small" data-tbl-resynth="${t.id}" type="button">重合成</button>
                    <button class="ghost-btn danger small" data-tbl-del="${t.id}" type="button">删除</button>
                  ` : ""}
                </div>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </section>
  `;

  $("#admin-login-btn")?.addEventListener("click", openLoginModal);
  $("#logout-btn")?.addEventListener("click", async () => {
    await api("/api/auth/logout", { method: "POST" });
    state.authenticated = false;
    updateAuthUI();
    toast("已退出管理员登录");
    renderAdminView();
  });

  async function doWarmup(presetId, btn) {
    btn.disabled = true;
    toast("正在香橙派内存中加载模型，请稍候…");
    try {
      const r = await api("/api/admin/warmup", { method: "POST", body: JSON.stringify({ preset_id: presetId }) });
      toast(`模型加载完成（耗时 ${r.load_seconds}s）`);
      renderAdminView();
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
    }
  }

  $("#warm-dny")?.addEventListener("click", (e) => doWarmup("dny_normal", e.currentTarget));
  $("#warm-yukino")?.addEventListener("click", (e) => doWarmup("yukino_strong", e.currentTarget));
  $("#unload-models")?.addEventListener("click", async () => {
    await api("/api/admin/unload", { method: "POST" });
    toast("已释放常驻模型内存");
    renderAdminView();
  });

  viewRoot.querySelectorAll("[data-tbl-play]").forEach((b) => {
    b.addEventListener("click", () => {
      const t = state.tags.find((x) => x.id === Number(b.dataset.tblPlay));
      if (t) playTag(t);
    });
  });
  viewRoot.querySelectorAll("[data-tbl-resynth]").forEach((b) => {
    b.addEventListener("click", async () => {
      await api(`/api/tags/${b.dataset.tblResynth}/resynthesize`, { method: "POST" });
      toast("已加入重新合成队列");
      renderAdminView();
    });
  });
  viewRoot.querySelectorAll("[data-tbl-del]").forEach((b) => {
    b.addEventListener("click", async () => {
      const id = Number(b.dataset.tblDel);
      if (!confirm(`确定删除标签 #${id} 吗？`)) return;
      await api(`/api/tags/${id}`, { method: "DELETE" });
      toast("已删除");
      renderAdminView();
    });
  });
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------
async function init() {
  try {
    const [me, presetsData] = await Promise.all([api("/api/auth/me"), api("/api/presets")]);
    state.authenticated = Boolean(me.authenticated);
    state.presets = presetsData.presets || [];
    updateAuthUI();
  } catch (err) {
    console.error("Bootstrap error:", err);
  }
  await renderCurrentRoute();
}

init();
