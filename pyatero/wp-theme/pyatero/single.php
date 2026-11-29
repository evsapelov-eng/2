<?php
/** Одна новость. */
defined( 'ABSPATH' ) || exit;
get_header();
while ( have_posts() ) :
	the_post();
	?>
	<article>
		<section class="phead"><div class="band"><div class="wrap">
			<a class="back" href="<?php echo esc_url( home_url( '/news/' ) ); ?>">← Все новости</a>
			<h1 class="d post-title"><?php the_title(); ?></h1>
			<time class="lead" datetime="<?php echo esc_attr( get_the_date( 'c' ) ); ?>"><?php echo esc_html( get_the_date( 'j F Y' ) ); ?></time>
		</div></div></section>
		<section class="band" style="padding-top:0"><div class="wrap prose">
			<?php if ( has_post_thumbnail() ) : ?><figure class="post-img"><?php the_post_thumbnail( 'large', array( 'alt' => '' ) ); ?></figure><?php endif; ?>
			<?php the_content(); ?>
		</div></section>
	</article>
	<?php
	$prev = get_previous_post();
	$next = get_next_post();
	if ( $prev || $next ) :
		?>
		<nav class="band post-nav" style="padding-top:0"><div class="wrap pn">
			<?php if ( $prev ) : ?><a href="<?php echo esc_url( get_permalink( $prev ) ); ?>"><span>← Раньше</span><?php echo esc_html( get_the_title( $prev ) ); ?></a><?php else : ?><span></span><?php endif; ?>
			<?php if ( $next ) : ?><a class="r" href="<?php echo esc_url( get_permalink( $next ) ); ?>"><span>Новее →</span><?php echo esc_html( get_the_title( $next ) ); ?></a><?php endif; ?>
		</div></nav>
	<?php endif; ?>
	<?php
endwhile;
get_template_part( 'template-parts/order' );
get_footer();
