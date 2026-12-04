'use strict';

const LEGACY_STORAGE_KEY = 'sherlock-case-board-v1';
const STORAGE_KEY = 'sherlock-case-board-v2';
const DEFAULT_IMAGE_ID = 'visual-1';
const DEFAULT_IMAGE_PATH = 'assets/images/visual-clue-01-v2.png';
const BUNDLED_CLUE_VERSION = 7;
const FIELD_MISSIONS = ['청개구리 가위바위보 (왕복 전원통과)', '네글자 이어말하기', '거꾸로 말하기 (편도)', '텔레파시 게임'];
const SPECIAL_QUESTIONS = [
  { title: '팀 도전', points: 70, prompt: '딸기당근수박참외메론게임\n\n왕복으로 진행되며 한 명씩 통과될 때마다 +10점' },
  { title: '팀장 도전', points: 50, prompt: '양자택일 (팀장도전)\n\n1. 럭키드로우에 본인 숫자 +4장 (나 혼자만~~ 상품 뽑힐 확률 증가!!!!)\n\n2. 우리팀 점수 +40점 (우린 하나야 !!)' },
  { title: '이감 퀴즈', points: 50, prompt: '옛날에 운영하던 이감 유튜브명은 무엇일까요?' },
  { title: '노래 한 소절', points: 150, prompt: '자신있는 노래 불러주세요!!!' }
];
const LYRIC_PROMPT = '가사를 보고 빈칸에 들어갈 말을 맞혀 보세요.\n\n언젠가 또 그날이 온대도 / 우린 서둘러 뒤돌지 말아요\n마주보던 그대로 뒷걸음치면서 / 서로의 ____을 보아요';
const REVERSED_AUDIO_PROMPT = '역재생 음원을 듣고 원래 노래 맞히기';
const FRENCH_AUDIO_PROMPT = '프랑스어 발음으로 읽은 한국어 가사를 듣고 노래의 제목을 맞혀 보세요.';
const BUNDLED_AUDIO = { 'audio-2': 'assets/audio/reversed-50.mp3', 'audio-4': 'assets/audio/french-100.mp3' };
const MAX_AUDIO_BYTES = 25 * 1024 * 1024;
const MAX_BACKUP_BYTES = 150 * 1024 * 1024;
const POINTS = [20, 30, 50, 100];
const audioRecords = new Map();
let audioLibraryStatus = 'loading';
const DEFAULT_CATEGORIES = [
  { id: 'audio', name: '청각 단서', english: 'SOUND EVIDENCE', icon: 'ear' },
  { id: 'visual', name: '시각 단서', english: 'VISUAL EVIDENCE', icon: 'eye' },
  { id: 'field', name: '현장 검증', english: 'FIELD WORK', icon: 'notebook' },
  { id: 'mystery', name: '??', english: 'CLASSIFIED', icon: 'search' }
];

