<?php
/**
 * Plugin Name: Tacloban Clone Setup
 * Description: One-time configuration for the Tacloban.gov.ph WordPress clone: theme options, navigation, widgets and homepage slider.
 * Version: 1.0.0
 * Author: Load Testing Project
 *
 * Drop this file (and its assets folder) into wp-content/mu-plugins/.
 * It runs automatically in the admin and configures the GWT theme to match
 * the captured tacloban.gov.ph site.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'TACLOBAN_CLONE_SETUP_VERSION', '1.0.0' );

/**
 * Run the configuration once.
 */
function tacloban_clone_run_setup() {
	if ( get_option( 'tacloban_clone_configured' ) === TACLOBAN_CLONE_SETUP_VERSION ) {
		return;
	}
	if ( ! current_user_can( 'manage_options' ) ) {
		return;
	}

	tacloban_clone_set_site_options();
	tacloban_clone_set_theme_options();
	tacloban_clone_create_menus();
	tacloban_clone_create_widgets();

	update_option( 'tacloban_clone_configured', TACLOBAN_CLONE_SETUP_VERSION );
}
add_action( 'admin_init', 'tacloban_clone_run_setup', 20 );

/**
 * Create the slider posts once the GWT theme has registered its post type.
 * Kept separate from the one-time setup so activating the theme later still
 * creates the homepage slides.
 */
function tacloban_clone_maybe_create_slides() {
	if ( get_option( 'tacloban_clone_slides_created' ) === TACLOBAN_CLONE_SETUP_VERSION ) {
		return;
	}
	if ( ! post_type_exists( 'slider-image' ) ) {
		return;
	}
	if ( ! is_dir( WP_CONTENT_DIR . '/uploads/clone/hero' ) ) {
		return;
	}
	tacloban_clone_create_slides();
	update_option( 'tacloban_clone_slides_created', TACLOBAN_CLONE_SETUP_VERSION );
}
add_action( 'init', 'tacloban_clone_maybe_create_slides', 30 );

/**
 * Basic WordPress settings.
 */
function tacloban_clone_set_site_options() {
	update_option( 'blogname', 'City of Tacloban' );
	update_option( 'blogdescription', 'City Government of Tacloban' );
	update_option( 'timezone_string', 'Asia/Manila' );
	update_option( 'date_format', 'F j, Y' );
	update_option( 'time_format', 'g:i a' );
	update_option( 'start_of_week', 1 );
	update_option( 'permalink_structure', '/%postname%/' );
	update_option( 'show_on_front', 'posts' );
	update_option( 'posts_per_page', 10 );
	update_option( 'default_ping_status', 'closed' );
	update_option( 'default_comment_status', 'closed' );
	update_option( 'blog_public', 0 ); // School clone: discourage search engines.
}

/**
 * GWT theme options (Theme Options screen).
 */
function tacloban_clone_set_theme_options() {
	$upload = content_url( 'uploads/clone' );
	$options = get_option( 'govph_options' );
	if ( ! is_array( $options ) ) {
		$options = array();
	}

	$ours = array(
		'govph_logo'                           => $upload . '/tac-logo.png',
		'govph_logo_enable'                    => 0,
		'govph_logo_position'                  => 'left',
		'govph_agency_name'                    => 'City Government of Tacloban',
		'govph_agency_tagline'                 => 'Tacloban City, Philippines',
		'govph_headercolor'                    => '#021d49',
		'govph_header_font_color'              => '#ffffff',
		'govph_slidercolor'                    => '#ffffff',
		'govph_custom_anchorcolor'             => '#ffffff',
		'govph_custom_anchorcolor_hover'       => '#b3cde0',
		'govph_custom_pst'                     => 'color:#ffffff;',
		'govph_custom_footer_background_color' => 'background-color:#021d49;',
		'govph_breadcrumbs_enable'             => 1,
		'govph_breadcrumbs_show_home'          => 1,
		'govph_content_show_pub_date'          => 1,
		'govph_content_pub_date_lbl'           => 'Posted on',
		'govph_content_show_author'            => 1,
		'govph_content_pub_author_lbl'         => 'by',
		'govph_disable_search'                 => 1,
		'govph_acc_link_home'                  => home_url( '/' ),
		'govph_acc_link_main_content'          => '#main-content',
		'govph_acc_link_sitemap'               => '#gwt-standard-footer',
	);

	update_option( 'govph_options', array_merge( $options, $ours ) );
}

