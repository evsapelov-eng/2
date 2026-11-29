<?php
/** Обычная страница: заголовок и содержимое из редактора. */
defined( 'ABSPATH' ) || exit;
get_header();
while ( have_posts() ) :
	the_post();
	get_template_part( 'template-parts/page-head' );
	?>
	<section class="band"><div class="wrap prose">
		<?php the_content(); ?>
	</div></section>
	<?php
endwhile;
get_footer();
