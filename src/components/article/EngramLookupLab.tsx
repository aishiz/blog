import { useState } from 'react';

// Интерактивный тренажёр DeepSeek Engram:
// 1) Пошаговая трасса O(1) N-gram lookup с контекстным гейтом α_t;
// 2) Интерактивная U-кривая распределения разреженного бюджета (Engram vs MoE).

interface TraceCase {
	id: string;
	label: string;
	rawTokens: string[];
	canonical: string[];
	ngrams: string[];
	hashes: string[];
	gateAlpha: number;
	verdict: string;
	why: string;
}

const TRACE_CASES: TraceCase[] = [
	{
		id: 'entity',
		label: '«Принцесса Уэльская»',
		rawTokens: ['«', 'Принцесса', 'Уэль', 'ская', '»'],
		canonical: ['принцесса', 'уэль', 'ская'],
		ngrams: ['(принцесса, уэль)', '(принцесса, уэль, ская)'],
		hashes: ['h₁ → #4 812 039', 'h₂ → #9 104 221', 'h₃ → #1 337 804'],
		gateAlpha: 0.92,
		verdict: 'Гейт открыт (αₜ = 0.92) · готовый вектор сущности',
		why: 'Устойчивая многотокенная сущность. Вместо того чтобы жечь 3–4 ранних слоя на сборку «кто такая Принцесса Уэльская», Engram за O(1) вытаскивает готовый эмбеддинг из RAM.',
	},
	{
		id: 'code',
		label: 'def forward(self, x):',
		rawTokens: ['def', ' forward', '(', 'self', ',', ' x', '):'],
		canonical: ['def', 'forward', '(', 'self'],
		ngrams: ['(def, forward)', '(forward, (, self)'],
		hashes: ['h₁ → #2 041 912', 'h₂ → #7 654 118', 'h₃ → #5 902 441'],
		gateAlpha: 0.87,
		verdict: 'Гейт открыт (αₜ = 0.87) · шаблонный синтаксис',
		why: 'Частый идиоматический паттерн PyTorch. Хэш-таблица закрывает локальный синтаксис прямо на 2-м слое, освобождая MoE-экспертов и attention для архитектуры самой нейросети.',
	},
	{
		id: 'polysemy',
		label: '«Банк на берегу реки»',
		rawTokens: ['Банк', ' на', ' берегу', ' реки'],
		canonical: ['банк', 'на', 'берегу'],
		ngrams: ['(банк, на)', '(банк, на, берегу)'],
		hashes: ['h₁ → #8 119 405 (коллизия: «финансовый банк»)', 'h₂ → #3 440 019'],
		gateAlpha: 0.14,
		verdict: 'Гейт приглушён (αₜ = 0.14) · шум отфильтрован',
		why: 'Из-за полисемии или хэш-коллизии из таблицы приехал вектор про «финансовый банк». Скрытое состояние hₜ из раннего слоя не совпадает с ключом W_K·eₜ, и сигмоида αₜ гасит ложный lookup почти в ноль.',
	},
];

// Аппроксимация U-кривой из закона распределения разреженности DeepSeek Engram
// (оптимум 20–25% параметров в Engram, 75–80% в MoE).
function uCurveDeltaLoss(engramPct: number): number {
	// минимум в районе 22.5%
	const opt = 22.5;
	const diff = (engramPct - opt) / 22.5;
	return Number((0.042 * diff * diff).toFixed(4));
}

function allocationZone(pct: number): { label: string; color: string; desc: string } {
	if (pct < 15) {
		return {
			label: 'Недохват памяти (< 15%)',
			color: 'var(--accent-yellow)',
			desc: 'Почти весь бюджет отдан MoE. Модель снова тратит ранние слои и FLOPs на реконструкцию устойчивых словосочетаний и словарных фактов.',
		};
	}
	if (pct <= 27) {
		return {
			label: 'Оптимум U-кривой (20–25%)',
			color: 'var(--cat-tools)',
			desc: 'Зона минимума валидационного лосса из статьи DeepSeek: 20–25% разреженного бюджета уходит в O(1) память Engram, а 75–80% остаётся MoE для рассуждений.',
		};
	}
	return {
		label: 'Голодание вычислений (> 27%)',
		color: 'var(--cat-hype)',
		desc: 'Слишком большая доля бюджета ушла в статические таблицы — MoE-костяку не хватает экспертов для композиционной логики и сложных выводов.',
	};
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
	tabs: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		gap: '0.45rem',
		marginBottom: '1rem',
	} as React.CSSProperties,
	tab: (active: boolean) =>
		({
			padding: '0.42rem 0.8rem',
			borderRadius: '8px',
			border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
			background: active ? 'var(--accent-glow)' : 'var(--bg-secondary)',
			color: active ? 'var(--text)' : 'var(--text-secondary)',
			fontSize: '0.8rem',
			fontWeight: active ? 700 : 500,
			cursor: 'pointer',
		}) as React.CSSProperties,
	pipeGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))',
		gap: '0.65rem',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	stage: {
		padding: '0.75rem 0.88rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	stageNum: {
		fontSize: '0.68rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.35rem',
	} as React.CSSProperties,
	chips: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		gap: '0.3rem',
	} as React.CSSProperties,
	chip: {
		padding: '0.18rem 0.48rem',
		borderRadius: '6px',
		background: 'var(--bg-card)',
		border: '1px solid var(--border-light)',
		fontSize: '0.75rem',
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		color: 'var(--text)',
	} as React.CSSProperties,
	gateBox: {
		padding: '0.85rem 1rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		marginBottom: '1.15rem',
	} as React.CSSProperties,
	barTrack: {
		height: '10px',
		borderRadius: '999px',
		background: 'var(--border)',
		overflow: 'hidden',
		margin: '0.45rem 0',
	} as React.CSSProperties,
	divider: {
		borderTop: '1px solid var(--border)',
		paddingTop: '1rem',
	} as React.CSSProperties,
	allocHead: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		justifyContent: 'space-between',
		alignItems: 'center',
		gap: '0.5rem',
		marginBottom: '0.6rem',
	} as React.CSSProperties,
	splitBar: {
		display: 'flex',
		height: '14px',
		borderRadius: '999px',
		overflow: 'hidden',
		border: '1px solid var(--border)',
		margin: '0.6rem 0',
	} as React.CSSProperties,
};

