<?php defined( 'ABSPATH' ) || exit; ?>
<section class="band" id="team"><div class="wrap">
	<h2 class="d">Пятеро</h2>
	<div class="team">
		<?php foreach ( pyh_team() as $m ) : ?>
			<div class="m">
				<img src="<?php echo esc_url( pyh_img( 'm-' . $m['slug'] . '.jpg' ) ); ?>" alt="<?php echo esc_attr( $m['name'] ); ?>" loading="lazy" width="600" height="750">
				<h3><?php echo esc_html( $m['name'] ); ?></h3>
				<p><?php echo esc_html( $m['voice'] ); ?></p>
			</div>
		<?php endforeach; ?>
	</div>
</div></section>
