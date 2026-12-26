/**
 * FOODWAYS reusable recipe showcase/carousel.
 * Vanilla JS, no dependencies.
 *
 * Usage:
 *   window.FoodwaysCarousel.mount(container, {
 *     recipes: [...],            // published recipe objects
 *     mode: 'feature' | 'compact',
 *     autoplayMs: 5000,          // 0 disables
 *     label: 'Recipe showcase'
 *   });
 */
(function () {
  'use strict';

  const FALLBACK_IMAGE = '/images/foodways-fallback.svg';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]/g, '');
  }

  function normalizeImage(image) {
    if (!image) return '';
    if (/^https?:\/\//i.test(image)) return image;
    if (image.startsWith('/')) return image;
    var base = (window.API_BASE_URL || '').replace(/\/api$/, '');
    return base ? base + '/' + image : image;
  }

  function recipeUrl(recipe) {
    var slug = recipe.slug || slugify(recipe.name);
    return '/recipes/' + encodeURIComponent(slug);
  }

  function categoryLabel(slug) {
    var map = {
      'desserts-baking': 'Desserts & Baking',
      'burgers-sandwiches': 'Burgers & Sandwiches',
      'pizza': 'Pizza',
      'pasta-noodles': 'Pasta & Noodles',
      'rice-grains': 'Rice & Grains',
      'soups-stews': 'Soups & Stews',
      'snacks-small-chops': 'Snacks & Small Chops',
      'main-dishes': 'Main Dishes',
      'breakfast': 'Breakfast',
      'drinks': 'Drinks'
    };
    var key = String(slug || '').toLowerCase().trim();
    if (map[key]) return map[key];
    return key ? key.split('-').map(function (w) { return w ? w.charAt(0).toUpperCase() + w.slice(1) : w; }).join(' ') : 'Recipe';
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function mount(container, options) {
    if (!container) return null;
    var opts = options || {};
    var recipes = Array.isArray(opts.recipes) ? opts.recipes.filter(function (r) {
      return r && (r.name || r.title) && (r.image || r.image === '');
    }) : [];
    // Only recipes with usable images
    recipes = recipes.filter(function (r) { return normalizeImage(r.image); });

    var mode = opts.mode === 'compact' ? 'compact' : 'feature';
    var label = opts.label || 'Recipe showcase';
    var autoplayMs = Number(opts.autoplayMs) || 0;
    var reduced = prefersReducedMotion();

    if (!recipes.length) {
      container.innerHTML =
        '<div class="border-t border-ink/15 py-8 dark:border-shell/15">' +
          '<p class="font-display text-2xl text-ink dark:text-shell">No recipes to show just yet.</p>' +
          '<p class="mt-2 text-sm leading-7 text-ink/60 dark:text-shell/60">Published recipes with images will appear here.</p>' +
        '</div>';
      return null;
    }

    var index = 0;
    var timer = null;
    var hovering = false;
    var focused = false;
    var userInteracted = false;
    var pointerStartX = null;
    var pointerDeltaX = 0;
    var uid = 'fwc-' + Math.random().toString(36).slice(2, 9);

    container.innerHTML = buildShell(uid, label, mode, recipes.length);
    var viewport = container.querySelector('[data-fwc-viewport]');
    var track = container.querySelector('[data-fwc-track]');
    var status = container.querySelector('[data-fwc-status]');
    var dotsWrap = container.querySelector('[data-fwc-dots]');
    var prevBtn = container.querySelector('[data-fwc-prev]');
    var nextBtn = container.querySelector('[data-fwc-next]');
    var live = container.querySelector('[data-fwc-live]');

    function slides() { return track ? Array.prototype.slice.call(track.children) : []; }

    function update(announce) {
      var total = recipes.length;
      if (index < 0) index = total - 1;
      if (index >= total) index = 0;
      if (track) {
        track.style.transform = 'translateX(-' + (index * 100) + '%)';
      }
      slides().forEach(function (slide, i) {
        var active = i === index;
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
        // lazy load: only set src for active and adjacent slides
        var img = slide.querySelector('img[data-src]');
        if (img && (active || Math.abs(i - index) <= 1 || (index === 0 && i === total - 1) || (index === total - 1 && i === 0))) {
          img.src = img.getAttribute('data-src');
          img.removeAttribute('data-src');
        }
        // prevent links inside inactive slides from being tabbable
        slide.querySelectorAll('a, button').forEach(function (el) {
          el.tabIndex = active ? 0 : -1;
        });
      });
      if (status) status.textContent = (index + 1) + ' / ' + total;
      if (dotsWrap) {
        dotsWrap.querySelectorAll('[data-fwc-dot]').forEach(function (dot, i) {
          var active = i === index;
          dot.setAttribute('aria-current', active ? 'true' : 'false');
          dot.className = dot.className.replace(/\bfw-carousel-dot--active\b/g, '').trim();
          if (active) dot.className += ' fw-carousel-dot--active';
          dot.setAttribute('aria-label', 'Go to slide ' + (i + 1));
        });
      }
      if (announce && live) {
        var r = recipes[index];
        live.textContent = 'Showing ' + (r.name || r.title || 'recipe') + ', ' + (index + 1) + ' of ' + total;
      }
    }

    function goTo(i, announce) {
      index = i;
      update(announce);
    }
    function next(announce) { goTo(index + 1, announce); }
    function prev(announce) { goTo(index - 1, announce); }

    function stopAutoplay() {
      if (timer) { clearInterval(timer); timer = null; }
    }
    function startAutoplay() {
      stopAutoplay();
      if (reduced || userInteracted || hovering || focused) return;
      if (!autoplayMs || autoplayMs < 1000 || recipes.length < 2) return;
      timer = setInterval(function () { next(false); }, autoplayMs);
    }

    // Build slides
    track.innerHTML = recipes.map(function (r, i) {
      return buildSlide(r, i, mode, uid, recipes.length);
    }).join('');

    // Dots
    if (dotsWrap) {
      dotsWrap.innerHTML = recipes.map(function (_, i) {
        return '<button type="button" class="fw-carousel-dot" data-fwc-dot data-index="' + i + '" aria-label="Go to slide ' + (i + 1) + '" aria-current="' + (i === 0 ? 'true' : 'false') + '"></button>';
      }).join('');
      dotsWrap.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-fwc-dot]');
        if (!btn) return;
        userInteracted = true;
        stopAutoplay();
        goTo(Number(btn.getAttribute('data-index')) || 0, true);
      });
    }

    if (prevBtn) prevBtn.addEventListener('click', function () { userInteracted = true; stopAutoplay(); prev(true); });
    if (nextBtn) nextBtn.addEventListener('click', function () { userInteracted = true; stopAutoplay(); next(true); });

    // Keyboard
    container.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); userInteracted = true; stopAutoplay(); prev(true); }
      if (e.key === 'ArrowRight') { e.preventDefault(); userInteracted = true; stopAutoplay(); next(true); }
    });

    // Pause on hover/focus
    container.addEventListener('mouseenter', function () { hovering = true; stopAutoplay(); });
    container.addEventListener('mouseleave', function () { hovering = false; startAutoplay(); });
    container.addEventListener('focusin', function () { focused = true; stopAutoplay(); });
    container.addEventListener('focusout', function () { focused = container.contains(document.activeElement); if (!focused) startAutoplay(); });

    // Touch/swipe (pointer events)
    if (viewport) {
      viewport.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        pointerStartX = e.clientX;
        pointerDeltaX = 0;
      });
      viewport.addEventListener('pointermove', function (e) {
        if (pointerStartX === null) return;
        pointerDeltaX = e.clientX - pointerStartX;
      });
      function endPointer(e) {
        if (pointerStartX === null) return;
        var dx = pointerDeltaX;
        pointerStartX = null;
        pointerDeltaX = 0;
        if (Math.abs(dx) > 40) {
          userInteracted = true;
          stopAutoplay();
          if (dx < 0) next(true); else prev(true);
        }
      }
      viewport.addEventListener('pointerup', endPointer);
      viewport.addEventListener('pointercancel', function () { pointerStartX = null; pointerDeltaX = 0; });
      viewport.addEventListener('pointerleave', function (e) { if (pointerStartX !== null) endPointer(e); });
    }

    // Image fallback
    track.addEventListener('error', function (e) {
      var img = e.target;
      if (img && img.tagName === 'IMG' && img.dataset.fallbackApplied !== 'true') {
        img.dataset.fallbackApplied = 'true';
        img.src = FALLBACK_IMAGE;
      }
    }, true);

    // Reduced motion listener
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      var onChange = function (ev) { reduced = ev.matches; if (reduced) stopAutoplay(); else startAutoplay(); };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
    }

    update(false);
    startAutoplay();

    return {
      next: function () { userInteracted = true; stopAutoplay(); next(true); },
      prev: function () { userInteracted = true; stopAutoplay(); prev(true); },
      goTo: function (i) { userInteracted = true; stopAutoplay(); goTo(i, true); },
      destroy: function () { stopAutoplay(); container.innerHTML = ''; }
    };
  }

  function buildShell(uid, label, mode, total) {
    var isFeature = mode === 'feature';
    return '' +
      '<div class="fw-carousel fw-carousel--' + mode + '" data-fw-carousel role="region" aria-roledescription="carousel" aria-label="' + escapeHtml(label) + '">' +
        '<div class="fw-carousel-top">' +
          '<div class="fw-carousel-controls">' +
            '<button type="button" class="fw-carousel-btn" data-fwc-prev aria-label="Previous recipe">' +
              '<i class="fas fa-arrow-left" aria-hidden="true"></i>' +
            '</button>' +
            '<span class="fw-carousel-status" data-fwc-status aria-hidden="true">1 / ' + total + '</span>' +
            '<button type="button" class="fw-carousel-btn" data-fwc-next aria-label="Next recipe">' +
              '<i class="fas fa-arrow-right" aria-hidden="true"></i>' +
            '</button>' +
          '</div>' +
        '</div>' +
        '<div class="fw-carousel-viewport" data-fwc-viewport id="' + uid + '-viewport">' +
          '<div class="fw-carousel-track" data-fwc-track aria-live="off"></div>' +
        '</div>' +
        '<div class="fw-carousel-dots" data-fwc-dots aria-label="Slide position"></div>' +
        '<p class="sr-only" aria-live="polite" data-fwc-live></p>' +
      '</div>';
  }

  function buildSlide(recipe, i, mode, uid, total) {
    var name = recipe.name || recipe.title || 'Recipe';
    var cat = categoryLabel(recipe.category);
    var desc = recipe.description || '';
    var href = recipeUrl(recipe);
    var img = normalizeImage(recipe.image) || FALLBACK_IMAGE;
    var isFeature = mode === 'feature';
    // Eager-load first slide, lazy-load others (set data-src for offscreen)
    var imgAttrs = i === 0
      ? 'src="' + escapeHtml(img) + '" loading="eager" fetchpriority="high"'
      : 'data-src="' + escapeHtml(img) + '" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" loading="lazy"';
    var titleClass = isFeature
      ? 'font-display text-3xl font-medium leading-tight tracking-[-0.02em] text-ink sm:text-4xl lg:text-5xl dark:text-shell'
      : 'font-display text-2xl font-medium leading-tight tracking-[-0.01em] text-ink sm:text-3xl dark:text-shell';
    var layoutClass = isFeature ? 'fw-carousel-layout fw-carousel-layout--feature' : 'fw-carousel-layout fw-carousel-layout--compact';
    var mediaClass = isFeature ? 'fw-carousel-media fw-carousel-media--feature' : 'fw-carousel-media fw-carousel-media--compact';
    var bodyClass = isFeature ? 'fw-carousel-body fw-carousel-body--feature' : 'fw-carousel-body fw-carousel-body--compact';

    return '' +
      '<article class="fw-carousel-slide" role="group" aria-roledescription="slide" aria-label="' + (i + 1) + ' of ' + total + '" aria-hidden="' + (i === 0 ? 'false' : 'true') + '">' +
        '<div class="' + layoutClass + '">' +
          '<a href="' + escapeHtml(href) + '" class="' + mediaClass + '" tabindex="' + (i === 0 ? '0' : '-1') + '" aria-label="View recipe: ' + escapeHtml(name) + '">' +
            '<img ' + imgAttrs + ' alt="' + escapeHtml(name) + '" class="fw-carousel-img" data-fallback="true">' +
          '</a>' +
          '<div class="' + bodyClass + '">' +
            '<p class="fw-kicker">' + escapeHtml(cat) + '</p>' +
            '<h3 class="mt-3 ' + titleClass + '">' +
              '<a href="' + escapeHtml(href) + '" class="transition-colors hover:text-clay dark:hover:text-saffron" tabindex="' + (i === 0 ? '0' : '-1') + '">' + escapeHtml(name) + '</a>' +
            '</h3>' +
            (desc ? '<p class="mt-4 max-w-xl text-sm leading-7 text-ink/65 sm:text-base sm:leading-8 dark:text-shell/65 fw-carousel-desc">' + escapeHtml(desc) + '</p>' : '') +
            '<a href="' + escapeHtml(href) + '" class="mt-6 fw-link inline-flex" tabindex="' + (i === 0 ? '0' : '-1') + '">Read the recipe</a>' +
          '</div>' +
        '</div>' +
      '</article>';
  }

  window.FoodwaysCarousel = { mount: mount, _categoryLabel: categoryLabel };
})();