function makeInitialState() {
  return {
    version: 2,
    bundledClueVersion: BUNDLED_CLUE_VERSION,
    soundEnabled: true,
    teams: Array.from({ length: 8 }, (_, index) => ({ id: 'team-' + (index + 1), name: (index + 1) + '팀', score: 0 })),
    currentTeamId: 'team-1',
    categories: DEFAULT_CATEGORIES.map((category, categoryIndex) => ({
      id: category.id, name: category.name, english: category.english, icon: category.icon,
      questions: POINTS.map((points, index) => ({
        id: category.id + '-' + (index + 1), points: category.id === 'mystery' ? SPECIAL_QUESTIONS[index].points : points,
        title: category.id === 'mystery' ? SPECIAL_QUESTIONS[index].title : category.id === 'audio' && index === 1 ? REVERSED_AUDIO_PROMPT : '',
        prompt: category.id === 'audio' && index === 0 ? LYRIC_PROMPT :
          category.id === 'audio' && index === 1 ? REVERSED_AUDIO_PROMPT :
          category.id === 'audio' && index === 3 ? FRENCH_AUDIO_PROMPT :
          category.id === 'field' ? FIELD_MISSIONS[index] : category.id === 'mystery' ? SPECIAL_QUESTIONS[index].prompt : '',
        answer: '',
        solved: false, solvedBy: null, attempts: []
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
function isPointValue(value) { return Number.isSafeInteger(value) && value > 0 && value <= 1000000; }
function isHalfPointValue(value) { return typeof value === 'number' && Number.isSafeInteger(value * 2); }
function questionPromptMarkup(question) {
  const instruction = '가사를 보고 빈칸에 들어갈 말을 맞혀 보세요.';
  if (question.id === 'audio-1' && question.prompt.startsWith(instruction + '\n')) {
    const lyrics = question.prompt.slice(instruction.length).replace(/^\n+/, '');
    return '<div class="question-instruction">' + escapeHtml(instruction) + '</div><div class="question-text">' + escapeHtml(lyrics) + '</div>';
  }
  return '<div class="question-text">' + escapeHtml(question.prompt) + '</div>';
}
function questionAudio(question) {
  if (question.audio && question.audio.kind === 'local') {
    const record = audioRecords.get(question.id);
    return record && record.revision === question.audio.revision && record.blob instanceof Blob
      ? { kind: 'local', record } : null;
  }
  return BUNDLED_AUDIO[question.id] ? { kind: 'bundled', path: BUNDLED_AUDIO[question.id] } : null;
}
function questionImage(question) {
  if (question.id === 'visual-4') return { path: 'assets/images/visual-clue-100.png', alt: '교실에서 학생들이 여러 활동을 하는 그림' };
  if (question.id === 'audio-3') return { path: 'assets/images/audio-clue-50.png', alt: '카페에 들어오는 여성과 놀란 사람들의 모습' };
  return question.id === DEFAULT_IMAGE_ID ? { path: DEFAULT_IMAGE_PATH, alt: '여러 인물의 얼굴이 겹쳐진 시각 단서 이미지' } : null;
}
function hasReadyQuestion(question) {
  return isPointValue(question.points) && (question.prompt.trim().length > 0 || Boolean(questionAudio(question)) || Boolean(questionImage(question)));
}
function applyBundledClueUpdate(data) {
  if (Number.isSafeInteger(data.bundledClueVersion) && data.bundledClueVersion >= BUNDLED_CLUE_VERSION) return false;
  const questions = data.categories.flatMap(category => category.questions);
  const audio = questions.find(question => question.id === 'audio-1');
  const visual = questions.find(question => question.id === DEFAULT_IMAGE_ID);
  if (!Number.isSafeInteger(data.bundledClueVersion) || data.bundledClueVersion < 1) {
    if (visual) visual.answer = '구교환';
  }
  if (!Number.isSafeInteger(data.bundledClueVersion) || data.bundledClueVersion < 2) {
    if (audio) {
      if (!audio.prompt.trim()) audio.prompt = LYRIC_PROMPT;
      if (audio.answer === '우주를 줄게') audio.answer = '';
    }
  }
  if (!Number.isSafeInteger(data.bundledClueVersion) || data.bundledClueVersion < 3) {
    const audio100 = questions.find(question => question.id === 'audio-4');
    if (audio100 && !audio100.prompt.trim()) audio100.prompt = FRENCH_AUDIO_PROMPT;
  }
  if (!Number.isSafeInteger(data.bundledClueVersion) || data.bundledClueVersion < 4) {
    const audio30 = questions.find(question => question.id === 'audio-2');
    const audio50 = questions.find(question => question.id === 'audio-3');
    if (audio30) {
      if (!audio30.title.trim()) audio30.title = REVERSED_AUDIO_PROMPT;
      if (!audio30.prompt.trim()) audio30.prompt = REVERSED_AUDIO_PROMPT;
    }
    if (audio50 && audio50.prompt.trim() === '역재생 음악을 듣고 원래 노래의 제목을 맞혀 보세요.') audio50.prompt = '';
  }
  if (!Number.isSafeInteger(data.bundledClueVersion) || data.bundledClueVersion < 5) {
    const field = data.categories.find(category => category.id === 'field');
    if (field) field.questions.forEach((question, index) => { question.prompt = FIELD_MISSIONS[index]; });
  }
  const mystery = data.categories.find(category => category.id === 'mystery');
  if (mystery) mystery.questions.forEach((question, index) => {
    question.title = SPECIAL_QUESTIONS[index].title;
    question.prompt = SPECIAL_QUESTIONS[index].prompt;
    if (!question.attempts.length) question.points = SPECIAL_QUESTIONS[index].points;
  });
  if (visual && visual.answer.trim() === '구교환') visual.answer = '';
  data.bundledClueVersion = BUNDLED_CLUE_VERSION;
  return true;
}

function isValidTeams(data) {
  if (!data || !Array.isArray(data.teams) || data.teams.length < 1 || data.teams.length > 20) return false;
  const ids = new Set();
  return data.teams.every(team => team && isText(team.id, 100, true) && !ids.has(team.id) && ids.add(team.id) &&
    isText(team.name, 24, true) && isHalfPointValue(team.score) && Math.abs(team.score) <= 10000000) &&
    ids.has(data.currentTeamId);
}

function migrateLegacyState(legacy) {
  if (!legacy || legacy.version !== 1 || !isValidTeams(legacy)) return null;
  const migrated = makeInitialState();
  migrated.teams = clone(legacy.teams);
  migrated.currentTeamId = legacy.currentTeamId;
  migrated.soundEnabled = legacy.soundEnabled !== false;
  return migrated;
}

// Backups are validated before replacing the current game.
function isValidState(data) {
  if (!data || data.version !== 2 || !isValidTeams(data) ||
      !Array.isArray(data.categories) || data.categories.length !== 4 || !Array.isArray(data.events) || data.events.length > 5000) return false;
  const questionIds = new Set();
  const categoryIds = new Set();
  const icons = ['fingerprint', 'key', 'eye', 'star', 'detective', 'notebook', 'ear', 'search'];
  if (!data.categories.every((category, categoryIndex) => category && isText(category.id, 100, true) && !categoryIds.has(category.id) && categoryIds.add(category.id) &&
    isText(category.name, 30, true) && isText(category.english, 40, true) && icons.includes(category.icon) && Array.isArray(category.questions) &&
    category.questions.length === 4 && category.questions.every((question, index) => {
      const validPoints = question && (categoryIndex < 3 ? question.points === POINTS[index] : question.points === null || isPointValue(question.points));
      if (!question || !isText(question.id, 100, true) || questionIds.has(question.id) || !validPoints ||
        !isText(question.title, 80, false) || !isText(question.prompt, 2000, false) || !isText(question.answer, 2000, false) ||
        typeof question.solved !== 'boolean' || !Array.isArray(question.attempts) || question.attempts.length > 5000) return false;
      if (question.audio !== undefined && question.audio !== null &&
          (!question.audio || question.audio.kind !== 'local' || !isText(question.audio.name, 255, true) ||
           !isText(question.audio.revision, 100, true))) return false;
      questionIds.add(question.id);
      if (question.solvedBy !== null && (!question.solvedBy || !isText(question.solvedBy.id, 100, true) || !isText(question.solvedBy.name, 24, true))) return false;
      return question.attempts.every(attempt => attempt && isText(attempt.eventId, 100, true) && isText(attempt.teamId, 100, true) &&
        isText(attempt.teamName, 24, true) && typeof attempt.correct === 'boolean' && isHalfPointValue(attempt.delta));
    }))) return false;
  return data.events.every(event => event && isText(event.id, 100, true) && isText(event.teamId, 100, true) &&
    isText(event.teamName, 24, true) && isText(event.questionId, 100, true) && isText(event.title, 80, true) &&
    isText(event.categoryName, 30, true) && isText(event.prevTeamId, 100, true) && typeof event.correct === 'boolean' &&
    isHalfPointValue(event.delta) && Number.isFinite(event.time));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidState(parsed)) {
        if (applyBundledClueUpdate(parsed)) {
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed)); } catch (error) { console.warn('문제 정보 저장 실패', error); }
        }
        return parsed;
      }
    }
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      const migrated = migrateLegacyState(JSON.parse(legacyRaw));
      if (migrated) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated)); } catch (error) { console.warn('새 보드 저장 실패', error); }
        return migrated;
      }
    }
  } catch (error) { console.warn('저장된 기록을 불러오지 못했습니다.', error); }
  return makeInitialState();
}
let state = loadState();
let selectedQuestionId = null;
let visualTimerDeadline = 0;
let visualTimerRemaining = 30;
let visualTimerInterval = null;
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
const clueAudio = byId('clueAudio');
let activeAudioKey = null;
let activeAudioUrl = null;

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
function pointLabel(question) { return question.points === null ? '??' : String(question.points); }
function boardPointLabel(question) {
  if (question.id === 'mystery-1') return '0 ~ 70';
  if (question.id === 'mystery-2') return '?';
  return pointLabel(question);
}
function questionTitle(category, question) {
  return question.title.trim() || '문제 ' + (category.questions.findIndex(item => item.id === question.id) + 1);
}

