const products = [
  { id: 1, name: 'Aero Knit Jacket', price: 118, category: 'Essentials', badge: 'Best seller', stock: 'In stock', image: 'img/products/products f1-img.jpg' },
  { id: 2, name: 'Contour Carryall', price: 89, category: 'Accessories', badge: 'New arrival', stock: 'In stock', image: 'img/products/f2-img.jpg' },
  { id: 3, name: 'Lumen Runner', price: 142, category: 'Footwear', badge: 'Trending', stock: 'Low stock', image: 'img/products/f3.jpg' },
  { id: 4, name: 'Halo Lounge Set', price: 96, category: 'Essentials', badge: 'Popular', stock: 'In stock', image: 'img/products/f4.jpg' },
  { id: 5, name: 'Atlas Tote', price: 124, category: 'Accessories', badge: 'Recommended', stock: 'In stock', image: 'img/products/f5.jpg' },
  { id: 6, name: 'Nova Knit Top', price: 74, category: 'Essentials', badge: 'Limited', stock: 'In stock', image: 'img/products/f6.jpg' }
];
const state = { cart: JSON.parse(localStorage.getItem('northstar-cart') || '[]') };
const formatCurrency = (value) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);

function syncCartCount() {
  document.querySelectorAll('.cart-count').forEach((counter) => {
    counter.textContent = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  });
}

function addToCart(productId, qty = 1) {
  const existing = state.cart.find((item) => item.id === productId);
  if (existing) {
    existing.quantity += qty;
  } else {
    state.cart.push({ id: productId, quantity: qty });
  }
  localStorage.setItem('northstar-cart', JSON.stringify(state.cart));
  syncCartCount();
}

function renderProductCard(product) {
  const article = document.createElement('article');
  article.className = 'product-card';
  article.innerHTML = `
    <img src="${product.image}" alt="${product.name}" loading="lazy" />
    <p class="eyebrow">${product.badge}</p>
    <h3>${product.name}</h3>
    <p>${product.category} · ${product.stock}</p>
    <div class="product-actions">
      <strong class="product-price">${formatCurrency(product.price)}</strong>
      <button class="btn btn-dark" type="button" data-add="${product.id}">Add</button>
    </div>`;
  article.querySelector('[data-add]')?.addEventListener('click', () => addToCart(Number(product.id)));
  return article;
}

function renderHomeProducts() {
  const featured = document.getElementById('featured-products');
  const recommendations = document.getElementById('recommendations');
  if (featured) {
    featured.innerHTML = '';
    products.slice(0, 3).forEach((product) => featured.appendChild(renderProductCard(product)));
  }
  if (recommendations) {
    recommendations.innerHTML = '';
    products.slice(3, 6).forEach((product) => recommendations.appendChild(renderProductCard(product)));
  }
}

function renderShopProducts() {
  const container = document.getElementById('shop-products');
  const count = document.getElementById('results-count');
  if (!container) return;

  const searchTerm = document.getElementById('site-search').value.trim().toLowerCase();
  const selected = [...document.querySelectorAll('.filter-checkbox:checked')].map((item) => item.value);
  const maxPrice = Number(document.getElementById('price-range')?.value || 180);

  let filtered = products.filter((item) => {
    const matchesSearch = !searchTerm || item.name.toLowerCase().includes(searchTerm) || item.category.toLowerCase().includes(searchTerm);
    const matchesCategory = selected.length === 0 || selected.includes(item.category);
    const matchesPrice = item.price <= maxPrice;
    return matchesSearch && matchesCategory && matchesPrice;
  });

  const sortValue = document.getElementById('sort-select')?.value || 'featured';
  if (sortValue === 'price-low') filtered = filtered.sort((a, b) => a.price - b.price);
  if (sortValue === 'price-high') filtered = filtered.sort((a, b) => b.price - a.price);

  container.innerHTML = '';
  if (count) count.textContent = `Showing ${filtered.length} products`;
  filtered.forEach((product) => container.appendChild(renderProductCard(product)));
}

function renderProductPage() {
  const container = document.getElementById('product-details');
  if (!container) return;
  const product = products[0];
  container.innerHTML = `
    <div class="product-card">
      <img src="${product.image}" alt="${product.name}" />
      <h2>${product.name}</h2>
      <p>${product.category}</p>
      <p>Premium comfort and dependable quality for everyday use.</p>
      <div class="product-actions">
        <strong class="product-price">${formatCurrency(product.price)}</strong>
        <button class="btn btn-dark" type="button" data-add="${product.id}">Add to cart</button>
      </div>
    </div>`;
  container.querySelector('[data-add]')?.addEventListener('click', () => addToCart(Number(product.id)));
}

