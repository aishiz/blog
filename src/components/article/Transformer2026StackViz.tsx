import { useState } from 'react';

// Интерактивный сравнитель 40-слойной архитектуры:
// Dense 2023 vs MoE 2024 vs Гибрид 2026 (геометрия Qwen4-35B-A3B: 30× Gated DeltaNet + 10× QSA + MoE + Layer-2 Engram).

type ArchId = 'dense' | 'moe24' | 'hybrid26';

interface ArchSpec {
	id: ArchId;
	label: string;
	subtitle: string;
	totalParams: string;
	activeParams: string;
	attnLayers: number;
	linearLayers: number;
	kvHeads: number;
	headDim: number;
	linearVHeads: number;
	linearDim: number;
	engramGbRam: number;
	summary: string;
}

const ARCHS: ArchSpec[] = [
	{
		id: 'dense',
		label: 'Dense 2023',
		subtitle: '40× Full GQA + плотный FFN',
		totalParams: '35B (все в VRAM)',
		activeParams: '35B / токен',
		attnLayers: 40,
		linearLayers: 0,
		kvHeads: 8,
		headDim: 128,
		linearVHeads: 0,
		linearDim: 0,
		engramGbRam: 0,
		summary:
			'Классика до эпохи разреженности: каждый токен активирует все 35B весов, а KV-кэш копится во всех 40 слоях и быстро забивает видеопамять.',
	},
	{
		id: 'moe24',
		label: 'MoE 2024',
		subtitle: '40× Full GQA + MoE (256 экспертов, 8+1 активных)',
		totalParams: '35B (все в VRAM)',
		activeParams: '~3B / токен',
		attnLayers: 40,
		linearLayers: 0,
		kvHeads: 2,
		headDim: 256,
		linearVHeads: 0,
		linearDim: 0,
		engramGbRam: 0,
		summary:
			'MoE резко удешевил вычисления (3B активных вместо 35B), но attention не тронули: KV-кэш по-прежнему растёт во всех 40 слоях, а факты хранятся в HBM.',
	},
	{
		id: 'hybrid26',
		label: 'Гибрид 2026 (Qwen4-35B-A3B)',
		subtitle: '10× [3× Gated DeltaNet + 1× QSA] + MoE + 20B Engram на слое 2',
		totalParams: '56.8B (~35B MoE + 20.5B Engram + MTP)',
		activeParams: '~3B (+ 16 строк lookup)',
		attnLayers: 10,
		linearLayers: 30,
		kvHeads: 2,
		headDim: 256,
		linearVHeads: 32,
		linearDim: 128,
		engramGbRam: 20.5, // при INT8/FP8 ~20.5 GB в CPU DRAM
		summary:
			'Три оси разреженности вместе: MoE режет FLOPs, 30 слоёв Gated DeltaNet заменяют KV-кэш на 30 МБ фиксированного состояния, а 20B таблица Engram живёт в обычной RAM.',
	},
];

const CONTEXT_STEPS = [4096, 32768, 131072, 262144, 524288, 1048576];

function fmtCtx(n: number): string {
	if (n >= 1048576) return '1M';
	return `${Math.round(n / 1024)}K`;
}

function fmtMemGb(gb: number): string {
	if (gb < 0.1) return `${Math.round(gb * 1024)} МБ`;
	if (gb < 10) return `${gb.toFixed(2)} ГБ`;
	return `${gb.toFixed(1)} ГБ`;
}

