import { useState } from 'react';

// Калькулятор архитектуры онлайн-оценки агентских сессий в проде:
// опирается на опубликованные ориентиры Grafana Labs (декабрь 2026):
// - генеративный LLM-судья: ~4.5 с/сессия (база 1.0× по стоимости);
// - Gavel-1 / Gavel-1 Flash (5B): ~1.1 с/сессия (>4× быстрее, ~0.25× стоимости hosted или self-host без API-чека);
// - Gavel-1 Nano (2B): сверхбыстрый, но пропускает ~45% сломанных сессий как pass.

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
	sliders: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
		gap: '0.7rem',
		marginBottom: '1rem',
	} as React.CSSProperties,
	card: {
		padding: '0.78rem 0.92rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	top: {
		display: 'flex',
		justifyContent: 'space-between',
		fontSize: '0.8rem',
		color: 'var(--text-secondary)',
		marginBottom: '0.35rem',
	} as React.CSSProperties,
	grid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))',
		gap: '0.75rem',
	} as React.CSSProperties,
	stratTitle: {
		fontSize: '0.88rem',
		fontWeight: 700,
		color: 'var(--text)',
		marginBottom: '0.25rem',
	} as React.CSSProperties,
	stratSub: {
		fontSize: '0.74rem',
		color: 'var(--text-muted)',
		marginBottom: '0.65rem',
	} as React.CSSProperties,
	metricRow: {
		display: 'flex',
		justifyContent: 'space-between',
		fontSize: '0.78rem',
		color: 'var(--text-secondary)',
		padding: '0.26rem 0',
		borderTop: '1px solid var(--border)',
	} as React.CSSProperties,
	note: {
		marginTop: '0.75rem',
		fontSize: '0.75rem',
		color: 'var(--text-muted)',
		lineHeight: 1.5,
	} as React.CSSProperties,
};

function fmtNum(n: number): string {
	return Math.round(n).toLocaleString('ru-RU');
}

export default function EvalCascadePlanner() {
	const [sessionsPerDay, setSessionsPerDay] = useState<number>(20000);
	const [issueRatePct, setIssueRatePct] = useState<number>(12);

	const brokenPerDay = (sessionsPerDay * issueRatePct) / 100;

	// Стратегия 1: генеративный LLM-судья на 100% сессий
	const genComputeHours = (sessionsPerDay * 4.5) / 3600;
	// Стратегия 2: Gavel-1 Flash (5B) на 100% + глубокий LLM-разбор только эскалированных (fail+partial)
	const flashHours = (sessionsPerDay * 1.1) / 3600;
	const cascadeRelCostPct = Math.round((0.25 + (issueRatePct / 100) * 1.0) * 100);
	// Стратегия 3: только Gavel-1 Nano (2B) — ~45% сломанных сессий просочатся как pass (по предупреждению Grafana)
	const nanoMissedPerDay = brokenPerDay * 0.45;

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>⚖️ Планировщик · Каскад оценки прод-сессий</div>
			<div style={css.desc}>
				Покрути объём трафика и долю проблемных сессий: сравни три схемы на опубликованных ориентирах
				Grafana Labs (1.1 с vs 4.5 с на сессию, четверть стоимости и ~45% пропусков у Nano).
			</div>

			<div style={css.sliders}>
				<div style={css.card}>
					<div style={css.top}>
						<span>Сессий агента в день</span>
						<strong>{fmtNum(sessionsPerDay)}</strong>
					</div>
					<input
						type="range"
						min={1000}
						max={100000}
						step={1000}
						value={sessionsPerDay}
						onChange={(e) => setSessionsPerDay(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--accent)' }}
					/>
				</div>

				<div style={css.card}>
					<div style={css.top}>
						<span>Доля сбоев (fail + partial)</span>
						<strong>{issueRatePct}% ({fmtNum(brokenPerDay)}/день)</strong>
					</div>
					<input
						type="range"
						min={2}
						max={30}
						step={1}
						value={issueRatePct}
						onChange={(e) => setIssueRatePct(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--cat-hype)' }}
					/>
				</div>
			</div>

			<div style={css.grid}>
				<div style={{ ...css.card, borderTop: '3px solid var(--cat-hype)' }}>
					<div style={css.stratTitle}>1. Генеративный LLM-судья на всё</div>
					<div style={css.stratSub}>Текстовый промпт-судья на 100% трафика</div>
					<div style={css.metricRow}>
						<span>Задержка / вердикт</span>
						<strong>~4.5 с</strong>
					</div>
					<div style={css.metricRow}>
						<span>Время оценки / день</span>
						<strong>{genComputeHours.toFixed(1)} ч</strong>
					</div>
					<div style={css.metricRow}>
						<span>Относительная цена</span>
						<strong>100% (база)</strong>
					</div>
					<div style={css.metricRow}>
						<span>Приватность логов</span>
						<strong>Внешний API</strong>
					</div>
				</div>

				<div style={{ ...css.card, borderTop: '3px solid var(--cat-tools)' }}>
					<div style={css.stratTitle}>2. Каскад: Gavel-1 Flash → эскалация</div>
					<div style={css.stratSub}>5B Apache 2.0 на 100% + разбор {issueRatePct}% сбоев</div>
					<div style={css.metricRow}>
						<span>Задержка 1-й ступени</span>
						<strong style={{ color: 'var(--cat-tools)' }}>~1.1 с (&gt;4× быстрее)</strong>
					</div>
					<div style={css.metricRow}>
						<span>Время 1-й ступени / день</span>
						<strong>{flashHours.toFixed(1)} ч</strong>
					</div>
					<div style={css.metricRow}>
						<span>Цена (hosted + эскалация)</span>
						<strong style={{ color: 'var(--cat-tools)' }}>~{cascadeRelCostPct}% от базы</strong>
					</div>
					<div style={css.metricRow}>
						<span>Self-host опция</span>
						<strong>Локально, 0 API-чека</strong>
					</div>
				</div>

				<div style={{ ...css.card, borderTop: '3px solid var(--accent-yellow)' }}>
					<div style={css.stratTitle}>3. Только Gavel-1 Nano (2B)</div>
					<div style={css.stratSub}>Дешёвый быстрый фильтр без 2-й ступени</div>
					<div style={css.metricRow}>
						<span>JudgeBench (Grafana)</span>
						<strong>37.7 (vs 64.2 у Flash)</strong>
					</div>
					<div style={css.metricRow}>
						<span>Пропуск брака (false pass)</span>
						<strong style={{ color: 'var(--cat-hype)' }}>~45% сломанных</strong>
					</div>
					<div style={css.metricRow}>
						<span>Уйдёт мимо радара / день</span>
						<strong style={{ color: 'var(--cat-hype)' }}>~{fmtNum(nanoMissedPerDay)} сбоев</strong>
					</div>
					<div style={css.metricRow}>
						<span>Когда уместен</span>
						<strong>Только грубый triage</strong>
					</div>
				</div>
			</div>

			<div style={css.note}>
				Оценка опирается на ориентиры из анонса Grafana Labs (декабрь 2026): ~1.1 с и ~0.25× стоимости на
				сессию для Gavel-1 против ~4.5 с у генеративного LLM-судьи; при локальном запуске Gavel-1 Flash (Apache
				2.0) стоимость 1-й ступени определяется только загрузкой собственного GPU.
			</div>
		</div>
	);
}