/**
 * Internal link helper.
 *
 * @param string $url URL or path.
 * @return string
 */
function tacloban_clone_link( $url ) {
	if ( $url && 0 === strpos( $url, '/' ) ) {
		return home_url( $url );
	}
	return $url;
}

/**
 * The navigation tree used by the live site.
 *
 * @return array
 */
function tacloban_clone_nav_tree() {
	return array(
		array( 'title' => 'Home', 'url' => '/', 'target' => '' ),
		array(
			'title'    => 'City Government',
			'url'      => '#',
			'target'   => '',
			'children' => array(
				array( 'title' => 'Departments', 'url' => '/departments/' ),
				array( 'title' => "Citizen's Charter", 'url' => '/citizens-charter/' ),
				array( 'title' => 'City Profile', 'url' => '/city-profile-2/' ),
				array( 'title' => 'Vision and Mission', 'url' => '/vision-and-mission/' ),
				array( 'title' => 'Transparency', 'url' => '/full-disclosure-policy/' ),
				array( 'title' => 'Local Government Support Fund', 'url' => '/local-government-support-fund/' ),
				array( 'title' => 'Seal', 'url' => '/tacloban-city-seal/' ),
				array( 'title' => 'Job Vacancies', 'url' => '/job-vacancies/' ),
				array( 'title' => 'GAD', 'url' => '/gad/' ),
			),
		),
		array(
			'title'    => 'Business',
			'url'      => 'https://businessportal.tacloban.gov.ph/',
			'target'   => '_blank',
			'children' => array(
				array( 'title' => 'eBOSS Tacloban', 'url' => 'https://eboss.tacloban.gov.ph/', 'target' => '_blank' ),
			),
		),
		array(
			'title'    => 'Tourism',
			'url'      => '#',
			'target'   => '',
			'children' => array(
				array( 'title' => 'Festivities and Observances', 'url' => '/festivities-and-observances/' ),
				array( 'title' => 'Where to Stay', 'url' => '/where-to-stay/' ),
				array( 'title' => 'Where To Eat', 'url' => '/where-to-dine/' ),
			),
		),
		array(
			'title'    => 'BAC',
			'url'      => '#',
			'target'   => '',
			'children' => array(
				array( 'title' => 'Notice of Award 2', 'url' => '/notice-of-award-2/' ),
				array( 'title' => 'Notice of Award 3', 'url' => '/notice-of-award3/' ),
				array( 'title' => 'Notice to Proceed', 'url' => '/notice-to-proceed/' ),
				array( 'title' => 'Annual Procurement Plan', 'url' => '/annual-procurement-plan/' ),
				array( 'title' => 'Procurement Monitoring Report', 'url' => '/procurement-monitoring-report/' ),
				array( 'title' => 'Purchase Order', 'url' => '/purchase-order/' ),
				array( 'title' => 'Approved Contracts', 'url' => '/approved-contracts/' ),
				array( 'title' => 'Minutes of Pre-Bid Conference', 'url' => '/minutes-of-pre-bid-conference/' ),
				array( 'title' => 'Supplemental / Bid Bulletin', 'url' => '/supplemental-bid-bulletin/' ),
				array( 'title' => 'Notices / Issuances', 'url' => '/notices-issuances/' ),
				array( 'title' => 'Invitation to Bid', 'url' => '/invitation-to-bid/' ),
				array( 'title' => 'Notice of Award', 'url' => '/notice-of-award/' ),
			),
		),
		array( 'title' => 'Downloadable', 'url' => '/downloadable/', 'target' => '' ),
	);
}

/**
 * Create the top-bar menu and assign it.
 */
function tacloban_clone_create_menus() {
	$menu_name = 'Topbar Left';
	$menu      = wp_get_nav_menu_object( $menu_name );

	if ( ! $menu ) {
		$menu_id = wp_create_nav_menu( $menu_name );
		if ( is_wp_error( $menu_id ) ) {
			return;
		}
		tacloban_clone_insert_items( $menu_id, tacloban_clone_nav_tree() );
	} else {
		$menu_id = $menu->term_id;
	}

	$locations              = get_theme_mod( 'nav_menu_locations', array() );
	$locations['topbar_left'] = (int) $menu_id;
	set_theme_mod( 'nav_menu_locations', $locations );
}

