(function() {
  const root = document.documentElement;
  const body = document.body;

  const storedTheme = localStorage.getItem('arkride_theme');
  if (storedTheme === 'dark') root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');

  const storedCollapsed = localStorage.getItem('arkride_sidebar_collapsed');
  if (storedCollapsed === '1') body.classList.add('sidebar-collapsed');

  const btnSidebar = document.getElementById('btnSidebarToggle');
  if (btnSidebar) {
    btnSidebar.addEventListener('click', () => {
      body.classList.toggle('sidebar-collapsed');
      localStorage.setItem('arkride_sidebar_collapsed', body.classList.contains('sidebar-collapsed') ? '1' : '0');
    });
  }

  const btnTheme = document.getElementById('btnThemeToggle');
  if (btnTheme) {
    btnTheme.addEventListener('click', () => {
      const isDark = root.getAttribute('data-theme') === 'dark';
      if (isDark) {
        root.removeAttribute('data-theme');
        localStorage.setItem('arkride_theme', 'light');
      } else {
        root.setAttribute('data-theme', 'dark');
        localStorage.setItem('arkride_theme', 'dark');
      }
    });
  }

  const path = window.location.pathname;
  for (const a of document.querySelectorAll('.sidebar a')) {
    if (a.getAttribute('href') === path) a.classList.add('active');
  }

  async function fetchJson(url, opts) {
    const res = await fetch(url, opts);
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) {
      const msg = (data && data.error) ? data.error : ('http_' + res.status);
      throw new Error(msg);
    }
    return data;
  }

  async function checkMasterSession() {
    try {
      const data = await fetchJson('/api/master/session');
      return !!(data && data.ok);
    } catch {
      return false;
    }
  }

  async function ensureAuth() {
    const need = body && body.getAttribute('data-requires-master') === '1';
    const isLogin = body && body.getAttribute('data-master-login') === '1';
    if (!need && !isLogin) return;

    const ok = await checkMasterSession();

    if (isLogin && ok) {
      const url = new URL(window.location.href);
      const rt = url.searchParams.get('return_to') || '/id-templates.html';
      window.location.replace(rt);
      return;
    }

    if (need && !ok) {
      const returnTo = window.location.pathname + window.location.search;
      window.location.replace('/master-login.html?return_to=' + encodeURIComponent(returnTo));
    }

    const masterBadge = document.getElementById('masterModeBadge');
    if (masterBadge) masterBadge.style.display = ok ? 'inline-flex' : 'none';

    const masterLogin = document.getElementById('masterLoginLink');
    if (masterLogin) {
      const returnTo = window.location.pathname + window.location.search;
      masterLogin.setAttribute('href', '/master-login.html?return_to=' + encodeURIComponent(returnTo));
    }

    const btnLogout = document.getElementById('btnMasterLogout');
    if (btnLogout) {
      btnLogout.style.display = ok ? 'inline-flex' : 'none';
      btnLogout.addEventListener('click', async () => {
        try {
          await fetch('/api/master/logout', { method: 'POST' });
        } finally {
          window.location.replace('/master-login.html');
        }
      });
    }
  }

  ensureAuth().catch(() => {});
})();
