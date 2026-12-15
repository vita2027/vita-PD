/* 보관함 — #/archive. 지금 쓰지 않는 프로젝트와 경험 카드를 치워 두는 곳.
   프로젝트를 꺼내면 안의 대화방·경험 카드와 함께 돌아오고, 따로 보관한 카드는 원래 프로젝트로 돌아간다.
   프로젝트를 누르면 들어 있는 카드가 펼쳐지고, 카드를 누르면 내용을 창으로 본다 (읽기만. 고치려면 꺼낸다) */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const inside = (a) => [[a.experiences.length, '경험 카드', '장'], [a.chats.filter((c) => !c.daily).length, '대화방', '개']].filter(([n]) => n).map(([n, l, u]) => `${l} ${n}${u}`);

  const open = new Set(); // 펼쳐 둔 프로젝트
  const STAR = [['situation', '상황'], ['task', '과제'], ['action', '행동'], ['result', '결과']];
  const kwsOf = (e) => (e.keywords.length ? `<span class="ar-kws">${e.keywords.map((k) => `<span class="exp-kw"># ${esc(k)}</span>`).join('')}</span>` : '');
  function viewCard(e) {
    const row = (l, t) => (t ? `<div><dt>${l}</dt><dd>${esc(t)}</dd></div>` : '');
    App.ui.modal({ title: e.title, hideConfirm: true, cancelText: '닫기', body: `${kwsOf(e)}<dl class="ar-view">${STAR.map(([k, l]) => row(l, e.star[k])).join('')}${row('이력서 한 줄', e.resumeLine)}${row('회고', e.retrospect)}</dl>` });
  }

  function rowHTML(a) {
    const p = a.project; const period = (p.period || {}).start ? App.ui.period(p.period) : ''; const name = esc(p.title); const n = a.experiences.length; const on = n > 0 && open.has(p.id); const id = esc(p.id);
    const title = n ? `<button type="button" class="ar-open" data-act="toggle" aria-expanded="${on}" aria-controls="ar-in-${id}">${name}${App.icon('chevron-down', 16)}</button>` : name;
    return `<li class="list-row ar-row" data-id="${id}">${App.icon('folder')}
      <div class="list-row-main"><div class="list-row-title">${title}</div>
        <div class="list-row-sub ar-sub"><span>${esc(p.category)}</span>${[period].concat(inside(a)).filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}<span>${esc(App.ui.date(a.archivedAt))} 보관</span></div></div>
      <div class="list-row-actions"><button type="button" class="btn btn-sm" data-act="out" aria-label="${name} 꺼내기">꺼내기</button><button type="button" class="btn btn-sm btn-ghost btn-danger" data-act="remove" aria-label="${name} 삭제하기">삭제하기</button></div>
      ${n ? `<ul class="ar-in" id="ar-in-${id}" ${on ? '' : 'hidden'}>${a.experiences.map((e) => `<li><button type="button" class="ar-open" data-act="view" data-view="${esc(e.id)}">${esc(e.title)}</button>${kwsOf(e)}</li>`).join('')}</ul>` : ''}</li>`;
  }
  function cardHTML(x) {
    const e = x.card; const name = esc(e.title);
    return `<li class="list-row ar-row" data-card="${esc(e.id)}">${App.icon('card')}
      <div class="list-row-main"><div class="list-row-title"><button type="button" class="ar-open" data-act="view" data-view="${esc(e.id)}">${name}</button></div><div class="list-row-sub ar-sub">${App.ui.projChip(e.projectId)}<span>${esc(App.ui.date(x.archivedAt))} 보관</span></div></div>
      <div class="list-row-actions"><button type="button" class="btn btn-sm" data-act="out" aria-label="${name} 꺼내기">꺼내기</button><button type="button" class="btn btn-sm btn-ghost btn-danger" data-act="remove" aria-label="${name} 삭제하기">삭제하기</button></div></li>`;
  }
  const part = (title, rows) => (rows.length ? `<section class="section"><h2 class="section-title">${title} <span class="count">${rows.length}</span></h2><ul class="list ar-list">${rows.join('')}</ul></section>` : '');

  App.screens.archive = {
    title: '보관함',
    render() {
      const list = part('프로젝트', S.archive().map(rowHTML)) + part('경험 카드', S.shelf().map(cardHTML));
      return `<div class="page page-narrow ar-page"><header class="page-head"><div><h1>보관함</h1></div></header>
        ${list || '<div class="empty"><div class="empty-title">보관함이 비어 있어요</div><a class="btn" href="#/vault">경험 위키로</a></div>'}</div>`;
    },
    mount(root) {
      // 다시 그려도 보던 자리에 그대로
      const redraw = () => { const y = window.scrollY; App.rerender(); window.scrollTo(0, y); const b = document.querySelector('.ar-list [data-act=out]'); if (b) b.focus({ preventScroll: true }); };
      function project(a, act) {
        const p = a.project; const n = S.shelf(p.id).length; const all = inside(a).concat(n ? [`보관한 카드 ${n}장`] : []);
        if (act === 'out') { S.unarchive(p.id); redraw(); App.ui.toast(`「${p.title}」 프로젝트를 꺼냈어요`, { action: '프로젝트 보기', onAction: () => App.navigate('#/vault/p/' + encodeURIComponent(p.id)) }); return; }
        App.ui.confirmRemove({ title: '프로젝트를 삭제할까요?', body: `<p>「${esc(p.title)}」${all.length ? ` 안의 ${all.join(', ')}도 함께 지워져요.` : ' 프로젝트를 지워요.'}</p>`, onConfirm() { S.removeArchived(p.id); redraw(); App.ui.toast('프로젝트를 삭제했어요'); } });
      }
      function card(e, act) {
        const out = () => { if (!S.unarchiveCard(e.id)) return; redraw(); App.ui.toast('경험 카드를 꺼냈어요', { action: '카드 보기', onAction: () => App.navigate('#/card/' + e.id) }); };
        if (act === 'remove') { App.ui.confirmRemove({ title: '경험 카드를 삭제할까요?', body: `<p>「${esc(e.title)}」 카드를 지워요.</p>`, onConfirm() { S.removeShelved(e.id); redraw(); App.ui.toast('경험 카드를 삭제했어요'); } }); return; }
        const a = S.getArchived(e.projectId); if (!a) { out(); return; }
        App.ui.modal({ title: '프로젝트도 함께 꺼낼까요?', confirmText: '함께 꺼내기', body: `<p>이 카드가 들어 있던 「${esc(a.project.title)}」 프로젝트도 보관함에 있어요.</p>`, onConfirm() { setTimeout(() => { S.unarchive(a.project.id); out(); }, 0); return true; } });
      }
      root.onclick = (ev) => {
        const b = ev.target.closest('[data-act]'); const row = b && b.closest('.ar-row'); if (!row) return;
        if (b.dataset.act === 'view') { const e = S.archivedCard(b.dataset.view); if (e) viewCard(e); return; }
        if (b.dataset.act === 'toggle') { const id = row.dataset.id; const on = !open.has(id); if (on) open.add(id); else open.delete(id); b.setAttribute('aria-expanded', String(on)); row.querySelector('.ar-in').hidden = !on; return; }
        if (row.dataset.card) { const x = S.shelf().find((y) => y.card.id === row.dataset.card); if (x) card(x.card, b.dataset.act); } else { const a = S.getArchived(row.dataset.id); if (a) project(a, b.dataset.act); }
      };
      return () => { root.onclick = null; };
    },
  };
})(window.App);
