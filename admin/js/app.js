(function () {
  const { api, assetUrl, formatDate, escapeHtml, requireAuth, logout } = window.PreseviAdmin;

  let overviewCache = null;
  let productsCache = [];
  let enquiriesCache = [];
  let currentEnquiryId = null;

  const views = ['dashboard', 'products', 'enquiries', 'reports'];

  function viewPath(name) {
    return name === 'dashboard' ? '/admin/' : '/admin/' + name;
  }

  function viewFromLocation() {
    const legacy = (location.hash || '').replace('#', '');
    if (views.includes(legacy)) return legacy;
    const seg = location.pathname.replace(/^\/admin\/?/, '').replace(/\/+$/, '');
    return views.includes(seg) ? seg : 'dashboard';
  }

  function showView(name) {
    views.forEach((v) => {
      const el = document.getElementById('view-' + v);
      if (el) el.hidden = v !== name;
    });
    document.querySelectorAll('.nav a').forEach((a) => {
      a.classList.toggle('active', a.dataset.view === name);
    });
    if (name === 'dashboard') loadOverview();
    if (name === 'products') loadProducts();
    if (name === 'enquiries') loadEnquiries();
    if (name === 'reports') loadReports();
  }

  let productFormSnapshot = '';

  function productFormState() {
    return JSON.stringify(buildProductPayload());
  }

  function openModal(id) {
    document.getElementById(id).classList.add('open');
    document.body.classList.add('modal-open');
    if (id === 'productModal') productFormSnapshot = productFormState();
  }
  function closeModal(id) {
    document.getElementById(id).classList.remove('open');
    if (!document.querySelector('.modal-backdrop.open')) {
      document.body.classList.remove('modal-open');
    }
  }
  function requestCloseModal(id) {
    if (id === 'productModal' && productFormState() !== productFormSnapshot &&
        !confirm('Discard unsaved changes to this product?')) {
      return;
    }
    closeModal(id);
  }

  function updateDashHeroDate() {
    const el = document.getElementById('dashHeroDate');
    const title = document.querySelector('#view-dashboard .dash-hero h1');
    if (!el && !title) return;

    const now = new Date();
    const hour = now.getHours();
    // Local browser time: morning <12, afternoon <17, else evening
    const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
    if (title) title.textContent = greet + ', Admin';
    if (el) {
      el.textContent = now.toLocaleDateString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      });
      el.title = now.toLocaleString();
    }
  }

  function startDashClock() {
    updateDashHeroDate();
    if (window.__preseviDashClock) clearInterval(window.__preseviDashClock);
    window.__preseviDashClock = setInterval(updateDashHeroDate, 30 * 1000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) updateDashHeroDate();
    });
  }

  async function loadOverview() {
    updateDashHeroDate();
    const data = await api('/api/reports/overview');
    overviewCache = data.overview;
    const o = overviewCache;

    document.getElementById('statCards').innerHTML = [
      dashStat('ri-box-3-line', 'blue', 'Products', o.products.total, o.products.active + ' live in catalogue'),
      dashStat('ri-file-pdf-2-line', 'teal', 'With PDF', o.products.withPdf, 'brochures ready'),
      dashStat('ri-mail-send-line', 'amber', 'Enquiries', o.enquiries.total, o.enquiries.last7 + ' this week'),
      dashStat('ri-inbox-unarchive-line', 'rose', 'New inbox', o.enquiries.byStatus.new || 0, 'waiting for review')
    ].join('');

    const recent = o.enquiries.recent || [];
    document.getElementById('recentEnquiries').innerHTML = recent.length
      ? `<div class="dash-enq">${recent.slice(0, 6).map((e) => {
          const initial = String(e.name || '?').trim().charAt(0).toUpperCase();
          return `<div class="dash-enq-item">
            <div class="dash-enq-avatar">${escapeHtml(initial)}</div>
            <div>
              <strong>${escapeHtml(e.name || 'Unknown')}</strong>
              <div class="dash-enq-meta">${escapeHtml(e.email || '')} · ${escapeHtml(e.type || 'general')}</div>
            </div>
            <div class="dash-enq-when">${escapeHtml(formatDate(e.createdAt))}</div>
          </div>`;
        }).join('')}</div>`
      : '<div class="empty">No enquiries yet</div>';

    const cats = Object.entries(o.products.byCategory || {})
      .sort((a, b) => b[1] - a[1]);
    const max = Math.max(1, ...cats.map(([, n]) => n));
    document.getElementById('categoryBars').innerHTML = cats.length
      ? `<div class="dash-cats">${cats.map(([name, n]) => `
          <div class="dash-cat">
            <div class="dash-cat-top"><span>${escapeHtml(name)}</span><span>${n}</span></div>
            <div class="dash-cat-track"><div class="dash-cat-fill" style="width:${(n / max) * 100}%"></div></div>
          </div>`).join('')}</div>`
      : '<div class="empty">No category data</div>';
  }

  function dashStat(icon, tone, label, value, hint) {
    return `<div class="dash-stat">
      <div class="dash-stat-top">
        <div class="dash-stat-icon ${tone}"><i class="${icon}"></i></div>
      </div>
      <div class="label">${escapeHtml(label)}</div>
      <div class="value">${escapeHtml(value)}</div>
      <div class="hint">${escapeHtml(hint || '')}</div>
    </div>`;
  }

  function card(label, value, hint) {
    return `<div class="stat"><div class="label">${escapeHtml(label)}</div><div class="value">${escapeHtml(value)}</div><div class="hint">${escapeHtml(hint || '')}</div></div>`;
  }

  async function loadProducts() {
    const q = document.getElementById('productSearch').value.trim();
    const category = document.getElementById('productCategoryFilter').value;
    const qs = new URLSearchParams();
    if (q) qs.set('q', q);
    if (category) qs.set('category', category);
    const data = await api('/api/products?' + qs.toString());
    productsCache = data.products || [];

    const allCats = new Set();
    productsCache.forEach((p) => (p.categories || []).forEach((c) => allCats.add(String(c).toLowerCase())));
    const select = document.getElementById('productCategoryFilter');
    const current = select.value;
    select.innerHTML = '<option value="">All categories</option>' +
      [...allCats].sort().map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    select.value = current;

    const tbody = document.getElementById('productsTable');
    if (!productsCache.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="empty">No products found</div></td></tr>';
      return;
    }

    tbody.innerHTML = productsCache.map((p) => {
      const img = assetUrl(p.image || (p.images && p.images[0]) || '');
      return `<tr>
        <td class="cell-main">
          <div class="product-cell">
            ${img ? `<img class="thumb" src="${escapeHtml(img)}" alt="">` : '<div class="thumb"></div>'}
            <div>
              <strong>${escapeHtml(p.name)}</strong>
              <div class="muted">${escapeHtml(p.id)}</div>
            </div>
          </div>
        </td>
        <td data-label="Category">${escapeHtml(p.category || (p.categories || [])[0] || '-')}</td>
        <td data-label="Images">${(p.images || []).length || (p.image ? 1 : 0)}</td>
        <td data-label="PDF">${p.pdf ? '<span class="badge active">Yes</span>' : '<span class="badge inactive">No</span>'}</td>
        <td data-label="Status"><span class="badge ${p.active === false ? 'inactive' : 'active'}">${p.active === false ? 'Inactive' : 'Active'}</span></td>
        <td class="row-actions">
          <button class="btn btn-sm btn-ghost" data-edit-product="${escapeHtml(p.id)}">Edit</button>
          <button class="btn btn-sm btn-danger" data-del-product="${escapeHtml(p.id)}">Delete</button>
        </td>
      </tr>`;
    }).join('');
  }

  function fillProductForm(product) {
    const p = product || {};
    document.getElementById('productModalTitle').textContent = p.id ? 'Edit product' : 'New product';
    document.getElementById('pf_id').value = p.id || '';
    document.getElementById('pf_name').value = p.name || '';
    document.getElementById('pf_category').value = p.category || '';
    document.getElementById('pf_categories').value = (p.categories || []).join(', ');
    document.getElementById('pf_family').value = p.family || '';
    document.getElementById('pf_fig').value = p.fig || '';
    document.getElementById('pf_about').value = p.about || '';
    document.getElementById('pf_features').value = (p.features || []).join('\n');
    document.getElementById('pf_models').value = (p.models || []).join(', ');
    document.getElementById('pf_image').value = p.image || '';
    document.getElementById('pf_images').value = (p.images || []).join('\n');
    document.getElementById('pf_pdf').value = p.pdf || '';
    document.getElementById('pf_sortOrder').value = p.sortOrder || 0;
    document.getElementById('pf_active').value = p.active === false ? 'false' : 'true';
    renderImagePreview();
    updatePdfLink();
  }

  function renderImagePreview() {
    const lines = document.getElementById('pf_images').value.split('\n').map((s) => s.trim()).filter(Boolean);
    const box = document.getElementById('pf_imagePreview');
    const primary = document.getElementById('pf_image').value.trim() || lines[0];
    box.innerHTML = lines.map((src, i) => {
      const isMain = src === primary;
      return `
      <div class="image-item${isMain ? ' is-main' : ''}">
        <img src="${escapeHtml(assetUrl(src))}" alt="" ${isMain ? '' : `data-set-main="${i}" title="Set as main image"`}>
        <button type="button" class="image-remove" data-remove-image="${i}" title="Remove">×</button>
        ${isMain
          ? '<span class="image-main-badge"><i class="ri-star-fill"></i> Main</span>'
          : `<button type="button" class="image-set-main" data-set-main="${i}"><i class="ri-star-line"></i> Set as main</button>`}
      </div>`;
    }).join('');
  }

  function setMainImage(idx) {
    const field = document.getElementById('pf_images');
    const lines = field.value.split('\n').map((s) => s.trim()).filter(Boolean);
    const [chosen] = lines.splice(idx, 1);
    if (!chosen) return;
    lines.unshift(chosen);
    field.value = lines.join('\n');
    document.getElementById('pf_image').value = chosen;
    renderImagePreview();
  }

  function updatePdfLink() {
    const pdf = document.getElementById('pf_pdf').value.trim();
    const link = document.getElementById('pf_pdfLink');
    if (pdf) {
      link.href = assetUrl(pdf);
      link.style.display = 'inline-flex';
    } else {
      link.style.display = 'none';
    }
  }

  function buildProductPayload() {
    return {
      id: document.getElementById('pf_id').value.trim() || undefined,
      name: document.getElementById('pf_name').value.trim(),
      category: document.getElementById('pf_category').value.trim(),
      categories: document.getElementById('pf_categories').value,
      family: document.getElementById('pf_family').value.trim(),
      fig: document.getElementById('pf_fig').value.trim(),
      about: document.getElementById('pf_about').value.trim(),
      features: document.getElementById('pf_features').value,
      models: document.getElementById('pf_models').value,
      image: document.getElementById('pf_image').value.trim(),
      images: document.getElementById('pf_images').value,
      pdf: document.getElementById('pf_pdf').value.trim(),
      sortOrder: Number(document.getElementById('pf_sortOrder').value || 0),
      active: document.getElementById('pf_active').value === 'true'
    };
  }

  async function persistProduct(closeAfter) {
    const payload = buildProductPayload();
    if (!payload.name) throw new Error('Product name is required');

    if (payload.id && productsCache.some((p) => p.id === payload.id)) {
      await api('/api/products/' + encodeURIComponent(payload.id), {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
    } else {
      const created = await api('/api/products', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      if (created.product && created.product.id) {
        document.getElementById('pf_id').value = created.product.id;
        payload.id = created.product.id;
      }
    }
    await loadProducts();
    productFormSnapshot = productFormState();
    if (closeAfter) closeModal('productModal');
    return payload;
  }

  async function saveProduct(e) {
    e.preventDefault();
    const btn = document.getElementById('saveProductBtn');
    btn.disabled = true;
    try {
      // If user picked files but forgot Upload button, upload them first
      const imageInput = document.getElementById('pf_imageFile');
      if (imageInput.files && imageInput.files.length) {
        await uploadImages({ silent: true, skipSave: true });
      }
      const pdfInput = document.getElementById('pf_pdfFile');
      if (pdfInput.files && pdfInput.files[0]) {
        await uploadPdf({ silent: true, skipSave: true });
      }
      await persistProduct(true);
    } catch (err) {
      alert(err.message || 'Save failed');
    } finally {
      btn.disabled = false;
    }
  }

  async function uploadImages(options) {
    const opts = options || {};
    const input = document.getElementById('pf_imageFile');
    if (!input.files || !input.files.length) {
      if (!opts.silent) alert('Choose one or more images first');
      return [];
    }
    const fd = new FormData();
    [...input.files].forEach((f) => fd.append('files', f));
    try {
      const data = await api('/api/upload/images', { method: 'POST', body: fd });
      const urls = (data.files || []).map((f) => f.url).filter(Boolean);
      if (!urls.length) throw new Error('Upload returned no image URLs');

      const existing = document.getElementById('pf_images').value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .filter((u) => urls.indexOf(u) === -1);

      // New uploads become primary + appear first in gallery
      const next = urls.concat(existing);
      document.getElementById('pf_images').value = next.join('\n');
      document.getElementById('pf_image').value = urls[0];
      input.value = '';
      renderImagePreview();

      // Publish to frontend immediately when editing an existing product
      if (!opts.skipSave && document.getElementById('pf_id').value.trim()) {
        await persistProduct(false);
        if (!opts.silent) alert('Image uploaded and published to frontend. Hard refresh the website.');
      } else if (!opts.silent) {
        alert('Image uploaded. Click Save product to publish.');
      }
      return urls;
    } catch (err) {
      if (!opts.silent) alert(err.message || 'Image upload failed');
      throw err;
    }
  }

  async function uploadPdf(options) {
    const opts = options || {};
    const input = document.getElementById('pf_pdfFile');
    if (!input.files || !input.files[0]) {
      if (!opts.silent) alert('Choose a PDF first');
      return null;
    }
    const fd = new FormData();
    fd.append('file', input.files[0]);
    try {
      const data = await api('/api/upload/pdf', { method: 'POST', body: fd });
      document.getElementById('pf_pdf').value = data.url;
      input.value = '';
      updatePdfLink();

      if (!opts.skipSave && document.getElementById('pf_id').value.trim()) {
        await persistProduct(false);
        if (!opts.silent) alert('PDF uploaded and published to frontend. Hard refresh the website.');
      } else if (!opts.silent) {
        alert('PDF uploaded. Click Save product to publish.');
      }
      return data.url;
    } catch (err) {
      if (!opts.silent) alert(err.message || 'PDF upload failed');
      throw err;
    }
  }

  async function loadEnquiries() {
    const qs = new URLSearchParams();
    const q = document.getElementById('enquirySearch').value.trim();
    const status = document.getElementById('enquiryStatusFilter').value;
    const type = document.getElementById('enquiryTypeFilter').value;
    if (q) qs.set('q', q);
    if (status) qs.set('status', status);
    if (type) qs.set('type', type);

    const data = await api('/api/enquiries?' + qs.toString());
    enquiriesCache = data.enquiries || [];
    const tbody = document.getElementById('enquiriesTable');

    if (!enquiriesCache.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="empty">No enquiries match your filters</div></td></tr>';
      return;
    }

    tbody.innerHTML = enquiriesCache.map((e) => {
      const products = (e.products || []).map((p) => p.name || p.id).filter(Boolean);
      if (e.productName) products.unshift(e.productName);
      return `<tr>
        <td data-label="When">${escapeHtml(formatDate(e.createdAt))}</td>
        <td class="cell-main">
          <strong>${escapeHtml(e.name)}</strong>
          <div class="muted">${escapeHtml(e.email)} · ${escapeHtml(e.phone || '')}</div>
        </td>
        <td data-label="Type">${escapeHtml(e.type || 'general')}</td>
        <td data-label="Products">${escapeHtml(products.slice(0, 2).join(', ') || '-')}${products.length > 2 ? '…' : ''}</td>
        <td data-label="Status"><span class="badge ${escapeHtml(e.status || 'new')}">${escapeHtml(e.status || 'new')}</span></td>
        <td class="row-actions"><button class="btn btn-sm btn-ghost" data-open-enquiry="${escapeHtml(e.id)}">Open</button></td>
      </tr>`;
    }).join('');
  }

  function openEnquiry(id) {
    const e = enquiriesCache.find((x) => x.id === id);
    if (!e) return;
    currentEnquiryId = id;
    const products = (e.products || []).map((p) => `${p.name || p.id} × ${p.qty || 1}`);
    if (e.productName && !products.length) products.push(e.productName);

    document.getElementById('enquiryDetail').innerHTML = `
      <div><strong>${escapeHtml(e.name)}</strong> · <span class="badge ${escapeHtml(e.status || 'new')}">${escapeHtml(e.status || 'new')}</span></div>
      <div class="muted">${escapeHtml(formatDate(e.createdAt))} · ${escapeHtml(e.type || 'general')} · ${escapeHtml(e.source || '')}</div>
      <div class="chips">
        <span class="chip">${escapeHtml(e.email || '-')}</span>
        <span class="chip">${escapeHtml(e.phone || '-')}</span>
        ${e.company ? `<span class="chip">${escapeHtml(e.company)}</span>` : ''}
        ${e.model ? `<span class="chip">Model: ${escapeHtml(e.model)}</span>` : ''}
      </div>
      <div>
        <div class="muted" style="margin-bottom:6px">Message</div>
        <div>${escapeHtml(e.message || '-')}</div>
      </div>
      <div>
        <div class="muted" style="margin-bottom:6px">Products</div>
        ${products.length ? `<ul>${products.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : '<div>-</div>'}
      </div>
      <div class="field">
        <label>Internal notes</label>
        <textarea id="enquiryNotes" rows="3">${escapeHtml(e.notes || '')}</textarea>
      </div>
    `;
    openModal('enquiryModal');
  }

  async function updateEnquiryStatus(status) {
    if (!currentEnquiryId) return;
    const notes = document.getElementById('enquiryNotes')?.value || '';
    await api('/api/enquiries/' + currentEnquiryId, {
      method: 'PATCH',
      body: JSON.stringify({ status, notes })
    });
    closeModal('enquiryModal');
    await loadEnquiries();
    if (!document.getElementById('view-dashboard').hidden) await loadOverview();
  }

  async function deleteEnquiry() {
    if (!currentEnquiryId) return;
    if (!confirm('Delete this enquiry permanently?')) return;
    await api('/api/enquiries/' + currentEnquiryId, { method: 'DELETE' });
    closeModal('enquiryModal');
    await loadEnquiries();
  }

  async function loadReports() {
    const data = await api('/api/reports/overview');
    const o = data.overview;
    document.getElementById('reportCards').innerHTML = [
      card('Last 7 days', o.enquiries.last7, 'enquiries'),
      card('Last 30 days', o.enquiries.last30, 'enquiries'),
      card('Reviewed', o.enquiries.byStatus.reviewed || 0, 'pipeline'),
      card('Closed', o.enquiries.byStatus.closed || 0, 'completed')
    ].join('');

    const trend = o.enquiries.trend || [];
    const max = Math.max(1, ...trend.map((d) => d.count));
    document.getElementById('trendBars').innerHTML = `<div class="bars">${
      trend.map((d) => `
        <div class="bar-row">
          <div>${escapeHtml(d.date.slice(5))}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${(d.count / max) * 100}%"></div></div>
          <div>${d.count}</div>
        </div>`).join('')
    }</div>`;

    const top = o.enquiries.topProducts || [];
    document.getElementById('topProducts').innerHTML = top.length
      ? `<div class="bars">${top.map((p) => {
          const m = Math.max(1, top[0].count);
          return `<div class="bar-row">
            <div title="${escapeHtml(p.name)}">${escapeHtml(p.name.length > 14 ? p.name.slice(0, 14) + '…' : p.name)}</div>
            <div class="bar-track"><div class="bar-fill" style="width:${(p.count / m) * 100}%"></div></div>
            <div>${p.count}</div>
          </div>`;
        }).join('')}</div>`
      : '<div class="empty">No product enquiry stats yet</div>';
  }

  function openSidebar() {
    const app = document.getElementById('app');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (app) app.classList.add('sidebar-open');
    if (backdrop) backdrop.hidden = false;
  }

  function closeSidebar() {
    const app = document.getElementById('app');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (app) app.classList.remove('sidebar-open');
    if (backdrop) backdrop.hidden = true;
  }

  function bindEvents() {
    document.querySelectorAll('[data-view]').forEach((a) => {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        const path = viewPath(a.dataset.view);
        if (location.pathname !== path) history.pushState(null, '', path);
        showView(a.dataset.view);
        closeSidebar();
      });
    });

    const hamburger = document.getElementById('hamburgerBtn');
    const sidebarClose = document.getElementById('sidebarClose');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (hamburger) hamburger.addEventListener('click', openSidebar);
    if (sidebarClose) sidebarClose.addEventListener('click', closeSidebar);
    if (backdrop) backdrop.addEventListener('click', closeSidebar);

    document.getElementById('logoutBtn').addEventListener('click', logout);
    document.getElementById('refreshOverview').addEventListener('click', loadOverview);
    document.getElementById('addProductBtn').addEventListener('click', () => {
      fillProductForm(null);
      openModal('productModal');
    });
    document.getElementById('productForm').addEventListener('submit', saveProduct);
    document.getElementById('uploadImagesBtn').addEventListener('click', uploadImages);
    document.getElementById('uploadPdfBtn').addEventListener('click', uploadPdf);
    document.getElementById('pf_images').addEventListener('input', renderImagePreview);
    document.getElementById('pf_pdf').addEventListener('input', updatePdfLink);

    document.getElementById('pf_image').addEventListener('input', renderImagePreview);

    document.getElementById('pf_imagePreview').addEventListener('click', (e) => {
      const main = e.target.closest('[data-set-main]');
      if (main) {
        setMainImage(Number(main.getAttribute('data-set-main')));
        return;
      }
      const btn = e.target.closest('[data-remove-image]');
      if (!btn) return;
      const idx = Number(btn.getAttribute('data-remove-image'));
      const lines = document.getElementById('pf_images').value.split('\n').map((s) => s.trim()).filter(Boolean);
      const [removed] = lines.splice(idx, 1);
      document.getElementById('pf_images').value = lines.join('\n');
      const primary = document.getElementById('pf_image');
      if (primary.value.trim() === removed) primary.value = lines[0] || '';
      renderImagePreview();
    });

    let productTimer;
    document.getElementById('productSearch').addEventListener('input', () => {
      clearTimeout(productTimer);
      productTimer = setTimeout(loadProducts, 250);
    });
    document.getElementById('productCategoryFilter').addEventListener('change', loadProducts);

    document.getElementById('productsTable').addEventListener('click', async (e) => {
      const edit = e.target.closest('[data-edit-product]');
      const del = e.target.closest('[data-del-product]');
      if (edit) {
        const id = edit.getAttribute('data-edit-product');
        const product = productsCache.find((p) => p.id === id);
        fillProductForm(product);
        openModal('productModal');
      }
      if (del) {
        const id = del.getAttribute('data-del-product');
        if (!confirm('Delete product "' + id + '"?')) return;
        await api('/api/products/' + encodeURIComponent(id), { method: 'DELETE' });
        await loadProducts();
      }
    });

    let enquiryTimer;
    ['enquirySearch', 'enquiryStatusFilter', 'enquiryTypeFilter'].forEach((id) => {
      document.getElementById(id).addEventListener(id === 'enquirySearch' ? 'input' : 'change', () => {
        clearTimeout(enquiryTimer);
        enquiryTimer = setTimeout(loadEnquiries, 250);
      });
    });

    document.getElementById('enquiriesTable').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-open-enquiry]');
      if (btn) openEnquiry(btn.getAttribute('data-open-enquiry'));
    });

    document.getElementById('markReviewedBtn').addEventListener('click', () => updateEnquiryStatus('reviewed'));
    document.getElementById('markClosedBtn').addEventListener('click', () => updateEnquiryStatus('closed'));
    document.getElementById('deleteEnquiryBtn').addEventListener('click', deleteEnquiry);

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => requestCloseModal(btn.getAttribute('data-close')));
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) requestCloseModal(backdrop.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = document.querySelector('.modal-backdrop.open');
      if (open) requestCloseModal(open.id);
    });
  }

  async function init() {
    const ok = await requireAuth();
    if (!ok) return;
    document.getElementById('app').style.display = 'grid';
    bindEvents();
    startDashClock();
    const view = viewFromLocation();
    history.replaceState(null, '', viewPath(view));
    showView(view);
    window.addEventListener('popstate', () => showView(viewFromLocation()));
  }

  init();
})();