function renderCart() {
  const container = document.getElementById('cart-items');
  if (!container) return;

  if (state.cart.length === 0) {
    container.innerHTML = '<p>Your cart is empty. Add a few products and we will keep checkout simple.</p>';
    updateCartSummary();
    return;
  }

  container.innerHTML = '';
  state.cart.forEach((entry) => {
    const product = products.find((item) => item.id === entry.id);
    if (!product) return;
    const item = document.createElement('div');
    item.className = 'cart-item';
    item.innerHTML = `
      <img src="${product.image}" alt="${product.name}" />
      <div class="cart-item-info">
        <strong>${product.name}</strong>
        <p>${product.category}</p>
        <p>${formatCurrency(product.price)}</p>
      </div>
      <div class="cart-item-actions">
        <button class="qty-step" data-action="decrease" data-id="${product.id}">−</button>
        <span>${entry.quantity}</span>
        <button class="qty-step" data-action="increase" data-id="${product.id}">+</button>
        <button class="btn btn-light" data-action="remove" data-id="${product.id}">Remove</button>
      </div>`;
    item.querySelector('[data-action="decrease"]').addEventListener('click', () => updateCartQuantity(product.id, -1));
    item.querySelector('[data-action="increase"]').addEventListener('click', () => updateCartQuantity(product.id, 1));
    item.querySelector('[data-action="remove"]').addEventListener('click', () => removeFromCart(product.id));
    container.appendChild(item);
  });
  updateCartSummary();
}

function updateCartQuantity(productId, delta) {
  const existing = state.cart.find((item) => item.id === productId);
  if (!existing) return;
  existing.quantity += delta;
  if (existing.quantity <= 0) {
    removeFromCart(productId);
    return;
  }
  localStorage.setItem('northstar-cart', JSON.stringify(state.cart));
  renderCart();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter((item) => item.id !== productId);
  localStorage.setItem('northstar-cart', JSON.stringify(state.cart));
  renderCart();
}

function updateCartSummary() {
  const subtotal = state.cart.reduce((sum, entry) => {
    const product = products.find((item) => item.id === entry.id);
    return sum + (product ? product.price * entry.quantity : 0);
  }, 0);
  const shipping = subtotal > 0 ? (subtotal > 120 ? 0 : 12) : 0;
  const tax = subtotal * 0.08;
  const total = subtotal + shipping + tax;
  document.getElementById('subtotal').textContent = formatCurrency(subtotal);
  document.getElementById('shipping').textContent = shipping === 0 ? 'Free' : formatCurrency(shipping);
  document.getElementById('tax').textContent = formatCurrency(tax);
  document.getElementById('total').textContent = formatCurrency(total);
}

function applyCoupon() {
  const input = document.getElementById('coupon-input');
  const message = document.getElementById('coupon-message');
  if (!input || !message) return;
  const code = input.value.trim().toUpperCase();
  if (code === 'SAVE10') {
    message.textContent = 'Coupon applied.';
  } else {
    message.textContent = 'Try SAVE10 for a discount.';
  }
}

