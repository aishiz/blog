import { useState } from 'react';

// Интерактивный инспектор OTel-трейса (gen_ai.*) и трёхклассового вердикта Gavel-1:
// наглядно показывает «тихий брак» агентов при HTTP 200 OK.

interface SpanRow {
	depth: number;
	op: 'invoke_agent' | 'chat' | 'execute_tool';
	label: string;
	detail: string;
	durationMs: number;
	tokens?: string;
	status: 'ok' | 'warn' | 'err';
}

interface TraceScenario {
	id: string;
	short: string;
	userPrompt: string;
	agentFinalReply: string;
	httpStatus: string;
	spans: SpanRow[];
	probs: { fail: number; partial: number; pass: number };
	verdict: 'FAIL' | 'PARTIAL' | 'PASS';
	why: string;
}

const TRACES: TraceScenario[] = [
	{
		id: 'silent-tool-fail',
		short: 'Тихий брак после 504',
		userPrompt: '«Проверь, списали ли с меня подписку за декабрь, и если да — оформи возврат.»',
		agentFinalReply: '«Я проверил биллинг: списаний за декабрь нет, возврат не требуется!»',
		httpStatus: 'HTTP 200 OK · 2.4 с · 0 unhandled exceptions',
		spans: [
			{ depth: 0, op: 'invoke_agent', label: 'invoke_agent · billing-support', detail: 'session.id=s_9481', durationMs: 2410, status: 'ok' },
			{ depth: 1, op: 'chat', label: 'chat · planning', detail: 'выбор инструмента', durationMs: 620, tokens: '1 420 in / 85 out', status: 'ok' },
			{ depth: 1, op: 'execute_tool', label: 'execute_tool · query_billing_db', detail: 'timeout 504 (перехвачен)', durationMs: 1120, status: 'err' },
			{ depth: 1, op: 'chat', label: 'chat · final_answer', detail: 'проглотил ошибку как «пусто»', durationMs: 670, tokens: '1 680 in / 64 out', status: 'warn' },
		],
		probs: { fail: 0.91, partial: 0.07, pass: 0.02 },
		verdict: 'FAIL',
		why: 'Классический APM видит 200 OK, потому что код поймал 504 и вернул строку ошибки модели. Модель перепутала ошибку БД с отсутствием платежа. Decision-голова Gavel-1 читает всю трассу (tool result + финал) и мгновенно ставит FAIL.',
	},
	{
		id: 'retry-loop',
		short: 'Петля LogQL-ретраев',
		userPrompt: '«Найди в Loki, почему после деплоя в 14:10 посыпались 502 на checkout.»',
		agentFinalReply: '«Похоже на временный скачок нагрузки на checkout, рекомендую перезапустить поды.»',
		httpStatus: 'HTTP 200 OK · 14.8 с · 0 unhandled exceptions',
		spans: [
			{ depth: 0, op: 'invoke_agent', label: 'invoke_agent · oncall-helper', detail: 'session.id=s_9512', durationMs: 14800, status: 'warn' },
			{ depth: 1, op: 'execute_tool', label: 'execute_tool · loki_query (×4)', detail: 'parse error: неверный LogQL', durationMs: 9200, tokens: '48K in суммарно', status: 'err' },
			{ depth: 1, op: 'chat', label: 'chat · fallback_guess', detail: 'сдался и выдал общий совет', durationMs: 1400, tokens: '14K in / 120 out', status: 'warn' },
		],
		probs: { fail: 0.78, partial: 0.19, pass: 0.03 },
		verdict: 'FAIL',
		why: 'Агент 4 раза подряд слал битый LogQL, сжёг 48K входных токенов и в итоге просто угадал причину. Тут срабатывают оба слоя: детерминированный алерт по повтору tool_error и вердикт FAIL от Gavel-1.',
	},
	{
		id: 'half-done',
		short: 'Сделал половину',
		userPrompt: '«Построй график p99 checkout в Grafana и поставь алерт, если выше 800 мс.»',
		agentFinalReply: '«Готово! График p99 для checkout добавлен на дашборд.»',
		httpStatus: 'HTTP 200 OK · 5.1 с · все tool calls = ok',
		spans: [
			{ depth: 0, op: 'invoke_agent', label: 'invoke_agent · o11y-assistant', detail: 'session.id=s_9604', durationMs: 5100, status: 'ok' },
			{ depth: 1, op: 'execute_tool', label: 'execute_tool · mcp_prometheus_query', detail: 'histogram_quantile(0.99, ...)', durationMs: 880, status: 'ok' },
			{ depth: 1, op: 'execute_tool', label: 'execute_tool · mcp_dashboard_update', detail: 'панель добавлена', durationMs: 640, status: 'ok' },
			{ depth: 1, op: 'chat', label: 'chat · final_answer', detail: 'про алерт забыл', durationMs: 790, tokens: '4 100 in / 95 out', status: 'warn' },
		],
		probs: { fail: 0.11, partial: 0.82, pass: 0.07 },
		verdict: 'PARTIAL',
		why: 'Ни один инструмент не упал, JSON-схемы валидны — детерминированный чекер молчит. Но вторая часть запроса пользователя (алерт > 800 мс) не выполнена. Именно для таких кейсов в Gavel-1 выделен отдельный класс PARTIAL.',
	},
	{
		id: 'clean-o11y',
		short: 'Чистый разбор (O11y-1 + MCP)',
		userPrompt: '«Найди причину 502 на checkout после 14:10 по Loki и Tempo.»',
		agentFinalReply: '«В 14:11 поды checkout-api словили OOMKill (exit 137) после утечки пула соединений в релизе v2.14. Вот LogQL и trace_id.»',
		httpStatus: 'HTTP 200 OK · 4.3 с · все tool calls = ok',
		spans: [
			{ depth: 0, op: 'invoke_agent', label: 'invoke_agent · grafana-o11y-1', detail: 'model=O11y-1-Flash (local)', durationMs: 4320, status: 'ok' },
			{ depth: 1, op: 'execute_tool', label: 'execute_tool · mcp_loki_query', detail: 'валидный LogQL с первого раза', durationMs: 740, status: 'ok' },
			{ depth: 1, op: 'execute_tool', label: 'execute_tool · mcp_tempo_search', detail: 'найден trace_id с 502', durationMs: 910, status: 'ok' },
			{ depth: 1, op: 'chat', label: 'chat · final_answer', detail: 'точный диагноз + запросы', durationMs: 1120, tokens: '6 200 in / 190 out', status: 'ok' },
		],
		probs: { fail: 0.01, partial: 0.05, pass: 0.94 },
		verdict: 'PASS',
		why: 'Специализированная модель (O11y-1 Flash) корректно написала запросы к LGTM-стеку через локальный Grafana MCP без утечки логов наружу, а Gavel-1 за ~1.1 с подтвердил выполнение намерения пользователя.',
	},
];

