<?php
/**
 * Dark mode toggle: the "Dark Mode Toggle" block, the [fa11y_dark_toggle]
 * shortcode, and the front-end files that do the colour swap.
 *
 * Independent of the accessibility widget: it works whether or not the widget
 * is switched on. The files load on every page (not just pages with a toggle) so
 * a visitor who turned dark mode on stays in dark mode as they browse.
 *
 * @package FreeAccessibility
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

class FA11Y_Dark_Mode {

	public static function init() {
		add_action( 'init', array( __CLASS__, 'register' ) );
		add_action( 'wp_head', array( __CLASS__, 'print_head' ), 1 );
		add_action( 'wp_enqueue_scripts', array( __CLASS__, 'enqueue' ) );
	}

	/**
	 * Whether dark mode is switched on in the plugin settings.
	 */
	public static function enabled() {
		$settings = FA11Y_Settings::get();
		/**
		 * Filter whether the dark mode toggle is available on the front end.
		 *
		 * @param bool $enabled Whether dark mode is enabled.
		 */
		return (bool) apply_filters( 'fa11y_dark_mode_enabled', ! empty( $settings['dark_enabled'] ) );
	}

	private static function should_load() {
		return self::enabled() && ! is_admin() && ! wp_doing_ajax() && ! is_feed();
	}

	public static function register() {
		wp_register_style( 'fa11y-dark', FA11Y_URL . 'assets/css/fa11y-dark.css', array(), FA11Y_VERSION );
		wp_register_script(
			'fa11y-dark',
			FA11Y_URL . 'assets/js/fa11y-dark.js',
			array(),
			FA11Y_VERSION,
			array(
				'in_footer' => true,
				'strategy'  => 'defer',
			)
		);

		register_block_type(
			FA11Y_DIR . 'blocks/dark-mode-toggle',
			array( 'render_callback' => array( __CLASS__, 'render_block' ) )
		);

		add_shortcode( 'fa11y_dark_toggle', array( __CLASS__, 'shortcode' ) );
	}

	/**
	 * The site's light/dark colours, plus the early bootstrap, inlined in <head>
	 * so a visitor's saved choice applies before first paint (no white flash).
	 */
	public static function print_head() {
		if ( ! self::should_load() ) {
			return;
		}
		$s     = FA11Y_Settings::get();
		$early = FA11Y_DIR . 'assets/js/fa11y-dark-early.js';
		$js    = 'window.fa11yDarkConfig=' . wp_json_encode(
			array(
				// Swapped with each other (blank = pure white / pure black).
				'light' => $s['dark_light'],
				'dark'  => $s['dark_dark'],
			)
		) . ";\n";
		if ( is_readable( $early ) ) {
			$js .= file_get_contents( $early ); // phpcs:ignore WordPress.WP.AlternativeFunctions.file_get_contents_file_get_contents -- local plugin file.
		}
		wp_print_inline_script_tag( $js, array( 'id' => 'fa11y-dark-early' ) );
	}

	public static function enqueue() {
		if ( ! self::should_load() ) {
			return;
		}
		wp_enqueue_style( 'fa11y-dark' );
		wp_enqueue_script( 'fa11y-dark' );
	}

	/**
	 * Block render callback.
	 *
	 * @param array $attributes Block attributes.
	 * @return string
	 */
	public static function render_block( $attributes ) {
		if ( ! self::enabled() ) {
			return '';
		}
		$show_label = ! empty( $attributes['showLabel'] );
		$wrapper    = get_block_wrapper_attributes(
			array( 'class' => 'fa11y-dark-toggle' . ( $show_label ? ' has-label' : '' ) )
		);
		return self::button( isset( $attributes['label'] ) ? $attributes['label'] : '', $show_label, $wrapper );
	}

	/**
	 * [fa11y_dark_toggle] — for page builders without block support.
	 * Optional attributes: label="Night mode" show_label="yes" class="my-class".
	 *
	 * @param array|string $atts Shortcode attributes.
	 * @return string
	 */
	public static function shortcode( $atts ) {
		if ( ! self::enabled() ) {
			return '';
		}
		$atts       = shortcode_atts(
			array(
				'label'      => '',
				'show_label' => 'no',
				'class'      => '',
			),
			$atts,
			'fa11y_dark_toggle'
		);
		$show_label = in_array( strtolower( (string) $atts['show_label'] ), array( '1', 'yes', 'true', 'on' ), true );
		$classes    = array( 'fa11y-dark-toggle' );
		if ( $show_label ) {
			$classes[] = 'has-label';
		}
		foreach ( preg_split( '/\s+/', (string) $atts['class'], -1, PREG_SPLIT_NO_EMPTY ) as $c ) {
			$classes[] = sanitize_html_class( $c );
		}
		// Shortcodes can be used on pages before the style is enqueued (e.g. widgets);
		// make sure it is there.
		wp_enqueue_style( 'fa11y-dark' );
		return self::button( $atts['label'], $show_label, 'class="' . esc_attr( implode( ' ', array_filter( $classes ) ) ) . '"' );
	}

	/**
	 * The toggle button. aria-pressed is corrected by fa11y-dark.js on load; the
	 * icon is chosen by CSS from the <html> attribute, so it is right from first paint.
	 *
	 * @param string $label      Accessible name (blank = "Dark mode").
	 * @param bool   $show_label Show the label next to the icon (otherwise screen readers only).
	 * @param string $attrs      Escaped HTML attributes for the button (class, style...).
	 * @return string
	 */
	private static function button( $label, $show_label, $attrs ) {
		$label = trim( (string) $label );
		if ( '' === $label ) {
			$label = __( 'Dark mode', 'wpfree-accessibility-widget' );
		}
		$icon = '<svg class="fa11y-dark-toggle__%s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">%s</svg>';
		$moon = sprintf( $icon, 'moon', '<path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z"/>' );
		$sun  = sprintf( $icon, 'sun', '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>' );

		return sprintf(
			'<button type="button" %1$s data-fa11y-dark-toggle aria-pressed="false">%2$s%3$s<span class="%4$s">%5$s</span></button>',
			$attrs, // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped by get_block_wrapper_attributes() / esc_attr() above.
			$moon,
			$sun,
			$show_label ? 'fa11y-dark-toggle__text' : 'fa11y-dark-toggle__sr',
			esc_html( $label )
		);
	}
}
