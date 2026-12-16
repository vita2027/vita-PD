/* 프로젝트 입력 폼 (공용): 새 프로젝트(App.repoFlow) · 온보딩 · 수정 모달이 모두 이것만 쓴다. 규칙은 docs/requirements.md 5.0
   App.projectForm.mount(el, { draft, ai }) → { draft(), read() }   read(): 저장할 값 또는 null (틀린 칸에 안내를 보여 주고 포커스)
   App.projectForm.draftOf(project)   저장된 프로젝트 → 폼 초안
   App.projectForm.info(project)      화면에 보여 줄 [이름, 값 HTML] 목록 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const I = App.icon;
  const FIELDS = {
    company: { label: '회사명' }, job: { label: '직무명' }, workplace: { label: '근무처' }, task: { label: '담당업무' }, host: { label: '주최 기관' },
    team: { label: '개인/팀', type: 'team' }, teamSize: { label: '팀 인원', type: 'number', unit: '명', min: 2, error: '팀 인원은 2명 이상, 소수점 없이 적어 주세요.' }, award: { label: '수상명' },
    club: { label: '동아리명' }, school: { label: '학교명' }, major: { label: '전공' }, edu: { label: '교육 기관' },
    link: { label: '결과물 링크', type: 'url', placeholder: 'https://', error: '링크 주소를 확인해 주세요.' },
    place: { label: '봉사 기관' }, hours: { label: '봉사 시간', type: 'number', unit: '시간', min: 1, error: '봉사 시간은 1시간 이상, 소수점 없이 적어 주세요.' }, country: { label: '국가' },
  };
  const BY_CATEGORY = {
    '직장': ['company', 'job'], '인턴': ['company', 'job'], '아르바이트': ['workplace', 'task'],
    '공모전 및 대회': ['host', 'team', 'teamSize', 'award'], '대외활동': ['host', 'team', 'teamSize'], '동아리': ['club'], '학업': ['school', 'major'],
    '스터디 및 교육': ['edu', 'team', 'teamSize'], '사이드 프로젝트': ['team', 'teamSize', 'link'], '봉사 활동': ['place', 'hours'], '해외 경험': ['country'],
    '창업 및 프리랜서': ['team', 'teamSize'], '기타': [],
  };
  const keysOf = (category) => BY_CATEGORY[category] || [];
  const TEAM = { solo: '개인', team: '팀' };
  const isDay = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m || +m[1] < 1900) return false; const d = new Date(+m[1], m[2] - 1, +m[3]); return d.getMonth() === m[2] - 1 && d.getDate() === +m[3]; };
  // GitHub 기록으로 채운 기간은 달까지만 있다: 시작은 1일, 종료는 그달 마지막 날로 채워 보여 준다 (저장할 때 날짜가 된다)
  const toDay = (s, last) => { const m = /^(\d{4})-(\d{2})$/.exec(s || ''); return m ? `${s}-${last ? new Date(+m[1], +m[2], 0).getDate() : '01'}` : s || ''; };
  const splitStack = (s) => [...new Set(String(s || '').split(/[,\n]/).map((x) => x.trim()).filter(Boolean))].slice(0, 20);
  const url = (s) => { try { const u = new URL(/^[a-z][a-z\d+.-]*:/i.test(s) ? s : 'https://' + s); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch (e) { return ''; } };

  const blank = () => ({ category: '', title: '', start: '', end: '', ongoing: false, summary: '', stack: '', details: {} });
  function draftOf(p) {
    const per = p.period || {};
    return { category: p.category, title: p.title, start: toDay(per.start), end: toDay(per.end, true), ongoing: p.status !== 'done' && !per.end, summary: p.summary || '', stack: (p.stack || []).join(', '), details: Object.assign({}, p.details) };
  }

  const { REQ, OPT } = App.ui;
  const err = (id) => `<p class="field-error" id="${id}-e" role="alert" hidden></p>`;

  // opts: { draft, ai: 레포 분석 Promise<{ summary, stack }> | null, stack: 기술 스택 칸을 보일지, onRetry() → 새 Promise }
  function mount(el, opts = {}) {
    const d = Object.assign(blank(), opts.draft); d.details = Object.assign({}, d.details);
    const withStack = !!(opts.ai || opts.stack || d.stack);
    el.innerHTML = `<div class="pf">
      <div class="field"><label class="label" for="pf-category">카테고리 ${REQ}</label><select class="select" id="pf-category" data-pf="category" aria-required="true">
        <option value="" disabled${d.category ? '' : ' selected'}>카테고리를 골라 주세요</option>${App.categories.map((c) => `<option${c === d.category ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select>${err('pf-category')}</div>
      <div class="field"><label class="label" for="pf-title">프로젝트 이름 ${REQ}</label><input class="input" id="pf-title" data-pf="title" maxlength="50" autocomplete="off" aria-required="true" value="${esc(d.title)}" />${err('pf-title')}</div>
      <div class="field" role="group" aria-labelledby="pf-period-l"><div class="pf-row"><span class="label" id="pf-period-l">활동 기간 ${REQ}</span>
          <label class="pf-check"><input type="checkbox" id="pf-ongoing" ${d.ongoing ? 'checked' : ''} /><span>진행 중</span></label></div>
        <div class="pf-two"><div><label class="pf-sub" for="pf-start">시작일</label><input class="input" type="date" max="2099-12-31" id="pf-start" data-pf="start" aria-required="true" placeholder="2026-03-02" value="${esc(d.start)}" />${err('pf-start')}</div>
          <div><label class="pf-sub" for="pf-end">종료일</label><input class="input" type="date" max="2099-12-31" id="pf-end" data-pf="end" placeholder="2026-06-30" />${err('pf-end')}</div></div></div>
      <div class="field"><label class="label" for="pf-summary">프로젝트 개요 ${OPT}</label><textarea class="textarea pf-summary" id="pf-summary" data-pf="summary" maxlength="200" rows="3">${esc(d.summary)}</textarea></div>
      ${withStack ? `<div class="field"><label class="label" for="pf-stack">기술 스택 ${OPT}</label><input class="input" id="pf-stack" data-pf="stack" maxlength="300" autocomplete="off" placeholder="쉼표로 나눠 적어 주세요" value="${esc(d.stack)}" /></div>` : ''}
      <div class="pf-ai" data-pf-ai role="status"></div>
      <div data-pf-more></div></div>`;
    const $ = (s) => el.querySelector(s);

    function extraHTML(k) {
      const f = FIELDS[k]; const id = 'pf-' + k; const v = d.details[k] == null ? '' : d.details[k];
      if (f.type === 'team') return `<div class="field" data-extra="${k}" role="group" aria-labelledby="${id}-l"><span class="label" id="${id}-l">${f.label}</span><div class="seg">${Object.entries(TEAM).map(([t, l]) => `<button type="button" class="seg-btn ${v === t ? 'is-on' : ''}" data-team="${t}" aria-pressed="${v === t}">${l}</button>`).join('')}</div></div>`;
      const attrs = f.type === 'number' ? `type="number" inputmode="numeric" min="${f.min}" step="1"` : f.type === 'url' ? 'type="url" maxlength="300" autocapitalize="off" spellcheck="false"' : 'type="text" maxlength="50"';
      return `<div class="field" data-extra="${k}"${k === 'teamSize' && d.details.team !== 'team' ? ' hidden' : ''}><label class="label" for="${id}">${f.label}</label><div class="${f.unit ? 'pf-unit' : ''}"><input class="input" id="${id}" data-detail="${k}" ${attrs} autocomplete="off" placeholder="${f.placeholder || ''}" value="${esc(v)}" />${f.unit ? `<span>${f.unit}</span>` : ''}</div>${err(id)}</div>`;
    }
    function drawMore() {
      const keys = keysOf(d.category);
      $('[data-pf-more]').innerHTML = keys.length ? `<fieldset class="pf-more"><legend>${esc(d.category)} 정보 ${OPT}</legend>${keys.map(extraHTML).join('')}</fieldset>` : '';
    }
    // 진행 중이면 종료 칸을 잠근다. 적어 둔 값은 풀었을 때 돌아온다
    function syncEnd() { const e = $('#pf-end'); e.disabled = d.ongoing; e.value = d.ongoing ? '' : d.end; if (d.ongoing) setError('pf-end', ''); }
    function setError(id, msg) {
      const i = $('#' + id); const e = $(`#${id}-e`); if (!i || !e) return;
      e.hidden = !msg; e.innerHTML = msg ? I('warning', 15) + `<span>${esc(msg)}</span>` : '';
      if (msg) { i.setAttribute('aria-invalid', 'true'); i.setAttribute('aria-describedby', id + '-e'); } else { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); }
    }

    /* 레포를 읽고 개요와 기술 스택을 채운다. 사용자가 이미 적은 칸은 건드리지 않는다 */
    function watch(promise) {
      const box = $('[data-pf-ai]'); box.innerHTML = '<span class="spinner"></span><span>AI가 레포를 읽고 개요와 기술 스택을 채우는 중이에요</span>';
      promise.then((r) => {
        if (!el.contains(box)) return; const filled = []; const missing = [];
        [['summary', '개요', r.summary], ['stack', '기술 스택', (r.stack || []).join(', ')]].forEach(([k, name, v]) => {
          if (v && !d[k].trim()) { d[k] = v; $('#pf-' + k).value = v; }
          if (v && d[k] === v) filled.push(name); else if (!d[k].trim()) missing.push(name);
        });
        const names = (list, a, b) => App.ui.josa(list.join('와 '), a, b);
        box.innerHTML = (filled.length ? `${I('sparkle', 15)}<span>AI가 레포를 읽고 ${names(filled, '을', '를')} 채웠어요.</span>` : '')
          + (missing.length ? `<p class="pf-ai-next">레포에서 ${names(missing, '을', '를')} 찾지 못했어요. 직접 적어도 돼요.</p>` : '');
      }, (e) => {
        if (!el.contains(box)) return;
        box.innerHTML = `${I('warning', 15)}<span>${esc(e.message || '레포를 읽지 못했어요.')}</span><p class="pf-ai-next">직접 적어도 돼요.${opts.onRetry ? ' <button type="button" class="btn btn-sm" data-pf-retry>다시 시도</button>' : ''}</p>`;
        const b = box.querySelector('[data-pf-retry]'); if (b) b.onclick = () => watch(opts.onRetry());
      });
    }

    el.oninput = (ev) => {
      const t = ev.target; const k = t.dataset.pf; const x = t.dataset.detail;
      if (k) d[k] = t.value; else if (x) d.details[x] = t.value; else return;
      setError(t.id, '');
    };
    el.onchange = (ev) => {
      if (ev.target.id === 'pf-category') { d.category = ev.target.value; setError('pf-category', ''); drawMore(); } else if (ev.target.id === 'pf-ongoing') { d.ongoing = ev.target.checked; syncEnd(); }
    };
    el.onclick = (ev) => {
      const b = ev.target.closest('[data-team]'); if (!b) return;
      d.details.team = d.details.team === b.dataset.team ? '' : b.dataset.team; // 다시 누르면 선택을 푼다
      el.querySelectorAll('[data-team]').forEach((x) => { const on = x.dataset.team === d.details.team; x.classList.toggle('is-on', on); x.setAttribute('aria-pressed', String(on)); });
      const size = el.querySelector('[data-extra=teamSize]'); if (size) size.hidden = d.details.team !== 'team';
    };
    drawMore(); syncEnd(); if (opts.ai) watch(opts.ai);

    function read() {
      const errors = []; const fail = (id, msg) => errors.push([id, msg]);
      el.querySelectorAll('.field-error').forEach((e) => setError(e.id.slice(0, -2), ''));
      const title = d.title.trim(); const end = d.ongoing ? '' : d.end;
      if (!App.categories.includes(d.category)) fail('pf-category', '카테고리를 골라 주세요.');
      if (!title) fail('pf-title', '프로젝트 이름을 적어 주세요.');
      if (!isDay(d.start)) fail('pf-start', d.start ? '2026-03-02처럼 적어 주세요.' : '시작일을 골라 주세요.');
      if (!d.ongoing) { if (!isDay(end)) fail('pf-end', end ? '2026-06-30처럼 적어 주세요.' : '종료일을 고르거나 진행 중을 선택해 주세요.'); else if (isDay(d.start) && end < d.start) fail('pf-end', '종료일이 시작일보다 빨라요.'); }
      const details = {};
      keysOf(d.category).forEach((k) => {
        const f = FIELDS[k]; if (k === 'teamSize' && d.details.team !== 'team') return;
        const i = $('#pf-' + k); let v = String(d.details[k] == null ? '' : d.details[k]).trim();
        if (f.type === 'number') { if (i.validity.badInput || (v && !(Number.isInteger(+v) && +v >= f.min))) { fail('pf-' + k, f.error); return; } v = v ? +v : ''; }
        if (f.type === 'url' && v) { v = url(v); if (!v) { fail('pf-' + k, f.error); return; } }
        if (v !== '') details[k] = v;
      });
      if (errors.length) { errors.forEach(([id, m]) => setError(id, m)); $('#' + errors[0][0]).focus(); return null; }
      return { category: d.category, title, period: { start: d.start, end }, status: d.ongoing || end > App.store.localDay() ? 'ongoing' : 'done', summary: d.summary.trim(), stack: splitStack(d.stack), details };
    }
    return { read, draft: () => Object.assign({}, d, { details: Object.assign({}, d.details) }) };
  }

  function info(p) {
    const v = p.details || {};
    const rows = keysOf(p.category).filter((k) => k !== 'teamSize' && v[k]).map((k) => {
      const f = FIELDS[k];
      if (k === 'team') return [f.label, v.team === 'team' && v.teamSize ? `팀 ${esc(v.teamSize)}명` : TEAM[v.team] || ''];
      if (f.type === 'url') { const u = url(v[k]); return [f.label, u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : '']; }
      return [f.label, esc(v[k]) + (f.unit || '')];
    });
    if ((p.stack || []).length) rows.push(['기술 스택', p.stack.map((s) => `<span class="tag">${esc(s)}</span>`).join('')]);
    return rows.filter(([, x]) => x);
  }

  App.projectForm = { mount, blank, draftOf, info, keysOf };
})(window.App);
