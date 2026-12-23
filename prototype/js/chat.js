/* AI 채팅의 AI (목업): App.chat — 대화방은 프로젝트의 것이고, 카드를 고르는 건 AI 의 일이다.
   말을 들으면 그 프로젝트에서 가장 맞는 카드(없으면 새 카드)의 알맞은 칸에 바로 담고(respond), 빈칸을 이어서 묻는다. 한 말에 여러 이야기가 있으면 카드 여러 장에 나눠 담는다.
   카드는 도구(카드 읽기, 카드 만들기, 카드 고치기)로만 바꾸고, 바꾼 내역(toolCalls)을 답에 남긴다. 어느 카드를 어떻게 바꿨는지는 답의 글로 말한다.
   「되돌려 줘」는 toolCalls 의 before 를 카드 고치기로 다시 넣는다. 카드 삭제와 레포 전체 분석은 채팅에서 하지 않는다.
   GitHub 도구(js/github.js 의 listWork, readWork)로 연결된 레포의 PR·커밋을 보고, 후보를 말하거나 카드의 근거로 붙인다 (look → github).
   GitHub 근거가 있는 카드는 그 커밋·PR·코드를 들어 이유와 결과를 묻는다(grounded). */
(function (App) {
  const S = App.store;
  const josa = (w, a, b) => App.ui.josa(w, a, b);
  const STAGES = ['situation', 'task', 'action', 'result'];
  const LABEL = { situation: '상황', task: '과제', action: '행동', result: '결과', title: '제목', keywords: '역량', resumeLine: '이력서 한 줄', memo: '메모', evidence: '근거' };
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
  function inferField(a) {
    if (/(결과|덕분에|줄었|늘었|단축|수상|통과|합격|0건)/.test(a) || (/\d/.test(a) && /(→|%|배|만에)/.test(a))) return 'result';
    if (/(맡았|맡아|담당|역할|해야 했|목표)/.test(a)) return 'task';
    if (/(제안|바꿨|바꾸|추가|만들었|만들어|설명|정리했|적용|고쳤|나눠|나눴|찾아|확인했|도입|작성|구현|개발했|수정했|변경했|자동화)/.test(a)) return 'action';
    return 'situation';
  }

  // ---------- 도구 ----------
  // 카드 읽기: 카드의 칸들 { title, situation, task, action, result, keywords, resumeLine, memo, evidence }
  const read = (e) => ({ title: e.title, ...e.star, keywords: e.keywords, resumeLine: e.resumeLine, memo: e.memo, evidence: e.evidence });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const pick = (o, keys) => JSON.parse(JSON.stringify(Object.fromEntries(keys.map((k) => [k, o[k]]))));
  const patchOf = ({ title, keywords, resumeLine, memo, evidence, ...star }) => ({ title, keywords, resumeLine, memo, evidence, star });
  // 카드 만들기·고치기: 성공하면 calls 에 { tool, cardId, before, after } 를 적는다. 바뀐 칸만 담는다
  function createCard(calls, projectId, fields, auto = true) {
    const e = S.create(Object.assign({ projectId, auto }, patchOf(fields))); // auto: 대화로 만든 카드. 이야기 전체로 제목·역량·이력서 한 줄을 다시 쓴다 (목업에만 있다. settle)
    const now = read(e); calls.push({ tool: 'create_card', cardId: e.id, before: null, after: pick(now, Object.keys(now).filter((k) => now[k] && now[k].length !== 0)) }); return e;
  }
  function updateCard(calls, cardId, fields) { // → 바뀐 칸 이름들. 바뀐 것이 없으면 []
    const was = read(S.get(cardId)); const now = read(S.edit(cardId, patchOf(fields))); const keys = Object.keys(now).filter((k) => !same(was[k], now[k]));
    if (keys.length) calls.push({ tool: 'update_card', cardId, before: pick(was, keys), after: pick(now, keys) });
    return keys;
  }

  // 이 말이 들어갈 칸: 분명하면 그 칸, 아니면 바로 앞에서 이 카드에 대해 물어본 칸
  // (목업: 물은 카드와 칸을 msg.card, msg.stage 에 남겨 두고 쓴다. 실제 서비스는 AI 가 앞의 질문과 답을 읽고 그때그때 정한다)
  const lastAi = (chat) => chat.msgs.slice().reverse().find((m) => m.who === 'ai');
  function fieldOf(chat, text, card) {
    const q = lastAi(chat); const asked = q && q.stage && (q.card || null) === (card ? card.id : null) ? q.stage : null;
    const guess = inferField(text);
    if (!asked) return guess === 'situation' && card && !missingOf(card).length ? 'action' : guess; // 다 채운 카드에 더하는 말은 행동으로
    if (guess === 'result' || guess === 'situation' || asked === 'result') return guess === 'result' ? 'result' : asked;
    if (asked === 'task') return /(기로 했|맡|담당|역할|책임|해야|목표)/.test(text) ? 'task' : guess;
    return asked === 'action' ? 'action' : guess;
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
  const isFresh = (chat) => !!(lastAi(chat) || {}).fresh;
  function newStory(card, text) {
    if (LEAD.test(text.trim())) return true;
    if (missingOf(card).length || text.length < 18) return false;
    if (/^(아\s|그리고|그래서|그때|그 ?뒤|그 ?후|이후|덕분에|결과|추가로|참고로|또|근데|그런데)/.test(text.trim())) return false;
    const body = new Set(tokens([card.title, card.star.situation, card.star.task, card.star.action, card.star.result].join(' ')));
    return !tokens(text).some((w) => body.has(w) || [...body].some((b) => b.length >= 2 && w.length >= 2 && b.slice(0, 2) === w.slice(0, 2)));
  }
  // 이 말을 담을 카드 → 카드 | null(새 카드)
  // 1) "다른 이야기인데…"는 새 카드 2) 펼쳐 둔 카드(없으면 방금 AI 가 물어본 카드)가 있으면 그 카드, 단 다른 카드가 훨씬 닮았으면 그 카드
  // 3) 펼쳐 둔 카드와 겹치는 게 없는 새 이야기면 새 카드 4) 아무것도 없으면 가장 닮은 카드, 그것도 없으면 새 카드
  function route(chat, text) {
    if (LEAD.test(text.trim())) return null;
    const mine = (id) => { const e = id && S.get(id); return e && e.projectId === chat.projectId ? e : null; };
    const q = lastAi(chat); // 바로 앞의 AI 말이 어느 카드의 빈칸을 묻던 중일 때만
    if (!mine(chat.focus) && isFresh(chat)) return null;
    const cur = mine(chat.focus) || (q && q.card && q.stage ? mine(q.card) : null);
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
  // 카드의 칸을 고친 뒤 AI 가 더 맞다고 보는 제목·이력서 한 줄까지 정한다 → 도구에 넘길 칸들. 누가 마지막에 고쳤는지는 보지 않는다
  // 가짜 AI 의 판단 흉내: 대화로 만든 카드(auto)는 이야기 전체로 다시 쓰고, 다른 카드는 새로 들은 결과(result)의 수치만 이력서 한 줄에 덧붙인다
  function settle(card, fields, result = '') {
    const e = card ? { auto: card.auto, title: card.title, star: card.star, resumeLine: card.resumeLine } : { auto: true, title: '', star: {}, resumeLine: '' };
    e.star = Object.assign({}, e.star, pick(fields, STAGES.filter((k) => fields[k] != null)));
    const lead = e.star.action || e.star.situation || e.star.result || e.star.task || '';
    if (e.auto && lead) e.title = draftTitle(lead);
    let line = (!e.auto && e.resumeLine) || lineOf(e);
    // 결과에 수치가 있으면 뒤에 붙인다 (이미 다듬어진 카드에는 이번에 들은 결과만)
    const from = (e.auto ? e.star.result : result) || '';
    let res = /\d/.test(from) ? shorten(from.split(/(?<=[.!?])\s+/).find((x) => /\d/.test(x)).replace(/^(그 결과|결과로|결과적으로|덕분에)\s+/, ''), 48).replace(/[.!?]$/, '') : '';
    if (res) res = App.ai.resumeLine(res);
    if (res && !line.includes(res) && line.length + res.length <= 100) line = `${line.replace(/[.,]$/, '')}, ${res}`;
    return Object.assign({}, fields, { title: e.title, resumeLine: line });
  }
  const join = (cur, add, by = ' ') => (!cur ? add : cur.includes(add) ? cur : `${cur}${by}${add}`);
  // 말을 카드에 담는다. 이야기가 여럿이면 카드 여러 장에 → [{ card, created, fields:[바뀐 칸], full: 원래 네 칸이 다 차 있었나 }]
  function feed(chat, text, calls) {
    return split(chat, text).map(({ card, text: t }) => {
      const said = t.replace(LEAD, '').trim() || t; const f = fieldOf(chat, said, card); const add = polish(said);
      const star = { [f]: join(card ? card.star[f] : '', add) }; const full = !!card && !missingOf(card).length;
      // 역량도 AI 가 더 맞다고 보는 것으로: 대화로 만든 카드는 이야기 전체에서 다시 고르고, 다른 카드는 빈자리만 채운다
      const whole = card && card.auto ? App.ai.extractKeywords(`${STAGES.map((k) => card.star[k]).join(' ')} ${said}`) : [];
      const keywords = whole.length ? whole : App.keywords.clean([...(card ? card.keywords : []), ...App.ai.extractKeywords(said)]).slice(0, MAX_KW);
      const fields = settle(card, Object.assign(star, { keywords }), f === 'result' ? add : '');
      return card ? { fields: updateCard(calls, card.id, fields), card, created: false, full } : { card: createCard(calls, chat.projectId, fields), created: true, fields: [], full };
    });
  }
  // 담은 뒤에 할 말: 어느 카드의 어느 칸을 바꿨는지, 그리고 그 카드의 다음 빈칸
  const fieldNames = (keys) => josa(Object.keys(LABEL).filter((k) => keys.includes(k)).map((k) => LABEL[k]).join('·'), '을', '를');
  function told(chat, list) {
    const { card, full } = list.find((x) => missingOf(x.card).length) || list[0]; const many = list.length > 1; // 빈칸이 있는 첫 카드를 묻는다
    const where = list.map((x) => (x.created ? `새 경험 카드 「${x.card.title}」${josa(x.card.title, '을', '를').slice(-1)} ${x.card.evidence ? `만들고 ${refNo(leadRef(x.card.evidence))}${refNoObj(leadRef(x.card.evidence))} 근거로 붙였어요.` : '만들었어요.'}` : x.fields.length ? `「${x.card.title}」 카드의 ${fieldNames(x.fields)} 고쳤어요.` : `「${x.card.title}」 카드에 이미 담겨 있는 이야기예요.`)).join('\n');
    S.setFocus(chat.id, card.id);
    const miss = missingOf(card);
    if (!miss.length) return say(`${where}\n${many || full ? '' : '네 칸이 모두 채워졌어요. '}더 있었던 일이 있으면 이어서 적어 주세요.`);
    const q = ask(chat, miss[0], false, card);
    return Object.assign(q, { card: card.id, text: `${where}\n${many ? `「${card.title}」 이야기를 이어서 물어볼게요. ` : ''}${q.text}` });
  }

  // ---------- GitHub 근거 ----------
  // 근거의 대표 출처: PR 이 있으면 PR, 없으면 커밋
  function leadRef(ev) {
    const pr = ev.prs[0]; const c = ev.commits[0];
    return pr ? { type: 'pr', number: pr.number, title: pr.title } : c ? { type: 'commit', sha: c.sha, message: c.message } : null;
  }
  const refName = (r) => (r.type === 'pr' ? `PR #${r.number} 「${shorten(r.title, 40)}」` : `「${shorten(r.message, 40)}」 커밋`);
  const refObj = (r) => (r.type === 'pr' ? josa(shorten(r.title, 40), '을', '를').slice(-1) : '을'); // 「…」 뒤의 조사는 그 안의 글자로
  // 짧은 이름: 「PR #55」 「커밋 bd04e71」. 숫자와 글자는 소리 나는 대로 조사를 고른다
  const refNo = (r) => (r.number ? `PR #${r.number}` : `커밋 ${r.sha}`);
  const BATCHIM = /[013678]$/; const refNoObj = (r) => (BATCHIM.test(refNo(r)) ? '을' : '를'); const refNoTopic = (r) => (BATCHIM.test(refNo(r)) ? '은' : '는');
  // 근거가 있는 카드의 빈칸을 그 PR·커밋·코드를 들어 묻는다. 코드로 알 수 있는 것(무엇을 바꿨나)이 아니라 사람만 아는 것(왜, 그 결과)을 묻는다
  function grounded(card, stage) {
    const ev = card && card.evidence; const ref = ev && leadRef(ev); if (!ref) return '';
    const what = refName(ref); const o = refObj(ref); const file = (ev.files[0] || {}).path;
    const name = file ? file.split('/').pop() : '';
    const Q = {
      situation: `${what}${o} 하게 된 계기가 뭐였어요? 그때 어떤 문제가 있었나요?`,
      task: `${what}에서 맡은 범위는 어디까지였어요? 목표로 한 게 있었나요?`,
      action: name ? `${name}${josa(name, '을', '를').slice(-1)} 이렇게 바꾸셨던데, 왜 그 방법을 골랐어요? 다른 방법도 생각해 봤나요?` : `${what}에서 왜 그 방법을 골랐어요? 다른 방법도 생각해 봤나요?`,
      result: `${what} 뒤로 무엇이 달라졌어요? 재 본 숫자가 있으면 알려 주세요.`,
    };
    return Q[stage];
  }

  // 펼쳐 둔 카드 (이 프로젝트의 것만)
  const focusCard = (chat) => { const e = chat.focus && S.get(chat.focus); return e && e.projectId === chat.projectId ? e : null; };

  // ---------- 부탁·질문·대답 알아듣기 (카드에 담지 않는 말) ----------
  // 부탁으로 끝나는 말: 「…해 줘」 「…해 주세요」 「…해 줄 수 있어?」
  const ASK = '(?:\\s?(?:줘요?|주세요|주라|줄래요?|주실래요?|줄 수 있(?:어요?|나요|을까요)|주실 수 있(?:어요?|나요|을까요)|달라))';
  const isAsk = (t) => new RegExp(`${ASK}$`).test(t);
  const ends = (verbs) => new RegExp(`(?:${verbs})${ASK}$`);
  const SET = ends('바꿔|고쳐|변경해|수정해|해'); const ADD = ends('추가해|넣어|더해|덧붙여|적어|써|남겨'); const MAKE = ends('써|적어|만들어|다듬어|생성해');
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
    return !MEMO_SOURCE.test(rest) && (h[2] === '에' ? ADD.test(rest) : /^[을를]$/.test(h[2] || '') && MEMO_TO.test(rest));
  }
  // 펼친 카드의 칸을 고치는 말 → AI 의 답 | null
  function command(chat, text, calls) {
    const t = plain(text); const h = t.match(HEAD); if (!h) return null;
    const rest = t.slice(h[0].length); const del = DEL.test(rest) && (isAsk(rest) || /^(지워|비워|없애|빼|삭제)$/.test(rest)); if (!del && !isAsk(rest) && !WISH.test(rest)) return null;
    const name = h[1].replace(/한줄/, '한 줄').replace('키워드', '역량'); const f = FIELD[name]; if (f === 'memo' && !isMemoField(h, rest)) return null; const card = focusCard(chat);
    if (!card) return say('어느 카드를 고칠까요? 오른쪽에서 카드를 먼저 골라 주세요.');
    if (!f) return say(`경험 카드에는 ${name} 칸이 없어요. 제목, 역량, 상황, 과제, 행동, 결과, 이력서 한 줄, 메모를 고칠 수 있어요.`);
    const star = STAGES.includes(f); const title = card.title; const now = read(card)[f];
    const set = (v, verb = '바꿨어요') => {
      const keys = updateCard(calls, card.id, star ? settle(card, { [f]: v }, f === 'result' ? v : '') : { [f]: v });
      return say(keys.length ? `「${title}」 카드의 ${fieldNames(keys)} ${verb}.` : '이미 그렇게 적혀 있어요.');
    };
    if (f === 'keywords') {
      const bare = rest.replace(/\s/g, ''); const said = App.keywords.names().filter((n) => bare.includes(n.replace(/\s/g, '')));
      if (!said.length) return say('어느 역량인지 알려 주세요. 역량은 정해진 12개 중에서 고를 수 있어요.');
      const next = del ? now.filter((k) => !said.includes(k)) : ADD.test(rest) ? [...new Set([...now, ...said])] : said;
      return next.length > MAX_KW ? say(`역량은 ${MAX_KW}개까지 고를 수 있어요. 뺄 역량을 먼저 알려 주세요.`) : set(next);
    }
    if (del && /^[가-힣]+(\s?[가-힣]+)?$/.test(rest) && new RegExp(`^(?:다|모두|전부)?\\s?${DEL.source}`).test(rest)) {
      if (f === 'title') return say('제목은 비울 수 없어요. 바꿀 제목을 알려 주세요.');
      return now ? Object.assign(set('', '비웠어요'), star ? { card: card.id, stage: f } : {}) : say('이미 비어 있어요.');
    }
    const to = rest.match(new RegExp(`^["'「“‘]?(.+?)["'」”’]?\\s?(?:(?:으로|로|이?라고)\\s?(?:바꿔|고쳐|변경해|수정해|해)|이?라고\\s?(?:써|적어|남겨))${ASK}$`));
    const add = (star || f === 'memo') && h[2] === '에' && !del && rest.match(new RegExp(`^["'「“‘]?(.+?)["'」”’]?(?:을|를|도|이?라고)?\\s?(?:추가해|넣어|더해|덧붙여|적어|써|남겨)${ASK}$`));
    if (to && !del && !(add && f === 'memo')) return f === 'title' && to[1].length > 50 ? say('제목은 50자까지 쓸 수 있어요.') : set(star ? sentence(to[1]) : to[1]);
    if (f === 'resumeLine' && (MAKE.test(rest) || SET.test(rest)) && /^(?:다시|새로|하나)?\s?[가-힣]+(?:\s[가-힣]+)*$/.test(rest)) {
      return App.ai.starFilled(card) ? set(lineOf(card), '썼어요') : say('아직 이력서 한 줄을 쓸 이야기가 부족해요. 어떤 일을 했는지 먼저 들려주세요.');
    }
    if (add) return set(star ? join(now, sentence(add[1])) : join(now, add[1], '\n'));
    return say(`${josa(name, '을', '를')} 어떻게 바꿀까요? 「${josa(name, '을', '를')} …로 바꿔 줘」처럼 바꿀 내용을 알려 주세요.`, star ? { card: card.id, stage: f } : null);
  }

  // 카드를 통째로 지워 달라는 말. 삭제는 카드 화면에서만 한다
  const wantsDelete = (t) => t.length <= 45 && new RegExp(`카드(?:를|을|는|도)?\\s?(?:통째로\\s?)?(?:지워|없애|버려|삭제(?:해)?)${ASK}?$`).test(t);
  // 「되돌려 줘」: 이 방에서 마지막으로 카드를 바꾼 답의 before 를 카드 고치기로 다시 넣는다
  const wantsUndo = (t) => new RegExp(`^(?:방금|아까)?\\s?(?:거|것|한 거|담은 거|바꾼 거|내용)?(?:을|를)?\\s?(?:되돌려|되돌리기|취소(?:해)?|원래대로(?: (?:해|돌려))?)${ASK}?$`).test(t);
  function undo(chat, calls) {
    const last = chat.msgs.slice().reverse().find((m) => m.toolCalls); const list = last ? last.toolCalls.filter((x) => S.get(x.cardId)) : [];
    const lines = list.map((x) => {
      const { title } = S.get(x.cardId); if (!x.before) return `새로 만든 「${title}」 카드는 제가 지울 수 없어요. 필요 없으면 경험 카드 화면에서 삭제해 주세요.`;
      const now = read(S.get(x.cardId)); const keys = Object.keys(x.before).filter((k) => same(now[k], x.after[k])); // 그 뒤에 사용자가 고친 칸은 그대로 둔다
      if (!keys.length) return `「${title}」 카드는 그사이 바뀌어서 그대로 뒀어요.`;
      updateCard(calls, x.cardId, pick(x.before, keys)); return `「${S.get(x.cardId).title}」 카드의 ${fieldNames(keys)} 되돌렸어요.`;
    });
    if (calls.length) S.setFocus(chat.id, calls[0].cardId);
    return say(lines.join('\n') || '되돌릴 내용이 없어요.');
  }
  const OK = '네+|넵|넹|예|응|어|ㅇㅇ|ㅇㅋ|ok|오케이|아니요?|아뇨|아니에요|맞아요?|맞습니다|그래요?|그렇습니다|좋아요?|알겠어요|알겠습니다|고마워요?|고맙습니다|감사해요|감사합니다|안녕|안녕하세요?|[ㅋㅎㅠㅜ]+';
  const isShort = (t) => new RegExp(`^(?:(?:${OK})(?:[\\s,.!~?]+|$))+$`, 'i').test(t.trim());
  const isStuck = (t) => t.length < 20 && /(모르겠|몰라요?$|(기억|생각)이?\s?(잘\s?)?안|글쎄|^(아직|딱히|별로|특별히)?\s*(없어요?|없습니다|없었어요|없음|딱히요?|별로요?)$)/.test(t);
  const wantsNext = (t) => new RegExp(`^(?:다음|다른|새로운) (?:질문|거)(?:을|를)?\\s?(?:해|물어봐|주세요|줘|으로|요)?${ASK}?$`).test(t);
  // 이야기가 아니라 부탁이나 질문인 짧은 말
  const isRequest = (t, raw) => t.length <= 45 && (isAsk(t) || WISH.test(t) || /(어색|이상)(해요|한데요?|하네요)$/.test(t) || /(할까요|될까요|써야 (해요|하나요|돼요)|어떻게 (해요|하나요|써요)|뭐예요|되나요|인가요)$/.test(t) || /\?\s*$/.test(raw));
  const wantsSummary = (t) => t.length < 30 && new RegExp(`(정리해(${ASK}|볼까요?|요)?|카드(로|를)?\\s?만들어${ASK}?|이 정도면|여기까지)$`).test(t);

  // ---------- GitHub 도구 ----------
  const wantsGithub = (t) => t.length <= 40 && /(깃허브|깃헙|github|레포)/i.test(t) && (isAsk(t) || /(찾기|분석|연결)$/.test(t) || /(찾아|분석해|가져와|읽어|훑어|살펴)\s?(봐|볼래요?)?$/.test(t) || /(하고 싶(어요|은데요?)|(올|할|볼|을) 수 있(어요?|나요|을까요))$/.test(t));
  // 말에 든 PR 번호와 커밋: 「PR #55」 「#52」 「커밋 bd04e71」
  const refsIn = (t) => [...t.matchAll(/(?:PR\s?#?|#)\s?(\d+)|커밋\s?([0-9a-f]{7,40})|([0-9a-f]{7,40})\s?커밋/gi)].map((m) => (m[1] ? { number: Number(m[1]) } : { sha: (m[2] || m[3]).slice(0, 7).toLowerCase() }));
  const ATTACH = ends('붙여|추가해|넣어|더해|연결해|달아'); const DETACH = ends('빼|지워|비워|없애|떼|삭제해'); const CREATE = ends('만들어');
  // GitHub 를 봐야 하는 말인가 → { kind, … } | null. picks: 바로 앞에서 말한 후보 [{ repo, ref }] (목업에만 있다. 실제 서비스는 AI 가 앞의 답을 읽는다)
  function wantOf(chat, text) {
    const t = plain(text); const refs = refsIn(t); const picks = (lastAi(chat) || {}).picks;
    if (picks && !refs.length && t.length <= 40 && !/[었았했]어요/.test(t)) {
      if (/^(둘 다|셋 다|모두|전부|다)(\s|$)/.test(t)) return { kind: 'create', items: picks };
      if (/^\d+\s?(번(?!째)|,|$)/.test(t)) {
        const nos = [...t.matchAll(/\d+/g)].map((m) => Number(m[0]) - 1); const not = /(빼고|제외)/.test(t);
        return nos.every((n) => picks[n]) ? { kind: 'create', items: picks.filter((x, n) => nos.includes(n) !== not) } : { stop: `후보는 1번부터 ${picks.length}번까지 있어요. 어느 것을 카드로 만들까요?`, picks };
      }
    }
    if (t.length > 60 || HEAD.test(t)) return null;
    if (refs.length && CREATE.test(t)) return { kind: 'create', refs };
    if (/근거/.test(t) || refs.length) { if (DETACH.test(t)) return { kind: 'detach', refs }; if (ATTACH.test(t)) return { kind: 'attach', refs }; }
    if (refs.length && (isAsk(t) || /\?\s*$/.test(text))) return { kind: 'tell', refs };
    if (!wantsGithub(t)) return null;
    if (/연결/.test(t)) return { stop: '레포는 프로젝트 화면에서 연결할 수 있어요.' };
    if (/분석/.test(t)) return { stop: '레포 전체를 분석하는 일은 프로젝트 화면의 「GitHub로 경험 카드 만들기」에서 할 수 있어요.' };
    return { kind: 'search', topic: tokens((t.match(/(?:에서\s)?([^\s]+(?:\s[^\s]+)?)\s?관련/) || [])[1]) };
  }
  const MAX_PICKS = 5; const MAX_READS = 10; // 답 하나에 읽는 수
  const refOf = (x) => (x.number ? { number: x.number } : { sha: x.sha });
  const isMine = (x) => x.author.toLowerCase() === S.github().login.toLowerCase();
  // 최근 PR·커밋 목록에서 내가 올렸고 아직 어느 카드의 근거도 아닌 것 → [{ repo, ref, title, date }] 새것부터. PR 을 쓰지 않는 레포면 커밋에서
  async function myWork(p) {
    const lists = await Promise.all(p.repos.map(async (repo) => { const h = await App.github.listWork(repo); const prs = h.prs.filter(isMine); return (prs.length ? prs : h.commits.filter(isMine)).map((x) => ({ repo, ref: refOf(x), title: x.title || x.message, date: x.date })); }));
    return lists.flat().filter(({ repo, ref }) => !S.cardOfEvidence({ repo: `${repo.owner}/${repo.name}`, prs: ref.number ? [ref] : [], commits: ref.sha ? [ref] : [] })).sort((a, b) => b.date.localeCompare(a.date));
  }
  // 답하기 전에 GitHub 를 읽는다 → 읽은 것(found)을 붙인 wantOf | { stop: 읽지 못한 까닭 } | null. 읽은 내용은 저장하지 않는다
  async function look(chat) {
    const want = wantOf(chat, chat.msgs[chat.msgs.length - 1].text); if (!want || want.stop || want.kind === 'detach') return want;
    const card = focusCard(chat); if (want.kind === 'attach' && !card) return { stop: '어느 카드에 붙일까요? 오른쪽에서 카드를 먼저 골라 주세요.' };
    const p = S.getProject(chat.projectId);
    if (!App.repoFlow.canRead(p)) return { stop: `${S.github() ? '이 프로젝트에 연결된 레포가 없어서' : 'GitHub 계정이 연결되지 않아서'} 레포를 읽을 수 없어요. 프로젝트 화면의 「${App.repoFlow.connectLabel()}」에서 연결한 뒤 다시 말해 주세요.` };
    const readAt = async (repo, ref) => { const work = await App.github.readWork(repo, ref); return work && { repo, ref, work }; };
    try {
      let items = want.items;
      if (want.kind === 'search') items = (await myWork(p)).filter((x) => !want.topic.length || want.topic.some((w) => x.title.includes(w))).slice(0, MAX_PICKS);
      if (want.kind === 'attach' && !want.refs.length) { // 어느 PR 인지 말하지 않으면 카드와 가장 닮은 것
        const mine = new Set(tokens([card.title, card.resumeLine, card.star.action].join(' ')));
        items = (await myWork(p)).map((x) => ({ ...x, hit: new Set(tokens(x.title).filter((w) => mine.has(w))).size })).filter((x) => x.hit >= 2).sort((a, b) => b.hit - a.hit).slice(0, 1);
      }
      if (items) return Object.assign(want, { found: (await Promise.all(items.map((x) => readAt(x.repo, x.ref)))).filter(Boolean), missing: [] });
      const refs = want.refs.slice(0, MAX_READS); // 말한 PR·커밋: 연결된 레포에서 찾는다
      const got = await Promise.all(refs.map(async (ref) => { for (const repo of p.repos) { const x = await readAt(repo, ref); if (x) return x; } return null; }));
      return Object.assign(want, { found: got.filter(Boolean), missing: refs.filter((r, i) => !got[i]) });
    } catch (e) { return { stop: `GitHub를 읽지 못했어요. ${e.message}` }; }
  }
  // 읽은 것으로 답하고, 카드를 만들거나 근거를 바꾼다
  function github(chat, want, calls) {
    if (want.stop) return say(want.stop, want.picks ? { picks: want.picks } : null);
    const { kind, found, missing } = want; const card = focusCard(chat); const by = ({ ref, work }) => `${refNo(ref)}${refNoTopic(ref)} ${work.author || '다른 사람'}님이`;
    const lost = (missing || []).map((r) => `${refNo(r)}${refNoTopic(r)} 이 프로젝트에 연결된 레포에 없어요.`);
    if (kind === 'search') {
      if (!found.length) return say(want.topic.length ? '연결된 레포의 최근 PR과 커밋에서 그 주제의 작업을 찾지 못했어요.' : '연결된 레포의 최근 PR과 커밋에서 새로 카드로 만들 작업을 찾지 못했어요.');
      const list = found.map(({ ref, work }, i) => `${i + 1}. ${work.title}\n${work.resumeLine} (${refNo(ref)}, ${App.ui.date(work.date)})`);
      return say(`본인이 올린 작업 가운데 이력서에 넣을 만한 것이에요. 이미 카드에 담긴 작업은 뺐어요.\n\n${list.join('\n\n')}\n\n어느 것을 카드로 만들까요?`, { picks: found.map(({ repo, ref }) => ({ repo, ref })) });
    }
    if (kind === 'tell') return say(found.map((x) => `${by(x)} ${App.ui.date(x.work.date)}에 올린 「${x.work.title}」 작업이에요.\n${x.work.star.action}`).concat(lost).join('\n'));
    if (kind === 'create') {
      const made = [];
      found.forEach((x) => {
        const used = S.cardOfEvidence(x.work.evidence); const e = used && S.get(used);
        if (used) lost.push(`${refNo(x.ref)}${refNoTopic(x.ref)} 이미 ${e ? `「${e.title}」 카드` : '보관함에 있는 카드'}의 근거라서 만들지 않았어요.`);
        else if (!isMine(x.work)) lost.push(`${by(x)} 올린 작업이라 카드로 만들지 않았어요. 직접 한 부분이 있으면 들려주세요.`);
        else { const { title, star, keywords, resumeLine, evidence } = x.work; made.push({ card: createCard(calls, chat.projectId, { title, ...star, keywords, resumeLine, evidence }, false), created: true, fields: [], full: false }); }
      });
      const m = made.length ? told(chat, made) : say(''); m.text = lost.concat(m.text || []).join('\n'); return m;
    }
    if (!card) return say('어느 카드의 근거를 뺄까요? 오른쪽에서 카드를 먼저 골라 주세요.');
    const cur = card.evidence; const at = `「${card.title}」 카드`;
    if (kind === 'detach') {
      if (!cur) return say(`${at}에는 근거가 없어요.`);
      const drop = (list, k) => list.filter((x) => want.refs.length && !want.refs.some((r) => r[k] === x[k])); const next = { ...cur, prs: drop(cur.prs, 'number'), commits: drop(cur.commits, 'sha'), files: want.refs.length ? cur.files : [] };
      return say(updateCard(calls, card.id, { evidence: next.prs.length + next.commits.length + next.files.length ? next : null }).length ? (want.refs.length ? `${at}의 근거에서 ${want.refs.map(refNo).join(', ')}${refNoObj(want.refs[want.refs.length - 1])} 뺐어요.` : `${at}의 근거를 모두 뺐어요.`) : `${at}의 근거에 ${want.refs.map(refNo).join(', ')}${refNoTopic(want.refs[want.refs.length - 1])} 없어요.`);
    }
    if (!found.length) return say(lost.join('\n') || '이 카드와 맞는 작업을 연결된 레포에서 찾지 못했어요. 「PR #55를 근거로 붙여 줘」처럼 번호로 말해 주셔도 돼요.');
    const next = JSON.parse(JSON.stringify(cur || { repo: found[0].work.evidence.repo, commits: [], prs: [], files: [] }));
    const lines = found.map((x) => {
      const ev = x.work.evidence; const k = x.ref.number ? ['prs', 'number'] : ['commits', 'sha']; const name = refName(leadRef(ev)); const o = refObj(leadRef(ev));
      if (ev.repo !== next.repo) return `${name}${o} 붙이지 못했어요. 이 카드의 근거는 ${next.repo} 레포의 것이에요.`; // 목업의 근거는 레포 하나만 담는다
      if (next[k[0]].some((y) => y[k[1]] === x.ref[k[1]])) return `${refNo(x.ref)}${refNoTopic(x.ref)} 이미 ${at}의 근거예요.`;
      next[k[0]].push(ev[k[0]][0]); return `${at}에 ${name}${o} 근거로 붙였어요.${isMine(x.work) ? '' : ` ${x.work.author || '다른 사람'}님이 올린 작업이니 본인이 한 부분만 카드에 적어 주세요.`}`;
    });
    updateCard(calls, card.id, { evidence: next }); return say(lost.concat(lines).join('\n'));
  }

  // ---------- 질문 ----------
  const missingOf = (card) => STAGES.filter((f) => !card.star[f]);
  // 카드를 펼쳐 두고 새 채팅을 열 때 묻는 말 (빈칸이 없으면 묻지 않는다)
  function opening(card) {
    const stage = missingOf(card)[0]; return stage ? { stage, text: grounded(card, stage) || window.SEED.followups[stage][0] } : { stage: null, text: '' };
  }
  // card: 묻는 카드. GitHub 근거가 있으면 그 PR·커밋·코드를 들어 묻는다 (이미 물은 말이면 보통 질문으로)
  function ask(chat, stage, alt, card) {
    const F = window.SEED.followups; const asked = chat.msgs.filter((m) => m.who === 'ai').map((m) => m.text).join('\n');
    const g = !alt && grounded(card, stage); if (g && !asked.includes(g)) return say(g, { stage });
    const pool = alt ? F.alt : F[stage];
    return say(pool.find((t) => !asked.includes(t)) || pool[0], alt ? null : { stage });
  }
  function reply(chat, calls, gh) {
    const text = chat.msgs[chat.msgs.length - 1].text.trim(); const t = plain(text);
    if (wantsDelete(t)) return say('카드는 제가 지울 수 없어요. 경험 카드 화면의 메뉴에서 삭제할 수 있어요.');
    if (wantsUndo(t)) return undo(chat, calls);
    if (isSwitch(text)) { S.setFocus(chat.id, null); return say('좋아요. 어떤 일이었는지 들려주세요. 새 경험 카드로 담을게요.', { fresh: true }); }
    if (gh) return github(chat, gh, calls);
    const cmd = command(chat, text, calls); if (cmd) return cmd;
    if (isShort(text)) return say('더 담고 싶은 이야기가 있으면 이어서 적어 주세요.');
    if (wantsSummary(t)) return say(S.cardsOf(chat.projectId).length ? '말씀하신 내용은 오른쪽 경험 카드에 바로 담고 있어요.' : '아직 담을 이야기가 없어요. 있었던 일을 한 줄만 들려주세요.');
    if (isStuck(t)) return ask(chat, null, true);
    if (wantsNext(t)) { const card = focusCard(chat); const miss = card && missingOf(card)[0]; return Object.assign(ask(chat, miss || 'situation', !miss, card), { card: card ? card.id : null }); }
    if (isRequest(t, text)) return say(`겪은 일을 편하게 적으면 카드에 담을게요. 카드를 고치고 싶으면 ${HOW}`);
    return told(chat, feed(chat, text, calls));
  }
  // 사용자의 마지막 말을 듣고(gh: look 이 GitHub 에서 읽은 것) 카드를 바꾼 뒤, AI 가 할 말을 돌려준다. 바꾼 카드가 있으면 toolCalls 를 함께 남긴다
  function respond(chat, gh) {
    const calls = []; const msg = reply(chat, calls, gh);
    return calls.length ? Object.assign(msg, { toolCalls: calls }) : msg;
  }

  App.chat = { opening, look, respond, roomName, same, LABEL, STAGES };
})(window.App);
