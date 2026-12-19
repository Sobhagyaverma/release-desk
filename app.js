const $ = sel => document.querySelector(sel);
const all = sel => [...document.querySelectorAll(sel)];
const form = $('#form');
let input, busy = false;
const still = matchMedia('(prefers-reduced-motion: reduce)');
let typing;

// Types new results into the preview; any edit calls preview(), which cancels it.
function typeOut(nodes) {
  if (still.matches) return;
  const full = nodes.map(n => n.textContent);
  let i = 0;
  typing = setInterval(() => {
    i += 2;
    nodes.forEach((n, k) => (n.textContent = full[k].slice(0, i)));
    if (full.every(t => i >= t.length)) clearInterval(typing);
  }, 16);
}

function chips() {
  const tags = $('#hashtags').value.split(/\s+/).filter(Boolean);
  $('#chips').replaceChildren(...tags.map((tag, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = tag;
    b.ariaLabel = `Remove ${tag}`;
    b.onclick = () => {
      $('#hashtags').value = tags.filter((_, j) => j !== i).join(' ');
      preview();
      ($('#chips').children[i] || $('#chips').lastElementChild || $('#hashtags')).focus();
    };
    return b;
  }));
}

function say(message, isError) {
  $('#status').textContent = message;
  $('#status').classList.toggle('error', Boolean(isError));
}

function preview() {
  clearInterval(typing);
  const title = $('#title').value;
  const n = [...title].length; // counts an emoji once
  $('#count').textContent = `${n}/100`;
  $('#count').classList.toggle('over', n > 100);
  $('#pv-title').textContent = title || 'Your title';
  $('#pv-thumb').textContent = title || 'Thumbnail';
  $('#pv-desc').textContent = $('#description').value || 'Your description shows up here.';
  $('#pv-tags').textContent = $('#hashtags').value.split(/\s+/).slice(0, 3).join(' ');
  all('#ideas button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === title)));
  chips();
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
  typeOut([$('#pv-title'), $('#pv-thumb'), $('#pv-desc')]);
}

async function generate(block) {
  if (busy) return;
  busy = true;
  document.body.classList.add('busy');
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
    document.body.classList.remove('busy');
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

function showType() {
  const type = new FormData(form).get('type');
  document.body.dataset.type = type;
  $('#pv-type').textContent = type === 'film' ? 'Short film' : 'Song';
}
form.onchange = showType;
all('[data-example]').forEach(b => (b.onclick = () => {
  form.elements.topic.value = b.dataset.example;
  form.elements.type.value = b.dataset.type;
  showType();
  $('#go').focus();
}));
showType(); // the browser may restore the radio on reload
