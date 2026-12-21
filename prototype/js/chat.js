/* AI 채팅의 AI (목업): App.chat — 대화방은 프로젝트의 것이고, 카드를 고르는 건 AI 의 일이다.
   말을 들으면 그 프로젝트에서 가장 맞는 카드(없으면 새 카드)의 알맞은 칸에 바로 담고(respond), 빈칸을 이어서 묻는다. 한 말에 여러 이야기가 있으면 카드 여러 장에 나눠 담는다.
   어느 카드에 담았는지는 답에 적고(touch), 오른쪽 카드 목록이 그 카드로 옮겨 가 바뀐 칸을 보여 준다.
   메모(memo)는 사용자가 카드에서 직접 쓰는 칸이라 여기서 다루지 않는다.
   GitHub 근거가 있는 카드는 그 커밋·PR·코드를 들어 이유와 결과를 묻고(grounded), 말에 맞는 찾은 작업이 있으면 그 근거를 카드에 붙인다(findWork).
   참고한 PR·커밋은 답의 출처 칩(refs)으로 남는다. 「배포 관련 작업도 찾아 줘」처럼 주제를 말하면 그 주제로 레포에서 더 찾는다(githubTopic). */
(function (App) {
  const S = App.store;
  const josa = (w, a, b) => App.ui.josa(w, a, b);
  const STAGES = ['situation', 'task', 'action', 'result'];
  const LABEL = { situation: '상황', task: '과제', action: '행동', result: '결과', title: '제목', resumeLine: '이력서 한 줄', evidence: '근거' };
  const MAX_KW = App.ui.MAX_KW;
  const STOP = new Set(['그리고', '그래서', '했어요', '있어요', '없어요', '같은', '하는', '하고', '해서', '에서', '으로', '이번', '최근', '정말', '그냥', '프로젝트', '경험', '문제', '처음', '다시', '먼저', '위해']);

  // ---------- 텍스트 ----------
  const tokens = (t) => String(t || '').replace(/[「」『』"'“”‘’()\[\]·,.!?~—\-→/+]/g, ' ').split(/\s+/)
    .map((w) => w.replace(/(은|는|이|가|을|를|에|의|도|로|와|과|랑|에서|으로|했어요|했다|해요)$/, ''))
    .filter((w) => w.length >= 2 && !STOP.has(w));
  const sentence = (t) => { t = String(t || '').trim(); return !t || /[.!?。]$/.test(t) ? t : t + '.'; };
  // 구어체 → 카드 문체
  function polish(text) {
    let t = String(text || '').trim().replace(/\s+/g, ' ');
    t = t.replace(/(^|\s)(그냥|약간|좀|뭔가|그래서|아무튼|일단|음|어)\s/g, '$1');
    // 문장이 끝나는 곳의 해요체만 바꾼다 (「안 돼요라는 문의」는 그대로)
    const END = '(?=[\\s.!?~,]|$)';
    t = t.replace(new RegExp(`([가-힣])(?:어요|습니다|죠|지요|거든요|더라고요|네요)${END}`, 'g'), (m, c) => ((c.charCodeAt(0) - 0xac00) % 28 === 20 || c === '없' ? c + '음' : m))
      .replace(new RegExp(`(?:해요|합니다|하네요|하죠)${END}`, 'g'), '함').replace(new RegExp(`(?:이에요|예요|입니다)${END}`, 'g'), '임').replace(new RegExp(`(?:돼요|됩니다)${END}`, 'g'), '됨');
    return sentence(t);
  }
  // 어느 STAR 칸 이야기인가
  function inferField(answer, stage) {
    const a = String(answer || '');
    // 다른 걸 물었어도 수치가 있는 변화를 말하면 결과
    if (/\d/.test(a) && /(줄었|늘었|단축|→|통과|합격|수상|만에)/.test(a)) return 'result';
    if (stage) return stage;
    if (/(결과|덕분에|줄었|늘었|단축|수상|통과|합격|0건)/.test(a) || (/\d/.test(a) && /(→|%|배|만에)/.test(a))) return 'result';
    if (/(맡았|맡아|담당|역할|해야 했|목표)/.test(a)) return 'task';
    if (/(제안|바꿨|바꾸|추가|만들었|만들어|설명|정리했|적용|고쳤|나눠|나눴|찾아|확인했|도입|작성|구현|개발했|수정했|변경했|자동화)/.test(a)) return 'action';
    return 'situation';
  }

  // ---------- 아직 카드에 담지 않은 말 ----------
  const waiting = (chat) => chat.msgs.filter((m) => m.who === 'me' && !m.done && !m.command && !m.hold);
  // 이 말이 들어갈 칸: 분명하면 그 칸, 아니면 바로 앞에서 이 카드에 대해 물어본 칸
  // (목업: 물은 칸을 msg.stage 에 남겨 두고 쓴다. 실제 서비스는 AI 가 앞의 질문과 답을 읽고 그때그때 정한다)
  function fieldOf(chat, m, text, card) {
    let asked = null; for (const x of chat.msgs) { if (x === m) break; if (x.who === 'ai') asked = (x.card || null) === (card ? card.id : null) ? x.stage || null : null; }
    const guess = inferField(text, null);
    if (!asked) return guess === 'situation' && card && !missingOf(card).length ? 'action' : guess; // 다 채운 카드에 더하는 말은 행동으로
    if (guess === 'result' || guess === 'situation' || asked === 'result') return guess === 'result' ? 'result' : asked;
    if (asked === 'task') return /(기로 했|맡|담당|역할|책임|해야|목표)/.test(text) ? 'task' : guess;
    return asked === 'action' ? 'action' : guess;
  }
  // said: [{ m: 내 말, text: 그 가운데 이 카드에 담을 글 }] → { fields:{ situation:[...], ... }, text }
  function collect(chat, card, said) {
    const out = { fields: {}, text: '' };
    said.forEach(({ m, text }) => { const t = text.replace(LEAD, '').trim() || text; const f = fieldOf(chat, m, text, card); (out.fields[f] = out.fields[f] || []).push(t); out.text += (out.text ? ' ' : '') + t; });
    return out;
  }

  // ---------- 다른 카드 이야기인가 ----------
  // 제목 낱말이 겹치면 크게, 내용 낱말이 겹치면 조금 센다. 프로젝트 이름은 세지 않는다
  function score(e, text) {
    const p = S.getProject(e.projectId); const skip = new Set(tokens(p ? p.title : '')); const tt = new Set(tokens(text).filter((w) => !skip.has(w)));
    const hit = new Set(tokens(e.title).filter((w) => tt.has(w))).size; // close: 제목이 꽤 겹친다
    const body = new Set(tokens([e.title, e.resumeLine, e.star.situation, e.star.task, e.star.action, e.star.result].join(' ')));
    return { hit, close: hit >= 3 || (hit === 2 && hit / new Set(tokens(e.title)).size >= 0.4), total: hit * 3 + [...tt].filter((w) => body.has(w)).length };
  }
  // 같은 프로젝트에서 이 말과 가장 닮은 카드
  function match(projectId, text, exceptId) {
    let best = null; let bs = 0;
    S.cardsOf(projectId).forEach((e) => {
      if (e.id === exceptId) return; const x = score(e, text);
      if (x.close && x.total > bs) { bs = x.total; best = e; }
    });
    return best && { card: best, total: bs };
  }
  // 이 카드와 겹치는 낱말이 하나도 없는 새 이야기인가. 다른 이야기라고 말했거나, 빈칸을 묻던 중이 아닐 때만 본다
  // LEAD: 「다른 이야기인데,」처럼 새 이야기를 여는 말. 「다른 경험이 많은 팀원」은 아니다
  const LEAD = /^(?:(?:아|참|그리고|근데|그런데)[,\s]+)?(?:(?:이건|이번엔|이번에는|이제)\s)?(?:또\s)?(?:완전\s)?(?:다른|새로운|새|별개의?)\s?(?:이야기|얘기|경험|거)(?:를|을)?\s?(?:(?:이야기|얘기)?(?:인데요?|예요|이에요|입니다|할게요|할래요|하고 싶어요|하고 싶은데요?)(?=[\s,.!~]|$)|(?=[,.!~]|$))[\s,.!~]*/;
  const isSwitch = (text) => (LEAD.test(text.trim()) && text.trim().replace(LEAD, '').length < 6) || new RegExp(`^(?:새|새로운|다른) (?:경험 )?카드(?:를|로|도)?\\s?(?:하나\\s?)?(?:만들어|만들|담아|시작해)(?:${ASK}|\\s?(?:볼게요|볼래요|만들게요|고 싶어요))?$`).test(plain(text));
  // 「새 경험 카드로 담을게요」라고 답한 뒤의 첫 이야기인가
  const isFresh = (chat) => { const m = chat.msgs.slice().reverse().find((x) => x.fresh || x.done); return !!(m && m.fresh); };
  function newStory(card, text) {
    if (LEAD.test(text.trim())) return true;
    if (missingOf(card).length || text.length < 18) return false;
    if (/^(아\s|그리고|그래서|그때|그 ?뒤|그 ?후|이후|덕분에|결과|추가로|참고로|또|근데|그런데)/.test(text.trim())) return false;
    const body = new Set(tokens([card.title, card.summary, card.star.situation, card.star.task, card.star.action, card.star.result].join(' ')));
    return !tokens(text).some((w) => body.has(w) || [...body].some((b) => b.length >= 2 && w.length >= 2 && b.slice(0, 2) === w.slice(0, 2)));
  }
  // 이 말을 담을 카드 → 카드 | null(새 카드)
  // 1) "다른 이야기인데…"는 새 카드 2) 펼쳐 둔 카드(없으면 방금 AI 가 물어본 카드)가 있으면 그 카드, 단 다른 카드가 훨씬 닮았으면 그 카드
  // 3) 펼쳐 둔 카드와 겹치는 게 없는 새 이야기면 새 카드 4) 아무것도 없으면 가장 닮은 카드, 그것도 없으면 새 카드
  function route(chat, text) {
    if (LEAD.test(text.trim())) return null;
    const mine = (id) => { const e = id && S.get(id); return e && e.projectId === chat.projectId ? e : null; };
    const lastAi = chat.msgs.slice().reverse().find((m) => m.who === 'ai'); // 바로 앞의 AI 말이 어느 카드의 빈칸을 묻던 중일 때만
    if (!mine(chat.focus) && isFresh(chat)) return null;
    const cur = mine(chat.focus) || (lastAi && lastAi.card && lastAi.stage ? mine(lastAi.card) : null);
    const m = match(chat.projectId, text, cur && cur.id);
    if (!cur) return m ? m.card : null;
    if (m && m.total > score(cur, text).total + 2) return m.card;
    return newStory(cur, text) ? null : cur;
  }
  // 한 말에 든 이야기를 카드마다 나눈다 → [{ card: 카드 | null(새 카드), text }]
  // (목업: 「다른 이야기인데,」로 여는 문장은 새 카드로, 제목이 꽤 겹치는 다른 카드가 있는 문장은 그 카드로 나눈다. 실제 서비스는 AI 가 읽고 나눈다)
  function split(chat, text) {
    const parts = [];
    text.trim().split(/(?<=[.!?])\s+|\n+/).forEach((s) => {
      const cur = parts[parts.length - 1]; const bare = cur && cur.text.replace(LEAD, '').length < 6; // 「다른 이야기인데요.」만 말한 뒤면 이어지는 이야기
      if (cur && !bare) {
        if (LEAD.test(s)) { parts.push({ card: null, text: s }); return; }
        const m = match(chat.projectId, s, cur.card && cur.card.id);
        if (m && m.total > (cur.card ? score(cur.card, s).total : 0) + 2) { parts.push({ card: m.card, text: s }); return; }
      }
      if (cur) cur.text += ` ${s}`; else parts.push({ card: null, text: s });
      if (parts.length === 1) parts[0].card = route(chat, parts[0].text);
    });
    const told = parts.filter((p, i) => !i || p.text.replace(LEAD, '').length >= 6);
    return told.filter((p, i) => { const same = p.card && told.slice(0, i).find((x) => x.card === p.card); if (same) same.text += ` ${p.text}`; return !same; });
  }

  // ---------- 카드에 담기 ----------
  // 새 카드 제목: 첫 문장을 이름꼴로. 길면 마지막 절
  const unlead = (t) => String(t || '').replace(/^((그래서|그때|제가|저는|저희는|우리는)\s+)+/, '');
  function draftTitle(seed) {
    const first = unlead(polish(String(seed).split(/(?<=[.!?])\s+/)[0])).replace(/[.!?]$/, '');
    const name = App.ai.resumeLine(first);
    if (name.length <= 34) return name;
    const tail = name.split(/(?<=(?:어서|아서|해서|려서|워서|와서|져서|하고|면서|지만|는데|니까))\s+/).pop(); // 길면 마지막 절
    if (tail.length >= 8 && tail.length <= 34) return tail;
    return shorten(name, 30);
  }
  // 카드 이야기 → 이력서 한 줄: 행동(없으면 상황·결과·과제)의 첫 문장으로
  const lineOf = (e) => App.ai.resumeLine(shorten(unlead(e.star.action || e.star.situation || e.star.result || e.star.task), 80)) || e.title;
  // 첫 대화가 끝난 방의 이름: 사용자의 첫 말로 카드 제목처럼 짓는다
  function roomName(chat) { const me = chat.msgs.find((m) => m.who === 'me'); return me ? draftTitle(me.text) : ''; }
  function shorten(t, max) { const x = App.ai.brief(t, max); return /…$/.test(x) ? x.slice(0, -1).replace(/\s+\S*$/, '') : x; }
  // 카드가 지금 어디에 있는가: 'alive' | 'archive' | 'gone'
  function cardState(id) {
    if (!id) return 'gone'; if (S.get(id)) return 'alive';
    return S.archivedCard(id) ? 'archive' : 'gone';
  }
  /* 담은 뒤의 카드에서 AI 가 더 맞다고 보는 제목·이력서 한 줄을 정한다. 누가 마지막에 고쳤는지는 보지 않는다 (반영할지는 「카드 바꾸기 전에 묻기」가 정한다).
     가짜 AI 의 판단 흉내: 대화로 만든 카드(auto)는 이야기 전체로 다시 쓰고, 다른 카드는 새로 들은 결과의 수치만 이력서 한 줄에 덧붙인다 */
  function settle(added) {
    return (e) => {
      const lead = e.star.action || e.star.situation || e.star.result || e.star.task;
      if (e.auto) e.title = draftTitle(lead);
      let line = (!e.auto && e.resumeLine) || lineOf(e);
      // 결과에 수치가 있으면 뒤에 붙인다 (이미 다듬어진 카드에는 이번에 들은 결과만)
      const from = e.auto ? e.star.result : added.result || '';
      let res = /\d/.test(from) ? shorten(String(from).split(/(?<=[.!?])\s+/).find((x) => /\d/.test(x)).replace(/^(그 결과|결과로|결과적으로|덕분에)\s+/, ''), 48).replace(/[.!?]$/, '') : '';
      if (res) res = App.ai.resumeLine(res);
      if (res && !line.includes(res) && line.length + res.length <= 100) line = `${line.replace(/[.,]$/, '')}, ${res}`;
      e.resumeLine = line;
    };
  }
  // 담지 않은 말을 카드에 담는다. 이야기가 여럿이면 카드 여러 장에. work: 같은 이야기인 찾은 작업 — 그 근거를 카드에 붙이고 작업을 이 카드에 이어 붙인다
  // → [{ card, created, fields, before, work }] | null
  function feed(chat, text) {
    const msgs = waiting(chat); const me = msgs.pop(); if (!me) return null; const works = [];
    const plans = split(chat, text).map(({ card, text: t }, i) => {
      const work = findWork(chat, card, t, works); if (work) works.push(work);
      const c = collect(chat, card, (i ? [] : msgs.map((m) => ({ m, text: m.text }))).concat({ m: me, text: t }));
      const changes = STAGES.filter((f) => c.fields[f]).map((f) => ({ field: f, add: c.fields[f].map(polish).join(' ') }));
      // 역량도 AI 가 더 맞다고 보는 것으로: 대화로 만든 카드는 이야기 전체에서 다시 고르고, 다른 카드는 빈자리만 채운다
      const whole = card && card.auto ? App.ai.extractKeywords(`${STAGES.map((f) => card.star[f]).join(' ')} ${c.text}`) : [];
      const keywords = whole.length ? whole : App.keywords.clean([...(card ? card.keywords : []), ...App.ai.extractKeywords(c.text)]).slice(0, MAX_KW);
      const added = {}; changes.forEach((ch) => { added[ch.field] = ch.add; });
      const seed = (c.fields.action || c.fields.situation || c.fields.result || c.fields.task)[0];
      const patch = (e) => { settle(added)(e); if (work) e.evidence = mergeEvidence(e.evidence, work.evidence); };
      return { work, changes, item: { cardId: card ? card.id : null, changes, keywords, title: card ? '' : draftTitle(seed), patch, links: work ? [work.key] : [] } };
    });
    const done = S.feed(chat.id, plans.map((x) => x.item)); if (!done) return null;
    msgs.concat(me).forEach((m) => S.updateMsg(chat.id, m.id, { done: true }));
    return done.map((r, i) => {
      const also = r.before ? [['title', r.before.title !== r.card.title], ['keywords', r.before.keywords.join() !== r.card.keywords.join()]].filter(([, x]) => x).map(([f]) => f) : [];
      return Object.assign(r, { work: plans[i].work, fields: plans[i].changes.map((ch) => ch.field).concat(also, plans[i].work ? ['evidence'] : []) });
    });
  }
  // 담은 뒤에 할 말: 담은 카드의 다음 빈칸. 어느 카드의 어느 칸에 담았는지는 touch 로 답 위에 붙는다 (같은 말을 두 번 하지 않는다)
  function told(chat, list, focus) {
    const many = list.length > 1; const r = list.find((x) => missingOf(x.card).length) || list[0]; // 빈칸이 있는 첫 카드를 묻는다
    const moved = !r.created && focus && focus !== r.card.id; // 펼쳐 둔 카드와 다른 카드에 담았다
    let where = many ? `카드 ${list.length}장에 나눠 담았어요.` : r.created ? (S.cardsOf(chat.projectId).length > 1 ? '있던 카드와 다른 이야기라 새 경험 카드를 만들었어요.' : '새 경험 카드를 만들었어요.') : moved ? '펼쳐 둔 카드보다 이 카드에 더 맞는 이야기라 여기에 담았어요.' : '';
    const refs = [];
    list.forEach((x) => { const ref = x.work && leadRef(x.work.evidence); if (!ref) return; refs.push(ref); where = `${where ? where + ' ' : ''}${refName(ref)}에서 하신 일 같아 ${many ? `「${x.card.title}」 ` : ''}카드 근거로 붙였어요.`; }); // 찾아 둔 그 작업도 이 카드로 묶인다 (따로 카드가 되지 않게)
    const out = Object.assign({ touch: list.map((x) => ({ card: x.card.id, title: x.card.title, created: x.created, fields: x.fields })) }, refs.length ? { refs } : {});
    S.setFocus(chat.id, r.card.id);
    const miss = missingOf(r.card);
    if (!miss.length) return Object.assign({ who: 'ai', text: `${where ? where + ' ' : ''}${many || (r.before && !missingOf(r.before).length) ? '' : '네 칸이 모두 채워졌어요. '}더 있었던 일이 있으면 이어서 적어 주세요.` }, out);
    const q = ask(chat, miss[0], false, r.work ? null : r.card); const text = many ? `「${r.card.title}」 이야기를 이어서 물어볼게요. ${q.text}` : q.text;
    return Object.assign(q, { card: r.card.id, text: where ? `${where}\n${text}` : text }, out);
  }

  // ---------- GitHub 근거 ----------
  // 근거의 대표 출처(PR 이 있으면 PR, 없으면 커밋) → 출처 칩 하나
  function leadRef(ev) {
    const x = ev || {}; const pr = (x.prs || [])[0]; const c = (x.commits || [])[0];
    if (pr) return { type: 'pr', repo: x.repo, number: pr.number, title: pr.title, url: pr.url };
    return c ? { type: 'commit', repo: x.repo, sha: c.sha, message: c.message, url: c.url } : null;
  }
  const refName = (r) => (r.type === 'pr' ? `PR #${r.number} 「${shorten(r.title, 40)}」` : `「${shorten(r.message, 40)}」 커밋`);
  const refObj = (r) => (r.type === 'pr' ? josa(refName(r), '을', '를').slice(-1) : '을'); // 「…」 뒤의 조사는 그 안의 글자로
  function mergeEvidence(a, b) {
    const x = a || { repo: b.repo, commits: [], prs: [], files: [] }; const by = (list, more, k) => list.concat(more.filter((m) => !list.some((l) => k(l) === k(m))));
    return { repo: x.repo || b.repo, commits: by(x.commits || [], b.commits || [], (c) => c.sha), prs: by(x.prs || [], b.prs || [], (p) => p.number), files: by(x.files || [], b.files || [], (f) => `${f.path}:${f.start}`) };
  }
  // 말에 맞는 찾은 작업 (아직 카드가 안 된 것). 레포를 읽을 수 없으면 찾지 않는다
  // 실제 서비스는 레포의 커밋 메시지·PR·파일을 검색한다. 목업은 그 프로젝트의 찾은 작업에서 낱말이 두 개 이상 겹치는 것을 고른다
  function findWork(chat, card, text, used) {
    if (!App.repoFlow.canRead(S.getProject(chat.projectId))) return null;
    const words = new Set(tokens(text)); if (words.size < 2) return null;
    const own = mergeEvidence(card && card.evidence, { commits: [], prs: [], files: [] });
    const onCard = (d) => d.evidence.prs.some((p) => own.prs.some((x) => x.number === p.number)) || d.evidence.commits.some((c) => own.commits.some((x) => x.sha === c.sha));
    const hits = S.leftDrafts(chat.projectId).filter((d) => !used.includes(d) && !onCard(d)).map((d) => {
      const body = new Set(tokens([d.title, d.resumeLine, ...d.evidence.commits.map((c) => c.message), ...d.evidence.prs.map((p) => p.title)].join(' ')));
      return { d, n: [...words].filter((w) => body.has(w)).length };
    }).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n);
    return hits.length ? hits[0].d : null;
  }
  // 근거가 있는 카드의 빈칸을 그 PR·커밋·코드를 들어 묻는다. 코드로 알 수 있는 것(무엇을 바꿨나)이 아니라 사람만 아는 것(왜, 그 결과)을 묻는다
  function grounded(card, stage) {
    const ev = card && card.evidence; const ref = ev && leadRef(ev); if (!ref || !stage) return null;
    const what = refName(ref); const o = refObj(ref); const file = ((ev.files || [])[0] || {}).path;
    const name = file ? file.split('/').pop() : '';
    const Q = {
      situation: `${what}${o} 하게 된 계기가 뭐였어요? 그때 어떤 문제가 있었나요?`,
      task: `${what}에서 맡은 범위는 어디까지였어요? 목표로 한 게 있었나요?`,
      action: name ? `${name}${josa(name, '을', '를').slice(-1)} 이렇게 바꾸셨던데, 왜 그 방법을 골랐어요? 다른 방법도 생각해 봤나요?` : `${what}에서 왜 그 방법을 골랐어요? 다른 방법도 생각해 봤나요?`,
      result: `${what} 뒤로 무엇이 달라졌어요? 재 본 숫자가 있으면 알려 주세요.`,
    };
    return { text: Q[stage], refs: [ref] };
  }

  // 펼쳐 둔 카드 (이 프로젝트의 것만)
  const focusCard = (chat) => { const e = chat.focus && S.get(chat.focus); return e && e.projectId === chat.projectId ? e : null; };

  // ---------- 부탁·질문·대답 알아듣기 (카드에 담지 않는 말) ----------
  // 부탁으로 끝나는 말: 「…해 줘」 「…해 주세요」 「…해 줄 수 있어?」
  const ASK = '(?:\\s?(?:줘요?|주세요|주라|줄래요?|주실래요?|줄 수 있(?:어요?|나요|을까요)|주실 수 있(?:어요?|나요|을까요)|달라))';
  const isAsk = (t) => new RegExp(`${ASK}$`).test(t);
  const ends = (verbs) => new RegExp(`(?:${verbs})${ASK}$`);
  const SET = ends('바꿔|고쳐|변경해|수정해|해'); const ADD = ends('추가해|넣어|더해|덧붙여|적어|써'); const MAKE = ends('써|적어|만들어|다듬어|생성해');
  const DEL = new RegExp(`(?:지워|비워|없애|빼|버려|삭제(?:해)?)${ASK}?$`);
  const FIELD = { 제목: 'title', '이력서 한 줄': 'resumeLine', 상황: 'situation', 과제: 'task', 행동: 'action', 결과: 'result', 역량: 'keywords', 키워드: 'keywords', 메모: 'memo', 역할: '', 요약: '' };
  const HEAD = /^(?:(?:이|지금|펼친)?\s?(?:경험\s?)?카드(?:의|에서|에)?\s+)?(제목|이력서 한 ?줄|상황|과제|행동|결과|역량|키워드|메모|역할|요약)(?:\s?(?:칸|내용))?(을|를|은|는|에서|에|의|도)?(?=\s|$)\s*/;
  const HOW = '예를 들어 「결과를 0.3초로 바꿔 줘」, 「역량에서 실행력 빼 줘」처럼 말해 주세요.';
  const plain = (t) => String(t || '').trim().replace(/[.!?~…\s]+$/, '').replace(/(^|\s)(좀|한번|혹시)(?=\s)/g, '$1').replace(/\s+/g, ' ').trim();
  const say = (text, more) => Object.assign({ who: 'ai', text }, more);

  const WISH = /(고치|쓰|적|바꾸|더하|추가하|보완하|채우|다듬|지우|빼)고 싶(어요|습니다|은데요?)$/;
  // 「메모」는 흔한 말이라 카드의 칸을 가리킬 때만 칸으로 본다: 「카드 메모」 「메모 칸」, 「메모 고쳐 줘」, 「메모에 …라고 적어 줘」, 「메모를 …로 바꿔 줘」.
  // 「메모 기능 추가해 줘」, 「메모에 있는 숫자를 결과에 넣어 줘」, 「메모를 카드로 바꿔 줘」는 아니다
  const MEMO_VERB = new RegExp(`^(?:(?:다시|새로|다|모두|전부) )?(?:(?:바꿔|고쳐|변경해|수정해|추가해|더해|덧붙여|적어|써|남겨|만들어|다듬어|생성해|채워)${ASK}|${DEL.source}|${WISH.source})`);
  const MEMO_TO = new RegExp(`(?:으로|로|이?라고)\\s?(?:바꿔|고쳐|변경해|수정해)${ASK}$`);
  const MEMO_SOURCE = /^(?:있는|있던|적은|적힌|적어 ?[둔놓]|쓴|써 ?[둔놓]|남긴|남겨 ?[둔놓]|정리)|(?:카드|제목|이력서|한 ?줄|상황|과제|행동|결과|역량|키워드)(?:에|으로|로)(?=\s)/;
  function isMemoField(h, rest) {
    if (/카드|칸|내용/.test(h[0]) || MEMO_VERB.test(rest)) return true;
    return !MEMO_SOURCE.test(rest) && (h[2] === '에' ? ADD.test(rest) || ends('남겨').test(rest) : /^[을를]$/.test(h[2] || '') && MEMO_TO.test(rest));
  }
  // 펼친 카드의 칸을 고치는 말 → AI 의 답 | null
  function command(chat, text) {
    const t = plain(text); const h = t.match(HEAD); if (!h) return null;
    const rest = t.slice(h[0].length); const del = DEL.test(rest) && (isAsk(rest) || /^(지워|비워|없애|빼|삭제)$/.test(rest)); if (!del && !isAsk(rest) && !WISH.test(rest)) return null;
    const name = h[1].replace(/한줄/, '한 줄').replace('키워드', '역량'); const f = FIELD[name]; if (f === 'memo' && !isMemoField(h, rest)) return null; const card = focusCard(chat);
    if (!card) return say('어느 카드를 고칠까요? 오른쪽에서 카드를 먼저 골라 주세요.');
    if (f === 'memo') return say('메모는 카드에서 직접 쓰는 칸이에요.');
    if (!f) return say(`경험 카드에는 ${name} 칸이 없어요. 제목, 역량, 상황, 과제, 행동, 결과, 이력서 한 줄을 고칠 수 있어요.`);
    const star = STAGES.includes(f);
    const done = (verb, o) => { S.feed(chat.id, [Object.assign({ cardId: card.id }, o)]); return say(`${josa(name, '을', '를')} ${verb}.`, { touch: [{ card: card.id, title: card.title, created: false, fields: [f] }] }); };
    const same = () => say('이미 그렇게 적혀 있어요.');
    if (f === 'keywords') {
      const bare = rest.replace(/\s/g, ''); const said = App.keywords.names().filter((n) => bare.includes(n.replace(/\s/g, '')));
      if (!said.length) return say('어느 역량인지 알려 주세요. 역량은 정해진 12개 중에서 고를 수 있어요.');
      const had = card.keywords; const next = del ? had.filter((k) => !said.includes(k)) : ADD.test(rest) ? [...new Set([...had, ...said])] : said;
      if (next.length > MAX_KW) return say(`역량은 ${MAX_KW}개까지 고를 수 있어요. 뺄 역량을 먼저 알려 주세요.`);
      return next.join() === had.join() ? same() : done('바꿨어요', { keywords: next });
    }
    const set = (v) => done('바꿨어요', f === 'resumeLine' ? { patch: (e) => { e.resumeLine = v; } }
      : { changes: [{ field: f, after: v }], patch: star ? settle({ [f]: v }) : null });
    const now = star ? card.star[f] : card[f];
    if (del && /^[가-힣]+(\s?[가-힣]+)?$/.test(rest) && new RegExp(`^(?:다|모두|전부)?\\s?${DEL.source}`).test(rest)) {
      if (f === 'title') return say('제목은 비울 수 없어요. 바꿀 제목을 알려 주세요.');
      if (!now) return say('이미 비어 있어요.');
      if (f === 'resumeLine') return done('비웠어요', { patch: (e) => { e.resumeLine = ''; } });
      return Object.assign(done('비웠어요', { changes: [{ field: f, after: '' }], patch: settle({}) }), { card: card.id, stage: f });
    }
    const to = rest.match(new RegExp(`^["'「“‘]?(.+?)["'」”’]?\\s?(?:(?:으로|로|이?라고)\\s?(?:바꿔|고쳐|변경해|수정해|해)|이?라고\\s?(?:써|적어))${ASK}$`));
    if (to && !del) { const v = star ? sentence(to[1]) : to[1]; if (f === 'title' && v.length > 50) return say('제목은 50자까지 쓸 수 있어요.'); return v === now ? same() : set(v); }
    if (f === 'resumeLine' && (MAKE.test(rest) || SET.test(rest)) && /^(?:다시|새로|하나)?\s?[가-힣]+(?:\s[가-힣]+)*$/.test(rest)) {
      if (!App.ai.starFilled(card)) return say('아직 이력서 한 줄을 쓸 이야기가 부족해요. 어떤 일을 했는지 먼저 들려주세요.');
      const v = lineOf(card); return v === now ? same() : done('썼어요', { patch: (e) => { e.resumeLine = v; } });
    }
    const add = star && h[2] === '에' && !del && rest.match(new RegExp(`^["'「“‘]?(.+?)["'」”’]?(?:을|를|도|이?라고)?\\s?(?:추가해|넣어|더해|덧붙여|적어|써)${ASK}$`));
    if (add) return now && now.includes(add[1]) ? same() : done('바꿨어요', { changes: [{ field: f, add: sentence(add[1]) }], patch: settle({ [f]: add[1] }) });
    return say(`${josa(name, '을', '를')} 어떻게 바꿀까요? 「${josa(name, '을', '를')} …로 바꿔 줘」처럼 바꿀 내용을 알려 주세요.`, star ? { card: card.id, stage: f } : null);
  }

  // 카드를 통째로 지워 달라는 말 → 「카드」 앞의 말(없으면 '') | null
  function wantsDelete(text) {
    const m = plain(text).match(new RegExp(`^(.*?)\\s?(?:경험\\s?)?카드(?:를|을|는|도)?\\s?(?:통째로\\s?)?(?:지워|없애|버려|삭제(?:해)?)${ASK}?$`));
    return m && m[0].length <= 45 ? m[1].trim() : null;
  }
  function deleteReply(chat, which) {
    let card = null;
    if (/^(이|그|지금|펼친|고른|펼쳐 둔|이번|방금|방금 만든)?$/.test(which)) card = focusCard(chat);
    else { // 이름으로 부른 카드. 하나로 정해질 때만
      const want = tokens(which); const hit = S.cardsOf(chat.projectId).filter((e) => { const own = tokens(e.title); return want.length && want.every((w) => own.includes(w) || e.title.includes(w)); }); if (hit.length === 1) card = hit[0];
    }
    if (!card) return say('어느 카드를 지울까요? 오른쪽에서 카드를 먼저 골라 주세요.');
    return propose(chat, { changes: [{ op: 'delete', cardId: card.id, before: JSON.parse(JSON.stringify(card)), after: null, fields: [], links: [] }], cmds: [chat.msgs[chat.msgs.length - 1].id] });
  }
  // 마지막 답이 바꾼 것을 모두 되돌린다 (오른쪽 위 「되돌리기」와 같다)
  const wantsUndo = (t) => new RegExp(`^(?:방금|아까)?\\s?(?:거|것|한 거|담은 거|바꾼 거|내용)?(?:을|를)?\\s?(?:되돌려|되돌리기|취소(?:해)?|원래대로(?: (?:해|돌려))?)${ASK}?$`).test(plain(t));
  function undo(chat) {
    const changed = chat.last && !S.canRevert(chat.id); const r = S.revert(chat.id);
    if (!r) return say(changed ? '그사이 카드가 바뀌어서 되돌리지 않았어요.' : '되돌릴 내용이 없어요.');
    const n = r.restored.length + r.removed.length; const names = r.removed.map((e) => `「${e.title}」`).join(', ');
    if (n > 1) return say(`방금 바꾼 카드 ${n}장을 모두 되돌렸어요.${names ? ` 새로 만든 ${names} 카드는 삭제했어요.` : ''}`);
    return say(names ? `방금 만든 ${names} 카드를 삭제했어요.` : `「${r.restored[0].title}」 카드에 방금 담은 내용을 되돌렸어요.`);
  }
  const OK = '네+|넵|넹|예|응|어|ㅇㅇ|ㅇㅋ|ok|오케이|아니요?|아뇨|아니에요|맞아요?|맞습니다|그래요?|그렇습니다|좋아요?|알겠어요|알겠습니다|고마워요?|고맙습니다|감사해요|감사합니다|안녕|안녕하세요?|[ㅋㅎㅠㅜ]+';
  const isShort = (t) => new RegExp(`^(?:(?:${OK})(?:[\\s,.!~?]+|$))+$`, 'i').test(t.trim());
  const isStuck = (t) => t.length < 20 && /(모르겠|몰라요?$|(기억|생각)이?\s?(잘\s?)?안|글쎄|^(아직|딱히|별로|특별히)?\s*(없어요?|없습니다|없었어요|없음|딱히요?|별로요?)$)/.test(t);
  const wantsNext = (t) => new RegExp(`^(?:다음|다른|새로운) (?:질문|거)(?:을|를)?\\s?(?:해|물어봐|주세요|줘|으로|요)?${ASK}?$`).test(t);
  // 이야기가 아니라 부탁이나 질문인 짧은 말
  const isRequest = (t, raw) => t.length <= 45 && (isAsk(t) || WISH.test(t) || /(어색|이상)(해요|한데요?|하네요)$/.test(t) || /(할까요|될까요|써야 (해요|하나요|돼요)|어떻게 (해요|하나요|써요)|뭐예요|되나요|인가요)$/.test(t) || /\?\s*$/.test(raw));
  const wantsSummary = (t) => t.length < 30 && new RegExp(`(정리해(${ASK}|볼까요?|요)?|카드(로|를)?\\s?만들어${ASK}?|이 정도면|여기까지)$`).test(t);

  // ---------- GitHub ----------
  // GitHub 를 읽은 방의 이름: 「moyeobom-backend에서 찾은 경험 3개」 (레포가 여럿이면 「레포 2개에서…」)
  function githubName(projectId, n) {
    const repos = (S.getProject(projectId) || { repos: [] }).repos; if (!repos.length) return '';
    const from = repos.length > 1 ? `레포 ${repos.length}개` : App.ai.brief(repos[0].name, 24);
    return `${from}에서 찾은 경험${n ? ` ${n}개` : ''}`;
  }
  const GH = /(깃허브|깃헙|github|레포)/i;
  const wantsGithub = (text) => { const t = plain(text); return t.length <= 40 && GH.test(t) && (isAsk(t) || /(찾기|분석|연결)$/.test(t) || /(찾아|분석해|가져와|읽어|훑어|살펴)\s?(봐|볼래요?)?$/.test(t) || /(하고 싶(어요|은데요?)|(올|할|볼|을) 수 있(어요?|나요|을까요))$/.test(t)); };
  // 레포 분석 말풍선 (msg.gh 는 js/screens/chat.js 의 「채팅 안의 GitHub」). topic: 주제로 찾기
  function githubMsg(projectId, topic = '') {
    const on = App.repoFlow.canRead(S.getProject(projectId)); const off = S.github() ? '이 프로젝트에 연결한 GitHub 레포가 아직 없어요.' : 'GitHub 계정이 연결되어 있지 않아요.';
    return { who: 'ai', kind: 'github', text: on ? '연결한 GitHub 레포에서 새로 생긴 부분을 읽고 있어요.' : `${off} 연결하면 바로 찾아볼게요.`, gh: { status: on ? 'running' : 'connect', topic, picked: [], madeIds: [], error: '' } };
  }
  // 「배포 관련 작업도 찾아 줘」 「깃허브에서 테스트 쪽 찾아줘」 → 주제('배포'). 주제 없이 「깃허브에서 찾아줘」면 ''
  function githubTopic(text) {
    const t = plain(text); if (t.length > 40 || !/찾아\s?(?:줘요?|주세요|봐|볼래요?|줄래요?|줄 수 있어요?)$/.test(t)) return '';
    if (!GH.test(t) && !/(관련|쪽|작업|커밋|PR)/i.test(t)) return '';
    const head = t.replace(/\s?찾아\s?\S*(?:\s\S+)?$/, '').replace(/(?:깃허브|깃헙|github|레포)(?:에서|에|를|도)?/gi, ' ').replace(/(^|\s)(?:더|좀|한번|혹시)(?=\s|$)/g, ' ').trim();
    const m = head.match(/^(.+?)\s?(?:(?:와|과|이랑|랑)?\s?관련(?:된|한)?|쪽|에 관한)?\s?(?:작업|경험|커밋|PR|것|거)?(?:들)?(?:도|을|를)?$/i);
    const topic = m ? m[1].trim() : '';
    return topic && topic.length <= 12 && !/^(작업|경험|커밋|pr|것|거|다른|새)$/i.test(topic) ? topic : '';
  }

  // ---------- 질문 ----------
  const missingOf = (card) => STAGES.filter((f) => !card.star[f]);
  // 카드를 펼쳐 두고 새 채팅을 열 때 묻는 말 (빈칸이 없으면 묻지 않는다). GitHub 근거가 있으면 그것을 들어 묻는다
  function opening(card) {
    const miss = missingOf(card)[0]; if (!miss) return { stage: null, text: '' };
    const g = grounded(card, miss); return g ? { stage: miss, text: g.text, refs: g.refs } : { stage: miss, text: window.SEED.followups[miss][0] };
  }
  // card: 묻는 카드. GitHub 근거가 있으면 그 PR·커밋·코드를 들어 묻는다 (이미 물은 말이면 보통 질문으로)
  function ask(chat, stage, alt, card) {
    const F = window.SEED.followups; const asked = chat.msgs.filter((m) => m.who === 'ai').map((m) => m.text).join('\n');
    const g = !alt && grounded(card, stage); if (g && !asked.includes(g.text)) return { who: 'ai', stage, text: g.text, refs: g.refs };
    const pool = alt ? F.alt : F[stage];
    return { who: 'ai', stage: alt ? null : stage, text: pool.find((t) => !asked.includes(t)) || pool[0] };
  }
  // 사용자의 마지막 말을 듣고 카드에 담은 뒤, AI 가 할 말을 돌려준다.
  function reply(chat) {
    const me = chat.msgs[chat.msgs.length - 1]; const text = me.text.trim(); const focus = focusCard(chat) ? chat.focus : null;
    const skip = (m) => { S.updateMsg(chat.id, me.id, { command: true }); return m; };
    const t = plain(text); const del = wantsDelete(text);
    if (del != null) return skip(deleteReply(chat, del));
    if (wantsUndo(text)) return skip(undo(chat));
    if (isSwitch(text)) { S.setFocus(chat.id, null); return skip(say('좋아요. 어떤 일이었는지 들려주세요. 새 경험 카드로 담을게요.', { fresh: true })); }
    const cmd = command(chat, text); if (cmd) return skip(cmd);
    const topic = githubTopic(text);
    if (topic) return skip({ who: 'ai', kind: 'github', gh: { topic } }); // 화면이 그 주제로 분석 말풍선을 더한다
    if (wantsGithub(text)) return skip({ who: 'ai', kind: 'link', link: 'github', text: 'GitHub에서 찾은 작업은 이 프로젝트의 경험 카드로 만들어져요.' });
    if (isShort(text)) return skip(say('더 담고 싶은 이야기가 있으면 이어서 적어 주세요.'));
    if (wantsSummary(t)) return skip(say(S.cardsOf(chat.projectId).length ? '말씀하신 내용은 오른쪽 경험 카드에 바로 담고 있어요.' : '아직 담을 이야기가 없어요. 있었던 일을 한 줄만 들려주세요.'));
    if (isStuck(t)) return skip(ask(chat, null, true));
    if (wantsNext(t)) { const card = focusCard(chat); const miss = card && missingOf(card)[0]; return skip(Object.assign(ask(chat, miss || 'situation', !miss, card), { card: focus })); }
    if (isRequest(t, text)) return skip(say(`겪은 일을 편하게 적으면 카드에 담을게요. 카드를 고치고 싶으면 ${HOW}`));
    const r = feed(chat, text); if (!r) return { who: 'ai', text: '아직 담을 이야기가 없어요. 있었던 일을 한 줄만 들려주세요.' };
    return told(chat, r, focus);
  }
  /* ---------- 허락 받기 (설정: 매번 묻기) ----------
     카드를 만들거나 고치거나 지우기 전에, 무엇을 바꿀지 모두 한 번에 보여 주고 허락을 받는다. 허락·거절은 묶음 전체에 한다.
     바꿀 내용은 상태의 복사본에서 미리 해 보고(S.dry) 그 앞뒤 모습을 메시지에 담는다. 허락하면 그대로 반영하고, 그사이 한 장이라도 바뀌었으면 아무것도 반영하지 않는다.
     삭제는 설정과 상관없이 늘 묻는다. 묶음에 삭제가 하나라도 있으면 묶음 전체가 그렇다 (「항상 허용」과 「되돌리기」가 없다)
     msg.pending = { changes:[{ op:'create'|'update'|'delete', cardId, before, after, fields, links }], next:허락한 뒤 AI 가 할 말, status:'wait'|'ok'|'no'|'fail'|'merged',
       ids:[카드에 담길 내 말], cmds:[부탁이었던 내 말] } (ids, cmds 는 목업에만 있다) */
  const waitingAsk = (chat) => chat.msgs.find((m) => m.pending && m.pending.status === 'wait'); // 기다리는 물음은 대화방마다 하나
  const hasDelete = (changes) => changes.some((x) => x.op === 'delete');
  const MORE = '더 있었던 일이 있으면 이어서 적어 주세요.';
  function askText(changes) {
    const dels = changes.filter((x) => x.op === 'delete'); const used = dels.length && S.linkCount(dels.map((x) => x.cardId));
    if (changes.length > 1) return `카드 ${changes.length}장을 이렇게 바꿀까요?${used ? ' 삭제하는 카드를 쓰고 있는 이력서와 지원 기업에서도 빠져요.' : ''}${dels.length ? ' 카드 삭제가 들어 있어서 반영하면 되돌릴 수 없어요.' : ''}`;
    const x = changes[0]; const title = (x.before || x.after).title; const names = x.fields.map((f) => LABEL[f] || (f === 'keywords' ? '역량' : '')).filter(Boolean);
    return x.op === 'create' ? `새 경험 카드 「${title}」${josa(title, '을', '를').slice(-1)} 만들까요?`
      : x.op === 'delete' ? `「${title}」 카드를 삭제할까요?${used ? ' 이 카드를 쓰고 있는 이력서와 지원 기업에서도 빠져요.' : ''} 삭제하면 되돌릴 수 없어요.`
      : `「${title}」 카드의 ${names.length ? josa(names.join('·'), '을', '를') : '내용을'} 이렇게 바꿀까요?`;
  }
  // 묻는 답을 만든다. 이미 기다리는 물음이 있으면 닫고(merged) 그 내용까지 합쳐서 한 번만 묻는다
  function propose(chat, { changes, next = null, ids = [], cmds = [] }) {
    const open = waitingAsk(chat); const old = open ? open.pending : { changes: [], ids: [], cmds: [], next: null };
    const all = old.changes.map((o) => {
      const x = changes.find((y) => y.cardId === o.cardId); if (!x) return o;
      return x.op === 'delete' ? x : { op: o.op, cardId: o.cardId, before: o.before, after: x.after, fields: [...new Set(o.fields.concat(x.fields))], links: o.links.concat(x.links) };
    }).concat(changes.filter((x) => !old.changes.some((o) => o.cardId === x.cardId)));
    const kept = all.filter((x) => x.op !== 'delete');
    const then = next || (old.next && (!old.next.card || kept.some((x) => x.cardId === old.next.card)) ? old.next : { text: MORE });
    const p = { changes: all, ids: old.ids.concat(ids), cmds: old.cmds.concat(cmds), status: 'wait',
      next: kept.length ? Object.assign({}, then, { touch: kept.map((x) => ({ card: x.cardId, title: x.after.title, created: x.op === 'create', fields: x.fields })) }) : null };
    p.ids.concat(p.cmds).forEach((id) => S.updateMsg(chat.id, id, { hold: true })); // 허락을 받을 때까지 다른 카드에 담지 않는다
    if (open) S.updateMsg(chat.id, open.id, { pending: Object.assign({}, old, { status: 'merged' }) });
    return { who: 'ai', kind: 'confirm', text: askText(all), pending: p };
  }
  function respond(chat) {
    const me = chat.msgs[chat.msgs.length - 1]; const open = waitingAsk(chat);
    if (wantsDelete(me.text) != null || (S.cardPerm() !== 'ask' && !open)) return reply(chat);
    // 기다리는 물음을 허락했다고 치고, 그 위에서 이번 말을 미리 담아 본다
    const r = S.dry(() => {
      const c = S.getChat(chat.id);
      if (open) {
        if (S.applyProposal(c.id, open.pending.changes).error) return { stale: true };
        open.pending.ids.forEach((id) => S.updateMsg(c.id, id, { done: true })); if (open.pending.next) c.msgs.splice(c.msgs.length - 1, 0, Object.assign({ id: 'next', who: 'ai' }, open.pending.next));
      }
      c.last = null; const done = new Set(c.msgs.filter((m) => m.done).map((m) => m.id)); const msg = reply(c);
      if (!c.last) return null; // 카드를 바꾸지 않는 답
      const fields = (id) => (msg.touch.find((t) => t.card === id) || { fields: [] }).fields;
      return { msg, changes: c.last.map((x) => ({ op: x.before ? 'update' : 'create', cardId: x.cardId, before: x.before, after: S.get(x.cardId), fields: fields(x.cardId), links: x.links })), ids: c.msgs.filter((m) => m.who === 'me' && m.done && !done.has(m.id)).map((m) => m.id) };
    });
    if (r && r.stale) { close(chat.id, open, 'fail'); return respond(chat); } // 그사이 카드가 바뀌어 반영할 수 없는 물음은 닫고, 이번 말만 다시 본다
    if (!r) return reply(chat);
    const { text, stage = null, card, refs } = r.msg; const first = r.changes.find((x) => x.before && S.get(x.cardId)); if (first) S.setFocus(chat.id, first.cardId);
    return propose(chat, { changes: r.changes, ids: r.ids, cmds: r.ids.includes(me.id) ? [] : [me.id], next: Object.assign({ text, stage }, card ? { card } : {}, refs ? { refs } : {}) });
  }
  // 물음을 닫는다. 허락하면 붙잡아 둔 말은 담은 말이 되고, 아니면 담지 않는 말이 된다
  function close(chatId, m, status) {
    const p = m.pending; const ok = status === 'ok';
    p.ids.forEach((id) => S.updateMsg(chatId, id, Object.assign({ hold: false }, ok ? { done: true } : { command: true })));
    p.cmds.forEach((id) => S.updateMsg(chatId, id, { hold: false, command: true }));
    S.updateMsg(chatId, m.id, { pending: Object.assign({}, p, { status }) });
  }
  // 허락하거나(yes) 거절한다 → { msg: AI 가 이어서 할 말, changed? } | null
  function decide(chatId, msgId, yes) {
    const c = S.getChat(chatId); const m = c && c.msgs.find((x) => x.id === msgId); const p = m && m.pending; if (!p || p.status !== 'wait') return null;
    if (!yes) { close(chatId, m, 'no'); return { msg: { who: 'ai', text: p.changes.every((x) => x.op === 'delete') ? '카드를 지우지 않았어요.' : '카드는 그대로 두었어요. 다르게 담고 싶으면 다시 말씀해 주세요.' } }; }
    const r = S.applyProposal(chatId, p.changes);
    if (r.error) { close(chatId, m, 'fail'); return { msg: { who: 'ai', text: r.error === 'changed' ? '그사이 카드가 바뀌어서 반영하지 않았어요. 다시 말씀해 주시면 지금 카드에 맞춰 담을게요.' : '카드나 프로젝트가 지워져서 반영하지 못했어요.' } }; }
    close(chatId, m, 'ok'); const gone = r.removed.length ? `${r.removed.map((e) => `「${e.title}」`).join(', ')} 카드를 삭제했어요.` : '';
    if (!p.next) return { msg: { who: 'ai', text: `${gone} 대화방은 그대로 남아요.` } };
    if (p.next.card) S.setFocus(chatId, p.next.card);
    return { changed: true, msg: Object.assign({ who: 'ai' }, p.next, gone ? { text: `${gone}\n${p.next.text}` } : {}) };
  }

  App.chat = { hasDelete, undo, opening, respond, decide, cardState, missingOf, githubMsg, githubName, roomName, wantsGithub, githubTopic, LABEL, STAGES };
})(window.App);
