<?php
/**
 * Тема ПЯТЕRО.
 */
defined( 'ABSPATH' ) || exit;

define( 'PYH_VER', '1.0.0' );
require get_template_directory() . '/inc/data.php';

/* ---------- Настройка темы ---------- */
add_action( 'after_setup_theme', function () {
	add_theme_support( 'title-tag' );
	add_theme_support( 'post-thumbnails' );
	add_theme_support( 'html5', array( 'search-form', 'gallery', 'caption', 'style', 'script' ) );
	add_theme_support( 'responsive-embeds' );
} );

add_action( 'wp_enqueue_scripts', function () {
	wp_enqueue_style( 'pyatero', get_template_directory_uri() . '/assets/css/pyatero.css', array(), PYH_VER );
	wp_enqueue_script( 'pyatero', get_template_directory_uri() . '/assets/js/pyatero.js', array(), PYH_VER, true );
	wp_localize_script( 'pyatero', 'PYH', array( 'ajax' => admin_url( 'admin-ajax.php' ) ) );
	// Стили блоков WordPress на чёрном фоне не нужны.
	wp_dequeue_style( 'global-styles' );
	wp_dequeue_style( 'classic-theme-styles' );
}, 20 );

add_action( 'wp_head', function () {
	echo '<link rel="preload" href="' . esc_url( get_template_directory_uri() . '/assets/fonts/montserrat-cyrillic-79ee10.woff2' ) . '" as="font" type="font/woff2" crossorigin>' . "\n";
	echo '<meta name="theme-color" content="#000000">' . "\n";
}, 1 );

/* ---------- Настройки в «Внешний вид → Настроить → ПЯТЕRО» ---------- */
function pyh_defaults() {
	return array(
		'phone'   => '+7 916 167-52-95',
		'email'   => '',
		'vk'      => 'https://vk.com/pyaterogroup',
		'youtube' => 'https://www.youtube.com/channel/UCI9aagCKgmwIY5OWeVDAq8A',
		'dzen'    => 'https://dzen.ru/pyatero',
		'telegram'=> '',
		'fact1'   => '10 лет на сцене',
		'fact2'   => '5 живых голосов',
		'fact3'   => 'Первый канал · НТВ · ТНТ',
	);
}
function pyh_opt( $key ) {
	$d = pyh_defaults();
	return get_theme_mod( 'pyh_' . $key, isset( $d[ $key ] ) ? $d[ $key ] : '' );
}

add_action( 'customize_register', function ( $wp ) {
	$wp->add_section( 'pyh', array( 'title' => 'ПЯТЕRО: контакты и тексты', 'priority' => 20 ) );
	$fields = array(
		'phone'    => 'Телефон для заказа',
		'email'    => 'Почта для заявок (если пусто — почта администратора)',
		'vk'       => 'VK',
		'youtube'  => 'YouTube',
		'dzen'     => 'Дзен',
		'telegram' => 'Telegram',
		'fact1'    => 'Факт 1 под первым экраном',
		'fact2'    => 'Факт 2',
		'fact3'    => 'Факт 3',
	);
	foreach ( $fields as $k => $label ) {
		$wp->add_setting( 'pyh_' . $k, array(
			'default'           => pyh_defaults()[ $k ],
			'sanitize_callback' => in_array( $k, array( 'vk', 'youtube', 'dzen', 'telegram' ), true ) ? 'esc_url_raw' : ( 'email' === $k ? 'sanitize_email' : 'sanitize_text_field' ),
		) );
		$wp->add_control( 'pyh_' . $k, array( 'label' => $label, 'section' => 'pyh', 'type' => 'email' === $k ? 'email' : 'text' ) );
	}
} );

/* ---------- Помощники для шаблонов ---------- */
function pyh_img( $file ) {
	return get_template_directory_uri() . '/assets/img/' . $file;
}
function pyh_tel() {
	return 'tel:' . preg_replace( '/[^\d+]/', '', pyh_opt( 'phone' ) );
}
function pyh_socials() {
	$out = array();
	foreach ( array( 'vk' => 'VK', 'youtube' => 'YT', 'telegram' => 'TG', 'dzen' => 'Дз' ) as $k => $label ) {
		if ( pyh_opt( $k ) ) {
			$out[] = array( $label, pyh_opt( $k ) );
		}
	}
	return $out;
}
function pyh_icon( $name ) {
	$p = array(
		'mic'     => '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
		'chevron' => '<path d="M5 9l7 7 7-7"/>',
		'tv'      => '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 21h8M9 2l3 4 3-4"/>',
		'stage'   => '<path d="M4 20h16M6 20V10M18 20V10M3 10h18L12 4z"/>',
		'camera'  => '<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/>',
	);
	return '<svg viewBox="0 0 24 24" aria-hidden="true">' . ( isset( $p[ $name ] ) ? $p[ $name ] : '' ) . '</svg>';
}
/** Активный пункт меню по ярлыку страницы. */
function pyh_is_current( $slug ) {
	if ( 'news' === $slug ) {
		return is_home() || is_singular( 'post' ) || is_category() || is_tag() || is_page( 'news' );
	}
	if ( 'afisha' === $slug ) {
		return is_page( 'afisha' ) || is_singular( 'tribe_events' ) || is_post_type_archive( 'tribe_events' );
	}
	return is_page( $slug );
}

/** Ссылка «Заказать»: на главной — к форме, на остальных — на страницу заказа. */
function pyh_order_url() {
	return is_front_page() ? '#order' : home_url( '/performances/' ) . '#order';
}

