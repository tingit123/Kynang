/* Lucian UX/UI Prompt #419 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#419 */
(function () {
  const TARGET_SELECTORS = [
    '.page > .page-header .page-title',
    '.jobs-hero-title',
    '.rec-hero-title',
    '#recCardTitle',
    '#page-courses h1',
    '.emp-tab-view h1',
  ];

  function extractSegments(h1) {
    // Preserve highlighted <span> segments as gradient, plain text as normal
    const segments = [];
    const walk = (node, isGrad) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent;
        if (text && text.trim()) {
          text.trim().split(/\s+/).forEach((word) => {
            segments.push({ word, grad: isGrad });
          });
        }
        return;
      }
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.tagName === 'SVG' || node.tagName === 'IMG') return;
        const nextGrad = isGrad || (node.tagName === 'SPAN' && node.closest('h1') === h1 && node.parentElement === h1);
        Array.from(node.childNodes).forEach((child) => walk(child, nextGrad));
      }
    };

    // If h1 has multiple child <span>s and no non-empty direct text nodes (e.g. ranking-view.html),
    // only highlight the last <span> (or spans with an explicit accent color).
    const hasDirectText = Array.from(h1.childNodes).some(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0
    );
    const childSpans = Array.from(h1.children).filter((el) => el.tagName === 'SPAN');
    if (!hasDirectText && childSpans.length >= 2) {
      childSpans.forEach((sp, idx) => {
        const isGrad = idx === childSpans.length - 1;
        sp.textContent.trim().split(/\s+/).forEach((word) => {
          if (word) segments.push({ word, grad: isGrad });
        });
      });
    } else {
      Array.from(h1.childNodes).forEach((child) => {
        const isSpan = child.nodeType === Node.ELEMENT_NODE && child.tagName === 'SPAN';
        walk(child, isSpan);
      });
    }

    // Fallback: if no span was marked gradient, highlight the last 2 words (or last 1 if short)
    if (segments.length > 0 && !segments.some((s) => s.grad)) {
      const count = segments.length >= 4 ? 2 : 1;
      for (let i = segments.length - count; i < segments.length; i++) {
        segments[i].grad = true;
      }
    }
    return segments;
  }

  function buildU419Heading(h1, replayOnly) {
    if (!h1) return;
    if (!replayOnly && h1.dataset.u419Init === '1') return;

    let segments;
    if (h1.dataset.u419Segments) {
      segments = JSON.parse(h1.dataset.u419Segments);
    } else {
      segments = extractSegments(h1);
      if (!segments.length) return;
      h1.dataset.u419Segments = JSON.stringify(segments);
      h1.setAttribute('aria-label', segments.map((s) => s.word).join(' '));
    }

    h1.classList.add('u419-h1');
    if (h1.closest('#page-courses')) {
      h1.classList.add('u419-h1--on-dark');
    }

    h1.innerHTML = '';
    const ln = document.createElement('span');
    ln.className = 'ln';
    ln.setAttribute('aria-hidden', 'true');

    segments.forEach((seg, idx) => {
      const wrap = document.createElement('span');
      wrap.className = 'u419-w' + (seg.grad ? ' gr' : '');
      const inner = document.createElement('span');
      inner.textContent = seg.word;
      inner.style.setProperty('--i', idx);
      wrap.appendChild(inner);
      ln.appendChild(wrap);
      if (idx < segments.length - 1) {
        ln.appendChild(document.createTextNode(' '));
      }
    });

    h1.appendChild(ln);
    h1.dataset.u419Init = '1';

    const sub = h1.parentElement && h1.parentElement.querySelector('.page-sub, .jobs-hero-sub, .rec-hero-sub');
    if (sub) {
      sub.classList.remove('u419-sub-rv');
      void sub.offsetWidth;
      sub.classList.add('u419-sub-rv');
    }
  }

  function applyAllU419() {
    document.querySelectorAll(TARGET_SELECTORS.join(',')).forEach((h1) => buildU419Heading(h1, false));
  }

  function observePageSwitches() {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'class') {
          const page = m.target;
          if (page.classList.contains('page') && page.classList.contains('active')) {
            page.querySelectorAll(TARGET_SELECTORS.join(',')).forEach((h1) => buildU419Heading(h1, true));
          }
        }
      }
    });
    document.querySelectorAll('.page').forEach((page) => {
      observer.observe(page, { attributes: true, attributeFilter: ['class'] });
    });
  }

  window.replayU419InContainer = function (container) {
    if (!container) return;
    container.querySelectorAll(TARGET_SELECTORS.join(',')).forEach((h1) => buildU419Heading(h1, true));
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      applyAllU419();
      observePageSwitches();
    });
  } else {
    applyAllU419();
    observePageSwitches();
  }
})();
