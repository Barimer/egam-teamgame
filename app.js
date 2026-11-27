'use strict';

const STORAGE_KEY = 'sherlock-case-board-v1';
const POINTS = [10, 20, 40, 50];
const DEFAULT_CATEGORIES = [
  {
    id: 'deduction', name: '추리의 방', english: 'DEDUCTION', icon: 'detective',
    questions: [
      ['사라진 열쇠', '열쇠는 빨간 상자 또는 파란 상자 안에 있습니다.\n빨간 상자에는 “열쇠는 이 상자에 없다”라고 적혀 있고, 이 문장은 참입니다. 열쇠는 어디에 있을까요?', '파란 상자'],
      ['세 명의 용의자', '용의자는 A, B, C 중 한 명입니다. A는 범인이 아니고, B도 범인이 아닙니다. 범인은 누구일까요?', 'C'],
      ['진실을 말하는 사람', 'A, B, C 중 범인은 한 명입니다. A와 B는 각각 “범인은 B야”라고 말하고, C는 “범인은 A야”라고 말합니다. 세 말 중 정확히 하나만 참이라면 범인은 누구일까요?', 'A. A가 범인이면 C만 참을 말합니다. B가 범인이면 두 사람이 참이고, C가 범인이면 모두 거짓입니다.'],
      ['한 사람의 범인', 'A, B, C 중 범인은 한 명입니다. A는 “나는 범인이 아니야”, B는 “범인은 C야”, C는 “B의 말은 거짓이야”라고 말합니다. 세 말 중 단 하나만 참이라면 범인은 누구일까요?', 'A. B와 C의 말은 서로 반대이므로 둘 중 하나는 반드시 참입니다. 따라서 A의 말은 거짓입니다.']
    ]
  },
  {
    id: 'cipher', name: '암호 해독', english: 'THE CIPHER', icon: 'key',
    questions: [
      ['알파벳 숫자', 'A=1, B=2, C=3일 때, D의 숫자는 무엇일까요?', '4'],
      ['숫자 암호', '다음 숫자에 들어갈 수는 무엇일까요?\n2, 4, 8, 16, ?', '32. 앞 숫자에 2를 곱합니다.'],
      ['한 칸의 비밀', '각 알파벳을 한 칸씩 뒤로 밀어 만든 암호가 DBU입니다. 원래 단어는 무엇일까요?\n예: B → A', 'CAT'],
      ['단서를 읽어라', '다음 수열의 빈칸을 채워 보세요.\n1, 11, 21, 1211, 111221, ?', '312211. 앞 숫자를 순서대로 읽어 “1이 세 개, 2가 두 개, 1이 한 개”라고 씁니다.']
    ]
  },
  {
    id: 'observation', name: '관찰의 기술', english: 'OBSERVATION', icon: 'eye',
    questions: [
      ['베이커 스트리트', 'BAKER STREET에 들어 있는 알파벳은 모두 몇 글자일까요? 공백은 세지 않습니다.', '11글자'],
      ['숨어 있는 숫자', '다음 숫자에서 7은 모두 몇 번 등장할까요?\n7 · 2 · 7 · 4 · 7 · 1 · 7', '4번'],
      ['도형의 순서', '다음 도형을 보고, 왼쪽에서 일곱 번째 도형을 말해 주세요.\n△  ○  □  △  □  ○  △  ○  □', '△'],
      ['다른 단서 찾기', '다음 네 묶음 중 나머지와 다른 것은 몇 번째일까요?\n① 7319  ② 7319  ③ 7391  ④ 7319', '③']
    ]
  },
  {
    id: 'mission', name: '현장 미션', english: 'FIELD MISSION', icon: 'notebook',
    questions: [
      ['탐정의 인사', '팀원 모두가 동시에 같은 탐정 포즈를 취하세요. 진행자가 성공 여부를 판정합니다.', '팀원 모두가 같은 포즈를 취하면 성공'],
      ['말없는 정렬', '말하지 않고 생일이 빠른 순서대로 한 줄로 서세요. 제한 시간은 진행자가 정합니다.', '진행자가 생일 순서를 확인합니다.'],
      ['기억의 릴레이', '팀원들이 돌아가며 “셜록”, “왓슨”을 번갈아 총 10번 끊기지 않고 말하세요.', '순서가 틀리거나 끊기지 않고 10번 말하면 성공'],
      ['사건 현장 재현', '팀원 전원이 참여해 몸으로 하나의 돋보기를 표현하세요. 제한 시간은 30초입니다.', '30초 안에 팀원 전원이 참여해 돋보기를 만들면 성공']
    ]
  }
];

