/**
 * Dark Mode Toggle block — editor side. Plain JavaScript (no build step).
 * The front end is rendered in PHP (FA11Y_Dark_Mode::render_block), so this only
 * shows a preview of the button and its settings.
 */
( function ( wp ) {
	'use strict';

	var el = wp.element.createElement;
	var __ = wp.i18n.__;
	var useBlockProps = wp.blockEditor.useBlockProps;
	var InspectorControls = wp.blockEditor.InspectorControls;
	var PanelBody = wp.components.PanelBody;
	var ToggleControl = wp.components.ToggleControl;
	var TextControl = wp.components.TextControl;

	function moon() {
		return el( 'svg', { className: 'fa11y-dark-toggle__moon', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false },
			el( 'path', { d: 'M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z' } )
		);
	}

	wp.blocks.registerBlockType( 'fa11y/dark-mode-toggle', {
		icon: {
			src: el( 'svg', { viewBox: '0 0 24 24', 'aria-hidden': true },
				el( 'path', { fill: 'currentColor', d: 'M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z' } )
			)
		},

		edit: function ( props ) {
			var a = props.attributes;
			var label = a.label || __( 'Dark mode', 'wpfree-accessibility-widget' );
			var blockProps = useBlockProps( {
				className: 'fa11y-dark-toggle' + ( a.showLabel ? ' has-label' : '' ),
				type: 'button',
				'aria-pressed': 'false',
				onClick: function ( e ) { e.preventDefault(); }
			} );

			return el( wp.element.Fragment, null,
				el( InspectorControls, null,
					el( PanelBody, { title: __( 'Settings', 'wpfree-accessibility-widget' ) },
						el( ToggleControl, {
							label: __( 'Show text label', 'wpfree-accessibility-widget' ),
							help: a.showLabel
								? __( 'The label is shown next to the icon.', 'wpfree-accessibility-widget' )
								: __( 'Icon only. Screen readers still announce the label.', 'wpfree-accessibility-widget' ),
							checked: !! a.showLabel,
							onChange: function ( v ) { props.setAttributes( { showLabel: v } ); }
						} ),
						el( TextControl, {
							label: __( 'Label', 'wpfree-accessibility-widget' ),
							help: __( 'Leave blank for "Dark mode".', 'wpfree-accessibility-widget' ),
							value: a.label,
							onChange: function ( v ) { props.setAttributes( { label: v } ); }
						} )
					)
				),
				el( 'button', blockProps,
					moon(),
					el( 'span', { className: a.showLabel ? 'fa11y-dark-toggle__text' : 'fa11y-dark-toggle__sr' }, label )
				)
			);
		}
	} );
} )( window.wp );
