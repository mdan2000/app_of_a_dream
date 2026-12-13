const clocks = [...document.querySelectorAll('time')].map((element) => ({
  element,
  format: new Intl.DateTimeFormat('en-GB', {
    timeZone: element.dataset.zone,
    hour: '2-digit',
    minute: '2-digit',
  }),
}));
function updateTime() {
  const now = new Date();
  for (const { element, format } of clocks) element.textContent = format.format(now);
}
updateTime();
setInterval(updateTime, 10000);

const hero = document.querySelector('.hero');
const frames = [...document.querySelectorAll('.film img')];
const playback = document.querySelector('.playback');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = document.querySelector('dialog');
let paused = reduced.matches;
let onScreen = true;
let index = 0;
let timer;

function advance() {
  const next = (index + 1) % frames.length;
  const frame = frames[next];
  if (!frame.complete || !frame.naturalWidth) return;
  frames[index].classList.replace('current', 'leaving');
  frame.classList.add('current');
  index = next;
}
frames.forEach((frame) =>
  frame.addEventListener('transitionend', (event) => {
    if (event.propertyName === 'opacity') frame.classList.remove('leaving');
  }),
);

function syncMotion() {
  const stopped = paused || !onScreen || document.hidden || dialog.open;
  clearInterval(timer);
  if (!stopped) timer = setInterval(advance, 8500);
  hero.classList.toggle('paused', stopped);
  playback.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion');
}
playback.addEventListener('click', () => {
  paused = !paused;
  syncMotion();
});
reduced.addEventListener('change', () => {
  paused = reduced.matches;
  syncMotion();
});
new IntersectionObserver(([entry]) => {
  onScreen = entry.isIntersecting;
  syncMotion();
}).observe(hero);
document.addEventListener('visibilitychange', syncMotion);
syncMotion();

const reason = document.querySelector('#reason');
const reasons = [
  reason.textContent,
  '“I can review a first pitch. I’d like to hear what convinced your first customers to buy.”',
  '“I’ll walk you through how we won our first ten customers. Could you help me figure out what to build next?”',
];
function bindChoices(selector, choose) {
  const options = document.querySelectorAll(selector);
  options.forEach((button, i) =>
    button.addEventListener('click', () => {
      options.forEach((option) => option.setAttribute('aria-pressed', String(button === option)));
      choose(i);
    }),
  );
}
bindChoices('.faces button', (i) => {
  reason.textContent = reasons[i];
});

const editor = document.querySelector('#message');
const copy = document.querySelector('#copy');
const statusText = document.querySelector('[role=status]');
const recipient = document.querySelector('label span');
const setup = document.querySelector('#setup');
const drafts = [
  editor.dataset.signup || editor.value,
  editor.value.replace(/^Instinct/, 'Muse'),
  editor.value.replace(/^Instinct, help/, 'Help'),
];
let selected = 0;
editor.value = drafts[0];
setup?.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(setup.dataset.brief);
    statusText.textContent =
      'Paste the setup into Instinct privately. Wait for readiness before sending the signup below.';
  } catch {
    statusText.textContent = 'Clipboard unavailable. Use the private setup from the rehearsal CLI.';
  }
});

const openChat = document.querySelector('#open-chat');
function updateDraft() {
  if (setup) setup.hidden = selected !== 0;
  drafts[selected] = editor.value;
  openChat.hidden = selected === 2;
  copy.classList.toggle('pill', openChat.hidden);
  copy.classList.toggle('dark', openChat.hidden);
  copy.disabled = !editor.value.trim();
  if (copy.disabled || openChat.hidden) openChat.removeAttribute('href');
  else openChat.href = 'https://wa.me/?text=' + encodeURIComponent(editor.value);
  statusText.textContent = copy.disabled
    ? 'Write a message first.'
    : openChat.hidden
      ? 'Paste the message into your agent’s chat.'
      : 'Choose ' + recipient.textContent + ' in WhatsApp and review the draft before sending.';
}
bindChoices('.choices button', (i) => {
  selected = i;
  recipient.textContent = ['Instinct', 'Muse', 'your agent'][i];
  editor.value = drafts[i];
  updateDraft();
});
editor.addEventListener('input', updateDraft);
document.querySelectorAll('[data-choose]').forEach((button) =>
  button.addEventListener('click', () => {
    updateDraft();
    dialog.showModal();
    syncMotion();
  }),
);
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', syncMotion);
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (
    event.clientX < bounds.left ||
    event.clientX > bounds.right ||
    event.clientY < bounds.top ||
    event.clientY > bounds.bottom
  )
    dialog.close();
});
copy.addEventListener('click', async () => {
  const text = editor.value;
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // Some browsers restrict Clipboard access for local files.
    if (!dialog.open || editor.value !== text) return;
    editor.focus();
    editor.select();
    try {
      copied = document.execCommand('copy');
    } catch {
      /* Leave the selection ready. */
    }
  }
  if (editor.value === text) {
    statusText.textContent = copied
      ? 'Copied. Paste into ' + recipient.textContent + ' when ready.'
      : 'Use Copy on the selected text.';
  }
});
