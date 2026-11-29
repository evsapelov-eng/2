<?php
/** Страница «Видео» (адрес /video/). */
defined( 'ABSPATH' ) || exit;
get_header();
$videos = pyh_videos();
get_template_part( 'template-parts/page-head', null, array(
	'title' => 'Видео',
	'lead'  => 'Концерты, эфиры и живые выступления. Нажмите на ролик — он запустится прямо здесь.',
) );
?>
<section class="band" style="padding-top:0"><div class="wrap">
	<?php pyh_video_card( $videos[0], true, pyh_img( 'band.jpg' ) ); ?>
	<div class="vgrid">
		<?php foreach ( array_slice( $videos, 1 ) as $id ) { pyh_video_card( $id ); } ?>
	</div>
	<?php if ( pyh_opt( 'youtube' ) ) : ?><p class="more-wrap"><a class="btn" href="<?php echo esc_url( pyh_opt( 'youtube' ) ); ?>">Канал на YouTube</a></p><?php endif; ?>
</div></section>
<?php
get_template_part( 'template-parts/order' );
get_footer();
