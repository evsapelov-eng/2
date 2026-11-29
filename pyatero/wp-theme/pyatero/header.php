<?php defined( 'ABSPATH' ) || exit; ?><!doctype html>
<html <?php language_attributes(); ?>>
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<?php wp_head(); ?>
</head>
<body <?php body_class( 'pyh' ); ?>>
<?php wp_body_open(); ?>
<a class="skip" href="#main">К содержимому</a>
<header id="top" class="site-head">
	<div class="wrap hd">
		<a href="<?php echo esc_url( home_url( '/' ) ); ?>" class="logo" aria-label="Группа ПЯТЕRО — на главную">
			<img src="<?php echo esc_url( pyh_img( 'logo-full-white.png' ) ); ?>" alt="Группа ПЯТЕRО" width="150" height="134">
			<svg class="laser" viewBox="0 0 480 430" preserveAspectRatio="none" aria-hidden="true"><path class="trail" pathLength="100" d="M240 152H497L240 446L-17 152Z"/><path class="glow" pathLength="100" d="M240 152H497L240 446L-17 152Z"/><path class="head" pathLength="100" d="M240 152H497L240 446L-17 152Z"/></svg>
		</a>
		<nav id="nav" aria-label="Главное меню">
			<?php foreach ( pyh_menu() as $item ) : ?>
				<a href="<?php echo esc_url( $item[1] ); ?>"<?php echo pyh_is_current( $item[2] ) ? ' aria-current="page"' : ''; ?>><?php echo esc_html( $item[0] ); ?></a>
			<?php endforeach; ?>
			<div class="mx">
				<a class="btn w" href="<?php echo esc_url( pyh_order_url() ); ?>">Заказать выступление</a>
				<div class="mx-row">
					<a href="<?php echo esc_url( pyh_tel() ); ?>"><?php echo esc_html( pyh_opt( 'phone' ) ); ?></a>
					<span class="soc"><?php foreach ( pyh_socials() as $s ) : ?><a class="ic" href="<?php echo esc_url( $s[1] ); ?>"><?php echo esc_html( $s[0] ); ?></a><?php endforeach; ?></span>
				</div>
			</div>
		</nav>
		<a class="btn sm-btn" href="<?php echo esc_url( pyh_order_url() ); ?>">Заказать</a>
		<button class="burger" id="burger" type="button" aria-label="Меню" aria-expanded="false" aria-controls="nav"><span></span><span></span><span></span></button>
	</div>
</header>
<main id="main">
