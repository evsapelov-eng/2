<?php
/** Страница «Новости» (адрес /news/), если она обычная страница, а не страница записей. */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array( 'title' => 'Новости' ) );
$paged = max( 1, get_query_var( 'paged' ), get_query_var( 'page' ) );
$q     = new WP_Query( array( 'post_type' => 'post', 'posts_per_page' => 12, 'paged' => $paged, 'ignore_sticky_posts' => true ) );
get_template_part( 'template-parts/news-list', null, array( 'query' => $q ) );
get_footer();
