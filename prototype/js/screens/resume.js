/* 이력서 — #/resume (마스터), #/resume/:id (제출용)
   왼쪽에서 고치면 오른쪽 종이가 바로 바뀐다 (1100px 아래에서는 편집 | 미리보기 중 하나).
   프로젝트·경력·활동은 경험 위키의 프로젝트를 가져와 그 프로젝트의 경험 카드를 고른다. 문장은 언제나 카드의 「이력서 한 줄」 그대로이고,
   여기서 고치면 카드도 함께 바뀐다 (S.setResumeLine). 학력·교육과 수상·자격만 직접 쓴다.
   제출용 이력서는 마스터를 복사해 회사에 맞게 고친다. 모두 글자라서 여기서 고쳐도 카드와 마스터는 그대로다. 같은 화면을 쓰고, 고치는 이력서(doc)만 다르다. */
(function (App) {
  const S = App.store; const I = App.icon;
  const esc = (s) => App.ui.esc(s);
  const clean = (s) => String(s || '').trim().replace(/\s+/g, ' ');
  const meId = () => (App.auth.current() || {}).id;

  const SHEET = 794; // A4 너비 (96dpi)
  const SECTIONS = [['project', '프로젝트'], ['career', '경력'], ['activity', '활동'], ['education', '학력·교육'], ['award', '수상·자격']];
  const LABEL = Object.fromEntries(SECTIONS);
  const WIKI = new Set(['project', 'career', 'activity']); // 경험 위키에서 가져오는 섹션
  const ADD_LABEL = { project: '프로젝트 추가', career: '경력 추가', activity: '활동 추가', education: '학력 추가', award: '수상·자격 추가' };
  const SKILL_GROUPS = ['언어', '프레임워크·라이브러리', 'DB·인프라', '도구·협업'];
  const PROFILE = [
    ['name', '이름', ''], ['headline', '한 줄 소개', '데이터로 병목을 찾는 백엔드 개발자'], ['email', '이메일', 'name@example.com'],
    ['phone', '연락처', '010-0000-0000'], ['github', 'GitHub', 'github.com/아이디'], ['blog', '블로그', 'velog.io/@아이디'], ['intro', '자기소개', '어떤 문제를 어떻게 푸는 사람인지 두세 문장으로'],
  ];
  const FIELDS = { // 항목의 칸 이름
    project: { title: '프로젝트 이름', org: '소속', role: '역할' }, career: { title: '이름', org: '회사', role: '역할' }, activity: { title: '활동 이름', org: '기관', role: '역할' },
    education: { title: '학교와 전공, 과정 이름', org: '학위나 상태', role: '학점' }, award: { title: '이름', org: '주최·발급 기관' },
  };
  const PLACEHOLDER = { education: { title: '○○대학교 컴퓨터공학과', org: '학사 졸업 예정', role: '학점 3.8 / 4.5' }, award: { title: 'SQLD', org: '한국데이터산업진흥원' } };

  const NEW_LABEL = { project: '새 프로젝트', career: '새 경력', activity: '새 활동', education: '새 학력', award: '새 수상·자격' };

  let ui = null; // 이 화면의 상태. render 마다 새로 만든다
  let redraw = null; // 화면이 떠 있을 때만

  /* ---------------- 데이터 ---------------- */
  const sub = () => (ui && ui.id ? S.getSubmission(ui.id) : null); // 보고 있는 제출용 이력서. 마스터면 null
  const doc = () => (ui && ui.id ? (sub() || {}).content : S.resume()); // 고치는 이력서
  const ym = (s) => String(s || '').replace('-', '.');
  // 프로젝트 기간(App.ui.period)과 같은 모양, 달까지만: 「2026.09 ~」 「2025.03 ~ 2025.06」. 수상·자격증은 취득한 달 하나
  function fmtPeriod(e) {
    const p = e.period; if (!p || (!p.start && !p.end)) return '';
    if (e.section === 'award' || !p.start) return ym(p.start || p.end);
    return `${ym(p.start)} ~${p.end ? ` ${ym(p.end)}` : ''}`;
  }
  const sorted = (d = doc()) => d.entries.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  const ofSection = (sec) => sorted().filter((e) => e.section === sec);
  const expIdOf = (b) => (b.source && b.source.type === 'card' ? b.source.expId : null);
  // 연결한 프로젝트가 보관함에 있거나 지워졌으면 이력서에서도 빠진다
  const gone = (e) => WIKI.has(e.section) && !!e.projectId && !S.getProject(e.projectId);
  const lineOf = (c) => (ui && ui.draft && ui.draft.expId === c.id ? clean(ui.draft.text) : c.resumeLine || '');

  // 항목에 보이는 줄: 담은 순서 → 아직 담지 않은 이 프로젝트의 카드. kind: card | manual
  function rowsOf(e) {
    const cardRow = (c, b) => { const text = lineOf(c); const first = ui && ui.draft && ui.draft.expId === c.id && !c.resumeLine; return { kind: 'card', key: c.id, c, b, text, on: !!text && (!!first || !!(b && b.included)) }; };
    const rows = e.bullets.map((b) => {
      const x = expIdOf(b); if (!x) return { kind: 'manual', key: b.id, b, text: b.text, on: b.included && !!clean(b.text) };
      const c = S.get(x); return c ? cardRow(c, b) : null;
    }).filter(Boolean);
    if (e.projectId && WIKI.has(e.section)) App.ai.rankCards(S.cardsOf(e.projectId)).forEach((c) => { if (!rows.some((r) => r.key === c.id)) rows.push(cardRow(c, null)); });
    return rows;
  }
  // 지금 종이에 놓이는 내용
  function current() {
    const r = doc();
    const sections = SECTIONS.map(([key, label]) => ({
      key, label,
      items: ofSection(key).filter((e) => e.included && !gone(e)).map((e) => ({ e, lines: rowsOf(e).filter((x) => x.on) })).filter((x) => clean(x.e.title) || x.lines.length),
    })).filter((s) => s.items.length);
    return { profile: r.profile, skills: r.skills.filter((s) => s.included), sections };
  }
  const isBlank = () => { const c = current(); return !c.sections.length && !c.skills.length && !PROFILE.some(([k]) => !['name', 'email'].includes(k) && clean(c.profile[k])); };
  const cardItem = (c) => ({ included: false, source: { type: 'card', expId: c.id, projectId: c.projectId } });
  // 아직 담지 않은 카드도 (뺀 상태로) 줄로 만든다 — 순서를 기억하기 위해
  function ensureBullets(e) { const fresh = rowsOf(e).filter((r) => r.kind === 'card' && !r.b).map((r) => cardItem(r.c)); if (fresh.length) S.addResumeBullets(e.id, fresh); }
  const bulletBy = (e, key) => e.bullets.find((b) => expIdOf(b) === key || b.id === key);

  /* ---------------- 종이 ---------------- */
  const K = (key, text) => `<span data-k="${esc(key)}">${esc(text)}</span>`;
  const ghost = (text) => `<span class="rs-ghost">${esc(text)}</span>`;
  function paperHTML() {
    const c = current(); const pr = c.profile;
    const contact = [['이메일', 'email'], ['연락처', 'phone'], ['GitHub', 'github'], ['블로그', 'blog']].filter(([, k]) => clean(pr[k]));
    const sec = (label, body) => `<section class="rs-p-sec"><h3>${label}</h3><div class="rs-p-body">${body}</div></section>`;
    const entry = ({ e, lines }) => {
      const sub = [['org', e.org], ['role', e.role]].filter(([, v]) => clean(v)); const date = fmtPeriod(e);
      return `<div class="rs-p-entry"><div class="rs-p-row"><h4>${clean(e.title) ? K(`e.${e.id}.title`, e.title) : ghost('제목')}</h4>${date ? `<span class="rs-p-date">${K(`e.${e.id}.date`, date)}</span>` : ''}</div>
        ${sub.length ? `<div class="rs-p-sub">${sub.map(([k, v]) => K(`e.${e.id}.${k}`, v)).join('')}</div>` : ''}
        ${lines.length ? `<ul>${lines.map((l) => `<li>${K(`b.${l.key}`, l.text)}</li>`).join('')}</ul>` : ''}</div>`;
    };
    const skills = c.skills.length ? sec('기술', `<dl class="rs-p-skills">${SKILL_GROUPS.map((g) => {
      const l = c.skills.filter((s) => (SKILL_GROUPS.includes(s.group) ? s.group : SKILL_GROUPS[1]) === g);
      return l.length ? `<dt>${g}</dt><dd>${l.map((s) => K(`s.${s.id}`, s.name)).join(', ')}</dd>` : '';
    }).join('')}</dl>`) : '';
    return `<header class="rs-p-head">
        <div><h2>${clean(pr.name) ? K('p.name', pr.name) : ghost('이름')}</h2><p class="rs-p-headline">${clean(pr.headline) ? K('p.headline', pr.headline) : ghost('한 줄 소개')}</p></div>
        ${contact.length ? `<dl class="rs-p-contact">${contact.map(([l, k]) => `<dt>${l}</dt><dd>${K('p.' + k, pr[k])}</dd>`).join('')}</dl>` : ''}
      </header>
      ${clean(pr.intro) ? `<p class="rs-p-intro">${K('p.intro', pr.intro)}</p>` : ''}
      ${skills}
      ${c.sections.map((s) => sec(s.label, s.items.map(entry).join(''))).join('')}
      ${c.sections.length ? '' : `<div class="rs-ghosts">${sec('프로젝트', `<div class="rs-p-entry"><div class="rs-p-row"><h4>${ghost('경험 위키에서 가져온 프로젝트')}</h4></div><ul><li>${ghost('고른 경험 카드의 이력서 한 줄이 여기에 놓여요')}</li></ul></div>`)}</div>`}`;
  }
  function plainText() {
    const c = current(); const pr = c.profile; const L = [];
    const push = (...x) => L.push(...x.filter(Boolean));
    push(clean(pr.name), clean(pr.headline), [pr.email, pr.phone, pr.github, pr.blog].map(clean).filter(Boolean).join(' | '));
    if (clean(pr.intro)) L.push('', pr.intro.trim());
    if (c.skills.length) { L.push('', '[기술]'); SKILL_GROUPS.forEach((g) => { const l = c.skills.filter((s) => (SKILL_GROUPS.includes(s.group) ? s.group : SKILL_GROUPS[1]) === g); if (l.length) L.push(`${g}: ${l.map((s) => s.name).join(', ')}`); }); }
    c.sections.forEach((s) => {
      L.push('', `[${s.label}]`);
      s.items.forEach(({ e, lines }, i) => {
        const d = fmtPeriod(e); if (i && lines.length) L.push('');
        push(`${clean(e.title)}${d ? ` (${d})` : ''}`, [e.org, e.role].map(clean).filter(Boolean).join(' | '));
        lines.forEach((l) => L.push(`- ${l.text}`));
      });
    });
    return L.join('\n');
  }

  /* ---------------- 제출용 이력서 ---------------- */
  // 지금 마스터를 글자로 굳힌 복사본. 꺼 둔 것도 꺼진 채로 함께 담고, 문장이 빈 카드는 뺀다
  function copyOfMaster() {
    const m = S.resume();
    return {
      profile: m.profile, skills: m.skills.map(({ id, name, group, included }) => ({ id, name, group, included })),
      entries: sorted(m).filter((e) => !gone(e)).map((e, i) => ({
        id: e.id, section: e.section, title: e.title, org: e.org, role: e.role, period: e.period, projectId: null, included: e.included, order: i,
        bullets: rowsOf(e).filter((x) => clean(x.text)).map((x, n) => ({ id: `${e.id}-${n}`, text: x.text, included: x.on })),
      })),
    };
  }
  const nameFor = (a) => clean(`${a.company} ${a.job}`).slice(0, 40);
  function create(name, appId) { const s = S.createSubmission({ name, appId, content: copyOfMaster() }); App.ui.toast('마스터 이력서를 복사해 만들었어요'); App.navigate('#/resume/' + s.id); }
  // 만들기(s 없음) · 이름과 지원 기업 고치기. 지원 하나에 하나라서 이미 이력서가 있는 기업은 고를 수 없다
  function submissionModal(s) {
    const apps = S.apps().filter((a) => { const x = S.submissionOf(a.id); return !x || x === s; });
    App.ui.modal({
      title: s ? '제출용 이력서 수정' : '제출용 이력서 만들기', confirmText: s ? '저장' : '만들기',
      body: `${apps.length ? `<div class="field"><label class="label" for="rs-s-app">지원 기업 ${App.ui.OPT}</label><select class="select" id="rs-s-app"><option value="">선택 안 함</option>${apps.map((a) => `<option value="${esc(a.id)}" ${s && s.appId === a.id ? 'selected' : ''}>${esc(a.company)} ${esc(a.job)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label class="label" for="rs-s-name">이름 ${App.ui.REQ}</label><input class="input" id="rs-s-name" maxlength="40" autocomplete="off" placeholder="백엔드 지원용" value="${esc(s ? s.name : '')}" aria-describedby="rs-s-name-e"><p class="field-error" id="rs-s-name-e" role="alert" hidden></p></div>`,
      onOpen(root) {
        const app = root.querySelector('#rs-s-app'); const name = root.querySelector('#rs-s-name'); let auto = s ? null : '';
        // 새로 만들 때 이름을 직접 적지 않았으면 고른 기업으로 채운다
        if (app) app.onchange = () => { if (auto === null || name.value !== auto) return; const a = S.getApp(app.value); auto = a ? nameFor(a) : ''; name.value = auto; };
      },
      onConfirm(root) {
        const el = root.querySelector('#rs-s-name'); const name = clean(el.value); const app = root.querySelector('#rs-s-app'); const appId = (app && app.value) || null;
        if (!name) { App.ui.fieldError(el, '이름을 적어 주세요.'); el.focus(); return false; }
        if (!s) { create(name, appId); return true; }
        S.updateSubmission(s.id, { name, appId }); App.ui.toast('제출용 이력서를 저장했어요');
        const h = document.querySelector('.topbar-h1'); if (h) h.textContent = name; document.title = `${name} | vita`; if (redraw) redraw(); return true;
      },
    });
  }
  function removeSubmission(s) {
    App.ui.confirmRemove({ title: '제출용 이력서를 삭제할까요?', body: `<p>「${esc(s.name)}」 이력서를 삭제해요.</p>`, onConfirm() { S.removeSubmission(s.id); App.navigate('#/resume'); App.ui.toast(`「${s.name}」 이력서를 삭제했어요`); } });
  }
  // 지원 기업 화면에서: 그 기업의 이름으로 바로 만든다
  App.submission = { createFor(app) { create(nameFor(app), app.id); } };
  function undoToast(msg, fn) { const me = meId(); App.ui.toast(msg, { action: '되돌리기', onAction() { if (meId() !== me) return; fn(); if (redraw) redraw(); } }); }

  /* ---------------- 경험 위키에서 가져오기 ---------------- */
  function importModal(sec) {
    const add = (ps) => {
      const ids = ps.filter((p) => p && !S.resume().entries.some((e) => e.projectId === p.id)).map((p) => {
        const e = S.addResumeEntry({ section: sec, title: p.title, period: { start: p.period.start.slice(0, 7), end: p.period.end.slice(0, 7) }, org: S.projectOrg(p), role: S.projectRole(p), projectId: p.id, order: Math.max(-1, ...S.resume().entries.map((x) => x.order || 0)) + 1 });
        ensureBullets(e); return e.id;
      });
      if (!ids.length || !ui) return; ui.open[sec] = true; ids.forEach((id) => { ui.entry[id] = true; });
      if (redraw) redraw({ reveal: ids[0] });
    };
    const used = new Set(S.resume().entries.map((e) => e.projectId).filter(Boolean));
    const list = S.projects().filter((p) => !used.has(p.id));
    const any = S.projects().length;
    App.ui.modal({
      title: '경험 위키에서 가져오기', size: 'lg', confirmText: '가져오기', hideConfirm: !list.length, cancelText: list.length ? '취소' : '닫기',
      body: list.length ? list.map((p) => { const n = S.cardsOf(p.id).length; return `<label class="choice"><input type="checkbox" value="${esc(p.id)}"><span class="choice-main"><span class="choice-title">${esc(p.title)}</span>
          <span class="choice-sub meta"><span>${esc(App.ui.period(p.period))}</span>${S.projectRole(p) ? `<span>${esc(S.projectRole(p))}</span>` : ''}<span>경험 카드 ${n}장</span></span></span></label>`; }).join('')
        : `<div class="empty"><div class="empty-title">${any ? '모든 프로젝트가 이력서에 있어요' : '경험 위키에 프로젝트가 없어요'}</div><button type="button" class="btn btn-primary" data-new>${I('plus', 16)}새 프로젝트</button></div>`,
      onOpen(root) {
        const ok = root.querySelector('[data-m=ok]'); const nb = root.querySelector('[data-new]');
        if (nb) nb.onclick = () => App.repoFlow.openNewProject((p) => add([p]));
        if (ok) { ok.disabled = true; root.querySelector('.modal-body').onchange = () => { const n = root.querySelectorAll('.choice input:checked').length; ok.disabled = !n; ok.textContent = n ? `${n}개 가져오기` : '가져오기'; }; }
      },
      onConfirm(root) { add([...root.querySelectorAll('.choice input:checked')].map((x) => S.getProject(x.value))); },
    });
  }

  /* ---------------- 편집 ---------------- */
  const menu = (label, items) => `<div class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)} 메뉴">${I('more')}</button><div class="menu-list">${items.join('')}</div></div>`;
  const item = (act, icon, label, attrs, cls) => `<button type="button" data-act="${act}" ${attrs} ${cls ? `class="${cls}"` : ''}>${icon}${label}</button>`;
  const UP = I('arrow-up', 16); const DOWN = `<span class="rs-flip">${UP}</span>`;
  const moves = (act, attrs, i, n) => [i > 0 ? item(act, UP, '위로', `${attrs} data-dir="-1"`) : '', i < n - 1 ? item(act, DOWN, '아래로', `${attrs} data-dir="1"`) : ''];

  function profileBody() {
    const pr = doc().profile;
    return `<div class="rs-grid">${PROFILE.map(([k, l, ph]) => `<div class="${['email', 'phone', 'github', 'blog'].includes(k) ? '' : 'rs-wide'}"><label class="label" for="rs-p-${k}">${l}</label>
      ${k === 'intro' ? `<textarea class="textarea" id="rs-p-${k}" data-pf="${k}" rows="4" placeholder="${esc(ph)}">${esc(pr[k])}</textarea>` : `<input class="input" id="rs-p-${k}" data-pf="${k}" value="${esc(pr[k])}" placeholder="${esc(ph)}" autocomplete="off">`}</div>`).join('')}</div>`;
  }
  function skillsBody() {
    const sk = doc().skills;
    return `${sk.length ? `<div class="rs-skills">${sk.map((s) => `<span class="chip rs-skill ${s.included ? 'is-in' : ''}"><button type="button" class="rs-skill-t" data-act="skill" data-id="${esc(s.id)}" data-fk="s.${esc(s.id)}" aria-pressed="${!!s.included}">${I(s.included ? 'check' : 'plus', 14)}<span>${esc(s.name)}</span></button><button type="button" class="chip-x" data-act="skill-del" data-id="${esc(s.id)}" aria-label="${esc(s.name)} 삭제">${I('close', 14)}</button></span>`).join('')}</div>` : ''}
      <div class="rs-inline"><input class="input" data-skill data-fk="skill-new" aria-label="기술 추가" placeholder="Kafka, React" maxlength="40" autocomplete="off"><button type="button" class="btn" data-act="skill-add">추가</button></div>`;
  }
  function formHTML(e) {
    const F = FIELDS[e.section]; const ph = PLACEHOLDER[e.section] || {}; const id = esc(e.id); const p = e.period || {};
    const f = (k, wide) => (F[k] ? `<div class="${wide ? 'rs-wide' : ''}"><label class="label" for="rs-${id}-${k}">${F[k]}</label><input class="input" id="rs-${id}-${k}" data-ef="${k}" data-id="${id}" value="${esc(e[k])}" placeholder="${esc(ph[k] || '')}" autocomplete="off"></div>` : '');
    const m = (k, label) => `<div><label class="label" for="rs-${id}-${k}">${label}</label>${App.ui.dateField(`rs-${e.id}-${k}`, p[k] || '', { month: true, clear: true, min: k === 'end' ? p.start : '', attrs: `data-ef="${k}" data-id="${id}"` })}</div>`;
    return `<div class="rs-grid rs-form" data-dp-host>${f('title', true)}${f('org')}${f('role')}${e.section === 'award' ? m('start', '취득한 달') : `${m('start', '시작')}${m('end', '끝 (비우면 진행 중)')}`}<p class="field-error rs-wide" data-perr="${id}" role="alert" hidden>${I('warning', 15)}끝나는 달이 시작보다 빨라요.</p></div>`;
  }
  function cardRowHTML(e, r, i, n) {
    const a = `data-e="${esc(e.id)}" data-key="${esc(r.key)}"`;
    const editing = r.kind === 'card' && ui.draft && ui.draft.expId === r.key; const id = `rs-b-${esc(e.id)}-${esc(r.key)}`;
    const title = r.kind === 'card' ? r.c.title : r.text;
    const body = r.kind !== 'card' ? '' : editing ? `<div class="rs-edit"><textarea class="textarea" data-draft rows="2" maxlength="200" aria-label="이력서 한 줄" aria-describedby="${id}-h">${esc(ui.draft.text)}</textarea>
        <div class="rs-edit-foot"><span class="field-hint" id="${id}-h">경험 카드의 이력서 한 줄도 함께 바뀌어요</span><span class="subtle rs-count"><span data-draft-n>${clean(ui.draft.text).length}</span>자</span><button type="button" class="btn btn-ghost btn-sm" data-act="draft-cancel">취소</button><button type="button" class="btn btn-sm" data-act="draft-save">저장</button></div></div>`
      : r.text ? `<button type="button" class="rs-line-text" data-act="edit" ${a} data-fk="t.${esc(r.key)}" aria-label="이력서 한 줄 수정: ${esc(r.text)}">${esc(r.text)}${I('edit', 14)}</button>`
        : `<button type="button" class="link rs-line-new" data-act="edit" ${a} data-fk="t.${esc(r.key)}">이력서 한 줄 쓰기</button>`;
    return `<li class="rs-line ${r.on ? 'is-in' : ''}"><input type="checkbox" id="${id}" data-act="line" ${a} data-fk="c.${esc(r.key)}" ${r.on ? 'checked' : ''} ${r.text ? '' : 'disabled'}>
      <div class="rs-line-main"><label class="rs-line-title" for="${id}">${esc(title)}</label>${body}</div>
      ${menu(title, [...moves('line-move', a, i, n), r.kind === 'card' ? `${n > 1 ? '<hr>' : ''}<a href="#/card/${encodeURIComponent(r.key)}">${I('card', 16)}경험 카드 보기</a>` : item('line-del', I('close', 16), '빼기', a)])}</li>`;
  }
  function wikiBody(e) {
    const rows = rowsOf(e); const cards = rows.filter((r) => r.kind === 'card');
    return `<div class="rs-entry-bar">${App.ui.projChip(e.projectId, { link: true })}<button type="button" class="btn btn-ghost btn-sm" data-act="form" data-id="${esc(e.id)}" data-fk="f.${esc(e.id)}" aria-expanded="${!!ui.form[e.id]}">${I('edit', 15)}이름과 기간</button></div>
      ${ui.form[e.id] ? formHTML(e) : ''}
      ${rows.length ? `<ul class="rs-lines">${rows.map((r, i) => cardRowHTML(e, r, i, rows.length)).join('')}</ul>` : ''}
      ${cards.length ? '' : `<div class="rs-none"><span>아직 경험 카드가 없어요.</span><button type="button" class="btn btn-sm" data-chat data-chat-project="${esc(e.projectId)}">${I('chat', 16)}AI 채팅으로 만들기</button></div>`}`;
  }
  // 직접 쓴 줄. 제출용 이력서에서는 줄마다 넣고 뺄 수 있다
  function manualBody(e) {
    return `${formHTML(e)}<div class="rs-manual">${e.bullets.map((b, i) => { const a = `data-e="${esc(e.id)}" data-key="${esc(b.id)}"`; return `<div class="rs-inline rs-own">${ui.id ? `<input type="checkbox" data-act="line" ${a} data-fk="c.${esc(b.id)}" ${b.included ? 'checked' : ''} aria-label="내용 ${i + 1} 이력서에 넣기">` : ''}<textarea class="textarea" rows="1" data-line="${esc(b.id)}" data-e="${esc(e.id)}" data-fk="l.${esc(b.id)}" aria-label="내용 ${i + 1}" placeholder="${WIKI.has(e.section) ? '맡은 일과 성과' : '주요 과목, 활동, 성과'}">${esc(b.text)}</textarea>${menu(`내용 ${i + 1}`, [...moves('line-move', a, i, e.bullets.length), item('line-del', I('trash', 16), '삭제하기', a)])}</div>`; }).join('')}
      <button type="button" class="btn btn-ghost btn-sm rs-add" data-act="line-add" data-id="${esc(e.id)}">${I('plus', 16)}내용 한 줄 추가</button></div>`;
  }
  function entryHTML(e, i, n) {
    const id = esc(e.id); const wiki = WIKI.has(e.section) && e.projectId; const off = gone(e); const open = !off && !!ui.entry[e.id];
    const title = clean(e.title) || (wiki ? '제목 없음' : NEW_LABEL[e.section]);
    const rows = wiki && !off ? rowsOf(e).filter((r) => r.kind === 'card') : [];
    const meta = off ? [S.getArchived(e.projectId) ? '보관함에 있는 프로젝트' : '지워진 프로젝트']
      : [fmtPeriod(e), wiki ? (!rows.length ? '경험 카드 없음' : e.included ? `경험 카드 ${rows.length}장 중 ${rows.filter((r) => r.on).length}장` : `경험 카드 ${rows.length}장`) : clean(e.org)].filter(Boolean);
    return `<article class="rs-entry ${e.included && !off ? '' : 'is-off'}" data-entry="${id}">
      <div class="rs-entry-head"><input type="checkbox" data-act="entry-on" data-id="${id}" data-fk="o.${id}" ${e.included && !off ? 'checked' : ''} ${off ? 'disabled' : ''} aria-label="${esc(title)} 이력서에 넣기">
        <button type="button" class="rs-entry-t" data-act="entry" data-id="${id}" data-fk="e.${id}" aria-expanded="${open}" ${off ? 'disabled' : ''}><span class="rs-entry-name" data-title="${id}">${esc(title)}</span><span class="meta">${meta.map((x) => `<span>${esc(x)}</span>`).join('')}</span></button>
        ${off ? '' : `<span class="rs-chev" aria-hidden="true">${I('chevron-down', 16)}</span>`}
        ${menu(title, [...moves('entry-move', `data-id="${id}"`, i, n), item('entry-del', I(wiki ? 'close' : 'trash', 16), wiki ? '이력서에서 빼기' : '삭제하기', `data-id="${id}"`)])}</div>
      ${open ? `<div class="rs-entry-body">${wiki ? wikiBody(e) : manualBody(e)}</div>` : ''}</article>`;
  }
  function sectionHTML(key, label, count, body) {
    const open = !!ui.open[key];
    return `<section class="rs-sec"><h2 class="rs-sec-h"><button type="button" data-act="sec" data-sec="${key}" data-fk="sec.${key}" aria-expanded="${open}"><span>${label}</span>${count ? `<span class="count">${count}</span>` : ''}${I('chevron-down', 18)}</button></h2>${open ? `<div class="rs-sec-body">${body()}</div>` : ''}</section>`;
  }
  function editorHTML() {
    const blank = isBlank(); const inn = (l) => l.filter((x) => x.included).length;
    return `${sectionHTML('profile', '기본 정보', 0, profileBody)}${sectionHTML('skills', '기술', inn(doc().skills), skillsBody)}
      ${SECTIONS.map(([key, label]) => { const list = ofSection(key); return sectionHTML(key, label, list.filter((e) => e.included && !gone(e)).length, () => `${list.map((e, i) => entryHTML(e, i, list.length)).join('')}
        ${WIKI.has(key) && !ui.id ? `<button type="button" class="btn ${blank && key === 'project' ? 'btn-primary' : ''} rs-import" data-act="import" data-sec="${key}" data-fk="imp.${key}">${I('wiki', 16)}경험 위키에서 가져오기</button>` : `<button type="button" class="btn rs-import" data-act="entry-add" data-sec="${key}" data-fk="add.${key}">${I('plus', 16)}${ADD_LABEL[key]}</button>`}`); }).join('')}`;
  }
  const actionsHTML = () => {
    const me = sub(); const link = (href, icon, label, on) => `<a href="${href}" ${on ? 'aria-current="page"' : ''}>${I(icon, 16)}<span class="truncate">${esc(label)}</span></a>`;
    return `<div class="menu rs-subs"><button type="button" class="btn btn-sm" aria-haspopup="menu" aria-expanded="false" aria-label="제출용 이력서">${I('file', 16)}<span class="hide-mobile">제출용 이력서</span></button><div class="menu-list">${link('#/resume', 'resume', '마스터 이력서', !me)}${S.submissions().map((x) => link('#/resume/' + encodeURIComponent(x.id), 'file', x.name, x === me)).join('')}<hr><button type="button" data-top="new">${I('plus', 16)}제출용 이력서 만들기</button></div></div>
      ${me ? '' : `<button type="button" class="btn btn-sm" data-top="copy" aria-label="텍스트 복사">${I('copy', 16)}<span class="hide-mobile">텍스트 복사</span></button>`}
      <button type="button" class="btn btn-sm ${isBlank() ? '' : 'btn-primary'}" data-top="print">${I('print', 16)}인쇄<span class="hide-mobile"> / PDF</span></button>
      ${me ? `<div class="menu"><button type="button" class="icon-btn" aria-haspopup="menu" aria-expanded="false" aria-label="더 보기">${I('more')}</button><div class="menu-list">${me.appId ? `<a href="#/apply/${encodeURIComponent(me.appId)}">${I('building', 16)}지원 기업 보기</a>` : ''}<button type="button" data-top="edit">${I('edit', 16)}이름과 지원 기업</button><button type="button" data-top="copy">${I('copy', 16)}텍스트 복사</button><hr><button type="button" class="is-danger" data-top="del">${I('trash', 16)}삭제하기</button></div></div>` : ''}`;
  };

  /* ---------------- 화면 ---------------- */
  function freshUI(id) {
    ui = { id: id || null, view: 'edit', open: { project: true }, entry: {}, form: {}, draft: null };
    if (isBlank()) ui.open.profile = true;
    return ui;
  }
  App.screens.resume = {
    title(params) { const s = params.id && S.getSubmission(params.id); return s ? s.name : '마스터 이력서'; }, bar: true,
    actions: () => actionsHTML(),
    render(params) {
      freshUI(params.id);
      const seg = (v, l) => `<button type="button" class="seg-btn ${ui.view === v ? 'is-on' : ''}" aria-pressed="${ui.view === v}" data-act="view" data-v="${v}">${l}</button>`;
      return `<div class="page rs-page" data-view="${ui.view}"><div class="rs-left"><header class="rs-top"><div class="seg">${seg('edit', '편집')}${seg('preview', '미리보기')}</div></header>
        <div class="rs-editor" data-editor>${editorHTML()}</div></div>
        <div class="rs-preview" data-preview tabindex="0" role="region" aria-label="이력서 미리보기"><div class="paper rs-paper" data-paper>${paperHTML()}</div></div></div>`;
    },
    mount(screenEl) {
      const page = screenEl.querySelector('.rs-page'); const editor = page.querySelector('[data-editor]');
      const preview = page.querySelector('[data-preview]'); const paper = page.querySelector('[data-paper]');
      const top = document.querySelector('.topbar-actions'); const me = meId();

      /* ----- 그리기 ----- */
      function paintPaper() {
        const read = () => new Map([...paper.querySelectorAll('[data-k]')].map((el) => [el.dataset.k, el.textContent]));
        const before = read(); paper.innerHTML = paperHTML();
        const hits = [...paper.querySelectorAll('[data-k]')].filter((el) => before.get(el.dataset.k) !== el.textContent);
        if (hits.length > 12) return; // 한꺼번에 많이 바뀐 때는 강조하지 않는다
        hits.forEach((el) => el.classList.add('rs-hit'));
        if (!hits.length || !preview.clientHeight || preview.scrollHeight <= preview.clientHeight) return;
        const box = preview.getBoundingClientRect(), r = hits[0].getBoundingClientRect();
        if (r.top < box.top + 8 || r.bottom > box.bottom - 8) preview.scrollTo({ top: preview.scrollTop + r.top - box.top - box.height / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
      function draw(o = {}) {
        const fk = o.focus || (document.activeElement && editor.contains(document.activeElement) ? document.activeElement.dataset.fk : '');
        editor.innerHTML = editorHTML(); growAll(); if (top) top.innerHTML = actionsHTML(); paintPaper();
        if (o.reveal) { const el = editor.querySelector(`[data-entry="${CSS.escape(o.reveal)}"]`); if (el) { el.scrollIntoView({ block: 'center' }); const b = el.querySelector('.rs-lines input:not([disabled]), .rs-entry-t'); if (b) b.focus({ preventScroll: true }); } return; }
        const t = fk && (editor.querySelector(`[data-fk="${CSS.escape(fk)}"]`) || (o.sel && editor.querySelector(o.sel))); const el = t || (o.sel && editor.querySelector(o.sel));
        if (el) { el.focus({ preventScroll: !o.sel }); if (o.caret && el.setSelectionRange) el.setSelectionRange(el.value.length, el.value.length); }
        if (o.caret) grow(el);
      }
      const growAll = () => editor.querySelectorAll('[data-line]').forEach(grow);
      const grow = (ta) => { if (ta && ta.offsetParent && ta.matches('[data-draft], [data-line]')) { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; } };
      redraw = (o) => draw(o);
      // 종이 크기: 넓으면 A4 한 장을 줄여서, 좁으면 화면 너비에 맞춰 흐르게
      const fit = () => { const w = preview.clientWidth - 2 * parseFloat(getComputedStyle(preview).paddingLeft); if (w <= 0) return; const flow = w < 480 || (w < 680 && window.innerWidth <= 1100); paper.classList.toggle('is-flow', flow); paper.style.setProperty('--zoom', flow ? 1 : Math.min(1, w / SHEET)); };
      growAll();
      const ro = new ResizeObserver(() => { fit(); growAll(); }); ro.observe(preview); fit();

      /* ----- 이력서 한 줄 수정 ----- */
      function commit() {
        const d = ui.draft; if (!d) return; ui.draft = null;
        const c = S.get(d.expId); const text = clean(d.text); if (!c || !text || meId() !== me) return;
        const first = !c.resumeLine; if (text !== c.resumeLine) S.setResumeLine(c.id, text);
        const e = S.resumeEntry(d.eid, doc()); if (first && e) setLine(e, c.id, true);
      }
      function setLine(e, key, on) {
        ensureBullets(e); const b = bulletBy(e, key); if (!b) return;
        S.updateResumeBullet(e.id, b.id, { included: on }, doc());
        if (on && !e.included) S.updateResumeEntry(e.id, { included: true }, doc());
      }
      const swap = (list, i, j) => { const l = list.slice(); [l[i], l[j]] = [l[j], l[i]]; return l; };
      function moveEntry(id, dir) {
        const all = sorted(); const same = all.filter((x) => x.section === S.resumeEntry(id, doc()).section); const i = same.findIndex((x) => x.id === id); if (!same[i + dir]) return;
        S.reorderResumeEntries(swap(all, all.indexOf(same[i]), all.indexOf(same[i + dir])).map((x) => x.id), doc());
      }
      function moveLine(e, key, dir) {
        ensureBullets(e); const rows = rowsOf(e); const i = rows.findIndex((r) => r.key === key); if (!rows[i + dir]) return;
        const ids = e.bullets.map((b) => b.id); S.reorderResumeBullets(e.id, swap(ids, ids.indexOf(rows[i].b.id), ids.indexOf(rows[i + dir].b.id)), doc());
      }
      function addSkills() {
        const inp = editor.querySelector('[data-skill]'); const names = inp.value.split(',').map(clean).filter(Boolean); if (!names.length) { inp.focus(); return; }
        names.forEach((name) => { const cur = doc().skills.find((s) => s.name.toLowerCase() === name.toLowerCase()); if (cur) S.updateSkill(cur.id, { included: true }, doc()); else S.addSkill({ name, group: S.skillGroup(name) }, doc()); });
        draw({ focus: 'skill-new' });
      }
      const putBack = (r, list, i, x) => { list.splice(i, 0, x); S.resumeSaved(r); }; // r: 그 줄이 있던 이력서

      function onClick(ev) {
        const a = ev.target.closest('[data-act]'); if (!a || a.matches('input')) return;
        const act = a.dataset.act; const { id, e: eid, key, sec } = a.dataset; const r = doc(); const en = S.resumeEntry(id || eid, r);
        if (act === 'draft-cancel') { const k = ui.draft && ui.draft.expId; ui.draft = null; draw({ focus: 't.' + k }); return; }
        const was = ui.draft && ui.draft.expId; commit();
        switch (act) {
          case 'view': ui.view = a.dataset.v; page.dataset.view = ui.view; page.querySelectorAll('[data-act=view]').forEach((b) => { const on = b === a; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); }); if (was) draw(); window.scrollTo(0, 0); fit(); growAll(); break;
          case 'draft-save': draw({ focus: 't.' + was }); break;
          case 'sec': ui.open[sec] = !ui.open[sec]; draw(); break;
          case 'import': importModal(sec); if (was) draw(); break;
          case 'entry': ui.entry[id] = !ui.entry[id]; draw(); break;
          case 'form': ui.form[id] = !ui.form[id]; draw(ui.form[id] ? { focus: '-', sel: `[data-ef=title][data-id="${CSS.escape(id)}"]` } : {}); break;
          case 'edit': { const c = S.get(key); if (!c) break; ui.draft = { expId: key, eid, text: c.resumeLine || '' }; draw({ focus: '-', sel: '[data-draft]', caret: true }); break; }
          case 'entry-add': { const e = S.addResumeEntry({ section: sec, order: Math.max(-1, ...r.entries.map((x) => x.order || 0)) + 1 }, r); ui.entry[e.id] = true; draw({ focus: '-', sel: `[data-ef=title][data-id="${CSS.escape(e.id)}"]` }); break; }
          case 'entry-move': if (en) moveEntry(id, +a.dataset.dir); draw({ focus: 'e.' + id }); break;
          case 'entry-del': { if (!en) break; const i = r.entries.indexOf(en); S.removeResumeEntry(id, r); draw(); undoToast(en.projectId ? `「${clean(en.title)}」 프로젝트를 이력서에서 뺐어요` : `「${clean(en.title) || LABEL[en.section]}」 항목을 삭제했어요`, () => putBack(r, r.entries, i, en)); break; }
          case 'line-move': if (en) moveLine(en, key, +a.dataset.dir); draw({ focus: 'c.' + key, sel: `[data-fk="${CSS.escape('l.' + key)}"]` }); break;
          case 'line-add': { S.addResumeBullets(id, [{ text: '', source: { type: 'manual' } }], r); const b = en.bullets[en.bullets.length - 1]; draw({ focus: 'l.' + b.id }); break; }
          case 'line-del': { const b = en && bulletBy(en, key); if (!b) break; const i = en.bullets.indexOf(b); S.removeResumeBullet(en.id, b.id, r); draw(); if (clean(b.text)) undoToast('한 줄을 삭제했어요', () => putBack(r, en.bullets, i, b)); break; }
          case 'skill': { const s = r.skills.find((x) => x.id === id); if (s) S.updateSkill(id, { included: !s.included }, r); draw(); break; }
          case 'skill-del': { const l = r.skills; const i = l.findIndex((x) => x.id === id); const s = l[i]; if (!s) break; S.removeSkill(id, r); draw({ focus: 'skill-new' }); undoToast(`「${s.name}」 기술을 삭제했어요`, () => putBack(r, r.skills, i, s)); break; }
          case 'skill-add': addSkills(); break;
          default: break;
        }
      }
      function onChange(ev) {
        const t = ev.target; const act = t.dataset.act;
        if (act === 'entry-on') { commit(); S.updateResumeEntry(t.dataset.id, { included: t.checked }, doc()); draw(); }
        else if (act === 'line') { const on = t.checked; commit(); const e = S.resumeEntry(t.dataset.e, doc()); if (e) setLine(e, t.dataset.key, on); draw(); }
        else if (t.dataset.pf) S.updateResumeProfile({ [t.dataset.pf]: t.value.trim() }, doc());
      }
      // 글자를 칠 때는 편집 쪽을 다시 그리지 않는다
      function onInput(ev) {
        const t = ev.target; const d = t.dataset;
        if (d.pf) S.updateResumeProfile({ [d.pf]: t.value }, doc());
        else if (t.matches('[data-draft]')) { if (!ui.draft) return; ui.draft.text = t.value; t.closest('.rs-edit').querySelector('[data-draft-n]').textContent = clean(t.value).length; grow(t); }
        else if (d.line) { if (/\n/.test(t.value)) t.value = t.value.replace(/\s*\n\s*/g, ' '); S.updateResumeBullet(d.e, d.line, { text: t.value }, doc()); grow(t); } // 한 줄이라 줄바꿈은 넣지 않는다
        else if (d.ef) {
          const e = S.resumeEntry(d.id, doc()); if (!e) return; const v = t.value;
          if (d.ef === 'start' || d.ef === 'end') {
            const val = (k) => { const el = editor.querySelector(`[data-ef=${k}][data-id="${CSS.escape(d.id)}"]`); return el ? el.value : ''; };
            if (d.ef === 'start') { const end = editor.querySelector(`[data-ef=end][data-id="${CSS.escape(d.id)}"]`); if (end) end.dataset.min = v; } // 끝은 시작부터 고른다
            const p = e.section === 'award' ? { start: v, end: v } : { start: val('start'), end: val('end') };
            const bad = !!(p.start && p.end && p.end < p.start); editor.querySelector(`[data-perr="${CSS.escape(d.id)}"]`).hidden = !bad; if (bad) return;
            S.updateResumeEntry(d.id, { period: p }, doc());
          } else {
            S.updateResumeEntry(d.id, { [d.ef]: v }, doc());
            if (d.ef === 'title') { const el = editor.querySelector(`[data-title="${CSS.escape(d.id)}"]`); if (el && clean(v)) el.textContent = clean(v); }
          }
        } else return;
        paintPaper();
      }
      function onKey(ev) {
        if (ev.isComposing) return; const t = ev.target;
        if (t.matches('[data-skill]') && ev.key === 'Enter') { ev.preventDefault(); addSkills(); }
        else if (t.matches('[data-line]') && ev.key === 'Enter') { ev.preventDefault(); const b = editor.querySelector(`[data-entry="${CSS.escape(t.dataset.e)}"] [data-act=line-add]`); if (b && clean(t.value)) b.click(); }
        else if (t.matches('[data-draft]') && (ev.key === 'Escape' || (ev.key === 'Enter' && !ev.shiftKey))) { ev.preventDefault(); const k = ui.draft && ui.draft.expId; if (ev.key === 'Escape') ui.draft = null; else commit(); draw({ focus: 't.' + k }); }
      }
      function onTop(ev) {
        const b = ev.target.closest('[data-top]'); if (!b) return; const open = !!ui.draft; commit(); if (open) draw();
        const act = b.dataset.top;
        if (act === 'new') submissionModal(null);
        if (act === 'edit') submissionModal(sub());
        if (act === 'del') removeSubmission(sub());
        if (act === 'print') window.print();
        if (act === 'copy') { const done = (ok) => App.ui.toast(ok ? '이력서를 복사했어요' : '복사하지 못했어요'); if (navigator.clipboard) navigator.clipboard.writeText(plainText()).then(() => done(true), () => done(false)); else done(false); }
      }
      // PDF 파일 이름
      let title = '';
      const beforePrint = () => { title = document.title; const n = clean(doc().profile.name); document.title = n ? `${n} 이력서` : '이력서'; };
      const afterPrint = () => { document.title = title; };
      const onLeave = () => commit();

      page.addEventListener('click', onClick); page.addEventListener('change', onChange); page.addEventListener('input', onInput); page.addEventListener('keydown', onKey);
      if (top) top.addEventListener('click', onTop);
      window.addEventListener('beforeprint', beforePrint); window.addEventListener('afterprint', afterPrint); window.addEventListener('pagehide', onLeave);
      return () => {
        const r = doc(); // 지운 제출용 이력서면 없다
        if (meId() === me && r) {
          commit();
          // 아무것도 적지 않은 새 항목은 남기지 않는다
          r.entries.filter((e) => !e.projectId && !clean(e.title) && !clean(e.org) && !e.bullets.some((b) => clean(b.text))).forEach((e) => S.removeResumeEntry(e.id, r));
        }
        redraw = null; ui = null; ro.disconnect();
        window.removeEventListener('beforeprint', beforePrint); window.removeEventListener('afterprint', afterPrint); window.removeEventListener('pagehide', onLeave);
      };
    },
  };
})(window.App);
