<?php
/** Страница «Музыка» (адрес /audio/). */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array(
	'title' => 'Музыка',
	'lead'  => 'Nano a cappella, авторские песни и мировые хиты в собственных аранжировках.',
) );
?>
<section class="band" style="padding-top:0"><div class="wrap vid">
	<figure class="vc vc-big"><button class="vbig" type="button" data-embed="https://www.youtube-nocookie.com/embed/ZGWHKr__qvg?autoplay=1" aria-label="Смотреть: Fall on me"><img src="<?php echo esc_url( pyh_img( 'band.jpg' ) ); ?>" alt="" loading="lazy"><span class="play" aria-hidden="true"></span></button></figure>
	<div>
		<h2 class="d">Fall on me</h2>
		<p class="lead">Наш кавер в собственной аранжировке. Полный репертуар — в файле ниже.</p>
		<div class="btns">
			<?php $docs = pyh_docs(); ?>
			<a class="btn" href="<?php echo esc_url( $docs[0][1] ); ?>">Репертуар (PDF)</a>
		</div>
	</div>
</div></section>
<?php
get_template_part( 'template-parts/formats' );
get_template_part( 'template-parts/order' );
get_footer();