function setupSearch() {
  const searchInput = document.getElementById('site-search');
  const suggestions = document.getElementById('search-suggestions');
  if (!searchInput || !suggestions) return;

  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) {
      suggestions.innerHTML = '';
      suggestions.classList.remove('open');
      return;
    }

    const matches = products.filter((product) => product.name.toLowerCase().includes(query) || product.category.toLowerCase().includes(query));
    suggestions.innerHTML = '';
    matches.slice(0, 4).forEach((product) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${product.name} · ${product.category}`;
      button.addEventListener('click', () => {
        searchInput.value = product.name;
        suggestions.classList.remove('open');
        window.location.href = 'sproduct.html';
      });
      suggestions.appendChild(button);
    });
    suggestions.classList.add('open');
  });

  document.addEventListener('click', (event) => {
    if (!suggestions.contains(event.target) && event.target !== searchInput) {
      suggestions.classList.remove('open');
    }
  });
}

function initializePage() {
  syncCartCount();
  setupSearch();
  const page = document.body.dataset.page;
  if (page === 'home') renderHomeProducts();
  if (page === 'shop') renderShopProducts();
  if (page === 'product') renderProductPage();
  if (page === 'cart') renderCart();

  document.getElementById('coupon-apply')?.addEventListener('click', applyCoupon);
  document.querySelectorAll('.filter-checkbox, #price-range, #sort-select').forEach((element) => {
    element.addEventListener('change', renderShopProducts);
    element.addEventListener('input', renderShopProducts);
  });
  document.getElementById('clear-filters')?.addEventListener('click', () => {
    document.querySelectorAll('.filter-checkbox').forEach((input) => (input.checked = false));
    document.getElementById('price-range').value = 180;
    document.getElementById('sort-select').value = 'featured';
    renderShopProducts();
  });
}

document.addEventListener('DOMContentLoaded', initializePage);

/* AI ENHANCEMENTS: chatbot, recommendations, smart support, performance helpers */
(function () {
  const STORE_KEYS = {
    viewed: 'cara-recently-viewed',
    purchased: 'cara-purchase-history',
    orders: 'cara-order-history'
  };

  const fallbackProducts = [
    { id: 'f1', brand: 'Adidas', name: 'Cartoon Astronaut T-shirts', price: 78, category: 'T-Shirts', image: 'img/products/products f1-img.jpg', badge: 'Recommended' },
    { id: 'f2', brand: 'Adidas', name: 'Cartoon Astronaut T-shirts', price: 78, category: 'T-Shirts', image: 'img/products/f2-img.jpg', badge: 'Similar' },
    { id: 'f3', brand: 'Adidas', name: 'Cartoon Astronaut T-shirts', price: 78, category: 'T-Shirts', image: 'img/products/f3.jpg', badge: 'Trending' },
    { id: 'f4', brand: 'Adidas', name: 'Cartoon Astronaut T-shirts', price: 78, category: 'T-Shirts', image: 'img/products/f4.jpg', badge: 'Customers also bought' },
    { id: 'n1', brand: 'Adidas', name: 'Cartoon Astronaut T-shirts', price: 78, category: 'New Arrivals', image: 'img/products/n1-img.jpg', badge: 'New' },
    { id: 'n2', brand: 'Adidas', name: 'Cartoon Astronaut T-shirts', price: 78, category: 'New Arrivals', image: 'img/products/n2-img.jpg', badge: 'Trending' }
  ];

  function readJson(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function parsePrice(value) {
    const number = Number(String(value || '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(number) ? number : 0;
  }

  function collectProducts() {
    const cards = Array.from(document.querySelectorAll('#product1 .pro'));
    const fromCards = cards.map((card, index) => {
      const name = card.querySelector('.des h5')?.textContent?.trim() || 'Store Product';
      const brand = card.querySelector('.des span')?.textContent?.trim() || 'Cara';
      const price = parsePrice(card.querySelector('.des h4')?.textContent);
      const image = card.querySelector('img')?.getAttribute('src') || fallbackProducts[index % fallbackProducts.length].image;
      return {
        id: image.replace(/[^a-z0-9]/gi, '-').toLowerCase() || `product-${index}`,
        brand,
        name,
        price: price || 78,
        category: name.toLowerCase().includes('shirt') ? 'T-Shirts' : brand,
        image,
        badge: index < 4 ? 'Trending' : 'Recommended'
      };
    });
    return fromCards.length ? fromCards : fallbackProducts;
  }

  function uniqueProducts(items) {
    const seen = new Set();
    return items.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }

  function getInteractionWeight(productId, items) {
    const index = items.indexOf(productId);
    if (index === -1) return 0;
    return Math.max(1, items.length - index);
  }

  function getCurrentProductContext(allProducts, viewed) {
    const storedProduct = localStorage.getItem('cara-selected-product');
    if (storedProduct) {
      try {
        const parsed = JSON.parse(storedProduct);
        const matched = allProducts.find((item) => item.id === parsed.id || item.image === parsed.image);
        return matched || parsed;
      } catch (error) {
        localStorage.removeItem('cara-selected-product');
      }
    }
    return allProducts.find((item) => viewed[0] === item.id) || allProducts[0];
  }

  function productScore(product, context, mode) {
    const priceGap = Math.abs(Number(product.price || 0) - Number(context.current?.price || 0));
    const priceSimilarity = Math.max(0, 30 - priceGap) / 30;
    const sameCategory = context.current?.category && product.category === context.current.category;
    const sameBrand = context.current?.brand && product.brand === context.current.brand;
    const viewedWeight = getInteractionWeight(product.id, context.viewed);
    const purchaseWeight = getInteractionWeight(product.id, context.purchased);
    const cartWeight = getInteractionWeight(product.id, context.cartProductIds);
    const badge = String(product.badge || '').toLowerCase();
    const isTrending = badge.includes('trending') || badge.includes('best') || badge.includes('popular');
    let score = 0;

    if (mode === 'similar') {
      score += sameCategory ? 45 : 0;
      score += sameBrand ? 15 : 0;
      score += priceSimilarity * 25;
      score += isTrending ? 5 : 0;
    } else if (mode === 'customers-bought') {
      score += purchaseWeight * 15;
      score += cartWeight * 12;
      score += sameCategory ? 15 : 0;
      score += priceSimilarity * 10;
      score += isTrending ? 8 : 0;
    } else if (mode === 'trending') {
      score += isTrending ? 35 : 5;
      score += viewedWeight * 8;
      score += purchaseWeight * 10;
      score += cartWeight * 8;
    } else {
      score += sameCategory ? 30 : 0;
      score += sameBrand ? 10 : 0;
      score += priceSimilarity * 20;
      score += viewedWeight * 6;
      score += purchaseWeight * 10;
      score += cartWeight * 8;
      score += isTrending ? 8 : 0;
    }

    return Number(score.toFixed(3));
  }

  function rankProducts(productsToRank, context, mode, limit) {
    return uniqueProducts(productsToRank)
      .filter((item) => item.id !== context.current?.id)
      .map((item) => ({ ...item, recommendationScore: productScore(item, context, mode) }))
      .sort((a, b) => b.recommendationScore - a.recommendationScore || a.name.localeCompare(b.name))
      .slice(0, limit);
  }

  function getRecommendations(type, limit) {
    const allProducts = uniqueProducts(collectProducts());
    const viewed = readJson(STORE_KEYS.viewed, []);
    const purchased = readJson(STORE_KEYS.purchased, []);
    const cartProductIds = readJson('cara-active-cart', []).map((item) => item.id);
    const current = getCurrentProductContext(allProducts, viewed);
    const context = { current, viewed, purchased, cartProductIds };

    if (type === 'recently-viewed') {
      const recent = viewed.map((id) => allProducts.find((item) => item.id === id)).filter(Boolean);
      return uniqueProducts(recent).slice(0, limit);
    }

    if (type === 'customers-bought') {
      const historyProducts = [...purchased, ...cartProductIds]
        .map((id) => allProducts.find((item) => item.id === id))
        .filter(Boolean);
      return rankProducts([...historyProducts, ...allProducts], context, 'customers-bought', limit);
    }

    if (type === 'trending') {
      return rankProducts(allProducts, context, 'trending', limit);
    }

    if (type === 'similar') {
      return rankProducts(allProducts, context, 'similar', limit);
    }

    return rankProducts(allProducts, context, 'recommended', limit);
  }
  function renderRecommendationCard(product) {
    const card = document.createElement('div');
    card.className = 'pro';
    card.innerHTML = `
      <img src="${product.image}" alt="${product.name}" loading="lazy" decoding="async">
      <div class="des">
        <span>${product.brand}</span>
        <h5>${product.name}</h5>
        <div class="star">
          <i class="fa fa-star" aria-hidden="true"></i>
          <i class="fa fa-star" aria-hidden="true"></i>
          <i class="fa fa-star" aria-hidden="true"></i>
          <i class="fa fa-star" aria-hidden="true"></i>
          <i class="fa fa-star" aria-hidden="true"></i>
        </div>
        <h4>$${product.price}</h4>
      </div>
      <a href="#" aria-label="Add recommended product to cart"><i class="fa fa-shopping-cart cart" aria-hidden="true"></i></a>`;
    card.addEventListener('click', () => trackViewed(product.id));
    card.querySelector('a')?.addEventListener('click', (event) => {
      event.preventDefault();
      trackPurchased(product.id);
      addBotMessage(`${product.name} was added to your interest list. You can continue shopping or ask me for similar products.`);
    });
    return card;
  }

  function addRecommendationBlock(container, title, type) {
    const products = getRecommendations(type, 4);
    if (!products.length) return;
    const block = document.createElement('div');
    block.className = 'ai-rec-block';
    block.innerHTML = `<h3>${title}</h3><div class="ai-rec-row"></div>`;
    const row = block.querySelector('.ai-rec-row');
    products.forEach((product) => row.appendChild(renderRecommendationCard(product)));
    container.appendChild(block);
  }

  function renderRecommendations() {
    if (document.getElementById('ai-recommendations')) return;
    if (!document.querySelector('#product1 .pro') && !document.getElementById('prodetails')) return;
    const anchor = document.getElementById('prodetails') || document.getElementById('newsletter') || document.querySelector('footer');
    if (!anchor) return;

    const section = document.createElement('section');
    section.id = 'ai-recommendations';
    section.className = 'section-p1 ai-rec-section';
    section.innerHTML = '<h2>Smart Recommendations</h2><p>Personal picks based on products, price, and browsing history.</p>';

    addRecommendationBlock(section, 'Recommended For You', 'recommended');
    addRecommendationBlock(section, 'Similar Products', 'similar');
    addRecommendationBlock(section, 'Customers Also Bought', 'customers-bought');
    addRecommendationBlock(section, 'Recently Viewed', 'recently-viewed');
    addRecommendationBlock(section, 'Trending Products', 'trending');

    if (anchor.id === 'prodetails') {
      anchor.insertAdjacentElement('afterend', section);
    } else {
      anchor.insertAdjacentElement('beforebegin', section);
    }
  }

  function trackViewed(productId) {
    const viewed = readJson(STORE_KEYS.viewed, []).filter((id) => id !== productId);
    viewed.unshift(productId);
    writeJson(STORE_KEYS.viewed, viewed.slice(0, 12));
  }

  function trackPurchased(productId) {
    const purchased = readJson(STORE_KEYS.purchased, []);
    purchased.unshift(productId);
    writeJson(STORE_KEYS.purchased, uniqueProducts(purchased.map((id) => ({ id }))).map((item) => item.id).slice(0, 12));
  }

  function setupProductTracking() {
    collectProducts().forEach((product, index) => {
      const card = document.querySelectorAll('#product1 .pro')[index];
      if (!card) return;
      card.addEventListener('click', () => trackViewed(product.id));
      card.querySelector('.cart')?.addEventListener('click', () => trackPurchased(product.id));
    });

    if (document.getElementById('prodetails')) {
      trackViewed(collectProducts()[0]?.id || fallbackProducts[0].id);
    }
  }

  function localAssistantReply(message) {
    const query = message.toLowerCase();
    const allProducts = collectProducts();

    if (query.includes('track') || query.includes('order')) {
      return 'Order tracking: please share your order ID. Demo orders are usually shown as processing, shipped, or delivered. For real tracking, connect aimbot to your order API.';
    }

    if (query.includes('return') || query.includes('refund') || query.includes('exchange')) {
      return 'FAQ: returns and exchanges are usually accepted for unused products within the store return window. Keep your order ID ready for faster support.';
    }

    if (query.includes('recommend') || query.includes('suggest') || query.includes('similar') || query.includes('find')) {
      const picks = getRecommendations('recommended', 3).map((item) => `${item.name} ($${item.price})`).join(', ');
      return `I recommend: ${picks}. These are selected using category match, price similarity, and your browsing history.`;
    }

    const matched = allProducts.find((product) => query.includes(product.name.toLowerCase().split(' ')[0]) || query.includes(product.category.toLowerCase()));
    if (matched) {
      return `${matched.name} is in ${matched.category}, priced around $${matched.price}. You may also like similar products in the recommendation section.`;
    }

    return 'I can help with product questions, recommendations, order tracking, returns, sizing, shipping, and customer support. Try asking: recommend a product, track my order, or show similar T-shirts.';
  }

  async function callLLM(message) {
    const config = window.ECOMMERCE_LLM_CONFIG;
    if (!config || !config.endpoint || !config.apiKey) return null;

    const productContext = collectProducts().slice(0, 8).map((item) => `${item.name}, ${item.category}, $${item.price}`).join('\n');
    const payload = {
      model: config.model || 'gpt-4o-mini',
      messages: [
        { role: 'system', content: 'You are aimbot, a helpful e-commerce assistant. Answer only customer support, product discovery, recommendations, smart search, and order tracking questions. Do not suggest website design changes.' },
        { role: 'user', content: `Products:\n${productContext}\n\nCustomer: ${message}` }
      ]
    };

    try {
      const response = await fetch(config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok) return null;
      const data = await response.json();
      return data.choices?.[0]?.message?.content || data.reply || null;
    } catch (error) {
      return null;
    }
  }

  function addBotMessage(text, type) {
    const messages = document.querySelector('.ai-chatbot-messages');
    if (!messages) return;
    const item = document.createElement('div');
    item.className = `ai-chatbot-message ${type || 'bot'}`;
    item.textContent = text;
    messages.appendChild(item);
    messages.scrollTop = messages.scrollHeight;
  }

  function createChatbot() {
    if (document.querySelector('.ai-chatbot-panel')) return;
    const panel = document.createElement('div');
    panel.className = 'ai-chatbot-panel';
    panel.setAttribute('aria-live', 'polite');
    panel.innerHTML = `
      <div class="ai-chatbot-header">
        <strong>aimbot</strong>
        <button class="ai-chatbot-close" type="button" aria-label="Close chatbot">&times;</button>
      </div>
      <div class="ai-chatbot-messages">
        <div class="ai-chatbot-message bot">Hi! I am aimbot. I can answer product questions, recommend items, help track orders, and handle FAQs.</div>
      </div>
      <div class="ai-chatbot-prompts">
        <button type="button">Recommend products</button>
        <button type="button">Track my order</button>
        <button type="button">Similar products</button>
        <button type="button">Return policy</button>
      </div>
      <form class="ai-chatbot-form">
        <input type="text" placeholder="Ask about products or orders" aria-label="Chat message">
        <button type="submit">Send</button>
      </form>`;

    const toggle = document.createElement('button');
    toggle.className = 'ai-chatbot-toggle';
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Open chatbot');
    toggle.innerHTML = '<i class="fa fa-comments" aria-hidden="true"></i>';

    document.body.appendChild(panel);
    document.body.appendChild(toggle);

    toggle.addEventListener('click', () => panel.classList.toggle('open'));
    panel.querySelector('.ai-chatbot-close').addEventListener('click', () => panel.classList.remove('open'));
    panel.querySelectorAll('.ai-chatbot-prompts button').forEach((button) => {
      button.addEventListener('click', () => submitChatMessage(button.textContent));
    });
    panel.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      const input = panel.querySelector('input');
      const value = input.value.trim();
      if (!value) return;
      input.value = '';
      submitChatMessage(value);
    });
  }

  async function submitChatMessage(message) {
    addBotMessage(message, 'user');
    addBotMessage('Thinking...', 'bot');
    const messages = document.querySelectorAll('.ai-chatbot-message.bot');
    const placeholder = messages[messages.length - 1];
    const llmReply = await callLLM(message);
    placeholder.textContent = llmReply || localAssistantReply(message);
  }

  function setupSmartSearchSuggestions() {
    document.querySelectorAll('input[type="search"], input[placeholder*="Search"], input[placeholder*="search"]').forEach((input) => {
      input.setAttribute('autocomplete', 'off');
      input.addEventListener('input', () => {
        const value = input.value.trim().toLowerCase();
        if (!value) return;
        const suggestion = collectProducts().find((product) => product.name.toLowerCase().includes(value) || product.category.toLowerCase().includes(value));
        input.setAttribute('title', suggestion ? `Smart suggestion: ${suggestion.name}` : 'Ask aimbot for product suggestions');
      });
    });
  }

  function setupResponsiveNavigation() {
    const bar = document.getElementById('bar');
    const close = document.getElementById('close');
    const navbar = document.getElementById('navbar');
    if (bar && navbar) bar.addEventListener('click', () => navbar.classList.add('active'));
    if (close && navbar) close.addEventListener('click', (event) => {
      event.preventDefault();
      navbar.classList.remove('active');
    });
  }

  function improveImageLoading() {
    document.querySelectorAll('img').forEach((image, index) => {
      if (!image.hasAttribute('loading') && index > 1 && image.id !== 'MainImg') image.setAttribute('loading', 'lazy');
      if (!image.hasAttribute('decoding')) image.setAttribute('decoding', 'async');
    });
  }

  function bootEnhancements() {
    setupResponsiveNavigation();
    improveImageLoading();
    setupProductTracking();
    renderRecommendations();
    setupSmartSearchSuggestions();
    createChatbot();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootEnhancements);
  } else {
    bootEnhancements();
  }
})();

/* CART INTERACTION ENHANCEMENTS: product clicks, cart totals, quantity updates */
(function () {
  const CART_KEY = 'cara-active-cart';
  const SELECTED_KEY = 'cara-selected-product';

  function parsePrice(value) {
    const number = Number(String(value || '').replace(/[^0-9.]/g, ''));
    return Number.isFinite(number) ? number : 0;
  }

  function money(value) {
    return `$${Number(value || 0).toFixed(2)}`;
  }

  function readCart() {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    } catch (error) {
      return [];
    }
  }

  function saveCart(cart) {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartBadge(cart);
  }

  function getProductFromCard(card) {
    const image = card.querySelector('img')?.getAttribute('src') || 'img/products/products f1-img.jpg';
    const brand = card.querySelector('.des span')?.textContent?.trim() || 'Cara';
    const name = card.querySelector('.des h5')?.textContent?.trim() || 'Cartoon Astronaut T-Shirts';
    const price = parsePrice(card.querySelector('.des h4')?.textContent) || 78;
    return {
      id: image.replace(/[^a-z0-9]/gi, '-').toLowerCase(),
      image,
      brand,
      name,
      price,
      size: ''
    };
  }

  function getCurrentProduct() {
    const selected = localStorage.getItem(SELECTED_KEY);
    if (selected) {
      try {
        return JSON.parse(selected);
      } catch (error) {
        localStorage.removeItem(SELECTED_KEY);
      }
    }

    const detail = document.querySelector('#prodetails');
    if (detail) {
      return {
        id: (detail.querySelector('#MainImg')?.getAttribute('src') || 'img/products/products f1-img.jpg').replace(/[^a-z0-9]/gi, '-').toLowerCase(),
        image: detail.querySelector('#MainImg')?.getAttribute('src') || 'img/products/products f1-img.jpg',
        brand: 'Cara',
        name: detail.querySelector('.single-pro-details h4')?.textContent?.trim() || 'Men\'s Fashion T Shirt',
        price: parsePrice(detail.querySelector('.single-pro-details h2')?.textContent) || 139,
        size: detail.querySelector('.single-pro-details select')?.value || ''
      };
    }

    return null;
  }

  function addProductToCart(product, quantity) {
    if (!product) return;
    const qty = Math.max(1, Number(quantity) || 1);
    const size = product.size && product.size !== 'Select Size' ? product.size : '';
    const cart = readCart();
    const existing = cart.find((item) => item.id === product.id && item.size === size);

    if (existing) {
      existing.quantity += qty;
    } else {
      cart.push({ ...product, size, quantity: qty });
    }

    saveCart(cart);
    showCartNotice(`${product.name} added to cart`);
    renderCartPage();
  }

  function updateQuantity(index, quantity) {
    const cart = readCart();
    const nextQuantity = Math.max(1, Number(quantity) || 1);
    if (!cart[index]) return;
    cart[index].quantity = nextQuantity;
    saveCart(cart);
    renderCartPage();
  }

  function removeItem(index) {
    const cart = readCart();
    cart.splice(index, 1);
    saveCart(cart);
    renderCartPage();
  }

  function updateCartBadge(cart) {
    const totalQty = (cart || readCart()).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    document.querySelectorAll('#lg-bag a, #mobile a[href="cart.html"]').forEach((link) => {
      let badge = link.querySelector('.cart-count-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'cart-count-badge';
        link.appendChild(badge);
      }
      badge.textContent = totalQty;
      badge.style.display = totalQty ? 'inline-flex' : 'none';
    });
  }

  function showCartNotice(message) {
    let notice = document.querySelector('.cart-toast');
    if (!notice) {
      notice = document.createElement('div');
      notice.className = 'cart-toast';
      document.body.appendChild(notice);
    }
    notice.textContent = message;
    notice.classList.add('show');
    window.clearTimeout(showCartNotice.timer);
    showCartNotice.timer = window.setTimeout(() => notice.classList.remove('show'), 1800);
  }

  function renderCartPage() {
    const table = document.querySelector('#cart table');
    const tbody = document.querySelector('#cart tbody');
    if (!table || !tbody) return;

    const cart = readCart();
    const headRow = table.querySelector('thead tr');
    if (headRow) {
      headRow.innerHTML = '<td>Remove</td><td>Image</td><td>Product</td><td>Price</td><td>Quantity</td><td>Subtotal</td>';
    }

    if (!cart.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="cart-empty-message">Your cart is empty. Add products from Shop.</td></tr>';
      updateTotals(0);
      return;
    }

    tbody.innerHTML = cart.map((item, index) => {
      const lineTotal = Number(item.price || 0) * Number(item.quantity || 1);
      const sizeText = item.size ? `<br><small>Size: ${item.size}</small>` : '';
      return `
        <tr data-cart-index="${index}">
          <td><button class="cart-remove-btn" type="button" data-remove="${index}" aria-label="Remove ${item.name}"><i class="far fa-times-circle"></i></button></td>
          <td><img src="${item.image}" alt="${item.name}" loading="lazy" decoding="async"></td>
          <td>${item.name}${sizeText}</td>
          <td>${money(item.price)}</td>
          <td><input class="cart-qty-input" type="number" min="1" value="${item.quantity}" data-qty="${index}"></td>
          <td>${money(lineTotal)}</td>
        </tr>`;
    }).join('');

    tbody.querySelectorAll('[data-remove]').forEach((button) => {
      button.addEventListener('click', () => removeItem(Number(button.dataset.remove)));
    });
    tbody.querySelectorAll('[data-qty]').forEach((input) => {
      input.addEventListener('input', () => updateQuantity(Number(input.dataset.qty), input.value));
    });

    const subtotal = cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
    updateTotals(subtotal);
  }

  function updateTotals(subtotal) {
    const subtotalBox = document.querySelector('#subtotal table');
    if (!subtotalBox) return;
    const shipping = subtotal > 0 ? 0 : 0;
    const total = subtotal + shipping;
    subtotalBox.innerHTML = `
      <tr><td>Cart SubTotal</td><td>${money(subtotal)}</td></tr>
      <tr><td>Shipping</td><td>${shipping === 0 ? 'Free' : money(shipping)}</td></tr>
      <tr><td><strong>Total</strong></td><td><strong>${money(total)}</strong></td></tr>`;
  }

  function activateProductCard(card) {
    document.querySelectorAll('#product1 .pro, .ai-rec-row .pro').forEach((item) => item.classList.remove('product-active'));
    card.classList.add('product-active');
  }

  function setupProductClicks() {
    document.querySelectorAll('#product1 .pro, .ai-rec-row .pro').forEach((card) => {
      if (card.dataset.cartReady === 'true') return;
      card.dataset.cartReady = 'true';
      card.addEventListener('click', (event) => {
        const product = getProductFromCard(card);
        activateProductCard(card);
        localStorage.setItem(SELECTED_KEY, JSON.stringify(product));

        if (event.target.closest('.cart')) {
          event.preventDefault();
          event.stopPropagation();
          addProductToCart(product, 1);
          return;
        }

        if (!event.target.closest('a, button, input, select') && !card.closest('.ai-rec-row')) {
          window.location.href = 'sproduct.html';
        }
      });
    });
  }

  function setupSingleProduct() {
    const detail = document.querySelector('#prodetails');
    if (!detail) return;

    const product = getCurrentProduct();
    if (product) {
      const mainImage = detail.querySelector('#MainImg');
      const title = detail.querySelector('.single-pro-details h4');
      const price = detail.querySelector('.single-pro-details h2');
      if (mainImage && product.image) mainImage.src = product.image;
      if (title && product.name) title.textContent = product.name;
      if (price && product.price) price.textContent = money(product.price);
    }

    const addButton = detail.querySelector('.single-pro-details button.normal');
    if (!addButton || addButton.dataset.cartReady === 'true') return;
    addButton.dataset.cartReady = 'true';
    addButton.addEventListener('click', () => {
      const selected = getCurrentProduct();
      const quantity = detail.querySelector('.single-pro-details input')?.value || 1;
      const size = detail.querySelector('.single-pro-details select')?.value || '';
      addProductToCart({ ...selected, size }, quantity);
    });
  }

  function setupCouponButton() {
    const coupon = document.querySelector('#coupon input');
    const button = document.querySelector('#coupon button');
    if (!coupon || !button || button.dataset.cartReady === 'true') return;
    button.dataset.cartReady = 'true';
    button.addEventListener('click', () => {
      const subtotal = readCart().reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
      const discount = coupon.value.trim().toUpperCase() === 'SAVE10' ? subtotal * 0.1 : 0;
      const table = document.querySelector('#subtotal table');
      if (!table) return;
      table.innerHTML = `
        <tr><td>Cart SubTotal</td><td>${money(subtotal)}</td></tr>
        <tr><td>Discount</td><td>${discount ? '-' + money(discount) : '$0.00'}</td></tr>
        <tr><td>Shipping</td><td>Free</td></tr>
        <tr><td><strong>Total</strong></td><td><strong>${money(subtotal - discount)}</strong></td></tr>`;
      showCartNotice(discount ? 'Coupon SAVE10 applied' : 'Use SAVE10 for 10% off');
    });
  }

  function bootCartInteractions() {
    updateCartBadge();
    setupProductClicks();
    setupSingleProduct();
    setupCouponButton();
    renderCartPage();

    const observer = new MutationObserver(() => setupProductClicks());
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootCartInteractions);
  } else {
    bootCartInteractions();
  }
})();
