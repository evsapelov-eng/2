<?php
/** Блок «Пригласите ПЯТЕRО» с формой заявки. */
defined( 'ABSPATH' ) || exit;
$title = isset( $args['title'] ) ? $args['title'] : 'Пригласите ПЯТЕRО на ваше событие';
?>
<section class="band order" id="order"><div class="wrap ow">
	<div>
		<h2 class="d"><?php echo esc_html( $title ); ?></h2>
		<p>Оставьте заявку — обсудим формат, репертуар и сделаем ваше событие по-настоящему живым.</p>
		<img class="tri" src="<?php echo esc_url( pyh_img( 'logo-full-black.png' ) ); ?>" alt="" width="150" height="134" loading="lazy">
		<div><a class="ph" href="<?php echo esc_url( pyh_tel() ); ?>"><?php echo esc_html( pyh_opt( 'phone' ) ); ?></a></div>
		<div class="docs"><?php foreach ( pyh_docs() as $doc ) : ?><a href="<?php echo esc_url( $doc[1] ); ?>"><?php echo esc_html( $doc[0] ); ?></a><?php endforeach; ?></div>
	</div>
	<form class="order-form" novalidate>
		<label>Имя<input name="name" required autocomplete="name"></label>
		<div class="two">
			<label>Телефон<input name="phone" type="tel" required autocomplete="tel" inputmode="tel"></label>
			<label>Дата события<input name="date" type="date"></label>
		</div>
		<label>Тип события<select name="type"><option>Корпоратив</option><option>Свадьба</option><option>День рождения</option><option>Новый год</option><option>Концерт или фестиваль</option><option>Другое</option></select></label>
		<label>Комментарий <span class="opt">необязательно</span><textarea name="message" rows="3"></textarea></label>
		<label class="hp" aria-hidden="true">Сайт<input name="website" tabindex="-1" autocomplete="off"></label>
		<input type="hidden" name="t" value="">
		<button class="btn" type="submit">Отправить заявку</button>
		<p class="ok" role="status">Перезвоним и предложим программу под ваш формат.</p>
	</form>
</div></section>
