import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RECRUITMENT_MAP_GEO } from '../../data/recruitmentMapData';
import RecruitmentScrollyShell, { type ScrollyBeat } from './RecruitmentScrollyShell';
import './RecruitmentInteractive.css';

type PipelineScene =
	| 'ads'
	| 'chat'
	| 'bot'
	| 'human'
	| 'app'
	| 'travel'
	| 'promise'
	| 'count'
	| 'referral'
	| 'claude'
	| 'refused';

interface Beat extends ScrollyBeat {
	scene: PipelineScene;
}

const ITEMS = [
	'Реклама',
	'Чат и CRM',
	'Бот-рекрутер',
	'Менеджер',
	'Приложение',
	'Переправка',
	'Контракт',
	'Рефералка',
	'Роль Claude',
	'Отказы Claude',
] as const;

const NUMBERED_COUNT = 8;

const BEATS: Beat[] = [
	{
		scene: 'ads',
		item: 0,
		text: 'Платная реклама запускалась в Facebook и Instagram как минимум в девяти странах.',
	},
	{
		scene: 'chat',
		item: 1,
		text: 'Объявления вели в Facebook Messenger, WhatsApp Business и на сайт операции. Лиды и история переписок сохранялись в CRM.',
	},
	{
		scene: 'bot',
		item: 2,
		text: 'Бот Skala представлялся живым рекрутером, собирал контакты и просил фото паспорта.',
	},
	{
		scene: 'human',
		item: 3,
		text: 'Затем диалог подхватывал живой менеджер по подбору. В операции было задействовано не менее 52 человек.',
	},
	{
		scene: 'app',
		item: 4,
		text: 'Менеджеры просили установить приложение OneClickVisa в обход Google Play. Оно отслеживало геолокацию, показывало баланс, который «разблокируется» только в России, и оформляло передачу доступа к будущему банковскому счёту.',
	},
	{
		scene: 'travel',
		item: 5,
		text: 'Сопровождающие переправляли рекрутов в Россию по «многоступенчатым» маршрутам через третьи страны.',
	},
	{
		scene: 'promise',
		item: 6,
		subLabel: 'Обещания vs реальность',
		text: 'Кандидатам обещали небоевую работу. Но по изученным записям их планировали отправлять в действующие боевые части сразу после прибытия в Россию.',
	},
	{
		scene: 'count',
		item: 6,
		subLabel: 'Воронка в цифрах',
		text: 'Изученные документы показывают, до какого этапа воронки дошли кандидаты.',
	},
	{
		scene: 'referral',
		item: 7,
		text: 'Обещанный реферальный бонус $1 000 подталкивал рекрутов самим становиться вербовщиками.',
	},
	{
		scene: 'claude',
		item: 8,
		text: 'Claude использовался как «бэк-офис» операции — в основном для технической и административной работы.',
	},
	{
		scene: 'refused',
		item: 9,
		text: 'В ряде случаев Claude отказывался выполнять запросы участников операции.',
	},
];

const BOT_NAMES = [
	'Андрей',
	'Иван',
	'Алексей',
	'Дмитрий',
	'Сергей',
	'Михаил',
	'Никита',
	'Ольга',
	'Светлана',
	'Татьяна',
];

const PERMISSIONS = [
	'Геолокация',
	'Камера',
	'Микрофон',
	'Контакты',
	'SMS',
	'Журнал звонков',
	'Банковский счёт',
];

const PROMISE_ROWS = [
	{
		topic: 'Работа',
		offered: 'Небоевые должности: водители, сантехники, техники',
		found: 'Предназначались для отправки в действующие боевые части',
	},
	{
		topic: 'Выплата',
		offered: 'Единовременный бонус $15 000 по прибытии',
		found: 'Не планировали выплачивать в полном объёме',
	},
	{
		topic: 'Зарплата',
		offered: '$2 500 в месяц',
		found: 'Не удалось подтвердить, выплачивалась ли она',
	},
];

const COUNT_TIERS = [
	{
		n: 190,
		columns: 38,
		color: 'var(--ti-person-1)',
		value: 'Около 190',
		label: 'попали в воронку в сентябре 2026 года',
	},
	{
		n: 61,
		columns: 31,
		color: 'var(--ti-person-2)',
		value: 'Не менее 61',
		label: 'прошли оформление виз',
	},
	{
		n: 15,
		columns: 15,
		color: 'var(--ti-person-3)',
		value: 'Не менее 15',
		label: 'зафиксированы как прибывшие в Россию',
	},
	{
		n: 1,
		columns: 1,
		color: 'var(--ti-person-4)',
		value: '1',
		label: 'зафиксирован как поступивший на военную службу',
	},
];

