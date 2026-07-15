const DEFAULTS = { endpoint: 'http://localhost:3417/api/ingest/products', token: '', maxPages: 10 };
const $ = (id) => document.getElementById(id);

async function loadSettings() {
  const s = await chrome.storage.local.get(DEFAULTS);
  $('endpoint').value = s.endpoint || DEFAULTS.endpoint;
  $('token').value = s.token || '';
  $('maxPages').value = s.maxPages || DEFAULTS.maxPages;
  return s;
}

async function saveSettings() {
  await chrome.storage.local.set({
    endpoint: $('endpoint').value.trim() || DEFAULTS.endpoint,
    token: $('token').value.trim(),
    maxPages: Math.max(1, Math.min(50, Number($('maxPages').value) || 10)),
  });
  setStatus('已保存设置。', 'ok');
}

function setStatus(text, kind) {
  const el = $('status');
  el.textContent = text;
  el.className = 'status' + (kind ? ' ' + kind : '');
}

function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

async function postBatches(endpoint, token, brand, products) {
  let recorded = 0;
  const batches = chunk(products, 200);
  for (let i = 0; i < batches.length; i++) {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { 'x-ingest-token': token } : {}) },
      body: JSON.stringify({ brand, products: batches[i] }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    recorded += data.recorded || 0;
    setStatus(`回传中… ${recorded}/${products.length}`, '');
  }
  return recorded;
}

async function run(pageOnly) {
  const s = await loadSettings();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !/^https?:/.test(tab.url || '')) { setStatus('请在网页上使用。', 'bad'); return; }

  $('scan').disabled = true;
  $('scanPage').disabled = true;
  setStatus(pageOnly ? '抓取本页…' : '抓取本站(可能翻多页,稍候)…', '');
  try {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (mp, po) => petrndExtract(mp, po),
      args: [s.maxPages || 10, !!pageOnly],
    });
    if (!result || !result.products || !result.products.length) {
      setStatus(`没抓到产品(平台:${result ? result.platform : '未知'})。试试打开产品列表页/产品详情页。`, 'bad');
      return;
    }
    setStatus(`抓到 ${result.products.length} 款(${result.platform}),回传中…`, '');
    const recorded = await postBatches(s.endpoint, s.token, result.brand, result.products);
    setStatus(`✓ ${result.brand.name}:入库 ${recorded} 款。`, 'ok');
  } catch (e) {
    setStatus('失败:' + (e && e.message ? e.message : e), 'bad');
  } finally {
    $('scan').disabled = false;
    $('scanPage').disabled = false;
  }
}

// ---------- 批量抓取任务 ----------
let stopFlag = false;

function apiBase(endpoint) {
  // http://host/api/ingest/products -> http://host/api
  return endpoint.replace(/\/ingest\/products\/?$/, '').replace(/\/$/, '');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 带重试的 JSON 请求:网络抖动 / dev server 重编译(HMR)/ 5xx / 429 自动重试,
// 避免一次瞬时失败就把整批循环打断。4xx 视为真错,立即抛出。
async function fetchJsonRetry(url, opts, tries = 5) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, opts);
      const d = await r.json().catch(() => ({}));
      if (r.ok) return d;
      lastErr = new Error(d.error || ('HTTP ' + r.status));
      if (r.status >= 400 && r.status < 500 && r.status !== 429) throw lastErr; // 客户端错,别重试
    } catch (e) {
      lastErr = e;
    }
    if (i < tries - 1) await sleep(700 * (i + 1)); // 0.7s→1.4s→2.1s… 退避
  }
  throw lastErr;
}

// 在独立标签页里打开本界面:普通标签页有完整生命周期,失焦/切窗口都不会被杀,
// 批量抓取循环才能稳定跑完(弹窗一失焦就被 Chrome 销毁)。
async function openInTab() {
  // 带 autorun 标记:独立标签页加载后自动开跑,省一次手点。
  await chrome.tabs.create({ url: chrome.runtime.getURL('popup.html?autorun=1') });
  window.close();
}

function clearSummary() {
  const el = $('summary');
  if (el) { el.style.display = 'none'; el.innerHTML = ''; }
}

// 渲染本轮成功/失败清单。done=true 时加一行总计(循环结束)。
function renderSummary(okList, failList, done) {
  const el = $('summary');
  if (!el) return;
  if (!okList.length && !failList.length) { clearSummary(); return; }
  const esc = (s) => String(s).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
  const parts = [];
  if (done) parts.push(`<div class="sum-head">本轮结束 · 成功 ${okList.length} · 失败 ${failList.length}</div>`);
  if (okList.length) {
    const tot = okList.reduce((a, b) => a + b.recorded, 0);
    parts.push(`<div class="sum-sec"><b>✓ 成功 ${okList.length}(共 ${tot} 款)</b>`);
    parts.push(okList.map((r) => `<div class="sum-row"><span>${esc(r.domain)}</span><span>${r.recorded}</span></div>`).join(''));
    parts.push('</div>');
  }
  if (failList.length) {
    parts.push(`<div class="sum-sec"><b class="bad">✗ 失败 ${failList.length}</b>`);
    parts.push(failList.map((r) => `<div class="sum-row"><span>${esc(r.domain)}</span><span class="dim">${esc(r.reason)}</span></div>`).join(''));
    parts.push('</div>');
  }
  el.innerHTML = parts.join('');
  el.style.display = '';
}

