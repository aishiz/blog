import { useState } from 'react';

// Живая матричная песочница рекуррентного состояния S_t (4×4):
// сравнивает Linear Attention, Mamba2 (только α), DeltaNet (только β) и Gated DeltaNet (α + β)
// на реальной алгебре: S'_t = α_t * S_{t-1}, S_t = S'_t + β_t * (v_t - S'_t * k_t) * k_t^T.

type Mode = 'linear' | 'mamba2' | 'deltanet' | 'gated_delta';

interface ModeInfo {
	id: Mode;
	name: string;
	formula: string;
	note: string;
}

const MODES: ModeInfo[] = [
	{
		id: 'linear',
		name: 'Linear Attention',
		formula: 'Sₜ = Sₜ₋₁ + vₜ kₜᵀ',
		note: 'Тупое сложение: новое значение ключа A суммируется со старым, а старые факты никогда не забываются — память быстро превращается в кашу.',
	},
	{
		id: 'mamba2',
		name: 'Mamba2 (только α)',
		formula: 'Sₜ = αₜ Sₜ₋₁ + vₜ kₜᵀ',
		note: 'Умеет равномерно стирать прошлое гейтом α, но при перезаписи ключа A не вычитает старое значение — старый «пароль» остаётся примешан к новому.',
	},
	{
		id: 'deltanet',
		name: 'DeltaNet (только β)',
		formula: 'Sₜ = Sₜ₋₁(I − βₜ kₜ kₜᵀ) + βₜ vₜ kₜᵀ',
		note: 'Хирургически перезаписывает ключ A (вычитая ошибку предсказания), не трогая B. Но при смене темы не умеет быстро сбросить всё накопленное состояние.',
	},
	{
		id: 'gated_delta',
		name: 'Gated DeltaNet (α + β)',
		formula: 'Sₜ = αₜ Sₜ₋₁(I − βₜ kₜ kₜᵀ) + βₜ vₜ kₜᵀ',
		note: 'Оба рычага сразу: β точечно перезаписывает конкретный ключ (A) без урона для B, а α позволяет мгновенно подчистить устаревший контекст при смене темы.',
	},
];

// Ортонормированные ключи (4D) и легко различимые 4D-значения
const K_A = [1, 0, 0, 0];
const K_B = [0, 1, 0, 0];
const K_C = [0, 0, 1, 0];

const V_A_OLD = [1, 0, 0, 0]; // старый пароль
const V_B = [0, 1, 0, 0]; // город
const V_A_NEW = [0, 0, 1, 0]; // новый пароль (ортогонален старому, чтобы сразу видеть примесь!)
const V_C = [0, 0, 0, 1]; // новая тема

type Mat4 = number[][];

