/*!
 * Free Accessibility — dark mode toggle.
 * Runs the dark mode colour swap and wires up every dark mode toggle button on
 * the page (the "Dark Mode Toggle" block, or the [fa11y_dark_toggle] shortcode).
 * The visitor's choice is remembered in localStorage; fa11y-dark-early.js (inlined
 * in <head>) applies it before first paint.
 *
 * Public API: window.fa11yDark.isOn() / .set(true|false) / .toggle()
 */
(function () {
	'use strict';

	var KEY = 'fa11y-dark';
	var html = document.documentElement;
	if (!document.body) return;

	var HEX = /^#[0-9a-f]{6}$/i;
	var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, BR: 1, HR: 1, IMG: 1, VIDEO: 1, AUDIO: 1, CANVAS: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, SOURCE: 1, TRACK: 1, PICTURE: 1, LINK: 1, META: 1 };
	function inUI(node) {
		// The accessibility widget, its overlays and the WordPress admin bar are never altered.
		return !!(node && node.nodeType === 1 && node.closest('.fa11y-ui, #wpadminbar'));
	}

	/* ------------------------------------------------------------------ *
	 * Dark mode — swaps ONLY neutral colours (white, greys, black, plus colours
	 * close to the site's configured light/dark colours).
	 * Brand colours (anything with noticeable hue) and images are untouched.
	 *  - Neutral backgrounds are swapped (light colour -> dark colour, greys in proportion).
	 *    Translucent overlays that dim a photo (e.g. a Cover block's overlay) are kept.
	 *  - Text, borders, shadows and SVG fills are only touched where the background
	 *    behind them changed. On an untouched brand-coloured background (a green footer,
	 *    a pink button) they keep the site's own colours. Where the background did change,
	 *    a neutral colour is swapped if that reads better against the new background.
	 * Values are written as inline CSS variables (--fa11y-dm-*) plus a data-fa11y-dm
	 * attribute; fa11y-features.css applies them with !important, so they beat theme
	 * rules such as WordPress's `.has-base-background-color { ... !important }`.
	 * Features that must win over dark mode (e.g. Highlight Links) use more specific selectors.
	 * ------------------------------------------------------------------ */
	var NEUTRAL_CHROMA = 30; // max(r,g,b) - min(r,g,b) at or below this counts as neutral (0-255)
	var CANVAS_WHITE = { r: 255, g: 255, b: 255, a: 1 };
	var BLACK = { r: 0, g: 0, b: 0, a: 1 };
	var DM_BORDERS = ['border-top', 'border-right', 'border-bottom', 'border-left'];
	// CSS property -> short name used for the --fa11y-dm-* variable and the data-fa11y-dm token.
	var DM_PROPS = {
		'background-color': 'bg', 'color': 'color', 'fill': 'fill', 'stroke': 'stroke', 'box-shadow': 'shadow',
		'border-top-color': 'bt', 'border-right-color': 'br', 'border-bottom-color': 'bb', 'border-left-color': 'bl',
		'filter': 'invert'
	};
	// Form fields whose colours dark mode swaps (buttons and tick boxes are left to the site's styling).
	var DM_FIELD_SKIP = { checkbox: 1, radio: 1, range: 1, color: 1, image: 1, hidden: 1, submit: 1, button: 1, reset: 1 };
	function isField(n) {
		return n.tagName === 'SELECT' || n.tagName === 'TEXTAREA' ||
			(n.tagName === 'INPUT' && !DM_FIELD_SKIP[(n.getAttribute('type') || 'text').toLowerCase()]);
	}

	var colourCache = {};
	var colourCtx = null;
	function parseRGB(s) {
		s = String(s || '').trim();
		var m = /^rgba?\(([^)]+)\)$/.exec(s);
		if (m) {
			var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
			if (p.length >= 3 && !p.some(isNaN)) return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
		}
		// Other formats browsers may report (oklch(), color(srgb ...), color-mix() results):
		// let a 1px canvas convert them to sRGB.
		if (!s || s === 'none' || s === 'currentcolor') return null;
		if (s in colourCache) return colourCache[s];
		var out = null;
		try {
			if (!colourCtx) colourCtx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
			colourCtx.clearRect(0, 0, 1, 1);
			colourCtx.fillStyle = 'rgba(1, 2, 3, 0.004)';
			colourCtx.fillStyle = s; // ignored if the browser can't parse it
			if (colourCtx.fillStyle !== 'rgba(1, 2, 3, 0.004)') {
				colourCtx.fillRect(0, 0, 1, 1);
				var d = colourCtx.getImageData(0, 0, 1, 1).data;
				out = { r: d[0], g: d[1], b: d[2], a: Math.round(d[3] / 255 * 100) / 100 };
			}
		} catch (e) { /* no canvas: leave the colour alone */ }
		colourCache[s] = out;
		return out;
	}
	function isNeutral(c) { return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= NEUTRAL_CHROMA; }
	function invertRGB(c) { return { r: 255 - c.r, g: 255 - c.g, b: 255 - c.b, a: c.a }; }
	function rgbCss(c) {
		var r = Math.round(c.r), g = Math.round(c.g), b = Math.round(c.b);
		return c.a < 1 ? 'rgba(' + r + ', ' + g + ', ' + b + ', ' + c.a + ')' : 'rgb(' + r + ', ' + g + ', ' + b + ')';
	}
	function over(fg, bg) { // composite fg (may be translucent) over an opaque bg
		var a = fg.a;
		return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a), a: 1 };
	}
	function relLum(c) {
		var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
		return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
	}
	function ratioRGB(a, b) {
		var l1 = relLum(a), l2 = relLum(b);
		return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
	}
	function hexRGB(h) {
		return HEX.test(h || '') ? { r: parseInt(h.substr(1, 2), 16), g: parseInt(h.substr(3, 2), 16), b: parseInt(h.substr(5, 2), 16), a: 1 } : null;
	}

	/*
	 * The site's own light and dark colours (plugin settings "Dark mode colours",
	 * or `window.fa11yDarkConfig = { light, dark }` in the standalone version). Blank = white / black.
	 * Dark mode swaps them exactly, maps shades in between proportionally, and also
	 * treats colours close to either one as swappable — so an off-white or a
	 * slightly tinted dark (e.g. a navy-black) is swapped rather than kept as a "brand" colour.
	 */
	var DM_CFG = window.fa11yDarkConfig || {};
	var DM_LIGHT = hexRGB(DM_CFG.light) || { r: 255, g: 255, b: 255, a: 1 };
	var DM_DARK = hexRGB(DM_CFG.dark) || { r: 0, g: 0, b: 0, a: 1 };
	var DM_NEAR = 40; // colour distance counted as "close to" one of the site's colours

	function avg(c) { return (c.r + c.g + c.b) / 3; }
	function dist(a, b) { return Math.sqrt(Math.pow(a.r - b.r, 2) + Math.pow(a.g - b.g, 2) + Math.pow(a.b - b.b, 2)); }
	function swappable(c) { return isNeutral(c) || dist(c, DM_LIGHT) <= DM_NEAR || dist(c, DM_DARK) <= DM_NEAR; }

	/** Light colour -> dark colour, dark -> light, shades in between proportionally. Keeps alpha. */
	function swapRGB(c) {
		var span = avg(DM_LIGHT) - avg(DM_DARK);
		if (Math.abs(span) < 16) return invertRGB(c); // the two colours are too similar to map between
		var t = Math.max(0, Math.min(1, (avg(c) - avg(DM_DARK)) / span)); // 1 = as light as the light colour
		return {
			r: DM_LIGHT.r + (DM_DARK.r - DM_LIGHT.r) * t,
			g: DM_LIGHT.g + (DM_DARK.g - DM_LIGHT.g) * t,
			b: DM_LIGHT.b + (DM_DARK.b - DM_LIGHT.b) * t,
			a: c.a
		};
	}

	/** For a swappable foreground: the swapped colour if it reads better on bg, else null (keep). */
	function bestNeutral(fg, bg) {
		if (!bg || !swappable(fg) || fg.a === 0) return null;
		var sw = swapRGB(fg);
		return ratioRGB(over(sw, bg), bg) > ratioRGB(over(fg, bg), bg) + 0.01 ? sw : null;
	}

	/** Does this element show a photo/video behind its content (e.g. a WordPress Cover block)? */
	function hasMediaBackground(n) {
		for (var c = n.firstElementChild; c; c = c.nextElementSibling) {
			if ((c.tagName === 'IMG' || c.tagName === 'VIDEO' || c.tagName === 'PICTURE') && getComputedStyle(c).position === 'absolute') return true;
		}
		return false;
	}
	function sameRGB(a, b) { return !!a && !!b && dist(a, b) < 1.5; }

	/** Swap the neutral colours in a computed box-shadow (solid ones only; soft drop shadows are kept). */
	function swapShadow(value) {
		var changed = false;
		var out = value.replace(/rgba?\([^)]*\)/g, function (s) {
			var c = parseRGB(s);
			if (!c || c.a < 0.5 || !swappable(c)) return s;
			changed = true;
			return rgbCss(swapRGB(c));
		});
		return changed ? out : null;
	}

	/** Starts the colour swap. Returns { run: re-run for new content, stop: undo everything }. */
	function startDarkMode() {
		var html = document.documentElement;
		// element -> { bg: opaque background behind its content after the swap, orig: the same before it (null = unknown/image) }
		var info = new WeakMap();
		var touched = new Set(); // elements given --fa11y-dm-* variables

		var write = function (node, prop, value) {
			var key = DM_PROPS[prop];
			node.style.setProperty('--fa11y-dm-' + key, value);
			var tokens = (node.getAttribute('data-fa11y-dm') || '').split(' ').filter(Boolean);
			if (tokens.indexOf(key) === -1) node.setAttribute('data-fa11y-dm', tokens.concat(key).join(' '));
			touched.add(node);
		};
		var parentInfo = function (node) {
			for (var p = node.parentElement; p; p = p.parentElement) {
				if (info.has(p)) return info.get(p);
			}
			return { bg: CANVAS_WHITE, orig: CANVAS_WHITE };
		};

		var run = function () {
			var all = [html, document.body].concat(Array.prototype.slice.call(document.body.getElementsByTagName('*')));
			var jobs = [];

			// Pass 1: read every original value before changing anything.
			for (var i = 0; i < all.length; i++) {
				var n = all[i];
				if (info.has(n) || SKIP_TAGS[n.tagName]) continue;
				if (n !== html && n !== document.body && inUI(n)) continue;
				var cs = getComputedStyle(n);
				var job = {
					el: n,
					bg: cs.backgroundColor,
					bgImage: cs.backgroundImage !== 'none' || hasMediaBackground(n),
					overlay: (cs.position === 'absolute' || cs.position === 'fixed') && parseFloat(cs.opacity) < 1,
					field: isField(n),
					color: cs.color,
					svg: n.namespaceURI === 'http://www.w3.org/2000/svg',
					fill: cs.fill,
					stroke: cs.stroke,
					shadow: cs.boxShadow,
					borders: []
				};
				for (var b = 0; b < DM_BORDERS.length; b++) {
					var side = DM_BORDERS[b];
					if (cs.getPropertyValue(side + '-style') !== 'none' && parseFloat(cs.getPropertyValue(side + '-width')) > 0) {
						job.borders.push([side + '-color', cs.getPropertyValue(side + '-color')]);
					}
				}
				jobs.push(job);
			}

			// Pass 2: decide and write, parents before children (document order).
			jobs.forEach(function (j) {
				var node = j.el;
				var up = node === html ? { bg: CANVAS_WHITE, orig: CANVAS_WHITE } : parentInfo(node);
				var eff = up.bg, orig = up.orig;
				var bg = parseRGB(j.bg);

				// A light/grey form field with its arrow or icon drawn as a background image
				// (common for dropdowns and search boxes): CSS can't recolour that image, so
				// invert the whole field instead. Background, border, text and arrow flip
				// together and hues are kept. Its options/contents are left alone.
				if (j.field && j.bgImage && bg && bg.a >= 0.5 && swappable(bg) && !j.overlay) {
					write(node, 'filter', 'invert(1) hue-rotate(180deg)');
					info.set(node, { bg: null, orig: null });
					return;
				}

				if (bg && bg.a > 0) {
					var origBg = bg;
					// A translucent layer dimming a photo keeps its colour, or the photo would wash out.
					if (swappable(bg) && !j.overlay) {
						bg = swapRGB(bg);
						write(node, 'background-color', rgbCss(bg));
					}
					eff = eff ? over(bg, eff) : (bg.a >= 0.95 ? over(bg, BLACK) : null);
					orig = orig ? over(origBg, orig) : (origBg.a >= 0.95 ? over(origBg, BLACK) : null);
				} else if (node === html) {
					// Transparent root = white browser canvas; give it the dark colour.
					eff = swapRGB(CANVAS_WHITE);
					write(node, 'background-color', rgbCss(eff));
				}
				// Content over a background image or photo: we can't know what's behind it, so leave its text alone.
				if (j.bgImage) eff = orig = null;
				if (node === html) node.style.setProperty('color-scheme', 'dark');
				info.set(node, { bg: eff, orig: orig });

				// Only recolour content whose background actually changed. On an untouched
				// brand-coloured background the site's own text colours are kept.
				if (!eff || sameRGB(eff, orig)) return;

				var fg = parseRGB(j.color);
				var newFg = fg && bestNeutral(fg, eff);
				if (newFg) write(node, 'color', rgbCss(newFg));

				// A border the same colour as the text (currentColor, or set explicitly to the
				// same value, e.g. Contact Form 7 fields styled `border: 1px solid <contrast>`)
				// gets whatever the text got. Computed styles can't tell the two apart, so set
				// it explicitly; otherwise an explicit black border stays black on a now-black field.
				j.borders.forEach(function (pair) {
					if (pair[1] === j.color) {
						if (newFg) write(node, pair[0], rgbCss(newFg));
						return;
					}
					var c = parseRGB(pair[1]);
					if (c && swappable(c)) write(node, pair[0], rgbCss(swapRGB(c)));
				});

				// Solid box-shadows are often used as borders (e.g. on form fields).
				if (j.shadow && j.shadow !== 'none') {
					var sh = swapShadow(j.shadow);
					if (sh) write(node, 'box-shadow', sh);
				}

				if (j.svg) {
					['fill', 'stroke'].forEach(function (prop) {
						if (j[prop] === j.color) return; // currentColor
						var c = parseRGB(j[prop]);
						var nc = c && bestNeutral(c, eff);
						if (nc) write(node, prop, rgbCss(nc));
					});
				}
			});
			html.setAttribute('data-fa11y-dark-ready', '');
		};

		run();
		return { run: run, stop: function () {
			touched.forEach(function (node) {
				Object.keys(DM_PROPS).forEach(function (prop) { node.style.removeProperty('--fa11y-dm-' + DM_PROPS[prop]); });
				node.removeAttribute('data-fa11y-dm');
				if (node.getAttribute('style') === '') node.removeAttribute('style');
			});
			touched.clear();
			html.style.removeProperty('color-scheme');
			if (html.getAttribute('style') === '') html.removeAttribute('style');
			html.removeAttribute('data-fa11y-dark-ready');
		} };
	}


	/* ------------------------------------------------------------------ *
	 * Toggle buttons + remembered choice
	 * ------------------------------------------------------------------ */
	var engine = null; // { run, stop } while dark mode is on

	function isOn() { return !!engine; }

	function syncButtons() {
		var on = String(isOn());
		document.querySelectorAll('[data-fa11y-dark-toggle]').forEach(function (b) {
			if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on);
		});
	}

	function apply(on) {
		if (on && !engine) {
			engine = startDarkMode();
			html.setAttribute('data-fa11y-dark', '');
		} else if (!on && engine) {
			engine.stop();
			engine = null;
			html.removeAttribute('data-fa11y-dark');
		}
		syncButtons();
	}

	function save(on) {
		try { window.localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* storage blocked: lasts for this page only */ }
	}

	function set(on) {
		apply(!!on);
		save(!!on);
	}

	function saved() {
		try { return window.localStorage.getItem(KEY) === '1'; } catch (e) { return false; }
	}

	document.addEventListener('click', function (e) {
		var btn = e.target.closest && e.target.closest('[data-fa11y-dark-toggle]');
		if (!btn) return;
		e.preventDefault();
		set(!isOn());
	});

	// Keep other open tabs of the site in step.
	window.addEventListener('storage', function (e) {
		if (e.key === KEY) apply(e.newValue === '1');
	});

	// Recolour content added after load (sliders, AJAX, infinite scroll...) and
	// sync toggle buttons that appear later (e.g. a mobile menu built by script).
	if (window.MutationObserver) {
		var timer = null;
		new MutationObserver(function (muts) {
			var relevant = muts.some(function (m) {
				for (var i = 0; i < m.addedNodes.length; i++) {
					if (m.addedNodes[i].nodeType === 1 && !inUI(m.addedNodes[i])) return true;
				}
				return false;
			});
			if (!relevant) return;
			clearTimeout(timer);
			timer = setTimeout(function () {
				if (engine) engine.run();
				syncButtons();
			}, 300);
		}).observe(document.body, { childList: true, subtree: true });
	}

	apply(saved());

	window.fa11yDark = {
		isOn: isOn,
		set: set,
		toggle: function () { set(!isOn()); }
	};
})();
