<?php
/**
 * Постоянные данные сайта: состав, видео, фото, документы.
 * Править можно прямо здесь — это обычные списки.
 */
defined( 'ABSPATH' ) || exit;

function pyh_team() {
	return array(
		array( 'slug' => 'ivanov',   'name' => 'Антон Иванов',     'voice' => 'Тенор, конферанс' ),
		array( 'slug' => 'kiselev',  'name' => 'Павел Киселёв',    'voice' => 'Баритон' ),
		array( 'slug' => 'borudkin', 'name' => 'Даниил Борудкин',  'voice' => 'Эстрадный вокал' ),
		array( 'slug' => 'garanin',  'name' => 'Евгений Гаранин',  'voice' => 'Бас' ),
		array( 'slug' => 'sapelov',  'name' => 'Евгений Сапелов',  'voice' => 'Тенор, битбокс' ),
	);
}

/** Видео с Rutube (идентификаторы из адреса ролика). Первое — главное на сайте. */
function pyh_videos() {
	return array(
		'd94c1ae7ad18db5f71ca12ce30a82664',
		'72c01c7bb1d9095e1dd503b7315ea56a',
		'f80fc711831b2b509c5aee6be0db9d8c',
		'029540be303ce45b3a2fbfcbe1c69611',
		'99e1b6a30e6ce0414af9daba196136fb',
		'746d656875ccbcd0feb3f0a2db5fb467',
		'31b0aa40bb8dbe1e596ebfabc76f7e35',
		'5391195161840249b34bb981e59aa86c',
		'e8febbdbd1d7acdda6d421446a08debb',
		'b9fc92dc63a36020e23078c59e9930fa',
		'917dbc41c895d9b2c18b2f48f4762057',
		'6a5091303a3db4df843a80b6bdeef285',
		'7e1cf084afccb8d6923fa2eb67d4ec90',
	);
}

/** Фото галереи — файлы, которые уже лежат в медиатеке сайта. */
function pyh_gallery() {
	$files = array(
		'2017/11/studiya-holl-sajt.jpg',
		'2017/11/sajt-1.jpg',
		'2017/11/sajt-3.jpg',
		'2017/11/sajt-5.jpg',
		'2017/11/sajt-7.jpg',
		'2017/11/sajt-2.jpg',
		'2017/11/IMG_0668-2-scaled.jpeg',
		'2017/11/IMG_1025-2.jpg',
		'2023/01/IMG_3054.png',
		'2022/12/a-v3NbVJIYiItvAdgYniUDYgOPcEzbc4u1pavzv3l5mW27CCpNoZuiuOVNYQkpCVdFsF2UWTHYMx1vSu27dFr0lH.jpg',
	);
	$up  = wp_get_upload_dir();
	$out = array();
	foreach ( $files as $f ) {
		$thumb = preg_replace( '/(\.\w+)$/', '-800x600$1', $f );
		$out[] = array(
			'full'  => $up['baseurl'] . '/' . $f,
			'thumb' => file_exists( $up['basedir'] . '/' . $thumb ) ? $up['baseurl'] . '/' . $thumb : $up['baseurl'] . '/' . $f,
		);
	}
	return apply_filters( 'pyh_gallery', $out );
}

function pyh_docs() {
	$up = wp_get_upload_dir()['baseurl'];
	return array(
		array( 'Репертуар', $up . '/2025/04/REPERTUAR-2025.pdf' ),
		array( 'Технический райдер', $up . '/2025/04/TEHNICHESKIJ_RAJDER_GRUPPA_PYATEROminusa_2021-2.pdf' ),
		array( 'Бытовой райдер', $up . '/2025/07/Bytovoj-rajder-2025.pdf' ),
	);
}

/** Пункты меню: ярлык => адрес страницы. */
function pyh_menu() {
	return array(
		array( 'Группа', home_url( '/about/' ), 'about' ),
		array( 'Видео', home_url( '/video/' ), 'video' ),
		array( 'Музыка', home_url( '/audio/' ), 'audio' ),
		array( 'Афиша', home_url( '/afisha/' ), 'afisha' ),
		array( 'Новости', home_url( '/news/' ), 'news' ),
		array( 'Фото', home_url( '/photo/' ), 'photo' ),
		array( 'Контакты', home_url( '/contacts/' ), 'contacts' ),
	);
}