function zeros4(): Mat4 {
	return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function matVec(S: Mat4, x: number[]): number[] {
	return S.map((row) => row.reduce((acc, v, j) => acc + v * x[j], 0));
}

function cosSim(a: number[], b: number[]): number {
	const dot = a.reduce((s, v, i) => s + v * b[i], 0);
	const na = Math.hypot(...a);
	const nb = Math.hypot(...b);
	if (na < 1e-9 || nb < 1e-9) return 0;
	return dot / (na * nb);
}

function stepState(S: Mat4, k: number[], v: number[], alpha: number, beta: number, useDelta: boolean): Mat4 {
	const Sdec = S.map((row) => row.map((x) => x * alpha));
	const pred = useDelta ? matVec(Sdec, k) : [0, 0, 0, 0];
	const err = v.map((vi, i) => vi - pred[i]);
	return Sdec.map((row, i) => row.map((x, j) => x + beta * err[i] * k[j]));
}

function simulate(mode: Mode, topicShift: boolean, alphaWrite: number, betaWrite: number) {
	let S = zeros4();
	const useDelta = mode === 'deltanet' || mode === 'gated_delta';
	const useAlpha = mode === 'mamba2' || mode === 'gated_delta';

	const aNormal = useAlpha ? alphaWrite : 1.0;
	const bNormal = useDelta ? betaWrite : 1.0;

	// Шаг 1: записываем A = старый пароль
	S = stepState(S, K_A, V_A_OLD, aNormal, bNormal, useDelta);
	// Шаг 2: записываем B = город
	S = stepState(S, K_B, V_B, aNormal, bNormal, useDelta);
	// Шаг 3: перезаписываем A = новый пароль!
	S = stepState(S, K_A, V_A_NEW, aNormal, bNormal, useDelta);
	// Шаг 4 (опционально): резкая смена темы — записываем C с сильным забыванием α = 0.15
	if (topicShift) {
		const aShift = useAlpha ? 0.15 : 1.0;
		S = stepState(S, K_C, V_C, aShift, bNormal, useDelta);
	}

	const readA = matVec(S, K_A);
	const readB = matVec(S, K_B);
	const readC = matVec(S, K_C);

	return {
		S,
		aNewSim: Math.max(0, cosSim(readA, V_A_NEW)),
		aOldLeak: Math.max(0, cosSim(readA, V_A_OLD)),
		bKeepNorm: Math.min(1, Math.hypot(...readB)),
		cSim: topicShift ? Math.max(0, cosSim(readC, V_C)) : 0,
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
		marginBottom: '0.95rem',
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
	formulaBox: {
		padding: '0.65rem 0.9rem',
		borderRadius: '9px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: '0.85rem',
		color: 'var(--text)',
		marginBottom: '0.9rem',
		display: 'flex',
		justifyContent: 'space-between',
		flexWrap: 'wrap' as const,
		gap: '0.5rem',
	} as React.CSSProperties,
	controls: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
		gap: '0.7rem',
		marginBottom: '1rem',
	} as React.CSSProperties,
	ctrlCard: {
		padding: '0.7rem 0.85rem',
		borderRadius: '9px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		fontSize: '0.8rem',
		color: 'var(--text-secondary)',
	} as React.CSSProperties,
	grid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
		gap: '0.85rem',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	panel: {
		padding: '0.85rem 0.95rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	panelTitle: {
		fontSize: '0.72rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.6rem',
	} as React.CSSProperties,
	barRow: {
		marginBottom: '0.6rem',
	} as React.CSSProperties,
	barTop: {
		display: 'flex',
		justifyContent: 'space-between',
		fontSize: '0.78rem',
		color: 'var(--text-secondary)',
		marginBottom: '0.22rem',
	} as React.CSSProperties,
	track: {
		height: '8px',
		borderRadius: '999px',
		background: 'var(--border)',
		overflow: 'hidden',
	} as React.CSSProperties,
	matrix: {
		display: 'grid',
		gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
		gap: '4px',
	} as React.CSSProperties,
	cell: (val: number) => {
		const intensity = Math.min(1, Math.abs(val));
		return {
			padding: '0.42rem 0.25rem',
			textAlign: 'center' as const,
			borderRadius: '6px',
			fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
			fontSize: '0.76rem',
			fontWeight: intensity > 0.3 ? 700 : 500,
			background: 'var(--bg-card)',
			border: `1px solid ${intensity > 0.45 ? 'var(--cat-fundament)' : 'var(--border)'}`,
			color: intensity > 0.45 ? 'var(--text)' : 'var(--text-muted)',
		} as React.CSSProperties;
	},
	note: {
		padding: '0.78rem 0.95rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		borderLeft: '3px solid var(--accent)',
		fontSize: '0.84rem',
		color: 'var(--text-secondary)',
		lineHeight: 1.55,
	} as React.CSSProperties,
};

export default function GatedDeltaNetSandbox() {
	const [mode, setMode] = useState<Mode>('gated_delta');
	const [topicShift, setTopicShift] = useState<boolean>(false);
	const [alphaWrite, setAlphaWrite] = useState<number>(0.92);
	const [betaWrite, setBetaWrite] = useState<number>(1.0);

	const info = MODES.find((m) => m.id === mode) ?? MODES[3];
	const res = simulate(mode, topicShift, alphaWrite, betaWrite);

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>🧮 Песочница состояния Sₜ · живая алгебра 4×4</div>
			<div style={css.desc}>
				Прогоняем последовательность из 3 шагов: ① записали <code>A = старый пароль</code> → ② записали{' '}
				<code>B = город</code> → ③ <strong>перезаписали</strong> <code>A = новый пароль</code>. Попробуй
				переключить правило обновления и включить смену темы на шаге ④.
			</div>

			<div style={css.tabs} role="tablist" aria-label="Правило обновления состояния">
				{MODES.map((m) => (
					<button
						key={m.id}
						type="button"
						role="tab"
						aria-selected={m.id === mode}
						style={css.tab(m.id === mode)}
						onClick={() => setMode(m.id)}
					>
						{m.name}
					</button>
				))}
			</div>

			<div style={css.formulaBox}>
				<span>{info.formula}</span>
				<span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>чтение: oₜ = Sₜ qₜ</span>
			</div>

			<div style={css.controls}>
				<div style={css.ctrlCard}>
					<div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
						<span>Гейт забывания α</span>
						<strong>{mode === 'linear' || mode === 'deltanet' ? '1.00 (выкл)' : alphaWrite.toFixed(2)}</strong>
					</div>
					<input
						type="range"
						min={0.5}
						max={1.0}
						step={0.02}
						disabled={mode === 'linear' || mode === 'deltanet'}
						value={alphaWrite}
						onChange={(e) => setAlphaWrite(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--cat-fundament)' }}
					/>
				</div>

				<div style={css.ctrlCard}>
					<div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
						<span>Шаг перезаписи β</span>
						<strong>{mode === 'linear' || mode === 'mamba2' ? '1.00 (без Δ)' : betaWrite.toFixed(2)}</strong>
					</div>
					<input
						type="range"
						min={0.2}
						max={1.0}
						step={0.05}
						disabled={mode === 'linear' || mode === 'mamba2'}
						value={betaWrite}
						onChange={(e) => setBetaWrite(Number(e.target.value))}
						style={{ width: '100%', accentColor: 'var(--accent)' }}
					/>
				</div>

				<div style={{ ...css.ctrlCard, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
					<span>Шаг ④: смена темы (α = 0.15)</span>
					<button
						type="button"
						onClick={() => setTopicShift((v) => !v)}
						style={{
							padding: '0.32rem 0.7rem',
							borderRadius: '999px',
							border: `1px solid ${topicShift ? 'var(--accent)' : 'var(--border-light)'}`,
							background: topicShift ? 'var(--accent-glow)' : 'var(--bg-card)',
							color: 'var(--text)',
							fontSize: '0.76rem',
							fontWeight: 700,
							cursor: 'pointer',
						}}
					>
						{topicShift ? 'Вкл' : 'Выкл'}
					</button>
				</div>
			</div>

			<div style={css.grid}>
				<div style={css.panel}>
					<div style={css.panelTitle}>Что читается из памяти (Sₜ · k)</div>

					<div style={css.barRow}>
						<div style={css.barTop}>
							<span>Ключ A → новое значение (нужно 100%)</span>
							<strong>{Math.round(res.aNewSim * 100)}%</strong>
						</div>
						<div style={css.track}>
							<div style={{ width: `${Math.round(res.aNewSim * 100)}%`, height: '100%', background: 'var(--cat-tools)', transition: 'width 0.2s' }} />
						</div>
					</div>

					<div style={css.barRow}>
						<div style={css.barTop}>
							<span>Ключ A → примесь старого (нужно 0%)</span>
							<strong>{Math.round(res.aOldLeak * 100)}%</strong>
						</div>
						<div style={css.track}>
							<div style={{ width: `${Math.round(res.aOldLeak * 100)}%`, height: '100%', background: 'var(--cat-hype)', transition: 'width 0.2s' }} />
						</div>
					</div>

					<div style={css.barRow}>
						<div style={css.barTop}>
							<span>Ключ B (сохранность до смены темы / сброс после)</span>
							<strong>{Math.round(res.bKeepNorm * 100)}%</strong>
						</div>
						<div style={css.track}>
							<div style={{ width: `${Math.round(res.bKeepNorm * 100)}%`, height: '100%', background: 'var(--cat-fundament)', transition: 'width 0.2s' }} />
						</div>
					</div>
				</div>

				<div style={css.panel}>
					<div style={css.panelTitle}>Матрица состояния Sₜ (4×4, константный размер)</div>
					<div style={css.matrix}>
						{res.S.flatMap((row, r) =>
							row.map((val, c) => (
								<div key={`${r}-${c}`} style={css.cell(val)}>
									{val.toFixed(2)}
								</div>
							)),
						)}
					</div>
					<div style={{ marginTop: '0.55rem', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
						Столбцы: ключи A, B, C, — · Строки: старый A, B, новый A, C.
					</div>
				</div>
			</div>

			<div style={css.note}>{info.note}</div>
		</div>
	);
}