function calcStateMemoryGb(spec: ArchSpec, ctxTokens: number) {
	// BF16 = 2 bytes per element. KV cache per token per attn layer = 2 (K&V) * kvHeads * headDim * 2 bytes
	const kvBytes = spec.attnLayers * 2 * spec.kvHeads * spec.headDim * 2 * ctxTokens;
	// Gated DeltaNet recurrent state per layer = linearVHeads * linearDim * linearDim * 2 bytes (BF16)
	const recBytes = spec.linearLayers * spec.linearVHeads * spec.linearDim * spec.linearDim * 2;
	const gb = 1024 ** 3;
	return {
		kvGb: kvBytes / gb,
		recGb: recBytes / gb,
		totalGb: (kvBytes + recBytes) / gb,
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
			padding: '0.45rem 0.82rem',
			borderRadius: '8px',
			border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
			background: active ? 'var(--accent-glow)' : 'var(--bg-secondary)',
			color: active ? 'var(--text)' : 'var(--text-secondary)',
			fontSize: '0.8rem',
			fontWeight: active ? 700 : 500,
			cursor: 'pointer',
		}) as React.CSSProperties,
	sliderRow: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		alignItems: 'center',
		justifyContent: 'space-between',
		gap: '0.75rem',
		padding: '0.8rem 1rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		marginBottom: '1rem',
	} as React.CSSProperties,
	stackWrap: {
		padding: '0.85rem 1rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		marginBottom: '1rem',
	} as React.CSSProperties,
	stackTitle: {
		fontSize: '0.74rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.6rem',
		display: 'flex',
		justifyContent: 'space-between',
		flexWrap: 'wrap' as const,
		gap: '0.4rem',
	} as React.CSSProperties,
	layersRow: {
		display: 'grid',
		gridTemplateColumns: 'repeat(40, minmax(0, 1fr))',
		gap: '2px',
		height: '38px',
		alignItems: 'end',
		marginBottom: '0.6rem',
	} as React.CSSProperties,
	legend: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		gap: '0.85rem',
		fontSize: '0.75rem',
		color: 'var(--text-secondary)',
	} as React.CSSProperties,
	dot: (bg: string) =>
		({
			display: 'inline-block',
			width: '9px',
			height: '9px',
			borderRadius: '3px',
			background: bg,
			marginRight: '0.35rem',
			verticalAlign: 'middle',
		}) as React.CSSProperties,
	statsGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
		gap: '0.65rem',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	statCard: {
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
	summary: {
		padding: '0.8rem 0.95rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		borderLeft: '3px solid var(--cat-fundament)',
		fontSize: '0.84rem',
		color: 'var(--text-secondary)',
		lineHeight: 1.55,
	} as React.CSSProperties,
};

