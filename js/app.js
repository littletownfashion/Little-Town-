// Little Town Clothing — Shared App Logic, Cart, Modals & Animations
(function () {
  const CART_KEY = 'lt_clothing_cart';
  const WISHLIST_KEY = 'lt_clothing_wishlist';
  const FREE_GIFT_KEY = 'lt_clothing_free_gift';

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

  window.toggleWishlist = function (productId, btnEl) {
    let list = getWishlist();
    const exists = list.includes(productId);
    if (exists) {
      list = list.filter((id) => id !== productId);
      showToast('Removed from saved favourites', 'info');
    } else {
      list.push(productId);
      showToast('Saved to your favourites ♥', 'success');
    }
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(list));
    document.querySelectorAll(`[data-wishlist-btn="${productId}"]`).forEach((btn) => {
      const icon = btn.querySelector('svg');
      if (!exists) {
        btn.classList.add('text-[#D9776C]', 'bg-white');
        btn.classList.remove('text-[#2B2623]/70');
        if (icon) icon.setAttribute('fill', 'currentColor');
      } else {
        btn.classList.remove('text-[#D9776C]');
        btn.classList.add('text-[#2B2623]/70');
        if (icon) icon.setAttribute('fill', 'none');
      }
    });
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
  window.renderProductCard = function (product, delayIndex = 0) {
    const wishlist = getWishlist();
    const isSaved = wishlist.includes(product.id);
    const delayClass = delayIndex > 0 ? `reveal-delay-${Math.min(delayIndex, 4)}` : '';
    const ageRangeText = `${product.ages[0]} – ${product.ages[product.ages.length - 1]}`;
    const designCode = window.getDesignCode(product);

    return `
      <article class="product-card reveal ${delayClass} group relative bg-white rounded-3xl border border-[#EFE6DF] overflow-hidden flex flex-col">
        <div class="relative aspect-[4/5] bg-[#FAF5F0] overflow-hidden">
          <a href="product.html?id=${product.id}" class="block w-full h-full">
            <img src="${product.image}" alt="${product.name}" loading="lazy" class="product-img w-full h-full object-cover">
          </a>
          <div class="absolute top-3.5 left-3.5 flex items-center gap-1.5">
            <span class="px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-[#2B2623] text-white shadow-sm">${designCode}</span>
            ${
              product.badge
                ? `<span class="px-3 py-1 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-white/95 text-[#2B2623] shadow-sm backdrop-blur-sm">${product.badge}</span>`
                : ''
            }
          </div>
          <button
            data-wishlist-btn="${product.id}"
            onclick="toggleWishlist('${product.id}', this)"
            aria-label="Save to favourites"
            class="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-white/90 backdrop-blur-sm flex items-center justify-center shadow-sm transition-transform hover:scale-110 ${
              isSaved ? 'text-[#D9776C]' : 'text-[#2B2623]/70'
            }">
            <svg class="w-4 h-4" fill="${isSaved ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
            </svg>
          </button>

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

  // --- Checkout / Order Inquiry ---
  window.proceedCheckout = function () {
    const cart = getCart();
    if (cart.length === 0) return;
    const { totalCount, isWholesale, subtotal, discount, courier, total } = calculateCartTotals(cart);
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
      discount > 0 ? `Bundle Discount (5+): -${formatLKR(discount)}` : null,
      `Courier Charge: ${courier === 0 ? 'FREE (3+ frocks)' : formatLKR(courier)}`
    ]
      .filter(Boolean)
      .join('\n');
    const summary = `Hello Little Town Clothing! I'd like to order:\n\n${lines}\n\nSubtotal: ${formatLKR(subtotal)}\n${extra}\nTotal: ${formatLKR(total)}`;
    showToast('Order summary copied! Opening WhatsApp inquiry...', 'success');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(summary).catch(() => {});
    }
    const waUrl = `https://wa.me/94761212682?text=${encodeURIComponent(summary)}`;
    window.open(waUrl, '_blank', 'noopener');
  };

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
        <div class="p-5 sm:p-6 border-b border-[#EFE6DF] flex items-center justify-between">
          <div>
            <h2 class="font-serif-display text-2xl font-semibold text-[#2B2623]">Your Little Bag</h2>
            <p id="lt-free-ship-text" class="text-xs text-[#7A6F67] mt-1">Add LKR 5,000 for free islandwide delivery</p>
          </div>
          <button onclick="closeCart()" aria-label="Close bag" class="w-9 h-9 rounded-full bg-[#FAF0EC] flex items-center justify-center text-[#2B2623] hover:bg-[#D9776C] hover:text-white transition-colors">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="px-6 pt-2">
          <div class="w-full h-1.5 bg-[#EFE6DF] rounded-full overflow-hidden">
            <div id="lt-free-ship-bar" class="h-full bg-[#7A9A8B] rounded-full transition-all duration-500" style="width: 0%"></div>
          </div>
        </div>

        <div class="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3">
          <div id="lt-cart-items" class="space-y-3"></div>
          <div id="lt-free-gift-box" class="hidden"></div>
          <div id="lt-cart-empty" class="hidden text-center py-16">
            <div class="w-16 h-16 mx-auto rounded-full bg-[#FAF0EC] flex items-center justify-center text-[#D9776C] mb-4">
              <svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"/></svg>
            </div>
            <p class="font-serif-display text-lg font-semibold">Your bag is empty</p>
            <p class="text-sm text-[#7A6F67] mt-1 mb-6">Explore adorable frocks for ages 1–10 years.</p>
            <a href="shop.html" onclick="closeCart()" class="inline-block px-6 py-3 rounded-full bg-[#2B2623] text-white text-sm font-semibold hover:bg-[#D9776C] transition-colors">Browse Frocks</a>
          </div>
        </div>

        <div id="lt-cart-footer" class="hidden p-5 sm:p-6 border-t border-[#EFE6DF] bg-white space-y-3">
          <div class="space-y-1.5 text-sm">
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
            <div class="pt-2 border-t border-[#EFE6DF] flex items-center justify-between">
              <span class="font-semibold text-[#2B2623]">Total</span>
              <span id="lt-cart-total" class="text-xl font-bold text-[#2B2623]">LKR 0</span>
            </div>
          </div>
          <p class="text-[11px] text-[#8C7E75]">3+ Free Courier • 5+ Rs. 800 Off • 10+ Wholesale (Rs. 1,400/frock)</p>
          <button onclick="proceedCheckout()" class="w-full py-3.5 rounded-full bg-[#D9776C] text-white font-semibold text-sm shadow-lg shadow-[#D9776C]/25 hover:bg-[#C66358] transition-all flex items-center justify-center gap-2">
            <span>Order via WhatsApp</span>
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
          </button>
        </div>
      </aside>

      <!-- Quick View Modal -->
      <div id="lt-quickview-modal" class="hidden opacity-0 fixed inset-0 z-[85] bg-[#2B2623]/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 transition-opacity duration-200">
        <div class="bg-[#FDFBF7] rounded-3xl max-w-2xl w-full max-h-[90dvh] overflow-y-auto shadow-2xl grid md:grid-cols-2 relative">
          <button onclick="closeQuickView()" aria-label="Close quick view" class="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/90 flex items-center justify-center text-[#2B2623] hover:bg-[#2B2623] hover:text-white transition-colors">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
          <div class="aspect-[4/5] bg-[#FAF5F0]">
            <img id="qv-image" src="" alt="" class="w-full h-full object-cover">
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
                  <span class="text-xs font-semibold uppercase tracking-wider text-[#2B2623]">Select Age (1–10 Yrs)</span>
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
                <tr><td class="py-2 pr-3 font-semibold">12–14</td><td class="py-2 px-3">32.5"</td><td class="py-2 px-3">29"</td><td class="py-2 pl-3">34"</td></tr>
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

  document.addEventListener('DOMContentLoaded', () => {
    injectSharedOverlays();
    updateCartUI();
    initNavbar();
    initScrollReveal();
  });
})();
