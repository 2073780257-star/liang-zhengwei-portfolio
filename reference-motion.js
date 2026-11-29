(function () {
  'use strict';

  const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const body = document.body;
  if (!body) return;

  body.classList.add('motion-ready');
  if (!reduceMotion) body.classList.add('motion-loading');

  const progress = document.createElement('div');
  progress.className = 'scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  body.prepend(progress);

  // The recorded reference site uses a short dark wordmark intro before the
  // page settles into its light layout. Recreate that rhythm on the homepage.
  const homepage = document.querySelector('.homepage-hero');
  if (homepage && !reduceMotion) {
    const preloader = document.createElement('div');
    preloader.className = 'reference-preloader';
    preloader.setAttribute('aria-hidden', 'true');
    preloader.innerHTML = '<div class="preloader-wordmark"><span class="preloader-shadow">影像 × 界面</span><span class="preloader-main">影像 × 界面</span><i>LIANG ZHENGWEI / VISUAL DESIGN</i></div>';
    body.appendChild(preloader);
    window.setTimeout(() => {
      body.classList.add('reference-hero-ready');
      preloader.classList.add('is-done');
      window.setTimeout(() => preloader.remove(), 900);
    }, 1550);
  }

  // The wordmark in the recording is a live pointer surface. Glyphs lean and
  // stretch around the cursor while an orange paint-like echo trails behind.
  if (homepage && !reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    const title = homepage.querySelector('.hero-figma-title');
    if (title) {
      const glyphs = [...title.querySelectorAll('.wordmark-char, .wordmark-cross')];
      const trail = document.createElement('span');
      trail.className = 'wordmark-pointer-trail';
      trail.setAttribute('aria-hidden', 'true');
      title.appendChild(trail);
      const echoes = [0, 1, 2].map((index) => {
        const echo = document.createElement('span');
        echo.className = `wordmark-echo wordmark-echo-${index + 1}`;
        echo.textContent = '影像 × 界面';
        echo.setAttribute('aria-hidden', 'true');
        title.appendChild(echo);
        return { el: echo, x: 0, y: 0 };
      });
      let pointer = { x: 0, y: 0, inside: false };
      let current = { x: 0, y: 0 };
      let raf = 0;
      const update = () => {
        const rect = title.getBoundingClientRect();
        const targetX = pointer.x - rect.left;
        const targetY = pointer.y - rect.top;
        current.x += (targetX - current.x) * 0.18;
        current.y += (targetY - current.y) * 0.18;
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        const normalizedX = (current.x - centerX) / Math.max(1, rect.width / 2);
        const normalizedY = (current.y - centerY) / Math.max(1, rect.height / 2);
        const strength = pointer.inside ? Math.min(1, Math.abs(normalizedX) + Math.abs(normalizedY) * 0.45) : 0;
        glyphs.forEach((glyph, index) => {
          const glyphRect = glyph.getBoundingClientRect();
          const glyphCenter = glyphRect.left + glyphRect.width / 2 - rect.left;
          const distance = Math.abs(current.x - glyphCenter);
          const influence = pointer.inside ? Math.max(0, 1 - distance / (rect.width * 0.28)) : 0;
          const direction = current.x > glyphCenter ? -1 : 1;
          const x = direction * influence * (7 + strength * 11);
          const y = -normalizedY * influence * 16;
          const rotate = normalizedX * influence * -10;
          const scaleY = 1 + influence * 0.14;
          if (pointer.inside) {
            glyph.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rotate}deg) scale(${1 + influence * 0.09}, ${scaleY})`;
            glyph.style.textShadow = `${-2 - normalizedX * influence * 12}px ${2 + influence * 4}px 0 rgba(255,82,41,${0.16 + influence * 0.52})`;
          } else {
            glyph.style.removeProperty('transform');
            glyph.style.removeProperty('text-shadow');
          }
        });
        echoes.forEach((echo, index) => {
          const lag = (index + 1) * 0.12;
          echo.x += (current.x - echo.x) * (0.1 - index * 0.018);
          echo.y += (current.y - echo.y) * (0.1 - index * 0.018);
          const xPercent = Math.max(0, Math.min(100, (echo.x / Math.max(1, rect.width)) * 100));
          const spread = 7 + index * 4;
          echo.el.style.opacity = pointer.inside ? `${0.22 - index * 0.045}` : '0';
          echo.el.style.clipPath = `inset(0 ${Math.max(0, 100 - xPercent - spread)}% 0 ${Math.max(0, xPercent - spread)}%)`;
          echo.el.style.transform = `translate3d(${(index + 1) * -normalizedX * 16}px, ${normalizedY * 8}px, 0) skewX(${normalizedX * -8}deg)`;
          echo.el.style.setProperty('--echo-lag', `${lag}s`);
        });
        trail.style.opacity = pointer.inside ? `${0.25 + strength * 0.5}` : '0';
        trail.style.transform = `translate3d(${current.x - 100}px, ${current.y - 28}px, 0) rotate(${normalizedX * -13}deg) scaleX(${1 + strength * 0.7})`;
        raf = requestAnimationFrame(update);
      };
      title.addEventListener('pointerenter', (event) => {
        pointer.inside = true;
        pointer.x = event.clientX;
        pointer.y = event.clientY;
      });
      title.addEventListener('pointermove', (event) => {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
      }, { passive: true });
      title.addEventListener('pointerleave', () => { pointer.inside = false; });
      update();
      window.addEventListener('pagehide', () => cancelAnimationFrame(raf), { once: true });
    }
  }

  const revealSelectors = [
    '.figma-head', '.project-row', '.profile-card', '.skill-card', '.manifest-panel',
    '.detail-hero', '.detail-visual', '.detail-overview', '.detail-process', '.detail-result',
    '.guest-panel', '.contact-layout', '.dark-cta', '.page-footer',
    '.manifest-grid', '.about-grid', '.project', '.steps > div', '.board', '.contact-inner'
  ];
  const revealItems = [];
  revealSelectors.forEach((selector) => {
    document.querySelectorAll(selector).forEach((el) => {
      if (!el.classList.contains('motion-reveal')) {
        el.classList.add('motion-reveal');
        revealItems.push(el);
      }
    });
  });

  if (reduceMotion) {
    body.classList.remove('motion-loading');
    revealItems.forEach((el) => el.classList.add('is-visible'));
  } else {
    const observer = new IntersectionObserver((entries, io) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    revealItems.forEach((el, index) => {
      el.style.setProperty('--reveal-delay', `${Math.min(index * 45, 260)}ms`);
      observer.observe(el);
    });
  }

  function updateProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
  }
  updateProgress();
  window.addEventListener('scroll', updateProgress, { passive: true });
  window.addEventListener('resize', updateProgress, { passive: true });

  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    const orb = document.createElement('div');
    orb.className = 'cursor-orb';
    orb.setAttribute('aria-hidden', 'true');
    body.appendChild(orb);
    let orbX = -100, orbY = -100, targetX = -100, targetY = -100;
    window.addEventListener('pointermove', (event) => {
      targetX = event.clientX;
      targetY = event.clientY;
      orb.classList.add('is-active');
    }, { passive: true });
    const tick = () => {
      orbX += (targetX - orbX) * 0.16;
      orbY += (targetY - orbY) * 0.16;
      orb.style.transform = `translate3d(${orbX}px, ${orbY}px, 0)`;
      requestAnimationFrame(tick);
    };
    tick();
  }

  const magnetic = document.querySelectorAll('.dark-cta, .mail, .scroll, .contact-form button, .guestbook button, .page-footer a, .work-head > a');
  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    magnetic.forEach((el) => {
      el.dataset.magnetic = 'true';
      el.addEventListener('pointermove', (event) => {
        const rect = el.getBoundingClientRect();
        const x = (event.clientX - rect.left - rect.width / 2) * 0.12;
        const y = (event.clientY - rect.top - rect.height / 2) * 0.12;
        el.style.setProperty('--mag-x', `${x}px`);
        el.style.setProperty('--mag-y', `${y}px`);
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--mag-x', '0px');
        el.style.setProperty('--mag-y', '0px');
      });
    });
  }

  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('.project-row, .project').forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const rect = card.getBoundingClientRect();
        const rotateY = ((event.clientX - rect.left) / rect.width - 0.5) * 3;
        const rotateX = ((event.clientY - rect.top) / rect.height - 0.5) * -2;
        card.style.setProperty('--tilt-x', `${rotateX}deg`);
        card.style.setProperty('--tilt-y', `${rotateY}deg`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--tilt-x', '0deg');
        card.style.setProperty('--tilt-y', '0deg');
      });
    });
  }

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const target = document.querySelector(link.getAttribute('href'));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      history.replaceState(null, '', link.getAttribute('href'));
    });
  });

  document.querySelectorAll('a[href$=".html"]').forEach((link) => {
    link.addEventListener('click', (event) => {
      if (reduceMotion || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank') return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      event.preventDefault();
      body.classList.add('motion-exit');
      window.setTimeout(() => { window.location.href = link.href; }, 220);
    });
  });

  window.requestAnimationFrame(() => body.classList.remove('motion-loading'));
})();

