<?php
/**
 * Dependencies of the Dark Mode Toggle block's editor script (index.js is plain
 * JavaScript, no build step).
 *
 * @package FreeAccessibility
 */

return array(
	'dependencies' => array( 'wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n' ),
	'version'      => defined( 'FA11Y_VERSION' ) ? FA11Y_VERSION : false,
);
