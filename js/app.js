/* Сайт «Подарки с Вятки» — прототип v2. Не отправляет заказы и личные данные. */
(() => {
  'use strict';
  const categories = window.VYATKA_CATEGORIES || [];
  const products = window.VYATKA_PRODUCTS || [];
  const $ = selector => document.querySelector(selector);
  const money = amount => new Intl.NumberFormat('ru-RU').format(amount) + ' ₽';
  const category = id => categories.find(c => c.id === id);
  const productById = id => products.find(p => p.id === id);
  const cartKey = 'vyatka_demo_cart_v2';
  let selectedGroup = categories[0]?.id || '';
  let search = '';
  let sorting = 'popular';
  let currentProduct = null;
  let currentPhoto = 0;
  let variantIndex = 0;
  let productQuantity = 1;
  let currentSurface = null;
  let focusBeforeDialog = null;
  let toastTimer;

  let cart = (() => {
    try {
      const source = JSON.parse(localStorage.getItem(cartKey) || '[]');
      if (!Array.isArray(source)) return [];
      return source.filter(row => {
        const p = productById(row.id);
        return p && p.sizes[row.sizeIndex] && Number.isInteger(row.quantity) && row.quantity >= 1;
      }).map(row => ({id: row.id, sizeIndex: row.sizeIndex, quantity: Math.min(row.quantity, 99)}));
    } catch { return []; }
  })();

  function saveCart() {
    try { localStorage.setItem(cartKey, JSON.stringify(cart)); } catch { /* Локальное хранилище может быть недоступно */ }
    renderCart();
  }
  function notify(message) {
    const el = $('#toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2900);
  }
  function renderCategories() {
    $('#category-grid').innerHTML = categories.map(c => {
      const count = products.filter(p => p.category === c.id).length;
      return `<button class="category-card" type="button" data-category="${c.id}" aria-haspopup="dialog" aria-label="Открыть товары группы ${c.name}">
        <span class="category-image"><img src="${c.image}" alt="" loading="lazy"></span>
        <span class="category-title">${c.name}<span aria-hidden="true">↗</span></span>
        <small>${c.subtitle}</small><span class="category-count">${count} изделий · открыть группу</span>
      </button>`;
    }).join('');
    $('#category-filters').innerHTML = categories.map(c => `<button type="button" class="filter-chip" data-filter="${c.id}" aria-pressed="false">${c.name}</button>`).join('');
  }
  function switchGroup(id, resetSearch = false) {
    const c = category(id);
    if (!c) return;
    selectedGroup = id;
    if (resetSearch) {
      search = '';
      sorting = 'popular';
      $('#product-search').value = '';
      $('#product-sort').value = 'popular';
    }
    $('#group-title').textContent = c.name;
    $('#group-description').textContent = c.subtitle + '. Выберите товар, чтобы посмотреть его фотографии и пример расчёта стоимости.';
    document.querySelectorAll('[data-filter]').forEach(btn => {
      const active = btn.dataset.filter === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    renderProducts();
  }
  function filteredProducts() {
    const found = products.filter(p => p.category === selectedGroup && (`${p.name} ${p.sku} ${p.description}`).toLowerCase().includes(search));
    if (sorting === 'price-asc') found.sort((a, b) => a.sizes[0].price - b.sizes[0].price);
    if (sorting === 'price-desc') found.sort((a, b) => b.sizes[0].price - a.sizes[0].price);
    if (sorting === 'name') found.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return found;
  }
  function renderProducts() {
    const list = filteredProducts();
    $('#products-grid').innerHTML = list.map(p => `<article class="product-card">
      <button class="product-photo" type="button" data-product="${p.id}" aria-label="Открыть карточку ${p.name}">
        <span class="product-label">ФОТО ЗАКАЗЧИКА</span><img src="${p.image}" alt="${p.name}" loading="lazy">
      </button>
      <div class="product-content"><span class="product-category">${category(p.category).name}</span>
        <h3 class="product-name">${p.name}</h3><div class="product-sku">Название предварительное · Фото №${String(p.photoId).padStart(2, '0')}</div>
        <div class="product-bottom"><div class="product-price"><small>Демо-цена от</small>${money(p.sizes[0].price)}</div>
        <button type="button" class="round-button" data-product="${p.id}" aria-label="Открыть ${p.name}">+</button></div>
      </div>
    </article>`).join('');
    $('#results-count').textContent = `${list.length} изделий в группе`;
    $('#no-results').hidden = list.length > 0;
  }
  function openSurface(which) {
    if (!currentSurface) focusBeforeDialog = document.activeElement;
    currentSurface = which;
    $('#overlay').hidden = false;
    $('#cart-drawer').setAttribute('aria-hidden', which === 'cart' ? 'false' : 'true');
    $('#group-modal').setAttribute('aria-hidden', which === 'group' ? 'false' : 'true');
    $('#product-modal').setAttribute('aria-hidden', which === 'product' ? 'false' : 'true');
    $('#checkout-modal').setAttribute('aria-hidden', which === 'checkout' ? 'false' : 'true');
    document.body.classList.add('dialog-open');
    const selector = {cart: '#cart-close', group: '#group-modal .close-btn', product: '#product-modal .close-btn', checkout: '#checkout-modal .close-btn'}[which];
    setTimeout(() => $(selector)?.focus(), 0);
  }
  function closeSurface() {
    $('#overlay').hidden = true;
    for (const id of ['#cart-drawer', '#group-modal', '#product-modal', '#checkout-modal']) $(id).setAttribute('aria-hidden', 'true');
    document.body.classList.remove('dialog-open');
    currentSurface = null;
    if (focusBeforeDialog?.isConnected) focusBeforeDialog.focus();
  }
  function openGroup(id) {
    switchGroup(id, true);
    $('#group-modal .modal-card').scrollTop = 0;
    openSurface('group');
  }
  function openProduct(id) {
    currentProduct = productById(id);
    if (!currentProduct) return;
    variantIndex = 0;
    productQuantity = 1;
    currentPhoto = 0;
    renderDetail();
    openSurface('product');
  }
  function renderDetail() {
    const p = currentProduct;
    if (!p) return;
    const gallery = p.gallery || [p.image];
    $('#product-detail').innerHTML = `<div class="product-detail">
      <div class="detail-gallery"><div class="detail-photo"><img id="detail-main-photo" src="${gallery[currentPhoto]}" alt="${p.name}"></div>
        ${gallery.length > 1 ? `<div class="detail-thumbnails" role="group" aria-label="Фотографии изделия">${gallery.map((src, i) => `<button type="button" data-photo="${i}" class="thumb ${i === currentPhoto ? 'is-active' : ''}" aria-label="Фотография ${i + 1}"><img src="${src}" alt=""></button>`).join('')}</div>` : ''}
      </div>
      <div class="detail-copy"><span class="eyebrow">${category(p.category).name}</span><h2 id="detail-title">${p.name}</h2><span class="detail-sku">Фото в архиве: №${String(p.photoId).padStart(2, '0')} · официального артикула пока нет</span>
      <p class="detail-description">${p.description}</p><div class="detail-divider"></div>
      <div class="detail-label">Выберите размер (пока демонстрационные варианты)</div>
      <div class="size-options" role="group" aria-label="Выбор размера">${p.sizes.map((v,i) => `<button type="button" class="size-option ${i === variantIndex ? 'is-active' : ''}" data-size="${i}" aria-pressed="${i === variantIndex}">${v.label}</button>`).join('')}</div>
      <div class="detail-price-row"><div><span class="detail-price-note">Демо-стоимость · не предложение о продаже</span><strong class="detail-price" id="detail-price">${money(p.sizes[variantIndex].price * productQuantity)}</strong></div>
        <div class="quantity-control"><button type="button" class="qty-btn" data-detail-qty="minus" aria-label="Меньше">−</button><b id="detail-qty">${productQuantity}</b><button type="button" class="qty-btn" data-detail-qty="plus" aria-label="Больше">+</button></div></div>
      <button type="button" class="btn primary full detail-add" id="detail-add">Добавить в тестовую корзину →</button>
      <p class="detail-warning">Изделия изготавливаются вручную: детали росписи могут различаться. Реальные размеры, доступность и цены подтверждаются заказчиком. В прототипе заказ не отправляется.</p>
      </div></div>`;
  }
  function updateDetail() {
    document.querySelectorAll('[data-size]').forEach(btn => {
      const active = Number(btn.dataset.size) === variantIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    $('#detail-price').textContent = money(currentProduct.sizes[variantIndex].price * productQuantity);
    $('#detail-qty').textContent = String(productQuantity);
  }
  function addToCart(id, sizeIndex, quantity) {
    const existing = cart.find(row => row.id === id && row.sizeIndex === sizeIndex);
    if (existing) existing.quantity = Math.min(99, existing.quantity + quantity);
    else cart.push({id, sizeIndex, quantity});
    saveCart();
    notify('Добавлено в тестовую корзину');
  }
  function renderCart() {
    const count = cart.reduce((sum, row) => sum + row.quantity, 0);
    $('#cart-counter').textContent = String(count);
    if (!cart.length) {
      $('#cart-summary').hidden = true;
      $('#cart-items').innerHTML = '<div class="cart-empty"><div class="cart-empty-icon">♡</div><b>Корзина пока пуста</b><p>Выберите группу и понравившееся изделие.</p><button class="btn secondary" type="button" id="browse-products">Выбрать группу</button></div>';
      return;
    }
    $('#cart-summary').hidden = false;
    $('#cart-items').innerHTML = cart.map((row, index) => {
      const p = productById(row.id), variant = p.sizes[row.sizeIndex];
      return `<div class="cart-item"><img src="${p.image}" alt="${p.name}"><div>
        <div class="cart-item-title">${p.name}</div><div class="cart-item-meta">${variant.label}</div>
        <div class="cart-item-controls"><button type="button" class="cart-step" data-cart-index="${index}" data-cart-action="minus" aria-label="Уменьшить количество">−</button><span>${row.quantity}</span><button type="button" class="cart-step" data-cart-index="${index}" data-cart-action="plus" aria-label="Увеличить количество">+</button><button type="button" class="cart-remove" data-cart-index="${index}" data-cart-action="remove" aria-label="Удалить">×</button></div>
        </div><div class="cart-item-price">${money(variant.price * row.quantity)}</div></div>`;
    }).join('');
    $('#cart-total').textContent = money(cart.reduce((sum, row) => sum + productById(row.id).sizes[row.sizeIndex].price * row.quantity, 0));
  }

  renderCategories();
  switchGroup(selectedGroup, true);
  renderCart();
  $('#category-grid').addEventListener('click', e => {
    const btn = e.target.closest('[data-category]');
    if (btn) openGroup(btn.dataset.category);
  });
  $('#category-filters').addEventListener('click', e => {
    const btn = e.target.closest('[data-filter]');
    if (btn) {
      switchGroup(btn.dataset.filter, true);
      $('#group-modal .modal-card').scrollTop = 0;
    }
  });
  $('#product-search').addEventListener('input', e => {search = e.target.value.trim().toLowerCase(); renderProducts();});
  $('#product-sort').addEventListener('change', e => {sorting = e.target.value; renderProducts();});
  $('#reset-filters').addEventListener('click', () => switchGroup(selectedGroup, true));
  $('#products-grid').addEventListener('click', e => {const btn = e.target.closest('[data-product]'); if (btn) openProduct(btn.dataset.product);});
  $('#back-to-group').addEventListener('click', () => openSurface('group'));
  $('#product-detail').addEventListener('click', e => {
    const gallery = e.target.closest('[data-photo]');
    if (gallery) {
      currentPhoto = Number(gallery.dataset.photo);
      $('#detail-main-photo').src = currentProduct.gallery[currentPhoto];
      $('#product-detail').querySelectorAll('[data-photo]').forEach(btn => btn.classList.toggle('is-active', Number(btn.dataset.photo) === currentPhoto));
      return;
    }
    const size = e.target.closest('[data-size]');
    if (size) { variantIndex = Number(size.dataset.size); updateDetail(); return; }
    const qty = e.target.closest('[data-detail-qty]');
    if (qty) { productQuantity = Math.max(1, Math.min(99, productQuantity + (qty.dataset.detailQty === 'plus' ? 1 : -1))); updateDetail(); return; }
    if (e.target.closest('#detail-add')) {addToCart(currentProduct.id, variantIndex, productQuantity); closeSurface();}
  });
  $('#cart-items').addEventListener('click', e => {
    if (e.target.closest('#browse-products')) {
      closeSurface(); $('#categories').scrollIntoView({behavior:'smooth'}); return;
    }
    const btn = e.target.closest('[data-cart-index]'); if (!btn) return;
    const index = Number(btn.dataset.cartIndex), action = btn.dataset.cartAction;
    if (action === 'remove') cart.splice(index, 1);
    else if (action === 'plus') cart[index].quantity = Math.min(99, cart[index].quantity + 1);
    else if (action === 'minus') {cart[index].quantity--; if (!cart[index].quantity) cart.splice(index, 1);}
    saveCart();
  });
  $('#cart-open').addEventListener('click', () => {renderCart(); openSurface('cart');});
  $('#cart-close').addEventListener('click', closeSurface);
  $('#overlay').addEventListener('click', closeSurface);
  document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', closeSurface));
  $('#go-checkout').addEventListener('click', () => openSurface('checkout'));
  $('#checkout-return').addEventListener('click', () => openSurface('cart'));
  $('#clear-cart').addEventListener('click', () => {cart = []; saveCart(); notify('Корзина очищена');});
  $('#menu-toggle').addEventListener('click', () => {const open = $('#nav').classList.toggle('is-open'); $('#menu-toggle').setAttribute('aria-expanded', String(open));});
  $('#nav').addEventListener('click', e => {if (e.target.closest('a')) {$('#nav').classList.remove('is-open'); $('#menu-toggle').setAttribute('aria-expanded', 'false');}});
  $('#search-jump').addEventListener('click', () => {closeSurface(); $('#categories').scrollIntoView({behavior:'smooth'}); setTimeout(() => $('#category-grid button')?.focus({preventScroll:true}), 450);});
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {if (currentSurface) closeSurface(); $('#nav').classList.remove('is-open'); $('#menu-toggle').setAttribute('aria-expanded', 'false');}
    if (e.key === 'Tab' && currentSurface) {
      const active = {group:'#group-modal',product:'#product-modal',checkout:'#checkout-modal',cart:'#cart-drawer'}[currentSurface];
      const focusable = [...$(active).querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled])')].filter(el => el.getClientRects().length > 0);
      if (!focusable.length) return;
      if (e.shiftKey && document.activeElement === focusable[0]) {e.preventDefault();focusable[focusable.length-1].focus();}
      if (!e.shiftKey && document.activeElement === focusable[focusable.length-1]) {e.preventDefault();focusable[0].focus();}
    }
  });
})();
