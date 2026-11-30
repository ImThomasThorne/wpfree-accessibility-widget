/*!
 * Free Accessibility — dark mode early bootstrap.
 * Inlined in <head> so a visitor who turned dark mode on doesn't see the light
 * page flash first. Marks <html> as dark; the page stays covered in black (see
 * fa11y-dark.css) until fa11y-dark.js has swapped the colours.
 */
(function (w, d) {
	'use strict';
	try {
		if (w.localStorage.getItem('fa11y-dark') !== '1') return;
		var html = d.documentElement;
		var dark = (w.fa11yDarkConfig || {}).dark;
		html.setAttribute('data-fa11y-dark', '');
		if (/^#[0-9a-f]{6}$/i.test(dark || '')) html.style.setProperty('--fa11y-dark-cover', dark);
		// Safety net: uncover after 3s even if the dark mode script never runs.
		setTimeout(function () { html.setAttribute('data-fa11y-dark-ready', ''); }, 3000);
	} catch (e) { /* storage blocked: start in light mode */ }
})(window, document);