function renderBoard() {
  const board = byId('boardGrid');
  board.innerHTML = state.categories.map((category, categoryIndex) => {
    const tiles = category.questions.map((question, questionIndex) => {
      const exhausted = !question.solved && state.teams.every(team => hasAttempted(question, team.id));
      const points = boardPointLabel(question);
      const isSpecial = category.id === 'mystery';
      const statusPrefix = '';
      const pointsContent = isSpecial ? '<span class="special-name">' + escapeHtml(questionTitle(category, question)) +
        (question.id === 'mystery-4' ? ' <svg class="special-mic" aria-label="마이크"><use href="#i-mic"></use></svg>' : '') +
        '</span><span class="special-points">' + escapeHtml(points) + '</span>' : points;
      const label = escapeHtml(category.name + ' ' + questionTitle(category, question) + ' ' +
        (question.points === null ? '배점 미정 ' : points + '점 ') + (question.solved ? '해결 완료' : exhausted ? '모든 팀 도전 완료, 문제 보기' : '문제 열기'));
      const inside = question.solved
        ? '<svg><use href="#i-check"></use></svg><span class="points">' + statusPrefix + '해결 완료</span><span class="pts">' + points + ' POINTS</span>'
        : exhausted ? '<span class="tile-content"><span class="points">' + statusPrefix + '도전 종료</span><span class="pts">' + points + ' POINTS</span></span>'
        : '<span class="tile-content' + (isSpecial ? ' special-tile-content' : '') + '"><span class="points">' + pointsContent + '</span><span class="pts">POINTS</span></span>';
      return '<div class="tile-wrap" data-magnetic><button type="button" class="case-tile' + (question.solved ? ' solved' : exhausted ? ' exhausted' : '') +
        '" data-question="' + escapeHtml(question.id) + '" aria-label="' + label + '"' + (question.solved ? ' disabled' : '') + '>' + inside + '</button></div>';
    }).join('');
    return '<div class="category" data-category="' + (categoryIndex + 1) + '"><div class="category-heading"><svg><use href="#i-' + escapeHtml(category.icon) +
      '"></use></svg><strong>' + escapeHtml(category.name) + '</strong><small>' + escapeHtml(category.english) + '</small></div>' + tiles + '</div>';
  }).join('');
  const remaining = state.categories.reduce((sum, category) => sum + category.questions.filter(question =>
    !question.solved && hasReadyQuestion(question) && state.teams.some(team => !hasAttempted(question, team.id))).length, 0);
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

function clearClueAudio() {
  clueAudio.pause();
  clueAudio.removeAttribute('src');
  clueAudio.load();
  if (activeAudioUrl) URL.revokeObjectURL(activeAudioUrl);
  activeAudioUrl = null;
  activeAudioKey = null;
}

function configureClueAudio(question) {
  const info = questionAudio(question);
  const key = !info ? null : info.kind === 'bundled' ? 'bundled:' + question.id :
    'local:' + question.id + ':' + info.record.revision;
  if (key === activeAudioKey) return info;
  clearClueAudio();
  if (!info) return null;
  activeAudioKey = key;
  if (info.kind === 'local') {
    activeAudioUrl = URL.createObjectURL(info.record.blob);
    clueAudio.src = activeAudioUrl;
  } else {
    clueAudio.src = info.path;
  }
  clueAudio.load();
  return info;
}

function audioTime(value) {
  if (!Number.isFinite(value) || value < 0) return '--:--';
  const seconds = Math.floor(value);
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

function audioPlayerMarkup() {
  const heights = [11, 19, 13, 22, 15, 19, 10, 23, 14, 19, 11, 22, 15, 18, 10, 22, 13, 18, 11, 21];
  return '<div class="audio-player" id="audioPlayer"><button type="button" class="audio-play" data-action="toggle-audio" aria-label="음원 재생">' +
    '<svg><use href="#i-play"></use></svg></button><div class="audio-info"><div class="audio-topline"><strong>청각 단서 음원</strong>' +
    '<span class="audio-status" role="status"><span class="audio-status-dot"></span><span class="audio-status-text">재생 준비</span></span></div>' +
    '<div class="audio-wave" aria-hidden="true">' + heights.map((height, index) =>
      '<i style="--bar-height:' + height + 'px;--bar-delay:-' + (index % 6 * 0.13).toFixed(2) + 's"></i>').join('') + '</div>' +
    '<div class="audio-progress"><time class="audio-current">00:00</time><input class="audio-seek" type="range" min="0" max="1000" value="0" aria-label="음원 재생 위치">' +
    '<time class="audio-duration">--:--</time></div><p class="audio-error" hidden></p></div></div>';
}

function syncCluePlayer() {
  const player = byId('audioPlayer');
  if (!player) return;
  const button = player.querySelector('.audio-play');
  const playing = !clueAudio.paused && !clueAudio.ended;
  const failed = Boolean(clueAudio.error);
  const status = failed ? '재생 오류' : playing ? '재생 중' : clueAudio.ended ? '재생 완료' :
    clueAudio.currentTime > 0 ? '일시정지' : '재생 준비';
  player.classList.toggle('is-playing', playing);
  button.disabled = failed;
  button.setAttribute('aria-label', playing ? '음원 일시정지' : clueAudio.ended ? '음원 처음부터 다시 재생' : clueAudio.currentTime > 0 ? '음원 이어 듣기' : '음원 재생');
  button.innerHTML = '<svg><use href="#i-' + (playing ? 'pause' : 'play') + '"></use></svg>';
  player.querySelector('.audio-status-text').textContent = status;
  player.querySelector('.audio-current').textContent = audioTime(clueAudio.currentTime);
  player.querySelector('.audio-duration').textContent = audioTime(clueAudio.duration);
  const seek = player.querySelector('.audio-seek');
  const hasDuration = Number.isFinite(clueAudio.duration) && clueAudio.duration > 0;
  seek.disabled = !hasDuration || failed;
  seek.value = hasDuration ? String(Math.round(clueAudio.currentTime / clueAudio.duration * 1000)) : '0';
  const errorText = player.querySelector('.audio-error');
  errorText.hidden = !failed;
  errorText.textContent = failed ? '음원을 불러오지 못했습니다. 파일을 확인해 주세요.' : '';
  const found = selectedQuestionId && findQuestion(selectedQuestionId);
  if (failed && found && !found.question.prompt.trim() && !questionImage(found.question)) {
    byId('questionContent').querySelectorAll('.score-action').forEach(item => { item.disabled = true; });
    const hint = byId('questionContent').querySelector('.score-hint');
    if (hint) hint.textContent = '음원을 확인한 뒤 점수를 기록해 주세요.';
  }
}

async function toggleClueAudio() {
  if (!activeAudioKey) return;
  if (!clueAudio.paused && !clueAudio.ended) {
    clueAudio.pause();
    return;
  }
  try {
    if (clueAudio.ended) clueAudio.currentTime = 0;
    await clueAudio.play();
  } catch (error) {
    showToast('음원을 재생하지 못했습니다. 파일과 브라우저 설정을 확인해 주세요.');
    syncCluePlayer();
  }
}

function syncVisualTimer() {
  if (visualTimerDeadline) visualTimerRemaining = Math.max(0, Math.ceil((visualTimerDeadline - Date.now()) / 1000));
  if (visualTimerDeadline && visualTimerRemaining === 0) {
    visualTimerDeadline = 0;
    clearInterval(visualTimerInterval);
    visualTimerInterval = null;
  }
  const timer = byId('questionContent').querySelector('.visual-timer');
  if (!timer) return;
  timer.querySelector('.visual-timer-time').textContent = '00:' + String(visualTimerRemaining).padStart(2, '0');
  timer.querySelector('.visual-timer-status').textContent = visualTimerRemaining === 0 ? '시간 종료' : visualTimerDeadline ? '진행 중' : '준비';
  timer.querySelector('[data-action="start-visual-timer"]').disabled = Boolean(visualTimerDeadline);
}
function resetVisualTimer() {
  clearInterval(visualTimerInterval);
  visualTimerInterval = null;
  visualTimerDeadline = 0;
  visualTimerRemaining = 30;
  syncVisualTimer();
}
function startVisualTimer() {
  if (visualTimerDeadline) return;
  visualTimerRemaining = 30;
  visualTimerDeadline = Date.now() + 30000;
  syncVisualTimer();
  visualTimerInterval = setInterval(syncVisualTimer, 200);
}

function renderQuestion() {
  const found = findQuestion(selectedQuestionId);
  if (!found) { questionDialog.close(); return; }
  const previousScrollTop = questionDialog.open ? (byId('questionContent').querySelector('.question-body')?.scrollTop || 0) : 0;
  const category = found.category;
  const question = found.question;
  questionDialog.dataset.category = String(state.categories.findIndex(item => item.id === category.id) + 1);
  const points = pointLabel(question);
  const penalty = question.points === null ? '??' : scoreText(question.points / 2);
  const audioInfo = configureClueAudio(question);
  const imageInfo = questionImage(question);
  questionDialog.dataset.hasAudio = String(Boolean(audioInfo));
  questionDialog.dataset.textOnly = String((question.id === 'audio-1' || category.id === 'field') && Boolean(question.prompt.trim()) && !audioInfo && !imageInfo);
  const audioMissing = question.audio && question.audio.kind === 'local' && !audioInfo;
  const hasContent = Boolean(question.prompt.trim()) || Boolean(audioInfo) || Boolean(imageInfo);
  const ready = hasReadyQuestion(question);
  const missingHint = !hasContent && question.points === null
    ? '문제와 배점을 등록하면 점수를 기록할 수 있어요.'
    : !hasContent ? '문제 또는 음원을 등록하면 점수를 기록할 수 있어요.'
    : question.points === null ? '배점을 정하면 점수를 기록할 수 있어요.' : '';
  const eligible = state.teams.some(team => !hasAttempted(question, team.id));
  const currentEligible = eligible && !hasAttempted(question, state.currentTeamId);
  const scoringTeam = currentEligible ? getTeam(state.currentTeamId) : null;
  const attempts = question.attempts.length
    ? '<p class="attempt-list">도전 기록 · ' + question.attempts.map(attempt => escapeHtml(attempt.teamName) + ' ' + (attempt.correct ? '정답' : '오답')).join(' / ') + '</p>'
    : '';
  const teamSelection = '<div class="challenge-heading"><h3>어느 팀이 도전하나요?</h3><span>각 팀은 문제마다 한 번만 도전할 수 있어요</span></div>' +
      '<div class="team-choices">' + state.teams.map(team => {
        const attempted = hasAttempted(question, team.id);
        const selected = !attempted && team.id === state.currentTeamId;
        return '<button type="button" class="team-choice' + (selected ? ' selected' : '') +
          (attempted ? ' attempted' : '') + '" data-team="' + escapeHtml(team.id) + '" aria-pressed="' + selected +
          '"' + (attempted ? ' disabled aria-label="' + escapeHtml(team.name) + ' 도전 완료"' : '') + '><span>' +
          escapeHtml(team.name) + '</span>' + (attempted ? '<small>도전 완료</small>' : '') + '</button>';
      }).join('') + '</div>' ;
  const specialAward = question.id === 'mystery-1' || question.id === 'mystery-2';
  const awardOptions = question.id === 'mystery-1'
    ? Array.from({ length: 8 }, (_, index) => '<option value="' + (index * 10) + '">' + (index * 10) + '점 (' + index + '명 통과)</option>').join('')
    : '<option value="0">럭키드로우 +4장 · 0점</option><option value="40">우리 팀 +40점</option>';
  const scoringControls = !question.solved && eligible
    ? '<div class="score-actions">' + teamSelection + '<p class="score-target">채점 대상 · <strong>' + escapeHtml(scoringTeam ? scoringTeam.name : '팀을 선택해 주세요') + '</strong></p>' +
      (specialAward ? '<label class="special-award-label" for="specialAward">' + (question.id === 'mystery-1' ? '통과 인원에 따른 점수' : '팀장의 선택') + '</label>' +
      '<select class="field special-award-select" id="specialAward">' + awardOptions + '</select><button type="button" class="score-action correct special-award-submit" data-score="award"' +
      (!currentEligible || !ready ? ' disabled' : '') + '>선택한 결과 기록</button>' :
      '<button type="button" class="score-action wrong" data-score="wrong"' + (!currentEligible || !ready ? ' disabled' : '') +
      '>오답 <span>−' + penalty + '점</span></button><button type="button" class="score-action correct" data-score="correct"' +
      (!currentEligible || !ready ? ' disabled' : '') + '>정답 <span>+' + points + '점</span></button>') + '</div>'
    : '';
  const scoring = question.solved
    ? '<div class="solved-banner"><svg><use href="#i-check"></use></svg><span>' + escapeHtml(question.solvedBy ? question.solvedBy.name : '팀') + '이(가) 사건을 해결했습니다.</span></div>' +
      '<button class="modal-secondary question-close" data-action="close-question" type="button">사건 보드로 돌아가기</button>'
    : (eligible
        ? '<p class="score-hint">' + (specialAward ? '결과를 선택하고 기록해 주세요.' : missingHint || '오답이면 배점의 절반이 감점되고, 도전하지 않은 다음 팀에 기회가 넘어갑니다. 각 팀의 감점은 동일하며, 정답 배점은 유지됩니다.') + '</p>'
        : '<div class="no-attempts">모든 팀이 이 문제에 도전했습니다. 다른 사건을 선택해 주세요.</div>' +
          '<button class="modal-secondary question-close" data-action="close-question" type="button">사건 보드로 돌아가기</button>') + attempts;
  byId('questionContent').innerHTML =
    '<div class="question-body"><div class="question-toolbar"><h2 class="sr-only" id="questionModalTitle">' + escapeHtml(questionTitle(category, question)) + '</h2>' +
    '<button class="icon-button" data-action="close-question" aria-label="문제 닫기" type="button"><svg><use href="#i-close"></use></svg></button></div>' +
    (question.prompt.trim() ? '<div class="question-paper">' + questionPromptMarkup(question) + '</div>' :
      !audioInfo && !imageInfo ? '<div class="question-paper"><div class="question-text question-placeholder">아직 등록된 문제가 없습니다.<br>게임 설정에서 문제를 입력해 주세요.</div></div>' : '') +
    (imageInfo ? ((question.id === 'visual-4' || question.id === 'visual-3') ? '<div class="visual-timed-clue">' : '') + '<figure class="visual-clue"><button type="button" class="visual-clue-expand" data-action="expand-image" aria-label="문제 이미지 확대 보기"><img src="' + escapeHtml(imageInfo.path) + '" alt="' + escapeHtml(imageInfo.alt) + '"></button></figure>' + ((question.id === 'visual-4' || question.id === 'visual-3') ? '<section class="visual-timer" aria-label="30초 타이머"><p>남은 시간</p><strong class="visual-timer-time">00:30</strong><span class="visual-timer-status" role="status">준비</span><button type="button" class="modal-primary" data-action="start-visual-timer">시작</button><button type="button" class="modal-secondary" data-action="reset-visual-timer">초기화</button></section></div>' : '') : (question.id === 'visual-3' || question.id === 'visual-4') ? '<section class="visual-timer" aria-label="30초 타이머"><p>남은 시간</p><strong class="visual-timer-time">00:30</strong><span class="visual-timer-status" role="status">준비</span><button type="button" class="modal-primary" data-action="start-visual-timer">시작</button><button type="button" class="modal-secondary" data-action="reset-visual-timer">초기화</button></section>' : '') +
    (audioInfo ? audioPlayerMarkup() : audioMissing ? '<p class="audio-error">' +
      (audioLibraryStatus === 'loading' ? '저장된 음원을 불러오는 중입니다.' : '저장된 음원을 찾을 수 없습니다. 게임 설정에서 다시 등록해 주세요.') + '</p>' : '') +
    scoring + '</div>' + scoringControls;
  byId('questionContent').querySelector('.question-body').scrollTop = previousScrollTop;
  syncCluePlayer();
}

function scoreQuestion(correct, award) {
  if (Date.now() - lastScoredAt < 400) return;
  const found = findQuestion(selectedQuestionId);
  const team = getTeam(state.currentTeamId);
  if (!found || found.question.solved || !team) return;
  const question = found.question;
  if (!hasReadyQuestion(question) || (!question.prompt.trim() && !questionImage(question) && clueAudio.error)) { showToast('먼저 문제 또는 음원과 배점을 확인해 주세요.'); return; }
  if (hasAttempted(question, team.id)) { showToast('이미 이 문제에 도전한 팀입니다.'); return; }
  if (award !== undefined && !(question.id === 'mystery-1' && Number.isInteger(award) && award >= 0 && award <= 70 && award % 10 === 0) &&
      !(question.id === 'mystery-2' && (award === 0 || award === 40))) return;
  const delta = award !== undefined ? award : correct ? question.points : -(question.points / 2);
  if (Math.abs(team.score + delta) > 10000000) { showToast('점수의 허용 범위를 초과했습니다.'); return; }
  lastScoredAt = Date.now();
  const event = { id: id(), teamId: team.id, teamName: team.name, questionId: question.id, title: questionTitle(found.category, question),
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
  showScoreEffect(correct, team.name, Math.abs(delta));
  showToast(award !== undefined ? team.name + ' 결과 기록: +' + scoreText(delta) + '점' :
    team.name + (correct ? ' 정답! ' : ' 오답. ') + (correct ? '+' : '−') + scoreText(Math.abs(delta)) + '점');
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
    escapeHtml(teamName) + ' &nbsp; ' + (correct ? '+' : '−') + scoreText(points) + '점</span></div>';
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
      (event.delta > 0 ? '+' : '−') + scoreText(Math.abs(event.delta)) + '</span></li>';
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
      const pointsInput = questionElement.querySelector('.question-points-input');
      if (pointsInput) question.points = pointsInput.value.trim() === '' ? null : Number(pointsInput.value);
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
      '"><input class="field team-score-input" aria-label="' + (index + 1) + '번째 팀 점수" inputmode="decimal" type="number" min="-10000000" max="10000000" step="0.5" value="' +
      escapeHtml(team.score) + '"><button type="button" class="remove-team" data-remove-team="' + index + '" aria-label="' +
      escapeHtml(team.name || (index + 1) + '번째 팀') + ' 삭제">×</button></div>').join('') +
    '<div class="settings-actions"><button class="modal-secondary push-left" type="button" data-setting-action="add-team">+ 팀 추가</button>' +
    '<button class="modal-primary" type="button" data-setting-action="save-teams">팀 설정 저장</button></div>';
}
function audioEditorStatus(question) {
  if (question.audio && question.audio.kind === 'local') {
    if (questionAudio(question)) return '등록됨 · ' + question.audio.name;
    return audioLibraryStatus === 'loading' ? '저장된 음원을 불러오는 중입니다.' : '저장된 음원을 찾지 못했습니다. 다시 선택해 주세요.';
  }
  return BUNDLED_AUDIO[question.id] ? '기본 음원 등록됨' : '등록된 음원이 없습니다.';
}
function audioEditorMarkup(category, question, index) {
  const custom = question.audio && question.audio.kind === 'local';
  return '<div class="audio-upload-panel" data-audio-editor="' + escapeHtml(question.id) + '"><p class="editor-label">청각 문제 음원</p>' +
    '<div class="audio-file-status">' + escapeHtml(audioEditorStatus(question)) + '</div><div class="audio-upload-actions">' +
    '<label class="modal-secondary audio-file-picker"><input class="sr-only audio-file-input" type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac" ' +
    'data-audio-question="' + escapeHtml(question.id) + '" aria-label="' + escapeHtml(category.name) + ' 문제 ' + (index + 1) +
    ' 음원 파일">음원 선택</label><button type="button" class="modal-secondary audio-remove" data-audio-remove="' +
    escapeHtml(question.id) + '"' + (custom ? '' : ' hidden') + '>' +
    (BUNDLED_AUDIO[question.id] ? '기본 음원 복원' : '음원 삭제') + '</button></div>' +
    '<p class="audio-upload-note">음원은 25MB 이하로 선택해 주세요. 이 브라우저에 저장되며 게임 백업에도 포함됩니다.</p></div>';
}
function renderQuestionsEditor() {
  return '<p class="setting-description">준비된 문제부터 입력할 수 있어요. 청각 단서에는 음원 파일을 등록할 수 있습니다. 앞의 세 유형은 20 · 30 · 50 · 100점이며, 네 번째 유형은 문제별 배점을 나중에 정할 수 있습니다.</p>' +
    categoryDraft.map((category, categoryIndex) => '<details class="editor-category" data-id="' + escapeHtml(category.id) + '"><summary>' +
      escapeHtml(category.name) + '</summary><div class="category-fields"><label class="editor-label">유형 이름</label><input class="field category-name-input" maxlength="30" aria-label="' +
      escapeHtml(category.name) + ' 유형 이름" value="' + escapeHtml(category.name) + '">' +
      category.questions.map((question, index) => '<details class="editor-question" data-id="' + escapeHtml(question.id) + '"><summary>' +
        '문제 ' + (index + 1) + ' · ' + pointLabel(question) + '점' + (question.title.trim() ? ' · ' + escapeHtml(question.title) : '') +
        '</summary><div class="editor-question-body">' +
        (categoryIndex === 3 ? '<label class="editor-label">배점 (미정이면 비워두세요' + (question.attempts.length ? ' · 도전 기록이 있으면 변경할 수 없습니다' : '') +
          ')</label><input class="field question-points-input" type="number" min="1" max="1000000" step="1" inputmode="numeric" placeholder="??" aria-label="' +
          escapeHtml(category.name) + ' 문제 ' + (index + 1) + ' 배점" value="' + (question.points === null ? '' : question.points) + '"' +
          (question.attempts.length ? ' disabled' : '') + '>' : '') +
        '<label class="editor-label">사건 이름 (선택)</label><input class="field question-title-input" maxlength="80" aria-label="' + escapeHtml(category.name) +
        ' 문제 ' + (index + 1) + ' 사건 이름" placeholder="사건 이름" value="' + escapeHtml(question.title) +
        '"><label class="editor-label">문제 또는 미션</label><textarea class="textarea question-prompt-input" maxlength="2000" aria-label="' +
        escapeHtml(category.name) + ' 문제 ' + (index + 1) + ' 내용" placeholder="문제를 입력해 주세요">' + escapeHtml(question.prompt) +
        '</textarea>' + (category.id === 'audio' ? audioEditorMarkup(category, question, index) : '') +
        '<label class="editor-label">진행자 정답 또는 성공 기준 (선택)</label><textarea class="textarea question-answer-input" maxlength="2000" aria-label="' +
        escapeHtml(category.name) + ' 문제 ' + (index + 1) + ' 정답" placeholder="정답 또는 성공 기준">' + escapeHtml(question.answer) + '</textarea></div></details>').join('') +
    '</div></details>').join('') +
    '<div class="settings-actions"><button class="modal-primary" type="button" data-setting-action="save-questions">문제 설정 저장</button></div>';
}

function refreshAudioEditor(question) {
  const editor = Array.from(byId('settingsContent').querySelectorAll('[data-audio-editor]'))
    .find(element => element.dataset.audioEditor === question.id);
  if (!editor) return;
  editor.querySelector('.audio-file-status').textContent = audioEditorStatus(question);
  editor.querySelector('.audio-remove').hidden = !(question.audio && question.audio.kind === 'local');
}

function syncAudioDraft(question) {
  const draftCategory = categoryDraft.find(category => category.id === 'audio');
  const draftQuestion = draftCategory && draftCategory.questions.find(item => item.id === question.id);
  if (!draftQuestion) return;
  if (question.audio) draftQuestion.audio = clone(question.audio);
  else delete draftQuestion.audio;
}

async function saveQuestionAudio(questionId, file) {
  if (!file) return;
  const found = findQuestion(questionId);
  if (!found || found.category.id !== 'audio') return;
  if (!(file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name))) {
    showToast('MP3 등 오디오 파일을 선택해 주세요.');
    return;
  }
  if (file.size === 0 || file.size > MAX_AUDIO_BYTES) {
    showToast('음원 파일은 25MB 이하로 선택해 주세요.');
    return;
  }
  const name = (file.name || '음원 파일').slice(0, 255);
  const record = { questionId, revision: id(), name, blob: file };
  try {
    await AudioLibrary.write([record]);
    audioRecords.set(questionId, record);
    found.question.audio = { kind: 'local', name, revision: record.revision };
    syncAudioDraft(found.question);
    saveState();
    renderBoard();
    if (questionDialog.open && selectedQuestionId === questionId) renderQuestion();
    refreshAudioEditor(found.question);
    showToast('음원을 이 브라우저에 저장했습니다.');
  } catch (error) {
    console.warn('음원 저장 실패', error);
    showToast('음원을 저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.');
  }
}

async function removeQuestionAudio(questionId) {
  const found = findQuestion(questionId);
  if (!found || !found.question.audio || found.question.audio.kind !== 'local') return;
  try {
    await AudioLibrary.write([], [questionId]);
    audioRecords.delete(questionId);
    delete found.question.audio;
    syncAudioDraft(found.question);
    saveState();
    renderBoard();
    if (questionDialog.open && selectedQuestionId === questionId) renderQuestion();
    refreshAudioEditor(found.question);
    showToast(BUNDLED_AUDIO[questionId] ? '기본 음원을 복원했습니다.' : '음원을 삭제했습니다.');
  } catch (error) {
    console.warn('음원 삭제 실패', error);
    showToast('음원을 삭제하지 못했습니다.');
  }
}
function renderDataEditor() {
  let legacyAvailable = false;
  try { legacyAvailable = Boolean(localStorage.getItem(LEGACY_STORAGE_KEY)); } catch (error) { /* Storage can be unavailable. */ }
  return '<p class="setting-description">기록은 현재 브라우저에 저장됩니다. 행사 전 백업 파일을 내려받아 두면 다른 기기에서 불러올 수 있습니다.</p>' +
    '<div class="settings-section"><h3>게임 기록 백업</h3><p>팀, 점수, 문제와 진행 상태를 JSON 파일로 저장하거나 복원합니다. 불러오면 현재 기록을 덮어씁니다.</p>' +
    '<button class="modal-secondary" type="button" data-setting-action="export">백업 파일 저장</button> ' +
    '<button class="modal-secondary" type="button" data-setting-action="import">백업 파일 불러오기</button>' +
    '<input type="file" id="importInput" accept=".json,application/json" hidden></div>' +
    (legacyAvailable ? '<div class="settings-section"><h3>이전 보드 기록</h3><p>새 문제 구성으로 바뀌면서 이전 문제와 도전 기록은 현재 보드에서 분리되었습니다. 변경 전 기록을 백업 파일로 보관할 수 있습니다.</p>' +
      '<button class="modal-secondary" type="button" data-setting-action="export-legacy">이전 보드 백업 저장</button></div>' : '') +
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
    if (!name || name.length > 24 || !rawScore || !isHalfPointValue(score) || Math.abs(score) > 10000000) {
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
  for (const [categoryIndex, category] of categoryDraft.entries()) {
    category.name = category.name.trim();
    if (!category.name) { showToast('모든 유형의 이름을 입력해 주세요.'); return; }
    for (const question of category.questions) {
      question.title = question.title.trim();
      question.prompt = question.prompt.trim();
      question.answer = question.answer.trim();
      if (categoryIndex === 3 && question.points !== null && !isPointValue(question.points)) {
        showToast('배점은 1부터 1,000,000 사이의 정수로 입력해 주세요.');
        return;
      }
      const original = state.categories[categoryIndex].questions.find(item => item.id === question.id);
      if (categoryIndex === 3 && original && original.attempts.length && original.points !== question.points) {
        showToast('도전 기록이 있는 문제의 배점은 변경할 수 없습니다.');
        return;
      }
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
      question.points = draftQuestion.points;
    }
  }
  categoryDraft = clone(state.categories);
  saveState();
  render();
  renderSettings();
  showToast('문제 설정을 저장했습니다.');
}
function downloadBackup(contents, prefix) {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const date = new Date();
  const stamp = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
  link.href = url;
  link.download = prefix + stamp + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('백업 파일을 저장했습니다.');
}
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result);
      resolve(result.slice(result.indexOf(',') + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('Audio file could not be read'));
    reader.readAsDataURL(blob);
  });
}
async function exportBackup() {
  try {
    const localQuestions = state.categories.flatMap(category => category.questions)
      .filter(question => question.audio && question.audio.kind === 'local');
    const audioFiles = [];
    for (const question of localQuestions) {
      const info = questionAudio(question);
      if (!info || info.kind !== 'local') throw new Error('Audio file is missing');
      audioFiles.push({ questionId: question.id, revision: question.audio.revision, name: question.audio.name,
        type: info.record.blob.type || '', data: await blobToBase64(info.record.blob) });
    }
    const backup = clone(state);
    if (audioFiles.length) backup.audioFiles = audioFiles;
    downloadBackup(JSON.stringify(backup, null, 2), 'sherlock-backup-');
  } catch (error) {
    console.warn('음원 백업 실패', error);
    showToast('저장된 음원을 확인한 뒤 백업해 주세요.');
  }
}
function exportLegacyBackup() {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) { showToast('이전 보드 기록이 없습니다.'); return; }
    downloadBackup(raw, 'sherlock-previous-backup-');
  } catch (error) { showToast('이전 보드 기록을 읽지 못했습니다.'); }
}
async function importBackup(file) {
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) { showToast('백업 파일이 너무 큽니다.'); return; }
  try {
    const imported = JSON.parse(await file.text());
    const legacy = imported && imported.version === 1 ? migrateLegacyState(imported) : null;
    if (!legacy && !isValidState(imported)) { showToast('올바른 사건 기록부 백업 파일이 아닙니다.'); return; }
    const records = [];
    if (!legacy) {
      const localQuestions = imported.categories.flatMap(category => category.questions)
        .filter(question => question.audio && question.audio.kind === 'local');
      const attachments = Array.isArray(imported.audioFiles) ? imported.audioFiles : [];
      for (const question of localQuestions) {
        const matching = attachments.filter(item => item && item.questionId === question.id && item.revision === question.audio.revision);
        if (matching.length !== 1) throw new Error('Audio file is missing from backup');
        const item = matching[0];
        if (!isText(item.type, 128, false) || typeof item.data !== 'string' ||
            item.data.length > Math.ceil(MAX_AUDIO_BYTES / 3) * 4 + 4 ||
            !/^[A-Za-z0-9+/]*={0,2}$/.test(item.data)) throw new Error('Invalid audio data');
        const binary = atob(item.data);
        if (!binary.length || binary.length > MAX_AUDIO_BYTES) throw new Error('Invalid audio size');
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
        records.push({ questionId: question.id, revision: question.audio.revision,
          name: question.audio.name, blob: new Blob([bytes], { type: item.type }) });
      }
    }
    const message = legacy
      ? '이전 형식의 백업입니다. 팀과 점수를 가져오고 문제는 새 빈 보드로 시작합니다. 현재 기록을 바꿀까요?'
      : '현재 게임 기록을 백업 파일의 내용으로 바꾸시겠습니까?';
    if (!window.confirm(message)) return;
    if (records.length) await AudioLibrary.write(records);
    audioRecords.clear();
    records.forEach(record => audioRecords.set(record.questionId, record));
    if (!legacy) { delete imported.audioFiles; applyBundledClueUpdate(imported); }
    state = legacy || imported;
    teamDraft = clone(state.teams);
    categoryDraft = clone(state.categories);
    saveState();
    render();
    showToast('백업을 불러왔습니다.');
  } catch (error) { console.warn('백업 복원 실패', error); showToast('백업 파일 또는 포함된 음원을 읽지 못했습니다.'); }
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
  if (action && action.dataset.action === 'start-visual-timer') startVisualTimer();
  if (action && action.dataset.action === 'reset-visual-timer') resetVisualTimer();
  if (action && action.dataset.action === 'expand-image') {
    const source = action.querySelector('img');
    const expanded = byId('expandedClueImage');
    expanded.src = source.src;
    expanded.alt = source.alt;
    byId('imageViewer').showModal();
  }
  if (action && action.dataset.action === 'toggle-answer') { answerOpen = !answerOpen; renderQuestion(); }
  if (action && action.dataset.action === 'toggle-audio') toggleClueAudio();
  if (teamButton && !teamButton.disabled && getTeam(teamButton.dataset.team)) {
    state.currentTeamId = teamButton.dataset.team;
    saveState();
    renderRanking();
    renderQuestion();
  }
  if (scoreButton) {
    if (scoreButton.dataset.score === 'award') scoreQuestion(true, Number(byId('specialAward').value));
    else scoreQuestion(scoreButton.dataset.score === 'correct');
  }
});
byId('questionContent').addEventListener('input', event => {
  if (!event.target.classList.contains('audio-seek') || !Number.isFinite(clueAudio.duration) || clueAudio.duration <= 0) return;
  clueAudio.currentTime = Number(event.target.value) / 1000 * clueAudio.duration;
  syncCluePlayer();
});
['play', 'pause', 'ended', 'timeupdate', 'loadedmetadata', 'durationchange', 'error'].forEach(eventName =>
  clueAudio.addEventListener(eventName, syncCluePlayer));
