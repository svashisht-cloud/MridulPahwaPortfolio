/** Shared checks for the interactive effects (client only). */

/** A mouse or trackpad that can hover: cursor effects only make sense here. */
export function finePointer(): boolean {
	return typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export function reducedMotion(): boolean {
	return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Follows a target with easing on requestAnimationFrame; sleeps when it arrives. */
export function follower(apply: (x: number, y: number) => void, ease = 0.18) {
	let x = 0,
		y = 0,
		tx = 0,
		ty = 0,
		raf = 0,
		started = false;
	const tick = () => {
		x += (tx - x) * ease;
		y += (ty - y) * ease;
		apply(x, y);
		raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(tick) : 0;
	};
	return {
		to(nx: number, ny: number) {
			tx = nx;
			ty = ny;
			if (!started) {
				// First move: jump there instead of flying in from the corner.
				x = nx;
				y = ny;
				started = true;
			}
			if (!raf) raf = requestAnimationFrame(tick);
		},
		stop() {
			cancelAnimationFrame(raf);
			raf = 0;
		},
	};
}
