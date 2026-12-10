(function () {
  async function bootSkillLensApp() {
    const slots = Array.from(document.querySelectorAll('[data-template]'));
    await Promise.all(
      slots.map(async (slot) => {
        const url = slot.getAttribute('data-template');
        const resp = await fetch(url, { cache: 'no-cache' });
        if (!resp.ok) {
          throw new Error('Failed to load template: ' + url + ' (' + resp.status + ')');
        }
        const html = await resp.text();
        slot.outerHTML = html;
      })
    );

    const deferredDomReady = [];
    const deferredWinLoad = [];
    const origDocAdd = document.addEventListener.bind(document);
    const origWinAdd = window.addEventListener.bind(window);

    document.addEventListener = function (type, listener, options) {
      if (type === 'DOMContentLoaded' && typeof listener === 'function') {
        deferredDomReady.push(listener);
        return;
      }
      return origDocAdd(type, listener, options);
    };

    window.addEventListener = function (type, listener, options) {
      if (type === 'DOMContentLoaded' && typeof listener === 'function') {
        deferredDomReady.push(listener);
        return;
      }
      if (type === 'load' && typeof listener === 'function') {
        deferredWinLoad.push(listener);
        return;
      }
      return origWinAdd(type, listener, options);
    };

    const scripts = [
      '/src/features/chatbot/ai-chat-prompts.js?v=20261209-v2',
      '/src/features/chatbot/chatbox-cv.js?v=20261204-v1',
      '/src/features/admin/admin-boot.js?v=20261202-v1',
      '/src/features/shared/core-state.js?v=20261202-v1',
      '/src/features/layout/router.js?v=20261204-v6',
      '/src/features/candidates/jobs-and-notifications.js?v=20261202-v1',
      '/src/features/employers/ranking.js?v=20261204-v1',
      '/src/features/dashboard/charts-and-shifts.js?v=20261206-v1',
      '/src/features/skills/soft-skills.js?v=20261203-v3',
      '/src/features/skills/industry-explore.js?v=20261204-v2',
      '/src/features/candidates/recommendation.js?v=20261204-v2',
      '/src/features/courses/catalog.js?v=20261202-v1',
      '/src/features/crawler/admin-crawler.js?v=20261202-v1',
      '/src/features/employers/job-modal-and-live-db.js?v=20261204-v8',
      '/src/features/auth/auth-and-guards.js?v=20261204-v2',
      '/src/features/employers/portal.js?v=20261204-v17',
      '/src/features/provider/portal-and-market.js?v=20261202-v1',
      '/src/features/courses/classroom-and-cert.js?v=20261202-v1',
      '/src/features/provider/courses-crud.js?v=20261202-v1',
      '/src/features/auth/profile-and-modals.js?v=20261209-v4',
      '/src/features/cv/cv-upload.js?v=20261206-v3',
      '/src/features/courses/zalopay-and-studio.js?v=20261202-v1',
      '/src/features/dashboard/filters-and-live-sync.js?v=20261206-v1',
      '/src/features/shared/u419-hero-title.js?v=20261204-v4',
      '/src/features/courses/marketplace.js?v=20261210-v2',
    ];

    for (const src of scripts) {
      await new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.async = false;
        s.onload = resolve;
        s.onerror = () => reject(new Error('Failed to load script: ' + src));
        document.body.appendChild(s);
      });
    }

    document.addEventListener = origDocAdd;
    window.addEventListener = origWinAdd;

    for (const fn of deferredDomReady) {
      try {
        fn.call(document, new Event('DOMContentLoaded'));
      } catch (err) {
        console.error('[template-loader] DOMContentLoaded handler error:', err);
      }
    }
    for (const fn of deferredWinLoad) {
      try {
        fn.call(window, new Event('load'));
      } catch (err) {
        console.error('[template-loader] load handler error:', err);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bootSkillLensApp().catch((err) => console.error('[template-loader]', err));
    });
  } else {
    bootSkillLensApp().catch((err) => console.error('[template-loader]', err));
  }
})();
