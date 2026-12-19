const $ = sel => document.querySelector(sel);
const all = sel => [...document.querySelectorAll(sel)];
const form = $('#form');
let input, busy = false;

function say(message, isError) {
  $('#status').textContent = message;
  $('#status').classList.toggle('error', Boolean(isError));
}

function preview() {
  const title = $('#title').value;
  const n = [...title].length; // counts an emoji once
  $('#count').textContent = `${n}/100`;
  $('#count').classList.toggle('over', n > 100);
  $('#pv-title').textContent = title || 'Your title';
  $('#pv-desc').textContent = $('#description').value;
  $('#pv-tags').textContent = $('#hashtags').value.split(/\s+/).slice(0, 3).join(' ');
  all('#ideas button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === title)));
}

function pick(title) {
  $('#title').value = title;
  preview();
}

function render(data) {
  if (data.titles) {
    $('#ideas').replaceChildren(...data.titles.map(title => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = title;
      b.onclick = () => pick(title);
      return b;
    }));
    pick(data.titles[0]);
  }
  if (data.description) $('#description').value = data.description;
  if (data.hashtags) $('#hashtags').value = data.hashtags.join(' ');
  preview();
}

async function generate(block) {
  if (busy) return;
  busy = true;
  all('#go, [data-regen]').forEach(b => (b.disabled = true));
  say('Likh rahe hain…');
  // Regenerate reuses the inputs that produced what is on screen.
  const sent = block ? input : Object.fromEntries(new FormData(form));
  try {
    const headers = { 'content-type': 'application/json' };
    const key = $('#userKey').value.trim();
    if (key) headers['x-user-key'] = key;
    const res = await fetch('/api/generate', { method: 'POST', headers, body: JSON.stringify({ ...sent, block }) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 429) $('#keybox').open = true;
      throw new Error(out.error || 'Something went wrong. Try again.');
    }
    input = sent;
    render(out);
    say('');
  } catch (err) {
    say(err instanceof TypeError ? 'Network problem. Check your connection and try again.' : err.message, true);
  } finally {
    busy = false;
    $('#go').disabled = false;
    all('[data-regen]').forEach(b => (b.disabled = !input));
  }
}

async function copy(button) {
  try {
    await navigator.clipboard.writeText($('#' + button.dataset.copy).value);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copy failed';
  }
  setTimeout(() => (button.textContent = 'Copy'), 1200);
}

form.onsubmit = e => { e.preventDefault(); generate(); };
all('[data-regen]').forEach(b => (b.onclick = () => generate(b.dataset.regen)));
all('[data-copy]').forEach(b => (b.onclick = () => copy(b)));
all('#title, #description, #hashtags').forEach(f => (f.oninput = preview));
