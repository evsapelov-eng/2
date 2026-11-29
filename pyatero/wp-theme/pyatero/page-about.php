<?php
/** Страница «О нас» (адрес /about/). */
defined( 'ABSPATH' ) || exit;
get_header();
get_template_part( 'template-parts/page-head', null, array(
	'title' => 'Группа ПЯТЕRО',
	'lead'  => 'Пять взрослых мужчин с разными характерами, которых объединяют дружба, самоирония и живое многоголосие.',
	'img'   => pyh_img( 'card-concert.jpg' ),
) );
?>
<section class="band"><div class="wrap split">
	<div class="prose">
		<p>Визитной карточкой группы «ПЯТЕRО» давно стал профессиональный вокал. Мы убеждены, что любимые песни, яркое исполнение и качественное звучание создают ту атмосферу, которая делает жизнь ярче.</p>
		<p>«ПЯТЕRО» — бэнд, у которого собственные композиции не менее популярны, чем хиты мировой и российской эстрады. Для каждого события у нас своя программа: от танцевальных треков до классических арий, от песен, знакомых с детства, до хитов этого года.</p>
	</div>
	<img class="rounded" src="<?php echo esc_url( pyh_img( 'card-live.jpg' ) ); ?>" alt="Участники группы ПЯТЕRО" loading="lazy">
</div></section>
<?php
get_template_part( 'template-parts/formats' );
get_template_part( 'template-parts/team' );
get_template_part( 'template-parts/order' );
get_footer();
