// Little Town Clothing — Shared App Logic, Cart, Modals & Animations
(function () {
  const CART_KEY = 'lt_clothing_cart';
  const WISHLIST_KEY = 'lt_clothing_wishlist';
  const FREE_GIFT_KEY = 'lt_clothing_free_gift';
  const ORDERS_KEY = 'lt_clothing_orders';
  const ACCOUNTS_KEY = 'lt_clothing_accounts';
  const CURRENT_USER_KEY = 'lt_clothing_current_user';
  // Paste your deployed Cloudflare Worker URL here after deploying worker/email-otp-worker.js
  // Example: 'https://little-town-otp.yourname.workers.dev'
  const OTP_API_URL = 'https://little-town-otp.amilaniranjana5050.workers.dev';

  function normalizePhone(phone) {
    return String(phone || '').replace(/\D/g, '');
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function getAccounts() {
    try {
      return JSON.parse(localStorage.getItem(ACCOUNTS_KEY)) || {};
    } catch {
      return {};
    }
  }

  function saveAccounts(accounts) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }

  window.getCurrentUser = function () {
    try {
      const phoneKey = localStorage.getItem(CURRENT_USER_KEY);
      if (!phoneKey) return null;
      const accounts = getAccounts();
      return accounts[phoneKey] || null;
    } catch {
      return null;
    }
  };

  window.getOrderHistory = function () {
    const user = getCurrentUser();
    if (user) return user.orders || [];
    try {
      return JSON.parse(localStorage.getItem(ORDERS_KEY)) || [];
    } catch {
      return [];
    }
  };

  window.saveOrderHistory = function (orders) {
    const user = getCurrentUser();
    if (user) {
      const accounts = getAccounts();
      const key = user.accountKey || user.phoneKey;
      accounts[key] = { ...user, orders };
      saveAccounts(accounts);
    } else {
      localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
    }
    renderOrderHistory();
  };

  async function syncCloudOrders(action = 'list', order = null) {
    if (!OTP_API_URL) return;
    const user = getCurrentUser();
    if (!user || !user.email || !user.sessionToken) return;
    try {
      const res = await fetch(`${OTP_API_URL.replace(/\/$/, '')}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: user.email,
          sessionToken: user.sessionToken,
          action,
          order
        })
      });
      const data = await res.json();
      if (res.ok && data.kvEnabled && Array.isArray(data.orders)) {
        const accounts = getAccounts();
        const key = user.accountKey || user.phoneKey;
        if (accounts[key]) {
          accounts[key] = { ...accounts[key], orders: data.orders };
          saveAccounts(accounts);
          renderOrderHistory();
        }
      }
    } catch {
      // Keep local orders if offline
    }
  }

  window.clearOrderHistory = function () {
    saveOrderHistory([]);
    syncCloudOrders('clear');
    showToast('Order history cleared', 'info');
  };

  window.clearBag = function () {
    saveCart([]);
    toggleCheckoutForm(false);
    showToast('Bag cleared', 'info');
  };

  window.getFreeGift = function () {
    const products = window.LT_PRODUCTS || [];
    const fallback = products[0] ? { id: products[0].id, age: products[0].ages[0] } : { id: '', age: '1-2Y' };
    try {
      const saved = JSON.parse(localStorage.getItem(FREE_GIFT_KEY));
      if (saved && products.some((p) => p.id === saved.id)) return saved;
      return fallback;
    } catch {
      return fallback;
    }
  };

  window.setFreeGift = function (id, age) {
    const products = window.LT_PRODUCTS || [];
    const prod = products.find((p) => p.id === id) || products[0];
    if (!prod) return;
    const validAge = age && prod.ages.includes(age) ? age : prod.ages[0];
    localStorage.setItem(FREE_GIFT_KEY, JSON.stringify({ id: prod.id, age: validAge }));
    updateCartUI();
  };

  // --- Helpers ---
  window.formatLKR = function (amount) {
    return 'LKR ' + Number(amount).toLocaleString('en-LK');
  };

  window.getProductPrice = function (product, age = null) {
    if (!product) return 0;
    if (product.agePrices && age && product.agePrices[age] != null) {
      return product.agePrices[age];
    }
    return product.price;
  };

  window.getDesignCode = function (productOrId) {
    const list = window.LT_PRODUCTS || [];
    const id = typeof productOrId === 'string' ? productOrId : productOrId && productOrId.id;
    const prod = typeof productOrId === 'object' && productOrId ? productOrId : list.find((p) => p.id === id);
    if (prod && prod.code) return prod.code;
    const idx = list.findIndex((p) => p.id === id);
    const num = idx >= 0 ? idx + 1 : 1;
    return '#' + String(num).padStart(2, '0');
  };

  window.getCart = function () {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch {
      return [];
    }
  };

  window.saveCart = function (cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartUI();
  };

  window.getWishlist = function () {
    try {
      return JSON.parse(localStorage.getItem(WISHLIST_KEY)) || [];
    } catch {
      return [];
    }
  };

  const HEART_COUNTS_KEY = 'lt_clothing_heart_counts';
  const HEARTS_API_URL = 'https://little-town-otp.amilaniranjana5050.workers.dev/hearts';

  function getHeartCountsMap() {
    try {
      return JSON.parse(localStorage.getItem(HEART_COUNTS_KEY)) || {};
    } catch {
      return {};
    }
  }

  async function loadGlobalHearts() {
    try {
      const res = await fetch(HEARTS_API_URL);
      const data = await res.json();
      if (data && data.hearts && Object.keys(data.hearts).length > 0) {
        const merged = { ...getHeartCountsMap(), ...data.hearts };
        localStorage.setItem(HEART_COUNTS_KEY, JSON.stringify(merged));
        window.dispatchEvent(new CustomEvent('lt:hearts-updated'));
      }
    } catch {}
  }

  window.getHeartCount = function (productId) {
    const map = getHeartCountsMap();
    const count = Number(map[productId] || 0);
    if (count === 0 && getWishlist().includes(productId)) return 1;
    return count;
  };

  window.getProductsByHearts = function (products) {
    const list = [...(products || window.LT_PRODUCTS || [])];
    return list.sort((a, b) => window.getHeartCount(b.id) - window.getHeartCount(a.id));
  };

  window.reorderGridByHearts = function (gridEl) {
    if (!gridEl) return;
    const cards = Array.from(gridEl.children);
    if (cards.length === 0) return;
    cards.forEach((card) => {
      const id = card.getAttribute('data-product-id');
      if (!id) return;
      const countEl = card.querySelector(`[data-heart-count="${id}"]`);
      if (countEl) countEl.textContent = window.getHeartCount(id);
    });
    const orderIndex = new Map((window.LT_PRODUCTS || []).map((p, idx) => [p.id, idx]));
    const sorted = [...cards].sort((a, b) => {
      const idA = a.getAttribute('data-product-id');
      const idB = b.getAttribute('data-product-id');
      const diff = window.getHeartCount(idB) - window.getHeartCount(idA);
      if (diff !== 0) return diff;
      return (orderIndex.get(idA) ?? 0) - (orderIndex.get(idB) ?? 0);
    });
    const changed = sorted.some((el, idx) => el !== cards[idx]);
    if (changed) {
      sorted.forEach((el) => gridEl.appendChild(el));
    }
  };

  window.toggleWishlist = function (productId, btnEl) {
    let list = getWishlist();
    const exists = list.includes(productId);
    const counts = getHeartCountsMap();
    const current = Number(counts[productId] || 0);
    if (exists) {
      list = list.filter((id) => id !== productId);
      counts[productId] = Math.max(0, current - 1);
      showToast('Removed heart', 'info');
    } else {
      list.push(productId);
      counts[productId] = current + 1;
      showToast('Heart saved ♥', 'success');
    }
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    localStorage.setItem(HEART_COUNTS_KEY, JSON.stringify(counts));
    document.querySelectorAll(`[data-wishlist-btn="${productId}"]`).forEach((btn) => {
      const icon = btn.querySelector('svg');
      if (!exists) {
        btn.classList.add('text-[#D9776C]');
        btn.classList.remove('text-[#2B2623]/75');
        if (icon) icon.setAttribute('fill', 'currentColor');
      } else {
        btn.classList.remove('text-[#D9776C]');
        btn.classList.add('text-[#2B2623]/75');
        if (icon) icon.setAttribute('fill', 'none');
      }
    });
    document.querySelectorAll(`[data-heart-count="${productId}"]`).forEach((el) => {
      el.textContent = counts[productId];
    });
    window.dispatchEvent(new CustomEvent('lt:hearts-updated'));

    // Sync to global Cloudflare Worker KV so all visitors see the updated heart count
    fetch(HEARTS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: productId, delta: exists ? -1 : 1 })
    })
      .then((r) => r.json())
      .then((data) => {
        if (data && data.ok && data.hearts) {
          localStorage.setItem(HEART_COUNTS_KEY, JSON.stringify(data.hearts));
          window.dispatchEvent(new CustomEvent('lt:hearts-updated'));
        }
      })
      .catch(() => {});
  };

  // --- Toast Notifications ---
  window.showToast = function (message, type = 'success') {
    let container = document.getElementById('lt-toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    const bg = type === 'success' ? 'bg-[#2B2623] text-[#FDFBF7]' : 'bg-white text-[#2B2623] border border-[#EADFD7]';
    const dot = type === 'success' ? 'bg-[#7A9A8B]' : 'bg-[#D9776C]';
    toast.className = `flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl text-sm font-medium transform translate-y-4 opacity-0 transition-all duration-300 ${bg}`;
    toast.innerHTML = `<span class="w-2.5 h-2.5 rounded-full ${dot} shrink-0"></span><span>${message}</span>`;
    container.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.remove('translate-y-4', 'opacity-0');
    });
    setTimeout(() => {
      toast.classList.add('translate-y-2', 'opacity-0');
      setTimeout(() => toast.remove(), 300);
    }, 2800);
  };

  // --- Cart Operations ---
  window.addToCart = function (productId, age = null, qty = 1) {
    const product = (window.LT_PRODUCTS || []).find((p) => p.id === productId);
    if (!product) return;
    const selectedAge = age || product.ages[0];
    const unitPrice = window.getProductPrice(product, selectedAge);
    const cart = getCart();
    const existing = cart.find((item) => item.id === productId && item.age === selectedAge);
    if (existing) {
      existing.qty += qty;
    } else {
      cart.push({
        id: product.id,
        name: product.name,
        price: unitPrice,
        image: product.image,
        age: selectedAge,
        qty: qty
      });
    }
    saveCart(cart);
    showToast(`Added ${product.name} (${selectedAge}) to bag`);
    switchDrawerTab('bag');
    openCart();
  };

  window.updateCartQty = function (index, delta) {
    const cart = getCart();
    if (!cart[index]) return;
    cart[index].qty += delta;
    if (cart[index].qty <= 0) {
      cart.splice(index, 1);
    }
    saveCart(cart);
  };

  window.removeFromCart = function (index) {
    const cart = getCart();
    cart.splice(index, 1);
    saveCart(cart);
  };

  window.openCart = function () {
    const drawer = document.getElementById('lt-cart-drawer');
    const backdrop = document.getElementById('lt-cart-backdrop');
    if (!drawer || !backdrop) return;
    backdrop.classList.remove('pointer-events-none', 'opacity-0');
    drawer.classList.remove('translate-x-full');
    document.body.style.overflow = 'hidden';
  };

  window.closeCart = function () {
    const drawer = document.getElementById('lt-cart-drawer');
    const backdrop = document.getElementById('lt-cart-backdrop');
    if (!drawer || !backdrop) return;
    backdrop.classList.add('pointer-events-none', 'opacity-0');
    drawer.classList.add('translate-x-full');
    document.body.style.overflow = '';
  };

  function calculateCartTotals(cart) {
    const totalCount = cart.reduce((sum, item) => sum + item.qty, 0);
    const isWholesale = totalCount >= 10;
    const rawSubtotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0);
    const subtotal = isWholesale ? totalCount * 1400 : rawSubtotal;
    const discount = !isWholesale && totalCount >= 5 ? 800 : 0;
    const courier = totalCount > 0 && totalCount < 3 ? 400 : 0;
    const total = Math.max(0, subtotal - discount + courier);
    return { totalCount, isWholesale, rawSubtotal, subtotal, discount, courier, total };
  }

  function updateCartUI() {
    const cart = getCart();
    const { totalCount, isWholesale, rawSubtotal, subtotal, discount, courier, total } = calculateCartTotals(cart);

    document.querySelectorAll('.lt-cart-count').forEach((badge) => {
      badge.textContent = totalCount;
      badge.classList.toggle('hidden', totalCount === 0);
      badge.classList.remove('badge-pop');
      void badge.offsetWidth;
      badge.classList.add('badge-pop');
    });

    const itemsContainer = document.getElementById('lt-cart-items');
    const emptyState = document.getElementById('lt-cart-empty');
    const footerEl = document.getElementById('lt-cart-footer');
    const subtotalEl = document.getElementById('lt-cart-subtotal');
    const discountRow = document.getElementById('lt-cart-discount-row');
    const discountLabel = document.getElementById('lt-cart-discount-label');
    const discountEl = document.getElementById('lt-cart-discount');
    const courierEl = document.getElementById('lt-cart-courier');
    const totalEl = document.getElementById('lt-cart-total');
    const freeShipText = document.getElementById('lt-free-ship-text');
    const freeShipBar = document.getElementById('lt-free-ship-bar');

    if (!itemsContainer) return;

    if (cart.length === 0) {
      itemsContainer.innerHTML = '';
      emptyState.classList.remove('hidden');
      footerEl.classList.add('hidden');
      if (freeShipText) freeShipText.textContent = 'Buy 3+ for Free Courier • 5+ for Rs. 800 Off • 10+ Wholesale (Rs. 1,400)';
      if (freeShipBar) freeShipBar.style.width = '0%';
      return;
    }

    emptyState.classList.add('hidden');
    footerEl.classList.remove('hidden');
    subtotalEl.textContent = isWholesale ? `${formatLKR(subtotal)} (Wholesale)` : formatLKR(subtotal);
    if (discountRow && discountEl) {
      const wholesaleSavings = isWholesale ? Math.max(0, rawSubtotal - subtotal) : 0;
      const shownDiscount = isWholesale ? wholesaleSavings : discount;
      discountRow.classList.remove('hidden');
      if (discountLabel) {
        discountLabel.textContent = isWholesale
          ? 'Wholesale Savings (10+)'
          : discount > 0
            ? 'Bundle Discount (5+)'
            : 'Discount (5+ for Rs. 800 Off)';
      }
      discountEl.textContent = shownDiscount > 0 ? `− ${formatLKR(shownDiscount)}` : formatLKR(0);
    }
    if (courierEl) {
      courierEl.innerHTML = courier === 0 ? '<span class="text-[#7A9A8B] font-semibold">FREE</span>' : formatLKR(courier);
    }
    if (totalEl) totalEl.textContent = formatLKR(total);

    const pct = Math.min(100, Math.round((totalCount / 10) * 100));
    if (freeShipBar) freeShipBar.style.width = pct + '%';
    if (freeShipText) {
      if (totalCount >= 10) {
        freeShipText.innerHTML = '🎉 <strong class="text-[#7A9A8B]">Wholesale Price Unlocked!</strong> LKR 1,400/frock + Free Courier';
      } else if (totalCount >= 7) {
        freeShipText.innerHTML = `🎁 <strong class="text-[#7A9A8B]">8th Frock FREE unlocked!</strong> Choose your free frock below`;
      } else if (totalCount >= 5) {
        freeShipText.innerHTML = `🎉 <strong class="text-[#7A9A8B]">Free Courier + LKR 800 Off!</strong> Add ${7 - totalCount} more for a FREE 8th Frock!`;
      } else if (totalCount >= 3) {
        freeShipText.innerHTML = `🎉 <strong class="text-[#7A9A8B]">Free Courier Unlocked!</strong> Add ${5 - totalCount} more for LKR 800 Discount!`;
      } else if (totalCount === 2) {
        freeShipText.innerHTML = `Add <strong>1</strong> more frock for <strong class="text-[#7A9A8B]">FREE Courier</strong> (save LKR 400)!`;
      } else {
        freeShipText.innerHTML = `Add <strong>2</strong> more frocks for <strong class="text-[#7A9A8B]">FREE Courier</strong> (save LKR 400)!`;
      }
    }

    const freeGiftBox = document.getElementById('lt-free-gift-box');
    if (freeGiftBox) {
      if (totalCount >= 7 && !isWholesale && (window.LT_PRODUCTS || []).length > 0) {
        const products = window.LT_PRODUCTS || [];
        const gift = window.getFreeGift();
        const giftProd = products.find((p) => p.id === gift.id) || products[0];
        freeGiftBox.classList.remove('hidden');
        freeGiftBox.innerHTML = `
          <div class="p-3.5 rounded-2xl bg-[#EDF3F0] border border-[#C8DCD2] space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-[#2B2623]">🎁 Select Your FREE 8th Frock</span>
              <span class="px-2 py-0.5 rounded-full bg-[#7A9A8B] text-white text-[10px] font-bold">FREE</span>
            </div>
            <div class="flex gap-3 items-center">
              <img src="${giftProd.image}" alt="${giftProd.name}" class="w-14 h-16 rounded-xl object-cover bg-white shrink-0 border border-white">
              <div class="flex-1 min-w-0 space-y-1.5">
                <select onchange="setFreeGift(this.value, null)" class="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#D4E2DA] text-xs font-semibold text-[#2B2623] focus:outline-none">
                  ${products
                    .map(
                      (p) =>
                        `<option value="${p.id}" ${p.id === giftProd.id ? 'selected' : ''}>${window.getDesignCode(p)} ${p.name}</option>`
                    )
                    .join('')}
                </select>
                <select onchange="setFreeGift('${giftProd.id}', this.value)" class="w-full px-2.5 py-1.5 rounded-xl bg-white border border-[#D4E2DA] text-xs font-medium text-[#2B2623] focus:outline-none">
                  ${giftProd.ages
                    .map((a) => `<option value="${a}" ${a === gift.age ? 'selected' : ''}>Age: ${a}</option>`)
                    .join('')}
                </select>
              </div>
            </div>
          </div>
        `;
      } else {
        freeGiftBox.classList.add('hidden');
        freeGiftBox.innerHTML = '';
      }
    }

    itemsContainer.innerHTML = cart
      .map(
        (item, idx) => `
      <div class="flex gap-4 p-3 rounded-2xl bg-[#FAF6F2] border border-[#EFE6DF] transition-all">
        <a href="product.html?id=${item.id}" class="w-20 h-24 rounded-xl overflow-hidden bg-white shrink-0">
          <img src="${item.image}" alt="${item.name}" class="w-full h-full object-cover">
        </a>
        <div class="flex-1 min-w-0 flex flex-col justify-between">
          <div>
            <div class="flex justify-between items-start gap-2">
              <a href="product.html?id=${item.id}" class="text-sm font-semibold text-[#2B2623] hover:text-[#D9776C] truncate">${item.name}</a>
              <button onclick="removeFromCart(${idx})" aria-label="Remove item" class="text-[#8C7E75] hover:text-[#D9776C] p-0.5">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <p class="text-xs text-[#7A6F67] mt-0.5">Age: <span class="font-medium text-[#2B2623]">${item.age}</span></p>
          </div>
          <div class="flex items-center justify-between mt-2">
            <div class="inline-flex items-center rounded-full bg-white border border-[#EADFD7] px-1.5 py-0.5">
              <button onclick="updateCartQty(${idx}, -1)" class="w-6 h-6 flex items-center justify-center text-sm font-semibold hover:text-[#D9776C]">−</button>
              <span class="w-6 text-center text-xs font-semibold">${item.qty}</span>
              <button onclick="updateCartQty(${idx}, 1)" class="w-6 h-6 flex items-center justify-center text-sm font-semibold hover:text-[#D9776C]">+</button>
            </div>
            <span class="text-sm font-bold text-[#2B2623]">${formatLKR(item.price * item.qty)}</span>
          </div>
        </div>
      </div>`
      )
      .join('');
  }

  // --- Product Card Component ---
  window.toggleCardPhoto = function (e, productId) {
    e.preventDefault();
    e.stopPropagation();
    const cardImg = document.querySelector(`[data-card-alt-img="${productId}"]`);
    const label = document.querySelector(`[data-card-photo-label="${productId}"]`);
    if (!cardImg) return;
    const showingAlt = cardImg.classList.contains('opacity-100');
    cardImg.classList.toggle('opacity-100', !showingAlt);
    cardImg.classList.toggle('opacity-0', showingAlt);
    if (label) label.textContent = showingAlt ? '1/2' : '2/2';
  };

  window.renderProductCard = function (product, delayIndex = 0) {
    const wishlist = getWishlist();
    const isSaved = wishlist.includes(product.id);
    const delayClass = delayIndex > 0 ? `reveal-delay-${Math.min(delayIndex, 4)}` : '';
    const ageRangeText = `${product.ages[0]} – ${product.ages[product.ages.length - 1]}`;
    const designCode = window.getDesignCode(product);
    const altImage = product.gallery && product.gallery.length > 1 ? product.gallery[1] : null;

    return `
      <article data-product-id="${product.id}" class="product-card reveal ${delayClass} group relative bg-white rounded-3xl border border-[#EFE6DF] overflow-hidden flex flex-col">
        <div class="relative aspect-[4/5] bg-[#FAF5F0] overflow-hidden">
          <a href="product.html?id=${product.id}" class="block w-full h-full relative">
            <img src="${product.image}" alt="${product.name}" loading="lazy" class="product-img w-full h-full object-cover">
            ${
              altImage
                ? `<img data-card-alt-img="${product.id}" src="${altImage}" alt="${product.name} alternate view" loading="lazy" class="product-img absolute inset-0 w-full h-full object-cover opacity-0 group-hover:opacity-100 transition-opacity duration-500">`
                : ''
            }
          </a>

          <!-- Quick Actions (always visible on mobile, slide-up on desktop hover) -->
          <div class="card-actions absolute inset-x-2 sm:inset-x-3 bottom-2 sm:bottom-3 flex gap-1.5 sm:gap-2">
            <button onclick="openQuickView('${product.id}')" class="flex-1 py-2 sm:py-2.5 px-2 sm:px-3 rounded-full bg-white/95 backdrop-blur-md text-[#2B2623] text-[11px] sm:text-xs font-semibold shadow-md hover:bg-[#2B2623] hover:text-white transition-colors">
              Quick View
            </button>
            <button onclick="addToCart('${product.id}')" class="py-2 sm:py-2.5 px-3 sm:px-4 rounded-full bg-[#D9776C] text-white text-[11px] sm:text-xs font-semibold shadow-md hover:bg-[#C66358] transition-colors">
              + Bag
            </button>
          </div>
        </div>

        <div class="p-3 sm:p-5 flex-1 flex flex-col justify-between">
          <div>
            <!-- Badges & Heart Row directly under photo -->
            <div class="flex items-center justify-between gap-1.5 mb-2.5">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold tracking-wide bg-[#2B2623] text-white">${designCode}</span>
                ${
                  product.hot
                    ? `<span class="fire-badge px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold tracking-wide uppercase">🔥 ${product.badge || 'Hot'}</span>`
                    : altImage
                      ? `<button type="button" onclick="toggleCardPhoto(event, '${product.id}')" title="Switch photo" class="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-[#FAF0EC] text-[#2B2623] hover:bg-[#D9776C] hover:text-white transition-colors"><span data-card-photo-label="${product.id}">1/2</span> ↻</button>`
                      : product.badge
                        ? `<span class="px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold tracking-wide uppercase bg-[#FAF0EC] text-[#2B2623]">${product.badge}</span>`
                        : ''
                }
              </div>
              <button
                data-wishlist-btn="${product.id}"
                onclick="toggleWishlist('${product.id}', this)"
                aria-label="Save to favourites"
                class="h-7 px-2.5 rounded-full bg-[#FAF6F2] border border-[#EFE6DF] flex items-center gap-1 transition-transform hover:scale-105 shrink-0 ${
                  isSaved ? 'text-[#D9776C]' : 'text-[#2B2623]/75'
                }">
                <svg class="w-3.5 h-3.5 shrink-0" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
                </svg>
                <span data-heart-count="${product.id}" class="text-[11px] font-bold leading-none">${window.getHeartCount(product.id)}</span>
              </button>
            </div>

            <div class="flex items-center justify-between text-[10px] sm:text-[11px] font-medium text-[#8C7E75] uppercase tracking-wider mb-1 gap-1">
              <span class="truncate">${product.category}</span>
              <span class="shrink-0">${ageRangeText}</span>
            </div>
            <a href="product.html?id=${product.id}" class="block">
              <h3 class="font-serif-display text-sm sm:text-lg font-semibold text-[#2B2623] group-hover:text-[#D9776C] transition-colors leading-snug line-clamp-2">${product.name}</h3>
            </a>
            <p class="hidden sm:block text-xs text-[#7A6F67] mt-1 line-clamp-1">${product.subtitle}</p>
          </div>

          <div class="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-[#F4ECE6] flex items-center justify-between gap-1">
            <div class="flex items-baseline gap-1.5 flex-wrap">
              <span class="text-xs sm:text-base font-bold text-[#2B2623]">${
                product.priceRangeLabel ? product.priceRangeLabel : formatLKR(product.price)
              }</span>
              ${
                product.originalPrice
                  ? `<span class="text-xs text-[#A3968D] line-through">${formatLKR(product.originalPrice)}</span>`
                  : ''
              }
            </div>
            <div class="flex items-center gap-1 text-xs font-medium text-[#7A6F67]">
              <svg class="w-3.5 h-3.5 text-[#E5A93B]" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z"/></svg>
              <span>${product.rating.toFixed(1)}</span>
            </div>
          </div>
        </div>
      </article>
    `;
  };

  // --- Quick View Modal ---
  let quickViewAge = null;
  let quickViewProduct = null;
  window.openQuickView = function (productId) {
    const product = (window.LT_PRODUCTS || []).find((p) => p.id === productId);
    const modal = document.getElementById('lt-quickview-modal');
    if (!product || !modal) return;
    quickViewProduct = product;
    quickViewAge = product.ages[0];

    document.getElementById('qv-image').src = product.image;
    document.getElementById('qv-image').alt = product.name;
    const qvGallery = document.getElementById('qv-gallery');
    if (qvGallery) {
      if (product.gallery && product.gallery.length > 1) {
        qvGallery.classList.remove('hidden');
        qvGallery.innerHTML = product.gallery
          .map(
            (src, i) => `
          <button type="button" onclick="document.getElementById('qv-image').src='${src}'" class="w-12 h-14 rounded-xl overflow-hidden border-2 ${
              i === 0 ? 'border-[#D9776C]' : 'border-white'
            } shadow-md hover:border-[#D9776C] transition-colors bg-white">
            <img src="${src}" alt="" class="w-full h-full object-cover" />
          </button>`
          )
          .join('');
      } else {
        qvGallery.classList.add('hidden');
        qvGallery.innerHTML = '';
      }
    }
    document.getElementById('qv-category').textContent = `${window.getDesignCode(product)} • ${product.category}`;
    document.getElementById('qv-title').textContent = product.name;
    document.getElementById('qv-price').textContent = formatLKR(getProductPrice(product, quickViewAge));
    document.getElementById('qv-desc').textContent = product.description;
    document.getElementById('qv-fabric').textContent = product.fabric;
    document.getElementById('qv-link').href = `product.html?id=${product.id}`;

    const agesContainer = document.getElementById('qv-ages');
    agesContainer.innerHTML = product.ages
      .map(
        (age, idx) => `
      <button type="button" onclick="selectQuickViewAge('${age}', this)" class="qv-age-btn px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
          idx === 0
            ? 'bg-[#2B2623] text-white border-[#2B2623]'
            : 'bg-white text-[#2B2623] border-[#E4D8CF] hover:border-[#2B2623]'
        }">${age}</button>`
      )
      .join('');

    document.getElementById('qv-add-btn').onclick = function () {
      addToCart(product.id, quickViewAge, 1);
      closeQuickView();
    };

    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.remove('opacity-0'));
    document.body.style.overflow = 'hidden';
  };

  window.selectQuickViewAge = function (age, btn) {
    quickViewAge = age;
    if (quickViewProduct) {
      document.getElementById('qv-price').textContent = formatLKR(getProductPrice(quickViewProduct, age));
    }
    document.querySelectorAll('.qv-age-btn').forEach((b) => {
      b.className =
        'qv-age-btn px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all bg-white text-[#2B2623] border-[#E4D8CF] hover:border-[#2B2623]';
    });
    btn.className =
      'qv-age-btn px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all bg-[#2B2623] text-white border-[#2B2623]';
  };

  window.closeQuickView = function () {
    const modal = document.getElementById('lt-quickview-modal');
    if (!modal) return;
    modal.classList.add('opacity-0');
    setTimeout(() => {
      modal.classList.add('hidden');
      document.body.style.overflow = '';
    }, 220);
  };

  // --- Size Guide Modal ---
  window.openSizeGuide = function () {
    const modal = document.getElementById('lt-sizeguide-modal');
    if (!modal) return;
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.remove('opacity-0'));
  };

  window.closeSizeGuide = function () {
    const modal = document.getElementById('lt-sizeguide-modal');
    if (!modal) return;
    modal.classList.add('opacity-0');
    setTimeout(() => modal.classList.add('hidden'), 220);
  };

  // --- Checkout / Submit Order -> WhatsApp + Order History + Clear Bag ---
  window.switchDrawerTab = function (tab) {
    const bagTab = document.getElementById('lt-tab-bag');
    const histTab = document.getElementById('lt-tab-history');
    const bagView = document.getElementById('lt-bag-view');
    const histView = document.getElementById('lt-history-view');
    const footerEl = document.getElementById('lt-cart-footer');
    const progressWrap = document.getElementById('lt-progress-wrap');
    if (!bagView || !histView) return;

    const isBag = tab === 'bag';
    bagView.classList.toggle('hidden', !isBag);
    histView.classList.toggle('hidden', isBag);
    if (progressWrap) progressWrap.classList.toggle('hidden', !isBag);
    if (footerEl) {
      footerEl.classList.toggle('hidden', !isBag || getCart().length === 0);
    }

    if (bagTab && histTab) {
      bagTab.className = isBag
        ? 'flex-1 py-2 rounded-full text-xs font-semibold bg-[#2B2623] text-white transition-colors'
        : 'flex-1 py-2 rounded-full text-xs font-semibold text-[#6E625B] hover:text-[#2B2623] transition-colors';
      histTab.className = !isBag
        ? 'flex-1 py-2 rounded-full text-xs font-semibold bg-[#2B2623] text-white transition-colors'
        : 'flex-1 py-2 rounded-full text-xs font-semibold text-[#6E625B] hover:text-[#2B2623] transition-colors';
    }
    if (!isBag) renderOrderHistory();
  };

  window.toggleCheckoutForm = function (show) {
    const formWrap = document.getElementById('lt-checkout-form-wrap');
    const actionWrap = document.getElementById('lt-cart-actions-wrap');
    if (!formWrap || !actionWrap) return;
    formWrap.classList.toggle('hidden', !show);
    actionWrap.classList.toggle('hidden', show);
    if (show) {
      const user = getCurrentUser();
      if (user) {
        const n = document.getElementById('co-name');
        const p = document.getElementById('co-phone');
        const a = document.getElementById('co-address');
        if (n && !n.value) n.value = user.name || '';
        if (p && !p.value) p.value = user.displayPhone || '';
        if (a && !a.value) a.value = user.address || '';
      }
    }
  };

  async function getNextOrderId(user) {
    if (OTP_API_URL && user && user.email && user.sessionToken) {
      try {
        const res = await fetch(`${OTP_API_URL.replace(/\/$/, '')}/next-order-id`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: user.email, sessionToken: user.sessionToken })
        });
        const data = await res.json();
        if (res.ok && data.orderId) return data.orderId;
      } catch {
        // Fallback to local counter below
      }
    }
    const SEQ_KEY = 'lt_clothing_order_seq';
    const current = Number(localStorage.getItem(SEQ_KEY));
    const next = Number.isFinite(current) && current >= 1000 ? current + 1 : 1000;
    localStorage.setItem(SEQ_KEY, String(next));
    return `LT-${String(next).padStart(6, '0')}`;
  }

  window.submitOrder = async function (e) {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) {
      showToast('Please sign in with your email to place an order', 'info');
      openAccountModal();
      return;
    }
    const cart = getCart();
    if (cart.length === 0) return;

    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalBtnText = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Placing Order...';
    }

    const name = document.getElementById('co-name').value.trim();
    const phone = document.getElementById('co-phone').value.trim();
    const address = document.getElementById('co-address').value.trim();
    const payment = document.getElementById('co-payment').value;

    const { totalCount, isWholesale, rawSubtotal, subtotal, discount, courier, total } = calculateCartTotals(cart);
    const wholesaleSavings = isWholesale ? Math.max(0, rawSubtotal - subtotal) : 0;
    const shownDiscount = isWholesale ? wholesaleSavings : discount;

    const lines = cart
      .map((i) => `• ${window.getDesignCode(i.id)} ${i.name} (${i.age}) x${i.qty} — ${formatLKR((isWholesale ? 1400 : i.price) * i.qty)}`)
      .join('\n');
    const gift = window.getFreeGift();
    const giftProd = (window.LT_PRODUCTS || []).find((p) => p.id === gift.id);
    const giftLine =
      !isWholesale && totalCount >= 7 && giftProd
        ? `🎁 FREE 8th Frock: ${window.getDesignCode(giftProd)} ${giftProd.name} (${gift.age}) — FREE`
        : null;

    const orderId = await getNextOrderId(user);
    const extra = [
      isWholesale ? `Wholesale Rate (10+): LKR 1,400/frock` : null,
      giftLine,
      shownDiscount > 0 ? `Discount: -${formatLKR(shownDiscount)}` : null,
      `Courier Charge: ${courier === 0 ? 'FREE (3+ frocks)' : formatLKR(courier)}`
    ]
      .filter(Boolean)
      .join('\n');

    const summary = `Hello Little Town Clothing! New Order *#${orderId}*\n\n*Customer Details:*\nName: ${name}\nPhone: ${phone}\nAddress: ${address}\nPayment: ${payment}\n\n*Items:*\n${lines}\n\nSubtotal: ${formatLKR(subtotal)}\n${extra}\n*Total: ${formatLKR(total)}*`;

    const newOrder = {
      id: orderId,
      date: new Date().toLocaleString('en-LK', { dateStyle: 'medium', timeStyle: 'short' }),
      customer: { name, phone, address, payment },
      items: cart,
      giftLine,
      total,
      summary
    };
    const orders = getOrderHistory();
    orders.unshift(newOrder);
    saveOrderHistory(orders);
    syncCloudOrders('add', newOrder);

    // Clear bucket & reset form, switch to Order History tab
    saveCart([]);
    e.target.reset();
    toggleCheckoutForm(false);
    switchDrawerTab('history');
    showToast(`Order #${orderId} submitted! Email & WhatsApp notification sent.`, 'success');

    // Send instant email notification to store owner (upekshi12@gmail.com)
    fetch('https://formsubmit.co/ajax/upekshi12@gmail.com', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        _subject: `New Little Town Order #${orderId} (${formatLKR(total)})`,
        _template: 'table',
        Order_ID: orderId,
        Customer_Name: name,
        Phone_WhatsApp: phone,
        Delivery_Address: address,
        Payment_Method: payment,
        Order_Details: summary
      })
    }).catch(() => {});

    // Optional browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(`Little Town Order #${orderId}`, {
        body: `Thank you ${name}! Your order (${formatLKR(total)}) has been submitted.`
      });
    }

    if (navigator.clipboard) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = originalBtnText;
    }
    const waUrl = `https://wa.me/94761212682?text=${encodeURIComponent(summary)}`;
    const win = window.open(waUrl, '_blank', 'noopener');
    if (!win) window.location.href = waUrl;
  };

  window.quickWhatsAppOrder = function () {
    const cart = getCart();
    if (cart.length === 0) return;
    const { totalCount, isWholesale, rawSubtotal, subtotal, discount, courier, total } = calculateCartTotals(cart);
    const wholesaleSavings = isWholesale ? Math.max(0, rawSubtotal - subtotal) : 0;
    const shownDiscount = isWholesale ? wholesaleSavings : discount;
    const lines = cart
      .map((i) => `• ${window.getDesignCode(i.id)} ${i.name} (${i.age}) x${i.qty} — ${formatLKR((isWholesale ? 1400 : i.price) * i.qty)}`)
      .join('\n');
    const gift = window.getFreeGift();
    const giftProd = (window.LT_PRODUCTS || []).find((p) => p.id === gift.id);
    const giftLine =
      !isWholesale && totalCount >= 7 && giftProd
        ? `🎁 FREE 8th Frock: ${window.getDesignCode(giftProd)} ${giftProd.name} (${gift.age}) — FREE`
        : null;
    const extra = [
      isWholesale ? `Wholesale Rate (10+): LKR 1,400/frock` : null,
      giftLine,
      shownDiscount > 0 ? `Discount: -${formatLKR(shownDiscount)}` : null,
      `Courier Charge: ${courier === 0 ? 'FREE (3+ frocks)' : formatLKR(courier)}`
    ]
      .filter(Boolean)
      .join('\n');
    const summary = `Hello Little Town Clothing! I'd like to order:\n\n${lines}\n\nSubtotal: ${formatLKR(subtotal)}\n${extra}\n*Total: ${formatLKR(total)}*`;
    if (navigator.clipboard) navigator.clipboard.writeText(summary).catch(() => {});
    const waUrl = `https://wa.me/94761212682?text=${encodeURIComponent(summary)}`;
    const win = window.open(waUrl, '_blank', 'noopener');
    if (!win) window.location.href = waUrl;
  };

  window.resendOrderWhatsApp = function (orderId) {
    const order = getOrderHistory().find((o) => o.id === orderId);
    if (!order) return;
    const waUrl = `https://wa.me/94761212682?text=${encodeURIComponent(order.summary)}`;
    window.open(waUrl, '_blank', 'noopener');
  };

  function renderOrderHistory() {
    const listEl = document.getElementById('lt-history-list');
    const countBadge = document.getElementById('lt-history-count');
    const clearBtn = document.getElementById('lt-clear-history-btn');
    const orders = getOrderHistory();

    if (countBadge) {
      countBadge.textContent = orders.length;
      countBadge.classList.toggle('hidden', orders.length === 0);
    }
    if (!listEl) return;

    if (clearBtn) clearBtn.classList.toggle('hidden', orders.length === 0);

    if (orders.length === 0) {
      listEl.innerHTML = `
        <div class="text-center py-14">
          <p class="font-serif-display text-lg font-semibold text-[#2B2623]">No past orders yet</p>
          <p class="text-xs text-[#7A6F67] mt-1">Submitted orders will appear here after checkout.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = orders
      .map(
        (o) => `
      <div class="p-4 rounded-2xl bg-white border border-[#EFE6DF] space-y-2.5 shadow-xs">
        <div class="flex items-center justify-between">
          <span class="text-xs font-bold text-[#2B2623]">Order #${o.id}</span>
          <span class="px-2.5 py-0.5 rounded-full bg-[#EDF3F0] text-[#7A9A8B] text-[10px] font-bold">Submitted</span>
        </div>
        <p class="text-[11px] text-[#8C7E75]">${o.date} • ${o.customer.payment}</p>
        <div class="text-xs text-[#5E534D] space-y-0.5 border-y border-[#F4ECE6] py-2">
          ${o.items.map((i) => `<div>• ${window.getDesignCode(i.id)} ${i.name} (${i.age}) ×${i.qty}</div>`).join('')}
          ${o.giftLine ? `<div class="text-[#7A9A8B] font-semibold">${o.giftLine}</div>` : ''}
        </div>
        <div class="flex items-center justify-between pt-0.5">
          <span class="text-sm font-bold text-[#2B2623]">Total: ${formatLKR(o.total)}</span>
          <button onclick="resendOrderWhatsApp('${o.id}')" class="px-3 py-1.5 rounded-full bg-[#FAF0EC] text-[#D9776C] text-[11px] font-semibold hover:bg-[#D9776C] hover:text-white transition-colors">
            Send on WhatsApp
          </button>
        </div>
      </div>`
      )
      .join('');
  }

  // --- Inject Shared Overlays (Cart Drawer, Quick View, Size Guide, Toast) ---
  function injectSharedOverlays() {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <!-- Toast Container -->
      <div id="lt-toast-container" class="fixed bottom-5 right-5 z-[90] flex flex-col gap-2 pointer-events-none"></div>

      <!-- Cart Backdrop -->
      <div id="lt-cart-backdrop" onclick="closeCart()" class="fixed inset-0 bg-[#2B2623]/40 backdrop-blur-xs z-[70] opacity-0 pointer-events-none transition-opacity duration-300"></div>

      <!-- Cart Drawer -->
      <aside id="lt-cart-drawer" class="fixed top-0 right-0 h-[100dvh] w-full max-w-md bg-[#FDFBF7] z-[80] shadow-2xl transform translate-x-full transition-transform duration-300 ease-out flex flex-col">
        <div class="p-4 sm:p-6 border-b border-[#EFE6DF] space-y-3">
          <div class="flex items-center justify-between">
            <div>
              <h2 class="font-serif-display text-2xl font-semibold text-[#2B2623]">Your Little Bag</h2>
              <p id="lt-free-ship-text" class="text-xs text-[#7A6F67] mt-0.5">Buy 3+ for Free Courier • 5+ Rs. 800 Off</p>
            </div>
            <button onclick="closeCart()" aria-label="Close bag" class="w-9 h-9 rounded-full bg-[#FAF0EC] flex items-center justify-center text-[#2B2623] hover:bg-[#D9776C] hover:text-white transition-colors">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          </div>
          <div class="flex gap-2 p-1 rounded-full bg-[#FAF0EC]">
            <button id="lt-tab-bag" type="button" onclick="switchDrawerTab('bag')" class="flex-1 py-2 rounded-full text-xs font-semibold bg-[#2B2623] text-white transition-colors">Bag</button>
            <button id="lt-tab-history" type="button" onclick="switchDrawerTab('history')" class="flex-1 py-2 rounded-full text-xs font-semibold text-[#6E625B] hover:text-[#2B2623] transition-colors flex items-center justify-center gap-1.5">
              <span>Order History</span>
              <span id="lt-history-count" class="hidden px-1.5 py-0.5 rounded-full bg-[#D9776C] text-white text-[10px] font-bold leading-none">0</span>
            </button>
          </div>
        </div>
        <div id="lt-progress-wrap" class="px-6 pt-2">
          <div class="w-full h-1.5 bg-[#EFE6DF] rounded-full overflow-hidden">
            <div id="lt-free-ship-bar" class="h-full bg-[#7A9A8B] rounded-full transition-all duration-500" style="width: 0%"></div>
          </div>
        </div>

        <div id="lt-bag-view" class="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          <div id="lt-cart-items" class="space-y-3"></div>
          <div id="lt-free-gift-box" class="hidden"></div>
          <div id="lt-cart-empty" class="hidden text-center py-16">
            <div class="w-16 h-16 mx-auto rounded-full bg-[#FAF0EC] flex items-center justify-center text-[#D9776C] mb-4">
              <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
            </div>
            <p class="font-serif-display text-lg font-semibold">Your bag is empty</p>
            <p class="text-sm text-[#7A6F67] mt-1 mb-6">Explore adorable frocks for 3M–12 years.</p>
            <a href="shop.html" onclick="closeCart()" class="inline-block px-6 py-3 rounded-full bg-[#2B2623] text-white text-sm font-semibold hover:bg-[#D9776C] transition-colors">Browse Frocks</a>
          </div>
        </div>

        <div id="lt-history-view" class="hidden flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-xs font-semibold uppercase tracking-wider text-[#8C7E75]">Saved Orders</span>
            <button id="lt-clear-history-btn" type="button" onclick="clearOrderHistory()" class="hidden text-xs font-semibold text-[#D9776C] hover:underline">Clear History</button>
          </div>
          <div id="lt-history-list" class="space-y-3"></div>
        </div>

        <div id="lt-cart-footer" class="hidden p-4 sm:p-6 border-t border-[#EFE6DF] bg-white space-y-3">
          <div class="space-y-1 text-sm">
            <div class="flex items-center justify-between text-[#7A6F67]">
              <span>Subtotal</span>
              <span id="lt-cart-subtotal" class="font-semibold text-[#2B2623]">LKR 0</span>
            </div>
            <div id="lt-cart-discount-row" class="flex items-center justify-between text-[#7A9A8B]">
              <span id="lt-cart-discount-label">Discount (5+ for Rs. 800 Off)</span>
              <span id="lt-cart-discount" class="font-semibold">LKR 0</span>
            </div>
            <div class="flex items-center justify-between text-[#7A6F67]">
              <span>Courier Charge</span>
              <span id="lt-cart-courier" class="font-semibold text-[#2B2623]">LKR 400</span>
            </div>
            <div class="pt-1.5 border-t border-[#EFE6DF] flex items-center justify-between">
              <span class="font-semibold text-[#2B2623]">Total</span>
              <span id="lt-cart-total" class="text-xl font-bold text-[#2B2623]">LKR 0</span>
            </div>
          </div>

          <div id="lt-cart-actions-wrap" class="space-y-2">
            <p class="text-[11px] text-[#8C7E75]">3+ Free Courier • 5+ Rs. 800 Off • 7+ Free Frock • 10+ Wholesale</p>
            <div class="flex gap-2">
              <button type="button" onclick="clearBag()" class="px-3.5 py-3.5 rounded-full bg-[#FAF0EC] text-[#6E625B] text-xs font-semibold hover:bg-[#EFE6DF] transition-colors">
                Clear
              </button>
              <button type="button" onclick="quickWhatsAppOrder()" class="flex-1 py-3.5 rounded-full bg-[#2B2623] text-white font-semibold text-xs sm:text-sm hover:bg-[#7A9A8B] transition-colors">
                WhatsApp Order
              </button>
              <button type="button" onclick="toggleCheckoutForm(true)" class="flex-1 py-3.5 rounded-full bg-[#D9776C] text-white font-semibold text-xs sm:text-sm shadow-lg shadow-[#D9776C]/25 hover:bg-[#C66358] transition-all flex items-center justify-center gap-1.5">
                <span>Submit Order</span>
                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
              </button>
            </div>
          </div>

          <form id="lt-checkout-form-wrap" onsubmit="submitOrder(event)" class="hidden space-y-2.5 pt-1">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold uppercase tracking-wider text-[#2B2623]">Delivery Details</span>
              <button type="button" onclick="toggleCheckoutForm(false)" class="text-xs font-semibold text-[#8C7E75] hover:text-[#2B2623]">← Back</button>
            </div>
            <input id="co-name" type="text" required placeholder="Your Name *" class="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-xs focus:outline-none focus:border-[#D9776C]" />
            <div class="grid grid-cols-2 gap-2">
              <input id="co-phone" type="tel" required placeholder="Phone / WhatsApp *" class="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-xs focus:outline-none focus:border-[#D9776C]" />
              <select id="co-payment" class="w-full px-3 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-xs font-medium focus:outline-none focus:border-[#D9776C]">
                <option value="Cash on Delivery">Cash on Delivery</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </select>
            </div>
            <input id="co-address" type="text" required placeholder="Delivery Address *" class="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-xs focus:outline-none focus:border-[#D9776C]" />
            <button type="submit" class="w-full py-3.5 rounded-full bg-[#2B2623] text-white font-semibold text-sm hover:bg-[#D9776C] transition-colors">
              Confirm & Send to WhatsApp →
            </button>
          </form>
        </div>
      </aside>

      <!-- Quick View Modal -->
      <div id="lt-quickview-modal" class="hidden opacity-0 fixed inset-0 z-[85] bg-[#2B2623]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 transition-opacity duration-200">
        <div class="bg-[#FDFBF7] rounded-3xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl grid md:grid-cols-2 relative">
          <button onclick="closeQuickView()" aria-label="Close quick view" class="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 flex items-center justify-center text-[#2B2623] hover:bg-[#2B2623] hover:text-white transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
          <div class="relative aspect-[4/5] bg-[#FAF5F0]">
            <img id="qv-image" src="" alt="" class="w-full h-full object-cover">
            <div id="qv-gallery" class="hidden absolute bottom-3 left-3 flex gap-2"></div>
          </div>
          <div class="p-6 sm:p-7 flex flex-col justify-between">
            <div>
              <span id="qv-category" class="text-[11px] font-semibold uppercase tracking-widest text-[#D9776C]"></span>
              <h3 id="qv-title" class="font-serif-display text-2xl font-bold text-[#2B2623] mt-1"></h3>
              <p id="qv-price" class="text-lg font-bold text-[#2B2623] mt-2"></p>
              <p id="qv-desc" class="text-sm text-[#6E625B] mt-3 leading-relaxed"></p>
              <p class="text-xs text-[#7A6F67] mt-3">Fabric: <strong id="qv-fabric" class="text-[#2B2623]"></strong></p>

              <div class="mt-5">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-semibold uppercase tracking-wider text-[#2B2623]">Select Age (6M–14Y)</span>
                  <button onclick="openSizeGuide()" class="text-xs text-[#D9776C] underline">Size Guide</button>
                </div>
                <div id="qv-ages" class="flex flex-wrap gap-2"></div>
              </div>
            </div>

            <div class="mt-6 space-y-2.5">
              <button id="qv-add-btn" class="w-full py-3.5 rounded-full bg-[#2B2623] text-white text-sm font-semibold hover:bg-[#D9776C] transition-colors">Add to Bag</button>
              <a id="qv-link" href="#" class="block text-center text-xs font-semibold text-[#7A6F67] hover:text-[#2B2623] py-1">View Full Details →</a>
            </div>
          </div>
        </div>
      </div>

      <!-- WhatsApp Account Modal -->
      <div id="lt-account-modal" class="hidden opacity-0 fixed inset-0 z-[90] bg-[#2B2623]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 transition-opacity duration-200">
        <div class="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-6 shadow-2xl relative">
          <button onclick="closeAccountModal()" aria-label="Close account" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#FAF0EC] flex items-center justify-center text-[#2B2623] hover:bg-[#D9776C] hover:text-white transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
          <span class="text-[11px] font-semibold uppercase tracking-widest text-[#D9776C]">Little Town Member</span>
          <h3 class="font-serif-display text-2xl font-bold text-[#2B2623] mt-0.5 mb-4">Customer Account</h3>
          <div id="lt-account-body"></div>
        </div>
      </div>

      <!-- Size Guide Modal -->
      <div id="lt-sizeguide-modal" class="hidden opacity-0 fixed inset-0 z-[90] bg-[#2B2623]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 transition-opacity duration-200">
        <div class="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-7 shadow-2xl relative">
          <button onclick="closeSizeGuide()" aria-label="Close size guide" class="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#FAF0EC] flex items-center justify-center text-[#2B2623] hover:bg-[#D9776C] hover:text-white transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
          <span class="text-[11px] font-semibold uppercase tracking-widest text-[#D9776C]">Little Town — Cuteness with Clothing</span>
          <h3 class="font-serif-display text-2xl font-bold text-[#2B2623] mt-0.5">Kids Frock Size Chart</h3>
          <p class="text-xs text-[#7A6F67] mt-1 mb-4">All measurements in <strong>inches</strong>. Height is measured from Shoulder to Knee.</p>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs border-collapse">
              <thead>
                <tr class="border-b border-[#EFE6DF] text-[#8C7E75] uppercase">
                  <th class="py-2.5 pr-3">Size</th>
                  <th class="py-2.5 px-3">Chest (in)</th>
                  <th class="py-2.5 px-3">Waist (in)</th>
                  <th class="py-2.5 pl-3">Height (Shoulder–Knee)</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#F4ECE6] text-[#2B2623]">
                <tr><td class="py-2 pr-3 font-semibold">6–12M</td><td class="py-2 px-3">19"</td><td class="py-2 px-3">18"</td><td class="py-2 pl-3">14"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">12–18M</td><td class="py-2 px-3">20"</td><td class="py-2 px-3">19"</td><td class="py-2 pl-3">16"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">18–24M</td><td class="py-2 px-3">21"</td><td class="py-2 px-3">20"</td><td class="py-2 pl-3">18"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">2–3Y</td><td class="py-2 px-3">22"</td><td class="py-2 px-3">21"</td><td class="py-2 pl-3">19"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">3–4Y</td><td class="py-2 px-3">23"</td><td class="py-2 px-3">22"</td><td class="py-2 pl-3">21"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">4–5Y</td><td class="py-2 px-3">24"</td><td class="py-2 px-3">23"</td><td class="py-2 pl-3">24"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">5–6Y</td><td class="py-2 px-3">25"</td><td class="py-2 px-3">24"</td><td class="py-2 pl-3">25"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">6–8Y</td><td class="py-2 px-3">27"</td><td class="py-2 px-3">25"</td><td class="py-2 pl-3">27"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">8–10Y</td><td class="py-2 px-3">29.5"</td><td class="py-2 px-3">27"</td><td class="py-2 pl-3">30"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">10–12Y</td><td class="py-2 px-3">31"</td><td class="py-2 px-3">28"</td><td class="py-2 pl-3">32"</td></tr>
                <tr><td class="py-2 pr-3 font-semibold">12–14Y</td><td class="py-2 px-3">32.5"</td><td class="py-2 px-3">29"</td><td class="py-2 pl-3">34"</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper);
  }

  // --- Scroll Reveal & Navbar ---
  window.initScrollReveal = function () {
    const els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('active'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('active');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -30px 0px' }
    );
    els.forEach((el) => observer.observe(el));
  };

  function initNavbar() {
    const nav = document.getElementById('lt-navbar');
    if (nav) {
      const onScroll = () => {
        nav.classList.toggle('nav-scrolled', window.scrollY > 24);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    const mobileBtn = document.getElementById('lt-mobile-menu-btn');
    const mobileMenu = document.getElementById('lt-mobile-menu');
    if (mobileBtn && mobileMenu) {
      mobileBtn.addEventListener('click', () => {
        mobileMenu.classList.toggle('hidden');
      });
    }
  }

  // --- Email OTP Customer Account ---
  window.openAccountModal = function () {
    const modal = document.getElementById('lt-account-modal');
    if (!modal) return;
    renderAccountModal();
    modal.classList.remove('hidden');
    requestAnimationFrame(() => modal.classList.remove('opacity-0'));
  };

  window.closeAccountModal = function () {
    const modal = document.getElementById('lt-account-modal');
    if (!modal) return;
    modal.classList.add('opacity-0');
    setTimeout(() => modal.classList.add('hidden'), 220);
  };

  let pendingOtpState = null;

  window.sendEmailOtp = async function (e) {
    e.preventDefault();
    const rawEmail = document.getElementById('acc-email').value;
    const email = normalizeEmail(rawEmail);
    const rawPhone = document.getElementById('acc-phone').value.trim();
    const name = document.getElementById('acc-name').value.trim();
    const address = document.getElementById('acc-address').value.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showToast('Please enter a valid email address', 'info');
      return;
    }
    if (rawPhone && normalizePhone(rawPhone).length < 9) {
      showToast('Please enter a valid WhatsApp number', 'info');
      return;
    }

    if (!OTP_API_URL) {
      // Fallback until Cloudflare Worker URL is pasted into OTP_API_URL
      completeEmailSignIn(email, rawPhone, name, address);
      showToast('OTP Worker URL not set yet — signed in locally!', 'info');
      return;
    }

    const btn = document.getElementById('acc-send-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Sending OTP...';
    }
    try {
      const res = await fetch(`${OTP_API_URL.replace(/\/$/, '')}/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Failed to send OTP');
      }
      pendingOtpState = { email, rawPhone, name, address, token: data.token };
      renderAccountModal();
      showToast('6-digit OTP sent to your email!', 'success');
    } catch (err) {
      showToast(err.message || 'Could not send OTP', 'info');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Send Email OTP';
      }
    }
  };

  window.verifyEmailOtp = async function (e) {
    e.preventDefault();
    if (!pendingOtpState) return;
    const otp = document.getElementById('acc-otp').value.trim();
    const btn = document.getElementById('acc-verify-btn');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Verifying...';
    }
    try {
      const res = await fetch(`${OTP_API_URL.replace(/\/$/, '')}/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: pendingOtpState.email,
          otp,
          token: pendingOtpState.token
        })
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        throw new Error(data.error || 'Invalid OTP');
      }
      const { email, rawPhone, name, address } = pendingOtpState;
      pendingOtpState = null;
      completeEmailSignIn(email, rawPhone, name, address, data.sessionToken, data.orders);
    } catch (err) {
      showToast(err.message || 'Verification failed', 'info');
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Verify & Sign In';
      }
    }
  };

  window.cancelOtpStep = function () {
    pendingOtpState = null;
    renderAccountModal();
  };

  function completeEmailSignIn(email, rawPhone, name, address, sessionToken = null, cloudOrders = null) {
    const accounts = getAccounts();
    const existing = accounts[email];
    const localOrders = (existing && existing.orders) || [];
    let mergedOrders = localOrders;
    if (Array.isArray(cloudOrders)) {
      const seen = new Set(cloudOrders.map((o) => o.id));
      mergedOrders = [...cloudOrders, ...localOrders.filter((o) => !seen.has(o.id))];
    }
    accounts[email] = {
      accountKey: email,
      email,
      sessionToken: sessionToken || (existing && existing.sessionToken) || null,
      displayPhone: rawPhone || (existing && existing.displayPhone) || '',
      name: name || (existing && existing.name) || 'Valued Customer',
      address: address || (existing && existing.address) || '',
      orders: mergedOrders
    };
    saveAccounts(accounts);
    localStorage.setItem(CURRENT_USER_KEY, email);
    updateAccountUI();
    renderOrderHistory();
    closeAccountModal();
    showToast(`Verified & signed in as ${accounts[email].name}!`, 'success');
  }

  window.signOutAccount = function () {
    localStorage.removeItem(CURRENT_USER_KEY);
    updateAccountUI();
    renderOrderHistory();
    renderAccountModal();
    showToast('Signed out', 'info');
  };

  function updateAccountUI() {
    const user = getCurrentUser();
    const btn = document.getElementById('lt-account-btn');
    const bagBtn = document.querySelector('button[onclick="openCart()"]');
    if (bagBtn) {
      bagBtn.classList.remove('hidden');
      bagBtn.classList.add('inline-flex');
    }
    if (!btn) return;
    if (user) {
      const first = (user.name || 'Account').split(' ')[0];
      btn.innerHTML = `<span class="w-2 h-2 rounded-full bg-[#7A9A8B] shrink-0"></span><span class="truncate">Hi, ${first}</span>`;
    } else {
      btn.innerHTML = `<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg><span>Sign In</span>`;
    }
  }

  function renderAccountModal() {
    const body = document.getElementById('lt-account-body');
    if (!body) return;
    const user = getCurrentUser();
    if (user) {
      body.innerHTML = `
        <div class="space-y-4">
          <div class="p-4 rounded-2xl bg-[#FAF0EC] border border-[#EEDAD3] flex items-center gap-3.5">
            <div class="w-12 h-12 rounded-full bg-[#2B2623] text-white flex items-center justify-center font-serif-display text-xl font-bold shrink-0">
              ${(user.name || 'L')[0].toUpperCase()}
            </div>
            <div class="min-w-0">
              <p class="font-serif-display text-lg font-bold text-[#2B2623] truncate">${user.name}</p>
              ${user.email ? `<p class="text-xs text-[#6E625B] truncate">Email: <strong>${user.email}</strong></p>` : ''}
              ${user.displayPhone ? `<p class="text-xs text-[#6E625B]">WhatsApp: <strong>${user.displayPhone}</strong></p>` : ''}
              ${user.address ? `<p class="text-xs text-[#8C7E75] truncate mt-0.5">${user.address}</p>` : ''}
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5 text-center">
            <div class="p-3 rounded-2xl bg-[#FAF6F2] border border-[#EFE6DF]">
              <p class="text-lg font-bold text-[#2B2623]">${(user.orders || []).length}</p>
              <p class="text-[11px] text-[#7A6F67]">Saved Orders</p>
            </div>
            <div class="p-3 rounded-2xl bg-[#FAF6F2] border border-[#EFE6DF]">
              <p class="text-lg font-bold text-[#7A9A8B]">Verified</p>
              <p class="text-[11px] text-[#7A6F67]">Member Profile</p>
            </div>
          </div>
          <div class="flex gap-2.5 pt-1">
            <button type="button" onclick="closeAccountModal(); openCart(); switchDrawerTab('history');" class="flex-1 py-3 rounded-full bg-[#2B2623] text-white text-xs font-semibold hover:bg-[#D9776C] transition-colors">
              My Orders
            </button>
            <button type="button" onclick="signOutAccount()" class="px-5 py-3 rounded-full bg-[#FAF0EC] text-[#D9776C] text-xs font-semibold hover:bg-[#EFE6DF] transition-colors">
              Sign Out
            </button>
          </div>
        </div>`;
    } else if (pendingOtpState) {
      body.innerHTML = `
        <form onsubmit="verifyEmailOtp(event)" class="space-y-4">
          <div class="p-3.5 rounded-2xl bg-[#EDF3F0] border border-[#C8DCD2] text-xs text-[#2B2623]">
            We sent a 6-digit OTP to <strong>${pendingOtpState.email}</strong>. Please check your inbox (or spam folder).
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[#8C7E75] mb-1">Enter 6-Digit OTP *</label>
            <input id="acc-otp" type="text" inputmode="numeric" maxlength="6" required placeholder="123456" class="w-full px-4 py-3 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-center text-lg font-bold tracking-[0.35em] focus:outline-none focus:border-[#D9776C]" />
          </div>
          <div class="flex gap-2">
            <button type="button" onclick="cancelOtpStep()" class="px-4 py-3 rounded-full bg-[#FAF0EC] text-[#6E625B] text-xs font-semibold">← Back</button>
            <button id="acc-verify-btn" type="submit" class="flex-1 py-3 rounded-full bg-[#2B2623] text-white text-sm font-semibold hover:bg-[#D9776C] transition-colors">
              Verify & Sign In
            </button>
          </div>
        </form>`;
    } else {
      body.innerHTML = `
        <form onsubmit="sendEmailOtp(event)" class="space-y-3.5">
          <p class="text-xs text-[#6E625B]">Sign in with your email to verify your account, auto-fill delivery details, and view your order history.</p>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[#8C7E75] mb-1">Email Address *</label>
            <input id="acc-email" type="email" required placeholder="e.g. dilani@gmail.com" class="w-full px-4 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-sm focus:outline-none focus:border-[#D9776C]" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[#8C7E75] mb-1">Your Name *</label>
            <input id="acc-name" type="text" required placeholder="e.g. Dilani Perera" class="w-full px-4 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-sm focus:outline-none focus:border-[#D9776C]" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[#8C7E75] mb-1">WhatsApp Number *</label>
            <input id="acc-phone" type="tel" required placeholder="e.g. 077 123 4567" class="w-full px-4 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-sm focus:outline-none focus:border-[#D9776C]" />
          </div>
          <div>
            <label class="block text-[11px] font-semibold uppercase tracking-wider text-[#8C7E75] mb-1">Delivery Address</label>
            <input id="acc-address" type="text" placeholder="Optional — saved for fast checkout" class="w-full px-4 py-2.5 rounded-xl bg-[#FAF6F2] border border-[#E4D8CF] text-sm focus:outline-none focus:border-[#D9776C]" />
          </div>
          <button id="acc-send-btn" type="submit" class="w-full py-3.5 rounded-full bg-[#2B2623] text-white text-sm font-semibold hover:bg-[#D9776C] transition-colors">
            ${OTP_API_URL ? 'Send Email OTP' : 'Continue with Email'}
          </button>
        </form>`;
    }
  }

  function injectAccountNavButton() {
    const bagBtn = document.querySelector('button[onclick="openCart()"]');
    if (!bagBtn || document.getElementById('lt-account-btn')) return;
    bagBtn.classList.add('shrink-0', 'whitespace-nowrap');
    const accBtn = document.createElement('button');
    accBtn.id = 'lt-account-btn';
    accBtn.type = 'button';
    accBtn.onclick = window.openAccountModal;
    accBtn.className =
      'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-full bg-[#FAF0EC] text-[#2B2623] text-xs font-semibold hover:bg-[#EEDAD3] transition-colors max-w-[105px] sm:max-w-[160px] whitespace-nowrap shrink-0';
    bagBtn.parentNode.insertBefore(accBtn, bagBtn);
    updateAccountUI();
  }

  function initDecemberSnow() {
    if (new Date().getMonth() !== 11) return; // Active only in December
    if (document.getElementById('lt-snow-layer')) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const layer = document.createElement('div');
    layer.id = 'lt-snow-layer';
    layer.className = 'lt-snow-layer';
    layer.setAttribute('aria-hidden', 'true');

    const isMobile = window.innerWidth < 640;
    const count = isMobile ? 20 : 34;
    const glyphs = ['❄', '❅', '✦'];

    for (let i = 0; i < count; i++) {
      const flake = document.createElement('span');
      const useGlyph = i % 3 === 0;
      const size = useGlyph ? (10 + (i % 4) * 3) : (5 + (i % 5) * 2);
      flake.className = `lt-snowflake ${useGlyph ? 'lt-snowflake-glyph' : 'lt-snowflake-dot'}`;
      if (useGlyph) {
        flake.textContent = glyphs[i % glyphs.length];
        flake.style.fontSize = `${size}px`;
      } else {
        flake.style.width = `${size}px`;
        flake.style.height = `${size}px`;
      }
      flake.style.left = `${((i * 100) / count + (Math.random() * 4 - 2)).toFixed(2)}vw`;
      flake.style.setProperty('--fall-dur', `${(9 + Math.random() * 9).toFixed(2)}s`);
      flake.style.setProperty('--fall-delay', `${(-Math.random() * 14).toFixed(2)}s`);
      flake.style.setProperty('--sway', `${(Math.random() > 0.5 ? 1 : -1) * (18 + Math.round(Math.random() * 34))}px`);
      flake.style.setProperty('--flake-opacity', (0.45 + Math.random() * 0.45).toFixed(2));
      layer.appendChild(flake);
    }

    document.body.appendChild(layer);
  }

  function injectBackToTop() {
    if (document.getElementById('lt-back-to-top')) return;
    const btn = document.createElement('button');
    btn.id = 'lt-back-to-top';
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Back to top');
    btn.className =
      'fixed bottom-5 left-5 z-[55] w-10 h-10 rounded-full bg-white/95 backdrop-blur-md border border-[#EADFD7] text-[#2B2623] shadow-lg flex items-center justify-center opacity-0 pointer-events-none translate-y-2 transition-all duration-300 hover:bg-[#2B2623] hover:text-white';
    btn.innerHTML =
      '<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>';
    btn.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' });
    document.body.appendChild(btn);

    window.addEventListener(
      'scroll',
      () => {
        const show = window.scrollY > 420;
        btn.classList.toggle('opacity-0', !show);
        btn.classList.toggle('pointer-events-none', !show);
        btn.classList.toggle('translate-y-2', !show);
      },
      { passive: true }
    );
  }

  document.addEventListener('DOMContentLoaded', () => {
    injectSharedOverlays();
    injectAccountNavButton();
    updateCartUI();
    renderOrderHistory();
    syncCloudOrders('list');
    loadGlobalHearts();
    initNavbar();
    initScrollReveal();
    initDecemberSnow();
    injectBackToTop();
  });
})();
