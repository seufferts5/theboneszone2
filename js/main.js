/* The Bones Zone — main.js */

// ── ACTIVE NAV ──────────────────────────────────────────────
(function () {
  const path = window.location.pathname;
  document.querySelectorAll('.nav-links a').forEach(a => {
    const href = a.getAttribute('href');
    if (!href) return;
    const isRoot = href === 'index.html' || href === './index.html' || href === '/';
    if (isRoot && (path === '/' || path.endsWith('index.html'))) {
      a.classList.add('active');
    } else if (!isRoot && path.includes(href.replace('.html', ''))) {
      if (path.includes('film')) a.classList.add('active-film');
      else if (path.includes('book')) a.classList.add('active-book');
      else a.classList.add('active');
    }
  });
})();

// ── FILTER CARDS ────────────────────────────────────────────
function initFilters() {
  const btns  = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('.card[data-type]');
  if (!btns.length) return;

  btns.forEach(btn => {
    btn.addEventListener('click', () => {
      btns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const filter = btn.dataset.filter;
      cards.forEach(card => {
        const show = filter === 'all' || card.dataset.type === filter;
        card.style.display = show ? '' : 'none';
      });
    });
  });
}

// ── ANIMATE STAT BARS ON SCROLL ─────────────────────────────
function initStatBars() {
  const fills = document.querySelectorAll('.stat-fill[data-pct]');
  if (!fills.length) return;

  // set initial width to 0
  fills.forEach(f => { f.style.width = '0%'; });

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const el = entry.target;
        requestAnimationFrame(() => {
          el.style.width = el.dataset.pct + '%';
        });
        observer.unobserve(el);
      }
    });
  }, { threshold: 0.2 });

  fills.forEach(f => observer.observe(f));
}

// ── STAGGER CARD ANIMATIONS ──────────────────────────────────
function initCardStagger() {
  const cards = document.querySelectorAll('.card.animate-in');
  cards.forEach((card, i) => {
    card.style.animationDelay = (i * 0.06) + 's';
  });
}

// ── SCREENSHOT CAROUSEL ──────────────────────────────────────
// One row of screenshots; ‹ › page through the rest. Arrows only show
// when there is more to see in that direction. Call again after filling.
function initScreenshotCarousels() {
  document.querySelectorAll('.screenshots-carousel').forEach(carousel => {
    const track = carousel.querySelector('.screenshots-grid');
    if (!carousel.dataset.ready) {
      carousel.dataset.ready = '1';
      const update = () => {
        const max = track.scrollWidth - track.clientWidth;
        carousel.classList.toggle('can-prev', track.scrollLeft > 4);
        carousel.classList.toggle('can-next', track.scrollLeft < max - 4);
      };
      carousel._update = update;
      carousel.querySelector('.carousel-prev').addEventListener('click', () =>
        track.scrollBy({ left: -track.clientWidth, behavior: 'smooth' }));
      carousel.querySelector('.carousel-next').addEventListener('click', () =>
        track.scrollBy({ left: track.clientWidth, behavior: 'smooth' }));
      track.addEventListener('scroll', update, { passive: true });
      // Re-measure when the row becomes visible or changes size — it's filled
      // while the page is still hidden, when every width reads as 0
      if ('ResizeObserver' in window) new ResizeObserver(update).observe(track);
      else window.addEventListener('resize', update);
    }
    carousel._update();
  });
}
document.addEventListener('DOMContentLoaded', initScreenshotCarousels);

// Scroll a carousel row so the given screenshot is in view
function revealScreenshot(img) {
  const item  = img.closest('.screenshot-item');
  const track = item && item.parentElement;
  if (!track || track.scrollWidth <= track.clientWidth) return;
  const left = item.offsetLeft - track.offsetLeft;
  if (left < track.scrollLeft || left + item.offsetWidth > track.scrollLeft + track.clientWidth + 1) {
    track.scrollTo({ left, behavior: 'auto' });
  }
}

// ── SCREENSHOT LIGHTBOX ──────────────────────────────────────
// Click any .screenshot-item img to view it full size; arrows/← → step through its grid
(function () {
  let box, imgEl, countEl, images = [], index = 0;

  function build() {
    box = document.createElement('div');
    box.className = 'lightbox';
    box.hidden = true;
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.innerHTML = `
      <button class="lightbox-close" aria-label="Close">✕</button>
      <button class="lightbox-nav lightbox-prev" aria-label="Previous">‹</button>
      <img class="lightbox-img" alt="">
      <button class="lightbox-nav lightbox-next" aria-label="Next">›</button>
      <span class="lightbox-count mono"></span>`;
    document.body.appendChild(box);
    imgEl   = box.querySelector('.lightbox-img');
    countEl = box.querySelector('.lightbox-count');
    box.querySelector('.lightbox-close').addEventListener('click', close);
    box.querySelector('.lightbox-prev').addEventListener('click', () => step(-1));
    box.querySelector('.lightbox-next').addEventListener('click', () => step(1));
    box.addEventListener('click', e => { if (e.target === box) close(); });
  }

  function show() {
    imgEl.src = images[index].dataset.full || images[index].src;
    imgEl.alt = images[index].alt;
    const multi = images.length > 1;
    box.classList.toggle('single', !multi);
    countEl.textContent = multi ? `${index + 1} / ${images.length}` : '';
  }

  function step(dir) {
    index = (index + dir + images.length) % images.length;
    show();
  }

  function open(img) {
    if (!box) build();
    images = [...img.closest('.screenshots-grid').querySelectorAll('.screenshot-item img')];
    index  = images.indexOf(img);
    show();
    box.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function close() {
    box.hidden = true;
    document.body.style.overflow = '';
    revealScreenshot(images[index]); // leave the row on the last one viewed
  }

  document.addEventListener('click', e => {
    const img = e.target.closest('.screenshot-item img');
    if (img && img.closest('.screenshots-grid')) open(img);
  });
  document.addEventListener('keydown', e => {
    if (!box || box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft'  && images.length > 1) step(-1);
    else if (e.key === 'ArrowRight' && images.length > 1) step(1);
  });
})();

// ── SERVICE WORKER (image cache) ─────────────────────────────
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

// ── INIT ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initFilters();
  initStatBars();
  initCardStagger();
});