function makeInitialState() {
  return {
    version: 1,
    soundEnabled: true,
    teams: Array.from({ length: 8 }, (_, index) => ({ id: 'team-' + (index + 1), name: (index + 1) + '팀', score: 0 })),
    currentTeamId: 'team-1',
    categories: DEFAULT_CATEGORIES.map(category => ({
      id: category.id, name: category.name, english: category.english, icon: category.icon,
      questions: category.questions.map((question, index) => ({
        id: category.id + '-' + POINTS[index], points: POINTS[index], title: question[0], prompt: question[1],
        answer: question[2], solved: false, solvedBy: null, attempts: []
      }))
    })),
    events: []
  };
}

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}
function id() {
  return (window.crypto && typeof window.crypto.randomUUID === 'function') ? window.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
}
function isText(value, max, required) { return typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0); }

// Backups are validated before replacing the current game.
function isValidState(data) {
  if (!data || data.version !== 1 || !Array.isArray(data.teams) || data.teams.length < 1 || data.teams.length > 20 ||
      !Array.isArray(data.categories) || data.categories.length !== 4 || !Array.isArray(data.events) || data.events.length > 5000) return false;
  const teamIds = new Set();
  if (!data.teams.every(team => team && isText(team.id, 100, true) && !teamIds.has(team.id) && teamIds.add(team.id) &&
    isText(team.name, 24, true) && Number.isSafeInteger(team.score) && Math.abs(team.score) <= 10000000)) return false;
  if (!teamIds.has(data.currentTeamId)) return false;
  const questionIds = new Set();
  const categoryIds = new Set();
  const icons = ['fingerprint', 'key', 'eye', 'star', 'detective', 'notebook'];
  if (!data.categories.every(category => category && isText(category.id, 100, true) && !categoryIds.has(category.id) && categoryIds.add(category.id) &&
    isText(category.name, 30, true) && isText(category.english, 40, true) && icons.includes(category.icon) && Array.isArray(category.questions) &&
    category.questions.length === 4 && category.questions.every((question, index) => {
      if (!question || !isText(question.id, 100, true) || questionIds.has(question.id) || question.points !== POINTS[index] ||
        !isText(question.title, 80, true) || !isText(question.prompt, 2000, true) || !isText(question.answer, 2000, true) ||
        typeof question.solved !== 'boolean' || !Array.isArray(question.attempts) || question.attempts.length > 5000) return false;
      questionIds.add(question.id);
      if (question.solvedBy !== null && (!question.solvedBy || !isText(question.solvedBy.id, 100, true) || !isText(question.solvedBy.name, 24, true))) return false;
      return question.attempts.every(attempt => attempt && isText(attempt.eventId, 100, true) && isText(attempt.teamId, 100, true) &&
        isText(attempt.teamName, 24, true) && typeof attempt.correct === 'boolean' && Number.isSafeInteger(attempt.delta));
    }))) return false;
  return data.events.every(event => event && isText(event.id, 100, true) && isText(event.teamId, 100, true) &&
    isText(event.teamName, 24, true) && isText(event.questionId, 100, true) && isText(event.title, 80, true) &&
    isText(event.categoryName, 30, true) && isText(event.prevTeamId, 100, true) && typeof event.correct === 'boolean' &&
    Number.isSafeInteger(event.delta) && Number.isFinite(event.time));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) return parsed;
    }
  } catch (error) { console.warn('저장된 기록을 불러오지 못했습니다.', error); }
  return makeInitialState();
}
let state = loadState();
let selectedQuestionId = null;
let answerOpen = false;
let settingsTab = 'teams';
let teamDraft = [];
let categoryDraft = [];
let toastTimer = 0;
let lastScoredAt = 0;
let audioContext = null;
let rankingBeforeDialog = null;
const byId = elementId => document.getElementById(elementId);
const questionDialog = byId('questionDialog');
const settingsDialog = byId('settingsDialog');
const historyDialog = byId('historyDialog');

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch (error) { console.warn('게임 저장 실패', error); showToast('브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요.'); }
}
function showToast(message) {
  const toast = byId('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}
function getTeam(teamId) { return state.teams.find(team => team.id === teamId); }
function findQuestion(questionId) {
  for (const category of state.categories) {
    const question = category.questions.find(item => item.id === questionId);
    if (question) return { category, question };
  }
  return null;
}
function hasAttempted(question, teamId) {
  return question.attempts.some(attempt => attempt.teamId === teamId);
}
function nextEligibleTeam(question, teamId, includeCurrent) {
  const index = Math.max(0, state.teams.findIndex(team => team.id === teamId));
  for (let offset = includeCurrent ? 0 : 1; offset < state.teams.length + (includeCurrent ? 0 : 1); offset++) {
    const team = state.teams[(index + offset) % state.teams.length];
    if (!hasAttempted(question, team.id)) return team;
  }
  return null;
}
function scoreText(score) { return new Intl.NumberFormat('ko-KR').format(score); }

function renderBoard() {
  const board = byId('boardGrid');
  board.innerHTML = state.categories.map(category => {
    const displayIcon = category.id === 'deduction' ? 'detective' : category.id === 'mission' ? 'notebook' : category.icon;
    const tiles = category.questions.map(question => {
      const exhausted = !question.solved && state.teams.every(team => hasAttempted(question, team.id));
      const label = escapeHtml(category.name + ' ' + question.points + '점 ' + (question.solved ? '해결 완료' : exhausted ? '모든 팀 도전 완료, 문제 보기' : '문제 열기'));
      const inside = question.solved
        ? '<svg><use href="#i-check"></use></svg><span class="points">해결 완료</span><span class="pts">' + question.points + ' POINTS</span>'
        : exhausted ? '<span class="tile-content"><span class="points">도전 종료</span><span class="pts">' + question.points + ' POINTS</span></span>'
        : '<span class="tile-content"><span class="points">' + question.points + '</span><span class="pts">POINTS</span></span>';
      return '<div class="tile-wrap" data-magnetic><button type="button" class="case-tile' + (question.solved ? ' solved' : exhausted ? ' exhausted' : '') +
        '" data-question="' + escapeHtml(question.id) + '" aria-label="' + label + '"' + (question.solved ? ' disabled' : '') + '>' + inside + '</button></div>';
    }).join('');
    return '<div class="category"><div class="category-heading"><svg><use href="#i-' + escapeHtml(displayIcon) +
      '"></use></svg><strong>' + escapeHtml(category.name) + '</strong><small>' + escapeHtml(category.english) + '</small></div>' + tiles + '</div>';
  }).join('');
  const remaining = state.categories.reduce((sum, category) => sum + category.questions.filter(question =>
    !question.solved && state.teams.some(team => !hasAttempted(question, team.id))).length, 0);
  byId('remainingCount').textContent = remaining;
  installMagneticTiles(board);
}

function captureRanking() {
  const list = byId('rankList');
  const listRect = list.getBoundingClientRect();
  const snapshot = new Map();
  list.querySelectorAll('.rank-row').forEach(row => {
    const rect = row.getBoundingClientRect();
    snapshot.set(row.dataset.teamId, {
      x: rect.left - listRect.left,
      y: rect.top - listRect.top,
      score: Number(row.dataset.score)
    });
  });
  return snapshot;
}

function rankingChanged(before) {
  if (!before || !before.size) return false;
  const current = captureRanking();
  if (before.size !== current.size) return true;
  for (const [teamId, next] of current) {
    const previous = before.get(teamId);
    if (!previous || previous.score !== next.score ||
        Math.abs(previous.x - next.x) > 1 || Math.abs(previous.y - next.y) > 1) return true;
  }
  return false;
}

function animateRanking(before) {
  if (!before || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const list = byId('rankList');
  const listRect = list.getBoundingClientRect();
  list.querySelectorAll('.rank-row').forEach(row => {
    const previous = before.get(row.dataset.teamId);
    if (!previous) return;
    const rect = row.getBoundingClientRect();
    const dx = previous.x - (rect.left - listRect.left);
    const dy = previous.y - (rect.top - listRect.top);
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      row.animate([
        { transform: 'translate(' + dx + 'px, ' + dy + 'px)', zIndex: 3 },
        { transform: 'translate(0, 0)', zIndex: 3 }
      ], { duration: 1150, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    }
    const difference = Number(row.dataset.score) - previous.score;
    if (difference !== 0) {
      const effectClass = difference > 0 ? 'score-increased' : 'score-decreased';
      row.classList.add(effectClass);
      setTimeout(() => row.classList.remove(effectClass), 1600);
    }
  });
}

function rememberRanking() {
  rankingBeforeDialog = captureRanking();
}

function revealRankingChanges() {
  const before = rankingBeforeDialog;
  rankingBeforeDialog = null;
  if (!rankingChanged(before)) return;
  const list = byId('rankList');
  const rect = list.getBoundingClientRect();
  const outsideView = rect.top > window.innerHeight - 100 || rect.bottom < 100;
  if (outsideView) {
    list.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
  requestAnimationFrame(() => animateRanking(before));
}

function renderRanking() {
  const before = !questionDialog.open && !settingsDialog.open ? captureRanking() : null;
  const indexed = state.teams.map((team, index) => ({ team, index }));
  indexed.sort((a, b) => b.team.score - a.team.score || a.index - b.index);
  const topScore = indexed[0].team.score;
  const leaders = indexed.filter(item => item.team.score === topScore).length;
  const showLeader = indexed.length === 1 || leaders < indexed.length || state.events.length > 0 || topScore !== 0;
  byId('rankList').innerHTML = indexed.map((item, index) => {
    const rank = index > 0 && indexed[index - 1].team.score === item.team.score ? indexed.findIndex(other => other.team.score === item.team.score) + 1 : index + 1;
    const current = item.team.id === state.currentTeamId;
    const leader = showLeader && item.team.score === topScore;
    return '<div class="rank-row' + (current ? ' active' : '') + (leader ? ' leader' : '') + '" data-team-id="' +
      escapeHtml(item.team.id) + '" data-score="' + item.team.score + '"><span class="rank-number">' + rank +
      '</span><span class="rank-name"><span class="rank-team-name">' + escapeHtml(item.team.name) + '</span>' +
      (leader ? '<span class="rank-leader-badge"><span aria-hidden="true">✦</span> ' + (leaders > 1 ? '공동 선두' : '선두') + '</span>' : '') +
      (current ? '<span class="rank-current">차례</span>' : '') + '</span><span class="rank-score">' +
      scoreText(item.team.score) + '<small>PTS</small></span></div>';
  }).join('');
  byId('teamCount').textContent = state.teams.length + ' TEAMS';
  const current = getTeam(state.currentTeamId) || state.teams[0];
  byId('currentTeamLabel').textContent = current.name;
  byId('currentTeamSelect').innerHTML = state.teams.map(team => '<option value="' + escapeHtml(team.id) + '"' +
    (team.id === current.id ? ' selected' : '') + '>' + escapeHtml(team.name) + '</option>').join('');
  byId('undoButton').disabled = state.events.length === 0;
  const soundOn = state.soundEnabled !== false;
  const soundButton = byId('soundButton');
  soundButton.setAttribute('aria-pressed', String(soundOn));
  soundButton.setAttribute('aria-label', soundOn ? '효과음 끄기' : '효과음 켜기');
  soundButton.innerHTML = '<svg><use href="#i-volume' + (soundOn ? '' : '-off') + '"></use></svg><span>효과음 ' + (soundOn ? '켜짐' : '꺼짐') + '</span>';
  if (rankingChanged(before)) animateRanking(before);
}
function render() {
  renderBoard();
  renderRanking();
  if (questionDialog.open && selectedQuestionId) renderQuestion();
  if (historyDialog.open) renderHistory();
}

function renderQuestion() {
  const found = findQuestion(selectedQuestionId);
  if (!found) { questionDialog.close(); return; }
  const category = found.category;
  const question = found.question;
  const eligible = state.teams.some(team => !hasAttempted(question, team.id));
  const currentEligible = eligible && !hasAttempted(question, state.currentTeamId);
  const attempts = question.attempts.length
    ? '<p class="attempt-list">도전 기록 · ' + question.attempts.map(attempt => escapeHtml(attempt.teamName) + ' ' + (attempt.correct ? '정답' : '오답')).join(' / ') + '</p>'
    : '';
  const scoring = question.solved
    ? '<div class="solved-banner"><svg><use href="#i-check"></use></svg><span>' + escapeHtml(question.solvedBy ? question.solvedBy.name : '팀') + '이(가) 사건을 해결했습니다.</span></div>' +
      '<button class="modal-secondary question-close" data-action="close-question" type="button">사건 보드로 돌아가기</button>'
    : '<div class="challenge-heading"><h3>어느 팀이 도전하나요?</h3><span>각 팀은 문제마다 한 번만 도전할 수 있어요</span></div>' +
      '<div class="team-choices">' + state.teams.map(team => {
        const attempted = hasAttempted(question, team.id);
        const selected = !attempted && team.id === state.currentTeamId;
        return '<button type="button" class="team-choice' + (selected ? ' selected' : '') +
          (attempted ? ' attempted' : '') + '" data-team="' + escapeHtml(team.id) + '" aria-pressed="' + selected +
          '"' + (attempted ? ' disabled aria-label="' + escapeHtml(team.name) + ' 도전 완료"' : '') + '><span>' +
          escapeHtml(team.name) + '</span>' + (attempted ? '<small>도전 완료</small>' : '') + '</button>';
      }).join('') + '</div>' +
      (eligible
        ? '<div class="score-actions"><button type="button" class="score-action wrong" data-score="wrong"' + (!currentEligible ? ' disabled' : '') +
          '>오답 <span>−' + question.points + '점</span></button><button type="button" class="score-action correct" data-score="correct"' +
          (!currentEligible ? ' disabled' : '') + '>정답 <span>+' + question.points +
          '점</span></button></div><p class="score-hint">오답이면 도전하지 않은 다음 팀에 기회가 넘어갑니다. 이미 도전한 팀은 이 문제에 다시 도전할 수 없어요.</p>'
        : '<div class="no-attempts">모든 팀이 이 문제에 도전했습니다. 다른 사건을 선택해 주세요.</div>' +
          '<button class="modal-secondary question-close" data-action="close-question" type="button">사건 보드로 돌아가기</button>') + attempts;
  byId('questionContent').innerHTML =
    '<div class="modal-topline"><div class="case-meta"><span>CASE FILE</span><span>' + escapeHtml(category.name) + '</span><span>' +
    question.points + ' POINTS</span></div><button class="icon-button" data-action="close-question" aria-label="문제 닫기" type="button"><svg><use href="#i-close"></use></svg></button></div>' +
    '<h2 class="question-heading" id="questionModalTitle">' + escapeHtml(question.title) + '</h2>' +
    '<div class="question-paper"><p class="question-paper-label">THE QUESTION</p><div class="question-text">' + escapeHtml(question.prompt) + '</div></div>' +
    '<button type="button" class="answer-toggle" data-action="toggle-answer" aria-expanded="' + answerOpen + '"><span>' +
    (answerOpen ? '정답 가리기' : '진행자 정답 확인') + '</span><svg><use href="#i-chevron"></use></svg></button>' +
    (answerOpen ? '<p class="answer-box">' + escapeHtml(question.answer) + '</p>' : '') +
    '<hr class="question-divider">' + scoring;
}

function scoreQuestion(correct) {
  if (Date.now() - lastScoredAt < 400) return;
  const found = findQuestion(selectedQuestionId);
  const team = getTeam(state.currentTeamId);
  if (!found || found.question.solved || !team) return;
  const question = found.question;
  if (hasAttempted(question, team.id)) { showToast('이미 이 문제에 도전한 팀입니다.'); return; }
  const delta = correct ? question.points : -question.points;
  if (Math.abs(team.score + delta) > 10000000) { showToast('점수의 허용 범위를 초과했습니다.'); return; }
  lastScoredAt = Date.now();
  const event = { id: id(), teamId: team.id, teamName: team.name, questionId: question.id, title: question.title,
    categoryName: found.category.name, prevTeamId: state.currentTeamId, correct, delta, time: Date.now() };
  team.score += delta;
  question.attempts.push({ eventId: event.id, teamId: team.id, teamName: team.name, correct, delta });
  if (correct) { question.solved = true; question.solvedBy = { id: team.id, name: team.name }; }
  state.events.push(event);
  const teamIndex = state.teams.findIndex(item => item.id === team.id);
  const next = !correct ? nextEligibleTeam(question, team.id, false) : null;
  state.currentTeamId = next ? next.id : state.teams[(teamIndex + 1) % state.teams.length].id;
  saveState();
  render();
  playScoreSound(correct);
  showScoreEffect(correct, team.name, question.points);
  showToast(team.name + (correct ? ' 정답! ' : ' 오답. ') + (correct ? '+' : '−') + question.points + '점');
}

function playScoreSound(correct) {
  if (state.soundEnabled === false) return;
  try {
    const AudioClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioClass) return;
    if (!audioContext) audioContext = new AudioClass();
    if (audioContext.state === 'suspended') audioContext.resume().catch(() => {});
    const start = audioContext.currentTime;
    const tone = (frequency, delay, duration, volume, type) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start + delay);
      gain.gain.setValueAtTime(0.0001, start + delay);
      gain.gain.exponentialRampToValueAtTime(volume, start + delay + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + delay + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start(start + delay);
      oscillator.stop(start + delay + duration + 0.01);
    };
    if (correct) {
      [392, 493.88, 587.33, 783.99].forEach((frequency, index) => tone(frequency, index * 0.105, 0.62, 0.045, 'triangle'));
      tone(196, 0, 0.45, 0.035, 'sine');
    } else {
      tone(196, 0, 0.22, 0.045, 'triangle');
      tone(146.83, 0.15, 0.32, 0.035, 'triangle');
    }
  } catch (error) { console.warn('효과음을 재생하지 못했습니다.', error); }
}

function showScoreEffect(correct, teamName, points) {
  const previous = questionDialog.querySelector('.score-effect');
  if (previous) previous.remove();
  const effect = document.createElement('div');
  effect.className = 'score-effect ' + (correct ? 'effect-correct' : 'effect-wrong');
  effect.setAttribute('aria-hidden', 'true');
  const sparks = correct ? '<div class="effect-sparks">' + Array.from({ length: 20 }, (_, index) => {
    const angle = index / 20 * Math.PI * 2;
    const distance = index % 2 ? 190 : 265;
    return '<i style="--dx:' + Math.round(Math.cos(angle) * distance) + 'px;--dy:' + Math.round(Math.sin(angle) * distance) +
      'px;--delay:' + (index % 5 * 0.035).toFixed(3) + 's"></i>';
  }).join('') + '</div>' : '';
  effect.innerHTML = '<div class="effect-flash"></div>' + (correct ? '<div class="effect-rays"></div>' : '') + sparks +
    '<div class="effect-stamp"><span class="effect-caption">' + (correct ? 'CASE CLOSED' : 'CASE CONTINUES') +
    '</span><strong>' + (correct ? '사건 해결!' : '아쉬운 오답') + '</strong><span class="effect-score">' +
    escapeHtml(teamName) + ' &nbsp; ' + (correct ? '+' : '−') + points + '점</span></div>';
  questionDialog.appendChild(effect);
  setTimeout(() => effect.remove(), correct ? 2700 : 1150);
}

function undoLastScore() {
  const event = state.events[state.events.length - 1];
  if (!event) return;
  const team = getTeam(event.teamId);
  if (team && Math.abs(team.score - event.delta) > 10000000) {
    showToast('점수를 조정한 뒤 다시 되돌려 주세요.');
    return;
  }
  state.events.pop();
  if (team) team.score -= event.delta;
  const found = findQuestion(event.questionId);
  if (found) {
    found.question.attempts = found.question.attempts.filter(attempt => attempt.eventId !== event.id);
    if (event.correct) { found.question.solved = false; found.question.solvedBy = null; }
  }
  state.currentTeamId = getTeam(event.prevTeamId) ? event.prevTeamId : state.teams[0].id;
  saveState();
  render();
  showToast('최근 점수 기록을 되돌렸습니다.');
}

function renderHistory() {
  const content = byId('historyContent');
  if (!state.events.length) { content.innerHTML = '<p class="empty-history">아직 기록된 도전이 없습니다.</p>'; return; }
  content.innerHTML = '<ol class="history-list">' + state.events.slice().reverse().slice(0, 50).map(event => {
    const date = new Date(event.time).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
    return '<li class="history-item"><div><strong>' + escapeHtml(event.teamName) + ' · ' + (event.correct ? '정답' : '오답') +
      '</strong><small>' + escapeHtml(event.categoryName) + ' / ' + escapeHtml(event.title) + ' · ' + escapeHtml(date) +
      '</small></div><span class="history-delta' + (event.delta < 0 ? ' negative' : '') + '">' +
      (event.delta > 0 ? '+' : '−') + Math.abs(event.delta) + '</span></li>';
  }).join('') + '</ol>';
}

function captureTeamDraft() {
  const rows = byId('settingsContent').querySelectorAll('.team-editor-row');
  if (!rows.length) return;
  teamDraft = Array.from(rows).map(row => ({
    id: row.dataset.id,
    name: row.querySelector('.team-name-input').value,
    score: row.querySelector('.team-score-input').value
  }));
}
function captureCategoryDraft() {
  const categories = byId('settingsContent').querySelectorAll('.editor-category');
  if (!categories.length) return;
  categories.forEach(element => {
    const category = categoryDraft.find(item => item.id === element.dataset.id);
    if (!category) return;
    category.name = element.querySelector('.category-name-input').value;
    element.querySelectorAll('.editor-question').forEach(questionElement => {
      const question = category.questions.find(item => item.id === questionElement.dataset.id);
      if (!question) return;
      question.title = questionElement.querySelector('.question-title-input').value;
      question.prompt = questionElement.querySelector('.question-prompt-input').value;
      question.answer = questionElement.querySelector('.question-answer-input').value;
    });
  });
}
function captureDraft() {
  if (settingsTab === 'teams') captureTeamDraft();
  if (settingsTab === 'questions') captureCategoryDraft();
}

function renderTeamsEditor() {
  return '<p class="setting-description">팀 이름과 점수를 직접 수정할 수 있습니다. 팀은 최대 20개까지 추가할 수 있어요. 팀 삭제는 저장할 때 적용됩니다.</p>' +
    '<div class="team-editor-head"><span>팀 이름</span><span>현재 점수</span><span></span></div>' +
    teamDraft.map((team, index) => '<div class="team-editor-row" data-id="' + escapeHtml(team.id) +
      '"><input class="field team-name-input" aria-label="' + (index + 1) + '번째 팀 이름" maxlength="24" value="' + escapeHtml(team.name) +
      '"><input class="field team-score-input" aria-label="' + (index + 1) + '번째 팀 점수" inputmode="numeric" type="number" min="-10000000" max="10000000" step="1" value="' +
      escapeHtml(team.score) + '"><button type="button" class="remove-team" data-remove-team="' + index + '" aria-label="' +
      escapeHtml(team.name || (index + 1) + '번째 팀') + ' 삭제">×</button></div>').join('') +
    '<div class="settings-actions"><button class="modal-secondary push-left" type="button" data-setting-action="add-team">+ 팀 추가</button>' +
    '<button class="modal-primary" type="button" data-setting-action="save-teams">팀 설정 저장</button></div>';
}
function renderQuestionsEditor() {
  return '<p class="setting-description">기본 문제는 예시입니다. 사건 이름, 문제와 정답을 행사에 맞게 바꿔 주세요. 점수는 각 유형마다 10 · 20 · 40 · 50점으로 고정됩니다.</p>' +
    categoryDraft.map(category => '<details class="editor-category" data-id="' + escapeHtml(category.id) + '"><summary>' +
      escapeHtml(category.name) + '</summary><div class="category-fields"><label class="editor-label">유형 이름</label><input class="field category-name-input" maxlength="30" aria-label="' +
      escapeHtml(category.name) + ' 유형 이름" value="' + escapeHtml(category.name) + '">' +
      category.questions.map(question => '<details class="editor-question" data-id="' + escapeHtml(question.id) + '"><summary>' +
        question.points + '점 · ' + escapeHtml(question.title) + '</summary><div class="editor-question-body">' +
        '<label class="editor-label">사건 이름</label><input class="field question-title-input" maxlength="80" aria-label="' + question.points +
        '점 사건 이름" value="' + escapeHtml(question.title) + '"><label class="editor-label">문제 또는 미션</label><textarea class="textarea question-prompt-input" maxlength="2000" aria-label="' +
        question.points + '점 문제">' + escapeHtml(question.prompt) + '</textarea><label class="editor-label">진행자 정답 또는 성공 기준</label><textarea class="textarea question-answer-input" maxlength="2000" aria-label="' +
        question.points + '점 정답">' + escapeHtml(question.answer) + '</textarea></div></details>').join('') +
    '</div></details>').join('') +
    '<div class="settings-actions"><button class="modal-primary" type="button" data-setting-action="save-questions">문제 설정 저장</button></div>';
}
function renderDataEditor() {
  return '<p class="setting-description">기록은 현재 브라우저에 저장됩니다. 행사 전 백업 파일을 내려받아 두면 다른 기기에서 불러올 수 있습니다.</p>' +
    '<div class="settings-section"><h3>게임 기록 백업</h3><p>팀, 점수, 문제와 진행 상태를 JSON 파일로 저장하거나 복원합니다. 불러오면 현재 기록을 덮어씁니다.</p>' +
    '<button class="modal-secondary" type="button" data-setting-action="export">백업 파일 저장</button> ' +
    '<button class="modal-secondary" type="button" data-setting-action="import">백업 파일 불러오기</button>' +
    '<input type="file" id="importInput" accept=".json,application/json" hidden></div>' +
    '<div class="settings-section"><h3>새 게임 시작</h3><p>모든 팀의 점수와 도전 기록을 지우고, 해결한 사건을 다시 엽니다. 팀 이름과 문제 내용은 유지됩니다.</p>' +
    '<button class="modal-secondary danger-button" type="button" data-setting-action="reset">점수와 진행 기록 초기화</button></div>';
}
function renderSettings() {
  document.querySelectorAll('.settings-tabs [role="tab"]').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.tab === settingsTab)));
  byId('settingsContent').innerHTML = settingsTab === 'teams' ? renderTeamsEditor() :
    settingsTab === 'questions' ? renderQuestionsEditor() : renderDataEditor();
}
function openSettings() {
  rememberRanking();
  teamDraft = clone(state.teams);
  categoryDraft = clone(state.categories);
  settingsTab = 'teams';
  renderSettings();
  settingsDialog.showModal();
}
function saveTeams() {
  captureTeamDraft();
  const names = new Set();
  const teams = [];
  for (const item of teamDraft) {
    const name = item.name.trim();
    const rawScore = String(item.score).trim();
    const score = Number(rawScore);
    if (!name || name.length > 24 || !/^-?\d+$/.test(rawScore) || !Number.isSafeInteger(score) || Math.abs(score) > 10000000) {
      showToast('팀 이름과 점수를 확인해 주세요.');
      return;
    }
    if (names.has(name.toLocaleLowerCase())) { showToast('팀 이름은 서로 다르게 입력해 주세요.'); return; }
    names.add(name.toLocaleLowerCase());
    teams.push({ id: item.id, name, score });
  }
  const removed = state.teams.filter(team => !teams.some(item => item.id === team.id));
  if (removed.length && !window.confirm('삭제한 팀의 점수가 사라집니다. 기존 도전 기록은 남습니다. 저장할까요?')) return;
  state.teams = teams;
  if (!getTeam(state.currentTeamId)) state.currentTeamId = teams[0].id;
  teamDraft = clone(state.teams);
  saveState();
  render();
  renderSettings();
  showToast('팀 설정을 저장했습니다.');
}
function saveQuestions() {
  captureCategoryDraft();
  for (const category of categoryDraft) {
    category.name = category.name.trim();
    if (!category.name) { showToast('모든 유형의 이름을 입력해 주세요.'); return; }
    for (const question of category.questions) {
      question.title = question.title.trim();
      question.prompt = question.prompt.trim();
      question.answer = question.answer.trim();
      if (!question.title || !question.prompt || !question.answer) { showToast('모든 사건의 이름, 문제와 정답을 입력해 주세요.'); return; }
    }
  }
  for (const draftCategory of categoryDraft) {
    const category = state.categories.find(item => item.id === draftCategory.id);
    category.name = draftCategory.name;
    for (const draftQuestion of draftCategory.questions) {
      const question = category.questions.find(item => item.id === draftQuestion.id);
      question.title = draftQuestion.title;
      question.prompt = draftQuestion.prompt;
      question.answer = draftQuestion.answer;
    }
  }
  categoryDraft = clone(state.categories);
  saveState();
  render();
  renderSettings();
  showToast('문제 설정을 저장했습니다.');
}
function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const date = new Date();
  const stamp = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  link.href = url;
  link.download = 'sherlock-backup-' + stamp + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('백업 파일을 저장했습니다.');
}
async function importBackup(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('백업 파일이 너무 큽니다.'); return; }
  try {
    const imported = JSON.parse(await file.text());
    if (!isValidState(imported)) { showToast('올바른 사건 기록부 백업 파일이 아닙니다.'); return; }
    if (!window.confirm('현재 게임 기록을 백업 파일의 내용으로 바꾸시겠습니까?')) return;
    state = imported;
    teamDraft = clone(state.teams);
    categoryDraft = clone(state.categories);
    saveState();
    render();
    showToast('백업을 불러왔습니다.');
  } catch (error) { showToast('백업 파일을 읽지 못했습니다.'); }
}
function resetGame() {
  if (!window.confirm('모든 팀의 점수와 도전 기록을 초기화할까요? 팀 이름과 문제 내용은 유지됩니다.')) return;
  state.teams.forEach(team => { team.score = 0; });
  state.categories.forEach(category => category.questions.forEach(question => {
    question.solved = false; question.solvedBy = null; question.attempts = [];
  }));
  state.currentTeamId = state.teams[0].id;
  state.events = [];
  teamDraft = clone(state.teams);
  categoryDraft = clone(state.categories);
  saveState();
  render();
  showToast('새 게임을 시작합니다.');
}