const CLAUDE_USES = [
	{ step: 2, title: 'Чат и CRM', text: 'Разработка и поддержка CRM-системы' },
	{ step: 4, title: 'Менеджер', text: 'Составление скриптов, платёжных ведомостей и отчётов' },
	{ step: 5, title: 'Приложение', text: 'Разработка и поддержка мобильного приложения' },
	{ step: 6, title: 'Переправка', text: 'Помощь в планировании маршрутов' },
];

const REFUSALS = [
	'Подделать выписку зимбабвийского банка',
	'Скопировать российский туристический ваучер',
	'Создать поддельные гарантийные письма',
	'Добавить военную тематику в промоматериалы',
];

const MINI_CITIES: Record<
	string,
	{ x: number; y: number; name?: string; align?: 'l' | 'r' | 'br'; destination?: boolean }
> = {
	MOW: { x: 530.5, y: 121.9, name: 'Москва', align: 'l', destination: true },
	HKG: { x: 1595.3, y: 587, name: 'Гонконг', align: 'r' },
	KUL: { x: 1421.7, y: 853.7, name: 'Куала-Лумпур', align: 'r' },
	EBB: { x: 458.4, y: 896.7 },
	KGL: { x: 425.3, y: 924.6, name: 'Кигали', align: 'l' },
	HRE: { x: 439.2, y: 1145.4 },
	MUB: { x: 333, y: 1175.3 },
	GBE: { x: 367.7, y: 1240.3 },
	JNB: { x: 397.3, y: 1261.8, name: 'Йоханнесбург', align: 'br' },
};

function makeArc(from: string, to: string, bend: number, order: number) {
	const a = MINI_CITIES[from];
	const b = MINI_CITIES[to];
	const cx = (a.x + b.x) / 2 - (b.y - a.y) * bend;
	const cy = (a.y + b.y) / 2 + (b.x - a.x) * bend;
	return {
		id: `${from}-${to}`,
		d: `M${a.x} ${a.y}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`,
		order,
	};
}

const MINI_ARCS = [
	makeArc('HRE', 'JNB', -0.06, 0),
	makeArc('MUB', 'JNB', -0.05, 0),
	makeArc('GBE', 'EBB', 0.12, 0),
	makeArc('JNB', 'KUL', 0.16, 1),
	makeArc('JNB', 'HKG', 0.16, 1),
	makeArc('KUL', 'MOW', 0.16, 2),
	makeArc('HKG', 'MOW', 0.16, 2),
	makeArc('KGL', 'MOW', 0.16, 2),
	makeArc('JNB', 'MOW', -0.16, 2),
];

function SvgArrow({
	d,
	tip,
	delay = 0,
}: {
	d: string;
	tip?: { x: number; y: number; right?: boolean; up?: boolean };
	delay?: number;
}) {
	const head = tip
		? tip.right
			? `M${tip.x - 6} ${tip.y - 6}L${tip.x} ${tip.y}L${tip.x - 6} ${tip.y + 6}`
			: (() => {
					const dir = tip.up ? 1 : -1;
					return `M${tip.x - 6} ${tip.y + 6 * dir}L${tip.x} ${tip.y}L${tip.x + 6} ${tip.y + 6 * dir}`;
				})()
		: null;

	return (
		<g className="ti-svg-arrow">
			<path d={d} pathLength={1} className="ti-svg-arrow-line" style={{ animationDelay: `${delay}s` }} />
			{head && <path d={head} className="ti-svg-arrow-head" style={{ animationDelay: `${(delay + 0.45).toFixed(2)}s` }} />}
		</g>
	);
}

function BotIcon() {
	return (
		<svg className="ti-turn-icon" viewBox="0 0 48 52" aria-hidden="true">
			<path d="M24 2v9" />
			<rect x="2" y="11" width="44" height="38" rx="5" />
			<circle cx="14.5" cy="22.5" r="2.5" />
			<circle cx="33.5" cy="22.5" r="2.5" />
			<rect x="10" y="32" width="28" height="9.5" rx="2" />
			<path d="M19.3 32v9.5M28.7 32v9.5" />
		</svg>
	);
}

