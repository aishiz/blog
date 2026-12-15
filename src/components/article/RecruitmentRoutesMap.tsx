import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { RECRUITMENT_MAP_GEO } from '../../data/recruitmentMapData';
import { ClaudeConnectionsScene } from './RecruitmentPipelineViz';
import RecruitmentScrollyShell, { type ScrollyBeat } from './RecruitmentScrollyShell';
import './RecruitmentInteractive.css';

type MapScene =
	| 'origins'
	| 'bus'
	| 'border'
	| 'regional'
	| 'asia'
	| 'priced'
	| 'bribes'
	| 'moscow'
	| 'onward'
	| 'claude'
	| 'all';

type RouteKind = 'flight' | 'bus' | 'priced' | 'onward';
type LegendKey = RouteKind | 'hub' | 'stop' | 'source' | 'transit' | 'destination';
type LabelSide = 'l' | 'r' | 't' | 'b' | 'br' | 'tl' | 'tr';

interface MapBeat extends ScrollyBeat {
	scene: MapScene;
}

interface PlaceDef {
	name: string;
	x: number;
	y: number;
	side: LabelSide;
	hub?: boolean;
	destination?: boolean;
}

interface RouteDef {
	id: string;
	from: string;
	to: string;
	kind: RouteKind;
	cx: number;
	cy: number;
}

interface SceneSpec {
	box: [number, number, number, number];
	sea?: number;
	draw?: string[][];
	lit?: string[];
	labels: string[];
	countries?: string[];
	key: LegendKey[];
}

interface Camera {
	x: number;
	y: number;
	w: number;
}

const ITEMS = [
	'Откуда едут',
	'Автобусы',
	'Контроль',
	'Перелёты',
	'Через Азию',
	'Расходы и взятки',
	'В Москву',
	'Дальше по РФ',
	'Роль Claude',
	'Все маршруты',
] as const;

const NUMBERED_COUNT = 8;

const BEATS: MapBeat[] = [
	{
		scene: 'origins',
		item: 0,
		text: 'В одном из изученных документов участники операции описали «многоступенчатые» маршруты переправки рекрутов в Россию.',
	},
	{
		scene: 'bus',
		item: 1,
		text: 'Мы зафиксировали автобусные поездки внутри Зимбабве, а также из Хараре в Замбию и Танзанию.',
	},
	{
		scene: 'border',
		item: 2,
		text: 'Нескольким рекрутам отказали в выезде из Хараре: пограничники усомнились, что те действительно едут как туристы.',
	},
	{
		scene: 'regional',
		item: 3,
		text: 'Рекруты «ждут своей очереди» в отелях Хараре и Йоханнесбурга и летят с сопровождающими — иногда бизнес-классом, чтобы не привлекать внимания в аэропортах.',
	},
	{
		scene: 'asia',
		item: 4,
		text: 'Часть маршрутов проходит через Азию. В записях есть маршрут из Найроби в Москву с пересадкой в Куала-Лумпуре.',
	},
	{
		scene: 'priced',
		item: 5,
		subLabel: 'Стоимость маршрутов',
		text: 'Финансовые отчёты операции показывают, во сколько обходились некоторые из этих перелётов.',
	},
	{
		scene: 'bribes',
		item: 5,
		subLabel: 'Взятки на хабах',
		text: 'Операторы закладывали средства на взятки в транзитных узлах. Подтверждений, что взятки фактически выплачивались, мы не нашли.',
	},
	{
		scene: 'moscow',
		item: 6,
		text: 'Зафиксированы рейсы из Йоханнесбурга в Москву. Рекруты проходили границу в аэропорту Шереметьево.',
	},
	{
		scene: 'onward',
		item: 7,
		text: 'Также зафиксированы поездки из Москвы в два отдалённых города Ханты-Мансийского автономного округа.',
	},
	{
		scene: 'claude',
		item: 8,
		text: 'Участники операции использовали Claude для планирования маршрутов и легенд.',
	},
	{
		scene: 'all',
		item: 9,
		text: 'Все маршруты, реконструированные по таблице «Current Routes», спискам билетов и финансовым книгам операции.',
	},
];

const LEGEND_LABELS: Record<LegendKey, string> = {
	flight: 'Авиамаршрут',
	bus: 'Автобус',
	priced: 'Маршрут с ценой',
	onward: 'Дальше по РФ',
	hub: 'Возможный хаб взяток',
	stop: 'Остановка',
	source: 'Страна происхождения',
	transit: 'Транзит',
	destination: 'Назначение',
};

const CLAUDE_PLANNING_USES = [
	{ title: 'Моделирование', text: 'Участники операции просили модель смоделировать маршруты поездок' },
	{
		title: 'Подбор маршрутов',
		text: 'Просили найти транзитные пути, где рекрутов реже останавливают и разворачивают на границе',
	},
	{ title: 'Легенды прикрытия', text: 'Использовали модель для репетиции легенд для общения с пограничниками' },
];

const FULL_BOX: [number, number, number, number] = [270, 78, 1790, 1345];
const SOUTH_BOX: [number, number, number, number] = [250, 865, 640, 1310];
const SOUTH_COUNTRIES = ['ZA', 'ZM', 'TZ', 'NA', 'MZ', 'ZW'];
const BASE_AREA_KEYS: LegendKey[] = ['source', 'transit', 'destination'];

