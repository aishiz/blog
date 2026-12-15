import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import './RecruitmentInteractive.css';

export interface ScrollyBeat {
	scene: string;
	item: number;
	subLabel?: string;
	text: string;
}

interface RecruitmentScrollyShellProps {
	eyebrow: string;
	title: string;
	ariaLabel: string;
	items: readonly string[];
	numberedCount: number;
	beats: readonly ScrollyBeat[];
	figcaption: string;
	autoplayMs?: number;
	stageClassName?: string;
	children: (beatIdx: number) => ReactNode;
}

const STICKY_TOP_DESKTOP = 64;
const STICKY_TOP_MOBILE = 60;

// Общий счётчик активных скролл-сцен (аналог ArticleFocusModeProvider у Anthropic),
// чтобы плавно скрывать боковое оглавление и плашку остатка чтения на время просмотра.
const activeFocusIds = new Set<string>();
function setScrollyFocus(id: string, active: boolean) {
	if (active) activeFocusIds.add(id);
	else activeFocusIds.delete(id);
	document.documentElement.toggleAttribute('data-scrolly-focus', activeFocusIds.size > 0);
}

export default function RecruitmentScrollyShell({
	eyebrow,
	title,
	ariaLabel,
	items,
	numberedCount,
	beats,
	figcaption,
	autoplayMs = 4600,
	stageClassName,
	children,
}: RecruitmentScrollyShellProps) {
	const [beatIdx, setBeatIdx] = useState(0);
	const [playing, setPlaying] = useState(false);

	const scrollyRef = useRef<HTMLDivElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const stepsRef = useRef<HTMLOListElement>(null);
	const progressFillRef = useRef<HTMLDivElement>(null);
	const timelineRef = useRef<HTMLOListElement>(null);

	// Подавляет промежуточное мелькание сцен, пока идёт программный smooth-scroll к кликнутому шагу
	const targetLockRef = useRef<{ idx: number; targetY: number; until: number } | null>(null);
	const endId = useId().replace(/:/g, '') + '-end';

	const beat = beats[beatIdx] ?? beats[0];
	const subBeatsForItem = useMemo(
		() => beats.map((b, i) => ({ ...b, idx: i })).filter((b) => b.item === beat.item),
		[beats, beat.item],
	);

	// Синхронизация скролла → текущий бит + непрерывный прогресс-бар
	useEffect(() => {
		const scrolly = scrollyRef.current;
		const stepsEl = stepsRef.current;
		if (!scrolly || !stepsEl) return;

		let raf = 0;

		const measure = () => {
			raf = 0;
			const scrollyRect = scrolly.getBoundingClientRect();
			const stageH = stageRef.current?.offsetHeight || window.innerHeight - STICKY_TOP_DESKTOP;
			const stickyTop = window.innerWidth <= 680 ? STICKY_TOP_MOBILE : STICKY_TOP_DESKTOP;

			// Непрерывный прогресс прокрутки внутри секции [0..1]
			const scrollable = Math.max(1, scrollyRect.height - stageH);
			const rawProgress = (stickyTop - scrollyRect.top) / scrollable;
			const progress = Math.max(0, Math.min(1, rawProgress));
			if (progressFillRef.current) {
				progressFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
			}

			// Режим фокуса: пока скролл-сцена занимает основной экран, мягко убираем TOC и плашку времени
			const inFocus = scrollyRect.top < window.innerHeight * 0.45 && scrollyRect.bottom > window.innerHeight * 0.55;
			setScrollyFocus(endId, inFocus);

			// Если идём к конкретному шагу по клику — ждём прибытия, чтобы не мигать промежуточными сценами
			const lock = targetLockRef.current;
			if (lock) {
				if (Math.abs(window.scrollY - lock.targetY) < 24 || performance.now() > lock.until) {
					targetLockRef.current = null;
				} else {
					return;
				}
			}

			// Выбор активного бита по линии середины вьюпорта (как в оригинале Anthropic)
			const mid = window.innerHeight * 0.5;
			let active = 0;
			const stepNodes = stepsEl.children;
			for (let i = 0; i < stepNodes.length; i++) {
				if (stepNodes[i].getBoundingClientRect().top <= mid) {
					active = i;
				}
			}
			setBeatIdx((cur) => (cur === active ? cur : active));
		};

		const onScroll = () => {
			if (!raf) raf = requestAnimationFrame(measure);
		};

		const cancelAutoOnManual = () => {
			targetLockRef.current = null;
			setPlaying(false);
		};

		measure();
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onScroll, { passive: true });
		window.addEventListener('wheel', cancelAutoOnManual, { passive: true });
		window.addEventListener('touchstart', cancelAutoOnManual, { passive: true });

		return () => {
			if (raf) cancelAnimationFrame(raf);
			setScrollyFocus(endId, false);
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onScroll);
			window.removeEventListener('wheel', cancelAutoOnManual);
			window.removeEventListener('touchstart', cancelAutoOnManual);
		};
	}, [beats.length, endId]);

	const scrollToBeat = useCallback(
		(nextIdx: number, keepPlaying = false) => {
			const clamped = Math.max(0, Math.min(beats.length - 1, nextIdx));
			if (!keepPlaying) setPlaying(false);
			setBeatIdx(clamped);

			const stepsEl = stepsRef.current;
			const scrolly = scrollyRef.current;
			const stepEl = stepsEl?.children[clamped] as HTMLElement | undefined;
			if (!stepEl || !scrolly) return;

			const stickyTop = window.innerWidth <= 680 ? STICKY_TOP_MOBILE : STICKY_TOP_DESKTOP;
			const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
			const targetY =
				clamped === 0
					? window.scrollY + scrolly.getBoundingClientRect().top - stickyTop
					: window.scrollY + stepEl.getBoundingClientRect().top - window.innerHeight * 0.42;

			const clampedY = Math.max(0, Math.round(targetY));
			targetLockRef.current = reduced ? null : { idx: clamped, targetY: clampedY, until: performance.now() + 850 };
			window.scrollTo({ top: clampedY, behavior: reduced ? 'auto' : 'smooth' });
		},
		[beats.length],
	);

	// Автопросмотр плавно прокручивает по шагам
	useEffect(() => {
		if (!playing) return;
		const id = window.setInterval(() => {
			setBeatIdx((cur) => {
				if (cur >= beats.length - 1) {
					setPlaying(false);
					return cur;
				}
				const next = cur + 1;
				scrollToBeat(next, true);
				return next;
			});
		}, autoplayMs);
		return () => window.clearInterval(id);
	}, [playing, beats.length, autoplayMs, scrollToBeat]);

	// Подкрутка активного шага таймлайна на узких экранах
	useEffect(() => {
		const ol = timelineRef.current;
		const activeEl = ol?.children[beat.item] as HTMLElement | undefined;
		if (activeEl && ol && ol.scrollWidth > ol.clientWidth + 4) {
			activeEl.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
		}
	}, [beat.item]);

	const onKeyDown = (e: React.KeyboardEvent) => {
		if (e.key === 'ArrowRight') {
			e.preventDefault();
			scrollToBeat(beatIdx + 1);
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			scrollToBeat(beatIdx - 1);
		}
	};

	const skipFigure = () => {
		setPlaying(false);
		targetLockRef.current = null;
		const endEl = document.getElementById(endId);
		if (!endEl) return;
		const stickyTop = window.innerWidth <= 680 ? STICKY_TOP_MOBILE : STICKY_TOP_DESKTOP;
		const y = window.scrollY + endEl.getBoundingClientRect().top - stickyTop - 16;
		const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		window.scrollTo({ top: Math.max(0, y), behavior: reduced ? 'auto' : 'smooth' });
	};

	return (
		<figure className="ti-figure ti-figure-scrolly">
			<div className="ti-scrolly" ref={scrollyRef}>
				<div
					className="ti-widget ti-stage-sticky"
					ref={stageRef}
					tabIndex={0}
					onKeyDown={onKeyDown}
					aria-label={ariaLabel}
				>
					<div className="ti-progress-track" aria-hidden="true">
						<div className="ti-progress-fill ti-progress-fill-scroll" ref={progressFillRef} />
					</div>

					<div className="ti-header">
						<div className="ti-header-top">
							<span className="ti-eyebrow">{eyebrow}</span>
							<div className="ti-header-controls">
								<button
									type="button"
									className="ti-play-btn"
									data-active={playing ? 'true' : 'false'}
									onClick={() => {
										if (!playing && beatIdx === beats.length - 1) {
											scrollToBeat(0, true);
										}
										setPlaying((p) => !p);
									}}
								>
									{playing ? '⏸ Пауза' : '▶ Автопросмотр'}
								</button>
								<button type="button" className="ti-skip-btn" onClick={skipFigure} title="Прокрутить ниже интерактива">
									Пропустить ↓
								</button>
								<span className="ti-counter">
									{beatIdx + 1} / {beats.length}
								</span>
							</div>
						</div>
						<div className="ti-title">{title}</div>
					</div>

					<div className="ti-timeline-wrap">
						<ol className="ti-timeline" ref={timelineRef} aria-label="Этапы">
							{items.map((label, itemIdx) => {
								const isAfter = itemIdx >= numberedCount;
								const badge = isAfter ? String.fromCharCode(65 + itemIdx - numberedCount) : String(itemIdx + 1);
								const isActive = beat.item === itemIdx;
								const isDone = itemIdx < beat.item;
								const firstBeatIdx = beats.findIndex((b) => b.item === itemIdx);
								return (
									<li
										key={label}
										className="ti-timeline-item"
										data-active={isActive ? 'true' : 'false'}
										data-done={isDone ? 'true' : 'false'}
										data-after={isAfter ? 'true' : 'false'}
									>
										<button
											type="button"
											className="ti-step-btn"
											aria-current={isActive ? 'step' : undefined}
											onClick={() => scrollToBeat(firstBeatIdx)}
										>
											<span className="ti-step-badge">{badge}</span>
											<span className="ti-step-name">{label}</span>
										</button>
									</li>
								);
							})}
						</ol>
					</div>

					<div className="ti-caption-bar">
						<p className="ti-step-desc">{beat.text}</p>
						{subBeatsForItem.length > 1 && (
							<div className="ti-subbeat-pills" role="tablist" aria-label="Подразделы этапа">
								{subBeatsForItem.map((sb) => (
									<button
										key={sb.scene}
										type="button"
										role="tab"
										aria-selected={sb.idx === beatIdx}
										className="ti-subbeat-pill"
										data-active={sb.idx === beatIdx ? 'true' : 'false'}
										onClick={() => scrollToBeat(sb.idx)}
									>
										{sb.subLabel}
									</button>
								))}
							</div>
						)}
					</div>

					<div className={`ti-stage ti-stage-flex ${stageClassName ?? ''}`}>{children(beatIdx)}</div>

					<div className="ti-footer">
						<button
							type="button"
							className="ti-nav-btn"
							disabled={beatIdx === 0}
							onClick={() => scrollToBeat(beatIdx - 1)}
						>
							← Назад
						</button>

						<div className="ti-footer-mid">
							<div className="ti-beat-dots" aria-label="Переход к слайду">
								{beats.map((b, i) => (
									<button
										key={b.scene}
										type="button"
										className="ti-beat-dot"
										data-active={i === beatIdx ? 'true' : 'false'}
										aria-label={`Слайд ${i + 1}: ${items[b.item]}`}
										onClick={() => scrollToBeat(i)}
									/>
								))}
							</div>
							<span className="ti-scroll-hint">Листайте страницу ↓ или кликайте по шагам</span>
						</div>

						<button
							type="button"
							className="ti-nav-btn"
							disabled={beatIdx === beats.length - 1}
							onClick={() => scrollToBeat(beatIdx + 1)}
						>
							Далее →
						</button>
					</div>
				</div>

				{/* Невидимые триггеры скролла для каждого бита (как в оригинале Anthropic) */}
				<ol className="ti-scroll-steps" ref={stepsRef} aria-hidden="true">
					{beats.map((b) => (
						<li key={b.scene} className="ti-scroll-step" data-scene={b.scene} />
					))}
				</ol>
			</div>

			<span id={endId} className="ti-figure-end" tabIndex={-1} />
			<figcaption className="ti-figcaption">{figcaption}</figcaption>
		</figure>
	);
}