/* ---------- Видео Rutube: название и обложка с кэшем ---------- */
function pyh_rutube( $id ) {
	$key  = 'pyh_rt_' . $id;
	$info = get_transient( $key );
	if ( false === $info ) {
		$info = array( 'title' => '', 'thumb' => '' );
		$r    = wp_remote_get( 'https://rutube.ru/api/video/' . rawurlencode( $id ) . '/?format=json', array( 'timeout' => 4 ) );
		if ( ! is_wp_error( $r ) && 200 === wp_remote_retrieve_response_code( $r ) ) {
			$j = json_decode( wp_remote_retrieve_body( $r ), true );
			if ( is_array( $j ) ) {
				$info['title'] = isset( $j['title'] ) ? sanitize_text_field( $j['title'] ) : '';
				$info['thumb'] = isset( $j['thumbnail_url'] ) ? esc_url_raw( $j['thumbnail_url'] ) : '';
			}
			set_transient( $key, $info, WEEK_IN_SECONDS );
		} else {
			set_transient( $key, $info, 6 * HOUR_IN_SECONDS );
		}
	}
	return $info;
}
function pyh_video_card( $id, $big = false, $fallback_img = '' ) {
	$info  = pyh_rutube( $id );
	$thumb = $info['thumb'] ? $info['thumb'] : ( $fallback_img ? $fallback_img : pyh_img( 'band.jpg' ) );
	$title = $info['title'] ? $info['title'] : 'Видео ПЯТЕRО';
	$embed = 'https://rutube.ru/play/embed/' . $id . '/?autoplay=1';
	printf(
		'<figure class="vc%s"><button class="vbig" type="button" data-embed="%s" aria-label="Смотреть: %s"><img src="%s" alt="" loading="lazy"><span class="play" aria-hidden="true"></span></button>%s</figure>',
		$big ? ' vc-big' : '',
		esc_url( $embed ),
		esc_attr( $title ),
		esc_url( $thumb ),
		$big ? '' : '<figcaption>' . esc_html( $title ) . '</figcaption>'
	);
}

/* ---------- Содержимое старых страниц ---------- */
// Если конструктор WPBakery или блоки старой темы выключены, убираем их служебные метки,
// чтобы текст не показывался вперемешку с [vc_row] и подобным.
add_filter( 'the_content', function ( $c ) {
	if ( ! shortcode_exists( 'vc_row' ) ) {
		$c = preg_replace( '/\[\/?vc_[^\]]*\]/u', '', $c );
	}
	$c = preg_replace_callback( '/\[\/?(slz_[\w-]+)[^\]]*\]/u', function ( $m ) {
		return shortcode_exists( $m[1] ) ? $m[0] : '';
	}, $c );
	return $c;
}, 5 );

/* Старые профили участников (/team/имя/) жили в прежней теме — ведём на состав группы. */
add_action( 'template_redirect', function () {
	if ( is_404() ) {
		$path = trim( (string) wp_parse_url( isset( $_SERVER['REQUEST_URI'] ) ? wp_unslash( $_SERVER['REQUEST_URI'] ) : '', PHP_URL_PATH ), '/' );
		if ( preg_match( '#^team(/|$)#', $path ) ) {
			wp_safe_redirect( home_url( '/about/#team' ), 301 );
			exit;
		}
	}
} );

add_filter( 'excerpt_length', function () { return 24; } );
add_filter( 'excerpt_more', function () { return '…'; } );

/* ---------- Заявка с сайта ---------- */
add_action( 'wp_ajax_pyh_order', 'pyh_order' );
add_action( 'wp_ajax_nopriv_pyh_order', 'pyh_order' );
function pyh_order() {
	// Ловушка для ботов: скрытое поле должно быть пустым, форма заполняется не быстрее 3 секунд.
	$hp      = isset( $_POST['website'] ) ? trim( wp_unslash( $_POST['website'] ) ) : '';
	$started = isset( $_POST['t'] ) ? (int) $_POST['t'] : 0;
	if ( '' !== $hp || ( $started && ( time() - $started ) < 3 ) ) {
		wp_send_json_success();
	}
	$name  = sanitize_text_field( wp_unslash( isset( $_POST['name'] ) ? $_POST['name'] : '' ) );
	$phone = sanitize_text_field( wp_unslash( isset( $_POST['phone'] ) ? $_POST['phone'] : '' ) );
	$date  = sanitize_text_field( wp_unslash( isset( $_POST['date'] ) ? $_POST['date'] : '' ) );
	$type  = sanitize_text_field( wp_unslash( isset( $_POST['type'] ) ? $_POST['type'] : '' ) );
	$msg   = sanitize_textarea_field( wp_unslash( isset( $_POST['message'] ) ? $_POST['message'] : '' ) );
	if ( '' === $name || strlen( preg_replace( '/\D/', '', $phone ) ) < 6 ) {
		wp_send_json_error( array( 'message' => 'Укажите имя и телефон.' ), 400 );
	}
	$to   = pyh_opt( 'email' ) ? pyh_opt( 'email' ) : get_option( 'admin_email' );
	$body = "Новая заявка с сайта\n\nИмя: $name\nТелефон: $phone\nДата события: " . ( $date ? $date : '—' ) . "\nТип события: $type\n" . ( $msg ? "\nКомментарий:\n$msg\n" : '' ) . "\nСтраница: " . esc_url_raw( wp_get_referer() ) . "\n";
	$sent = wp_mail( $to, 'Заявка на выступление: ' . $name, $body );
	if ( ! $sent ) {
		wp_send_json_error( array( 'message' => 'Не получилось отправить. Позвоните нам: ' . pyh_opt( 'phone' ) ), 500 );
	}
	wp_send_json_success();
}