const SCENES: Record<Exclude<MapScene, 'claude'>, SceneSpec> = {
	origins: {
		box: FULL_BOX,
		labels: ['MOW'],
		countries: ['CM', 'CD', 'ZW0', 'BW0'],
		key: BASE_AREA_KEYS,
	},
	bus: {
		box: SOUTH_BOX,
		sea: 150,
		draw: [['gweruHarare'], ['harareLusaka', 'harareDar']],
		labels: ['GWE', 'HRE', 'LUN', 'DAR'],
		countries: SOUTH_COUNTRIES,
		key: ['bus', 'stop', 'source', 'transit'],
	},
	border: {
		box: SOUTH_BOX,
		sea: 150,
		labels: ['HRE', 'GWE'],
		countries: SOUTH_COUNTRIES,
		key: ['bus', 'stop', 'source', 'transit'],
	},
	regional: {
		box: SOUTH_BOX,
		sea: 150,
		draw: [['harareJoburg', 'maunJoburg'], ['gaboroneEntebbe']],
		labels: ['HRE', 'MUB', 'GBE', 'JNB', 'EBB'],
		countries: SOUTH_COUNTRIES,
		key: ['flight', 'bus', 'stop', 'source', 'transit'],
	},
	asia: {
		box: FULL_BOX,
		draw: [
			['joburgKuala', 'joburgHongKong', 'nairobiKuala'],
			['kualaMoscow', 'hongKongMoscow'],
		],
		labels: ['MOW', 'KUL', 'HKG', 'NBO', 'JNB'],
		key: ['flight', 'stop', ...BASE_AREA_KEYS],
	},
	priced: {
		box: FULL_BOX,
		draw: [
			['joburgChina', 'lilongweDar', 'gaboroneDar'],
			['chinaMoscow', 'philippinesMoscow', 'nairobiMoscow', 'darMoscow'],
		],
		labels: ['MOW', 'CHN', 'PHL', 'NBO', 'DAR', 'LLW', 'GBE', 'JNB'],
		key: ['priced', 'flight', 'stop', ...BASE_AREA_KEYS],
	},
	bribes: {
		box: FULL_BOX,
		labels: ['MOW', 'PHL', 'KUL', 'KGL', 'NBO', 'DAR', 'LLW', 'GBE', 'JNB'],
		key: ['hub', 'stop', 'priced', 'flight', ...BASE_AREA_KEYS],
	},
	moscow: {
		box: FULL_BOX,
		draw: [['joburgMoscow', 'kigaliMoscow']],
		lit: ['kualaMoscow', 'hongKongMoscow'],
		labels: ['MOW', 'KUL', 'HKG', 'KGL', 'JNB'],
		key: ['flight', 'hub', 'stop', ...BASE_AREA_KEYS],
	},
	onward: {
		box: [400, 12, 1290, 430],
		draw: [['moscowNizhnevartovsk'], ['nizhnevartovskRaduzhny']],
		labels: ['MOW', 'NIZ', 'RAD'],
		countries: ['KZ'],
		key: ['onward', 'flight', 'destination'],
	},
	all: {
		box: [270, 0, 1790, 1345],
		labels: ['MOW', 'KUL', 'HKG', 'PHL', 'CHN', 'EBB', 'KGL', 'NBO', 'DAR', 'LLW', 'LUN', 'HRE', 'GWE', 'MUB', 'GBE', 'JNB'],
		key: ['flight', 'bus', 'priced', 'onward', 'hub', 'stop', ...BASE_AREA_KEYS],
	},
};

function projectLonLat(lon: number, lat: number): [number, number] {
	return [(796.99 * lon * Math.PI) / 180 + 6.96, 897.19 - (796.79 * lat * Math.PI) / 180];
}

function polyPath(pts: [number, number][]): string {
	return `M${pts.map(([lon, lat]) => projectLonLat(lon, lat).map((v) => v.toFixed(1)).join(' ')).join('L')}Z`;
}

const NORTH_BORDER_EAST: [number, number][] = [
	[29.6, 61.5],
	[30, 61.76],
	[30.94, 62.32],
	[31.29, 62.57],
	[31.53, 62.89],
	[31.25, 63.14],
	[30.42, 63.5],
	[29.99, 63.74],
	[30.2, 64],
];

const NORTH_BORDER_WEST: [number, number][] = [
	[12.6, 61.5],
	[12.16, 61.72],
	[12.3, 62.29],
	[12.11, 62.59],
	[12.22, 63],
	[12, 63.29],
	[12.21, 63.49],
	[12.18, 63.6],
	[12.7, 64],
];

const NORTH_DEST_PATH = polyPath([...NORTH_BORDER_EAST, [40, 64], [42, 66], [137, 66], [137, 61.4]]);
const NORTH_LAND_PATHS = [
	polyPath([
		...NORTH_BORDER_EAST,
		[23.3, 64],
		[22.76, 63.68],
		[22.24, 63.44],
		[22.32, 63.31],
		[21.55, 63.2],
		[21.47, 63.03],
		[21.1, 62.62],
		[21.17, 62.41],
		[21.35, 62.2],
		[21.26, 61.99],
		[21.55, 61.5],
	]),
	polyPath([
		...NORTH_BORDER_WEST,
		[20.8, 64],
		[19.91, 63.61],
		[19.5, 63.42],
		[19.03, 63.24],
		[18.61, 63.18],
		[18.5, 62.99],
		[17.9, 62.89],
		[18.04, 62.6],
		[17.38, 62.46],
		[17.51, 62.17],
		[17.4, 61.87],
		[17.2, 61.5],
	]),
	polyPath([
		...NORTH_BORDER_WEST,
		[10.1, 64],
		[9.6, 63.7],
		[9.1, 63.6],
		[8.4, 63.54],
		[8.58, 63.31],
		[8.1, 63.09],
		[7.6, 63.1],
		[7, 62.96],
		[6.4, 62.55],
		[5.9, 62.42],
		[5.14, 62.16],
		[5.1, 62],
		[4.95, 61.5],
	]),
];

