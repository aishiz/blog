import { useState } from 'react';

// Интерактивный инспектор директории linux/agents/ из pull request Саши Левина для Linux 7.5 (11 дек 2026).

interface KernelSkill {
	id: string;
	dir: string;
	access: 'readonly' | 'write';
	accessLabel: string;
	author: string;
	purpose: string;
	refs: string;
	guardrail: string;
	snippet: string;
}

const SKILLS: KernelSkill[] = [
	{
		id: 'find-fixes',
		dir: 'agents/find-fixes/SKILL.md',
		access: 'readonly',
		accessLabel: 'Read-Only · инспекция и отчёт',
		author: 'Sasha Levin (NVIDIA / stable)',
		purpose:
			'Находит исходный коммит, внесший баг, и подбирает корректный тег Fixes: для багфикс-патча.',
		refs: 'git log / blame + Documentation/process/submitting-patches.rst',
		guardrail:
			'Явно прописан запрет на галлюцинацию: если первопричину бага нельзя установить однозначно, агент обязан вернуть пустой результат — никакого выдуманного хэша.',
		snippet: `---
name: find-fixes
description: Identify the commit that introduced a bug for a Fixes: tag.
---
# Ограничения (схема подхода)
- Read-only: не редактируй файлы и не создавай коммиты.
- Сверься с Documentation/process/submitting-patches.rst.
- Если коммит-виновник не доказан — верни «no Fixes tag».`,
	},
	{
		id: 'stable-tag',
		dir: 'agents/stable-tag/SKILL.md',
		access: 'readonly',
		accessLabel: 'Read-Only · инспекция и отчёт',
		author: 'Sasha Levin (NVIDIA / stable)',
		purpose:
			'Оценивает, подходит ли исправление для бэкпорта в стабильные/LTS-ветки ядра и до какой версии оно применимо.',
		refs: 'Documentation/process/stable-kernel-rules.rst',
		guardrail:
			'Не даёт агенту автоматически лепить Cc: stable@vger.kernel.org на косметику, рефакторинг или спорные фичи. Только отчёт с аргументацией — решение за разработчиком.',
		snippet: `---
name: stable-tag
description: Evaluate whether a fix qualifies for stable/LTS backporting.
---
# Ограничения (схема подхода)
- Read-only: только анализ и рекомендация по целевым веткам.
- Проверь критерии из stable-kernel-rules.rst (размер, риск регрессии).
- Не отправляй письма и не правь commit message автоматически.`,
	},
	{
		id: 'find-siblings',
		dir: 'agents/find-siblings/SKILL.md',
		access: 'readonly',
		accessLabel: 'Read-Only · инспекция и отчёт',
		author: 'Sasha Levin (NVIDIA / stable)',
		purpose:
			'Ищет такие же баги-«близнецы» в соседних драйверах и подсистемах ядра, подключая семантический поиск Coccinelle, когда он доступен.',
		refs: 'Coccinelle (spatch) + исходники подсистем дерева ядра',
		guardrail:
			'Запрещено молча чинить найденные места по всему дереву в одном патче: агент только собирает список затронутых точек для человека.',
		snippet: `---
name: find-siblings
description: Search the kernel tree for identical bug patterns using Coccinelle.
---
# Ограничения (схема подхода)
- Read-only: найди все совпадения паттерна и верни отчёт по файлам.
- Используй Coccinelle (если установлен), иначе структурный grep.
- Не вноси правки в найденные «близнецы» без отдельного задания.`,
	},
	{
		id: 'commit-message',
		dir: 'agents/commit-message/SKILL.md',
		access: 'readonly',
		accessLabel: 'Read-Only · черновик и ревью',
		author: 'Sasha Levin (NVIDIA / stable)',
		purpose:
			'Помогает составить или отревьюить лаконичное сообщение коммита, cover letter или описание pull request в стиле LKML.',
		refs: 'Documentation/process/submitting-patches.rst + coding-assistants.rst',
		guardrail:
			'Защищает от «AI-воды» в описаниях и от самовольной подстановки юридически обязывающего тега Signed-off-by: (DCO может сертифицировать только человек).',
		snippet: `---
name: commit-message
description: Draft or review concise kernel commit messages and PR cover letters.
---
# Ограничения (схема подхода)
- Read-only: предложи текст или замечания, не запускай git commit.
- Описывай «почему», а не пересказывай дифф; избегай воды.
- Никогда не генерируй Signed-off-by: без явного решения автора.`,
	},
	{
		id: 'writing-kunit-tests',
		dir: 'agents/writing-kunit-tests/SKILL.md',
		access: 'write',
		accessLabel: 'Разработка и верификация тестов',
		author: "Theodore Ts'o (мейнтейнер ext4)",
		purpose:
			'Направляет проектирование, написание, прогон и ревью модульных тестов KUnit с соблюдением принятой раскладки подсистем ядра.',
		refs: 'Documentation/dev-tools/kunit/ + kunit.py',
		guardrail:
			'Появился после критики Тедом Цо монолитного AGENTS.md: вместо общего промпта — узкий прикладной скилл с конкретными правилами структуры и проверки KUnit.',
		snippet: `---
name: writing-kunit-tests
description: Design, write, verify, and review Linux kernel KUnit tests.
---
# Ограничения (схема подхода)
- Следуй раскладке Kconfig/Makefile и гайдам dev-tools/kunit/.
- Проверяй компиляцию и прогон через kunit.py, а не на глаз.
- Тестируй граничные условия и пути ошибок, а не только happy path.`,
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
	layout: {
		display: 'grid',
		gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
		gap: '0.9rem',
		alignItems: 'start',
	} as React.CSSProperties,
	tree: {
		padding: '0.85rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
		display: 'flex',
		flexDirection: 'column' as const,
		gap: '0.38rem',
	} as React.CSSProperties,
	treeHead: {
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: '0.76rem',
		color: 'var(--text-muted)',
		marginBottom: '0.25rem',
	} as React.CSSProperties,
	treeBtn: (active: boolean) =>
		({
			textAlign: 'left' as const,
			padding: '0.52rem 0.72rem',
			borderRadius: '8px',
			border: `1px solid ${active ? 'var(--cat-tools)' : 'var(--border)'}`,
			background: active ? 'var(--bg-card)' : 'transparent',
			color: active ? 'var(--text)' : 'var(--text-secondary)',
			fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
			fontSize: '0.79rem',
			fontWeight: active ? 700 : 500,
			cursor: 'pointer',
			display: 'flex',
			justifyContent: 'space-between',
			alignItems: 'center',
			gap: '0.4rem',
		}) as React.CSSProperties,
	pill: (ro: boolean) =>
		({
			fontSize: '0.64rem',
			fontFamily: 'inherit',
			padding: '0.12rem 0.45rem',
			borderRadius: '999px',
			border: `1px solid ${ro ? 'var(--cat-fundament)' : 'var(--cat-tools)'}`,
			color: ro ? 'var(--cat-fundament)' : 'var(--cat-tools)',
			whiteSpace: 'nowrap' as const,
		}) as React.CSSProperties,
	detail: {
		padding: '0.95rem 1.05rem',
		borderRadius: '10px',
		background: 'var(--bg-secondary)',
		border: '1px solid var(--border)',
	} as React.CSSProperties,
	path: {
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: '0.84rem',
		fontWeight: 700,
		color: 'var(--text)',
		marginBottom: '0.35rem',
	} as React.CSSProperties,
	metaRow: {
		display: 'flex',
		flexWrap: 'wrap' as const,
		gap: '0.5rem',
		alignItems: 'center',
		fontSize: '0.76rem',
		color: 'var(--text-muted)',
		marginBottom: '0.75rem',
	} as React.CSSProperties,
	blockLabel: {
		fontSize: '0.69rem',
		fontWeight: 700,
		textTransform: 'uppercase' as const,
		letterSpacing: '0.04em',
		color: 'var(--text-muted)',
		marginBottom: '0.22rem',
		marginTop: '0.65rem',
	} as React.CSSProperties,
	blockText: {
		fontSize: '0.84rem',
		color: 'var(--text-secondary)',
		lineHeight: 1.55,
	} as React.CSSProperties,
	pre: {
		marginTop: '0.75rem',
		padding: '0.75rem 0.85rem',
		borderRadius: '8px',
		background: 'var(--code-bg)',
		border: '1px solid var(--border)',
		fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
		fontSize: '0.74rem',
		lineHeight: 1.5,
		color: 'var(--text-secondary)',
		overflowX: 'auto' as const,
		whiteSpace: 'pre' as const,
	} as React.CSSProperties,
};

export default function LinuxSkillsExplorer() {
	const [selected, setSelected] = useState<string>(SKILLS[0].id);
	const cur = SKILLS.find((s) => s.id === selected) ?? SKILLS[0];

	return (
		<div style={css.wrap}>
			<div style={css.eyebrow}>🐧 Инспектор · Пять первых скиллов в linux/agents/ (PR для 7.5)</div>
			<div style={css.desc}>
				Покликай по папкам из pull request Саши Левина — видно, как устроено разделение на read-only
				диагностику и прикладной скилл Теда Цо для KUnit.
			</div>

			<div style={css.layout}>
				<div style={css.tree} role="tablist" aria-label="Скиллы Linux 7.5">
					<div style={css.treeHead}>linux.git / agents /</div>
					{SKILLS.map((s) => (
						<button
							key={s.id}
							type="button"
							role="tab"
							aria-selected={s.id === cur.id}
							style={css.treeBtn(s.id === cur.id)}
							onClick={() => setSelected(s.id)}
						>
							<span>{s.id}/</span>
							<span style={css.pill(s.access === 'readonly')}>
								{s.access === 'readonly' ? 'RO' : 'KUnit'}
							</span>
						</button>
					))}
				</div>

				<div style={css.detail}>
					<div style={css.path}>{cur.dir}</div>
					<div style={css.metaRow}>
						<span style={css.pill(cur.access === 'readonly')}>{cur.accessLabel}</span>
						<span>Автор: {cur.author}</span>
					</div>

					<div style={css.blockLabel}>Задача</div>
					<div style={css.blockText}>{cur.purpose}</div>

					<div style={css.blockLabel}>Опора в дереве ядра</div>
					<div style={css.blockText}>{cur.refs}</div>

					<div style={css.blockLabel}>Защита от типовой ошибки LLM</div>
					<div style={css.blockText}>{cur.guardrail}</div>

					<pre style={css.pre}>{cur.snippet}</pre>
				</div>
			</div>
		</div>
	);
}
