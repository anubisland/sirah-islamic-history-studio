/* ==========================================================================
   Sirah & Islamic History Studio — Interactive Arabic RTL PWA Logic
   Zero dependencies | LocalStorage persistence | Offline-ready PWA
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY = 'sirahStudioState_v1';
  const DATA_URL = './data/sirah-history.json';

  let appData = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;
  let currentLessonAudio = null;
  const PLAYBACK_RATES = [1, 1.25, 1.5, 0.85];
  let currentRateIndex = 0;

  const uiState = {
    currentView: 'overview',
    previousView: 'pillars',
    activePillar: 'all',
    lessonQuery: '',
    activeEra: 'all',
    timelineQuery: '',
    activeShamailCat: 'all',
    activeQuizCat: 'all',
    currentLessonId: null
  };

  let userState = loadUserState();

  function defaultUserState() {
    return {
      theme: 'light',
      fontSize: 'normal',
      completedLessons: [],
      savedShamail: [],
      quizAnswers: {}
    };
  }

  function loadUserState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultUserState();
      return { ...defaultUserState(), ...JSON.parse(raw) };
    } catch {
      return defaultUserState();
    }
  }

  function saveUserState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(userState));
    } catch {
      // Ignore storage quota errors
    }
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  /* ========================================================================
     Theme & Font Preferences
     ======================================================================== */
  function applyPreferences() {
    document.documentElement.setAttribute('data-theme', userState.theme);
    document.documentElement.setAttribute('data-font', userState.fontSize);

    const metaTheme = document.getElementById('metaThemeColor');
    if (metaTheme) {
      metaTheme.setAttribute('content', userState.theme === 'dark' ? '#06100d' : '#FAF8F5');
    }

    document.querySelectorAll('[data-font]').forEach((btn) => {
      if (btn.tagName === 'BUTTON') {
        const active = btn.getAttribute('data-font') === userState.fontSize;
        btn.classList.toggle('btn-primary', active);
        btn.classList.toggle('btn-outline', !active);
      }
    });
  }

  function formatAudioTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function stopLessonAudio() {
    if (currentLessonAudio) {
      currentLessonAudio.pause();
      currentLessonAudio.src = '';
      currentLessonAudio = null;
    }
  }

  /* ========================================================================
     Navigation & View Switching
     ======================================================================== */
  function switchView(viewName, { pushHash = true } = {}) {
    const validViews = ['overview', 'pillars', 'timeline', 'shamail', 'quiz', 'references', 'lesson'];
    if (!validViews.includes(viewName)) viewName = 'overview';

    if (uiState.currentView === 'lesson' && viewName !== 'lesson') {
      stopLessonAudio();
    }

    if (viewName !== 'lesson') {
      uiState.previousView = viewName;
    }
    uiState.currentView = viewName;

    document.querySelectorAll('.view-section').forEach((sec) => {
      const isTarget = sec.id === `view-${viewName}`;
      sec.hidden = !isTarget;
      sec.classList.toggle('active', isTarget);
    });

    const navView = viewName === 'lesson' ? uiState.previousView : viewName;
    document.querySelectorAll('.nav-tab').forEach((tab) => {
      const active = tab.getAttribute('data-view') === navView;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-current', active ? 'page' : 'false');
    });

    if (pushHash && viewName !== 'lesson') {
      history.replaceState(null, '', `#${viewName}`);
    }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  /* ========================================================================
     Render: Overview
     ======================================================================== */
  function renderOverview() {
    const totalLessons = appData.lessons.length;
    const completedCount = userState.completedLessons.length;
    const totalTimeline = appData.timelineEvents.length;
    const totalShamail = appData.shamailCards.length;
    const quizScore = computeQuizScore();

    const statsEl = document.getElementById('heroStats');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="stat-tile">
          <span class="stat-value">${completedCount} / ${totalLessons}</span>
          <span class="stat-label">دروس مكتملة</span>
        </div>
        <div class="stat-tile">
          <span class="stat-value">${totalTimeline}</span>
          <span class="stat-label">محطة في الخط الزمني</span>
        </div>
        <div class="stat-tile">
          <span class="stat-value">${userState.savedShamail.length} / ${totalShamail}</span>
          <span class="stat-label">شمائل للاقتداء</span>
        </div>
        <div class="stat-tile">
          <span class="stat-value">${quizScore.correct} / ${quizScore.total}</span>
          <span class="stat-label">نتيجة الاختبار</span>
        </div>
      `;
    }

    const pillarsGrid = document.getElementById('overviewPillarsGrid');
    if (pillarsGrid) {
      pillarsGrid.innerHTML = appData.pillars
        .map((p) => {
          const count = appData.lessons.filter((l) => l.pillarId === p.id).length;
          return `
            <button type="button" class="pillar-card card-${escapeHtml(p.color)}" data-jump-pillar="${escapeHtml(p.id)}">
              <div class="pillar-card-top">
                <span class="pillar-emoji" aria-hidden="true">${escapeHtml(p.emoji)}</span>
                <span class="pillar-count">${count} دروس تأصيلية</span>
              </div>
              <h4>${escapeHtml(p.title)}</h4>
              <p>${escapeHtml(p.description)}</p>
            </button>
          `;
        })
        .join('');

      pillarsGrid.querySelectorAll('[data-jump-pillar]').forEach((btn) => {
        btn.addEventListener('click', () => {
          uiState.activePillar = btn.getAttribute('data-jump-pillar');
          renderPillarFilters();
          renderLessons();
          switchView('pillars');
        });
      });
    }
  }

  /* ========================================================================
     Render: Pillars & Lessons
     ======================================================================== */
  function renderPillarFilters() {
    const container = document.getElementById('pillarFilterPills');
    if (!container) return;

    const pills = [
      { id: 'all', label: '✨ جميع المحاور' },
      ...appData.pillars.map((p) => ({ id: p.id, label: `${p.emoji} ${p.shortTitle}` }))
    ];

    container.innerHTML = pills
      .map(
        (pill) => `
          <button type="button" class="filter-pill ${uiState.activePillar === pill.id ? 'active' : ''}" data-pillar-filter="${escapeHtml(pill.id)}">
            ${escapeHtml(pill.label)}
          </button>
        `
      )
      .join('');

    container.querySelectorAll('[data-pillar-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.activePillar = btn.getAttribute('data-pillar-filter');
        renderPillarFilters();
        renderLessons();
      });
    });
  }

  function renderLessons() {
    const grid = document.getElementById('lessonsGrid');
    if (!grid) return;

    const q = uiState.lessonQuery.trim().toLowerCase();
    const filtered = appData.lessons.filter((lesson) => {
      const matchPillar = uiState.activePillar === 'all' || lesson.pillarId === uiState.activePillar;
      const matchQuery =
        !q ||
        lesson.title.toLowerCase().includes(q) ||
        lesson.subtitle.toLowerCase().includes(q) ||
        lesson.summary.toLowerCase().includes(q) ||
        lesson.eraLabel.toLowerCase().includes(q);
      return matchPillar && matchQuery;
    });

    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state">لا توجد دروس مطابقة للبحث الحالي. جرّب كلمة بحث أخرى.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((lesson) => {
        const isDone = userState.completedLessons.includes(lesson.id);
        return `
          <article class="lesson-card card-${escapeHtml(lesson.color)}" data-open-lesson="${escapeHtml(lesson.id)}" tabindex="0" role="button">
            <div class="lesson-card-head">
              <span class="lesson-era-chip">${escapeHtml(lesson.eraLabel)}</span>
              ${isDone ? '<span class="done-badge">✓ مكتمل</span>' : ''}
            </div>
            <h3>${escapeHtml(lesson.title)}</h3>
            <p class="lesson-card-sub">${escapeHtml(lesson.subtitle)}</p>
            <div class="lesson-card-foot">
              <span class="audio-badge">🎧 صوتي</span>
              <span>اقرأ واستمع ←</span>
            </div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-open-lesson]').forEach((card) => {
      const open = () => openLesson(card.getAttribute('data-open-lesson'));
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });
  }

  function openLesson(lessonId) {
    const lessonIndex = appData.lessons.findIndex((l) => l.id === lessonId);
    if (lessonIndex === -1) return;

    stopLessonAudio();
    uiState.currentLessonId = lessonId;
    const lesson = appData.lessons[lessonIndex];
    const pillar = appData.pillars.find((p) => p.id === lesson.pillarId);
    const isDone = userState.completedLessons.includes(lesson.id);
    const prevLesson = lessonIndex > 0 ? appData.lessons[lessonIndex - 1] : null;
    const nextLesson = lessonIndex < appData.lessons.length - 1 ? appData.lessons[lessonIndex + 1] : null;
    const audioSrc = `./audio/${lesson.id}.mp3`;

    const container = document.getElementById('lessonDetailContainer');
    if (!container) return;

    container.innerHTML = `
      <article class="lesson-detail-card">
        <div class="lesson-detail-topbar">
          <button type="button" class="btn btn-outline btn-sm" id="backFromLessonBtn">→ العودة</button>
          <button type="button" class="btn ${isDone ? 'btn-primary' : 'btn-soft-gold'} btn-sm" id="toggleLessonDoneBtn">
            ${isDone ? '✓ تم إتمام هذا الدرس' : '○ تحديد كمكتمل'}
          </button>
        </div>

        <span class="lesson-era-chip">${pillar ? escapeHtml(`${pillar.emoji} ${pillar.shortTitle} • `) : ''}${escapeHtml(lesson.eraLabel)}</span>
        <h2 class="lesson-detail-title">${escapeHtml(lesson.title)}</h2>
        <p class="lesson-detail-sub">${escapeHtml(lesson.subtitle)}</p>

        <div class="lesson-audio-player" aria-label="مشغل الصوت للدرس">
          <div class="audio-player-head">
            <span class="audio-player-title">🎧 استمع للدرس (بصوت شاكر وتلاوة الشيخ الحصري)</span>
            <button type="button" class="audio-speed-btn" id="audioSpeedBtn" title="سرعة القراءة">${PLAYBACK_RATES[currentRateIndex]}x</button>
          </div>
          <div class="audio-controls-row">
            <button type="button" class="audio-play-btn" id="audioPlayBtn">▶ تشغيل</button>
            <button type="button" class="audio-skip-btn" id="audioBackBtn" title="رجوع 10 ثوانٍ">↺ 10ث</button>
            <button type="button" class="audio-skip-btn" id="audioFwdBtn" title="تقديم 10 ثوانٍ">10ث ↻</button>
            <div class="audio-progress-wrap">
              <input type="range" class="audio-seek" id="audioSeek" min="0" max="100" value="0" step="0.1" aria-label="تقدم الصوت" />
              <span class="audio-time" id="audioTime">00:00 / 00:00</span>
            </div>
          </div>
        </div>

        <div class="detail-block">
          <h4>📖 خلاصة الدرس والسياق</h4>
          <p style="margin:0">${escapeHtml(lesson.summary)}</p>
        </div>

        <div class="detail-block evidence-quran">
          <h4>📗 من هدي القرآن الكريم</h4>
          <p class="quran-text">${escapeHtml(lesson.quranEvidence)}</p>
        </div>

        <div class="detail-block evidence-hadith">
          <h4>📜 من السنة والسيرة الموثّقة</h4>
          <p style="margin:0">${escapeHtml(lesson.hadithEvidence)}</p>
        </div>

        <div class="detail-block">
          <h4>🏛️ فائدة علمية ومنهجية أهل السنة</h4>
          <p style="margin:0">${escapeHtml(lesson.scholarlyNote)}</p>
        </div>

        <div class="detail-block">
          <h4>✦ أبرز المحاور والمحطات</h4>
          <ul class="detail-points">
            ${lesson.keyPoints.map((pt) => `<li>${escapeHtml(pt)}</li>`).join('')}
          </ul>
        </div>

        <div class="detail-block evidence-practice">
          <h4>🌱 الخطوة العملية والتطبيق اليومي</h4>
          <p style="margin:0">${escapeHtml(lesson.practicalStep)}</p>
        </div>

        <div class="detail-block">
          <h4>📚 المصادر والمراجع المعتمدة</h4>
          <div class="ref-chips">
            ${lesson.references.map((ref) => `<span class="ref-chip">${escapeHtml(ref)}</span>`).join('')}
          </div>
        </div>

        <div class="lesson-nav-bar">
          ${prevLesson ? `<button type="button" class="btn btn-outline btn-sm" data-nav-lesson="${escapeHtml(prevLesson.id)}">→ الدرس السابق: ${escapeHtml(prevLesson.title)}</button>` : '<span></span>'}
          ${nextLesson ? `<button type="button" class="btn btn-primary btn-sm" data-nav-lesson="${escapeHtml(nextLesson.id)}">الدرس التالي: ${escapeHtml(nextLesson.title)} ←</button>` : ''}
        </div>
      </article>
    `;

    document.getElementById('backFromLessonBtn')?.addEventListener('click', () => {
      switchView(uiState.previousView || 'pillars');
    });

    document.getElementById('toggleLessonDoneBtn')?.addEventListener('click', () => {
      const idx = userState.completedLessons.indexOf(lesson.id);
      if (idx === -1) {
        userState.completedLessons.push(lesson.id);
        showToast('أحسنت! تم حفظ إتمام الدرس في تقدمك المحلي.');
      } else {
        userState.completedLessons.splice(idx, 1);
        showToast('تم إلغاء علامة الإتمام عن هذا الدرس.');
      }
      saveUserState();
      renderOverview();
      renderLessons();
      openLesson(lesson.id);
    });

    container.querySelectorAll('[data-nav-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => openLesson(btn.getAttribute('data-nav-lesson')));
    });

    // Wire Lesson Audio Player
    const audio = new Audio(audioSrc);
    audio.preload = 'metadata';
    audio.playbackRate = PLAYBACK_RATES[currentRateIndex];
    currentLessonAudio = audio;

    const playBtn = document.getElementById('audioPlayBtn');
    const backBtn = document.getElementById('audioBackBtn');
    const fwdBtn = document.getElementById('audioFwdBtn');
    const speedBtn = document.getElementById('audioSpeedBtn');
    const seekInput = document.getElementById('audioSeek');
    const timeLabel = document.getElementById('audioTime');

    const updateTimeUI = () => {
      const cur = audio.currentTime || 0;
      const dur = audio.duration || 0;
      if (timeLabel) timeLabel.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(dur)}`;
      if (seekInput && dur > 0) seekInput.value = String((cur / dur) * 100);
    };

    audio.addEventListener('loadedmetadata', updateTimeUI);
    audio.addEventListener('timeupdate', updateTimeUI);
    audio.addEventListener('ended', () => {
      if (playBtn) playBtn.textContent = '▶ تشغيل';
    });
    audio.addEventListener('error', () => {
      if (playBtn) playBtn.textContent = '▶ تشغيل';
      showToast('تعذر تحميل ملف الصوت لهذا الدرس.');
    });

    playBtn?.addEventListener('click', async () => {
      if (audio.paused) {
        try {
          await audio.play();
          playBtn.textContent = '⏸ إيقاف مؤقت';
        } catch {
          showToast('تعذر تشغيل الصوت تلقائياً.');
        }
      } else {
        audio.pause();
        playBtn.textContent = '▶ تشغيل';
      }
    });

    backBtn?.addEventListener('click', () => {
      audio.currentTime = Math.max(0, (audio.currentTime || 0) - 10);
    });

    fwdBtn?.addEventListener('click', () => {
      if (Number.isFinite(audio.duration)) {
        audio.currentTime = Math.min(audio.duration, (audio.currentTime || 0) + 10);
      }
    });

    speedBtn?.addEventListener('click', () => {
      currentRateIndex = (currentRateIndex + 1) % PLAYBACK_RATES.length;
      audio.playbackRate = PLAYBACK_RATES[currentRateIndex];
      speedBtn.textContent = `${PLAYBACK_RATES[currentRateIndex]}x`;
    });

    seekInput?.addEventListener('input', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = (Number(seekInput.value) / 100) * audio.duration;
      }
    });

    switchView('lesson', { pushHash: false });
  }

  /* ========================================================================
     Render: Interactive Timeline & Era Explorer
     ======================================================================== */
  function renderTimelineFilters() {
    const container = document.getElementById('timelineEraPills');
    if (!container) return;

    container.innerHTML = appData.timelineEras
      .map(
        (era) => `
          <button type="button" class="filter-pill ${uiState.activeEra === era.id ? 'active' : ''}" data-era-filter="${escapeHtml(era.id)}">
            ${escapeHtml(era.emoji)} ${escapeHtml(era.label)}
          </button>
        `
      )
      .join('');

    container.querySelectorAll('[data-era-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.activeEra = btn.getAttribute('data-era-filter');
        renderTimelineFilters();
        renderTimeline();
      });
    });
  }

  function renderTimeline() {
    const list = document.getElementById('timelineList');
    if (!list) return;

    const q = uiState.timelineQuery.trim().toLowerCase();
    const filtered = appData.timelineEvents.filter((ev) => {
      const matchEra = uiState.activeEra === 'all' || ev.eraId === uiState.activeEra;
      const matchQuery =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.summary.toLowerCase().includes(q) ||
        ev.location.toLowerCase().includes(q) ||
        ev.hijriDate.toLowerCase().includes(q);
      return matchEra && matchQuery;
    });

    if (!filtered.length) {
      list.innerHTML = `<div class="empty-state">لا توجد محطات زمنية مطابقة للبحث الحالي.</div>`;
      return;
    }

    list.innerHTML = filtered
      .map(
        (ev) => `
          <article class="timeline-card card-${escapeHtml(ev.color)}">
            <div class="timeline-meta">
              <span class="timeline-date">📅 ${escapeHtml(ev.hijriDate)} (${escapeHtml(ev.gregorianDate)})</span>
              <span class="timeline-loc">📍 ${escapeHtml(ev.location)}</span>
            </div>
            <h3>${escapeHtml(ev.title)}</h3>
            <p class="timeline-summary">${escapeHtml(ev.summary)}</p>
            <div class="timeline-insights">
              <div class="insight-box">
                <strong>🔗 السبب والأثر التاريخي</strong>
                ${escapeHtml(ev.causeAndEffect)}
              </div>
              <div class="insight-box">
                <strong>💡 الدرس التطبيقي</strong>
                ${escapeHtml(ev.lesson)}
              </div>
            </div>
            <div class="timeline-footer">
              <span class="citation-text">📚 ${escapeHtml(ev.citation)}</span>
              ${
                ev.relatedLessonId
                  ? `<button type="button" class="btn btn-outline btn-sm" data-timeline-lesson="${escapeHtml(ev.relatedLessonId)}">اقرأ الدرس المرتبط ←</button>`
                  : ''
              }
            </div>
          </article>
        `
      )
      .join('');

    list.querySelectorAll('[data-timeline-lesson]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.previousView = 'timeline';
        openLesson(btn.getAttribute('data-timeline-lesson'));
      });
    });
  }

  /* ========================================================================
     Render: Shama'il Cards
     ======================================================================== */
  function renderShamailFilters() {
    const container = document.getElementById('shamailFilterPills');
    if (!container) return;

    container.innerHTML = appData.shamailCategories
      .map(
        (cat) => `
          <button type="button" class="filter-pill ${uiState.activeShamailCat === cat.id ? 'active' : ''}" data-shamail-cat="${escapeHtml(cat.id)}">
            ${escapeHtml(cat.label)}
          </button>
        `
      )
      .join('');

    container.querySelectorAll('[data-shamail-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.activeShamailCat = btn.getAttribute('data-shamail-cat');
        renderShamailFilters();
        renderShamail();
      });
    });
  }

  function renderShamail() {
    const grid = document.getElementById('shamailGrid');
    const pill = document.getElementById('shamailProgressPill');
    if (pill) {
      pill.textContent = `الاقتداء المفعّل: ${userState.savedShamail.length} / ${appData.shamailCards.length}`;
    }
    if (!grid) return;

    const filtered = appData.shamailCards.filter(
      (c) => uiState.activeShamailCat === 'all' || c.categoryId === uiState.activeShamailCat
    );

    grid.innerHTML = filtered
      .map((card) => {
        const isSaved = userState.savedShamail.includes(card.id);
        return `
          <article class="shamail-card card-${escapeHtml(card.color)}">
            <div class="shamail-head">
              <span class="shamail-icon" aria-hidden="true">${escapeHtml(card.icon)}</span>
              <span class="lesson-era-chip">${escapeHtml(card.narrator)}</span>
            </div>
            <h3>${escapeHtml(card.title)}</h3>
            <blockquote class="shamail-quote">${escapeHtml(card.narration)}</blockquote>
            <div class="shamail-meta">📚 ${escapeHtml(card.source)}</div>
            <p class="shamail-explain">${escapeHtml(card.explanation)}</p>
            <div class="shamail-practice">
              <strong>🌱 اقتداء اليوم:</strong> ${escapeHtml(card.dailyPractice)}
            </div>
            <button type="button" class="btn btn-sm ${isSaved ? 'shamail-toggle-btn saved' : 'btn-outline shamail-toggle-btn'}" data-toggle-shamail="${escapeHtml(card.id)}">
              ${isSaved ? '✓ ضمن اقتدائي اليومي' : '✦ أضف للاقتداء اليومي'}
            </button>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-toggle-shamail]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-shamail');
        const idx = userState.savedShamail.indexOf(id);
        if (idx === -1) {
          userState.savedShamail.push(id);
          showToast('تمت إضافة هذه الشمائل إلى قائمة اقتدائك اليومي.');
        } else {
          userState.savedShamail.splice(idx, 1);
          showToast('تمت إزالة البطاقة من قائمة الاقتداء.');
        }
        saveUserState();
        renderOverview();
        renderShamail();
      });
    });
  }

  /* ========================================================================
     Render: Interactive Quiz & Scenarios
     ======================================================================== */
  function computeQuizScore() {
    const total = appData.quizQuestions.length;
    let answered = 0;
    let correct = 0;
    appData.quizQuestions.forEach((q) => {
      if (userState.quizAnswers[q.id] !== undefined) {
        answered++;
        if (userState.quizAnswers[q.id] === q.correctIndex) correct++;
      }
    });
    return { total, answered, correct };
  }

  function renderQuizFilters() {
    const container = document.getElementById('quizFilterPills');
    if (!container) return;

    const cats = ['all', ...new Set(appData.quizQuestions.map((q) => q.category))];
    container.innerHTML = cats
      .map(
        (cat) => `
          <button type="button" class="filter-pill ${uiState.activeQuizCat === cat ? 'active' : ''}" data-quiz-cat="${escapeHtml(cat)}">
            ${cat === 'all' ? '✨ جميع الأسئلة' : escapeHtml(cat)}
          </button>
        `
      )
      .join('');

    container.querySelectorAll('[data-quiz-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.activeQuizCat = btn.getAttribute('data-quiz-cat');
        renderQuizFilters();
        renderQuiz();
      });
    });
  }

  function renderQuiz() {
    const list = document.getElementById('quizList');
    const score = computeQuizScore();

    const scorePill = document.getElementById('quizScorePill');
    const progressText = document.getElementById('quizProgressText');
    const progressFill = document.getElementById('quizProgressFill');

    if (scorePill) scorePill.textContent = `النتيجة: ${score.correct} / ${score.total}`;
    if (progressText) progressText.textContent = `أجبت عن ${score.answered} من ${score.total} سؤالاً (إجابات صحيحة: ${score.correct})`;
    if (progressFill) progressFill.style.width = `${score.total ? Math.round((score.answered / score.total) * 100) : 0}%`;

    if (!list) return;

    const filtered = appData.quizQuestions.filter(
      (q) => uiState.activeQuizCat === 'all' || q.category === uiState.activeQuizCat
    );

    list.innerHTML = filtered
      .map((q, idx) => {
        const chosen = userState.quizAnswers[q.id];
        const isAnswered = chosen !== undefined;
        const isRight = chosen === q.correctIndex;

        return `
          <article class="quiz-card card-${escapeHtml(q.color)}">
            <div class="quiz-q-head">
              <span class="lesson-era-chip">${escapeHtml(q.category)}</span>
              <span class="citation-text">سؤال ${idx + 1}</span>
            </div>
            <h3 class="quiz-q-title">${escapeHtml(q.question)}</h3>
            <div class="quiz-options">
              ${q.options
                .map((opt, optIdx) => {
                  let cls = 'quiz-option';
                  if (isAnswered) {
                    if (optIdx === q.correctIndex) cls += ' correct';
                    else if (optIdx === chosen) cls += ' wrong';
                  }
                  return `
                    <button type="button" class="${cls}" data-quiz-id="${escapeHtml(q.id)}" data-opt-idx="${optIdx}" ${isAnswered ? 'disabled' : ''}>
                      ${escapeHtml(opt)}
                    </button>
                  `;
                })
                .join('')}
            </div>
            ${
              isAnswered
                ? `
                  <div class="quiz-feedback">
                    <div class="quiz-feedback-status">${isRight ? '✅ إجابة موفّقة!' : '💡 الإجابة الصحيحة موضحة أعلاه'}</div>
                    <p style="margin:0 0 0.35rem">${escapeHtml(q.explanation)}</p>
                    <div class="citation-text">📚 المصدر: ${escapeHtml(q.source)}</div>
                  </div>
                `
                : ''
            }
          </article>
        `;
      })
      .join('');

    list.querySelectorAll('[data-quiz-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qId = btn.getAttribute('data-quiz-id');
        const optIdx = Number(btn.getAttribute('data-opt-idx'));
        userState.quizAnswers[qId] = optIdx;
        saveUserState();
        renderOverview();
        renderQuiz();
      });
    });
  }

  /* ========================================================================
     Render: Authoritative References
     ======================================================================== */
  function renderReferences() {
    const grid = document.getElementById('referencesGrid');
    if (!grid) return;

    grid.innerHTML = appData.references
      .map(
        (ref) => `
          <article class="ref-card card-${escapeHtml(ref.color)}">
            <span class="ref-cat">${escapeHtml(ref.category)}</span>
            <h3>${escapeHtml(ref.title)}</h3>
            <div class="ref-author">${escapeHtml(ref.author)}</div>
            <p>${escapeHtml(ref.description)}</p>
          </article>
        `
      )
      .join('');
  }

  /* ========================================================================
     Settings Modal, PWA Install & Global Events
     ======================================================================== */
  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.tagName === 'A') e.preventDefault();
        switchView(el.getAttribute('data-view'));
      });
    });

    document.getElementById('lessonSearchInput')?.addEventListener('input', (e) => {
      uiState.lessonQuery = e.target.value;
      renderLessons();
    });

    document.getElementById('timelineSearchInput')?.addEventListener('input', (e) => {
      uiState.timelineQuery = e.target.value;
      renderTimeline();
    });

    document.getElementById('resetQuizBtn')?.addEventListener('click', () => {
      userState.quizAnswers = {};
      saveUserState();
      renderOverview();
      renderQuiz();
      showToast('تمت إعادة ضبط الاختبار بنجاح.');
    });

    // Settings Modal
    const modal = document.getElementById('settingsModal');
    const openSettings = () => {
      if (modal) modal.hidden = false;
    };
    const closeSettings = () => {
      if (modal) modal.hidden = true;
    };

    document.getElementById('openSettingsBtn')?.addEventListener('click', openSettings);
    document.getElementById('closeSettingsModalBtn')?.addEventListener('click', closeSettings);
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) closeSettings();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal && !modal.hidden) closeSettings();
    });

    document.getElementById('modalThemeToggleBtn')?.addEventListener('click', () => {
      userState.theme = userState.theme === 'dark' ? 'light' : 'dark';
      saveUserState();
      applyPreferences();
      showToast(userState.theme === 'dark' ? 'تم تفعيل الوضع الليلي الهادئ.' : 'تم تفعيل الوضع النهاري الهادئ.');
    });

    document.querySelectorAll('.font-size-group [data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        userState.fontSize = btn.getAttribute('data-font');
        saveUserState();
        applyPreferences();
        showToast(userState.fontSize === 'large' ? 'تم تكبير الخط للقراءة المريحة.' : 'تمت إعادة الخط للحجم العادي.');
      });
    });

    document.getElementById('resetProgressBtn')?.addEventListener('click', () => {
      const keepTheme = userState.theme;
      const keepFont = userState.fontSize;
      userState = { ...defaultUserState(), theme: keepTheme, fontSize: keepFont };
      saveUserState();
      renderOverview();
      renderLessons();
      renderShamail();
      renderQuiz();
      closeSettings();
      showToast('تمت إعادة ضبط التقدم المحلي بالكامل.');
    });

    // PWA Install Prompt
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      const installBtn = document.getElementById('installPwaBtn');
      if (installBtn) installBtn.hidden = false;
    });

    document.getElementById('installPwaBtn')?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      const installBtn = document.getElementById('installPwaBtn');
      if (installBtn) installBtn.hidden = true;
    });

    window.addEventListener('hashchange', () => {
      const target = location.hash.replace('#', '');
      if (target && target !== uiState.currentView) {
        switchView(target, { pushHash: false });
      }
    });
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  /* ========================================================================
     Bootstrap
     ======================================================================== */
  async function init() {
    applyPreferences();
    bindEvents();
    registerServiceWorker();

    try {
      const res = await fetch(DATA_URL, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      appData = await res.json();

      document.getElementById('loadingState').hidden = true;

      renderOverview();
      renderPillarFilters();
      renderLessons();
      renderTimelineFilters();
      renderTimeline();
      renderShamailFilters();
      renderShamail();
      renderQuizFilters();
      renderQuiz();
      renderReferences();

      const initialHash = location.hash.replace('#', '');
      switchView(initialHash || 'overview', { pushHash: false });
    } catch (err) {
      const loading = document.getElementById('loadingState');
      if (loading) {
        loading.innerHTML = `<p>تعذر تحميل البيانات العلمية. يرجى تشغيل التطبيق عبر خادم محلي أو الاتصال بالإنترنت في الزيارة الأولى.</p>`;
      }
      console.error('Failed to load Sirah & History data:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