const PLACES: Record<string, PlaceDef> = {
	MOW: { name: 'Москва', x: 530.5, y: 121.9, side: 'l', destination: true },
	CHN: { name: 'Китай', x: 1451.1, y: 424.5, side: 't' },
	HKG: { name: 'Гонконг', x: 1595.3, y: 587, side: 'r' },
	PHL: { name: 'Филиппины', x: 1690.3, y: 694.4, side: 'b', hub: true },
	KUL: { name: 'Куала-Лумпур', x: 1421.7, y: 853.7, side: 'r', hub: true },
	EBB: { name: 'Энтеббе', x: 458.4, y: 896.7, side: 'tl' },
	KGL: { name: 'Кигали', x: 425.3, y: 924.6, side: 'l', hub: true },
	NBO: { name: 'Найроби', x: 519.4, y: 915.4, side: 'tr', hub: true },
	DAR: { name: 'Дар-эс-Салам', x: 552.7, y: 991.8, side: 'r', hub: true },
	LLW: { name: 'Лилонгве', x: 477.3, y: 1091.7, side: 'r', hub: true },
	LUN: { name: 'Лусака', x: 401.2, y: 1111.5, side: 'l' },
	HRE: { name: 'Хараре', x: 439.2, y: 1145.4, side: 'r' },
	GWE: { name: 'Гверу', x: 422, y: 1168, side: 'br' },
	MUB: { name: 'Маун', x: 333, y: 1175.3, side: 'l' },
	GBE: { name: 'Габороне', x: 367.7, y: 1240.3, side: 'l', hub: true },
	JNB: { name: 'Йоханнесбург', x: 397.3, y: 1261.8, side: 'br', hub: true },
	NIZ: { name: 'Нижневартовск', x: 1072.1, y: 49.7, side: 'b' },
	RAD: { name: 'Радужный', x: 1084.4, y: 33.6, side: 'r' },
};

const COUNTRIES: Record<string, { name: string; x: number; y: number }> = Object.fromEntries(
	(
		[
			['ZW', 'Зимбабве', 29.5, -21.8],
			['ZW0', 'Зимбабве', 39.5, -19.4],
			['BW', 'Ботсвана', 23.6, -22.6],
			['BW0', 'Ботсвана', 15.5, -22.4],
			['ZA', 'ЮАР', 25.4, -28.2],
			['ZM', 'Замбия', 27.6, -13.9],
			['MZ', 'Мозамбик', 37.6, -14.6],
			['TZ', 'Танзания', 34.6, -4.9],
			['CD', 'ДР Конго', 23.2, -3],
			['UG', 'Уганда', 32.6, 2.2],
			['KE', 'Кения', 38.2, 1.4],
			['NA', 'Намибия', 17, -22],
			['CM', 'Камерун', 12.4, 4.4],
			['RU', 'Россия', 66, 59.4],
			['KZ', 'Казахстан', 69, 51.2],
		] as [string, string, number, number][]
	).map(([code, name, lon, lat]) => {
		const [x, y] = projectLonLat(lon, lat);
		return [code, { name, x, y }];
	}),
);

function makeRoute(from: string, to: string, bend: number, kind: RouteKind): RouteDef {
	const a = PLACES[from];
	const b = PLACES[to];
	return {
		id: `${from}-${to}`,
		from,
		to,
		kind,
		cx: (a.x + b.x) / 2 - (b.y - a.y) * bend,
		cy: (a.y + b.y) / 2 + (b.x - a.x) * bend,
	};
}

const ROUTES: Record<string, RouteDef> = {
	gweruHarare: makeRoute('GWE', 'HRE', 0, 'bus'),
	harareLusaka: makeRoute('HRE', 'LUN', 0, 'bus'),
	harareDar: makeRoute('HRE', 'DAR', 0.05, 'bus'),
	harareJoburg: makeRoute('HRE', 'JNB', -0.06, 'flight'),
	maunJoburg: makeRoute('MUB', 'JNB', -0.05, 'flight'),
	gaboroneEntebbe: makeRoute('GBE', 'EBB', 0.12, 'flight'),
	joburgKuala: makeRoute('JNB', 'KUL', 0.16, 'flight'),
	joburgHongKong: makeRoute('JNB', 'HKG', 0.16, 'flight'),
	nairobiKuala: makeRoute('NBO', 'KUL', -0.02, 'flight'),
	kualaMoscow: makeRoute('KUL', 'MOW', 0.16, 'flight'),
	hongKongMoscow: makeRoute('HKG', 'MOW', 0.16, 'flight'),
	kigaliMoscow: makeRoute('KGL', 'MOW', 0.16, 'flight'),
	joburgMoscow: makeRoute('JNB', 'MOW', -0.16, 'flight'),
	joburgChina: makeRoute('JNB', 'CHN', 0.16, 'priced'),
	chinaMoscow: makeRoute('CHN', 'MOW', 0.16, 'priced'),
	philippinesMoscow: makeRoute('PHL', 'MOW', 0.16, 'priced'),
	nairobiMoscow: makeRoute('NBO', 'MOW', 0.16, 'priced'),
	lilongweDar: makeRoute('LLW', 'DAR', 0.0125, 'priced'),
	gaboroneDar: makeRoute('GBE', 'DAR', 0.155, 'priced'),
	darMoscow: makeRoute('DAR', 'MOW', 0.1575, 'priced'),
	moscowNizhnevartovsk: makeRoute('MOW', 'NIZ', -0.07, 'onward'),
	nizhnevartovskRaduzhny: makeRoute('NIZ', 'RAD', 0, 'onward'),
};

