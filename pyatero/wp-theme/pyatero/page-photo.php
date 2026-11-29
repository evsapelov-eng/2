<?php
/** Страница «Фото» (адрес /photo/). */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array( 'title' => 'Фото' ) );
?>
<section class="band" style="padding-top:0"><div class="wrap">
	<div class="gallery" id="gallery">
		<?php foreach ( pyh_gallery() as $i => $g ) : ?>
			<a href="<?php echo esc_url( $g['full'] ); ?>" data-i="<?php echo (int) $i; ?>"><img src="<?php echo esc_url( $g['thumb'] ); ?>" alt="Группа ПЯТЕRО, фото <?php echo (int) $i + 1; ?>" loading="lazy"></a>
		<?php endforeach; ?>
	</div>
</div></section>
<div class="lb" id="lb" hidden>
	<button class="lb-x" type="button" aria-label="Закрыть">×</button>
	<button class="lb-prev" type="button" aria-label="Предыдущее фото">‹</button>
	<img alt="">
	<button class="lb-next" type="button" aria-label="Следующее фото">›</button>
</div>
<?php
get_footer();
