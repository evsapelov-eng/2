<?php
/** Страница «Заказать выступление» (адрес /performances/). */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array(
	'title' => 'Заказать выступление',
	'lead'  => 'Корпоратив, свадьба, день рождения, городской праздник. Заполните заявку или позвоните — подберём программу под ваш формат.',
	'img'   => pyh_img( 'hero.jpg' ),
) );
get_template_part( 'template-parts/formats' );
get_template_part( 'template-parts/order', null, array( 'title' => 'Заявка на выступление' ) );
get_footer();