function PersonIcon() {
	return (
		<svg className="ti-turn-icon" viewBox="0 0 48 48" aria-hidden="true">
			<circle cx="24" cy="24" r="22" />
			<circle cx="24" cy="20.5" r="8" />
			<path d="M9.5 40.3C11.8 34.3 17.3 31.5 24 31.5s12.2 2.8 14.5 8.8" />
		</svg>
	);
}

function DotMatrix({
	n,
	columns,
	pitch,
	r,
	color,
}: {
	n: number;
	columns: number;
	pitch: number;
	r: number;
	color: string;
}) {
	const w = (Math.min(n, columns) - 1) * pitch + 2 * r;
	const h = (Math.ceil(n / columns) - 1) * pitch + 2 * r;
	return (
		<svg
			viewBox={`0 0 ${w} ${h}`}
			style={{ width: w, maxWidth: '100%', height: 'auto', display: 'block' }}
			fill={color}
			aria-hidden="true"
		>
			{Array.from({ length: n }, (_, i) => (
				<circle key={i} cx={r + (i % columns) * pitch} cy={r + Math.floor(i / columns) * pitch} r={r} />
			))}
		</svg>
	);
}

function SceneAds() {
	return (
		<div className="ti-ads-layout">
			<div className="ti-ad-col ti-anim-fade" style={{ '--d': '0.05s' } as React.CSSProperties}>
				<div className="ti-ad-frame">
					<img
						src="/images/disrupting-recruitment/ad.webp"
						alt="Реклама ReloCare с обещанием $15 000 по прибытии и $2 500 в месяц"
						width={268}
						height={446}
					/>
				</div>
				<p className="ti-ad-source">
					Реклама ReloCare (бывш. OneClickVisa) из библиотеки рекламы Meta: фейковый отзыв и сгенерированное ИИ фото
				</p>
			</div>
			<div className="ti-promises ti-anim-fade" style={{ '--d': '0.18s' } as React.CSSProperties}>
				<div className="ti-readout ti-readout-left">
					<b>$15 000</b>
					<span>обещано как единовременная выплата</span>
				</div>
				<div className="ti-readout ti-readout-left">
					<b>$2 500</b>
					<span>обещано ежемесячно</span>
				</div>
			</div>
		</div>
	);
}

function SceneChat() {
	const cols = 68;
	const dotsPath = useMemo(() => {
		let d = '';
		for (let i = 0; i < 1153; i++) {
			const cx = 3.1 + (i % cols) * 9;
			const cy = 3.1 + Math.floor(i / cols) * 9;
			d += `M${(cx - 3.1).toFixed(1)} ${cy.toFixed(1)}a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0 -6.2 0`;
		}
		return d;
	}, []);
	const dotsW = (cols - 1) * 9 + 6.2;
	const dotsH = (Math.ceil(1153 / cols) - 1) * 9 + 6.2;

	return (
		<div className="ti-chat-scene">
			<div className="ti-chat-cols">
				{['Messenger', 'WhatsApp', 'Сайт'].map((ch, i) => (
					<div className="ti-chat-col" key={ch}>
						<div className="ti-mini-ad ti-anim-fade" style={{ '--d': `${0.05 + i * 0.08}s` } as React.CSSProperties}>
							{i === 1 ? (
								<img src="/images/disrupting-recruitment/ad.webp" alt="" />
							) : (
								<div className="ti-mini-ad-blank">
									<i />
									<i />
									<i />
									<b />
								</div>
							)}
						</div>
						<svg width="16" height="28" viewBox="0 0 16 28" style={{ margin: '6px 0', overflow: 'visible' }}>
							<SvgArrow d="M8 0V26" tip={{ x: 8, y: 26 }} delay={0.2 + i * 0.08} />
						</svg>
						<span className="ti-channel-pill ti-anim-fade" style={{ '--d': `${0.4 + i * 0.08}s` } as React.CSSProperties}>
							{ch}
						</span>
					</div>
				))}
			</div>
			<svg viewBox="0 0 540 50" style={{ width: '100%', height: 48, margin: '6px 0', overflow: 'visible' }}>
				<SvgArrow d="M90 0A16 16 0 0 0 106 16H254A16 16 0 0 1 270 32V48" delay={0.55} />
				<SvgArrow d="M450 0A16 16 0 0 1 434 16H286A16 16 0 0 0 270 32V48" delay={0.55} />
				<SvgArrow d="M270 0V48" tip={{ x: 270, y: 48 }} delay={0.55} />
			</svg>
			<svg viewBox={`0 0 ${dotsW} ${dotsH}`} className="ti-dots-clip" aria-hidden="true">
				<path d={dotsPath} fill="var(--ti-person-1)" />
			</svg>
			<div className="ti-readout ti-anim-fade" style={{ '--d': '1.25s', marginTop: '0.75rem' } as React.CSSProperties}>
				<b>1 153 лида</b>
				<span>с $390 на рекламу за один день, 27 августа 2026 года</span>
			</div>
		</div>
	);
}

