'use strict';
const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];

// Navigation and keyboard controls
const menu = one('#menu'), nav = one('#sitenav');
function closeMenus(exception) {
  all('.navdrop').forEach(item => { if (item !== exception) item.open = false; });
}
function mobile(open) {
  nav.classList.toggle('expanded',open);
  menu.setAttribute('aria-expanded', String(open));
  if (!open) closeMenus();
}
menu.onclick = () => mobile(!nav.classList.contains('expanded'));
document.addEventListener('click', e => {
  if (!e.target.closest('.sitehead') || e.target.closest('nav a')) mobile(false);
  else closeMenus(e.target.closest('.navdrop'));
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || one('dialog[open]')) return;
  const active = one('.navdrop[open]');
  if (active) { active.querySelector('summary').focus(); closeMenus(); }
  else if (nav.classList.contains('expanded')) { mobile(false); menu.focus(); }
});
all('[data-close]').forEach(el => el.onclick = () => el.closest('dialog').close());
all('dialog').forEach(d => d.addEventListener('click',e=>{
  if (e.target !== d) return;
  const box = d.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) d.close();
}));

// Local full-text search. No fetch or third-party index.
const finder = one('#finder'), query = one('#query');
const norm = s => s.normalize('NFKC').toLowerCase();
function search() {
  const tokens = norm(query.value).trim().split(/\s+/).filter(Boolean);
  const results = one('.matches');
  results.replaceChildren();
  const matches = window.jigIndex.filter(([name,url,desc,body]) =>
    tokens.length ? tokens.every(t => norm(name+' '+desc+' '+body).includes(t)) : !url.includes('#'));
  matches.sort((a,b) => tokens.filter(t=>norm(b[0]).includes(t)).length - tokens.filter(t=>norm(a[0]).includes(t)).length);
  for (const [name,url,desc,body] of matches) {
    const a = document.createElement('a'), title = document.createElement('strong'), info = document.createElement('small');
    a.href = url;
    a.onclick = () => finder.close();
    title.textContent = name;
    const at = tokens.length ? norm(body).indexOf(tokens[0]) : -1;
    info.textContent = at > -1 ? (at>20?'…':'') + body.slice(Math.max(0,at-20),at+52) + (body.length>at+52?'…':'') : desc;
    a.append(title,info);
    results.append(a);
  }
  results.scrollTop = 0;
  one('#search-count').textContent = !tokens.length ? 'ページ一覧' : (matches.length ? '検索結果　'+matches.length+'件' : '該当するページがありません。別の言葉でお試しください。');
}
query.addEventListener('input',search);
one('#open-search').onclick = () => {
  mobile(false);
  query.value = '';
  search();
  finder.showModal();
  query.focus();
};

// The same HTML is used for the demo, source viewer and download.
function htmlUrl(source) {
  return URL.createObjectURL(new Blob([source], {type:'text/html;charset=utf-8'}));
}
for (const link of all('[data-package]')) link.href = htmlUrl(link.dataset.package);
const panels = all('.toolpanel');
if (panels.length) {
  const viewer = one('#source-view'), source = one('#source-code'), message = one('#code-status');
  // Download the original document without the user's edits or hosting markup.
  for (const panel of panels) {
    const html = panel.querySelector('iframe').dataset.doc;
    panel.querySelector('a[download]').href = htmlUrl(html);
  }
  function showSource(key) {
    const doc = document.getElementById(key).querySelector('iframe').dataset.doc;
    source.value = doc;
    one('#source-save').href = document.getElementById(key).querySelector('a[download]').href;
    one('#source-save').download = key+'.html';
    one('#code-title').textContent = key+'.html のソース';
    message.textContent = '';
    if (!viewer.open) viewer.showModal();
    source.scrollTop = source.scrollLeft = 0;
  }
  viewer.addEventListener('close', () => {
    if (location.hash.endsWith('-source')) history.replaceState(null,'',location.hash.replace(/-source$/,''));
  });
  function activate() {
    const key = location.hash.slice(1).replace(/-source$/,'');
    const active = panels.find(p => p.id === key) || panels[0];
    all('[data-tool]').forEach(link => {
      if (link.dataset.tool === active.id) link.setAttribute('aria-current','true');
      else link.removeAttribute('aria-current');
    });
    panels.forEach(p => p.hidden = p !== active);
    const frame = active.querySelector('iframe');
    if (!frame.hasAttribute('srcdoc')) {
      frame.addEventListener('load', () => {
        const content = frame.contentDocument?.body;
        if (!content) return;
        // A single download surface for the embedded demo and the hosting page.
        // The standalone tool retains its normal anchor-based export.
        content.addEventListener('click', event => {
          const download = event.target.closest('a[download]');
          if (!download || !download.href.startsWith('blob:') || event.defaultPrevented) return;
          event.preventDefault();
          const link = document.createElement('a');
          link.download = download.download;
          link.href = download.href;
          document.body.append(link);
          link.click();
          link.remove();
        });
        const fit = () => {
          if (!active.hidden) frame.style.height = Math.ceil(content.getBoundingClientRect().height+3)+'px';
        };
        frame.observer = new ResizeObserver(fit);
        frame.observer.observe(content);
        fit();
      },{once:true});
      frame.srcdoc = frame.dataset.doc;
    }
    if (location.hash.endsWith('-source')) showSource(active.id);
    else if (viewer.open) viewer.close();
  }
  all('[data-tool]').forEach(link => link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (location.hash !== link.hash) history.pushState(null,'',link.hash);
    activate();
  });
  all('[data-source]').forEach(btn => btn.onclick = () => showSource(btn.dataset.source));
  window.addEventListener('hashchange', activate);
  activate();
  one('#copy-code').onclick = async () => {
    try { await navigator.clipboard.writeText(source.value); message.textContent = 'ソースをコピーしました。'; }
    catch {
      source.focus();
      source.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch {}
      message.textContent = copied ? 'ソースをコピーしました。' : '全文を選択しました。端末のコピー操作をお使いください。';
    }
  };
}
// Identify the section that is currently being read.
const contents = all('.toc a');
if (contents.length) {
  let pending = false;
  const locate = () => {
    let current = contents[0];
    for (const item of contents) {
      if (document.querySelector(item.hash).getBoundingClientRect().top <= 180) current = item;
    }
    contents.forEach(item => {
      if (item === current) item.setAttribute('aria-current','location');
      else item.removeAttribute('aria-current');
    });
    pending = false;
  };
  window.addEventListener('scroll', () => {
    if (!pending) { pending = true; requestAnimationFrame(locate); }
  }, {passive:true});
  locate();
}
const filter = one('#compare-filter');
if (filter) {
  function selectMethod() {
    const selected = Number(filter.value);
    all('#methods tr').forEach(row => [...row.cells].forEach((cell,i) => {
      cell.hidden = !!selected && i !== 0 && i !== selected && i !== row.cells.length - 1;
    }));
    one('#methods').classList.toggle('filtered', !!selected);
    one('#methods caption').textContent = (selected ? '2' : '6') + '方式を11項目で比較';
    one('.table-scroll').scrollLeft = 0;
  }
  if (matchMedia('(max-width: 740px)').matches && !Number(filter.value)) filter.value = '1';
  filter.addEventListener('change',selectMethod);
  selectMethod();
}
