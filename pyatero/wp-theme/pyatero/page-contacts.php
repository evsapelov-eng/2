<?php
/** Страница «Контакты» (адрес /contacts/). */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array( 'title' => 'Контакты' ) );
?>
<section class="band" style="padding-top:0"><div class="wrap contacts">
	<div>
		<span class="label">Организация выступлений</span>
		<a class="ph big" href="<?php echo esc_url( pyh_tel() ); ?>"><?php echo esc_html( pyh_opt( 'phone' ) ); ?></a>
	</div>
	<?php if ( pyh_opt( 'email' ) ) : ?>
	<div>
		<span class="label">Почта</span>
		<a class="ph" href="mailto:<?php echo esc_attr( antispambot( pyh_opt( 'email' ) ) ); ?>"><?php echo esc_html( antispambot( pyh_opt( 'email' ) ) ); ?></a>
	</div>
	<?php endif; ?>
	<div>
		<span class="label">Соцсети</span>
		<div class="soc"><?php foreach ( pyh_socials() as $s ) : ?><a class="ic" href="<?php echo esc_url( $s[1] ); ?>"><?php echo esc_html( $s[0] ); ?></a><?php endforeach; ?></div>
	</div>
</div></section>
<?php
get_template_part( 'template-parts/order', null, array( 'title' => 'Напишите нам' ) );
get_footer();
