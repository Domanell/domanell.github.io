const channels = [...document.querySelectorAll('.channel')];
const osd = document.querySelector('.osd');
const osdText = osd.querySelector('[data-osd]');
const remote = document.querySelector('.remote');
const guide = document.querySelector('.guide');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
/* The element that scrolls the channels: see the touch screen rule in style.css. */
const scroller = () => (coarse.matches ? document.querySelector('main') : document.scrollingElement);
const intro = setupIntro(channels[0], scroller);
const pad = (n) => String(n).padStart(2, '0');

let current = -1;
let osdTimer;

/* Channel that a running slide is heading to. */
let goal = null;
let goalTop = 0;
let goalTimer;
let slide;

/* Channel number */

function showOsd(text, hold = 1100) {
  osdText.textContent = text;
  osd.classList.add('big');
  clearTimeout(osdTimer);
  osdTimer = setTimeout(() => {
    osd.classList.remove('big');
    osdText.textContent = pad(current + 1);
  }, hold);
}

/* Media inside a channel: one figure, or a slider when there are several */

function setupMedia(media) {
  const figures = [...media.querySelectorAll('figure')];
  const labels = [];
  let frame = 0;

  media.sync = (visible) => {
    figures.forEach((figure, i) => {
      const video = figure.querySelector('video');
      if (!video) return;
      if (visible && !calm.matches && i === frame) video.play().catch(() => {});
      else video.pause();
    });
  };
  media.step = () => {};
  figures[0].classList.add('on');
  if (figures.length === 1) return;

  const slider = document.createElement('div');
  const track = document.createElement('div');
  const row = document.createElement('div');
  slider.className = 'slider';
  track.className = 'track';
  row.className = 'frames';
  track.append(...figures);

  const button = (text, onClick) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = text;
    element.addEventListener('click', onClick);
    return element;
  };
  const arrow = (path, name, label, delta) => {
    const element = button('', () => media.step(delta));
    element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
    element.classList.add('arrow', name);
    element.setAttribute('aria-label', label);
    return element;
  };
  const prev = arrow('M14.5 5l-7 7 7 7', 'prev', 'Previous image', -1);
  const next = arrow('M9.5 5l7 7-7 7', 'next', 'Next image', 1);

  figures.forEach((figure, i) => labels.push(button(figure.dataset.label, () => go(i))));
  row.append(...labels);
  slider.append(track, prev, next);
  media.append(slider, row);

  const offset = (i) => figures[i].offsetLeft - figures[0].offsetLeft;
  const nearest = () => {
    const distances = figures.map((_, i) => Math.abs(offset(i) - track.scrollLeft));
    return distances.indexOf(Math.min(...distances));
  };

  /* Set while a scripted scroll runs, so slides passed on the way are not selected. */
  let target = null;

  function select(index) {
    frame = index;
    figures.forEach((figure, i) => figure.classList.toggle('on', i === index));
    labels.forEach((label, i) => label.setAttribute('aria-pressed', i === index));
    prev.disabled = index === 0;
    next.disabled = index === figures.length - 1;
    media.sync(media.closest('.channel') === channels[current]);
  }

  function go(index) {
    if (!figures[index]) return;
    target = index;
    select(index);
    track.scrollTo({ left: offset(index), behavior: calm.matches ? 'instant' : 'smooth' });
  }

  media.step = (delta) => go(frame + delta);

  track.addEventListener('scroll', () => {
    const index = nearest();
    if (target !== null) {
      if (index === target) target = null;
    } else if (index !== frame) select(index);
  }, { passive: true });
  ['wheel', 'touchstart'].forEach((type) => track.addEventListener(type, () => { target = null; }, { passive: true }));

  /* Touch scrolls the track natively. A mouse needs dragging. */
  track.addEventListener('dragstart', (event) => event.preventDefault());
  track.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    const startX = event.clientX;
    const startLeft = track.scrollLeft;
    const startFrame = frame;
    target = null;
    track.setPointerCapture(event.pointerId);
    track.classList.add('dragging');
    const move = (e) => { track.scrollLeft = startLeft - (e.clientX - startX); };
    const end = (e) => {
      track.removeEventListener('pointermove', move);
      track.removeEventListener('pointerup', end);
      track.removeEventListener('pointercancel', end);
      const moved = startX - e.clientX;
      const wanted = Math.abs(moved) > 60 ? startFrame + Math.sign(moved) : startFrame;
      go(Math.min(figures.length - 1, Math.max(0, wanted)));
      setTimeout(() => track.classList.remove('dragging'), calm.matches ? 0 : 450);
    };
    track.addEventListener('pointermove', move);
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
  });

  select(0);
}

/* Changing the channel */

function setChrome(element, channel) {
  element.style.setProperty('--chrome', channel.style.getPropertyValue('--fg'));
  element.style.setProperty('--chrome-bg', channel.style.getPropertyValue('--bg'));
}

/* During a slide two channels are on screen, so each fixed element takes the colours of the one behind it. */
function paintChrome() {
  for (const element of [osd, remote]) {
    const y = scroller().scrollTop + element.offsetTop + element.offsetHeight / 2;
    setChrome(element, channels.findLast((c) => c.offsetTop <= y) ?? channels[0]);
  }
}

