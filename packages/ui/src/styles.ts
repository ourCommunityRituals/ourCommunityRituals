/**
 * @ocr/ui — Shared component styles
 *
 * The reset + component vocabulary that repeated across every template:
 * .header, .section, .btn family, .card, .bottom-nav/.nav-item,
 * .loading/.spinner, .live-indicator, inputs, .hidden — plus ONE new
 * component the fleet was missing: .empty-state, which gives every dead-end
 * (no data yet, access denied) a title, a message, and a next step.
 *
 * All values reference tokens.ts. Nothing hard-codes a colour or radius.
 * No text is smaller than var(--text-min) (13px) — tests/text-floor.test.ts.
 */

import { toastStyles } from './toast';

export const componentStyles = `
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:var(--font);background:var(--bg);color:var(--text);min-height:100dvh;-webkit-font-smoothing:antialiased}
/* Links take the accent and visited tokens. :where() keeps the specificity at
   zero, so any class that sets its own colour (.btn, a nav link) still wins. An
   unclassed link used to fall to the browser's default blue, unreadable on the
   dark ground. */
:where(a){color:var(--accent)}
:where(a:visited){color:var(--accent-visited)}

/* Layout */
/* The header wraps and its title may break, so it fits a 320px screen at 200% text (WCAG 1.4.4 with 1.4.10). */
.header{position:sticky;top:0;z-index:10;background:color-mix(in srgb, var(--bg) 90%, transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--border);padding:16px 20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between}
.header h1{font-size:1.25rem;font-weight:700;overflow-wrap:anywhere}
.content{padding:20px 20px 100px}
.skip-link{position:absolute;left:8px;top:-100px;z-index:100;display:inline-flex;align-items:center;min-height:44px;padding:8px 16px;background:var(--surface);color:var(--text);border:2px solid var(--accent);border-radius:var(--radius-sm)}
.skip-link:focus{top:8px}
.section{margin-bottom:24px}
.section-title{font-size:var(--text-min);font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:12px}

/* Buttons — all meet the 48px tap target */
.btn{padding:14px 20px;border:none;border-radius:var(--radius-sm);font-size:.9rem;font-weight:600;cursor:pointer;font-family:var(--font);min-height:var(--tap-min);transition:opacity .2s;display:inline-flex;align-items:center;justify-content:center;gap:8px;text-decoration:none}
.btn:disabled{opacity:.4;cursor:not-allowed}
.btn-primary{background:var(--accent);color:var(--on-accent)}
.btn-primary:hover{background:var(--accent-hover)}
.btn-secondary{background:var(--surface);color:var(--text);border:1px solid var(--border)}
.btn-secondary:hover{background:var(--surface-hover)}
.btn-danger{background:var(--danger);color:var(--on-accent)}
.btn-block{width:100%}
.btn-outline{background:transparent;color:var(--accent);border:1.5px solid var(--accent)}
.btn-outline:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.back-nav{margin:1.5rem 0 .5rem}

/* Cards */
.card{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px}
.card:hover{background:var(--surface-hover)}

/* Sectioned card — the uniform management-card anatomy (OSE-1326). Opt-in via
   .card--sectioned so existing .card (padding:14px) consumers are untouched.
   Header row (>=56px: title + optional .meta-badge + exactly one action) over a
   bottom border; body pads the content. No shadow, no left-accent border. */
.card--sectioned{padding:0}
.card--sectioned:hover{background:var(--surface)}
.card-header{display:flex;align-items:center;gap:8px;min-height:56px;padding:12px 16px;border-bottom:1px solid var(--border)}
.card-title{font-size:1rem;font-weight:700;line-height:1.2;display:flex;align-items:center;gap:8px}
.card-action{margin-left:auto}
.card-body{padding:16px}
.card--collapsed .card-body{display:none}
.card--locked{opacity:.6}

/* Inputs (generalised from .venue-input / .track-search) */
/* Every form partial (formInput, textarea, formSelect) renders .input, so this
   one rule is the library's whole form-control contract.

   font-size is 16px, NOT .85rem (OSE-1236). Below 16px iOS Safari auto-zooms
   the page on focus and does not zoom back out — the person is left on a
   zoomed, horizontally-scrolling form mid-entry. .85rem computed to 13.6px and
   every partial inherited it. min-height 44px is WCAG 2.5.5 + Apple HIG; the
   12px padding alone rendered 41px.

   Both were invisible for as long as the component showcase was display:none
   (see .ui-preview-section in pages.ts) — nothing could measure a page that
   rendered nothing. Guarded by the mobile-workability audit's /ui-preview
   surface, which now runs against PR code and blocks. */
.input{width:100%;min-height:44px;padding:12px 14px;background:var(--surface);border:1px solid var(--border-strong);border-radius:var(--radius-sm);color:var(--text);font-size:16px;font-family:var(--font);outline:none}
.input:focus{border-color:var(--accent)}
.input::placeholder{color:var(--text-muted)}
textarea.input{resize:vertical;min-height:80px}

/* Bottom nav */
.bottom-nav{position:fixed;bottom:0;left:0;right:0;background:color-mix(in srgb, var(--bg) 95%, transparent);backdrop-filter:blur(12px);border-top:1px solid var(--border);display:flex;justify-content:space-around;padding:10px 0 env(safe-area-inset-bottom,10px)}
.nav-item{display:flex;flex-direction:column;align-items:center;gap:4px;font-size:var(--text-min);color:var(--text-muted);text-decoration:none;padding:6px 16px;min-height:var(--tap-min);justify-content:center}
.nav-item.active{color:var(--accent)}
.nav-item svg{width:22px;height:22px}

/* Live indicator */
.live-indicator{font-size:var(--text-min);font-weight:600;text-transform:uppercase;letter-spacing:.1em;padding:4px 10px;border-radius:var(--radius-pill)}
/* Pill text is --live pulled 20% toward --text: bare --live on its own 15% tint
   is only 4.0:1 in the light theme (small uppercase text needs 4.5). The mix
   keeps the teal hue and clears 5.0:1 light / 6.4:1 dark (base and ow). */
.live-indicator.on{color:color-mix(in srgb, var(--live) 80%, var(--text));background:color-mix(in srgb, var(--live) 15%, transparent);animation:pulse 2s ease-in-out infinite}
.live-indicator.off{color:var(--text-muted);background:var(--surface)}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}

/* Loading */
.loading{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:60vh;gap:20px}
.spinner{width:40px;height:40px;border:3px solid var(--border);border-top-color:var(--accent);border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}

/* Empty state — NEW. Replaces every bare "access denied" / blank screen.
   Always carries a next step so first-touch never dead-ends. */
.empty-state{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;min-height:50vh;padding:40px 24px;gap:12px}
.empty-state .es-icon{font-size:2.5rem;line-height:1;margin-bottom:4px}
.empty-state h3{font-size:1.1rem;font-weight:700}
.empty-state p{color:var(--text-muted);font-size:.9rem;max-width:34ch}
.empty-state .btn{margin-top:12px}

/* Form helpers */
label{display:block;font-size:.875rem;color:var(--text-muted);margin-bottom:8px}
.loading-text{font-size:1rem;color:var(--text-muted)}
.body-centered{display:flex;flex-direction:column;align-items:center;justify-content:center}
.btn-link{background:none;border:none;color:var(--text-muted);cursor:pointer;text-decoration:underline;text-underline-offset:3px;font-family:var(--font);min-height:44px;padding:8px;font-size:.875rem}
.btn-link:hover{color:var(--text)}
.btn-link:disabled{opacity:.5;cursor:not-allowed}

/* Error banner */
.error-banner{background:color-mix(in srgb, var(--error) 10%, transparent);border:1px solid var(--error);color:var(--error);padding:12px 16px;border-radius:var(--radius-sm);font-size:.875rem;margin-bottom:20px;display:none}
.error-banner.visible{display:block}

/* Identity badges */
.user-badge{font-size:var(--text-min);color:var(--accent);background:color-mix(in srgb, var(--accent) 10%, transparent);padding:4px 10px;border-radius:20px}
.brand{font-size:var(--text-min);text-transform:uppercase;letter-spacing:.15em;color:var(--accent)}

/* Access / not-found */
.access-denied{text-align:center;padding:60px 20px}
.access-denied h3{margin-bottom:8px}
.access-denied p{color:var(--text-muted);font-size:.9rem}
.not-found{text-align:center;padding:80px 20px}
.not-found h2{margin-bottom:8px}
.not-found p{color:var(--text-muted)}
.content-wrap{padding-bottom:80px}

/* Centered page header (stats) */
.page-header{position:sticky;top:0;z-index:10;background:color-mix(in srgb, var(--bg) 90%, transparent);backdrop-filter:blur(12px);border-bottom:1px solid var(--border);padding:16px 20px;text-align:center}
.page-header h1{font-size:1.25rem;font-weight:700}
.page-header p{font-size:var(--text-min);color:var(--text-muted);margin-top:4px}

/* Centered static section header (live) */
.live-view-header{text-align:center;padding:32px 20px 20px;border-bottom:1px solid var(--border)}

/* Live badge */
.live-badge{display:inline-flex;align-items:center;gap:6px;font-size:var(--text-min);font-weight:600;text-transform:uppercase;letter-spacing:.1em;color:color-mix(in srgb, var(--live) 80%, var(--text));background:color-mix(in srgb, var(--live) 15%, transparent);padding:4px 10px;border-radius:999px;margin-top:8px;animation:pulse 2s ease-in-out infinite}

/* Offline / footer CTA */
.offline-msg{text-align:center;padding:60px 20px}
.offline-msg h2{margin-bottom:8px}
.offline-msg p{color:var(--text-muted)}
.footer-cta{text-align:center;padding:24px 20px;border-top:1px solid var(--border);margin-top:20px}
.footer-cta a{color:var(--accent);text-decoration:none;font-size:.85rem}

/* Site footer — the legal surface (@ocr/ui footer(), OSE-1232).
   Quiet by design: the audit's finding was that surfaces are busy on first
   view, so this reads as furniture, not content. The one thing it does NOT
   compromise on is the tap target — legal links are the links a person hunts
   for on a phone, and a 12px link in a 20px row is not reachable. Each link
   carries its own vertical padding so the row wraps to 44px on touch without
   forcing 44px of dead space on a desktop line. */
.ocr-footer{text-align:center;padding:24px 20px calc(24px + env(safe-area-inset-bottom,0px));border-top:1px solid var(--border);margin-top:32px;color:var(--text-muted);font-size:var(--text-min)}
.ocr-footer-legal{margin:0;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:0 2px;line-height:1.5}
.ocr-footer a{color:var(--accent);text-decoration:none;padding:11px 4px;display:inline-flex;align-items:center;min-height:44px;border-radius:var(--radius-sm)}
.ocr-footer a:hover,.ocr-footer a:focus-visible{text-decoration:underline}
.ocr-footer-sep{opacity:.5;padding:0 2px}
.ocr-footer-sub{margin:4px 0 0;font-size:var(--text-min);color:var(--text-muted)}
/* OSE-1327 — combined-footer privacy statement, above the legal line. */
.ocr-footer-statement{margin:0 auto 12px;max-width:60ch}
.ocr-footer-flag{margin:0;font-size:1.1rem;font-weight:700;line-height:1.2;color:var(--text)}
.ocr-footer-say{margin:4px 0 0;font-size:.9rem;line-height:1.5;color:var(--text-muted)}
@media (pointer:coarse){.ocr-footer a{padding:14px 8px}}
@media print{.ocr-footer{border-top:1px solid #999;color:#000;margin-top:16px}.ocr-footer a{color:#000;padding:0}.ocr-footer-statement{display:none}}

/* Track card family */
.track-card{display:flex;align-items:center;gap:12px;padding:10px;border-radius:var(--radius-sm);transition:background .15s;cursor:pointer}
.track-card:hover{background:var(--surface-hover)}
.track-art{width:48px;height:48px;border-radius:6px;background:var(--surface);flex-shrink:0;object-fit:cover}
.track-info{flex:1;min-width:0}
.track-name{font-size:.9rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.track-artist{font-size:var(--text-min);color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.now-playing-label{font-size:var(--text-min);text-transform:uppercase;letter-spacing:.1em;color:var(--accent);font-weight:600}
.now-playing-track{font-size:1rem;font-weight:500}
.meta-badge{font-size:var(--text-min);padding:2px 6px;border-radius:4px;background:var(--surface);color:var(--text-muted)}
.meta-badge.high{color:var(--accent);background:color-mix(in srgb, var(--accent) 15%, transparent)}

/* Attribution button */
.attr-btn{background:var(--accent);color:var(--on-accent);border:none;border-radius:20px;padding:8px 16px;font-size:var(--text-min);font-weight:600;cursor:pointer;font-family:var(--font);min-height:44px;min-width:44px;transition:opacity .2s;flex-shrink:0}
.attr-btn:disabled{opacity:.4;cursor:default}
.attr-btn.done{background:var(--surface);color:var(--accent);border:1px solid var(--accent)}

/* Filter chips */
.filter-chip{flex-shrink:0;padding:6px 14px;background:var(--surface);border:1px solid var(--border-strong);border-radius:20px;color:var(--text-muted);font-size:var(--text-min);cursor:pointer;transition:all .2s;min-height:44px;display:inline-flex;align-items:center}
.filter-chip:hover,.filter-chip.active{border-color:var(--accent);color:var(--accent);background:color-mix(in srgb, var(--accent) 10%, transparent)}

/* Range sliders */
.range-group{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.range-group label{font-size:.875rem;color:var(--text-muted);min-width:100px;margin-bottom:0}
/* font-size 16px on range/checkbox too: the mobile-workability audit measures every
   input, and iOS zooms on focus of any control under 16px. */
.range-group input[type=range]{flex:1;accent-color:var(--accent);height:44px;font-size:16px}
.range-value{font-size:.875rem;color:var(--text);min-width:40px;text-align:right}

/* Stats blocks */
.stats-row{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none}
.stats-row::-webkit-scrollbar{display:none}
.stat-card{flex:1;min-width:80px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-sm);padding:14px;text-align:center}
.stat-value{font-size:1.5rem;font-weight:700;color:var(--accent)}
.stat-label{font-size:var(--text-min);color:var(--text-muted);margin-top:4px}

/* Bar chart (stats page) */
.bar-chart{display:flex;flex-direction:column;gap:6px}
.bar-row{display:flex;align-items:center;gap:10px}
.bar-label{font-size:var(--text-min);min-width:100px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bar-track{flex:1;height:24px;background:var(--surface);border-radius:4px;overflow:hidden}
.bar-fill{height:100%;background:var(--accent);border-radius:4px;transition:width .5s ease}
.bar-count{font-size:var(--text-min);color:var(--text-muted);min-width:30px;text-align:right}

/* Generic list items */
.list-item{display:flex;align-items:center;justify-content:space-between;padding:12px;border-radius:var(--radius-sm);min-height:48px;transition:background .15s}
.list-item:hover{background:var(--surface-hover)}
.list-name{font-size:.9rem;font-weight:500}
.list-sub{font-size:var(--text-min);color:var(--text-muted)}
.list-count{font-size:.85rem;color:var(--accent);font-weight:600}
.item-info{flex:1;min-width:0}
.item-name{font-size:.85rem;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.item-sub{font-size:var(--text-min);color:var(--text-muted)}
.item-action{flex-shrink:0}

/* Genre tags */
.genre-tag{display:inline-block;font-size:var(--text-min);padding:2px 8px;border-radius:10px;background:color-mix(in srgb, var(--accent) 10%, transparent);color:var(--accent);cursor:pointer;transition:background .15s}
.genre-tag:hover{background:color-mix(in srgb, var(--accent) 25%, transparent)}

/* Genre discovery popup */
.genre-popup{position:fixed;bottom:0;left:0;right:0;background:var(--surface);border-top:1px solid var(--border);border-radius:16px 16px 0 0;padding:20px 20px env(safe-area-inset-bottom,20px);z-index:100;transform:translateY(100%);transition:transform .25s ease-out}
.genre-popup.open{transform:translateY(0)}
.genre-popup-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99;display:none}
.genre-popup-backdrop.open{display:block}
.genre-popup-title{font-size:1rem;font-weight:600;margin-bottom:16px}
.genre-popup-links{display:flex;flex-direction:column;gap:4px}
.genre-link{display:flex;align-items:center;gap:12px;padding:14px 12px;border-radius:var(--radius-sm);color:var(--text);text-decoration:none;font-size:.9rem;transition:background .15s;min-height:48px}
.genre-link:hover{background:var(--surface-hover)}
.genre-link-icon{width:28px;text-align:center;font-size:1.1rem;flex-shrink:0}
.genre-link-info{flex:1}
.genre-link-label{font-weight:500}
.genre-link-desc{font-size:var(--text-min);color:var(--text-muted)}
.genre-link::after{content:'↗';font-size:var(--text-min);color:var(--text-muted);margin-left:auto;padding-left:8px}
.genre-filter-btn{width:100%;padding:14px;margin-top:8px;background:var(--accent);color:var(--on-accent);border:none;border-radius:var(--radius-sm);font-size:.9rem;font-weight:600;cursor:pointer;font-family:var(--font);min-height:48px}

/* Toolbar + view controls (catalog) */
.toolbar{display:flex;align-items:center;justify-content:space-between;padding:8px 20px;font-size:var(--text-min);color:var(--text-muted)}
.sort-select{background:var(--surface);border:1px solid var(--border-strong);border-radius:6px;color:var(--text);font-size:16px;padding:6px 10px;font-family:var(--font);outline:none;min-height:44px;-webkit-appearance:none}
.view-toggle{display:flex;gap:4px}
.view-btn{background:none;border:1px solid var(--border);border-radius:6px;color:var(--text-muted);cursor:pointer;font-size:var(--text-min);font-family:var(--font);min-height:44px;min-width:44px;padding:6px 10px;transition:all .15s}
.view-btn.active{border-color:var(--accent);color:var(--accent)}

/* Track detail expand + grid view (catalog) */
.track-detail{display:none;padding:8px 10px 12px 70px;font-size:var(--text-min);color:var(--text-muted);gap:8px;flex-wrap:wrap}
.track-detail.open{display:flex}
.detail-chip{background:var(--surface);border:1px solid var(--border);border-radius:4px;padding:3px 8px;font-size:var(--text-min)}
.track-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:12px;padding:0 20px 100px}
.grid-card{background:var(--surface);border-radius:var(--radius-sm);overflow:hidden;cursor:pointer;transition:transform .15s}
.grid-card:hover{transform:scale(1.02)}
.grid-art{width:100%;aspect-ratio:1;background:var(--border);object-fit:cover}
.grid-info{padding:10px}
.grid-name{font-size:var(--text-min);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.grid-artist{font-size:var(--text-min);color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Search bar + loading shimmer (catalog) */
/* min-height 44px: 10px padding rendered 40px — font-size was already right. */
.search-bar{width:100%;min-height:44px;padding:10px 14px;background:var(--surface);border:1px solid var(--border-strong);border-radius:var(--radius-sm);color:var(--text);font-size:16px;font-family:var(--font);outline:none}
.search-bar:focus{border-color:var(--accent)}
.search-bar::placeholder{color:var(--text-muted)}
.search-bar.loading{background-image:linear-gradient(90deg,var(--surface) 0,var(--surface-hover) 50%,var(--surface) 100%);background-size:200% 100%;animation:shimmer 1.5s infinite}
@keyframes shimmer{0%{background-position:200% 0}to{background-position:-200% 0}}

/* Toggle switch (create) */
.toggle-row{display:flex;align-items:center;justify-content:space-between;padding:12px 0}
.toggle-label{font-size:.9rem}
.toggle{position:relative;display:inline-block;width:44px;height:24px;margin:0}
.toggle input{opacity:0;width:0;height:0;font-size:16px}
.toggle-track{position:absolute;inset:0;background:var(--border-strong);border-radius:12px;cursor:pointer;transition:background .2s}
.toggle-track::after{content:'';position:absolute;width:18px;height:18px;border-radius:50%;background:var(--text);top:3px;left:3px;transition:transform .2s}
.toggle input:checked+.toggle-track{background:var(--accent)}
.toggle input:checked+.toggle-track::after{transform:translateX(20px);background:var(--on-accent)}

/* Preview count (create) */
.preview-count{text-align:center;padding:16px;background:var(--surface);border-radius:var(--radius);color:var(--text-muted);font-size:.9rem}
.preview-count strong{color:var(--accent);font-size:1.5rem;display:block;margin-bottom:4px}

/* Drop zone + import flow */
.drop-zone{border:2px dashed var(--border);border-radius:var(--radius);padding:40px 20px;text-align:center;transition:border-color .2s,background .2s;cursor:pointer;min-height:160px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px}
.drop-zone.dragover{border-color:var(--accent);background:color-mix(in srgb, var(--accent) 5%, transparent)}
.drop-zone-icon{font-size:2rem}
.drop-zone-text{font-size:.9rem;color:var(--text-muted)}
.drop-zone-hint{font-size:var(--text-min);color:var(--text-muted)}
.file-input{display:none}
.file-name{font-size:.85rem;color:var(--accent);margin-top:8px;word-break:break-all}
.preview-section,.progress-section,.result-section{display:none}
.preview-section.visible,.progress-section.visible,.result-section.visible{display:block}
.preview-title{font-size:.85rem;font-weight:600;color:var(--text-muted);text-transform:uppercase;letter-spacing:.05em;margin-bottom:12px}
.preview-table-wrap{overflow-x:auto;border:1px solid var(--border);border-radius:var(--radius-sm);scrollbar-width:none}
.preview-table-wrap::-webkit-scrollbar{display:none}
.preview-table{width:100%;border-collapse:collapse;font-size:var(--text-min)}
.preview-table th{background:var(--surface);padding:8px 10px;text-align:left;font-weight:600;color:var(--text-muted);white-space:nowrap;border-bottom:1px solid var(--border)}
.preview-table td{padding:6px 10px;border-bottom:1px solid var(--border);white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis}
.progress-bar-wrap{background:var(--surface);border-radius:4px;height:8px;overflow:hidden}
.progress-bar{height:100%;background:var(--accent);border-radius:4px;width:0%;transition:width .3s ease}
.progress-text{font-size:var(--text-min);color:var(--text-muted);margin-top:8px;text-align:center}
.result-success{background:color-mix(in srgb, var(--accent) 10%, transparent);border:1px solid color-mix(in srgb, var(--accent) 30%, transparent);border-radius:var(--radius-sm);padding:16px;text-align:center}
.result-success h3{color:var(--accent);margin-bottom:8px}
.result-stats{font-size:.85rem;color:var(--text-muted)}
.result-error{background:color-mix(in srgb, var(--error) 10%, transparent);border:1px solid color-mix(in srgb, var(--error) 30%, transparent);border-radius:var(--radius-sm);padding:16px;margin-top:12px}
.result-error h4{color:var(--error);font-size:.85rem;margin-bottom:8px}
.error-list{list-style:none;font-size:var(--text-min);color:var(--text-muted)}
.error-list li{padding:4px 0;border-bottom:1px solid var(--border)}

/* Profile components */
.profile-header{padding:32px 20px 20px;text-align:center;border-bottom:1px solid var(--border)}
.profile-avatar{width:72px;height:72px;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center;font-size:1.75rem;font-weight:700;color:var(--on-accent);margin:0 auto 12px}
.source-list,.genre-list{display:flex;flex-wrap:wrap;gap:8px}
.source-badge{font-size:var(--text-min);padding:6px 14px;border-radius:20px;background:var(--surface);border:1px solid var(--border);color:var(--text);min-height:44px;line-height:30px}

/* Contributor leaderboard (stats) */
.contributor-item{display:flex;align-items:center;gap:12px;padding:10px;border-radius:var(--radius-sm)}
.contributor-avatar{width:36px;height:36px;border-radius:50%;background:var(--accent);display:flex;align-items:center;justify-content:center;font-size:.9rem;font-weight:700;color:var(--on-accent);flex-shrink:0}
.contributor-info{flex:1}
.contributor-name{font-size:.85rem;font-weight:500}
.contributor-role{font-size:var(--text-min);color:var(--text-muted)}
.contributor-count{font-size:.85rem;color:var(--accent);font-weight:600}

/* QR poster / display card */
.display-card{width:100%;max-width:360px;text-align:center}
.qr-frame{background:#fff;border-radius:16px;padding:24px;margin:0 auto 32px;display:inline-block}
.qr-frame canvas,.qr-frame img{display:block;width:200px;height:200px}
.qr-placeholder{width:200px;height:200px;display:flex;align-items:center;justify-content:center;font-size:var(--text-min);color:var(--text-muted)}
/* The frame is literal white in both themes, so its placeholder ink is literal too:
   a themed muted grey is only 3.5:1 on white in the dark theme. 7.5:1 here. */
.qr-frame .qr-placeholder{color:#555}
.cta{font-size:1.1rem;font-weight:600;margin-bottom:8px}
.cta-sub{font-size:var(--text-min);color:var(--text-muted);margin-bottom:32px}
.now-playing{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px;margin-top:8px}
.sponsor-slot{margin-top:32px;padding:16px;border-top:1px solid var(--border);font-size:var(--text-min);color:var(--text-muted)}
.sponsor-slot .sponsor-name{color:var(--text);font-weight:500}

/* Detail card: one fact (when, where) as a small label, a main line, a sub line,
   and its choices as .btn in an actions row that wraps under the text on a phone.
   Stack several in a .detail-list. */
.detail-list{display:flex;flex-direction:column;gap:12px}
.detail-card{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px 16px;padding:14px 16px;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);text-align:left}
.detail-card-text{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 14rem}
.detail-card-label{font-size:var(--text-min);font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--text-muted)}
.detail-card-main{font-size:1.05rem;font-weight:700;line-height:1.3;color:var(--text);overflow-wrap:anywhere}
.detail-card-sub{font-size:.95rem;line-height:1.35;color:var(--text-muted);overflow-wrap:anywhere}
.detail-card-actions{display:flex;flex-wrap:wrap;gap:8px;flex:1 1 auto}
.detail-card-actions .btn{flex:1 1 7.5rem;padding:10px 16px;font-size:1rem}
/* A .btn that is only a picture of a button: the same shape on a page that is not
   tapped (a printed sheet). Put it on a <span>, never on a link or a <button>. */
.btn-static{cursor:default;pointer-events:none}

/* Share row: one full-width share button, then (where the phone has no share
   sheet) a grid of share chips, each a full tap target, and a status line that
   says what happened ("Link copied"). Plain links: no SDK, no tracker. */
.share-row>.btn{width:100%;font-size:1rem}
.share-chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr));gap:8px;margin-top:12px}
.share-chip{display:inline-flex;align-items:center;justify-content:center;min-height:var(--tap-min);padding:8px 12px;background:var(--surface);border:1px solid var(--border-strong);border-radius:var(--radius-sm);color:var(--text);font-family:var(--font);font-size:1rem;font-weight:600;text-decoration:none;cursor:pointer}
.share-chip:hover{border-color:var(--accent)}
.share-status{min-height:1.25em;margin-top:6px;font-size:.9rem;color:var(--text-muted)}

/* Icon slider: one row of choices, each a picture over its name, that scrolls
   sideways (a swipe; or the two arrows under it, which a page's script reveals and
   wires). An item may be the <label> of a radio kept elsewhere, a link or a
   <button>; .is-on, aria-pressed="true" or aria-current marks the chosen one. The
   icon is an inline SVG drawn in currentColor, so it takes the accent at rest and
   the on-accent ink once chosen. Each item is a full tap target with text at 1rem,
   wide enough for a one-word name on one line. Where the items are labels (no
   focus of their own), the track is the keyboard's stop for scrolling the row
   (tabindex=0, WCAG 2.1.1), so it takes the ring too. The row never sets the width
   of what holds it (contain:inline-size): inside a grid or flex form it takes the
   column it is given and scrolls, rather than pushing the form wider than a phone.
   Owner, 2026-11-22 (OSE-2207).
   Tuned 2026-11-28 (owner approved the event type buckets, D5): 5.5rem tiles and
   30px icons, so about four show on a phone with a peek of the next. A page that
   wraps the track and the arrows in .icon-slider-row gets the arrows laid over the
   two ends of the row instead of a second row under it, each hidden at its end;
   without the wrapper the arrows stay under the row as before. Sizes only: no
   colour changes. */
.icon-slider{display:flex;flex-direction:column;gap:8px;min-width:0;contain:inline-size}
.icon-slider-heading{font-size:1rem;font-weight:600;color:var(--text)}
.icon-slider-track{display:flex;gap:8px;min-width:0;overflow-x:auto;scroll-snap-type:x proximity;scroll-behavior:smooth;scrollbar-width:none;padding:4px 2px;-webkit-overflow-scrolling:touch}
.icon-slider-track::-webkit-scrollbar{display:none}
.icon-slider-item{flex:0 0 auto;width:5.5rem;min-height:var(--tap-min);display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;background:var(--surface);border:1px solid var(--border-strong);border-radius:var(--radius);color:var(--text);font-family:var(--font);font-size:1rem;font-weight:500;line-height:1.2;text-align:center;text-decoration:none;overflow-wrap:break-word;cursor:pointer;scroll-snap-align:start;touch-action:manipulation}
.icon-slider-item:hover{background:var(--surface-hover)}
.icon-slider-icon{flex:none;width:30px;height:30px;color:var(--accent)}
.icon-slider-item.is-on,.icon-slider-item[aria-pressed=true],.icon-slider-item[aria-current]{background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.icon-slider-item.is-on .icon-slider-icon,.icon-slider-item[aria-pressed=true] .icon-slider-icon,.icon-slider-item[aria-current] .icon-slider-icon{color:inherit}
.icon-slider-nav{display:flex;justify-content:center;gap:16px}
.icon-slider-row{position:relative;min-width:0}
.icon-slider-row .icon-slider-nav{height:0}
.icon-slider-row .icon-slider-arrow{position:absolute;top:50%;transform:translateY(-50%)}
.icon-slider-row .icon-slider-arrow:first-child{inset-inline-start:0}
.icon-slider-row .icon-slider-arrow:last-child{inset-inline-end:0}
.icon-slider-row .icon-slider-arrow:disabled{visibility:hidden}
.icon-slider-arrow{display:inline-flex;align-items:center;justify-content:center;width:var(--tap-min);height:var(--tap-min);padding:0;background:var(--surface);border:1px solid var(--border-strong);border-radius:50%;color:var(--text);cursor:pointer}
.icon-slider-arrow svg{width:24px;height:24px}
.icon-slider-arrow:hover{background:var(--surface-hover)}
.icon-slider-arrow:disabled{cursor:default;opacity:.45}
.icon-slider-item:focus-visible,.icon-slider-arrow:focus-visible,.icon-slider-track:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
[dir=rtl] .icon-slider-arrow svg{transform:scaleX(-1)}
@media(prefers-reduced-motion:reduce){.icon-slider-track{scroll-behavior:auto}}

/* Sponsor panel: a "Sponsored by" label on one tight line, then one bordered block
   per sponsor, side by side where there is room: its header image full width at
   3:1, its thumbnail and name (in a .sponsor-panel-main, an <a> to the sponsor's
   own site where it has one), its short text. The label is the smallest thing in
   the panel; the thumbnail and name take the room. The same block, thumbnail box
   and image shape for every sponsor at every tier, so money buys frequency, never
   size. No tier-keyed rule belongs here. */
.sponsor-panel{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:4px 8px}
.sponsor-panel-label{grid-column:1/-1;font-size:var(--text-min);font-weight:500;line-height:1.2;letter-spacing:.04em;text-transform:uppercase;text-align:center;color:var(--text-muted)}
.sponsor-panel-block{display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:var(--radius);overflow:hidden}
.sponsor-panel-main{display:flex;flex-direction:column;color:inherit;text-decoration:none}
a.sponsor-panel-main:hover .sponsor-panel-name{text-decoration:underline;text-underline-offset:3px}
a.sponsor-panel-main:focus-visible{outline:3px solid var(--accent);outline-offset:-3px}
.sponsor-panel-header{display:block;width:100%;height:auto;aspect-ratio:3/1;object-fit:cover;background:var(--surface-hover)}
.sponsor-panel-id{display:flex;align-items:center;justify-content:center;gap:14px;min-height:var(--tap-min);padding:10px 14px}
.sponsor-panel-id img{flex:none;height:72px;width:auto;max-width:min(45%,200px);object-fit:contain;border-radius:var(--radius-sm)}
.sponsor-panel-name{font-size:1.25rem;font-weight:700;line-height:1.25;color:var(--text);overflow-wrap:anywhere}
.sponsor-panel-text{padding:0 14px 12px;font-size:.95rem;line-height:1.4;text-align:center;color:var(--text-muted);overflow-wrap:anywhere}
/* On paper: the When / Where cards sit side by side, each with its text and its
   buttons on one row; buttons drop their tap height (nothing is tapped), and cards
   and sponsor blocks lose their fill and take the page's own ink, so a dark theme
   never prints light text on white. */
@media print{
.detail-list{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}
.detail-card{flex-wrap:nowrap;padding:8px 12px;gap:6px 12px;background:transparent;break-inside:avoid}
.detail-card-text{flex:1 1 auto}
.detail-card-actions{flex:0 1 auto}
.detail-card-actions .btn{min-height:0;padding:4px 12px}
.sponsor-panel{display:flex;flex-wrap:wrap}
.sponsor-panel-label{flex:0 0 100%}
.sponsor-panel-block{flex:1 1 0;min-width:0;background:transparent;break-inside:avoid}
.sponsor-panel-id{padding:6px 14px}
.detail-card-label,.detail-card-main,.detail-card-sub,.sponsor-panel-label,.sponsor-panel-name,.sponsor-panel-text,.btn-static{color:inherit}
.btn-static{border-color:currentColor}
}
@media(min-width:768px){.display-card{max-width:480px}.qr-frame{padding:32px}.qr-frame canvas,.qr-frame img,.qr-placeholder{width:260px;height:260px}}

/* Form field pattern — label + input + hint/error */
.form-field{display:flex;flex-direction:column;gap:6px;margin-bottom:16px}
.form-hint{font-size:var(--text-min);color:var(--text-muted)}
.form-error{font-size:var(--text-min);color:var(--error)}
.required-mark{color:var(--error);font-weight:700;margin-left:2px}
.input-error{border-color:var(--error)}
.input-error:focus,.input-error:focus-visible{border-color:var(--error);outline-color:var(--error)}
.form-group{border:1px solid var(--border);border-radius:var(--radius-sm);padding:16px;margin-bottom:16px}
.form-group legend{font-size:var(--text-min);font-weight:600;color:var(--text-muted);padding:0 6px;text-transform:uppercase;letter-spacing:.05em}
.checkbox-label{display:flex;align-items:center;gap:10px;cursor:pointer;min-height:44px;font-size:.875rem;font-weight:400;color:var(--text)}
.checkbox-label input[type=checkbox]{width:18px;height:18px;accent-color:var(--accent);flex-shrink:0;cursor:pointer}
.radio-option{display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer;font-size:.875rem;color:var(--text)}
.radio-option input[type=radio]{width:18px;height:18px;accent-color:var(--accent);flex-shrink:0;cursor:pointer}
.radio-group-error{font-size:var(--text-min);color:var(--error);margin-top:6px}

/* ── Named surfaces (ourWKRP) ────────────────────────────────────────────────
   Vocabulary only ourWKRP's pages use today: the named-identity product (DJs,
   contributor profiles, a community catalog). Lifted from its nine templates
   when they moved onto this sheet (ADR-008), so they carry no stylesheet of
   their own. Tokenised like everything above, so [data-brand="ow"] paints it
   amber on black and any other brand repaints it; nothing here sets a colour.
   Names that could collide with another spoke's markup carry an ow- prefix.
   Before adding here, look for a shared class above that already says it —
   ourWKRP reuses .btn/.input/.list-item/.attr-btn/.stat-card/.page-header
   rather than keeping its own near-copies. */

/* Sign-in (connect) */
.ow-signin{width:100%;max-width:400px}
.ow-logo{text-align:center;margin-bottom:40px}
.ow-logo h1{font-size:2rem;font-weight:700;letter-spacing:-.02em}
.ow-logo p{color:var(--text-muted);margin-top:8px;font-size:.875rem}
.ow-actions{margin-top:24px;display:flex;flex-direction:column;gap:10px}
.ow-alt{text-align:center;margin-top:24px;padding-top:20px;border-top:1px solid var(--border)}
.ow-alt-note{font-size:var(--text-min);color:var(--text-muted);margin-top:4px}
.ow-signoff{text-align:center;margin-top:40px;color:var(--text-muted);font-size:var(--text-min)}
@media(max-width:390px){.ow-logo{margin-bottom:28px}.ow-logo h1{font-size:1.75rem}}

/* Catalog: stacked header, chip rows, lazily revealed filters, track list */
.header.header--stacked{display:block}
.header-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}
.filter-row{display:flex;gap:8px;overflow-x:auto;padding:12px 20px;-webkit-overflow-scrolling:touch;scrollbar-width:none}
.filter-row::-webkit-scrollbar{display:none}
.filter-row .filter-chip{touch-action:manipulation}
.feature-gated{display:contents}
.range-filters{padding:0 20px 12px;display:none}
.range-filters.visible{display:block}
.sync-status{font-size:var(--text-min);color:var(--text-muted)}
.track-list{padding:0 20px 100px}
.track-count{font-size:var(--text-min);color:var(--text-muted);padding:8px 0 12px}
.track-meta{display:flex;gap:6px;flex-shrink:0}
.load-more{display:block;margin:16px auto;padding:12px 32px;min-height:48px}

/* DJ identity + live set (live, poster) */
.dj-name{font-size:1.5rem;font-weight:700}
.venue-name{font-size:var(--text-min);color:var(--text-muted);margin-top:6px}
.set-list .track-card{padding:12px;border:1px solid var(--border);margin-bottom:8px;transition:border-color .2s}
.set-list .track-card:first-of-type{border-color:var(--accent);background:color-mix(in srgb, var(--accent) 5%, transparent)}
.offline-msg a{display:inline-block;min-height:44px;line-height:44px}
.display-card .brand{margin-bottom:24px}
.display-card .dj-name{font-size:2rem;margin-bottom:4px}
.display-card .venue-name{font-size:.9rem;margin:0 0 32px}
/* Poster copy is decorative, not a control — deliberately not .cta so tap-target
   audits don't read the headline as a button; the poster's action is the scan. */
.poster-cta{font-size:1.1rem;font-weight:600;margin-bottom:8px}
.poster-cta-sub{font-size:var(--text-min);color:var(--text-muted);margin-bottom:32px;line-height:1.4}
.now-playing .now-playing-label{margin-bottom:8px}
.now-playing-artist{font-size:.85rem;color:var(--text-muted)}
@media(min-width:768px){.display-card .dj-name{font-size:2.5rem}}

/* DJ dashboard: set controls + track rows */
.set-controls{display:flex;gap:10px;margin-bottom:16px}
.set-controls .btn{flex:1}
.set-track,.search-result{display:flex;align-items:center;gap:12px;padding:10px;border-radius:var(--radius-sm);min-height:48px}
.search-result{transition:background .15s}
.search-result:hover{background:var(--surface-hover)}
.set-pos{font-size:var(--text-min);color:var(--text-muted);min-width:24px}

/* Community stats */
.big-stats{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:24px}
.stat-card.big-stat{padding:20px;border-radius:var(--radius)}
.big-stat .stat-value{font-size:2rem}
.big-stat .stat-label{text-transform:uppercase;letter-spacing:.05em}
/* Second/third bar series. Both clear 3:1 against the .bar-track fill (non-text,
   WCAG 1.4.11); every row also carries its text label, so colour is never the
   only carrier (1.4.1). */
.bar-fill.series-2{background:var(--text-muted)}
.bar-fill.series-3{background:var(--border-strong)}

/* Contributor profile (named identity) */
.profile-name{font-size:1.5rem;font-weight:700;margin-bottom:4px}
.profile-roles .user-badge{display:inline-block;margin:0 2px 4px}
.profile-slug{font-size:var(--text-min);color:var(--text-muted);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;margin:6px 0 2px;word-break:break-all}
.profile-generation{font-size:var(--text-min);color:var(--text-muted)}
.profile-joined{font-size:var(--text-min);color:var(--text-muted);margin-top:8px}
.genre-tag.genre-tag--lg,.facet-chip{display:inline-block;font-size:var(--text-min);padding:6px 14px;border-radius:var(--radius-pill);min-height:44px;line-height:30px}
.facet-chip{background:color-mix(in srgb, var(--accent) 10%, transparent);color:var(--accent)}
.genre-count,.facet-depth{font-size:var(--text-min);color:var(--text-muted);margin-left:4px}
.facet-depth{margin-left:6px;text-transform:capitalize}
.portfolio-add{display:flex;gap:8px;margin-bottom:12px}
.portfolio-add .input{flex:1}
.portfolio-item{margin-bottom:16px}
.portfolio-item iframe{display:block;border:0;border-radius:var(--radius)}

/* Import: a failed import re-colours the result card with the locked --error */
.result-success.failed{background:color-mix(in srgb, var(--error) 10%, transparent);border-color:color-mix(in srgb, var(--error) 30%, transparent)}
.result-success.failed h3{color:var(--error)}

/* Accessibility: keyboard focus rings (WCAG 2.4.11 — Focus Appearance, Level AA in 2.2)
   :focus-visible targets keyboard/programmatic focus only, not mouse clicks.
   Outline colour references --accent which clears 3:1 against all surfaces in both themes. */
.btn:focus-visible,.attr-btn:focus-visible,.filter-chip:focus-visible,.genre-filter-btn:focus-visible,.view-btn:focus-visible,.btn-link:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.nav-item:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.card:focus-visible,.track-card:focus-visible,.genre-link:focus-visible,.list-item:focus-visible,.grid-card:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.input:focus-visible,.search-bar:focus-visible,.sort-select:focus-visible{outline:2px solid var(--accent);outline-offset:0;border-color:var(--accent)}
.toggle input:focus-visible+.toggle-track{outline:2px solid var(--accent);outline-offset:2px}
.genre-tag:focus-visible,.contributor-item:focus-visible,.search-result:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.share-chip:focus-visible{outline:3px solid var(--accent);outline-offset:2px}

/* Accessibility: reduced motion (WCAG 2.3.3 — Animation from Interactions, Level AAA)
   Removes infinite animations for users with vestibular or cognitive sensitivities.
   Short functional transitions (hover feedback) are also removed to respect the preference fully. */
@media(prefers-reduced-motion:reduce){
  /* Any animation, a spoke's own included, plays once and ends at once. */
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important}
  .live-indicator.on,.live-badge{animation:none}
  .spinner{animation:none;border-top-color:var(--accent);opacity:.7}
  .search-bar.loading{animation:none;background-image:none}
  .btn,.card,.track-card,.filter-chip,.grid-card,.genre-popup,.genre-link,.list-item,.nav-item,.bar-fill,.progress-bar,.toggle-track,.toggle-track::after{transition:none}
  .search-result,.set-list .track-card,.genre-tag,.drop-zone,.view-btn,.attr-btn{transition:none}
}

/* ── Deeper Dive (owner, 2026-11-27) ─────────────────────────────────────────
   One component on every surface: an arrow and a label ("Deeper Dive", or the
   fold's own words) that opens a short paragraph on tap and closes on the next
   tap. Markup: <details class="deeper-dive"><summary>Deeper Dive</summary><p>…</p></details>.
   Must-knows (price, cash only, sign up first, age limits) are never put behind
   it. .needs-you lights the arrow up when what it holds is needed to finish. */
.deeper-dive>summary{list-style:none;display:inline-flex;align-items:center;gap:.375rem;min-height:var(--tap-min);cursor:pointer;color:var(--accent-text);font-size:.9375rem;font-weight:600}
.deeper-dive>summary::-webkit-details-marker{display:none}
.deeper-dive>summary::before{content:'▸';font-size:1.125rem;line-height:1}
.deeper-dive[open]>summary::before{content:'▾'}
.deeper-dive>summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
.deeper-dive>p{margin:0 0 .5rem;padding:.75rem;background:var(--surface-hover);border:1px solid var(--border-strong);border-radius:8px;font-size:.9375rem;line-height:1.5;color:var(--text);font-weight:400}
.deeper-dive.needs-you>summary{background:color-mix(in srgb, var(--accent) 12%, var(--surface));box-shadow:inset 0 0 0 2px var(--accent);border-radius:8px;padding:0 .75rem}

/* ── Named surfaces (ourSharedEvents admin: create event, add sponsor) ────────
   Owner, 2026-11-27: each create screen fits one phone screen with no scroll.
   Lifted from admin.html so the spoke carries no stylesheet growth. Tokenised,
   nothing here sets a colour. Each rule leads with :root
   because the admin page's own second <style> block loads after this sheet
   and would otherwise win at equal specificity. */
:root .wizard-field-label{font-size:1rem;font-weight:700;color:var(--text);margin:0 0 .5rem}
:root .wizard-step>.wizard-field-label{margin-top:1.25rem}
:root .wizard-chips{display:flex;flex-wrap:wrap;gap:.5rem}
:root .wizard-chip{min-height:var(--tap-min);padding:0 1rem;border:2px solid var(--border-strong);border-radius:999px;background:var(--surface);color:var(--text);font-family:inherit;font-size:1rem;cursor:pointer}
:root .wizard-chip[aria-pressed='true']{border-color:var(--accent);background:color-mix(in srgb, var(--accent) 12%, var(--surface));font-weight:700}
:root .wizard-fold{margin-top:.75rem;border-top:1px solid var(--border)}
:root .wizard-fold>summary{list-style:none;color:var(--accent-text);font-weight:600;justify-content:space-between}
:root .wizard-fold>summary::after{content:'▸';margin-left:.5rem}
:root .wizard-fold[open]>summary::after{content:'▾'}
:root .wizard-fold>summary::-webkit-details-marker{display:none}
:root .wizard-fold>summary:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:6px}
:root .wizard-fold[open]{padding-bottom:.75rem}
:root .wizard-fold.needs-you>summary{color:var(--accent-text);background:color-mix(in srgb, var(--accent) 12%, var(--surface));border-radius:8px;padding:0 .75rem;box-shadow:inset 0 0 0 2px var(--accent)}
:root .wizard-fold.needs-you>summary::after{font-size:1.25rem}
:root .launch-wizard .create-form.wizard-compact,:root .launch-wizard .wizard-compact .type-picker{grid-template-columns:repeat(2,minmax(0,1fr));gap:.625rem}
:root .wizard-compact .wizard-field-label{margin:.25rem 0 0}
:root .wizard-compact .wizard-chips{flex-wrap:nowrap}
:root .wizard-compact .wizard-chip{flex:1 1 0;padding:0 .5rem}
:root .launch-wizard .wizard-compact label{margin-bottom:.25rem}
:root .wizard-label-row{display:flex;flex-wrap:wrap;align-items:center;column-gap:.75rem}
:root .wizard-label-row .deeper-dive{font-weight:400}
:root .wizard-label-row .deeper-dive[open]{flex-basis:100%}
:root #wizard-step-2 .wizard-card-desc{display:none}
:root #wizard-step-2 .wizard-signup-grid{margin-bottom:0}
:root #wizard-step-2 .wizard-signup-grid,:root #wizard-step-2 .wizard-publish .wizard-signup-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
:root #wizard-step-2 .wizard-publish{margin-top:0;padding-top:0;border-top:0}
:root .launch-wizard .wizard-go-live{margin-bottom:.75rem;padding:0;background:none;border:0}
:root .wizard-go-live>p{margin:0}
:root .wizard-go-live>.create-msg:empty{display:none}
:root #wizard-step-3 .wizard-summary{padding:.75rem;margin-bottom:.5rem}
:root #wizard-map-note{font-size:.875rem;margin-bottom:.5rem}
:root .wizard-checklist li{display:flex;flex-wrap:wrap;align-items:center;column-gap:.5rem}
:root .wizard-checklist li>.wizard-copy-btn{display:inline-flex;min-height:48px;padding:.25rem .75rem;margin-left:auto}
:root .launch-wizard[data-live='0'] #wizard-finish-btn{order:1;margin-left:0;background:var(--surface);color:var(--text);border:1px solid var(--border-strong);font-size:1rem;font-weight:600}
:root .wizard-step .wizard-links-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
:root .wizard-links-grid .wizard-card-desc,:root .wizard-links-grid .wizard-card-url{display:none}
:root .wizard-links-grid .wizard-link-card{padding:.75rem;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:.5rem}
:root .wizard-links-grid .wizard-link-card img{width:88px;height:88px}
:root .wizard-links-grid .wizard-copy-btn{min-width:0;width:100%;padding:.5rem .25rem;font-size:.9375rem}
:root .launch-wizard[data-step='3'] .wizard-preview,:root .launch-wizard[data-step='3'] .wizard-step-caption{display:none}
:root .spon-levels{display:grid;gap:.5rem;margin-bottom:.25rem}
:root .spon-level{padding:.625rem .75rem;border:1px solid var(--border-strong);border-radius:12px;background:var(--surface)}
:root .spon-level-name{margin:0 0 .375rem;font-weight:700}
:root .spon-levels .spon-level{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.25rem .5rem;padding:.375rem .75rem}
:root .spon-levels .spon-level>.spon-level-name{margin:0;white-space:nowrap}
:root .spon-levels .wizard-chip{padding:0 .75rem}
:root .spon-levels .spon-level .wizard-chips{flex-wrap:nowrap}
:root .spon-step-caption{margin:0 0 .75rem;color:var(--text-muted)}
:root .spon-step-caption strong{color:var(--text)}
:root .spon-form-wrap:not(.is-editing)[data-spon-at='1'] .spon-step[data-spon-step='2'],:root .spon-form-wrap:not(.is-editing)[data-spon-at='2'] .spon-step[data-spon-step='1'],:root .spon-form-wrap.is-editing .spon-step-caption{display:none}
:root .spon-form-wrap .form-actions{flex-wrap:wrap;align-items:center}
:root .spon-form-wrap .form-actions>.create-msg{flex:1 1 100%;order:3}
:root .spon-form-wrap .form-actions>.create-msg:empty{display:none}
:root .spon-form-wrap:not(.is-editing) .form-actions{flex-wrap:nowrap}
:root .spon-form-wrap:not(.is-editing) .form-actions>.btn{flex:1 1 0;min-width:0;padding-left:.5rem;padding-right:.5rem}
:root .spon-form-wrap:not(.is-editing) .form-actions>.create-btn{flex-grow:2}
:root body.sponsor-focus #spon-summary{display:none}
:root body.sponsor-focus #main-content>:not(#sponsors-card){display:none!important}
:root body.sponsor-focus #sponsors-card .card-header .card-action,:root body.sponsor-focus #spon-switch,:root body.sponsor-focus #sponsors-list{display:none!important}
@media(max-width:639px){
  :root .wizard-progress{display:none}
  :root .launch-wizard[data-step='1'] .wizard-preview{display:none}
  :root .launch-wizard h2{display:inline-block;margin:0 .5rem .5rem 0;font-size:1.375rem}
  :root .wizard-step-caption{display:inline-block;margin:0 0 .5rem;font-size:.9375rem}
  :root .wizard-nav{margin-top:.75rem}
  :root .wizard-links-grid .wizard-link-card img,:root .wizard-links-grid [id^='wizardQr']{display:none}
  :root .wizard-step-help.wizard-question{font-size:1.0625rem}
  :root *+.wizard-step-help.wizard-question{margin-top:1rem}
  :root .wizard-publish-option,:root .wizard-signup-option{padding:.75rem}
  :root body.wizard-active .admin-header .tier-badge,:root body.wizard-active .admin-header .phase-badge,:root body.sponsor-focus .admin-header .tier-badge,:root body.sponsor-focus .admin-header .phase-badge{display:none}
}

/* A secondary line under a name (a sponsor's location): its own line, muted, at the text floor. */
.sub-line{display:block;color:var(--text-muted);font-size:var(--text-min);overflow-wrap:anywhere}

${toastStyles}

/* Visibility utilities LAST: at equal specificity the later rule wins, so a
   .hidden declared mid-sheet lost to any display rule after it (.drop-zone,
   .btn …) and the element stayed on screen. [hidden] is the UA contract; the
   !important keeps a component's display from silently overriding it. */
.hidden{display:none}
[hidden]{display:none!important}
`.trim();