const MOVING_JOURNEYS: string[][] = [
	['joburgKuala'],
	['joburgHongKong', 'hongKongMoscow'],
	['harareJoburg', 'joburgKuala', 'kualaMoscow'],
	['maunJoburg'],
	['gaboroneEntebbe'],
	['joburgMoscow'],
	['kigaliMoscow'],
];

const SCENE_ORDER = BEATS.map((b) => b.scene);
const BRIBES_IDX = SCENE_ORDER.indexOf('bribes');

const ROUTE_META: Record<string, { scene: MapScene; delay: number }> = Object.fromEntries(
	SCENE_ORDER.flatMap((sc) => {
		if (sc === 'claude') return [];
		const groups = SCENES[sc].draw ?? [];
		return groups.flatMap((group, gIdx) => group.map((rk) => [rk, { scene: sc, delay: 0.25 + gIdx * 0.9 }]));
	}),
);

const PLACE_FIRST_IDX: Record<string, number> = Object.fromEntries(
	Object.keys(PLACES).map((code) => [
		code,
		SCENE_ORDER.findIndex((sc) => {
			if (sc === 'claude') return false;
			const spec = SCENES[sc];
			return (
				spec.labels.includes(code) ||
				(spec.draw?.flat().some((rk) => ROUTES[rk].from === code || ROUTES[rk].to === code) ?? false)
			);
		}),
	]),
);

const SIDE_VECS: Record<LabelSide, [number, number]> = {
	l: [-1, 0],
	r: [1, 0],
	t: [0, -1],
	b: [0, 1],
	br: [0.72, 1],
	tl: [-0.72, -1],
	tr: [0.72, -1],
};

const CROWDED_WHEN_WIDE = new Set(['GWE', 'LUN', 'MUB', 'EBB', 'HRE', 'GBE', 'KGL']);

function quadPoint(route: RouteDef, t: number) {
	const a = PLACES[route.from];
	const b = PLACES[route.to];
	const u = 1 - t;
	return {
		x: u * u * a.x + 2 * t * u * route.cx + t * t * b.x,
		y: u * u * a.y + 2 * t * u * route.cy + t * t * b.y,
	};
}

function computeCamera(spec: SceneSpec, w: number, h: number): Camera {
	const padX = w < 520 ? (spec.box[2] - spec.box[0]) * 0.08 : 0;
	const x0 = spec.box[0] - padX;
	const y0 = spec.box[1];
	const x1 = spec.box[2] + (w < 520 ? padX : spec.sea ?? 0);
	const y1 = spec.box[3];
	const scale = Math.max(Math.min(w / (x1 - x0), h / (y1 - y0)), w / 1842);
	const camW = w / scale;
	const camH = h / scale;
	const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
	return {
		x: clamp((x0 + x1) / 2, 39 + camW / 2, 1881 - camW / 2),
		y: camH >= 1390 ? 692 : clamp((y0 + y1) / 2, -2 + camH / 2, 1388 - camH / 2),
		w: camW,
	};
}

function makeCameraInterpolator(a: Camera, b: Camera): (t: number) => Camera {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const d2 = dx * dx + dy * dy;
	if (d2 < 1e-6) {
		return (t) => ({ x: b.x, y: b.y, w: a.w * Math.pow(b.w / a.w, t) });
	}
	const d = Math.sqrt(d2);
	const rho = 1.35;
	const rho2 = rho * rho;
	const b0 = (b.w * b.w - a.w * a.w + rho2 * rho2 * d2) / (2 * a.w * rho2 * d);
	const b1 = (b.w * b.w - a.w * a.w - rho2 * rho2 * d2) / (2 * b.w * rho2 * d);
	const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
	const S = (Math.log(Math.sqrt(b1 * b1 + 1) - b1) - r0) / rho;
	return (t) => {
		const coshR0 = Math.cosh(r0);
		const u = (a.w / (rho2 * d)) * (coshR0 * Math.tanh(rho * t * S + r0) - Math.sinh(r0));
		return {
			x: a.x + u * dx,
			y: a.y + u * dy,
			w: (a.w * coshR0) / Math.cosh(rho * t * S + r0),
		};
	};
}