/* The tracker is absent when it is blocked or not loaded yet */
const track = (name, data) => window.umami?.track(name, data);

function activate(index) {
  if (index === current) return;
  const first = current === -1;
  current = index;
  const channel = channels[index];
  setChrome(document.documentElement, channel);
  document.querySelector('meta[name="theme-color"]').content = channel.style.getPropertyValue('--bg');
  document.querySelector('[data-go="-1"]').disabled = index === 0;
  document.querySelector('[data-go="1"]').disabled = index === channels.length - 1;
  channels.forEach((c, i) => c.querySelector('.media')?.sync(i === index));
  document.documentElement.classList.toggle('at-intro', index === 0);
  document.documentElement.classList.toggle('at-contact', channel.id === 'contact');
  clearTimeout(osdTimer);
  osd.classList.remove('big');
  osdText.textContent = pad(index + 1);
  if (!first) history.replaceState(null, '', index ? `#${channel.id}` : location.pathname + location.search);
}

function jump(index, top = channels[index].offsetTop) {
  scroller().scrollTo({ top, behavior: 'instant' });
  activate(index);
  paintChrome();
}

function endSlide() {
  clearTimeout(goalTimer);
  goal = null;
}

/* A neighbour slides in by scrolling. A distant channel slides in once, without the ones between. */
function tune(index, top = channels[index]?.offsetTop) {
  if (!channels[index]) return;
  const distance = Math.abs(top - scroller().scrollTop);
  if (calm.matches || distance < 2) return jump(index, top);
  if (distance <= Math.max(scroller().clientHeight, channels[current].offsetHeight) + 2) {
    goal = index;
    goalTop = top;
    clearTimeout(goalTimer);
    goalTimer = setTimeout(endSlide, 1200);
    scroller().scrollTo({ top, behavior: 'smooth' });
    return;
  }
  if (!document.startViewTransition) return jump(index, top);
  const root = document.documentElement;
  root.dataset.slide = top > scroller().scrollTop ? 'down' : 'up';
  const transition = document.startViewTransition(() => jump(index, top));
  slide = transition;
  transition.ready.catch(() => {});
  transition.finished.finally(() => { if (slide === transition) delete root.dataset.slide; });
}

const lowerEdge = (index) => channels[index].offsetTop + channels[index].offsetHeight - scroller().clientHeight;

/* The intro has two stops, the blue screen and the wall, before the next channel. */
function step(direction, fromEdge = false) {
  const from = goal ?? current;
  if (from === 0 && direction > 0 && intro.progress() < .9) intro.pull(1);
  else if (from === 0 && direction < 0) intro.pull(0);
  else if (direction < 0 && (from === 1 || fromEdge)) tune(from - 1, lowerEdge(from - 1));
  else tune(from + direction);
}

const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) activate(channels.indexOf(entry.target));
  }
}, { rootMargin: '-50% 0px -50% 0px' });

/* Keyboard */

let digits = '';
let digitTimer;

function typeDigit(key) {
  digits += key;
  showOsd(digits.padEnd(2, '–'), 1600);
  clearTimeout(digitTimer);
  const commit = () => {
    const index = Number(digits) - 1;
    digits = '';
    if (index === current || !channels[index]) showOsd(pad(current + 1), 300);
    else tune(index);
  };
  if (digits.length === 2) commit();
  else digitTimer = setTimeout(commit, 900);
}

addEventListener('keydown', (event) => {
  if (guide.open || event.ctrlKey || event.metaKey || event.altKey) return;
  const tall = current > 0 && channels[current].offsetHeight > scroller().clientHeight + 4;
  const { key } = event;
  if (/^\d$/.test(key)) typeDigit(key);
  else if ((key === 'ArrowDown' || key === 'PageDown') && !tall) step(1);
  else if ((key === 'ArrowUp' || key === 'PageUp') && !tall) step(-1);
  else if (key === 'ArrowRight') channels[current].querySelector('.media')?.step(1);
  else if (key === 'ArrowLeft') channels[current].querySelector('.media')?.step(-1);
  else return;
  event.preventDefault();
});

/* Mandatory snapping returns to the same channel after a short wheel move,
   so at the edge of a channel one wheel gesture goes to the neighbour. */

let wheelStart = 0;
let wheelTime = 0;
let wheelSize = 0;
let wheelFree = 0;

