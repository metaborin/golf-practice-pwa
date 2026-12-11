'use strict';

const groups = [
  {id:'base', name:'スイングの基本', terms:'基礎 基本 スイング'},
  {id:'driver', name:'ドライバー', terms:'1W ティーショット 1番ウッド'},
  {id:'iron', name:'アイアン', terms:'iron'},
  {id:'wood', name:'FW・UT', terms:'ウッド フェアウェイウッド フェアウェーウッド ユーティリティ ユーティリティー ハイブリッド FW UT'},
  {id:'approach', name:'アプローチ', terms:'寄せ ウェッジ アプローチ'},
  {id:'bunker', name:'バンカー', terms:'砂 バンカーショット'},
  {id:'putter', name:'パター', terms:'パット パッティング グリーン'},
  {id:'course', name:'コース戦略', terms:'コース 実戦 ラウンド マネジメント 攻略'}
];
const groupById = new Map(groups.map(group => [group.id, group]));
const el = id => document.getElementById(id);
const viewingNotes = () => location.hash === '#notes';
const videoUrl = (id, seconds = 0) => 'https://www.youtube.com/watch?v=' + id + (seconds > 0 ? '&t=' + seconds + 's' : '');
const time = seconds => Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
const prefix = 'golf-note.v1.';
let category = 'all';
let query = '';
let limit = groups.length;
let openedLesson = null;
let returnFocus = null;
let returnId = '';
let toastTimer;
let persistent = true;
const personal = new Map();

