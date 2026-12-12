import { useState } from 'react';

// Интерактивная карта каналов распространения весов и агентского кода:
// сравнение реальных точек контроля и архитектурных ограничений без выдуманных оценок.

interface Channel {
	id: string;
	name: string;
	examples: string;
	jurisdiction: string;
	hasOperator: string;
	anonymousPullToday: string;
	controlLayer: string;
	controlNote: string;
	tradeoff: string;
}

const CHANNELS: Channel[] = [
	{
		id: 'us-hubs',
		name: 'Американские хабы',
		examples: 'Hugging Face, GitHub',
		jurisdiction: 'Прямая зона охвата H.R. 11301',
		hasOperator: 'Да (единое юрлицо)',
		anonymousPullToday: 'Да (публичные репо и веса)',
		controlLayer: 'Слой дистрибуции и аккаунтов',
		controlNote:
			'Есть конкретный оператор, подпадающий под определение «покрытой платформы» в проекте H.R. 11301: ему можно вменить сбор данных аплоадеров и скачивающих и штраф до $50 000 за нарушение.',
		tradeoff:
			'Платформы получают журнал скачиваний, но анонимный git clone, воспроизводимые CI/CD-сборки и быстрый исследовательский pull ломаются или требуют верифицированных токенов.',
	},
	{
		id: 'foreign-hubs',
		name: 'Неамериканские хабы',
		examples: 'ModelScope, внешние зеркала',
		jurisdiction: 'Вне США (затрагиваются лишь при работе на пользователей из США)',
		hasOperator: 'Да (вне юрисдикции США)',
		anonymousPullToday: 'Зависит от площадки',
		controlLayer: 'Региональный хостинг',
		controlNote:
			'Проект распространяется на площадки в США и те, что обслуживают американских пользователей, но зарубежные репозитории не обязаны исполнять требования Минторга США для остального мира.',
		tradeoff:
			'МИД КНР и часть open-source сообщества указывают на риск фрагментации: публикация моделей и зеркал может сместиться на региональные площадки вне США.',
	},
	{
		id: 'cloud-compute',
		name: 'Облачный compute и API',
		examples: 'Azure, AWS, GCP (предложение Microsoft)',
		jurisdiction: 'Крупные облачные провайдеры',
		hasOperator: 'Да (гиперскейлеры)',
		anonymousPullToday: 'Нет (биллинг и контракты)',
		controlLayer: 'Слой вычислений (GPU-кластеры)',
		controlNote:
			'В документе от 8 декабря 2026 президент Microsoft Брэд Смит предложил банковский KYC именно на уровне облачных вычислений для клиентов, арендующих frontier-мощности.',
		tradeoff:
			'Не ломает открытые репозитории кода и опирается на уже существующий биллинг, но не покрывает локальный запуск квантизованных моделей на собственном железе.',
	},
	{
		id: 'p2p',
		name: 'Торренты, IPFS и частные зеркала',
		examples: 'BitTorrent / magnet, IPFS, частные S3-бакеты',
		jurisdiction: 'Нет единого оператора-платформы',
		hasOperator: 'Нет (децентрализованная раздача)',
		anonymousPullToday: 'Да (P2P / прямая ссылка)',
		controlLayer: 'Сырые бинарные файлы',
		controlNote:
			'Веса open-weight модели — это обычные файлы (safetensors, GGUF). При раздаче через BitTorrent или IPFS нет центрального хостинга, которому можно предъявить KYC-требования.',
		tradeoff:
			'Технические критики на Hacker News и LocalLLaMA подчёркивают этот разрыв: верификацию проходят добросовестные разработчики, а злоумышленник может забрать те же байты вне хаба.',
	},
	{
		id: 'forks',
		name: 'Форки и сторонние сборки',
		examples: 'Кейс ARTEX → форки и ARTEX PRO',
		jurisdiction: 'Уходит из-под контроля после первой утечки',
		hasOperator: 'Рассредоточено по форкам и чатам',
		anonymousPullToday: 'Да (копии вне исходного репо)',
		controlLayer: 'Пост-публикационная репликация',
		controlNote:
			'По отчётам ФБР (IC3) и Microsoft, оригинальный репозиторий ARTEX удаляли с GitHub, однако инструмент продолжил расходиться через форки, зеркала и коммерческие сборки вроде ARTEX PRO.',
		tradeoff:
			'Лог первичной публикации помогает расследователям постфактум, но сам механизм KYC не способен «отозвать» уже скопированный агентский код.',
	},
];