addEventListener('wheel', (event) => {
  if (guide.open || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const now = performance.now();
  const size = Math.abs(event.deltaY);
  // The tail of a trackpad gesture only gets weaker; a mouse notch keeps its full size.
  const fresh = now - wheelTime > 120 || (size >= 50 && size >= wheelSize);
  wheelTime = now;
  wheelSize = size;
  if (goal !== null || (wheelStart && (now - wheelStart < 650 || !fresh))) return event.preventDefault();
  wheelStart = 0;
  const box = channels[current].getBoundingClientRect();
  const down = event.deltaY > 0;
  const target = channels[current + (down ? 1 : -1)];
  if (down ? box.bottom > scroller().clientHeight + 2 : box.top < -2) {
    wheelFree = now;
    return;
  }
  if (!target) return;
  event.preventDefault();
  // A gesture that has just scrolled a tall channel to its edge stops there.
  if (now - wheelFree < 400) return;
  wheelStart = now;
  // Going up enters a channel taller than the view from its lower edge.
  step(down ? 1 : -1, true);
}, { passive: false });

/* One swipe goes to the next stop. Native snapping alone lets a swipe rest halfway through the intro. */

const SWIPE = 30;
let touch = null;

addEventListener('touchstart', (event) => {
  const [{ clientX: x, clientY: y }] = event.touches;
  touch = guide.open || event.touches.length > 1 || visualViewport?.scale > 1.01 ? null : { x, y, taken: false, done: false };
}, { passive: true });

addEventListener('touchmove', (event) => {
  if (!touch) return;
  const x = event.touches[0].clientX - touch.x;
  const y = event.touches[0].clientY - touch.y;
  const down = y < 0;
  if (!touch.taken) {
    // A finger trembles on the spot before it moves.
    if (Math.hypot(x, y) < 6) return;
    const box = channels[current].getBoundingClientRect();
    const inside = current > 0 && (down ? box.bottom > scroller().clientHeight + 2 : box.top < -2);
    const end = down ? current === channels.length - 1 : scroller().scrollTop < 2;
    if (Math.abs(x) >= Math.abs(y) || (goal === null && (inside || end))) {
      touch = null;
      return;
    }
    touch.taken = true;
  }
  if (event.cancelable) event.preventDefault();
  if (touch.done || Math.abs(y) < SWIPE) return;
  touch.done = true;
  if (goal === null) step(down ? 1 : -1, true);
}, { passive: false });

/* A channel longer than the screen scrolls inside before a swipe leaves it. */
const sizes = new ResizeObserver(() => {
  channels.forEach((c, i) => c.classList.toggle('tall', i > 0 && c.offsetHeight > scroller().clientHeight + 2));
});
channels.forEach((c) => sizes.observe(c));

/* Guide */

function buildGuide() {
  const list = document.querySelector('[data-guide-list]');
  channels.forEach((channel, i) => {
    const media = channel.querySelector('figure img, figure video');
    const item = document.createElement('li');
    const link = document.createElement('a');
    const thumb = document.createElement('span');
    const label = document.createElement('span');
    const number = document.createElement('span');
    link.href = `#${channel.id}`;
    thumb.className = 'thumb';
    label.className = 'label';
    thumb.style.cssText = channel.getAttribute('style');
    if (media) {
      const image = new Image();
      image.loading = 'lazy';
      image.alt = '';
      image.src = media.getAttribute('poster') || media.getAttribute('src');
      thumb.append(image);
    } else {
      const mark = document.createElement('b');
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = channel.dataset.mark;
      thumb.append(mark);
    }
    number.textContent = pad(i + 1);
    label.append(number, channel.dataset.title);
    link.append(thumb, label);
    link.addEventListener('click', (event) => {
      event.preventDefault();
      swapGuide(false, i);
    });
    item.append(link);
    list.append(item);
  });
}

function swapGuide(open, index) {
  const thumb = guide.querySelectorAll('.thumb')[index];
  const shot = channels[index].querySelector('figure.on');
  const change = () => {
    if (open) guide.showModal();
    else {
      guide.close();
      jump(index);
    }
  };
  if (!document.startViewTransition || calm.matches || !shot) return change();
  const [from, to] = open ? [shot, thumb] : [thumb, shot];
  from.style.viewTransitionName = 'shot';
  const transition = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    change();
    to.style.viewTransitionName = 'shot';
  });
  transition.finished.finally(() => { to.style.viewTransitionName = ''; });
}

/* Start */

document.querySelectorAll('.media').forEach(setupMedia);
buildGuide();
osd.hidden = remote.hidden = false;

remote.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.go) step(Number(button.dataset.go));
  else swapGuide(true, current);
});

const start = Math.max(0, channels.findIndex((c) => `#${c.id}` === location.hash));
activate(start);
channels.forEach((c) => observer.observe(c));
paintChrome();
// Scroll events of an element do not bubble, so they are caught on the way down.
addEventListener('scroll', () => {
  paintChrome();
  // Safari before 26 has no scrollend event.
  if (goal !== null && Math.abs(scroller().scrollTop - goalTop) < 2) endSlide();
}, { passive: true, capture: true });
addEventListener('resize', paintChrome);
addEventListener('scrollend', (event) => { if (!event.target.closest?.('.track')) endSlide(); }, { capture: true });

document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  const index = link ? channels.findIndex((c) => `#${c.id}` === link.getAttribute('href')) : -1;
  if (index < 0 || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  tune(index);
  channels[index].tabIndex = -1;
  channels[index].focus({ preventScroll: true });
});
document.addEventListener('click', (event) => {
  if (event.target.closest('a[href="#contact"]')) track('Contact me');
});
addEventListener('hashchange', () => tune(channels.findIndex((c) => `#${c.id}` === location.hash)));
document.addEventListener('visibilitychange', () => channels[current].querySelector('.media')?.sync(!document.hidden));