export default function EngramLookupLab() {
	const [caseId, setCaseId] = useState<string>(TRACE_CASES[0].id);
	const [engramPct, setEngramPct] = useState<number>(22);

	const cur = TRACE_CASES.find((c) => c.id === caseId) ?? TRACE_CASES[0];
	const zone = allocationZone(engramPct);
	const extraLoss = uCurveDeltaLoss(engramPct);

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>📚 Тренажёр Engram · O(1) lookup, гейт и U-кривая</div>
			<div style={css.desc}>
				Посмотри, как хэш-таблица в CPU RAM достаёт статическую память по ID токенов и как контекстный
				гейт αₜ решает, впускать ли вектор в residual stream.
			</div>

			<div style={css.tabs} role="tablist" aria-label="Примеры Engram">
				{TRACE_CASES.map((c) => (
					<button
						key={c.id}
						type="button"
						role="tab"
						aria-selected={c.id === cur.id}
						style={css.tab(c.id === cur.id)}
						onClick={() => setCaseId(c.id)}
					>
						{c.label}
					</button>
				))}
			</div>

			<div style={css.pipeGrid}>
				<div style={css.stage}>
					<div style={css.stageNum}>1. Сжатие словаря (−23%)</div>
					<div style={css.chips}>
						{cur.canonical.map((t, i) => (
							<span key={i} style={css.chip}>
								{t}
							</span>
						))}
					</div>
				</div>
				<div style={css.stage}>
					<div style={css.stageNum}>2. Суффиксные N-граммы</div>
					<div style={css.chips}>
						{cur.ngrams.map((g, i) => (
							<span key={i} style={css.chip}>
								{g}
							</span>
						))}
					</div>
				</div>
				<div style={css.stage}>
					<div style={css.stageNum}>3. Multi-head хэш → DRAM prefetch</div>
					<div style={css.chips}>
						{cur.hashes.map((h, i) => (
							<span key={i} style={css.chip}>
								{h}
							</span>
						))}
					</div>
				</div>
			</div>

			<div style={css.gateBox}>
				<div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.84rem' }}>
					<strong style={{ color: 'var(--text)' }}>{cur.verdict}</strong>
					<span style={{ color: 'var(--text-muted)', fontFamily: 'ui-monospace, monospace' }}>
						αₜ = σ(RMSNorm(hₜ)ᵀ·RMSNorm(W_K·eₜ) / √d)
					</span>
				</div>
				<div style={css.barTrack}>
					<div
						style={{
							width: `${Math.round(cur.gateAlpha * 100)}%`,
							height: '100%',
							borderRadius: '999px',
							background: cur.gateAlpha > 0.5 ? 'var(--cat-tools)' : 'var(--cat-hype)',
							transition: 'width 0.25s ease',
						}}
					/>
				</div>
				<div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{cur.why}</div>
			</div>

			<div style={css.divider}>
				<div style={css.allocHead}>
					<div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text)' }}>
						Закон U-кривой: доля разреженного бюджета в Engram —{' '}
						<span style={{ color: zone.color }}>{engramPct}%</span> (MoE: {100 - engramPct}%)
					</div>
					<span
						style={{
							fontSize: '0.74rem',
							fontWeight: 700,
							color: zone.color,
							padding: '0.18rem 0.6rem',
							borderRadius: '999px',
							border: `1px solid ${zone.color}`,
							background: 'var(--bg-secondary)',
						}}
					>
						{zone.label}
					</span>
				</div>

				<input
					type="range"
					min={0}
					max={55}
					step={1}
					value={engramPct}
					onChange={(e) => setEngramPct(Number(e.target.value))}
					aria-label="Процент разреженного бюджета в Engram"
					style={{ width: '100%', accentColor: 'var(--accent)' }}
				/>

				<div style={css.splitBar}>
					<div style={{ width: `${engramPct}%`, background: 'var(--accent)', transition: 'width 0.15s ease' }} />
					<div style={{ width: `${100 - engramPct}%`, background: 'var(--cat-fundament)', transition: 'width 0.15s ease' }} />
				</div>

				<div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.55rem' }}>
					<span>Engram (O(1) память): {engramPct}%</span>
					<span>Отклонение от минимума U-кривой: +{extraLoss.toFixed(4)} усл. loss</span>
					<span>MoE (вычисления): {100 - engramPct}%</span>
				</div>

				<div style={{ fontSize: '0.83rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{zone.desc}</div>
			</div>
		</div>
	);
}