/**
 * Insert menu items recursively.
 *
 * @param int   $menu_id Menu id.
 * @param array $items   Items.
 * @param int   $parent  Parent item id.
 */
function tacloban_clone_insert_items( $menu_id, $items, $parent = 0 ) {
	foreach ( $items as $item ) {
		$item_id = wp_update_nav_menu_item( $menu_id, 0, array(
			'menu-item-title'     => $item['title'],
			'menu-item-url'       => tacloban_clone_link( $item['url'] ),
			'menu-item-status'    => 'publish',
			'menu-item-parent-id' => $parent,
			'menu-item-target'    => ! empty( $item['target'] ) ? $item['target'] : '',
		) );
		if ( ! is_wp_error( $item_id ) && ! empty( $item['children'] ) ) {
			tacloban_clone_insert_items( $menu_id, $item['children'], $item_id );
		}
	}
}

/**
 * Build the award carousel HTML.
 *
 * @return string
 */
function tacloban_clone_awards_html() {
	$upload = content_url( 'uploads/clone/awards' );
	$badges = array(
		'bida-solusyon.png'             => 'Bida Solusyon',
		'lupong-tagapamayapa.png'       => 'Lupong Tagapamayapa Incentive Awards',
		'healthy-pilipinas.png'         => 'Healthy Pilipinas Awards',
		'seal-good-housekeeping.png'    => 'Seal of Good Housekeeping',
		'seal-child-friendly.png'       => 'Seal of Child-Friendly Local Governance',
		'seal-good-local-governance-fund.png' => 'Seal of Good Local Governance Incentive Fund',
		'seal-good-local-governance.png' => 'Seal of Good Local Governance',
		'anti-drug-abuse-council.png'   => 'Anti-Drug Abuse Council',
		'cmci.png'                      => 'Cities and Municipalities Competitiveness Index',
	);

	$one = '';
	foreach ( $badges as $file => $title ) {
		$one .= '<img src="' . esc_url( $upload . '/' . $file ) . '" alt="' . esc_attr( $title ) . '" width="180" height="160" loading="lazy" />';
	}
	$track = $one . $one;
	return '<div class="tacloban-awards" aria-label="Awards and recognition"><div class="tacloban-awards-track">' . $track . '</div></div>';
}

/**
 * Create widgets used by the original layout.
 */
function tacloban_clone_create_widgets() {
	$upload = content_url( 'uploads/clone' );

	$text_widgets = get_option( 'widget_text', array() );
	if ( ! is_array( $text_widgets ) ) {
		$text_widgets = array();
	}
	$text_widgets['_multiwidget'] = 1;

	$text_widgets[2] = array(
		'title'  => '',
		'text'   => '<div id="pst-container"><div>Philippine Standard Time:</div><div id="pst-time"></div></div>',
		'filter' => false,
		'visual' => true,
	);
	$text_widgets[3] = array(
		'title'  => '',
		'text'   => '<a href="' . esc_url( home_url( '/category/news/' ) ) . '"><img src="' . esc_url( $upload . '/poster.png' ) . '" alt="Tacloban City updates" /></a>',
		'filter' => false,
		'visual' => true,
	);
	$text_widgets[4] = array(
		'title'  => '',
		'text'   => tacloban_clone_awards_html(),
		'filter' => false,
		'visual' => true,
	);
	$text_widgets[5] = array(
		'title'  => '',
		'text'   => '<a id="floating-icon" href="' . esc_url( $upload . '/npc-registration.pdf' ) . '" target="_blank" rel="noopener"><img src="' . esc_url( $upload . '/npc.png' ) . '" alt="NPC Registration" width="120" height="120" /></a>',
		'filter' => false,
		'visual' => true,
	);
	update_option( 'widget_text', $text_widgets );

	$sidebars = get_option( 'sidebars_widgets', array() );
	if ( ! is_array( $sidebars ) ) {
		$sidebars = array();
	}
	$sidebars['ear-content-2']  = array( 'text-2' );
	$sidebars['banner-section-1'] = array( 'text-3' );
	$sidebars['panel-top-1']    = array( 'text-4' );
	$sidebars['footer-2']       = array( 'text-5' );
	update_option( 'sidebars_widgets', $sidebars );
}

/**
 * Create the homepage slider posts from the captured hero images.
 */