function SceneBot() {
	const [nameIdx, setNameIdx] = useState(0);

	useEffect(() => {
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const id = window.setInterval(() => setNameIdx((n) => n + 1), 1800);
		return () => window.clearInterval(id);
	}, []);

	const currentName = BOT_NAMES[nameIdx % BOT_NAMES.length];
	const prevName = BOT_NAMES[(nameIdx - 1 + BOT_NAMES.length) % BOT_NAMES.length];

	return (
		<div className="ti-bot-chat">
			<div className="ti-turn ti-anim-fade" style={{ '--d': '0.1s' } as React.CSSProperties}>
				<BotIcon />
				<div className="ti-turn-box">
					<b>Skala bot</b>
					Привет, меня зовут{' '}
					<span className="ti-slot">
						{nameIdx > 0 && (
							<span className="ti-slot-out" key={`out-${nameIdx}`}>
								{prevName}
							</span>
						)}
						<span className={nameIdx > 0 ? 'ti-slot-in' : undefined} key={`in-${nameIdx}`}>
							{currentName}
						</span>
					</span>
					. Я старший менеджер One Click Visa.
				</div>
			</div>

			<div className="ti-turn ti-anim-fade" style={{ '--d': '0.35s' } as React.CSSProperties}>
				<PersonIcon />
				<div className="ti-turn-box">
					<b>Потенциальный рекрут</b>
					<div className="ti-bars">
						<i style={{ width: '72%' }} />
					</div>
				</div>
			</div>

			<div className="ti-turn ti-anim-fade" style={{ '--d': '0.6s' } as React.CSSProperties}>
				<BotIcon />
				<div className="ti-turn-box">
					<b>Skala bot</b>
					Чтобы оставаться на связи, пришлите, пожалуйста, ваш{' '}
					<mark className="ti-mark">номер телефона и email</mark>.
				</div>
			</div>

			<div className="ti-turn ti-anim-fade" style={{ '--d': '0.85s' } as React.CSSProperties}>
				<PersonIcon />
				<div className="ti-turn-box">
					<b>Потенциальный рекрут</b>
					<div className="ti-bars">
						<i style={{ width: '48%' }} />
					</div>
				</div>
			</div>

			<div className="ti-turn ti-anim-fade" style={{ '--d': '1.05s' } as React.CSSProperties}>
				<BotIcon />
				<div className="ti-turn-box">
					<b>Skala bot</b>
					Пожалуйста, отправьте фото <mark className="ti-mark">страницы паспорта с данными</mark>… Оно нужно для
					билетов и контракта.
				</div>
			</div>

			<p className="ti-bot-note ti-anim-fade" style={{ '--d': '1.2s' } as React.CSSProperties}>
				Иллюстрация на основе реального скрипта бота
			</p>
		</div>
	);
}