const css = {
	wrap: {
		margin: '1.75em 0',
		padding: '1.5rem',
		borderRadius: '12px',
		border: '1px solid var(--border)',
		background: 'var(--bg-card)',
	} as React.CSSProperties,
	eyebrow: {
		fontSize: '0.82rem',
		fontWeight: 700,
		color: 'var(--accent-light)',
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		marginBottom: '0.45rem',
	} as React.CSSProperties,
	desc: {
		fontSize: '0.88rem',
		color: 'var(--text-muted)',
		marginBottom: '1rem',
		lineHeight: 1.55,
	} as React.CSSProperties,
	tabs: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		gap: '0.45rem',
		marginBottom: '1.1rem',
	} as React.CSSProperties,
	tab: (active: boolean) =>
		({
			padding: '0.42rem 0.78rem',
			borderRadius: '8px',
			border: `1px solid ${active ? 'var(--cat-fundament)' : 'var(--border)'}`,
			background: active ? 'var(--bg-card-hover)' : 'var(--bg-secondary)',
			color: active ? 'var(--text)' : 'var(--text-secondary)',
			fontSize: '0.8rem',
			fontWeight: active ? 700 : 500,
			cursor: 'pointer',
		}) as React.CSSProperties,
	header: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		justifyContent: 'space-between',
		alignItems: 'baseline',
		gap: '0.5rem',
		marginBottom: '0.85rem',
	} as React.CSSProperties,
	name: { fontSize: '1.02rem', fontWeight: 700, color: 'var(--text)' } as React.CSSProperties,
	sub: { fontSize: '0.8rem', color: 'var(--text-muted)' } as React.CSSProperties,
	factsGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))',
		gap: '0.65rem',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	factChip: {
		padding: '0.68rem 0.85rem',
		borderRadius: '9px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	factLabel: {
		fontSize: '0.7rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.25rem',
	} as React.CSSProperties,
	factVal: {
		fontSize: '0.84rem',
		fontWeight: 600,
		color: 'var(--text)',
		lineHeight: 1.4,
	} as React.CSSProperties,
	notes: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
		gap: '0.75rem',
	} as React.CSSProperties,
	noteBox: {
		padding: '0.8rem 0.95rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		fontSize: '0.84rem',
		color: 'var(--text-secondary)',
		lineHeight: 1.55,
	} as React.CSSProperties,
	noteTitle: {
		fontSize: '0.72rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.3rem',
	} as React.CSSProperties,
};

export default function WeightDistributionBypassMap() {
	const [activeId, setActiveId] = useState<string>(CHANNELS[0].id);
	const cur = CHANNELS.find((c) => c.id === activeId) ?? CHANNELS[0];

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>🌐 Карта каналов дистрибуции весов и кода</div>
			<div style={css.desc}>
				Попереключай слои, через которые модели и агентские фреймворки реально попадают к пользователям —
				сразу видно разницу между контролем на хабе, контролем на облачном compute и P2P-раздачей файлов.
			</div>

			<div style={css.tabs} role="tablist" aria-label="Каналы дистрибуции">
				{CHANNELS.map((c) => (
					<button
						key={c.id}
						type="button"
						role="tab"
						aria-selected={c.id === cur.id}
						style={css.tab(c.id === cur.id)}
						onClick={() => setActiveId(c.id)}
					>
						{c.name}
					</button>
				))}
			</div>

			<div style={css.header}>
				<div style={css.name}>{cur.name} · {cur.examples}</div>
				<div style={css.sub}>{cur.jurisdiction}</div>
			</div>

			<div style={css.factsGrid}>
				<div style={css.factChip}>
					<div style={css.factLabel}>Есть ли оператор-платформа</div>
					<div style={css.factVal}>{cur.hasOperator}</div>
				</div>
				<div style={css.factChip}>
					<div style={css.factLabel}>Анонимный доступ сейчас</div>
					<div style={css.factVal}>{cur.anonymousPullToday}</div>
				</div>
				<div style={css.factChip}>
					<div style={css.factLabel}>Точка контроля</div>
					<div style={css.factVal}>{cur.controlLayer}</div>
				</div>
			</div>

			<div style={css.notes}>
				<div style={css.noteBox}>
					<div style={css.noteTitle}>Как работает механика</div>
					{cur.controlNote}
				</div>
				<div style={css.noteBox}>
					<div style={css.noteTitle}>Ограничение и компромисс</div>
					{cur.tradeoff}
				</div>
			</div>
		</div>
	);
}
