"use client";

import { useEffect, useRef } from "react";

/**
 * Master switch for seasonal snowfall overlay.
 * Set to false to turn off snowfall once winter wraps up.
 */
export const SNOWFALL_ENABLED = true;

interface Flake {
	x: number;
	y: number;
	radius: number;
	speedY: number;
	swayAmp: number;
	swaySpeed: number;
	swayPhase: number;
	opacity: number;
	crystal: boolean;
	rotation: number;
	rotationSpeed: number;
}

function drawCrystal(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	radius: number,
	rotation: number,
) {
	ctx.save();
	ctx.translate(x, y);
	ctx.rotate(rotation);
	ctx.beginPath();
	for (let i = 0; i < 6; i++) {
		const angle = (i * Math.PI) / 3;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		ctx.moveTo(0, 0);
		ctx.lineTo(cos * radius, sin * radius);

		// Tiny side branches on larger crystals for an old-school snowflake look
		if (radius >= 4.2) {
			const branchDist = radius * 0.58;
			const branchLen = radius * 0.32;
			const bx = cos * branchDist;
			const by = sin * branchDist;
			ctx.moveTo(bx, by);
			ctx.lineTo(
				bx + Math.cos(angle + 0.65) * branchLen,
				by + Math.sin(angle + 0.65) * branchLen,
			);
			ctx.moveTo(bx, by);
			ctx.lineTo(
				bx + Math.cos(angle - 0.65) * branchLen,
				by + Math.sin(angle - 0.65) * branchLen,
			);
		}
	}
	ctx.stroke();
	ctx.restore();
}

export default function Snowfall() {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		if (!SNOWFALL_ENABLED) return;

		const reducedMotion = window.matchMedia(
			"(prefers-reduced-motion: reduce)",
		);
		if (reducedMotion.matches) return;

		const canvas = canvasRef.current;
		if (!canvas) return;
		const ctx = canvas.getContext("2d");
		if (!ctx) return;

		let width = window.innerWidth;
		let height = window.innerHeight;
		let dpr = Math.min(window.devicePixelRatio || 1, 2);

		const resize = () => {
			width = window.innerWidth;
			height = window.innerHeight;
			dpr = Math.min(window.devicePixelRatio || 1, 2);
			canvas.width = Math.floor(width * dpr);
			canvas.height = Math.floor(height * dpr);
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		};

		resize();

		const targetCount = width < 640 ? 28 : width < 1024 ? 42 : 58;
		const makeFlake = (randomY: boolean): Flake => {
			const crystal = Math.random() < 0.32;
			const radius = crystal
				? 3.4 + Math.random() * 3.4
				: 1.5 + Math.random() * 2.6;
			return {
				x: Math.random() * width,
				y: randomY ? Math.random() * height : -12 - Math.random() * 24,
				radius,
				speedY: 0.45 + Math.random() * 0.95,
				swayAmp: 0.35 + Math.random() * 0.8,
				swaySpeed: 0.008 + Math.random() * 0.014,
				swayPhase: Math.random() * Math.PI * 2,
				opacity: 0.55 + Math.random() * 0.4,
				crystal,
				rotation: Math.random() * Math.PI * 2,
				rotationSpeed: (Math.random() - 0.5) * 0.015,
			};
		};

		const flakes: Flake[] = Array.from({ length: targetCount }, () =>
			makeFlake(true),
		);

		let rafId = 0;
		let paused = document.hidden;
		let lastTime = performance.now();

		const render = (now: number) => {
			if (paused) return;

			// Normalize step to ~60fps and clamp after tab wakeups
			const dt = Math.min((now - lastTime) / 16.667, 2.5);
			lastTime = now;

			ctx.clearRect(0, 0, width, height);

			for (const flake of flakes) {
				flake.swayPhase += flake.swaySpeed * dt;
				flake.y += flake.speedY * dt;
				flake.x += Math.sin(flake.swayPhase) * flake.swayAmp * dt;
				flake.rotation += flake.rotationSpeed * dt;

				if (flake.y > height + 16) {
					Object.assign(flake, makeFlake(false));
				} else if (flake.x < -16) {
					flake.x = width + 12;
				} else if (flake.x > width + 16) {
					flake.x = -12;
				}

				ctx.save();
				ctx.globalAlpha = flake.opacity;
				// Subtle cool-slate halo keeps white flakes visible on light backgrounds
				ctx.shadowColor = "rgba(84, 108, 128, 0.38)";
				ctx.shadowBlur = 3;

				if (flake.crystal) {
					ctx.strokeStyle = "#ffffff";
					ctx.lineWidth = flake.radius >= 4.5 ? 1.2 : 1;
					ctx.lineCap = "round";
					drawCrystal(
						ctx,
						flake.x,
						flake.y,
						flake.radius,
						flake.rotation,
					);
				} else {
					ctx.fillStyle = "#ffffff";
					ctx.beginPath();
					ctx.arc(flake.x, flake.y, flake.radius, 0, Math.PI * 2);
					ctx.fill();
				}

				ctx.restore();
			}

			rafId = window.requestAnimationFrame(render);
		};

		const handleVisibility = () => {
			paused = document.hidden;
			if (!paused) {
				lastTime = performance.now();
				rafId = window.requestAnimationFrame(render);
			} else if (rafId) {
				window.cancelAnimationFrame(rafId);
			}
		};

		const handleMotionChange = (e: MediaQueryListEvent) => {
			if (e.matches) {
				paused = true;
				if (rafId) window.cancelAnimationFrame(rafId);
				ctx.clearRect(0, 0, width, height);
			}
		};

		window.addEventListener("resize", resize);
		document.addEventListener("visibilitychange", handleVisibility);
		reducedMotion.addEventListener("change", handleMotionChange);

		if (!paused) {
			rafId = window.requestAnimationFrame(render);
		}

		return () => {
			if (rafId) window.cancelAnimationFrame(rafId);
			window.removeEventListener("resize", resize);
			document.removeEventListener("visibilitychange", handleVisibility);
			reducedMotion.removeEventListener("change", handleMotionChange);
		};
	}, []);

	if (!SNOWFALL_ENABLED) return null;

	return (
		<canvas
			ref={canvasRef}
			aria-hidden="true"
			className="pointer-events-none fixed inset-0 z-40 h-full w-full"
		/>
	);
}