function SceneHuman() {
	return (
		<div className="ti-human-scene">
			<div className="ti-anim-fade" style={{ '--d': '0.1s', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' } as React.CSSProperties}>
				<DotMatrix n={30} columns={10} pitch={24} r={7.5} color="var(--ti-person-1)" />
				<div className="ti-readout">
					<b>30 лидов</b>
					<span>в день: ежедневная квота каждого менеджера</span>
				</div>
			</div>

			<svg viewBox="0 0 16 52" width="16" height="52" style={{ margin: '0.35rem 0', overflow: 'visible' }}>
				<SvgArrow d="M8 2V50" tip={{ x: 8, y: 50 }} delay={0.55} />
			</svg>

			<div className="ti-anim-fade" style={{ '--d': '0.95s', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' } as React.CSSProperties}>
				<DotMatrix n={3} columns={3} pitch={24} r={7.5} color="var(--ti-person-3)" />
				<div className="ti-readout">
					<b>3 рекрута</b>
					<span>в месяц: минимум, который каждый менеджер должен был доставить в Россию</span>
				</div>
			</div>
		</div>
	);
}

function SceneApp() {
	const [armed, setArmed] = useState(false);

	useEffect(() => {
		const raf = requestAnimationFrame(() => setArmed(true));
		return () => cancelAnimationFrame(raf);
	}, []);

	return (
		<div className="ti-phone ti-anim-fade" style={{ '--d': '0.05s' } as React.CSSProperties}>
			<div className="ti-phone-header">OneClickVisa</div>
			<p className="ti-phone-heading">Разрешения, которые рекрут должен выдать:</p>
			<ul className="ti-perm-list">
				{PERMISSIONS.map((perm, idx) => (
					<li className="ti-perm-row" key={perm}>
						<span>{perm}</span>
						<span
							className="ti-switch"
							data-on={armed ? 'true' : 'false'}
							style={{ '--d': `${0.25 + idx * 0.24}s` } as React.CSSProperties}
							aria-hidden="true"
						/>
					</li>
				))}
			</ul>
		</div>
	);
}

function SceneTravelMiniMap() {
	const transitPath = useMemo(() => Object.values(RECRUITMENT_MAP_GEO.transit).join(''), []);
	const sourcePath = useMemo(() => Object.values(RECRUITMENT_MAP_GEO.src).join(''), []);

	return (
		<div className="ti-minimap-wrap ti-anim-fade" style={{ '--d': '0.05s' } as React.CSSProperties}>
			<div className="ti-minimap-box">
				<svg viewBox="230 60 1560 1280" aria-hidden="true">
					<rect x="0" y="0" width="2000" height="1500" fill="var(--ti-map-sea)" />
					<path d={RECRUITMENT_MAP_GEO.islets} fill="var(--ti-map-land)" stroke="var(--ti-map-border)" strokeWidth={1.6} />
					<path d={RECRUITMENT_MAP_GEO.land} fill="var(--ti-map-land)" fillRule="evenodd" stroke="var(--ti-map-border)" strokeWidth={1.6} />
					<path d={transitPath} fill="var(--ti-map-transit)" fillRule="evenodd" stroke="var(--ti-map-border)" strokeWidth={1.6} />
					<path d={sourcePath} fill="var(--ti-map-source)" fillRule="evenodd" stroke="var(--ti-map-border)" strokeWidth={1.6} />
					<path d={RECRUITMENT_MAP_GEO.dest} fill="var(--ti-map-destination)" fillRule="evenodd" stroke="var(--ti-map-border)" strokeWidth={1.6} />

					{MINI_ARCS.map((arc) => (
						<path
							key={arc.id}
							d={arc.d}
							pathLength={1}
							className="ti-minimap-route"
							style={{ strokeWidth: 4.2, '--d': `${0.25 + arc.order * 0.65}s` } as React.CSSProperties}
						/>
					))}

					{Object.entries(MINI_CITIES).map(([code, c]) => {
						const dx = c.align === 'l' ? -24 : c.align === 'br' ? 16 : 20;
						const dy = c.align === 'br' ? 32 : 10;
						const anchor = c.align === 'l' ? 'end' : 'start';
						return (
							<g key={code}>
								<circle
									cx={c.x}
									cy={c.y}
									r={c.destination ? 15 : 8}
									fill="var(--ti-card-bg)"
									stroke="var(--ti-route)"
									strokeWidth={c.destination ? 6 : 4}
								/>
								{c.destination && <circle cx={c.x} cy={c.y} r={5.5} fill="var(--ti-route)" />}
								{c.name && (
									<text
										x={c.x + dx}
										y={c.y + dy}
										textAnchor={anchor}
										style={{
											fontSize: 30,
											fontWeight: 700,
											fill: 'var(--text)',
											stroke: 'var(--ti-map-sea)',
											strokeWidth: 8,
											strokeLinejoin: 'round',
											paintOrder: 'stroke',
										}}
									>
										{c.name}
									</text>
								)}
							</g>
						);
					})}
				</svg>
			</div>

			<div className="ti-legend">
				<span className="ti-legend-item">
					<i className="ti-legend-swatch" style={{ background: 'var(--ti-map-source)' }} />
					Страна происхождения
				</span>
				<span className="ti-legend-item">
					<i className="ti-legend-swatch" style={{ background: 'var(--ti-map-transit)' }} />
					Транзит
				</span>
				<span className="ti-legend-item">
					<i className="ti-legend-swatch" style={{ background: 'var(--ti-map-destination)' }} />
					Назначение
				</span>
			</div>
		</div>
	);
}

function ScenePromise() {
	return (
		<div className="ti-promise-card ti-anim-fade" style={{ '--d': '0.05s' } as React.CSSProperties}>
			<table className="ti-promise-table">
				<thead>
					<tr>
						<th aria-label="Параметр" />
						<th>Что обещали</th>
						<th>Что мы обнаружили</th>
					</tr>
				</thead>
				<tbody>
					{PROMISE_ROWS.map((row, idx) => (
						<tr key={row.topic}>
							<th>{row.topic}</th>
							<td data-col="Обещали">{row.offered}</td>
							<td data-col="Реальность">
								<mark
									className="ti-mark ti-anim-fade"
									style={{ '--d': `${0.2 + idx * 0.25}s`, display: 'inline' } as React.CSSProperties}
								>
									{row.found}
								</mark>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function SceneCount() {
	return (
		<div className="ti-counts-list">
			{COUNT_TIERS.map((tier, idx) => (
				<div
					className="ti-count-row ti-anim-fade"
					key={tier.label}
					style={{ '--d': `${0.1 + idx * 0.35}s` } as React.CSSProperties}
				>
					<DotMatrix n={tier.n} columns={tier.columns} pitch={11.5} r={4.2} color={tier.color} />
					<div className="ti-readout">
						<b>{tier.value}</b>
						<span>{tier.label}</span>
					</div>
				</div>
			))}
		</div>
	);
}

function SceneReferral() {
	const xs = [48, 176, 304, 432];
	return (
		<div className="ti-referral-scene">
			<div className="ti-turn ti-anim-fade" style={{ '--d': '0.1s' } as React.CSSProperties}>
				<BotIcon />
				<div className="ti-turn-box">
					<b>Skala bot</b>
					Если человек по вашей ссылке приедет и подпишет контракт, вы получите{' '}
					<mark className="ti-mark">$1 000</mark>.
				</div>
			</div>

			<svg viewBox="0 0 480 104" className="ti-chain" aria-hidden="true">
				{[0, 1, 2].map((i) => {
					const x1 = xs[i];
					const x2 = xs[i + 1];
					const baseDelay = 0.65 + i * 0.55;
					return (
						<g key={i}>
							<SvgArrow d={`M${x1 + 16} 22H${x2 - 16}`} tip={{ x: x2 - 16, y: 22, right: true }} delay={baseDelay} />
							<SvgArrow
								d={`M${x2 - 5} 38v10a10 10 0 0 1 -10 10H${x1 + 15}a10 10 0 0 1 -10 -10v-10`}
								tip={{ x: x1 + 5, y: 38, up: true }}
								delay={baseDelay + 0.3}
							/>
							<text
								x={(x1 + x2) / 2}
								y={86}
								textAnchor="middle"
								className="ti-anim-fade"
								style={
									{
										'--d': `${baseDelay + 0.65}s`,
										fontSize: 14,
										fontWeight: 800,
										fill: 'var(--ti-clay)',
									} as React.CSSProperties
								}
							>
								$1 000
							</text>
						</g>
					);
				})}
				{xs.map((x, i) => (
					<circle
						key={x}
						cx={x}
						cy={22}
						r={8.5}
						fill="var(--ti-person-1)"
						className="ti-anim-fade"
						style={{ '--d': `${0.45 + i * 0.55}s` } as React.CSSProperties}
					/>
				))}
			</svg>
		</div>
	);
}

export function ClaudeConnectionsScene({
	role,
	uses,
}: {
	role: string;
	uses: { step?: number; title: string; text: string }[];
}) {
	const listRef = useRef<HTMLDivElement>(null);
	const [centers, setCenters] = useState<number[]>([]);

	useLayoutEffect(() => {
		const el = listRef.current;
		if (!el) return;
		const measure = () => {
			const ys = Array.from(el.children).map((child) => {
				const h = child as HTMLElement;
				return h.offsetTop + h.offsetHeight / 2;
			});
			setCenters(ys);
		};
		measure();
		const ro = new ResizeObserver(measure);
		ro.observe(el);
		Array.from(el.children).forEach((c) => ro.observe(c));
		return () => ro.disconnect();
	}, [uses]);

	const mid = centers.length ? (centers[0] + centers[centers.length - 1]) / 2 : 0;
	const endX = 76;

	return (
		<div className="ti-claude-root">
			<div className="ti-claude-node ti-anim-fade" style={{ '--d': '0.05s' } as React.CSSProperties}>
				<b>Claude</b>
				<span>{role}</span>
			</div>
			<div className="ti-claude-uses">
				<svg className="ti-claude-wires" aria-hidden="true">
					{centers.map((y, idx) => {
						const dir = Math.abs(y - mid) < 1 ? 0 : Math.sign(y - mid);
						const d = dir
							? `M0 ${mid}H28A10 10 0 0 ${dir > 0 ? 1 : 0} 38 ${mid + 10 * dir}V${y - 10 * dir}A10 10 0 0 ${
									dir > 0 ? 0 : 1
								} 48 ${y}H${endX}`
							: `M0 ${y}H${endX}`;
						return <SvgArrow key={idx} d={d} tip={{ x: endX, y, right: true }} delay={0.25 + idx * 0.2} />;
					})}
				</svg>
				<div className="ti-claude-list" ref={listRef}>
					{uses.map((u, idx) => (
						<div
							className="ti-use-box ti-anim-fade"
							key={u.title}
							style={{ '--d': `${0.45 + idx * 0.2}s` } as React.CSSProperties}
						>
							<b>
								{u.step !== undefined && <i>{u.step}</i>}
								{u.title}
							</b>
							<span>{u.text}</span>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}

function SceneRefused() {
	return (
		<div className="ti-refusals">
			<ul className="ti-refusals-list">
				{REFUSALS.map((req, idx) => {
					const base = 0.08 + idx * 0.18;
					return (
						<li className="ti-refusal-row" key={req}>
							<span className="ti-refusal-req ti-anim-fade" style={{ animationDelay: `${base.toFixed(2)}s` }}>
								{req}
							</span>
							<span className="ti-refusal-wire" style={{ animationDelay: `${(base + 0.14).toFixed(2)}s` }} />
							<span className="ti-refusal-stop" style={{ animationDelay: `${(base + 0.5).toFixed(2)}s` }} />
						</li>
					);
				})}
			</ul>
			<div className="ti-claude-node ti-anim-fade" style={{ '--d': '0.05s', justifyContent: 'center' } as React.CSSProperties}>
				<b>Claude</b>
				<span>Отказал в запросе</span>
			</div>
		</div>
	);
}

const FIGCAPTION =
	'Полная цепочка рекрутинговой операции и сети GTG-23003. Платная реклама на платформах Meta как минимум в девяти странах направляла лидов в Facebook Messenger, WhatsApp Business и на сайт — в диалоги с ботом Skala и живыми рекрутерами. Лиды и история переписки хранились в CRM. Параллельно приложение OneClickVisa собирало платёжные данные рекрутов и отслеживало их местоположение. В финале воронки рекрутов планировали зачислить по годовому контракту в действующие боевые части ВС РФ. Обещанный бонус $1 000 за приведённого человека побуждал рекрутов самим становиться вербовщиками.';

export default function RecruitmentPipelineViz() {
	return (
		<RecruitmentScrollyShell
			eyebrow="Интерактивная схема · GTG-23003"
			title="Реклама вакансий ведёт рекрутов к военному контракту в России"
			ariaLabel="Интерактивная схема воронки рекрутинга GTG-23003"
			items={ITEMS}
			numberedCount={NUMBERED_COUNT}
			beats={BEATS}
			figcaption={FIGCAPTION}
			autoplayMs={4600}
		>
			{(beatIdx) => {
				const scene = BEATS[beatIdx].scene;
				return (
					<div key={scene} style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
						{scene === 'ads' && <SceneAds />}
						{scene === 'chat' && <SceneChat />}
						{scene === 'bot' && <SceneBot />}
						{scene === 'human' && <SceneHuman />}
						{scene === 'app' && <SceneApp />}
						{scene === 'travel' && <SceneTravelMiniMap />}
						{scene === 'promise' && <ScenePromise />}
						{scene === 'count' && <SceneCount />}
						{scene === 'referral' && <SceneReferral />}
						{scene === 'claude' && <ClaudeConnectionsScene role="Бэк-офис" uses={CLAUDE_USES} />}
						{scene === 'refused' && <SceneRefused />}
					</div>
				);
			}}
		</RecruitmentScrollyShell>
	);
}
