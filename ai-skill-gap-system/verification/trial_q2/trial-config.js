// Injected only by isolated Nginx. The original Dashboard file is served unchanged.
(() => {
  const requested = new URL(location.href).searchParams.get('trial_mode');
  window.SKILLLED_TRIAL_MODE = ['scenario','jp_target'].includes(requested) ? requested : 'baseline';
  localStorage.setItem('skillled.reportingPeriod', '2026_Q2');
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(raw, location.href);
    if (url.pathname.startsWith('/api/dashboard')) {
      url.searchParams.set('trial_mode', window.SKILLLED_TRIAL_MODE);
      if (!/\/(periods|datasets|reporting-datasets)$/.test(url.pathname)) url.searchParams.set('period', '2026_Q2');
      return originalFetch(input instanceof Request ? new Request(url, input) : url.href, {...init, cache:'no-store'});
    }
    return originalFetch(input, init);
  };
})();