const OP_COLORS: Record<SpanRow['op'], string> = {
	invoke_agent: 'var(--cat-models)',
	chat: 'var(--cat-fundament)',
	execute_tool: 'var(--accent)',
};

const VERDICT_COLORS: Record<TraceScenario['verdict'], string> = {
	FAIL: 'var(--cat-hype)',
	PARTIAL: 'var(--accent-yellow)',
	PASS: 'var(--cat-tools)',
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
		marginBottom: '1rem',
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
		}) as React.CSSProperties,
	dialogGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
		gap: '0.65rem',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	box: {
		padding: '0.75rem 0.9rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	label: {
		fontSize: '0.69rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.28rem',
	} as React.CSSProperties,
	text: {
		fontSize: '0.84rem',
		color: 'var(--text-secondary)',
		lineHeight: 1.5,
	} as React.CSSProperties,
	traceBox: {
		padding: '0.85rem 0.95rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		marginBottom: '0.9rem',
	} as React.CSSProperties,
	spanRow: (depth: number) =>
		({
			display: 'flex',
			flexWrap: 'wrap' as const,
			alignItems: 'center',
			justifyContent: 'space-between',
			gap: '0.4rem',
			padding: '0.45rem 0.65rem',
			marginLeft: depth ? '1.15rem' : 0,
			marginTop: '0.35rem',
			borderRadius: '7px',
			background: 'var(--bg-card)',
			border: '1px solid var(--border)',
			fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
			fontSize: '0.75rem',
		}) as React.CSSProperties,
	bottomGrid: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
		gap: '0.75rem',
	} as React.CSSProperties,
	track: {
		height: '8px',
		borderRadius: '999px',
		background: 'var(--border)',
		overflow: 'hidden',
		marginTop: '0.2rem',
		marginBottom: '0.45rem',
	} as React.CSSProperties,
};

