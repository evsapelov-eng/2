<?php
/** Список новостей с постраничной навигацией. $args['query'] — WP_Query (по умолчанию основной). */
defined( 'ABSPATH' ) || exit;
$q = isset( $args['query'] ) ? $args['query'] : $GLOBALS['wp_query'];
?>
<section class="band" style="padding-top:0"><div class="wrap">
	<?php if ( $q->have_posts() ) : ?>
		<div class="posts">
			<?php while ( $q->have_posts() ) : $q->the_post(); ?>
				<article class="post-card">
					<a href="<?php the_permalink(); ?>" class="pc-img">
						<?php if ( has_post_thumbnail() ) { the_post_thumbnail( 'medium_large', array( 'loading' => 'lazy', 'alt' => '' ) ); } else { echo '<img src="' . esc_url( pyh_img( 'tv.jpg' ) ) . '" alt="" loading="lazy">'; } ?>
					</a>
					<time datetime="<?php echo esc_attr( get_the_date( 'c' ) ); ?>"><?php echo esc_html( get_the_date( 'j F Y' ) ); ?></time>
					<h2><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></h2>
				</article>
			<?php endwhile; ?>
		</div>
		<nav class="pager" aria-label="Страницы новостей">
			<?php
			echo paginate_links( array(
				'total'     => $q->max_num_pages,
				'current'   => max( 1, get_query_var( 'paged' ), get_query_var( 'page' ) ),
				'prev_text' => '← Новее',
				'next_text' => 'Раньше →',
			) );
			?>
		</nav>
		<?php wp_reset_postdata(); ?>
	<?php else : ?>
		<p class="lead">Пока здесь пусто.</p>
	<?php endif; ?>
</div></section>