byId('settingsButton').addEventListener('click', openSettings);
questionDialog.addEventListener('close', () => { clearClueAudio(); resetVisualTimer(); revealRankingChanges(); });
byId('imageViewer').querySelector('.image-viewer-close').addEventListener('click', () => byId('imageViewer').close());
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
  const removeAudio = event.target.closest('[data-audio-remove]');
  if (removeAudio) { removeQuestionAudio(removeAudio.dataset.audioRemove); return; }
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
  if (action === 'export-legacy') exportLegacyBackup();
  if (action === 'import') byId('importInput').click();
  if (action === 'reset') resetGame();
});
byId('settingsContent').addEventListener('change', event => {
  if (event.target.id === 'importInput') { importBackup(event.target.files[0]); event.target.value = ''; }
  if (event.target.matches('.audio-file-input')) {
    const file = event.target.files[0];
    const questionId = event.target.dataset.audioQuestion;
    event.target.value = '';
    saveQuestionAudio(questionId, file);
  }
});
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY || !event.newValue) return;
  try {
    const updated = JSON.parse(event.newValue);
    if (isValidState(updated)) { state = updated; refreshAudioRecords(); render(); }
  } catch (error) { console.warn('다른 탭의 기록을 읽지 못했습니다.', error); }
});

async function refreshAudioRecords() {
  audioLibraryStatus = 'loading';
  try {
    const records = await AudioLibrary.all();
    audioRecords.clear();
    records.forEach(record => {
      if (record && isText(record.questionId, 100, true) && isText(record.revision, 100, true) && record.blob instanceof Blob) {
        audioRecords.set(record.questionId, record);
      }
    });
    audioLibraryStatus = 'ready';
  } catch (error) {
    audioLibraryStatus = 'unavailable';
    console.warn('저장된 음원을 불러오지 못했습니다.', error);
  }
  render();
}

render();
refreshAudioRecords();
