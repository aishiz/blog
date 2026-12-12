import { useState } from 'react';

// Интерактивный симулятор периметра TRACE Act (H.R. 11301):
// как проект законопроекта от 9 декабря 2026 различает роли, типы моделей и пограничные кейсы.

interface Scenario {
	id: string;
	short: string;
	title: string;
	role: 'uploader' | 'downloader' | 'gray' | 'out';
	roleLabel: string;
	requirement: string;
	penalty: string;
	retention: string;
	supportersView: string;
	criticsView: string;
}

const SCENARIOS: Scenario[] = [
	{
		id: 'base-upload',
		short: 'Аплоад базовой модели',
		title: 'Публикация open-weight модели от организации из «страны особого внимания»',
		role: 'uploader',
		roleLabel: 'Аплоадер · строгий KYC / KYB',
		requirement:
			'Для физлица — документ, удостоверяющий личность (government-issued ID); для организации — корпоративные регистрационные данные и идентификатор (EIN / бенефициарные сведения).',
		penalty: 'Платформе — до $50 000 за нарушение; пользователю за заведомо ложные данные — до $10 000.',
		retention: 'Платформа обязана вести журнал регистрации и удалять записи через 2 года после последней активности аккаунта.',
		supportersView:
			'Авторы законопроекта (Готтхаймер и Муленар) считают, что американские площадки обязаны знать, кто именно размещает на них мощные модели из недружественных юрисдикций.',
		criticsView:
			'Разработчики и Клеман Деланг (Hugging Face) предупреждают: паспортизация публикаций бьёт по открытой науке и может увести публикацию весов с американских хабов на внешние площадки.',
	},
	{
		id: 'gguf-derivative',
		short: 'Квантизация / fine-tune',
		title: 'Энтузиаст заливает GGUF-квантизацию, LoRA-дообучение, дистилляцию или мердж',
		role: 'gray',
		roleLabel: 'Производная модель · спорный периметр',
		requirement:
			'По проекту охват распространяется на производные (fine-tuned, quantized, distilled, merged), если базовая модель связана с entity of concern или превышен порог OICTS Минторга США.',
		penalty: 'Те же санкции (до $50 000 платформе / до $10 000 пользователю), но точные пороги и критерии OICTS должен утвердить в течение 1 года после вступления закона в силу.',
		retention: 'Логи загрузки и скачивания хранятся на общих основаниях (удаление через 2 года бездействия аккаунта).',
		supportersView:
			'Без охвата производных правило легко обойти: достаточно слегка дообучить или перепаковать базовую модель, чтобы вывести её из-под учёта.',
		criticsView:
			'На практике на Hugging Face лежат сотни тысяч квантизаций и мерджей. Автоматически и безошибочно доказывать «родословную» (provenance) каждого файла технически крайне сложно.',
	},
	{
		id: 'dev-download',
		short: 'Обычный pull модели',
		title: 'Разработчик скачивает покрытую open-weight модель себе на рабочую станцию',
		role: 'downloader',
		roleLabel: 'Скачивающий · обязательная регистрация',
		requirement:
			'Гос-ID в базовой версии проекта для скачивающих не требуется, но нужны имя, страна, аффилиация, подтверждённые email и телефон (и платёжные данные, если применимо).',
		penalty: 'До $10 000 для пользователя за заведомо ложные регистрационные данные; до $50 000 для платформы при отсутствии проверки.',
		retention: 'Запись о скачивании привязывается к верифицированному аккаунту и хранится до истечения 2 лет неактивности.',
		supportersView:
			'Создаёт аудиторский след: если инструмент всплывёт в атаке на критическую инфраструктуру, расследователи не останутся «в темноте».',
		criticsView:
			'Исчезает анонимный pull, которым пользуются исследователи, студенты и команды безопасности; сбор телефонов и имён создаёт крупную базу персональных данных — лакомую цель для утечек.',
	},
	{
		id: 'cicd-pull',
		short: 'CI/CD и Docker',
		title: 'Автоматический пайплайн (GitHub Actions, vLLM, Ollama) тянет веса без входа в браузер',
		role: 'gray',
		roleLabel: 'Автоматизация · трение в инфраструктуре',
		requirement:
			'Анонимные HTTP-запросы и публичный git clone для покрытых репозиториев перестают работать: каждому раннеру потребуется токен верифицированного аккаунта или организации.',
		penalty: 'Ответственность за пропуск неавторизованного скачивания ложится на хостинг-платформу (до $50 000 за нарушение).',
		retention: 'Каждое скачивание через API/токен логируется под конкретной учётной записью.',
		supportersView:
			'Корпоративный софт и облака уже живут на токенах и учёте доступа — перевести загрузку чувствительных моделей на авторизованный доступ реально.',
		criticsView:
			'На Hacker News и в инженерных тредах указывают: сломаются тысячи воспроизводимых сборок, бенчмарков и исследовательских скриптов, а мелкие команды получат лишнюю бюрократию.',
	},
	{
		id: 'cyber-agent',
		short: 'Автономный кибер-агент',
		title: 'Репозиторий с LLM-агентом для автоматизированного пентеста и атак (кейс ARTEX)',
		role: 'uploader',
		roleLabel: 'Основная мишень законопроекта',
		requirement:
			'Прямое попадание в фокус H.R. 11301: автономные агенты и киберинструменты, связанные с «иностранными противниками» или превышающие порог возможностей.',
		penalty: 'Полный периметр контроля на платформах США (до $50 000 платформе / до $10 000 за фальсификацию данных).',
		retention: 'Журналы загрузок и скачиваний доступны в рамках законных запросов расследователей.',
		supportersView:
			'Именно отчёты Microsoft и ФБР (IC3) про фреймворк ARTEX стали поводом для билля: такие агенты сжимают атаку с недель до минут и часов.',
		criticsView:
			'Сам кейс ARTEX показывает предел меры: оригинальный репо удалили с GitHub, но форки, зеркала и коммерческие сборки (ARTEX PRO) продолжили распространяться.',
	},
	{
		id: 'regular-lib',
		short: 'Обычный код на GitHub',
		title: 'Веб-фреймворк, утилита на Python или маленькая учебная нейросеть',
		role: 'out',
		roleLabel: 'Вне целевого периметра',
		requirement:
			'Законопроект не нацелен на весь опенсорс подряд: под KYC попадают только покрытые модели, агенты и киберинструменты по списку стран или порогам Минторга США.',
		penalty: 'Прямых требований KYC для обычных библиотек нет — пока платформа сама не ошибётся с классификацией.',
		retention: 'Стандартные правила платформы без дополнительных реестров TRACE Act.',
		supportersView:
			'Узкий фокус на высокорисковых моделях и киберинструментах позволяет не трогать 99% обычной open-source разработки.',
		criticsView:
			'Опасение сообщества — «перестраховка платформ» (over-compliance): если граница задана широко и грозит штрафом $50 000, хостингам проще включить проверку для всех подряд.',
	},
];

