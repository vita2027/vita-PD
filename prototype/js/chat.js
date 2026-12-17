/* AI 채팅의 AI (목업): App.chat — 대화방은 프로젝트의 것이고, 카드를 고르는 건 AI 의 일이다.
   말을 들으면 그 프로젝트에서 가장 맞는 카드(없으면 새 카드)의 알맞은 칸에 바로 담고(respond), 그 카드의 빈칸을 이어서 묻는다.
   어느 카드에 담았는지는 답에 적고(touch), 오른쪽 카드 목록이 그 카드로 옮겨 가 바뀐 칸을 보여 준다.
   회고(retrospect)는 사용자가 카드에서 직접 쓰는 칸이라 여기서 다루지 않는다. */
(function (App) {
  const S = App.store;
  const josa = (w, a, b) => App.ui.josa(w, a, b);
  const STAGES = ['situation', 'task', 'action', 'result'];
  const LABEL = { situation: '상황', task: '과제', action: '행동', result: '결과', title: '제목', resumeLine: '이력서 한 줄' };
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
  function fieldOf(chat, m, card) {
    let asked = null; for (const x of chat.msgs) { if (x === m) break; if (x.who === 'ai') asked = (x.card || null) === (card ? card.id : null) ? x.stage || null : null; }
    const guess = inferField(m.text, null);
    if (!asked) return guess === 'situation' && card && !missingOf(card).length ? 'action' : guess; // 다 채운 카드에 더하는 말은 행동으로
    if (guess === 'result' || guess === 'situation' || asked === 'result') return guess === 'result' ? 'result' : asked;
    if (asked === 'task') return /(기로 했|맡|담당|역할|책임|해야|목표)/.test(m.text) ? 'task' : guess;
    return asked === 'action' ? 'action' : guess;
  }
  // → { fields:{ situation:[...], ... }, text, msgs }
  function collect(chat, card) {
    const out = { fields: {}, text: '', msgs: waiting(chat) };
    out.msgs.forEach((m) => { const t = m.text.replace(LEAD, '').trim() || m.text; const f = fieldOf(chat, m, card); (out.fields[f] = out.fields[f] || []).push(t); out.text += (out.text ? ' ' : '') + t; });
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
  // 담지 않은 말을 모두 카드 하나에 담는다 (card 가 없으면 새 카드) → { card, created, fields, before } | null
  function feed(chat, card) {
    const c = collect(chat, card); if (!c.msgs.length) return null;
    const changes = STAGES.filter((f) => c.fields[f]).map((f) => ({ field: f, add: c.fields[f].map(polish).join(' ') }));
    // 역량도 AI 가 더 맞다고 보는 것으로: 대화로 만든 카드는 이야기 전체에서 다시 고르고, 다른 카드는 빈자리만 채운다
    const whole = card && card.auto ? App.ai.extractKeywords(`${STAGES.map((f) => card.star[f]).join(' ')} ${c.text}`) : [];
    const keywords = whole.length ? whole : App.keywords.clean([...(card ? card.keywords : []), ...App.ai.extractKeywords(c.text)]).slice(0, MAX_KW);
    const added = {}; changes.forEach((ch) => { added[ch.field] = ch.add; });
    const seed = (c.fields.action || c.fields.situation || c.fields.result || c.fields.task)[0];
    const r = S.feed(chat.id, { cardId: card ? card.id : null, changes, keywords, title: card ? '' : draftTitle(seed), patch: settle(added) }); if (!r) return null;
    c.msgs.forEach((m) => S.updateMsg(chat.id, m.id, { done: true, card: r.card.id }));
    const also = r.before ? [['title', r.before.title !== r.card.title], ['keywords', r.before.keywords.join() !== r.card.keywords.join()]].filter(([, x]) => x).map(([f]) => f) : [];
    return Object.assign(r, { fields: changes.map((ch) => ch.field).concat(also) });
  }
  // 담은 뒤에 할 말: 그 카드의 다음 빈칸. 어느 카드의 어느 칸에 담았는지는 touch 로 답 위에 붙는다 (같은 말을 두 번 하지 않는다)
  function told(chat, r, focus) {
    const moved = !r.created && focus && focus !== r.card.id; // 펼쳐 둔 카드와 다른 카드에 담았다
    const where = r.created ? (S.cardsOf(chat.projectId).length > 1 ? '있던 카드와 다른 이야기라 새 경험 카드를 만들었어요.' : '새 경험 카드를 만들었어요.') : moved ? '펼쳐 둔 카드보다 이 카드에 더 맞는 이야기라 여기에 담았어요.' : '';
    const touch = { card: r.card.id, title: r.card.title, created: r.created, fields: r.fields };
    const miss = missingOf(r.card);
    if (!miss.length) return { who: 'ai', card: r.card.id, touch, text: `${where ? where + ' ' : ''}${r.before && !missingOf(r.before).length ? '' : '네 칸이 모두 채워졌어요. '}더 있었던 일이 있으면 이어서 적어 주세요.` };
    const q = ask(chat, miss[0]); return Object.assign(q, { card: r.card.id, touch, text: where ? `${where}\n${q.text}` : q.text });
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
  const FIELD = { 제목: 'title', '이력서 한 줄': 'resumeLine', 상황: 'situation', 과제: 'task', 행동: 'action', 결과: 'result', 역량: 'keywords', 키워드: 'keywords', 회고: 'retrospect', 역할: '', 요약: '' };
  const HEAD = /^(?:(?:이|지금|펼친)?\s?(?:경험\s?)?카드(?:의|에서|에)?\s+)?(제목|이력서 한 ?줄|상황|과제|행동|결과|역량|키워드|회고|역할|요약)(?:\s?(?:칸|내용))?(을|를|은|는|에서|에|의|도)?(?=\s|$)\s*/;
  const HOW = '예를 들어 「결과를 0.3초로 바꿔 줘」, 「역량에서 실행력 빼 줘」처럼 말해 주세요.';
  const plain = (t) => String(t || '').trim().replace(/[.!?~…\s]+$/, '').replace(/(^|\s)(좀|한번|혹시)(?=\s)/g, '$1').replace(/\s+/g, ' ').trim();
  const say = (text, more) => Object.assign({ who: 'ai', text }, more);

  const WISH = /(고치|쓰|적|바꾸|더하|추가하|보완하|채우|다듬|지우|빼)고 싶(어요|습니다|은데요?)$/;
  // 펼친 카드의 칸을 고치는 말 → AI 의 답 | null
  function command(chat, text) {
    const t = plain(text); const h = t.match(HEAD); if (!h) return null;
    const rest = t.slice(h[0].length); const del = DEL.test(rest) && (isAsk(rest) || /^(지워|비워|없애|빼|삭제)$/.test(rest)); if (!del && !isAsk(rest) && !WISH.test(rest)) return null;
    const name = h[1].replace(/한줄/, '한 줄').replace('키워드', '역량'); const f = FIELD[name]; const card = focusCard(chat);
    if (!card) return say('어느 카드를 고칠까요? 오른쪽에서 카드를 먼저 골라 주세요.');
    if (f === 'retrospect') return say('회고는 카드에서 직접 쓰는 칸이에요.');
    if (!f) return say(`경험 카드에는 ${name} 칸이 없어요. 제목, 역량, 상황, 과제, 행동, 결과, 이력서 한 줄을 고칠 수 있어요.`);
    const star = STAGES.includes(f);
    const done = (verb, o) => { S.feed(chat.id, Object.assign({ cardId: card.id }, o)); return say(`${josa(name, '을', '를')} ${verb}.`, { card: card.id, touch: { card: card.id, title: card.title, created: false, fields: [f] } }); };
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
      return Object.assign(done('비웠어요', { changes: [{ field: f, after: '' }], patch: settle({}) }), { stage: f });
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
    return proposal({ op: 'delete', cardId: card.id, before: JSON.parse(JSON.stringify(card)), after: null, fields: [], ids: [], cmds: [] });
  }
  // 마지막으로 담은 일을 되돌린다 (오른쪽 위 「되돌리기」와 같다)
  const wantsUndo = (t) => new RegExp(`^(?:방금|아까)?\\s?(?:거|것|한 거|담은 거|바꾼 거|내용)?(?:을|를)?\\s?(?:되돌려|되돌리기|취소(?:해)?|원래대로(?: (?:해|돌려))?)${ASK}?$`).test(plain(t));
  function undo(chat) {
    const r = S.revert(chat.id); if (!r) return say('되돌릴 내용이 없어요.');
    if (r.removed) { S.setFocus(chat.id, null); return say(`방금 만든 「${r.removed.title}」 카드를 삭제했어요.`); }
    return say(`「${r.card.title}」 카드에 방금 담은 내용을 되돌렸어요.`);
  }
  const OK = '네+|넵|넹|예|응|어|ㅇㅇ|ㅇㅋ|ok|오케이|아니요?|아뇨|아니에요|맞아요?|맞습니다|그래요?|그렇습니다|좋아요?|알겠어요|알겠습니다|고마워요?|고맙습니다|감사해요|감사합니다|안녕|안녕하세요?|[ㅋㅎㅠㅜ]+';
  const isShort = (t) => new RegExp(`^(?:(?:${OK})(?:[\\s,.!~?]+|$))+$`, 'i').test(t.trim());
  const isStuck = (t) => t.length < 20 && /(모르겠|몰라요?$|(기억|생각)이?\s?(잘\s?)?안|글쎄|^(아직|딱히|별로|특별히)?\s*(없어요?|없습니다|없었어요|없음|딱히요?|별로요?)$)/.test(t);
  const wantsNext = (t) => new RegExp(`^(?:다음|다른|새로운) (?:질문|거)(?:을|를)?\\s?(?:해|물어봐|주세요|줘|으로|요)?${ASK}?$`).test(t);
  // 이야기가 아니라 부탁이나 질문인 짧은 말
  const isRequest = (t, raw) => t.length <= 45 && (isAsk(t) || WISH.test(t) || /(어색|이상)(해요|한데요?|하네요)$/.test(t) || /(할까요|될까요|써야 (해요|하나요|돼요)|어떻게 (해요|하나요|써요)|뭐예요|되나요|인가요)$/.test(t) || /\?\s*$/.test(raw));
  const wantsSummary = (t) => t.length < 30 && new RegExp(`(정리해(${ASK}|볼까요?|요)?|카드(로|를)?\\s?만들어${ASK}?|이 정도면|여기까지)$`).test(t);

  // ---------- GitHub ----------
  // msg.gh = { status:'running'|'ready'|'done'|'error'|'empty'|'connect', step, picked:[key], drafts:[초안], madeIds:[카드 id], error }
  // GitHub 를 읽은 방의 이름: 「moyeobom-backend에서 찾은 경험 3개」 (레포가 여럿이면 「레포 2개에서…」)
  function githubName(projectId, n) {
    const repos = (S.getProject(projectId) || {}).repos || []; if (!repos.length) return '';
    const from = repos.length > 1 ? `레포 ${repos.length}개` : App.ai.brief(repos[0].name, 24);
    return `${from}에서 찾은 경험${n ? ` ${n}개` : ''}`;
  }
  const GH = /(깃허브|깃헙|github|레포)/i;
  const wantsGithub = (text) => { const t = plain(text); return t.length <= 40 && GH.test(t) && (isAsk(t) || /(찾기|분석|연결)$/.test(t) || /(찾아|분석해|가져와|읽어|훑어|살펴)\s?(봐|볼래요?)?$/.test(t) || /(하고 싶(어요|은데요?)|(올|할|볼|을) 수 있(어요?|나요|을까요))$/.test(t)); };
  function githubMsg(projectId) {
    const on = App.repoFlow.canRead(S.getProject(projectId)); const off = S.github() ? '이 프로젝트에 연결한 GitHub 레포가 아직 없어요.' : 'GitHub 계정이 연결되어 있지 않아요.';
    return { who: 'ai', kind: 'github', text: on ? '연결한 GitHub 레포를 읽고 있어요.' : `${off} 연결하면 바로 찾아볼게요.`, gh: { status: on ? 'running' : 'connect', step: 0, picked: [], drafts: [], madeIds: [], error: '' } };
  }

  // ---------- 질문 ----------
  const missingOf = (card) => STAGES.filter((f) => !card.star[f]);
  // 카드를 펼쳐 두고 새 채팅을 열 때 묻는 말 (빈칸이 없으면 묻지 않는다)
  function opening(card) {
    const miss = missingOf(card)[0]; const q = miss && window.SEED.followups[miss][0];
    return miss ? { stage: miss, text: q } : { stage: null, text: '' };
  }
  function ask(chat, stage, alt) {
    const F = window.SEED.followups; const asked = chat.msgs.filter((m) => m.who === 'ai').map((m) => m.text).join('\n');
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
    if (wantsGithub(text)) return skip({ who: 'ai', kind: 'link', link: 'github', text: 'GitHub에서 찾은 작업은 이 프로젝트의 경험 카드로 만들어져요.' });
    if (isShort(text)) return skip(say('더 담고 싶은 이야기가 있으면 이어서 적어 주세요.'));
    if (wantsSummary(t)) return skip(say(S.cardsOf(chat.projectId).length ? '말씀하신 내용은 오른쪽 경험 카드에 바로 담고 있어요.' : '아직 담을 이야기가 없어요. 있었던 일을 한 줄만 들려주세요.'));
    if (isStuck(t)) return skip(Object.assign(ask(chat, null, true), { card: focus }));
    if (wantsNext(t)) { const card = focusCard(chat); const miss = card && missingOf(card)[0]; return skip(Object.assign(ask(chat, miss || 'situation', !miss), { card: focus })); }
    if (isRequest(t, text)) return skip(say(`겪은 일을 편하게 적으면 카드에 담을게요. 카드를 고치고 싶으면 ${HOW}`));
    const r = feed(chat, route(chat, text)); if (!r) return { who: 'ai', text: '아직 담을 이야기가 없어요. 있었던 일을 한 줄만 들려주세요.' };
    return told(chat, r, focus);
  }
  /* ---------- 허락 받기 (설정: 매번 묻기) ----------
     카드를 만들거나 고치거나 지우기 전에, 무엇을 바꿀지 보여 주고 허락을 받는다.
     바꿀 내용은 상태의 복사본에서 미리 해 보고(S.dry) 그 앞뒤 모습을 메시지에 담는다. 허락하면 그대로 반영하고, 그사이 카드가 바뀌었으면 반영하지 않는다.
     msg.pending = { op:'create'|'update'|'delete', cardId, before, after, fields, ids:[카드에 담길 내 말], cmds:[부탁이었던 내 말], next:허락한 뒤 AI 가 할 말, status:'wait'|'ok'|'no'|'fail'|'merged' } */
  function proposal(p) {
    const title = (p.before || p.after).title;
    const names = (p.fields || []).map((f) => LABEL[f] || (f === 'keywords' ? '역량' : '')).filter(Boolean);
    const text = p.op === 'create' ? `새 경험 카드 「${title}」${josa(title, '을', '를').slice(-1)} 만들까요?`
      : p.op === 'delete' ? `「${title}」 카드를 삭제할까요?${S.linkCount([p.cardId]) ? ' 이 카드를 쓰고 있는 이력서와 지원 기업에서도 빠져요.' : ''} 삭제하면 되돌릴 수 없어요.`
      : `「${title}」 카드의 ${names.length ? josa(names.join('·'), '을', '를') : '내용을'} 이렇게 바꿀까요?`;
    return { who: 'ai', kind: 'confirm', card: p.op === 'create' ? null : p.cardId, text, pending: Object.assign({ status: 'wait' }, p) };
  }
  function respond(chat) {
    if (S.cardPerm() !== 'ask') return reply(chat);
    const me = chat.msgs[chat.msgs.length - 1];
    if (wantsDelete(me.text) != null) return reply(chat);
    // 아직 답하지 않은 물음이 있고 같은 카드 이야기면, 그 물음을 닫고 합쳐서 한 번만 묻는다
    const open = chat.msgs.slice().reverse().find((m) => m.pending && m.pending.status === 'wait' && m.pending.op !== 'delete');
    const r = S.dry(() => {
      const c = S.getChat(chat.id); let base = null;
      if (open) {
        const a = S.applyProposal(c.id, open.pending);
        if (!a.error) { base = open.pending; base.ids.forEach((id) => S.updateMsg(c.id, id, { done: true })); c.msgs.splice(c.msgs.length - 1, 0, Object.assign({ id: 'next', who: 'ai' }, base.next)); }
      }
      const rev0 = c.last && c.last.rev; const done0 = new Set(c.msgs.filter((m) => m.done).map((m) => m.id));
      const msg = reply(c); const l = c.last;
      if (!l || l.rev === rev0) return null; // 카드를 바꾸지 않는 답
      const joined = base && l.cardId === c.msgs.find((m) => m.id === 'next').card;
      return { msg, joined, cardId: l.cardId, before: joined ? base.before : l.before, after: S.get(l.cardId), ids: c.msgs.filter((m) => m.who === 'me' && m.done && !done0.has(m.id)).map((m) => m.id) };
    });
    if (!r) return reply(chat);
    const old = r.joined ? open.pending : { ids: [], cmds: [], fields: [] };
    const cmds = (old.cmds || []).concat(r.ids.includes(me.id) ? [] : me.id); const ids = old.ids.concat(r.ids);
    ids.concat(cmds).forEach((id) => S.updateMsg(chat.id, id, { hold: true })); // 허락을 받을 때까지 다른 카드에 담지 않는다
    if (r.joined) S.updateMsg(chat.id, open.id, { pending: Object.assign({}, open.pending, { status: 'merged' }) });
    if (r.before) S.setFocus(chat.id, r.cardId);
    const t = r.msg.touch || {}; const fields = [...new Set(old.fields.concat(t.fields || []))];
    const next = { text: r.msg.text, stage: r.msg.stage || null, card: r.cardId, touch: { card: r.cardId, title: r.after.title, created: !r.before, fields } };
    return proposal({ op: r.before ? 'update' : 'create', cardId: r.cardId, before: r.before, after: r.after, fields, ids, cmds, next });
  }
  // 허락하거나(yes) 거절한다 → { msg: AI 가 이어서 할 말, changed?, removed? } | null
  function decide(chatId, msgId, yes) {
    const c = S.getChat(chatId); const m = c && c.msgs.find((x) => x.id === msgId); const p = m && m.pending; if (!p || p.status !== 'wait') return null;
    const release = (patch) => { p.ids.forEach((id) => S.updateMsg(chatId, id, Object.assign({ hold: false }, patch))); (p.cmds || []).forEach((id) => S.updateMsg(chatId, id, { hold: false, command: true })); };
    const close = (status) => S.updateMsg(chatId, msgId, { pending: Object.assign({}, p, { status }) });
    if (!yes) { release({ command: true }); close('no'); return { msg: { who: 'ai', text: p.op === 'delete' ? '카드를 지우지 않았어요.' : '카드는 그대로 두었어요. 다르게 담고 싶으면 다시 말씀해 주세요.' } }; }
    const r = S.applyProposal(chatId, p);
    if (r.error) { release({ command: true }); close('fail'); return { msg: { who: 'ai', text: r.error === 'changed' ? '그사이 카드가 바뀌어서 반영하지 않았어요. 다시 말씀해 주시면 지금 카드에 맞춰 담을게요.' : '카드나 프로젝트가 지워져서 반영하지 못했어요.' } }; }
    close('ok');
    if (r.removed) return { removed: true, msg: { who: 'ai', text: `「${r.removed.title}」 카드를 삭제했어요. 대화방은 그대로 남아요.` } };
    release({ done: true, card: r.card.id });
    return { changed: true, msg: Object.assign({ who: 'ai' }, p.next) };
  }

  App.chat = { undo, opening, respond, decide, cardState, missingOf, githubMsg, githubName, roomName, wantsGithub, LABEL, STAGES };
})(window.App);