// 更新任务状态:尽力而为,任何失败都吞掉,绝不冒泡打断整批循环。
async function safePatch(base, hdr, taskId, body) {
  try {
    await fetchJsonRetry(base + '/crawl/tasks/' + taskId, { method: 'PATCH', headers: hdr, body: JSON.stringify(body) }, 3);
  } catch (e) { /* ignore */ }
}

function waitForTabLoad(tabId, timeoutMs) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => { if (settled) return; settled = true; try { chrome.tabs.onUpdated.removeListener(listener); } catch (e) {} clearTimeout(to); resolve(); };
    const listener = (id, info) => { if (id === tabId && info.status === 'complete') setTimeout(finish, 1800); };
    chrome.tabs.onUpdated.addListener(listener);
    const to = setTimeout(finish, timeoutMs || 30000);
    // 若已加载完成
    chrome.tabs.get(tabId, (t) => { if (t && t.status === 'complete') setTimeout(finish, 1800); });
  });
}

async function scrapeDomain(domain, maxPages) {
  const tab = await chrome.tabs.create({ url: 'https://' + domain, active: false });
  try {
    await waitForTabLoad(tab.id, 30000);
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] });
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (mp) => petrndExtract(mp, false),
      args: [maxPages],
    });
    return result;
  } finally {
    try { await chrome.tabs.remove(tab.id); } catch (e) { /* ignore */ }
  }
}

async function runTasks() {
  const s = await loadSettings();
  const base = apiBase(s.endpoint);
  const hdr = { 'content-type': 'application/json', ...(s.token ? { 'x-ingest-token': s.token } : {}) };
  stopFlag = false;
  $('runTasks').style.display = 'none';
  $('stopTasks').style.display = '';
  let done = 0;
  const okList = [];   // { domain, recorded }
  const failList = []; // { domain, reason }
  clearSummary();
  try {
    while (!stopFlag) {
      // 领任务:带重试。仅当服务器持续不可用(重试耗尽)才真正停,dev server 抖一下不打断整批。
      let nd;
      try {
        nd = await fetchJsonRetry(base + '/crawl/next', { method: 'POST', headers: hdr });
      } catch (e) {
        setStatus('领取任务失败(已重试):' + (e && e.message ? e.message : e) + ' — 稍后可再点「跑抓取任务」续跑。', 'bad');
        break;
      }
      if (!nd.ok) { setStatus('领取任务失败:' + (nd.error || '未知'), 'bad'); break; }
      const task = nd.task;
      if (!task) { setStatus(`✓ 全部任务已完成(本轮抓了 ${done} 站)`, 'ok'); break; }
      setStatus(`抓取 ${task.domain} …(剩 ${nd.remaining}）`, '');
      try {
        const res = await scrapeDomain(task.domain, s.maxPages || 10);
        const products = (res && res.products) || [];
        let recorded = 0;
        if (products.length) {
          for (let i = 0; i < products.length; i += 200) {
            try {
              const id = await fetchJsonRetry(s.endpoint, { method: 'POST', headers: hdr, body: JSON.stringify({ brand: res.brand, products: products.slice(i, i + 200) }) });
              if (id.ok) recorded += id.recorded || 0;
            } catch (e) { /* 单批回传失败:跳过该批,不中断整站 */ }
          }
        }
        await safePatch(base, hdr, task.id, recorded > 0
          ? { status: 'done', productCount: recorded, message: (res && res.platform) || '' }
          : { status: 'failed', message: '未抓到产品(平台:' + ((res && res.platform) || '未知') + ')' });
        done += 1;
        if (recorded > 0) okList.push({ domain: task.domain, recorded });
        else failList.push({ domain: task.domain, reason: '未抓到产品(' + ((res && res.platform) || '未知') + ')' });
        setStatus(`${task.domain}: 入库 ${recorded} 款`, recorded ? 'ok' : 'bad');
        renderSummary(okList, failList);
      } catch (e) {
        await safePatch(base, hdr, task.id, { status: 'failed', message: (e && e.message ? e.message : String(e)).slice(0, 200) });
        failList.push({ domain: task.domain, reason: (e && e.message ? e.message : String(e)).slice(0, 80) });
        setStatus(`${task.domain}: 失败 ${e && e.message ? e.message : ''}`, 'bad');
        renderSummary(okList, failList);
      }
    }
  } finally {
    renderSummary(okList, failList, true);
    $('runTasks').style.display = '';
    $('stopTasks').style.display = 'none';
  }
}

$('scan').addEventListener('click', () => run(false));
$('scanPage').addEventListener('click', () => run(true));
$('runTasks').addEventListener('click', runTasks);
$('stopTasks').addEventListener('click', () => { stopFlag = true; setStatus('已请求停止,完成当前站后停。', ''); });
$('openTab').addEventListener('click', openInTab);
$('save').addEventListener('click', saveSettings);

// 判断当前是"弹窗"还是"独立标签页":标签页里 getCurrent 返回 tab,弹窗里返回 undefined。
// 弹窗里提示改用独立标签页;独立标签页里若带 autorun 标记则自动开跑。
chrome.tabs.getCurrent((tab) => {
  if (!tab) { $('popupWarn').style.display = ''; return; }
  if (/[?&]autorun=1\b/.test(location.search)) {
    setStatus('独立标签页已就绪,自动开始批量抓取…', 'ok');
    runTasks();
  }
});

loadSettings();
