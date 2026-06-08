/* ============================================================
   ARTeVO — search.js  (drop-in replacement, fixes all errors)
   ============================================================ */

(function () {          // ← IIFE fixes "already declared" error

  /* ── 1. PRODUCT DATA ──────────────────────────────────── */
  const BASE = (() => {
    // Works whether the page is at root OR inside /tryartevo/
    const p = window.location.pathname;
    return p.startsWith('/tryartevo') ? '/tryartevo' : '.';
  })();

  const ARTEVO_PRODUCTS = [
    // TEXTILES & FIBER ARTS
    { name: "Handmade Crochet Cardigan",            category: "Textiles & Fiber Arts",          url: `${BASE}/categories/Ceramic_ClayArts/product1.html` },
    { name: "Handmade Crochet Heart Tote Bag",      category: "Textiles & Fiber Arts",          url: `${BASE}/categories/Ceramic_ClayArts/product2.html` },
    { name: "Handmade Crochet Floral Scarf",        category: "Textiles & Fiber Arts",          url: `${BASE}/categories/Ceramic_ClayArts/product3.html` },
    { name: "Classic Cable Knit Sweater",           category: "Textiles & Fiber Arts",          url: `${BASE}/categories/Ceramic_ClayArts/product4.html` },
    { name: "V-Neck Cable Knit Sweater",            category: "Textiles & Fiber Arts",          url: `${BASE}/categories/Ceramic_ClayArts/product5.html` },

    // CONTEMPORARY DECORATIVE ARTS
    { name: "Wax Work Angel Sculpture",             category: "Contemporary Decorative Arts",   url: `${BASE}/categories/CotemporaryDecorativeArts/product6.html` },
    { name: "Rose Bliss Bouquet Candle",            category: "Contemporary Decorative Arts",   url: `${BASE}/categories/CotemporaryDecorativeArts/product7.html` },
    { name: "Elegant Sculpted Wax Candle",          category: "Contemporary Decorative Arts",   url: `${BASE}/categories/CotemporaryDecorativeArts/product8.html` },
    { name: "Divine Radha Krishna Resin Frame",     category: "Contemporary Decorative Arts",   url: `${BASE}/categories/CotemporaryDecorativeArts/product9.html` },

    // DECORATIVE ARTWORKS
    { name: "Madhubani Paintings",                  category: "Decorative Artworks",            url: `${BASE}/categories/DecorativeArtworks/product10.html` },
    { name: "Warli Art",                            category: "Decorative Artworks",            url: `${BASE}/categories/DecorativeArtworks/product11.html` },

    // CERAMIC & CLAY ARTS
    { name: "Blue Ceramic Pottery",                 category: "Ceramic & Clay Arts",            url: `${BASE}/categories/Textiles_FiberArts/product12.html` },
    { name: "Pottery Work",                         category: "Ceramic & Clay Arts",            url: `${BASE}/categories/Textiles_FiberArts/product13.html` },

    // WOOD & BAMBOO CRAFTSMANSHIP
    { name: "Hand-Carved Wooden Decorative Sculpture", category: "Wood & Bamboo Craftsmanship", url: `${BASE}/categories/Wood_BambooCraftmanship/product14.html` },
    { name: "Hand-Carved Wooden Ganesha Sculpture", category: "Wood & Bamboo Craftsmanship",    url: `${BASE}/categories/Wood_BambooCraftmanship/product15.html` },
  ];

  const TRENDING = [
    "Crochet",
    "Madhubani",
    "Pottery",
    "Candle",
    "Wooden Sculpture",
    "Warli Art",
    "Sweater",
    "Resin Frame",
  ];

  /* ── 2. INJECT DROPDOWN CSS ───────────────────────────── */
  const style = document.createElement('style');
  style.textContent = `
    .search-box { position: relative; }

    .artevo-dropdown {
      position: absolute;
      top: calc(100% + 6px);
      left: 0;
      width: 100%;
      min-width: 340px;
      background: #fff;
      border: 1px solid #e0e0e0;
      border-radius: 8px;
      box-shadow: 0 8px 32px rgba(0,0,0,0.13);
      z-index: 9999;
      overflow: hidden;
      animation: dropFadeIn .15s ease;
    }
    @keyframes dropFadeIn {
      from { opacity:0; transform:translateY(-6px); }
      to   { opacity:1; transform:translateY(0); }
    }

    .artevo-drop-section-label {
      font-size: 11px;
      font-weight: 700;
      color: #999;
      letter-spacing: .08em;
      text-transform: uppercase;
      padding: 10px 16px 4px;
    }

    .artevo-drop-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 16px;
      cursor: pointer;
      transition: background .12s;
      text-decoration: none;
      color: #222;
    }
    .artevo-drop-item:hover,
    .artevo-drop-item.active {
      background: #f5f0eb;
    }
    .artevo-drop-item .drop-icon {
      color: #aaa;
      font-size: 13px;
      flex-shrink: 0;
    }
    .artevo-drop-item .drop-name {
      font-size: 14px;
      flex: 1;
    }
    .artevo-drop-item .drop-name em {
      font-style: normal;
      color: #c8602a;
      font-weight: 600;
    }
    .artevo-drop-item .drop-cat {
      font-size: 11px;
      color: #aaa;
      white-space: nowrap;
    }

    .artevo-drop-no-result {
      padding: 14px 16px;
      font-size: 14px;
      color: #888;
      text-align: center;
    }

    /* Mobile search dropdown */
    .mobile-search-wrap { position: relative; }
    .mobile-search-wrap .artevo-dropdown {
      min-width: 260px;
      right: 0;
      left: auto;
    }
  `;
  document.head.appendChild(style);

  /* ── 3. BUILD & ATTACH DROPDOWN ───────────────────────── */
  function buildDropdown() {
    const d = document.createElement('div');
    d.className = 'artevo-dropdown';
    d.id = 'artevoDropdown';
    return d;
  }

  function highlight(text, query) {
    if (!query) return text;
    const re = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    return text.replace(re, '<em>$1</em>');
  }

  function renderDropdown(dropdown, query) {
    dropdown.innerHTML = '';

    if (!query) {
      /* Show trending */
      const label = document.createElement('div');
      label.className = 'artevo-drop-section-label';
      label.textContent = 'Trending';
      dropdown.appendChild(label);

      TRENDING.forEach(t => {
        const item = document.createElement('div');
        item.className = 'artevo-drop-item';
        item.innerHTML = `<i class="fas fa-search drop-icon"></i><span class="drop-name">${t}</span>`;
        item.addEventListener('mousedown', (e) => {
          e.preventDefault();
          const wrap = dropdown.closest('.search-box, .mobile-search-wrap');
          const input = wrap.querySelector('input');
          input.value = t;
          doSearch(t);
        });
        dropdown.appendChild(item);
      });
      return;
    }

    /* Filter products */
    const q = query.toLowerCase();
    const matches = ARTEVO_PRODUCTS.filter(p =>
      p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    ).slice(0, 8);

    if (!matches.length) {
      dropdown.innerHTML = `<div class="artevo-drop-no-result">No results for "<strong>${query}</strong>"</div>`;
      return;
    }

    const label = document.createElement('div');
    label.className = 'artevo-drop-section-label';
    label.textContent = 'Products';
    dropdown.appendChild(label);

    matches.forEach(p => {
      const item = document.createElement('a');
      item.className = 'artevo-drop-item';
      item.href = p.url;
      item.innerHTML = `
        <i class="fas fa-search drop-icon"></i>
        <span class="drop-name">${highlight(p.name, query)}</span>
        <span class="drop-cat">${p.category}</span>`;
      dropdown.appendChild(item);
    });
  }

  /* ── 4. WIRE UP AN INPUT ──────────────────────────────── */
  function wireSearch(wrap) {
    const input    = wrap.querySelector('input');
    const btn      = wrap.querySelector('button');
    if (!input) return;

    /* inject dropdown into the wrap */
    let dropdown = buildDropdown();
    wrap.appendChild(dropdown);
    dropdown.style.display = 'none';

    /* open on focus */
    input.addEventListener('focus', () => {
      renderDropdown(dropdown, input.value.trim());
      dropdown.style.display = 'block';
    });

    /* filter as you type */
    input.addEventListener('input', () => {
      renderDropdown(dropdown, input.value.trim());
      dropdown.style.display = 'block';
    });

    /* keyboard nav */
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { dropdown.style.display = 'none'; doSearch(input.value.trim()); }
      if (e.key === 'Escape') { dropdown.style.display = 'none'; input.blur(); }
    });

    /* close on outside click */
    document.addEventListener('mousedown', (e) => {
      if (!wrap.contains(e.target)) dropdown.style.display = 'none';
    });

    /* search button */
    if (btn) {
      btn.addEventListener('click', () => {
        dropdown.style.display = 'none';
        doSearch(input.value.trim());
      });
    }
  }

  /* ── 5. SEARCH LOGIC ──────────────────────────────────── */
  function doSearch(query) {
    if (!query) return;
    const q = query.toLowerCase();

    const exact = ARTEVO_PRODUCTS.find(p => p.name.toLowerCase() === q);
    if (exact) { window.location.href = exact.url; return; }

    const partial = ARTEVO_PRODUCTS.find(p =>
      p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
    if (partial) { window.location.href = partial.url; return; }

    // No match — go to all-products page
    alert(`No products found for "${query}". Showing all products.`);
    window.location.href = `${BASE}/categories/Ceramic_ClayArts/all.html`;
  }

  /* Expose globally so onclick="searchProduct()" in HTML still works */
  window.searchProduct = function () {
    const input = document.querySelector('.desktop-search input');
    if (input) doSearch(input.value.trim());
  };

  /* ── 6. INIT ON DOM READY ─────────────────────────────── */
  function init() {
    /* Desktop search */
    const desktopWrap = document.querySelector('.search-box.desktop-search');
    if (desktopWrap) wireSearch(desktopWrap);

    /* Mobile search */
    const mobileInput = document.getElementById('mobileSearchInput');
    const mobileBox   = document.getElementById('mobileSearchBox');

    if (mobileInput && mobileBox) {
        let dropdown = buildDropdown();
        dropdown.style.display  = 'none';
        dropdown.style.top      = '100%';
        dropdown.style.left     = '0';
        dropdown.style.right    = '0';
        dropdown.style.minWidth = '0';
        dropdown.style.width    = '100%';
        mobileBox.appendChild(dropdown);

        mobileInput.addEventListener('focus', () => {
            renderDropdown(dropdown, mobileInput.value.trim());
            dropdown.style.display = 'block';
        });
        mobileInput.addEventListener('input', () => {
            renderDropdown(dropdown, mobileInput.value.trim());
            dropdown.style.display = 'block';
        });
        mobileInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                dropdown.style.display = 'none';
                doSearch(mobileInput.value.trim());
            }
            if (e.key === 'Escape') {
                dropdown.style.display = 'none';
                mobileInput.blur();
            }
        });
        document.addEventListener('mousedown', (e) => {
            if (!mobileBox.contains(e.target)) dropdown.style.display = 'none';
        });
    }
}
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();   // end IIFE