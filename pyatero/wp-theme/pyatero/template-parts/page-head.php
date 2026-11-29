<?php
/** Заголовок внутренней страницы. */
defined( 'ABSPATH' ) || exit;
$title = isset( $args['title'] ) ? $args['title'] : get_the_title();
$lead  = isset( $args['lead'] ) ? $args['lead'] : '';
$img   = isset( $args['img'] ) ? $args['img'] : '';
?>
<section class="phead<?php echo $img ? ' has-img' : ''; ?>">
	<?php if ( $img ) : ?><img src="<?php echo esc_url( $img ); ?>" alt="" fetchpriority="high"><?php endif; ?>
	<div class="band"><div class="wrap">
		<h1 class="d"><?php echo esc_html( $title ); ?></h1>
		<?php if ( $lead ) : ?><p class="lead"><?php echo esc_html( $lead ); ?></p><?php endif; ?>
	</div></div>
</section>
