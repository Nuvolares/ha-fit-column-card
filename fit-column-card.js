/*
 * Fit Column Card
 * A column of collapsible sections that always fits the screen.
 *
 *   custom:fit-column-card   holds cards; shares the screen height between the
 *                            fit-section cards inside them (also when they sit
 *                            inside other cards, e.g. auto-entities).
 *   custom:fit-section-card  a heading card plus content cards; tap the heading
 *                            to open or close it. On its own it behaves like a
 *                            plain collapsible section.
 *
 * Rules: everything fits -> all open. Otherwise sections stay open from the
 * top down; the first that does not fit scrolls inside itself, the ones below
 * collapse to their heading. Opening a section yourself gives it priority, and
 * the lowest open sections collapse to make room. Closing one yourself keeps it
 * closed.
 */

const VERSION = "0.1.0";

/* ------------------------------------------------------------------ */
/* Layout                                                             */
/* ------------------------------------------------------------------ */

/**
 * Share `available` pixels between sections.
 * sections: [{ key, header, natural, openedAt?, userClosed? }] in screen order.
 *   header  - height of the heading (always shown)
 *   natural - height of the open content
 *   openedAt - set when the user opened it (later = higher priority)
 *   userClosed - the user closed it
 * Returns { key: { mode: "full" | "capped" | "collapsed", height } }, where
 * height is the content height to show (0 when collapsed).
 */
export function planLayout(available, sections, { minBody = 120 } = {}) {
  const plan = {};
  let remaining = available - sections.reduce((sum, s) => sum + (s.header || 0), 0);
  for (const s of sections) plan[s.key] = { mode: "collapsed", height: 0 };

  const opened = sections.filter((s) => s.openedAt).sort((a, b) => b.openedAt - a.openedAt);
  const auto = sections.filter((s) => !s.openedAt && !s.userClosed);

  // The section opened last is always shown, scrolling inside if space is short.
  const [latest, ...earlier] = opened;
  if (latest) {
    const need = Math.max(0, latest.natural || 0);
    if (remaining >= need) {
      plan[latest.key] = { mode: "full", height: need };
      remaining -= need;
    } else {
      const height = Math.max(remaining, Math.min(minBody, need));
      plan[latest.key] = { mode: "capped", height };
      remaining -= height;
    }
  }
  // Sections opened earlier come next, then the rest from the top down.
  for (const s of [...earlier, ...auto]) {
    const need = Math.max(0, s.natural || 0);
    if (remaining >= need) {
      plan[s.key] = { mode: "full", height: need };
      remaining -= need;
    } else if (remaining >= Math.min(minBody, need)) {
      plan[s.key] = { mode: "capped", height: remaining };
      remaining = 0;
    }
    // else: stays collapsed; a smaller section further down may still fit.
  }
  return plan;
}

/**
 * Height the column may use. Below the first screen (a phone stacking the
 * columns) each column gets a screen of its own.
 */
export function availableHeight({ viewport, top, bottomMargin = 16, toolbar = 64 }) {
  const onScreen = viewport - top - bottomMargin;
  return onScreen >= viewport * 0.5 ? onScreen : viewport - toolbar - bottomMargin;
}

/** A card with `visibility` rules, wrapped so it still obeys them inside the column. */
export function withVisibility(card) {
  if (!card || !Array.isArray(card.visibility) || !card.visibility.length) return card;
  const { visibility, ...rest } = card;
  return { type: "conditional", conditions: visibility, card: rest };
}

/* ------------------------------------------------------------------ */
/* Browser part                                                       */
/* ------------------------------------------------------------------ */