function projectRouteSvg(route: RouteDef, k: number, left: number, top: number) {
	let len = 0;
	let prev = quadPoint(route, 0);
	for (let i = 1; i <= 20; i++) {
		const cur = quadPoint(route, i / 20);
		len += Math.hypot(cur.x - prev.x, cur.y - prev.y) * k;
		prev = cur;
	}
	const dst = PLACES[route.to];
	const tStart = Math.min(8 / Math.max(len, 1), 0.3);
	const tEnd = 1 - Math.min((dst.destination ? 13 : dst.hub ? 10 : 8) / Math.max(len, 1), 0.3);
	const pt = (t: number) => {
		const p = quadPoint(route, t);
		return { x: (p.x - left) * k, y: (p.y - top) * k };
	};
	const p0 = pt(tStart);
	const p1 = pt(tEnd);
	const pm = pt((tStart + tEnd) / 2);
	const ctrl = { x: 2 * pm.x - (p0.x + p1.x) / 2, y: 2 * pm.y - (p0.y + p1.y) / 2 };
	const line = `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)}Q${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${p1.x.toFixed(
		1,
	)} ${p1.y.toFixed(1)}`;
	if (len < 28) return { line, head: '' };
	const pNear = pt(tEnd - 6 / len);
	const ang = Math.atan2(p1.y - pNear.y, p1.x - pNear.x);
	const wing = (s: number) =>
		`${(p1.x - 7.5 * Math.cos(ang + 0.58 * s)).toFixed(1)} ${(p1.y - 7.5 * Math.sin(ang + 0.58 * s)).toFixed(1)}`;
	return {
		line,
		head: `M${wing(1)}L${p1.x.toFixed(1)} ${p1.y.toFixed(1)}L${wing(-1)}`,
	};
}

let cachedPaths: {
	islets: Path2D;
	land: Path2D;
	transit: Path2D;
	source: Path2D;
	dest: Path2D;
	northLand: Path2D[];
	northDest: Path2D;
} | null = null;

function getPathCache() {
	if (cachedPaths) return cachedPaths;
	cachedPaths = {
		islets: new Path2D(RECRUITMENT_MAP_GEO.islets),
		land: new Path2D(RECRUITMENT_MAP_GEO.land),
		transit: new Path2D(Object.values(RECRUITMENT_MAP_GEO.transit).join('')),
		source: new Path2D(Object.values(RECRUITMENT_MAP_GEO.src).join('')),
		dest: new Path2D(RECRUITMENT_MAP_GEO.dest),
		northLand: NORTH_LAND_PATHS.map((d) => new Path2D(d)),
		northDest: new Path2D(NORTH_DEST_PATH),
	};
	return cachedPaths;
}

function drawBasemapCanvas(canvas: HTMLCanvasElement, w: number, h: number, cam: Camera) {
	const ctx = canvas.getContext('2d');
	if (!ctx || w <= 0 || h <= 0) return;

	const dpr = Math.min(2, window.devicePixelRatio || 1);
	const pw = Math.ceil(w * dpr);
	const ph = Math.ceil(h * dpr);
	if (canvas.width !== pw || canvas.height !== ph) {
		canvas.width = pw;
		canvas.height = ph;
	}

	const cs = getComputedStyle(canvas);
	const color = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
	const sea = color('--ti-map-sea', '#0d152e');
	const land = color('--ti-map-land', '#1d2346');
	const border = color('--ti-map-border', '#0f1530');
	const source = color('--ti-map-source', '#2b6cb0');
	const transit = color('--ti-map-transit', '#7a5b24');
	const dest = color('--ti-map-destination', '#963547');

	const k = w / cam.w;
	const left = cam.x - cam.w / 2;
	const top = cam.y - h / k / 2;
	const paths = getPathCache();
	const strokePx = Math.min(2.2, Math.max(0.8, 0.55 + 0.5 * k));

	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.fillStyle = sea;
	ctx.fillRect(0, 0, w, h);

	ctx.setTransform(dpr * k, 0, 0, dpr * k, -dpr * k * left, -dpr * k * top);
	ctx.lineJoin = 'round';

	// Северная полоса (Скандинавия + север РФ, y ∈ [-4, 39.6])
	ctx.save();
	ctx.beginPath();
	ctx.rect(39, -4, 1842, 43.6);
	ctx.clip();
	ctx.lineWidth = strokePx / k;
	ctx.strokeStyle = border;
	for (const p of paths.northLand) {
		ctx.fillStyle = land;
		ctx.fill(p);
		ctx.stroke(p);
	}
	ctx.fillStyle = dest;
	ctx.fill(paths.northDest);
	ctx.stroke(paths.northDest);
	ctx.restore();

	// Основная область карты (y ∈ [39, 1388])
	ctx.save();
	ctx.beginPath();
	ctx.rect(39, 39, 1842, 1349);
	ctx.clip();
	const layers: [Path2D, string][] = [
		[paths.islets, land],
		[paths.land, land],
		[paths.transit, transit],
		[paths.source, source],
		[paths.dest, dest],
	];
	for (const [p, fill] of layers) {
		ctx.fillStyle = fill;
		ctx.fill(p, 'evenodd');
		ctx.strokeStyle = fill;
		ctx.lineWidth = 0.85;
		ctx.stroke(p);
	}
	ctx.strokeStyle = border;
	ctx.lineWidth = strokePx / k;
	for (const [p] of layers.slice(1)) {
		ctx.stroke(p);
	}
	ctx.restore();
}

