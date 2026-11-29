<?php defined( 'ABSPATH' ) || exit; ?>
</main>
<footer class="site-foot band">
	<div class="wrap ft">
		<div class="ft-brand">
			<img src="<?php echo esc_url( pyh_img( 'logo-full-white.png' ) ); ?>" alt="Группа ПЯТЕRО" width="96" height="86" loading="lazy">
			<p>Живое многоголосие для концертов, частных и деловых событий.</p>
		</div>
		<nav class="ft-nav" aria-label="Разделы сайта">
			<?php foreach ( pyh_menu() as $item ) : ?>
				<a href="<?php echo esc_url( $item[1] ); ?>"><?php echo esc_html( $item[0] ); ?></a>
			<?php endforeach; ?>
			<a href="<?php echo esc_url( home_url( '/performances/' ) ); ?>">Заказать выступление</a>
		</nav>
		<div class="ft-contact">
			<a class="ph" href="<?php echo esc_url( pyh_tel() ); ?>"><?php echo esc_html( pyh_opt( 'phone' ) ); ?></a>
			<span class="ft-note">Организация выступлений</span>
			<div class="soc"><?php foreach ( pyh_socials() as $s ) : ?><a class="ic" href="<?php echo esc_url( $s[1] ); ?>"><?php echo esc_html( $s[0] ); ?></a><?php endforeach; ?></div>
		</div>
	</div>
	<div class="wrap ft-bottom">© <?php echo esc_html( wp_date( 'Y' ) ); ?> Вокальная группа ПЯТЕRО</div>
</footer>
<?php wp_footer(); ?>
</body>
</html>
