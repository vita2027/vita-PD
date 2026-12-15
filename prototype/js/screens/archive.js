/* 보관함 — #/archive. 지금 쓰지 않는 프로젝트를 치워 두는 곳. 꺼내면 안의 대화방·경험 카드와 함께 돌아온다 */
(function (App) {
  const esc = (s) => App.ui.esc(s); const S = App.store;
  const inside = (a) => [[a.experiences.length, '경험 카드', '장'], [a.chats.filter((c) => !c.daily).length, '대화방', '개']].filter(([n]) => n).map(([n, l, u]) => `${l} ${n}${u}`);

  function rowHTML(a) {
    const p = a.project; const period = (p.period || {}).start ? App.ui.period(p.period) : ''; const name = esc(p.title);
    return `<li class="list-row ar-row" data-id="${esc(p.id)}">${App.icon('folder')}
      <div class="list-row-main"><div class="list-row-title">${name}</div>
        <div class="list-row-sub ar-sub"><span>${esc(p.category)}</span>${[period].concat(inside(a)).filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}<span>${esc(App.ui.date(a.archivedAt))} 보관</span></div></div>
      <div class="list-row-actions"><button type="button" class="btn btn-sm" data-act="out" aria-label="${name} 꺼내기">꺼내기</button><button type="button" class="btn btn-sm btn-ghost btn-danger" data-act="remove" aria-label="${name} 삭제하기">삭제하기</button></div></li>`;
  }
  App.screens.archive = {
    title: '보관함',
    render() {
      const list = S.archive();
      return `<div class="page page-narrow ar-page"><header class="page-head"><div><h1>보관함</h1>${list.length ? '<p>보관한 프로젝트는 꺼낼 때까지 다른 화면에 보이지 않아요.</p>' : ''}</div></header>
        ${list.length ? `<ul class="list ar-list">${list.map(rowHTML).join('')}</ul>` : '<div class="empty"><div class="empty-title">보관한 프로젝트가 없어요</div><p>프로젝트 메뉴에서 「보관함으로 옮기기」를 누르면 여기에 모여요.</p><a class="btn" href="#/vault">경험 위키로</a></div>'}</div>`;
    },
    mount(root) {
      // 다시 그려도 보던 자리에 그대로
      const redraw = () => { const y = window.scrollY; App.rerender(); window.scrollTo(0, y); const b = document.querySelector('.ar-list [data-act=out]'); if (b) b.focus({ preventScroll: true }); };
      root.onclick = (ev) => {
        const b = ev.target.closest('[data-act]'); const a = b && S.getArchived(b.closest('[data-id]').dataset.id); if (!a) return; const p = a.project;
        if (b.dataset.act === 'out') { S.unarchive(p.id); redraw(); App.ui.toast(`「${p.title}」 프로젝트를 꺼냈어요`, { action: '프로젝트 보기', onAction: () => App.navigate('#/vault/p/' + encodeURIComponent(p.id)) }); return; }
        App.ui.confirmRemove({ title: '프로젝트를 삭제할까요?', body: `<p>「${esc(p.title)}」${inside(a).length ? ` 안의 ${inside(a).join(', ')}도 함께 지워져요.` : ' 프로젝트를 지워요.'}</p>`, onConfirm() { S.removeArchived(p.id); redraw(); App.ui.toast('프로젝트를 삭제했어요'); } });
      };
      return () => { root.onclick = null; };
    },
  };
})(window.App);
