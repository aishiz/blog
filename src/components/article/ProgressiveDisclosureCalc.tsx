import { useState } from 'react';

// Калькулятор расхода контекста: монолитный AGENTS.md против Progressive Disclosure (agentskills.io).
// Опирается на ориентиры спецификации agentskills.io: ~100 токенов на метаданные (Discovery),
// ~1 200 токенов на тело одного скилла (при потолке до ~5 000 токенов).

const TOKENS_PER_META = 100;
const TOKENS_PER_SKILL_BODY = 1200;

function fmtK(n: number): string {
	if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
	if (n >= 10_000) return `${Math.round(n / 1000)}K`;
	if (n >= 1_000) return `${(n / 1000).toFixed(1)}K`;
	return String(n);
}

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
		gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
		gap: '0.7rem',
		marginBottom: '1rem',
	} as React.CSSProperties,
	sliderCard: {
		padding: '0.75rem 0.9rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		fontSize: '0.8rem',
		color: 'var(--text-secondary)',
	} as React.CSSProperties,
	sliderTop: {
		display: 'flex',
		justifyContent: 'space-between',
		marginBottom: '0.35rem',
		gap: '0.5rem',
	} as React.CSSProperties,
	barsBox: {
		padding: '0.9rem 1rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		marginBottom: '0.9rem',
		display: 'flex',
		flexDirection: 'column' as const,
		gap: '0.75rem',
	} as React.CSSProperties,
	barHead: {
		display: 'flex',
		justifyContent: 'space-between',
		flexWrap: 'wrap' as const,
		gap: '0.4rem',
		fontSize: '0.82rem',
		color: 'var(--text)',
		marginBottom: '0.28rem',
	} as React.CSSProperties,
	track: {
		height: '12px',
		borderRadius: '999px',
		background: 'var(--border)',
		overflow: 'hidden',
		display: 'flex',
	} as React.CSSProperties,
	statsGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
		gap: '0.65rem',
	} as React.CSSProperties,
	stat: {
		padding: '0.75rem 0.9rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	statLabel: {
		fontSize: '0.7rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.25rem',
	} as React.CSSProperties,
	statVal: {
		fontSize: '1.05rem',
		fontWeight: 800,
		color: 'var(--text)',
	} as React.CSSProperties,
	statSub: {
		fontSize: '0.74rem',
		color: 'var(--text-muted)',
		marginTop: '0.2rem',
	} as React.CSSProperties,
};

export default function ProgressiveDisclosureCalc() {
	const [totalSkills, setTotalSkills] = useState<number>(15);
	const [activeSkills, setActiveSkills] = useState<number>(1);
	const [turns, setTurns] = useState<number>(20);

	const clampedActive = Math.min(activeSkills, totalSkills);
	const monoPerTurn = totalSkills * TOKENS_PER_SKILL_BODY;
	const metaTokens = totalSkills * TOKENS_PER_META;
	const activeBodyTokens = clampedActive * TOKENS_PER_SKILL_BODY;
	const pdPerTurn = metaTokens + activeBodyTokens;

	const monoSession = monoPerTurn * turns;
	const pdSession = pdPerTurn * turns;
	const savingRatio = monoPerTurn / Math.max(pdPerTurn, 1);
	const savedTokens = monoSession - pdSession;

	const metaPct = (metaTokens / Math.max(monoPerTurn, 1)) * 100;
	const bodyPct = (activeBodyTokens / Math.max(monoPerTurn, 1)) * 100;

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>📉 Калькулятор · Монолит AGENTS.md vs Progressive Disclosure</div>
			<div style={css.desc}>
				Именно из-за этой математики Тед Цо на LKML завернул жирный корневой <code>AGENTS.md</code>.
				Ориентиры из спецификации <code>agentskills.io</code>: ~100 токенов на метаданные скилла (Discovery)
				и ~1 200 токенов на тело одного гайда.
			</div>

			<div style={css.sliders}>
				<div style={css.sliderCard}>
					<div style={css.sliderTop}>
						<span>Всего процессов в репо</span>
						<strong>{totalSkills}</strong>
					</div>
					<input
						type="range"
						min={3}
						max={30}
						step={1}
						value={totalSkills}
						onChange={(e) => setTotalSkills(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--accent)' }}
					/>
				</div>

				<div style={css.sliderCard}>
					<div style={css.sliderTop}>
						<span>Нужно на текущую задачу</span>
						<strong>{clampedActive}</strong>
					</div>
					<input
						type="range"
						min={0}
						max={Math.min(5, totalSkills)}
						step={1}
						value={clampedActive}
						onChange={(e) => setActiveSkills(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--cat-tools)' }}
					/>
				</div>

				<div style={css.sliderCard}>
					<div style={css.sliderTop}>
						<span>Ходов в агентской сессии</span>
						<strong>{turns}</strong>
					</div>
					<input
						type="range"
						min={5}
						max={40}
						step={1}
						value={turns}
						onChange={(e) => setTurns(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--cat-fundament)' }}
					/>
				</div>
			</div>

			<div style={css.barsBox}>
				<div>
					<div style={css.barHead}>
						<span>Монолитный AGENTS.md (всё грузится сразу)</span>
						<strong>{fmtK(monoPerTurn)} токенов / ход</strong>
					</div>
					<div style={css.track}>
						<div style={{ width: '100%', background: 'var(--cat-hype)' }} />
					</div>
				</div>

				<div>
					<div style={css.barHead}>
						<span>SKILL.md · Progressive Disclosure (метаданные + активные)</span>
						<strong style={{ color: 'var(--cat-tools)' }}>{fmtK(pdPerTurn)} токенов / ход</strong>
					</div>
					<div style={css.track}>
						<div
							style={{
								width: `${Math.min(100, metaPct)}%`,
								background: 'var(--cat-fundament)',
								transition: 'width 0.2s',
							}}
							title={`Discovery: ${metaTokens} токенов`}
						/>
						<div
							style={{
								width: `${Math.min(100 - Math.min(100, metaPct), bodyPct)}%`,
								background: 'var(--cat-tools)',
								transition: 'width 0.2s',
							}}
							title={`Активные SKILL.md: ${activeBodyTokens} токенов`}
						/>
					</div>
					<div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.3rem' }}>
						Синий — Discovery ({fmtK(metaTokens)} ток.) · Зелёный — активированные SKILL.md ({fmtK(activeBodyTokens)} ток.) ·{' '}
						<code>references/</code> и <code>scripts/</code> = 0 на старте.
					</div>
				</div>
			</div>

			<div style={css.statsGrid}>
				<div style={css.stat}>
					<div style={css.statLabel}>Выигрыш по контексту</div>
					<div style={{ ...css.statVal, color: 'var(--cat-tools)' }}>{savingRatio.toFixed(1)}× компактнее</div>
					<div style={css.statSub}>На каждом шаге агентского цикла</div>
				</div>
				<div style={css.stat}>
					<div style={css.statLabel}>Прокачка за {turns} ходов (монолит)</div>
					<div style={css.statVal}>{fmtK(monoSession)} токенов</div>
					<div style={css.statSub}>Без учёта кода и tool outputs</div>
				</div>
				<div style={css.stat}>
					<div style={css.statLabel}>Сэкономлено за сессию</div>
					<div style={{ ...css.statVal, color: 'var(--cat-fundament)' }}>{fmtK(savedTokens)} токенов</div>
					<div style={css.statSub}>Итого с SKILL.md: {fmtK(pdSession)} ток.</div>
				</div>
			</div>
		</div>
	);
}