if (typeof window !== "undefined" && typeof HTMLElement !== "undefined") {
  const helpersPromise = () =>
    window.loadCardHelpers ? window.loadCardHelpers() : Promise.reject(new Error("no card helpers"));

  async function makeCard(config, hass, onRebuild) {
    const helpers = await helpersPromise();
    const el = helpers.createCardElement(config);
    if (hass) el.hass = hass;
    el.addEventListener("ll-rebuild", (ev) => {
      ev.stopPropagation();
      onRebuild?.();
    });
    return el;
  }

  /* -------------------------- fit-section-card -------------------------- */
  class FitSectionCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._open = true; // used only when not inside a column
      this._mode = { mode: "full", height: null };
    }

    setConfig(config) {
      if (!config || !config.heading) throw new Error("fit-section-card needs a heading");
      this._config = config;
      this._render();
    }

    get key() {
      return this._config?.key || this._config?.heading?.heading || "section";
    }

    set hass(hass) {
      this._hass = hass;
      if (this._headCard) this._headCard.hass = hass;
      for (const c of this._cards || []) c.hass = hass;
    }

    connectedCallback() {
      this.dispatchEvent(
        new CustomEvent("fit-section-register", { bubbles: true, composed: true, detail: { section: this } })
      );
      this._ro = new ResizeObserver(() => this._column?.schedule());
      if (this._head) this._ro.observe(this._head);
      if (this._content) this._ro.observe(this._content);
      this._column?.schedule();
    }

    disconnectedCallback() {
      this._ro?.disconnect();
      this._column?.schedule();
    }

    /** Heights the column needs. */
    headerHeight() {
      return this._head ? this._head.offsetHeight : 0;
    }
    naturalHeight() {
      // content plus the gap between heading and content
      return this._content ? this._content.scrollHeight + 8 : 0;
    }

    /** Set by the column: { mode, height }. */
    setMode(m) {
      this._mode = m;
      this._apply();
    }

    _apply() {
      if (!this._body) return;
      const { mode, height } = this._mode;
      const open = mode !== "collapsed";
      this._body.style.maxHeight = open ? (height == null ? "none" : `${Math.max(0, height - 8)}px`) : "0px";
      this._body.style.marginTop = open ? "8px" : "0px";
      this._body.style.overflowY = mode === "capped" ? "auto" : "hidden";
      this._body.classList.toggle("scroll", mode === "capped");
      this._chev?.setAttribute("icon", open ? "mdi:chevron-up" : "mdi:chevron-down");
    }

    _toggle() {
      const isOpen = this._mode.mode !== "collapsed";
      if (this._column) {
        this._column.userToggle(this.key, !isOpen);
      } else {
        this._open = !isOpen;
        this.setMode(this._open ? { mode: "full", height: null } : { mode: "collapsed", height: 0 });
      }
    }

    async _render() {
      const cfg = this._config;
      const token = (this._token = {});
      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .head { position: relative; cursor: pointer; -webkit-tap-highlight-color: transparent; }
          .chev { position: absolute; right: 12px; top: 50%; transform: translateY(-50%);
                  color: var(--secondary-text-color); pointer-events: none; }
          .body { overflow: hidden; transition: max-height .25s ease, margin-top .25s ease;
                  overscroll-behavior: contain; }
          .body.scroll { scrollbar-width: thin; }
          .content { display: flex; flex-direction: column; gap: 8px; }
        </style>
        <div class="head"><ha-icon class="chev" icon="mdi:chevron-up"></ha-icon></div>
        <div class="body"><div class="content"></div></div>`;
      this._head = this.shadowRoot.querySelector(".head");
      this._chev = this.shadowRoot.querySelector(".chev");
      this._body = this.shadowRoot.querySelector(".body");
      this._content = this.shadowRoot.querySelector(".content");
      this._head.addEventListener("click", () => this._toggle());

      const head = await makeCard(cfg.heading, this._hass, () => this._render());
      const cards = await Promise.all(
        (cfg.cards || []).map((c) => makeCard(withVisibility(c), this._hass, () => this._render()))
      );
      if (token !== this._token) return; // a newer config arrived meanwhile
      this._headCard = head;
      this._cards = cards;
      this._head.prepend(head);
      for (const c of cards) this._content.append(c);
      if (this.isConnected) {
        this._ro?.disconnect();
        this._ro = new ResizeObserver(() => this._column?.schedule());
        this._ro.observe(this._head);
        this._ro.observe(this._content);
      }
      this._apply();
      this._column?.schedule();
    }

    getCardSize() {
      return 3;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
  }

  /* -------------------------- fit-column-card --------------------------- */
  class FitColumnCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._sections = new Set();
      this._opened = new Map(); // key -> time the user opened it
      this._closed = new Set(); // keys the user closed
      this._onResize = () => this.schedule();
    }

    setConfig(config) {
      if (!config || !Array.isArray(config.cards)) throw new Error("fit-column-card needs cards");
      this._config = { bottom_margin: 16, min_body_height: 120, gap: 8, ...config };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      for (const c of this._cards || []) c.hass = hass;
      this.schedule(); // something above may have changed size
    }

    connectedCallback() {
      window.addEventListener("resize", this._onResize);
      this.schedule();
    }
    disconnectedCallback() {
      window.removeEventListener("resize", this._onResize);
      this._ro?.disconnect();
    }

    userToggle(key, open) {
      if (open) {
        this._opened.set(key, Date.now());
        this._closed.delete(key);
      } else {
        this._opened.delete(key);
        this._closed.add(key);
      }
      this.schedule();
    }

    schedule() {
      if (this._pending) return;
      this._pending = true;
      requestAnimationFrame(() => {
        this._pending = false;
        this._layout();
      });
    }

    _layout() {
      if (!this._col || !this.isConnected) return;
      const items = [...this._col.children];
      const live = [...this._sections].filter((s) => s.isConnected && s._item && items.includes(s._item));
      for (const s of this._sections) if (!live.includes(s)) this._sections.delete(s);

      const withSection = new Set(live.map((s) => s._item));
      const shown = items.filter((i) => i.offsetHeight > 0 || withSection.has(i));
      const fixed = shown.filter((i) => !withSection.has(i)).reduce((sum, i) => sum + i.offsetHeight, 0);
      const gaps = this._config.gap * Math.max(0, shown.length - 1);

      const rect = this.getBoundingClientRect();
      const available =
        availableHeight({
          viewport: window.innerHeight,
          top: rect.top + window.scrollY,
          bottomMargin: this._config.bottom_margin,
        }) -
        fixed -
        gaps;

      live.sort((a, b) => items.indexOf(a._item) - items.indexOf(b._item));
      const plan = planLayout(
        available,
        live.map((s) => ({
          key: s.key,
          header: s.headerHeight(),
          natural: s.naturalHeight(),
          openedAt: this._opened.get(s.key),
          userClosed: this._closed.has(s.key),
        })),
        { minBody: this._config.min_body_height }
      );
      for (const s of live) s.setMode(plan[s.key]);
    }

    async _render() {
      const token = (this._token = {});
      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; }
          .col { display: flex; flex-direction: column; gap: ${Number(this._config.gap) || 0}px; }
          .col > div:empty { display: none; }
        </style>
        <div class="col"></div>`;
      const col = this.shadowRoot.querySelector(".col");
      col.addEventListener("fit-section-register", (ev) => {
        ev.stopPropagation();
        const s = ev.detail.section;
        s._column = this;
        s._item = ev.composedPath().find((n) => n.parentNode === col) || null;
        this._sections.add(s);
        this.schedule();
      });

      const cards = await Promise.all(
        this._config.cards.map((c) => makeCard(withVisibility(c), this._hass, () => this._render()))
      );
      if (token !== this._token) return;
      this._cards = cards;
      this._col = col;
      this._ro?.disconnect();
      this._ro = new ResizeObserver(() => this.schedule());
      for (const c of cards) {
        const item = document.createElement("div");
        item.append(c);
        col.append(item);
        this._ro.observe(item);
      }
      this.schedule();
    }

    getCardSize() {
      return 10;
    }
    getGridOptions() {
      return { columns: "full", rows: "auto" };
    }
  }

  if (!customElements.get("fit-section-card")) customElements.define("fit-section-card", FitSectionCard);
  if (!customElements.get("fit-column-card")) customElements.define("fit-column-card", FitColumnCard);

  window.customCards = window.customCards || [];
  window.customCards.push(
    {
      type: "fit-column-card",
      name: "Fit Column Card",
      description: "A column of collapsible sections that always fits the screen.",
    },
    {
      type: "fit-section-card",
      name: "Fit Section Card",
      description: "A heading with collapsible content, for use in a Fit Column Card.",
    }
  );
  console.info(`%c FIT-COLUMN-CARD %c ${VERSION} `, "background:#6a74d3;color:#fff", "");
}
