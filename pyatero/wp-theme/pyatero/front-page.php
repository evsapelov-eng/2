<?php
defined( 'ABSPATH' ) || exit;
get_header();
$videos = pyh_videos();
?>
<section class="hero">
	<img src="<?php echo esc_url( pyh_img( 'hero.jpg' ) ); ?>" alt="Группа ПЯТЕRО поёт на сцене" fetchpriority="high" width="2000" height="1242">
	<div class="band in"><div class="wrap">
		<h1 class="d" id="h1" aria-label="Пять голосов. Один живой момент."><span class="ln"><span>Пять голосов.</span></span><span class="ln"><span>Один живой момент.</span></span></h1>
		<p>Живое многоголосие для концертов, частных и деловых событий</p>
		<div class="btns">
			<a class="btn w" href="#order">Заказать выступление</a>
			<a class="btn" href="#video">Смотреть вживую</a>
		</div>
	</div></div>
</section>

<section class="facts"><div class="wrap fr">
	<div class="f"><span class="ci"><?php echo pyh_icon( 'chevron' ); ?></span><?php echo esc_html( pyh_opt( 'fact1' ) ); ?></div>
	<div class="f"><span class="ci"><?php echo pyh_icon( 'mic' ); ?></span><?php echo esc_html( pyh_opt( 'fact2' ) ); ?></div>
	<div class="f"><span class="ci"><?php echo pyh_icon( 'tv' ); ?></span><?php echo esc_html( pyh_opt( 'fact3' ) ); ?></div>
</div></section>

<section class="band" id="listen"><div class="wrap">
	<h2 class="d">Сначала услышьте</h2>
	<div class="cards">
		<a class="card" href="<?php echo esc_url( home_url( '/video/' ) ); ?>"><img src="<?php echo esc_url( pyh_img( 'card-public.jpg' ) ); ?>" alt="" loading="lazy">
			<div class="t"><span class="ci"><?php echo pyh_icon( 'mic' ); ?></span><div><h3 class="d">Публичное пение</h3><p>Стадионы, площади, рестораны — там, где люди не ждут песни</p></div><span class="arr">→</span></div></a>
		<a class="card" href="<?php echo esc_url( home_url( '/afisha/' ) ); ?>"><img src="<?php echo esc_url( pyh_img( 'card-concert.jpg' ) ); ?>" alt="" loading="lazy">
			<div class="t"><span class="ci"><?php echo pyh_icon( 'stage' ); ?></span><div><h3 class="d">Концерты</h3><p>Сольные программы и выступления на больших площадках</p></div><span class="arr">→</span></div></a>
		<a class="card" href="<?php echo esc_url( pyh_opt( 'vk' ) ? pyh_opt( 'vk' ) : home_url( '/photo/' ) ); ?>"><img src="<?php echo esc_url( pyh_img( 'card-live.jpg' ) ); ?>" alt="" loading="lazy">
			<div class="t"><span class="ci"><?php echo pyh_icon( 'camera' ); ?></span><div><h3 class="d">ПЯТЕRО лайф</h3><p>Закулисье, дорога и настоящие моменты пятерых</p></div><span class="arr">→</span></div></a>
	</div>
</div></section>

<section class="band" id="video" style="padding-top:0"><div class="wrap vid">
	<?php pyh_video_card( $videos[0], true, pyh_img( 'band.jpg' ) ); ?>
	<div>
		<h2 class="d">Видео</h2>
		<p class="lead">Живой вокал без глянца: концерты, эфиры и песни, которые мы поём по-своему.</p>
		<a class="btn" href="<?php echo esc_url( home_url( '/video/' ) ); ?>">Все видео</a>
	</div>
</div></section>

<?php get_template_part( 'template-parts/formats' ); ?>
<?php get_template_part( 'template-parts/team' ); ?>

<?php
$news = new WP_Query( array( 'post_type' => 'post', 'posts_per_page' => 7, 'ignore_sticky_posts' => true, 'no_found_rows' => true ) );
if ( $news->have_posts() ) :
	?>
<section class="band" id="press" style="padding-top:0"><div class="wrap press">
	<img src="<?php echo esc_url( pyh_img( 'tv.jpg' ) ); ?>" alt="ПЯТЕRО на съёмках телепередачи" loading="lazy">
	<div>
		<h2 class="d">В эфире</h2>
		<ul class="news">
			<?php while ( $news->have_posts() ) : $news->the_post(); ?>
				<li><time datetime="<?php echo esc_attr( get_the_date( 'c' ) ); ?>"><?php echo esc_html( get_the_date( 'd.m.Y' ) ); ?></time><a href="<?php the_permalink(); ?>"><?php the_title(); ?></a></li>
			<?php endwhile; wp_reset_postdata(); ?>
		</ul>
		<a class="more" href="<?php echo esc_url( home_url( '/news/' ) ); ?>">Все новости →</a>
	</div>
</div></section>
<?php endif; ?>

<?php get_template_part( 'template-parts/order' ); ?>
<?php get_footer(); ?>
