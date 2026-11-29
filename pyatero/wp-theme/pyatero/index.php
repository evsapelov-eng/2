<?php
/** Новости, рубрики, поиск и всё, для чего нет отдельного шаблона. */
defined( 'ABSPATH' ) || exit;
get_header();
if ( is_search() ) {
	$title = 'Поиск: ' . get_search_query();
} elseif ( is_archive() ) {
	$title = wp_strip_all_tags( get_the_archive_title() );
} else {
	$title = 'Новости';
}
get_template_part( 'template-parts/page-head', null, array( 'title' => $title ) );
get_template_part( 'template-parts/news-list' );
get_footer();
