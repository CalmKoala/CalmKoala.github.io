(() => {
  const root = document.documentElement;
  let cfg = {};
  try {
    cfg = JSON.parse(document.getElementById('ck-config')?.textContent || '{}');
  } catch {}

  const searchPath = cfg.searchPath || '/search.xml';
  const searchHint = cfg.searchHint || '輸入關鍵字即時搜尋全站文章';
  const searchEmpty = cfg.searchEmpty || '找不到符合的文章';
  const codeCopyEnabled = cfg.codeCopy !== false;
  const codeCopyLabel = cfg.codeCopyLabel || '複製';
  const codeCopiedLabel = cfg.codeCopiedLabel || '已複製 ✓';
  const codeLanguageEnabled = cfg.codeLanguage !== false;
  const codeFoldEnabled = Boolean(cfg.codeFold);
  const codeFoldHeight = Number(cfg.codeFoldHeight) || 500;
  const codeFoldLabel = cfg.codeFoldLabel || '展開程式碼';
  const headingAnchorEnabled = cfg.headingAnchor !== false;
  const outdatedEnabled = cfg.outdatedEnable !== false;
  const outdatedDays = Number(cfg.outdatedDays) || 365;
  const outdatedPrefix = cfg.outdatedPrefix || '本文最後更新於 ';
  const outdatedSuffix = cfg.outdatedSuffix || '，部分工具版本或操作步驟可能已有變動。';
  const imageZoomEnabled = cfg.imageZoom !== false;
  const imageCaptionEnabled = cfg.imageCaption !== false;
  const readingProgressEnabled = cfg.readingProgress !== false;
  const back2topEnabled = cfg.back2top !== false;
  const back2topPercent = cfg.back2topPercent !== false;
  const shareCopiedLabel = cfg.shareCopiedLabel || '已複製連結 ✓';
  const shareMdCopiedLabel = cfg.shareMdCopiedLabel || '已複製 Markdown ✓';
  const mermaidEnabled = cfg.mermaidEnable !== false;
  const mermaidCdn = cfg.mermaidCdn || 'https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.esm.min.mjs';
  const mermaidThemeLight = cfg.mermaidThemeLight || 'neutral';
  const mermaidThemeDark = cfg.mermaidThemeDark || 'dark';
  const panguEnabled = cfg.panguEnable !== false;
  const panguCdn = cfg.panguCdn || 'https://cdnjs.cloudflare.com/ajax/libs/pangu/7.2.1/pangu.umd.js';
  const quicklinkEnabled = Boolean(cfg.quicklinkEnable);
  const quicklinkCdn = cfg.quicklinkCdn || 'https://cdnjs.cloudflare.com/ajax/libs/quicklink/3.0.2/quicklink.umd.js';
  const quicklinkDelay = cfg.quicklinkDelay !== false;
  const quicklinkTimeout = Number(cfg.quicklinkTimeout) || 3000;
  const announcementKey = cfg.announcementKey || '';

  // 0. Announcement bar dismiss
  const annBar = document.getElementById('ck-announcement');
  const annClose = document.getElementById('ck-announcement-close');
  if (annBar && announcementKey) {
    try {
      if (sessionStorage.getItem(announcementKey) === '1') annBar.hidden = true;
    } catch {}
    if (annClose) {
      annClose.addEventListener('click', () => {
        annBar.hidden = true;
        try { sessionStorage.setItem(announcementKey, '1'); } catch {}
      });
    }
  }

  // 1. Light / Dark theme toggle
  const getTheme = () => (root.dataset.theme === 'dark' ? 'dark' : 'light');
  const applyTheme = (next) => {
    root.dataset.theme = next;
    try { localStorage.setItem('ck-theme', next); } catch {}
    const giscusFrame = document.querySelector('iframe.giscus-frame');
    if (giscusFrame && giscusFrame.contentWindow) {
      giscusFrame.contentWindow.postMessage(
        { giscus: { setConfig: { theme: next === 'dark' ? 'dark_dimmed' : 'light' } } },
        'https://giscus.app',
      );
    }
    renderMermaidDiagrams();
  };

  const themeBtn = document.getElementById('ck-theme-toggle');
  if (themeBtn && cfg.darkModeEnable !== false) {
    themeBtn.addEventListener('click', () => {
      applyTheme(getTheme() === 'dark' ? 'light' : 'dark');
    });
  }

  // 2. Mobile menu toggle
  const menuBtn = document.getElementById('ck-menu-toggle');
  const mobileNav = document.getElementById('ck-mobile-nav');
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', () => {
      const open = mobileNav.hidden;
      mobileNav.hidden = !open;
      menuBtn.setAttribute('aria-expanded', String(open));
    });
  }

  // 3. Reading progress bar & Back2Top
  const progressBar = document.getElementById('ck-reading-progress');
  const back2topBtn = document.getElementById('ck-back2top');
  const back2topPct = document.getElementById('ck-back2top-pct');
  if ((progressBar && readingProgressEnabled) || (back2topBtn && back2topEnabled)) {
    const updateScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      if (progressBar && readingProgressEnabled) progressBar.style.width = `${pct}%`;
      if (back2topBtn && back2topEnabled) {
        back2topBtn.classList.toggle('is-visible', window.scrollY > 300);
        if (back2topPct && back2topPercent) back2topPct.textContent = `${Math.round(pct)}%`;
      }
    };
    window.addEventListener('scroll', updateScroll, { passive: true });
    updateScroll();
  }

  if (back2topBtn && back2topEnabled) {
    back2topBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // 4. Sticky TOC active heading highlight
  const tocNav = document.getElementById('ck-toc-nav');
  if (tocNav) {
    const tocLinks = [...tocNav.querySelectorAll('a[href^="#"]')];
    const targets = tocLinks
      .map((a) => {
        const id = decodeURIComponent(a.getAttribute('href').slice(1));
        const el = document.getElementById(id);
        return el ? { a, el } : null;
      })
      .filter(Boolean);

    if (targets.length) {
      const setActive = (activeLink) => {
        for (const { a } of targets) a.classList.toggle('is-active', a === activeLink);
      };
      const onScroll = () => {
        let current = targets[0].a;
        for (const { a, el } of targets) {
          if (el.getBoundingClientRect().top <= 120) current = a;
        }
        setActive(current);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }
  }

  // 4b. Heading anchor 1-click copy link
  if (headingAnchorEnabled) {
    for (const h of document.querySelectorAll('.ck-prose h2[id], .ck-prose h3[id], .ck-prose h4[id]')) {
      const a = document.createElement('a');
      a.className = 'ck-heading-anchor';
      a.href = `#${encodeURIComponent(h.id)}`;
      a.textContent = '#';
      a.title = '複製此段連結';
      a.setAttribute('aria-label', `複製「${h.textContent.trim()}」段落連結`);
      a.addEventListener('click', async (e) => {
        e.preventDefault();
        const url = `${location.origin}${location.pathname}#${encodeURIComponent(h.id)}`;
        try { await navigator.clipboard.writeText(url); } catch {}
        history.replaceState(null, '', `#${encodeURIComponent(h.id)}`);
        a.classList.add('is-copied');
        a.textContent = '✓';
        setTimeout(() => {
          a.classList.remove('is-copied');
          a.textContent = '#';
        }, 1500);
      });
      h.appendChild(a);
    }
  }

  // 4c. Outdated post notice (evaluated against visitor's current date)
  const outdatedBox = document.getElementById('ck-outdated-notice');
  if (outdatedBox && outdatedEnabled && outdatedDays > 0) {
    const dateStr = outdatedBox.dataset.outdatedDate;
    const ts = dateStr ? Date.parse(dateStr) : NaN;
    if (!Number.isNaN(ts)) {
      const elapsedDays = Math.floor((Date.now() - ts) / 86400000);
      if (elapsedDays >= outdatedDays) {
        outdatedBox.textContent = `${outdatedPrefix}${dateStr}${outdatedSuffix}`;
        outdatedBox.hidden = false;
      }
    }
  }

  // 5. Code block language badge, copy button, and optional fold
  for (const block of document.querySelectorAll('.ck-prose figure.highlight, .ck-prose > pre:not(.mermaid-block)')) {
    const codeEl = block.querySelector('.code pre') || block.querySelector('code') || block;

    if (codeLanguageEnabled && block.tagName === 'FIGURE') {
      const lang = [...block.classList].find((c) => c !== 'highlight' && c !== 'plaintext' && c !== 'plain');
      if (lang) {
        const badge = document.createElement('span');
        badge.className = 'ck-code-lang';
        badge.textContent = lang;
        block.appendChild(badge);
      }
    }

    if (codeCopyEnabled) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ck-code-copy';
      btn.textContent = codeCopyLabel;
      btn.addEventListener('click', async () => {
        const text = codeEl.innerText || codeEl.textContent || '';
        try { await navigator.clipboard.writeText(text); } catch {}
        btn.classList.add('is-copied');
        btn.textContent = codeCopiedLabel;
        setTimeout(() => {
          btn.classList.remove('is-copied');
          btn.textContent = codeCopyLabel;
        }, 1800);
      });
      block.appendChild(btn);
    }

    if (codeFoldEnabled && block.offsetHeight > codeFoldHeight) {
      const table = block.querySelector('table') || codeEl;
      table.classList.add('ck-code-folded');
      table.style.maxHeight = `${codeFoldHeight}px`;
      const expand = document.createElement('button');
      expand.type = 'button';
      expand.className = 'ck-code-expand';
      expand.textContent = codeFoldLabel;
      expand.addEventListener('click', () => {
        table.classList.remove('ck-code-folded');
        table.style.maxHeight = '';
        expand.remove();
      });
      block.appendChild(expand);
    }
  }

  // 6. Share copy link & copy Markdown buttons + Archive category filter
  for (const btn of document.querySelectorAll('.post-copy-link')) {
    btn.addEventListener('click', async () => {
      const url = btn.dataset.url || location.href;
      const label = btn.querySelector('span');
      const prev = label.textContent;
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        const input = document.createElement('input');
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      btn.classList.add('is-copied');
      label.textContent = shareCopiedLabel;
      setTimeout(() => {
        btn.classList.remove('is-copied');
        label.textContent = prev;
      }, 2000);
    });
  }

  for (const btn of document.querySelectorAll('.post-copy-md')) {
    btn.addEventListener('click', async () => {
      const mdUrl = btn.dataset.mdUrl;
      const label = btn.querySelector('span');
      const prev = label.textContent;
      if (!mdUrl) return;
      try {
        const res = await fetch(mdUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        btn.classList.add('is-copied');
        label.textContent = shareMdCopiedLabel;
        setTimeout(() => {
          btn.classList.remove('is-copied');
          label.textContent = prev;
        }, 2000);
      } catch {
        label.textContent = '取得失敗';
        setTimeout(() => { label.textContent = prev; }, 2000);
      }
    });
  }

  const filterChips = [...document.querySelectorAll('.ck-filter-chip[data-filter-cat]')];
  if (filterChips.length) {
    const sections = [...document.querySelectorAll('.ck-archive-year[data-year]')];
    const yearLinks = [...document.querySelectorAll('.ck-archive-year-link[data-year-link]')];
    filterChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        const target = chip.dataset.filterCat;
        filterChips.forEach((c) => c.classList.toggle('is-active', c === chip));
        sections.forEach((sec) => {
          let visibleCount = 0;
          sec.querySelectorAll('li[data-cat]').forEach((li) => {
            const show = target === '__all__' || li.dataset.cat === target;
            li.hidden = !show;
            if (show) visibleCount++;
          });
          sec.hidden = visibleCount === 0;
          const link = yearLinks.find((a) => a.dataset.yearLink === sec.dataset.year);
          if (link) link.hidden = visibleCount === 0;
        });
      });
    });
  }

  // 7. Image figure captions & lightbox
  if (imageCaptionEnabled) {
    const proseEl = document.querySelector('.ck-prose');
    for (const img of document.querySelectorAll('.ck-prose img')) {
      if (img.closest('.mermaid') || img.closest('figure')) continue;
      const alt = (img.getAttribute('alt') || '').trim();
      if (!alt || /\.(png|jpe?g|webp|gif|svg)$/i.test(alt)) continue;
      const parent = img.parentElement;
      const p = img.closest('p');
      let targetToReplace = null;
      let innerNode = img;
      if (p) {
        const isDirect = parent === p || (parent.tagName === 'A' && parent.parentElement === p && parent.textContent.trim() === '');
        if (!isDirect) continue;
        const hasExtraContent = [...p.childNodes].some((n) => {
          if (n === img || n === parent) return false;
          if (n.nodeType === 3 && !n.textContent.trim()) return false;
          return true;
        });
        if (hasExtraContent) continue;
        targetToReplace = p;
        innerNode = parent === p ? img : parent;
      } else if (parent === proseEl || (parent?.tagName === 'A' && parent.parentElement === proseEl && parent.textContent.trim() === '')) {
        targetToReplace = parent === proseEl ? img : parent;
        innerNode = targetToReplace;
      } else {
        continue;
      }
      const fig = document.createElement('figure');
      fig.className = 'ck-figure';
      const cap = document.createElement('figcaption');
      cap.className = 'ck-figcaption';
      cap.textContent = alt;
      targetToReplace.replaceWith(fig);
      fig.appendChild(innerNode);
      fig.appendChild(cap);
    }
  }

  const lightbox = document.getElementById('ck-lightbox');
  const lightboxImg = document.getElementById('ck-lightbox-img');
  if (lightbox && lightboxImg && imageZoomEnabled) {
    for (const img of document.querySelectorAll('.ck-prose img')) {
      if (img.closest('.mermaid')) continue;
      img.addEventListener('click', () => {
        lightboxImg.src = img.currentSrc || img.src;
        lightboxImg.alt = img.alt || '';
        lightbox.hidden = false;
        lightbox.setAttribute('aria-hidden', 'false');
      });
    }
    lightbox.addEventListener('click', () => {
      lightbox.hidden = true;
      lightbox.setAttribute('aria-hidden', 'true');
      lightboxImg.src = '';
    });
  }

  // 8. Lazy-load Mermaid when needed
  let mermaidPromise = null;
  async function renderMermaidDiagrams() {
    if (!mermaidEnabled) return;
    const nodes = [...document.querySelectorAll('.ck-prose .mermaid')];
    if (!nodes.length) return;
    for (const n of nodes) {
      if (!n.dataset.source) n.dataset.source = n.textContent;
    }
    if (!mermaidPromise) {
      mermaidPromise = import(mermaidCdn).then((mod) => mod.default);
    }
    try {
      const mermaid = await mermaidPromise;
      mermaid.initialize({
        startOnLoad: false,
        theme: getTheme() === 'dark' ? mermaidThemeDark : mermaidThemeLight,
        securityLevel: 'loose',
      });
      for (const n of nodes) {
        n.removeAttribute('data-processed');
        n.textContent = n.dataset.source;
      }
      await mermaid.run({ nodes });
    } catch {}
  }
  renderMermaidDiagrams();

  // 9. Lazy-load giscus on intersection
  const giscusBox = document.querySelector('.giscus-container[data-giscus]');
  if (giscusBox) {
    const loadGiscus = () => {
      if (giscusBox.dataset.loaded) return;
      giscusBox.dataset.loaded = '1';
      let attrs = {};
      try { attrs = JSON.parse(giscusBox.dataset.giscus || '{}'); } catch {}
      attrs['data-theme'] = getTheme() === 'dark' ? 'dark_dimmed' : 'light';
      const script = document.createElement('script');
      script.src = 'https://giscus.app/client.js';
      script.async = true;
      for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v);
      giscusBox.appendChild(script);
    };
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          loadGiscus();
        }
      }, { rootMargin: '250px' });
      io.observe(giscusBox);
    } else {
      loadGiscus();
    }
  }

  // 10. Command-palette search (Cmd/Ctrl+K)
  const searchModal = document.getElementById('ck-search-modal');
  const searchBtn = document.getElementById('ck-search-btn');
  const searchInput = document.getElementById('ck-search-input');
  const searchResults = document.getElementById('ck-search-results');
  let searchEntries = null;
  let selectedIdx = -1;

  const escHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const highlightTerms = (text, terms) => {
    const safe = escHtml(text);
    if (!terms.length) return safe;
    const pattern = [...terms]
      .sort((a, b) => b.length - a.length)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('|');
    if (!pattern) return safe;
    return safe.replace(new RegExp(`(${pattern})`, 'gi'), '<mark>$1</mark>');
  };

  async function ensureSearchData() {
    if (searchEntries) return searchEntries;
    const res = await fetch(searchPath);
    const xml = new DOMParser().parseFromString(await res.text(), 'application/xml');
    searchEntries = [...xml.querySelectorAll('entry')].map((entry) => {
      const title = entry.querySelector('title')?.textContent?.trim() || '';
      const urlEl = entry.querySelector('url') || entry.querySelector('link');
      const rawUrl = urlEl?.getAttribute('href') || urlEl?.textContent?.trim() || '/';
      const url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `/${rawUrl.replace(/^\/+/, '')}`;
      const content = (entry.querySelector('content')?.textContent || '').replace(/\s+/g, ' ').trim();
      const categories = [...new Set([...entry.querySelectorAll('categories > category')].map((c) => c.textContent?.trim()).filter(Boolean))];
      const tags = [...new Set([...entry.querySelectorAll('tags > tag')].map((t) => t.textContent?.trim()).filter(Boolean))];
      return {
        title,
        url,
        content,
        categories,
        tags,
        titleLower: title.toLowerCase(),
        contentLower: content.toLowerCase(),
        catsLower: categories.map((c) => c.toLowerCase()),
        tagsLower: tags.map((t) => t.toLowerCase()),
      };
    });
    return searchEntries;
  }

  function renderResults(query) {
    const q = query.trim();
    selectedIdx = -1;
    if (!q) {
      searchResults.innerHTML = `<p class="ck-search-hint">${escHtml(searchHint)}</p>`;
      return;
    }
    const lower = q.toLowerCase();
    const rawTerms = [...new Set(lower.split(/\s+/).filter(Boolean))];
    const highlightList = [...new Set(rawTerms.map((t) => t.replace(/^#/, '')).filter(Boolean))];

    const hits = (searchEntries || [])
      .map((item) => {
        let score = 0;
        let firstContentIdx = -1;
        for (const rawTerm of rawTerms) {
          const cleanTerm = rawTerm.replace(/^#/, '');
          const inTitle = item.titleLower.includes(rawTerm) || (cleanTerm && item.titleLower.includes(cleanTerm));
          const inTag = cleanTerm ? item.tagsLower.some((t) => t.includes(cleanTerm)) : false;
          const inCat = cleanTerm ? item.catsLower.some((c) => c.includes(cleanTerm)) : false;
          const cIdx = item.contentLower.indexOf(rawTerm);
          const inContent = cIdx !== -1;
          if (!inTitle && !inTag && !inCat && !inContent) return null;
          if (inTitle) score += 6;
          if (inTag) score += 4;
          if (inCat) score += 3;
          if (inContent) {
            score += 1;
            if (firstContentIdx === -1 || cIdx < firstContentIdx) firstContentIdx = cIdx;
          }
        }
        if (rawTerms.length > 1) {
          if (item.titleLower.includes(lower)) score += 8;
          if (item.contentLower.includes(lower)) score += 3;
        }
        const start = Math.max(0, (firstContentIdx !== -1 ? firstContentIdx : 0) - 36);
        const snippet = (start > 0 ? '…' : '') + item.content.slice(start, start + 110) + (start + 110 < item.content.length ? '…' : '');
        return { ...item, score, snippet };
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    if (!hits.length) {
      searchResults.innerHTML = `<p class="ck-search-hint">${escHtml(searchEmpty)}</p>`;
      return;
    }
    searchResults.innerHTML = hits.map((item) => {
      const metaParts = [
        ...item.categories.slice(0, 2).map((c) => highlightTerms(c, highlightList)),
        ...item.tags.slice(0, 4).map((t) => `#${highlightTerms(t, highlightList)}`),
      ];
      const metaHtml = metaParts.length ? `<div class="ck-search-item-meta">${metaParts.join(' · ')}</div>` : '';
      return `
      <a class="ck-search-item" href="${escHtml(item.url)}">
        <div class="ck-search-item-title">${highlightTerms(item.title, highlightList)}</div>
        ${metaHtml}
        <div class="ck-search-item-snippet">${highlightTerms(item.snippet, highlightList)}</div>
      </a>
    `;
    }).join('');
  }

  const openSearch = async () => {
    if (!searchModal) return;
    searchModal.hidden = false;
    searchModal.setAttribute('aria-hidden', 'false');
    searchInput.focus();
    try {
      await ensureSearchData();
      if (searchInput.value.trim()) renderResults(searchInput.value);
    } catch {
      searchResults.innerHTML = '<p class="ck-search-hint">搜尋索引載入失敗</p>';
    }
  };

  const closeSearch = () => {
    if (!searchModal || searchModal.hidden) return;
    searchModal.hidden = true;
    searchModal.setAttribute('aria-hidden', 'true');
  };

  if (searchBtn && searchModal) {
    searchBtn.addEventListener('click', openSearch);
    for (const el of searchModal.querySelectorAll('[data-close-search]')) {
      el.addEventListener('click', closeSearch);
    }
    searchInput.addEventListener('input', () => renderResults(searchInput.value));
    searchInput.addEventListener('keydown', (e) => {
      const items = [...searchResults.querySelectorAll('.ck-search-item')];
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % items.length;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + items.length) % items.length;
      } else if (e.key === 'Enter' && selectedIdx >= 0) {
        e.preventDefault();
        items[selectedIdx].click();
        return;
      } else {
        return;
      }
      items.forEach((el, idx) => el.classList.toggle('is-selected', idx === selectedIdx));
      items[selectedIdx]?.scrollIntoView({ block: 'nearest' });
    });
  }

  document.addEventListener('keydown', (e) => {
    const active = document.activeElement;
    const isTyping = active && (['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) || active.isContentEditable);
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && searchModal) {
      e.preventDefault();
      if (searchModal.hidden) openSearch();
      else closeSearch();
    } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping && searchModal && searchModal.hidden) {
      e.preventDefault();
      openSearch();
    } else if (e.key === 'Escape') {
      closeSearch();
      if (lightbox && !lightbox.hidden) lightbox.click();
    }
  });

  // 11. External script helpers (Pangu spacing & Quicklink prefetch)
  const loadExternalScript = (src, onLoad) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    if (onLoad) s.onload = onLoad;
    document.head.appendChild(s);
  };

  if (panguEnabled && document.querySelector('.ck-prose')) {
    loadExternalScript(panguCdn, () => {
      if (window.pangu && typeof window.pangu.spacingElementByClassName === 'function') {
        window.pangu.spacingElementByClassName('ck-prose');
      }
    });
  }

  if (quicklinkEnabled) {
    const initQuicklink = () => {
      loadExternalScript(quicklinkCdn, () => {
        if (window.quicklink && typeof window.quicklink.listen === 'function') {
          window.quicklink.listen({ timeout: quicklinkTimeout });
        }
      });
    };
    if (quicklinkDelay && document.readyState !== 'complete') {
      window.addEventListener('load', initQuicklink, { once: true });
    } else {
      initQuicklink();
    }
  }
})();