byId('boardGrid').addEventListener('click', event => {
  const button = event.target.closest('[data-question]');
  if (!button || button.disabled) return;
  rememberRanking();
  selectedQuestionId = button.dataset.question;
  const found = findQuestion(selectedQuestionId);
  const next = found ? nextEligibleTeam(found.question, state.currentTeamId, true) : null;
  if (next && next.id !== state.currentTeamId) {
    state.currentTeamId = next.id;
    saveState();
    renderRanking();
  }
  answerOpen = false;
  renderQuestion();
  questionDialog.showModal();
});
byId('currentTeamSelect').addEventListener('change', event => {
  if (!getTeam(event.target.value)) return;
  state.currentTeamId = event.target.value;
  saveState();
  render();
});
byId('questionContent').addEventListener('click', event => {
  const action = event.target.closest('[data-action]');
  const teamButton = event.target.closest('[data-team]');
  const scoreButton = event.target.closest('[data-score]');
  if (action && action.dataset.action === 'close-question') questionDialog.close();
  if (action && action.dataset.action === 'toggle-answer') { answerOpen = !answerOpen; renderQuestion(); }
  if (teamButton && !teamButton.disabled && getTeam(teamButton.dataset.team)) {
    state.currentTeamId = teamButton.dataset.team;
    saveState();
    renderRanking();
    renderQuestion();
  }
  if (scoreButton) scoreQuestion(scoreButton.dataset.score === 'correct');
});
byId('settingsButton').addEventListener('click', openSettings);
questionDialog.addEventListener('close', revealRankingChanges);
settingsDialog.addEventListener('close', revealRankingChanges);
byId('soundButton').addEventListener('click', () => {
  state.soundEnabled = state.soundEnabled === false;
  saveState();
  renderRanking();
  showToast(state.soundEnabled ? '효과음을 켰습니다.' : '효과음을 껐습니다.');
});
byId('undoButton').addEventListener('click', undoLastScore);
byId('historyButton').addEventListener('click', () => { renderHistory(); historyDialog.showModal(); });
document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', () => byId(button.dataset.close).close()));
document.querySelector('.settings-tabs').addEventListener('click', event => {
  const button = event.target.closest('[data-tab]');
  if (!button || button.dataset.tab === settingsTab) return;
  captureDraft();
  settingsTab = button.dataset.tab;
  renderSettings();
});
byId('settingsContent').addEventListener('click', event => {
  const removeButton = event.target.closest('[data-remove-team]');
  if (removeButton) {
    captureTeamDraft();
    if (teamDraft.length === 1) { showToast('팀은 한 개 이상 필요합니다.'); return; }
    teamDraft.splice(Number(removeButton.dataset.removeTeam), 1);
    renderSettings();
    return;
  }
  const button = event.target.closest('[data-setting-action]');
  if (!button) return;
  const action = button.dataset.settingAction;
  if (action === 'add-team') {
    captureTeamDraft();
    if (teamDraft.length >= 20) { showToast('팀은 최대 20개까지 추가할 수 있습니다.'); return; }
    let number = teamDraft.length + 1;
    while (teamDraft.some(team => team.name.trim() === number + '팀')) number++;
    teamDraft.push({ id: id(), name: number + '팀', score: 0 });
    renderSettings();
  }
  if (action === 'save-teams') saveTeams();
  if (action === 'save-questions') saveQuestions();
  if (action === 'export') exportBackup();
  if (action === 'import') byId('importInput').click();
  if (action === 'reset') resetGame();
});
byId('settingsContent').addEventListener('change', event => {
  if (event.target.id === 'importInput') { importBackup(event.target.files[0]); event.target.value = ''; }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || !event.newValue) return;
  try {
    const updated = JSON.parse(event.newValue);
    if (isValidState(updated)) { state = updated; render(); }
  } catch (error) { console.warn('다른 탭의 기록을 읽지 못했습니다.', error); }
});

render();