const ROLE_COLORS: Record<Scenario['role'], string> = {
	uploader: 'var(--cat-hype)',
	downloader: 'var(--accent)',
	gray: 'var(--accent-yellow)',
	out: 'var(--cat-tools)',
};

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
		marginBottom: '1.15rem',
	} as React.CSSProperties,
	tab: (active: boolean) =>
		({
			padding: '0.42rem 0.78rem',
			borderRadius: '8px',
			border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
			background: active ? 'var(--accent-glow)' : 'var(--bg-secondary)',
			color: active ? 'var(--text)' : 'var(--text-secondary)',
			fontSize: '0.8rem',
			fontWeight: active ? 700 : 500,
			cursor: 'pointer',
			transition: 'border-color 0.15s ease, background 0.15s ease',
		}) as React.CSSProperties,
	headRow: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: '0.6rem',
		marginBottom: '0.9rem',
		paddingBottom: '0.75rem',
		borderBottom: '1px solid var(--border)',
	} as React.CSSProperties,
	scenTitle: {
		fontSize: '0.98rem',
		fontWeight: 700,
		color: 'var(--text)',
		lineHeight: 1.4,
		flex: '1 1 280px',
	} as React.CSSProperties,
	badge: (role: Scenario['role']) =>
		({
			padding: '0.24rem 0.68rem',
			borderRadius: '999px',
			fontSize: '0.72rem',
			fontWeight: 700,
			border: `1px solid ${ROLE_COLORS[role]}`,
			color: ROLE_COLORS[role],
			background: 'var(--bg-secondary)',
			whiteSpace: 'nowrap' as const,
		}) as React.CSSProperties,
	grid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
		gap: '0.75rem',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	box: {
		padding: '0.8rem 0.95rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	boxLabel: {
		fontSize: '0.72rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.35rem',
	} as React.CSSProperties,
	boxText: {
		fontSize: '0.84rem',
		color: 'var(--text-secondary)',
		lineHeight: 1.55,
	} as React.CSSProperties,
	debateGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
		gap: '0.75rem',
	} as React.CSSProperties,
	debateCard: (borderVar: string) =>
		({
			padding: '0.82rem 0.95rem',
			borderRadius: '10px',
			background: 'var(--bg-secondary)',
			borderLeft: `3px solid ${borderVar}`,
		}) as React.CSSProperties,
};

export default function TraceActScopeSim() {
	const [selectedId, setSelectedId] = useState<string>(SCENARIOS[0].id);
	const cur = SCENARIOS.find((s) => s.id === selectedId) ?? SCENARIOS[0];

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>🪪 Интерактив · Кого и как задевает H.R. 11301</div>
			<div style={css.desc}>
				Выбери сценарий, чтобы посмотреть требования проекта TRACE Act (по состоянию на декабрь 2026),
				ответственность и ключевые аргументы обеих сторон.
			</div>

			<div style={css.tabs} role="tablist" aria-label="Сценарии TRACE Act">
				{SCENARIOS.map((s) => (
					<button
						key={s.id}
						type="button"
						role="tab"
						aria-selected={s.id === cur.id}
						style={css.tab(s.id === cur.id)}
						onClick={() => setSelectedId(s.id)}
					>
						{s.short}
					</button>
				))}
			</div>

			<div style={css.headRow}>
				<div style={css.scenTitle}>{cur.title}</div>
				<span style={css.badge(cur.role)}>{cur.roleLabel}</span>
			</div>

			<div style={css.grid}>
				<div style={css.box}>
					<div style={css.boxLabel}>Что требует проект</div>
					<div style={css.boxText}>{cur.requirement}</div>
				</div>
				<div style={css.box}>
					<div style={css.boxLabel}>Штрафы и регулятор</div>
					<div style={css.boxText}>{cur.penalty}</div>
				</div>
				<div style={css.box}>
					<div style={css.boxLabel}>Логи и хранение</div>
					<div style={css.boxText}>{cur.retention}</div>
				</div>
			</div>

			<div style={css.debateGrid}>
				<div style={css.debateCard('var(--cat-fundament)')}>
					<div style={{ ...css.boxLabel, color: 'var(--cat-fundament)' }}>Логика сторонников</div>
					<div style={css.boxText}>{cur.supportersView}</div>
				</div>
				<div style={css.debateCard('var(--cat-hype)')}>
					<div style={{ ...css.boxLabel, color: 'var(--cat-hype)' }}>Аргумент критиков</div>
					<div style={css.boxText}>{cur.criticsView}</div>
				</div>
			</div>
		</div>
	);
}