export default function Transformer2026StackViz() {
	const [archId, setArchId] = useState<ArchId>('hybrid26');
	const [ctxIdx, setCtxIdx] = useState<number>(5); // 1M tokens по умолчанию — сразу виден масштаб

	const spec = ARCHS.find((a) => a.id === archId) ?? ARCHS[2];
	const ctxTokens = CONTEXT_STEPS[ctxIdx];
	const mem = calcStateMemoryGb(spec, ctxTokens);
	const denseRef = calcStateMemoryGb(ARCHS[0], ctxTokens);
	const ratio = denseRef.totalGb / Math.max(mem.totalGb, 0.0001);

	const layers = Array.from({ length: 40 }, (_, i) => {
		const isEngramHook = spec.id === 'hybrid26' && i === 1; // Layer 2 (0-indexed: 1)
		const isAttn = spec.id !== 'hybrid26' ? true : (i + 1) % 4 === 0;
		return { idx: i + 1, isAttn, isEngramHook };
	});

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>🏗️ Интерактив · 40 слоёв: Dense 2023 vs MoE 2024 vs Гибрид 2026</div>
			<div style={css.desc}>
				Переключай поколения архитектуры и двигай длину контекста до 1M токенов (расчёт BF16, батч = 1,
				геометрия слоёв по спецификации Qwen4-35B-A3B).
			</div>

			<div style={css.tabs} role="tablist" aria-label="Поколение архитектуры">
				{ARCHS.map((a) => (
					<button
						key={a.id}
						type="button"
						role="tab"
						aria-selected={a.id === spec.id}
						style={css.tab(a.id === spec.id)}
						onClick={() => setArchId(a.id)}
					>
						{a.label}
					</button>
				))}
			</div>

			<div style={css.sliderRow}>
				<div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text)' }}>
					Длина контекста: <span style={{ color: 'var(--accent-light)' }}>{fmtCtx(ctxTokens)} токенов</span>
				</div>
				<div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flex: '1 1 220px', maxWidth: '340px' }}>
					<span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>4K</span>
					<input
						type="range"
						min={0}
						max={CONTEXT_STEPS.length - 1}
						step={1}
						value={ctxIdx}
						onChange={(e) => setCtxIdx(Number(e.target.value))}
						aria-label="Длина контекста"
						style={{ flex: 1, accentColor: 'var(--accent)' }}
					/>
					<span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>1M</span>
				</div>
			</div>

			<div style={css.stackWrap}>
				<div style={css.stackTitle}>
					<span>Карта 40 слоёв декодера</span>
					<span style={{ color: 'var(--text-secondary)', textTransform: 'none', fontWeight: 500 }}>
						{spec.subtitle}
					</span>
				</div>
				<div style={css.layersRow} aria-label="40 слоёв модели">
					{layers.map((l) => {
						const bg = l.isEngramHook
							? 'var(--accent)'
							: l.isAttn
								? 'var(--cat-models)'
								: 'var(--cat-fundament)';
						const h = l.isEngramHook ? '100%' : l.isAttn ? '86%' : '62%';
						return (
							<div
								key={l.idx}
								title={`Слой ${l.idx}: ${
									l.isEngramHook
										? 'Gated DeltaNet + 20B Engram lookup'
										: l.isAttn
											? 'Full / Sparse Attention (KV-кэш)'
											: 'Gated DeltaNet (состояние S_t = 1 МБ)'
								}`}
								style={{
									height: h,
									borderRadius: '3px 3px 1px 1px',
									background: bg,
									opacity: l.isEngramHook ? 1 : 0.9,
								}}
							/>
						);
					})}
				</div>
				<div style={css.legend}>
					<span>
						<span style={css.dot('var(--cat-models)')} />
						Attention с KV-кэшем ({spec.attnLayers} слоёв)
					</span>
					<span>
						<span style={css.dot('var(--cat-fundament)')} />
						Gated DeltaNet ({spec.linearLayers} слоёв, O(1) память)
					</span>
					{spec.id === 'hybrid26' && (
						<span>
							<span style={css.dot('var(--accent)')} />
							Слой 2: Engram N-gram lookup (20.48B в CPU RAM)
						</span>
					)}
				</div>
			</div>

			<div style={css.statsGrid}>
				<div style={css.statCard}>
					<div style={css.statLabel}>Память контекста (KV + Sₜ)</div>
					<div style={{ ...css.statVal, color: spec.id === 'hybrid26' ? 'var(--cat-tools)' : 'var(--text)' }}>
						{fmtMemGb(mem.totalGb)}
					</div>
					<div style={css.statSub}>
						{spec.linearLayers > 0
							? `KV: ${fmtMemGb(mem.kvGb)} · DeltaNet: ${fmtMemGb(mem.recGb)} (константа)`
							: `100% линейно растущий KV-кэш`}
					</div>
				</div>
				<div style={css.statCard}>
					<div style={css.statLabel}>Активные веса / токен</div>
					<div style={css.statVal}>{spec.activeParams}</div>
					<div style={css.statSub}>Всего: {spec.totalParams}</div>
				</div>
				<div style={css.statCard}>
					<div style={css.statLabel}>Экономия памяти к Dense 2023</div>
					<div style={{ ...css.statVal, color: 'var(--cat-fundament)' }}>
						{spec.id === 'dense' ? '1.0× (база)' : `${ratio.toFixed(1)}× меньше`}
					</div>
					<div style={css.statSub}>
						{spec.engramGbRam > 0
							? `+ 20B таблица Engram в дешёвой RAM`
							: `Все параметры обязаны жить в VRAM`}
					</div>
				</div>
			</div>

			<div style={css.summary}>{spec.summary}</div>
		</div>
	);
}