function LegendGlyph({ item }: { item: LegendKey }) {
	if (item === 'flight' || item === 'bus' || item === 'priced' || item === 'onward') {
		const cls =
			item === 'bus'
				? 'ti-map-stroke ti-map-stroke-bus'
				: item === 'priced'
					? 'ti-map-stroke ti-map-stroke-priced'
					: item === 'onward'
						? 'ti-map-stroke ti-map-stroke-onward'
						: 'ti-map-stroke';
		return (
			<svg width="22" height="10" style={{ overflow: 'visible' }} aria-hidden="true">
				<path d="M2 5H20" className={cls} />
			</svg>
		);
	}
	if (item === 'hub' || item === 'stop') {
		return (
			<svg width="14" height="14" aria-hidden="true">
				<circle
					cx="7"
					cy="7"
					r={item === 'hub' ? 5 : 4}
					fill={item === 'hub' ? 'var(--ti-hub)' : 'var(--ti-card-bg)'}
					stroke="var(--ti-route)"
					strokeWidth={1.8}
				/>
			</svg>
		);
	}
	const bg =
		item === 'source'
			? 'var(--ti-map-source)'
			: item === 'transit'
				? 'var(--ti-map-transit)'
				: 'var(--ti-map-destination)';
	return <i className="ti-legend-swatch" style={{ background: bg }} />;
}

function InsetCard({ scene }: { scene: MapScene }) {
	if (scene === 'border') {
		return (
			<div className="ti-map-inset ti-map-inset-msg" key="border">
				<b>Приложение OneClickVisa</b>
				<p>
					«<mark className="ti-mark">Не упоминайте Россию</mark>, особенно военную тематику.»
				</p>
			</div>
		);
	}
	if (scene === 'priced') {
		return (
			<div className="ti-map-inset" key="priced">
				<div className="ti-readout ti-readout-left">
					<b>$2 300–$3 960</b>
					<span>стоимость маршрута с ценой (189 500–325 000 ₽)</span>
				</div>
			</div>
		);
	}
	if (scene === 'bribes') {
		return (
			<div className="ti-map-inset" key="bribes">
				<div className="ti-readout ti-readout-left">
					<b>$100–$200</b>
					<span>взятка, заложенная в маршрутном листе на каждом хабе</span>
				</div>
			</div>
		);
	}
	if (scene === 'moscow') {
		return (
			<div className="ti-map-inset" key="moscow">
				<div className="ti-readout ti-readout-left">
					<b>Не менее 15</b>
					<span>рекрутов зафиксированы как прибывшие в Россию</span>
				</div>
			</div>
		);
	}
	if (scene === 'onward') {
		return (
			<div className="ti-map-inset" key="onward">
				<dl className="ti-map-towns">
					<div>
						<dt>Нижневартовск</dt>
						<dd>Предположительно место расположения военного комиссариата (пункта отбора)</dd>
					</div>
					<div>
						<dt>Радужный</dt>
						<dd>Предположительно город, куда часть рекрутов возили за ИНН, СНИЛС и банковскими счетами</dd>
					</div>
				</dl>
			</div>
		);
	}
	return null;
}

const MAP_FIGCAPTION =
	'Маршруты и аэропорты, через которые рекрутов переправляли из стран Южной и Центральной Африки в Москву, реконструированные по собственной таблице операции «Current Routes», спискам авиабилетов и финансовым книгам. Каждая движущаяся точка на итоговой схеме — отдельный маршрут. Оранжевые точки обозначают транзитные хабы, для которых в маршрутном листе заложена взятка $100–$200. «Маршруты с ценой» — маршруты с документально зафиксированной стоимостью 189 500–325 000 ₽ (примерно $2 300–$3 960).';

