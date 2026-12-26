(function () {
  function install() {
    if (document.getElementById('fw-editorial-cards-styles')) return;
    const style = document.createElement('style');
    style.id = 'fw-editorial-cards-styles';
    style.textContent = `
      /* Warm Modernist Editorial Depth - scoped card language */
      .fw-card {
        display: flex;
        flex-direction: column;
        min-width: 0;
        background: rgba(246,241,232,0.72);
        border: 1px solid rgba(25,23,19,0.10);
        box-shadow: 0 1px 2px rgba(25,23,19,0.04), 0 8px 24px rgba(25,23,19,0.06);
        transition: transform 220ms ease, box-shadow 220ms ease, border-color 220ms ease;
        text-decoration: none;
        color: inherit;
      }
      .dark .fw-card {
        background: rgba(255,255,255,0.03);
        border-color: rgba(246,241,232,0.10);
        box-shadow: 0 1px 2px rgba(0,0,0,0.18), 0 10px 28px rgba(0,0,0,0.22);
      }
      .fw-card:hover,
      .fw-card:focus-visible {
        transform: translateY(-4px);
        box-shadow: 0 2px 4px rgba(25,23,19,0.05), 0 16px 36px rgba(25,23,19,0.10);
        border-color: rgba(166,75,42,0.22);
      }
      .dark .fw-card:hover,
      .dark .fw-card:focus-visible {
        box-shadow: 0 2px 6px rgba(0,0,0,0.22), 0 18px 40px rgba(0,0,0,0.30);
        border-color: rgba(217,154,43,0.24);
      }
      .fw-card:focus-visible {
        outline: 2px solid #A64B2A;
        outline-offset: 3px;
      }
      .dark .fw-card:focus-visible { outline-color: #D99A2B; }

      .fw-card__media {
        overflow: hidden;
        background: #EDE6DA;
        aspect-ratio: 4 / 3;
      }
      .dark .fw-card__media { background: rgba(255,255,255,0.05); }
      .fw-card__media img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
        transition: transform 420ms ease;
      }
      .fw-card:hover .fw-card__media img,
      .fw-card:focus-visible .fw-card__media img {
        transform: scale(1.02);
      }

      .fw-card__body {
        padding: 1rem 1rem 1.1rem;
        min-width: 0;
      }
      @media (min-width: 640px) {
        .fw-card__body { padding: 1.1rem 1.1rem 1.2rem; }
      }
      .fw-card__kicker {
        font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9px;
        line-height: 1.6;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: rgba(25,23,19,0.52);
      }
      .dark .fw-card__kicker { color: rgba(246,241,232,0.52); }
      .fw-card__title {
        margin-top: 0.65rem;
        font-family: "Newsreader", Georgia, "Times New Roman", serif;
        font-size: clamp(1.45rem, 2.2vw, 2rem);
        line-height: 1.15;
        letter-spacing: -0.01em;
        font-weight: 500;
        color: #191713;
        overflow-wrap: anywhere;
      }
      .dark .fw-card__title { color: #F6F1E8; }
      .fw-card:hover .fw-card__title,
      .fw-card:focus-visible .fw-card__title { color: #A64B2A; }
      .dark .fw-card:hover .fw-card__title,
      .dark .fw-card:focus-visible .fw-card__title { color: #D99A2B; }
      .fw-card__desc {
        margin-top: 0.75rem;
        font-size: 0.9rem;
        line-height: 1.75;
        color: rgba(25,23,19,0.66);
        overflow-wrap: anywhere;
      }
      .dark .fw-card__desc { color: rgba(246,241,232,0.66); }
      .fw-card__meta {
        margin-top: 0.9rem;
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem 1rem;
        font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9px;
        line-height: 1.6;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: rgba(25,23,19,0.48);
      }
      .dark .fw-card__meta { color: rgba(246,241,232,0.48); }
      .fw-card__cta {
        margin-top: 1rem;
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9px;
        line-height: 1.6;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: #A64B2A;
      }
      .dark .fw-card__cta { color: #D99A2B; }

      /* Collection variant: slightly more expressive */
      .fw-card--collection .fw-card__media { aspect-ratio: 4 / 5; }
      @media (min-width: 1024px) { .fw-card--collection .fw-card__media { aspect-ratio: 4 / 4.8; } }
      .fw-card--collection .fw-card__title { font-size: clamp(1.7rem, 2.5vw, 2.35rem); }
      .fw-card--collection { box-shadow: 0 2px 4px rgba(25,23,19,0.05), 0 12px 30px rgba(25,23,19,0.08); }

      /* Recipe row cards (homepage/explore/related) - enhance existing fw-recipe-row */
      .fw-recipe-row {
        transition: transform 220ms ease, box-shadow 220ms ease, border-color 220ms ease, background-color 220ms ease;
        border-radius: 0;
      }
      .fw-recipe-row:hover,
      .fw-recipe-row:focus-visible {
        transform: translateY(-2px);
      }
      .fw-recipe-row:focus-visible {
        outline: 2px solid #A64B2A;
        outline-offset: 4px;
      }
      .dark .fw-recipe-row:focus-visible { outline-color: #D99A2B; }
      .fw-recipe-row .fw-recipe-image {
        overflow: hidden;
        box-shadow: 0 1px 2px rgba(25,23,19,0.05), 0 8px 20px rgba(25,23,19,0.07);
        border: 1px solid rgba(25,23,19,0.08);
        background: #EDE6DA;
      }
      .dark .fw-recipe-row .fw-recipe-image {
        box-shadow: 0 1px 2px rgba(0,0,0,0.18), 0 10px 24px rgba(0,0,0,0.22);
        border-color: rgba(246,241,232,0.10);
        background: rgba(255,255,255,0.05);
      }
      .fw-recipe-row .fw-recipe-image img {
        transition: transform 420ms ease;
      }
      .fw-recipe-row:hover .fw-recipe-image img,
      .fw-recipe-row:focus-visible .fw-recipe-image img {
        transform: scale(1.02);
      }

      @media (prefers-reduced-motion: reduce) {
        .fw-card, .fw-card__media img, .fw-recipe-row, .fw-recipe-row .fw-recipe-image img {
          transition: none !important;
          transform: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  window.FoodwaysEditorialCards = { install };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
