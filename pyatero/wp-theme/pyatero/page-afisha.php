<?php
/**
 * Страница «Афиша» (адрес /afisha/).
 * Берёт концерты из плагина The Events Calendar. Если ближайших нет,
 * вместо пустой афиши показывает недавние выступления (как просит брендбук).
 */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array( 'title' => 'Афиша' ) );

$has_events = post_type_exists( 'tribe_events' );
$now        = current_time( 'Y-m-d H:i:s' );
$upcoming   = $has_events ? new WP_Query( array(
	'post_type'      => 'tribe_events',
	'posts_per_page' => 20,
	'meta_key'       => '_EventStartDate',
	'orderby'        => 'meta_value',
	'order'          => 'ASC',
	'meta_query'     => array( array( 'key' => '_EventEndDate', 'value' => $now, 'compare' => '>=', 'type' => 'DATETIME' ) ),
	'no_found_rows'  => true,
) ) : null;
$past       = $has_events ? new WP_Query( array(
	'post_type'      => 'tribe_events',
	'posts_per_page' => 8,
	'meta_key'       => '_EventStartDate',
	'orderby'        => 'meta_value',
	'order'          => 'DESC',
	'meta_query'     => array( array( 'key' => '_EventEndDate', 'value' => $now, 'compare' => '<', 'type' => 'DATETIME' ) ),
	'no_found_rows'  => true,
) ) : null;

$months = array( 1 => 'января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря' );
$row    = function () use ( $months ) {
	$start = get_post_meta( get_the_ID(), '_EventStartDate', true );
	$ts    = $start ? strtotime( $start ) : 0;
	$venue = get_post_meta( get_the_ID(), '_EventVenueID', true );
	$place = $venue ? get_the_title( $venue ) : '';
	?>
	<li class="ev">
		<div class="ev-date"><?php if ( $ts ) : ?><b><?php echo esc_html( gmdate( 'j', $ts ) ); ?></b><span><?php echo esc_html( $months[ (int) gmdate( 'n', $ts ) ] . ' ' . gmdate( 'Y', $ts ) ); ?></span><?php endif; ?></div>
		<div class="ev-main">
			<a href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
			<span><?php echo esc_html( trim( ( $ts ? gmdate( 'H:i', $ts ) : '' ) . ( $place ? ' · ' . $place : '' ), ' ·' ) ); ?></span>
		</div>
	</li>
	<?php
};
?>
<section class="band" style="padding-top:0"><div class="wrap">
	<?php if ( $upcoming && $upcoming->have_posts() ) : ?>
		<ul class="events"><?php while ( $upcoming->have_posts() ) { $upcoming->the_post(); $row(); } wp_reset_postdata(); ?></ul>
	<?php else : ?>
		<div class="empty">
			<p class="lead">Ближайшие концерты скоро появятся. Хотите услышать нас на своём событии — оставьте заявку.</p>
			<a class="btn w" href="#order">Заказать выступление</a>
		</div>
		<?php if ( $past && $past->have_posts() ) : ?>
			<h2 class="d sub">Недавние выступления</h2>
			<ul class="events past"><?php while ( $past->have_posts() ) { $past->the_post(); $row(); } wp_reset_postdata(); ?></ul>
		<?php endif; ?>
	<?php endif; ?>
</div></section>
<?php
get_template_part( 'template-parts/order' );
get_footer();