function RoutesMapStage({ beatIdx }: { beatIdx: number }) {
	const [size, setSize] = useState({ w: 860, h: 460 });
	const [settled, setSettled] = useState(true);
	const [themeTick, setThemeTick] = useState(0);

	const maskPrefix = useId().replace(/:/g, '');
	const frameRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const svgRef = useRef<SVGSVGElement>(null);

	const beat = BEATS[beatIdx];
	const isMapVisible = beat.scene !== 'claude';
	const mapSceneKey: Exclude<MapScene, 'claude'> = isMapVisible ? beat.scene : 'all';
	const spec = SCENES[mapSceneKey];

	const targetCam = useMemo(() => computeCamera(spec, size.w, size.h), [spec, size.w, size.h]);
	const [cam, setCam] = useState<Camera>(targetCam);
	const camRef = useRef<Camera>(targetCam);
	const prevSceneRef = useRef<string>(mapSceneKey);

	// Следим за переключением темы (dark / light) для перерисовки Canvas
	useEffect(() => {
		const mo = new MutationObserver(() => setThemeTick((t) => t + 1));
		mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
		return () => mo.disconnect();
	}, []);

	// Размер контейнера карты
	useEffect(() => {
		const el = frameRef.current;
		if (!el) return;
		const update = () => {
			const rect = el.getBoundingClientRect();
			if (rect.width > 0 && rect.height > 0) {
				setSize((prev) =>
					Math.abs(prev.w - rect.width) < 1 && Math.abs(prev.h - rect.height) < 1
						? prev
						: { w: rect.width, h: rect.height },
				);
			}
		};
		update();
		const ro = new ResizeObserver(update);
		ro.observe(el);
		return () => ro.disconnect();
	}, [isMapVisible]);

	// Плавный гиперболический перелёт камеры между сценами
	useEffect(() => {
		const from = camRef.current;
		const sameScene = prevSceneRef.current === mapSceneKey;
		prevSceneRef.current = mapSceneKey;

		const noMotion =
			typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const unchanged =
			Math.abs(from.x - targetCam.x) < 0.2 &&
			Math.abs(from.y - targetCam.y) < 0.2 &&
			Math.abs(from.w - targetCam.w) < 0.2;

		if (sameScene || noMotion || unchanged) {
			camRef.current = targetCam;
			setCam(targetCam);
			setSettled(true);
			return;
		}

		const interp = makeCameraInterpolator(from, targetCam);
		let raf = 0;
		let t0 = 0;
		setSettled(false);

		const tick = (now: number) => {
			if (!t0) t0 = now;
			const p = Math.min(1, (now - t0) / 950);
			const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
			const next = p >= 1 ? targetCam : interp(ease);
			camRef.current = next;
			setCam(next);
			if (p < 1) {
				raf = requestAnimationFrame(tick);
			} else {
				setSettled(true);
			}
		};
		raf = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(raf);
	}, [mapSceneKey, targetCam]);

	// Отрисовка базовой карты на Canvas
	useEffect(() => {
		if (!isMapVisible || !canvasRef.current) return;
		drawBasemapCanvas(canvasRef.current, size.w, size.h, cam);
	}, [isMapVisible, size.w, size.h, cam, themeTick]);

	// Сброс времени SVG-анимации точек при входе в сцену «Все маршруты»
	const showMovingDots = beat.scene === 'all' && settled;
	useEffect(() => {
		if (showMovingDots) {
			try {
				svgRef.current?.setCurrentTime(0);
			} catch {
				// В некоторых окружениях setCurrentTime недоступен
			}
		}
	}, [showMovingDots]);

	const k = size.w / cam.w;
	const left = cam.x - cam.w / 2;
	const top = cam.y - size.h / k / 2;
	const isWideZoom = k < 0.36;
	const isAll = beat.scene === 'all';
	const litSet = useMemo(() => new Set(spec.lit ?? []), [spec.lit]);
	const labelSet = useMemo(() => new Set(spec.labels), [spec.labels]);
	const countrySet = useMemo(() => new Set(spec.countries ?? []), [spec.countries]);

	if (beat.scene === 'claude') {
		return <ClaudeConnectionsScene key="claude" role="Планирование" uses={CLAUDE_PLANNING_USES} />;
	}

	return (
		<div className="ti-map-stage">
			<div className="ti-map-viewport">
				<div className="ti-map-frame" ref={frameRef}>
					<canvas ref={canvasRef} className="ti-map-canvas" />
					<svg ref={svgRef} className="ti-map-overlay" viewBox={`0 0 ${size.w} ${size.h}`}>
						{/* Подписи стран */}
						{Object.entries(COUNTRIES).map(([code, c]) => {
							const px = (c.x - left) * k;
							const py = (c.y - top) * k;
							const shown =
								settled &&
								countrySet.has(code) &&
								size.w > 460 &&
								px > 36 &&
								px < size.w - 36 &&
								py > 18 &&
								py < size.h - 14;
							return (
								<text
									key={code}
									x={px}
									y={py}
									className="ti-map-country"
									data-shown={shown ? 'true' : 'false'}
								>
									{c.name}
								</text>
							);
						})}

						{/* Дуги маршрутов */}
						{Object.entries(ROUTES).map(([rk, route]) => {
							const meta = ROUTE_META[rk];
							if (!meta) return null;
							const firstIdx = SCENE_ORDER.indexOf(meta.scene);
							const isShown = firstIdx <= beatIdx;
							if (!isShown) return null;

							const isDrawing = meta.scene === beat.scene;
							const isDim = !isAll && !isDrawing && !litSet.has(rk);
							const isSolid = route.kind === 'flight' || route.kind === 'onward';
							const geom = projectRouteSvg(route, k, left, top);
							const maskId = `${maskPrefix}-${rk}`;
							const strokeClass =
								route.kind === 'bus'
									? 'ti-map-stroke ti-map-stroke-bus'
									: route.kind === 'priced'
										? 'ti-map-stroke ti-map-stroke-priced'
										: route.kind === 'onward'
											? 'ti-map-stroke ti-map-stroke-onward ti-map-stroke-solid'
											: 'ti-map-stroke ti-map-stroke-solid';

							return (
								<g
									key={`${rk}-${isDrawing ? beat.scene : 'shown'}`}
									className={`ti-map-route ${isDrawing ? 'ti-map-drawing' : ''}`}
									data-dim={isDim ? 'true' : 'false'}
									style={{ '--d': `${meta.delay}s` } as React.CSSProperties}
								>
									{!isSolid && isDrawing && (
										<mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
											<path d={geom.line} pathLength={1} className="ti-map-reveal" />
										</mask>
									)}
									<g mask={!isSolid && isDrawing ? `url(#${maskId})` : undefined}>
										{route.kind === 'flight' && (
											<path d={geom.line} pathLength={1} className="ti-map-casing" />
										)}
										<path d={geom.line} pathLength={isSolid ? 1 : undefined} className={strokeClass} />
									</g>
									{isSolid && geom.head && (
										<path
											d={geom.head}
											className="ti-map-head"
											style={isDrawing ? { animationDelay: `${(meta.delay + 1.0).toFixed(2)}s` } : undefined}
										/>
									)}
								</g>
							);
						})}

						{/* Движущиеся точки рейсов в сцене «Все маршруты» */}
						{showMovingDots &&
							MOVING_JOURNEYS.map((legs, jIdx) => {
								const segs = legs.map((rk) => ROUTES[rk]);
								const start = PLACES[segs[0].from];
								const pathD = `M${((start.x - left) * k).toFixed(1)} ${((start.y - top) * k).toFixed(1)}${segs
									.map((r) => {
										const dst = PLACES[r.to];
										return `Q${((r.cx - left) * k).toFixed(1)} ${((r.cy - top) * k).toFixed(1)} ${(
											(dst.x - left) *
											k
										).toFixed(1)} ${((dst.y - top) * k).toFixed(1)}`;
									})
									.join('')}`;
								const dist = segs.reduce(
									(acc, r) => acc + Math.hypot(PLACES[r.to].x - PLACES[r.from].x, PLACES[r.to].y - PLACES[r.from].y),
									0,
								);
								const travelDur = Math.min(7, Math.max(2.4, dist / 240));
								const totalDur = travelDur + 1.5;
								const frac = (travelDur / totalDur).toFixed(3);
								const fadeOutStart = Math.max(0.08, Number(frac) - 0.05).toFixed(3);
								const begin = `${(0.3 + jIdx * 0.85).toFixed(1)}s`;
								return (
									<circle key={legs.join(',')} r={4.8} className="ti-map-journey" opacity={0}>
										<animateMotion
											path={pathD}
											dur={`${totalDur.toFixed(2)}s`}
											begin={begin}
											repeatCount="indefinite"
											calcMode="linear"
											keyPoints="0;1;1"
											keyTimes={`0;${frac};1`}
										/>
										<animate
											attributeName="opacity"
											values="0;1;1;0;0"
											keyTimes={`0;0.06;${fadeOutStart};${frac};1`}
											dur={`${totalDur.toFixed(2)}s`}
											begin={begin}
											repeatCount="indefinite"
										/>
									</circle>
								);
							})}

						{/* Города и хабы */}
						{Object.entries(PLACES).map(([code, p]) => {
							if (PLACE_FIRST_IDX[code] > beatIdx) return null;
							const px = (p.x - left) * k;
							const py = (p.y - top) * k;
							if (px < -30 || px > size.w + 30 || py < -30 || py > size.h + 30) return null;

							const isBribeHub = Boolean(p.hub && beatIdx >= BRIBES_IDX);
							const r = p.destination ? 7.5 : isBribeHub ? (isWideZoom ? 4.8 : 6) : isWideZoom ? 3.2 : 4.5;
							const showLabel =
								labelSet.has(code) && !(isWideZoom && CROWDED_WHEN_WIDE.has(code)) && (size.w > 340 || p.destination);

							let [vx, vy] = SIDE_VECS[p.side];
							const estW = p.name.length * 7.2;
							if ((vy > 0 && py + r + 20 > size.h) || (vy < 0 && py - r - 18 < 0)) {
								vx = 1;
								vy = 0;
							}
							if (vx > 0 && px + r + 12 + estW > size.w) vx = -1;
							else if (vx < 0 && px - r - 12 - estW < 0) vx = 1;

							const dx = vx === 0 ? Math.min(0, size.w - 8 - px - estW / 2) : vx * (r + 6);
							const dy = vy === 0 ? 4 : vy * (r + 4) + (vy > 0 ? 11 : 0);
							const anchor = vx > 0 ? 'start' : vx < 0 ? 'end' : 'middle';

							return (
								<g key={code} transform={`translate(${px.toFixed(1)} ${py.toFixed(1)})`}>
									<circle r={r + 2} fill="var(--ti-map-sea)" />
									<circle
										r={r}
										fill={isBribeHub ? 'var(--ti-hub)' : 'var(--ti-card-bg)'}
										stroke="var(--ti-route)"
										strokeWidth={p.destination ? 2.6 : 1.8}
									/>
									{p.destination && <circle r={2.8} fill="var(--ti-route)" />}
									<text
										x={dx}
										y={dy}
										textAnchor={anchor}
										className="ti-map-city-name"
										data-shown={showLabel ? 'true' : 'false'}
									>
										{p.name}
									</text>
								</g>
							);
						})}
					</svg>
				</div>

				<InsetCard scene={beat.scene} />
			</div>

			<div className="ti-legend" aria-label="Условные обозначения">
				{spec.key.map((item) => (
					<span className="ti-legend-item" key={item}>
						<LegendGlyph item={item} />
						{LEGEND_LABELS[item]}
					</span>
				))}
			</div>
		</div>
	);
}

export default function RecruitmentRoutesMap() {
	return (
		<RecruitmentScrollyShell
			eyebrow="Интерактивная карта · Маршруты GTG-23003"
			title="«Многоступенчатые» маршруты рекрутов из родных стран в Москву"
			ariaLabel="Интерактивная карта многоступенчатых маршрутов рекрутов в Москву"
			items={ITEMS}
			numberedCount={NUMBERED_COUNT}
			beats={BEATS}
			figcaption={MAP_FIGCAPTION}
			autoplayMs={4800}
			stageClassName="ti-stage-map"
		>
			{(beatIdx) => <RoutesMapStage beatIdx={beatIdx} />}
		</RecruitmentScrollyShell>
	);
}
