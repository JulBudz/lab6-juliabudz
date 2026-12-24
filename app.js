
'use strict';

const type = document.documentElement.dataset.view;
const form = document.querySelector('.search');
const input = document.querySelector('#query');
const items = document.querySelector('#items');
const status = document.querySelector('#status');
const error = document.querySelector('#error');
const more = document.querySelector('#more');
const pagination = document.querySelector('#pagination');
const dialog = document.querySelector('#detail');

let listRequest;
let detailRequest;
let debounce;
let currentQuery = '';
let currentPage = 1;

async function request(fields, signal) {
  const url = new URL('ajax.php', location.href);
  url.searchParams.set('type', type);
  if (location.protocol === 'file:' || location.hostname.endsWith('.github.io')) {
    throw new Error('Для работы ajax.php откройте проект через Apache с PHP, например через XAMPP.');
  }

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      body: new URLSearchParams({ type, ...fields }),
      signal
    });
  } catch (failure) {
    if (signal.aborted) throw failure;
    throw new Error('Сервер недоступен. Проверьте запуск Apache и порт.');
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Обработчик ajax.php вернул ответ без JSON (HTTP ${response.status}). Проверьте адрес, наличие ajax.php и работу PHP на сервере.`);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Обработчик ajax.php вернул повреждённый JSON. Проверьте журнал ошибок PHP.');
  }
  if (!response.ok) throw new Error(result.message || 'Ошибка сервера.');
  return result;
}

function node(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function renderItems(data, append) {
  const fragment = document.createDocumentFragment();
  for (const item of data.items) {
    if (type === 'nickname') {
      fragment.append(node('li', item));
      continue;
    }
    const article = document.createElement('article');
    const read = node('button', 'Прочитать больше');
    read.type = 'button';
    read.className = 'secondary';
    read.dataset.id = item.id;
    read.setAttribute('aria-label', `Прочитать больше: ${item.title}`);
    article.append(node('h3', item.title), node('p', item.body), read);
    fragment.append(article);
  }
  if (append) items.append(fragment);
  else items.replaceChildren(fragment);
  if (!data.total) status.textContent = 'Ничего не найдено';
  else if (more) status.textContent = `Показано ${items.children.length} из ${data.total}`;
  else status.textContent = `Найдено: ${data.total} · страница ${data.page} из ${data.pages}`;
}

function renderControls(data) {
  if (more) {
    more.hidden = data.page >= data.pages;
    return;
  }
  const controls = document.createDocumentFragment();
  function add(label, page, disabled = false, current = false) {
    const button = node('button', label);
    button.type = 'button';
    button.className = 'secondary';
    button.dataset.page = page;
    button.disabled = disabled;
    if (current) button.setAttribute('aria-current', 'page');
    controls.append(button);
  }
  add('← Назад', data.page - 1, data.page === 1);
  for (let page = 1; page <= data.pages; page++) {
    add(String(page), page, false, page === data.page);
  }
  add('Далее →', data.page + 1, data.page === data.pages);
  pagination.replaceChildren(controls);
  pagination.hidden = data.pages < 2;
}

async function load(query, page = 1, append = false, restorePageFocus = false) {
  listRequest?.abort();
  const controller = new AbortController();
  listRequest = controller;
  error.hidden = true;
  items.setAttribute('aria-busy', 'true');
  status.textContent = 'Загрузка…';
  if (more) more.disabled = true;
  try {
    const data = await request({ q: query, page }, controller.signal);
    if (controller.signal.aborted) return;
    currentQuery = query;
    currentPage = data.page;
    renderItems(data, append);
    renderControls(data);
    if (restorePageFocus) pagination.querySelector('[aria-current]')?.focus();
    if (append && more.hidden) {
      const firstAdded = items.children[items.children.length - data.items.length];
      if (firstAdded) {
        firstAdded.tabIndex = -1;
        firstAdded.focus();
      }
    }
  } catch (failure) {
    if (controller.signal.aborted) return;
    status.textContent = '';
    error.textContent = `Не удалось загрузить данные. ${failure.message}`;
    error.hidden = false;
  } finally {
    if (listRequest === controller && !controller.signal.aborted) {
      items.removeAttribute('aria-busy');
      if (more) more.disabled = false;
    }
  }
}

function search() {
  clearTimeout(debounce);
  load(input.value.trim());
}

input.addEventListener('input', () => {
  clearTimeout(debounce);
  listRequest?.abort();
  if (more) more.disabled = true;
  debounce = setTimeout(search, 260);
});
form.addEventListener('submit', event => { event.preventDefault(); search(); });
more?.addEventListener('click', () => load(currentQuery, currentPage + 1, true));
pagination?.addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if (!button || input.value.trim() !== currentQuery) return;
  const page = Number(button.dataset.page);
  if (page !== currentPage) load(currentQuery, page, false, true);
});

if (dialog) {
  const title = document.querySelector('#detail-title');
  const summary = document.querySelector('#detail-body');
  const details = document.querySelector('#detail-extra');
  const detailStatus = document.querySelector('#detail-status');
  const extension = document.querySelector('#detail-extension');

  items.addEventListener('click', async event => {
    const read = event.target.closest('button[data-id]');
    if (!read) return;
    detailRequest?.abort();
    const controller = new AbortController();
    detailRequest = controller;
    title.textContent = 'Новость';
    summary.textContent = '';
    extension.hidden = true;
    detailStatus.textContent = 'Загрузка новости…';
    dialog.showModal();
    try {
      const news = await request({ id: read.dataset.id }, controller.signal);
      if (controller.signal.aborted) return;
      title.textContent = news.title;
      summary.textContent = news.body;
      details.textContent = news.details;
      extension.hidden = false;
      detailStatus.textContent = '';
    } catch (failure) {
      if (!controller.signal.aborted) detailStatus.textContent = `Не удалось открыть новость. ${failure.message}`;
    }
  });
  dialog.addEventListener('close', () => detailRequest?.abort());
}
search();


