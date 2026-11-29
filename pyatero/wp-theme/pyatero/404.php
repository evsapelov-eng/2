<?php
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array(
	'title' => 'Такой страницы нет',
	'lead'  => 'Возможно, она переехала. Начните с главной или посмотрите видео.',
) );
?>
<section class="band" style="padding-top:0"><div class="wrap btns">
	<a class="btn w" href="<?php echo esc_url( home_url( '/' ) ); ?>">На главную</a>
	<a class="btn" href="<?php echo esc_url( home_url( '/video/' ) ); ?>">Видео</a>
</div></section>
<?php
get_footer();