function readPersonal() {
  try {
    for (const lesson of GOLF_LESSONS) {
      personal.set(lesson.id, {
        saved: localStorage.getItem(prefix + lesson.id + '.saved') === '1',
        memo: localStorage.getItem(prefix + lesson.id + '.memo') || ''
      });
    }
  } catch { persistent = false; }
}
function entry(id) { return personal.get(id) || {saved:false, memo:''}; }
function updatePersonal(id, key, value) {
  const next = {...entry(id), [key]:value};
  personal.set(id, next);
  try {
    const storageKey = prefix + id + '.' + key;
    if (value) localStorage.setItem(storageKey, key === 'saved' ? '1' : value);
    else localStorage.removeItem(storageKey);
  } catch {
    persistent = false;
    el('storage-info').textContent = 'このブラウザでは一時保存です。ページを閉じると記録が消える場合があります。';
  }
}
function hasNote(id) {
  const item = entry(id);
  return item.saved || Boolean(item.memo.trim());
}
function normal(text) {
  return String(text || '').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, char => String.fromCharCode(char.charCodeAt(0) - 96));
}
const searchIndex = new Map(GOLF_LESSONS.map(lesson => {
  const group = groupById.get(lesson.group);
  const words = [group.name, group.terms, lesson.title, lesson.summary, lesson.practice, lesson.tags, lesson.original, ...lesson.chapters.map(chapter => chapter[1])];
  return [lesson.id, normal(words.join(' '))];
}));
function balancedOrder() {
  const lists = groups.map(group => GOLF_LESSONS.filter(lesson => lesson.group === group.id));
  const ordered = [];
  for (let idx = 0; idx < Math.max(...lists.map(list => list.length)); idx++) {
    lists.forEach(list => { if (list[idx]) ordered.push(list[idx]); });
  }
  return ordered;
}
const orderedLessons = balancedOrder();
function toast(message) {
  window.clearTimeout(toastTimer);
  el('toast').textContent = message;
  el('toast').hidden = false;
  toastTimer = window.setTimeout(() => { el('toast').hidden = true; }, 1800);
}
function updateCount() {
  const count = GOLF_LESSONS.filter(lesson => hasNote(lesson.id)).length;
  el('notes-count').textContent = String(count);
  el('notes-count').hidden = count === 0;
}
function updateBookmark(button, lesson) {
  const saved = entry(lesson.id).saved;
  const label = '「' + lesson.title + '」' + (saved ? 'の保存を解除' : 'をマイノートに保存');
  button.setAttribute('aria-pressed', String(saved));
  button.setAttribute('aria-label', label);
  button.title = label;
}
function makeCard(lesson) {
  const card = el('card-template').content.firstElementChild.cloneNode(true);
  const find = selector => card.querySelector(selector);
  card.dataset.cat = lesson.group;
  card.dataset.id = lesson.id;
  find('.category-label').textContent = groupById.get(lesson.group).name;
  const save = find('.save-btn');
  updateBookmark(save, lesson);
  save.addEventListener('click', () => {
    const saved = !entry(lesson.id).saved;
    updatePersonal(lesson.id, 'saved', saved);
    updateBookmark(save, lesson);
    updateCount();
    toast(persistent ? (saved ? 'マイノートに保存しました' : '動画の保存を解除しました') : 'この画面に一時保存しました');
    if (viewingNotes() && !hasNote(lesson.id)) {
      render();
      (el('cards').querySelector('.save-btn') || el('empty-action')).focus();
    }
  });
  const title = find('.title-btn');
  title.textContent = lesson.title;
  title.addEventListener('click', () => openLesson(lesson, title));
  const thumbnail = find('.thumb');
  thumbnail.href = videoUrl(lesson.id);
  thumbnail.setAttribute('aria-label', '「' + lesson.title + '」を最初からYouTubeで見る');
  const img = find('img');
  img.addEventListener('error', () => { img.hidden = true; }, {once:true});
  img.src = 'thumbs/' + lesson.id + '.jpg';
  find('.duration').textContent = time(lesson.seconds);
  find('.card-summary').textContent = lesson.summary;
  const memo = entry(lesson.id).memo.trim();
  if (viewingNotes() && memo) {
    find('.card-memo').textContent = memo;
    find('.card-memo').hidden = false;
  }
  const watch = find('.watch');
  const start = lesson.chapters[0][0];
  watch.href = videoUrl(lesson.id, start);
  find('.watch span').textContent = start ? time(start) + 'ごろから見る' : '動画を見る';
  watch.setAttribute('aria-label', '「' + lesson.title + '」を' + (start ? time(start) + 'ごろから' : '最初から') + 'YouTubeで見る');
  const details = find('.more-btn');
  details.setAttribute('aria-label', '「' + lesson.title + '」の見どころ・メモ');
  details.addEventListener('click', () => openLesson(lesson, details));
  return card;
}
function render() {
  const notes = viewingNotes();
  el('hero').hidden = notes;
  el('notes-intro').hidden = !notes;
  el('categories').hidden = notes;
  el('results-title').textContent = notes ? '保存・メモのあるレッスン' : 'レッスン一覧';
  el('nav-lessons').toggleAttribute('aria-current', !notes);
  el('nav-notes').toggleAttribute('aria-current', notes);
  el(notes ? 'nav-notes' : 'nav-lessons').setAttribute('aria-current', 'page');
  const words = normal(query).trim().split(/\s+/).filter(Boolean);
  const filtered = notes ? orderedLessons.filter(lesson => hasNote(lesson.id)) :
    orderedLessons.filter(lesson => (category === 'all' || lesson.group === category) && words.every(word => searchIndex.get(lesson.id).includes(word)));
  el('result-count').textContent = filtered.length + '本';
  const condition = category !== 'all' || words.length > 0;
  const count = notes || condition ? filtered.length : limit;
  el('cards').replaceChildren(...filtered.slice(0, count).map(makeCard));
  el('categories').querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.cat === category)));
  el('search-status').hidden = notes || !condition;
  el('condition-text').textContent = [category === 'all' ? '' : groupById.get(category).name, query.trim() ? '「' + query.trim() + '」' : ''].filter(Boolean).join(' × ');
  const rest = Math.max(0, filtered.length - count);
  el('load-more').hidden = rest === 0;
  el('load-more').querySelector('span').textContent = 'さらに' + Math.min(rest, groups.length) + '本を表示';
  el('empty').hidden = filtered.length > 0;
  if (!filtered.length) {
    el('empty-title').textContent = notes ? 'マイノートはまだ空です' : '該当するレッスンがありません';
    el('empty-message').textContent = notes ? '動画のしおりを押すか、練習メモを書くとここに並びます。' : '別のキーワードを試すか、絞り込みを解除してください。';
    el('empty-action').textContent = notes ? 'レッスンを探す' : 'すべてのレッスンを見る';
  }
  updateCount();
}
function scrollToResults() {
  el('results').scrollIntoView({block:'start'});
}
function clearFilters() {
  query = '';
  category = 'all';
  el('q').value = '';
  limit = groups.length;
  render();
}
function openLesson(lesson, trigger) {
  openedLesson = lesson;
  returnFocus = trigger;
  returnId = lesson.id;
  const dialog = el('detail');
  el('detail-title').textContent = lesson.title;
  el('detail-category').textContent = groupById.get(lesson.group).name;
  el('detail-category').dataset.cat = lesson.group;
  el('detail-summary').textContent = lesson.summary;
  const chapters = lesson.chapters.map(([seconds, text]) => {
    const row = document.createElement('li');
    const anchor = document.createElement('a');
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.href = videoUrl(lesson.id, seconds);
    const stamp = document.createElement('span');
    stamp.className = 'chapter-time';
    stamp.innerHTML = '<svg class="ico" aria-hidden="true"><use href="#i-play"/></svg> ';
    stamp.append(document.createTextNode(time(seconds) + 'ごろ'));
    const label = document.createElement('span');
    label.className = 'chapter-label';
    label.textContent = text;
    anchor.append(stamp, label);
    row.append(anchor);
    return row;
  });
  el('chapters').replaceChildren(...chapters);
  el('practice-text').textContent = lesson.practice;
  el('memo').value = entry(lesson.id).memo;
  el('memo-feedback').textContent = persistent ? '入力すると、このブラウザに自動保存されます。' : 'この画面では一時保存です。';
  el('original').href = videoUrl(lesson.id);
  el('original').textContent = lesson.original;
  el('meta').textContent = 'BONGOLF ／ ' + lesson.date.replaceAll('-', '.') + ' 公開 ／ ' + time(lesson.seconds);
  el('reference').textContent = lesson.source || '要点・見どころは元動画の実演・画面テロップをもとに編集。左右の表記は動画内の構えに合わせています。';
  if (lesson.moreSource) {
    const link = document.createElement('a');
    link.href = lesson.moreSource[1];
    link.textContent = lesson.moreSource[0];
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    el('reference').append(' ', link);
  }
  document.body.classList.add('dialog-open');
  dialog.showModal();
  dialog.querySelector('.dialog-scroll').scrollTop = 0;
}
for (const group of [{id:'all',name:'すべて'}, ...groups]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'chip';
  button.dataset.cat = group.id;
  button.textContent = group.name;
  button.addEventListener('click', () => { category = group.id; limit = groups.length; render(); });
  el('categories').append(button);
}
el('q').addEventListener('input', event => { query = event.target.value; limit = groups.length; render(); });
el('search-form').addEventListener('submit', event => {
  event.preventDefault();
  query = el('q').value;
  render();
  el('q').blur();
  scrollToResults();
});
document.querySelectorAll('[data-query]').forEach(button => button.addEventListener('click', () => {
  query = button.dataset.query;
  category = 'all';
  el('q').value = query;
  render();
  scrollToResults();
}));
el('clear-filters').addEventListener('click', clearFilters);
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  scrollToResults();
  el('results').focus({preventScroll:true});
});
el('empty-action').addEventListener('click', () => { clearFilters(); if (viewingNotes()) location.hash = 'lessons'; });
el('load-more').addEventListener('click', () => {
  const previous = limit;
  limit += groups.length;
  render();
  const added = el('cards').children[previous];
  if (added) added.querySelector('.title-btn').focus({preventScroll:true});
});
el('close-dialog').addEventListener('click', () => el('detail').close());
el('detail').addEventListener('click', event => {
  if (event.target !== el('detail')) return;
  const bounds = el('detail').getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) el('detail').close();
});
el('detail').addEventListener('close', () => {
  openedLesson = null;
  document.body.classList.remove('dialog-open');
  if (viewingNotes()) render();
  const back = returnFocus?.isConnected ? returnFocus : el('cards').querySelector('[data-id="' + returnId + '"] .more-btn') || el('results');
  back.focus({preventScroll:true});
});
el('memo').addEventListener('input', () => {
  if (!openedLesson) return;
  updatePersonal(openedLesson.id, 'memo', el('memo').value);
  updateCount();
  el('memo-feedback').textContent = persistent ? 'このブラウザに保存しました。' : 'この画面に一時保存しました。';
});
window.addEventListener('hashchange', () => {
  if (el('detail').open) el('detail').close();
  render();
  if (location.hash === '#lessons' || location.hash === '#notes') window.scrollTo(0, 0);
});
window.addEventListener('storage', event => {
  if (event.key && !event.key.startsWith(prefix)) return;
  readPersonal();
  if (openedLesson && document.activeElement !== el('memo')) el('memo').value = entry(openedLesson.id).memo;
  render();
});
readPersonal();
render();