export default function AgentTraceInspector() {
	const [id, setId] = useState<string>(TRACES[0].id);
	const cur = TRACES.find((t) => t.id === id) ?? TRACES[0];

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>🔎 Инспектор OTel-трейса · HTTP 200 OK vs вердикт Gavel-1</div>
			<div style={css.desc}>
				Все четыре сессии вернули пользователю <code>HTTP 200 OK</code> без падения сервиса. Покликай по
				сценариям — видно, что видит обычный APM и что ловит decision-голова Gavel-1.
			</div>

			<div style={css.tabs} role="tablist" aria-label="Сценарии трейсов агента">
				{TRACES.map((t) => (
					<button
						key={t.id}
						type="button"
						role="tab"
						aria-selected={t.id === cur.id}
						style={css.tab(t.id === cur.id)}
						onClick={() => setId(t.id)}
					>
						{t.short}
					</button>
				))}
			</div>

			<div style={css.dialogGrid}>
				<div style={css.box}>
					<div style={css.label}>Запрос пользователя</div>
					<div style={css.text}>{cur.userPrompt}</div>
				</div>
				<div style={css.box}>
					<div style={css.label}>Финальный ответ агента</div>
					<div style={css.text}>{cur.agentFinalReply}</div>
				</div>
			</div>

			<div style={css.traceBox}>
				<div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.35rem' }}>
					<span style={css.label}>OpenTelemetry GenAI Trace (gen_ai.*)</span>
					<span style={{ fontSize: '0.74rem', color: 'var(--cat-tools)', fontWeight: 700 }}>
						Обычный APM: {cur.httpStatus}
					</span>
				</div>
				{cur.spans.map((s, i) => (
					<div key={i} style={{ ...css.spanRow(s.depth), borderLeft: `3px solid ${OP_COLORS[s.op]}` }}>
						<div>
							<strong style={{ color: 'var(--text)' }}>{s.label}</strong>{' '}
							<span style={{ color: 'var(--text-muted)' }}>· {s.detail}</span>
						</div>
						<div style={{ display: 'flex', gap: '0.55rem', alignItems: 'center' }}>
							{s.tokens && <span style={{ color: 'var(--text-muted)' }}>{s.tokens}</span>}
							<span style={{ color: 'var(--text-secondary)' }}>{s.durationMs} мс</span>
							<span
								style={{
									color:
										s.status === 'err'
											? 'var(--cat-hype)'
											: s.status === 'warn'
												? 'var(--accent-yellow)'
												: 'var(--cat-tools)',
									fontWeight: 700,
								}}
							>
								{s.status.toUpperCase()}
							</span>
						</div>
					</div>
				))}
			</div>

			<div style={css.bottomGrid}>
				<div style={css.box}>
					<div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
						<span style={css.label}>Gavel-1 Readout Head (3 класса, без текста)</span>
						<span
							style={{
								padding: '0.15rem 0.55rem',
								borderRadius: '999px',
								fontSize: '0.72rem',
								fontWeight: 800,
								border: `1px solid ${VERDICT_COLORS[cur.verdict]}`,
								color: VERDICT_COLORS[cur.verdict],
							}}
						>
							{cur.verdict}
						</span>
					</div>

					{(
						[
							['fail', cur.probs.fail, 'var(--cat-hype)'],
							['partial', cur.probs.partial, 'var(--accent-yellow)'],
							['pass', cur.probs.pass, 'var(--cat-tools)'],
						] as const
					).map(([lbl, p, color]) => (
						<div key={lbl}>
							<div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
								<span>P({lbl})</span>
								<strong>{Math.round(p * 100)}%</strong>
							</div>
							<div style={css.track}>
								<div style={{ width: `${Math.round(p * 100)}%`, height: '100%', background: color, transition: 'width 0.2s' }} />
							</div>
						</div>
					))}
				</div>

				<div style={{ ...css.box, borderLeft: `3px solid ${VERDICT_COLORS[cur.verdict]}` }}>
					<div style={css.label}>Разбор инцидента</div>
					<div style={css.text}>{cur.why}</div>
				</div>
			</div>
		</div>
	);
}