function tacloban_clone_create_slides() {
	if ( ! post_type_exists( 'slider-image' ) ) {
		return;
	}

	$dir = WP_CONTENT_DIR . '/uploads/clone/hero';
	if ( ! is_dir( $dir ) ) {
		return;
	}

	$existing = get_posts( array(
		'post_type'      => 'slider-image',
		'posts_per_page' => 1,
		'fields'         => 'ids',
		'post_status'    => 'any',
	) );
	if ( $existing ) {
		return;
	}

	require_once ABSPATH . 'wp-admin/includes/image.php';

	$files = glob( $dir . '/hero-*.jpg' );
	sort( $files );
	$order = 0;

	foreach ( $files as $file ) {
		$order++;
		$attachment_id = wp_insert_attachment( array(
			'post_mime_type' => 'image/jpeg',
			'post_title'     => 'Tacloban Hero ' . $order,
			'post_content'   => '',
			'post_status'    => 'inherit',
		), $file );

		if ( is_wp_error( $attachment_id ) || ! $attachment_id ) {
			continue;
		}
		wp_update_attachment_metadata( $attachment_id, wp_generate_attachment_metadata( $attachment_id, $file ) );

		$post_id = wp_insert_post( array(
			'post_title'   => 'Tacloban City',
			'post_type'    => 'slider-image',
			'post_status'  => 'publish',
			'post_content' => '',
			'menu_order'   => $order,
		) );
		if ( $post_id && ! is_wp_error( $post_id ) ) {
			set_post_thumbnail( $post_id, $attachment_id );
			update_post_meta( $post_id, '_slider_link', '/' );
		}
	}
}

/**
 * Attach featured images to imported posts (runs after the WXR import).
 */
function tacloban_clone_attach_featured_images() {
	if ( get_transient( 'tacloban_clone_thumbs_lock' ) ) {
		return;
	}
	set_transient( 'tacloban_clone_thumbs_lock', 1, 120 );

	$map_file = __DIR__ . '/tacloban-clone/featured-images.json';
	if ( ! file_exists( $map_file ) ) {
		return;
	}
	$map = json_decode( file_get_contents( $map_file ), true ); // phpcs:ignore WordPress.WP.AlternativeFunctions
	if ( ! is_array( $map ) ) {
		return;
	}

	require_once ABSPATH . 'wp-admin/includes/image.php';

	foreach ( $map as $slug => $rel ) {
		$post = get_page_by_path( $slug, OBJECT, array( 'post', 'page' ) );
		if ( ! $post || has_post_thumbnail( $post->ID ) ) {
			continue;
		}
		$path = WP_CONTENT_DIR . str_replace( '/wp-content', '', $rel );
		if ( ! file_exists( $path ) ) {
			continue;
		}
		$attachment_id = wp_insert_attachment( array(
			'post_mime_type' => wp_check_filetype( $path )['type'] ?: 'image/jpeg',
			'post_title'     => $post->post_title,
			'post_content'   => '',
			'post_status'    => 'inherit',
		), $path );

		if ( is_wp_error( $attachment_id ) || ! $attachment_id ) {
			continue;
		}
		wp_update_attachment_metadata( $attachment_id, wp_generate_attachment_metadata( $attachment_id, $path ) );
		set_post_thumbnail( $post->ID, $attachment_id );
	}
}
add_action( 'admin_init', 'tacloban_clone_attach_featured_images', 30 );

/**
 * Load the captured site CSS.
 */
function tacloban_clone_print_css() {
	$file = __DIR__ . '/tacloban-clone/assets/site-custom.css';
	if ( file_exists( $file ) ) {
		echo "\n<style id=\"tacloban-clone-css\">\n" . file_get_contents( $file ) . "\n</style>\n"; // phpcs:ignore WordPress.WP.AlternativeFunctions
	}
}
add_action( 'wp_head', 'tacloban_clone_print_css', 99 );

/**
 * Make the awards carousel markup responsive even if the theme CSS changes.
 */
function tacloban_clone_inline_fallback_css() {
	echo '<style id="tacloban-clone-fallback">.tacloban-awards{overflow:hidden;width:100%;padding:10px 0}.tacloban-awards-track{display:flex;gap:24px;width:max-content;animation:tacloban-marquee 30s linear infinite}.tacloban-awards-track img{height:120px;width:auto;flex:0 0 auto}.tacloban-awards:hover .tacloban-awards-track{animation-play-state:paused}@keyframes tacloban-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}</style>';
}
add_action( 'wp_head', 'tacloban_clone_inline_fallback_css', 100 );

