// Orbit camera for the relationship space: free trackball rotation with inertia, eased focus and
// zoom, and a slow turntable for idle movement. Pure state plus one input binding; no rendering.
export type Vec3 = [number, number, number];
type Quat = [number, number, number, number];
type Mat = [number, number, number, number, number, number, number, number, number];

/** Distance at which the whole network fits the viewport. */
export const HOME_DISTANCE = 1250;
/** Anything closer to the eye than this is clipped. */
export const NEAR = 60;
const CLOSEST = 240;
const FARTHEST = 2600;

const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const axis = (x: number, y: number, z: number, angle: number): Quat => {
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};
const unit = (q: Quat): Quat => {
  const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / n, q[1] / n, q[2] / n, q[3] / n];
};
// Seen slightly from above and to one side, so depth reads before anyone touches it.
const HOME = mul(axis(1, 0, 0, -0.3), axis(0, 1, 0, 0.5));

export type Camera = ReturnType<typeof createCamera>;

export function createCamera() {
  let q: Quat = HOME;
  let turn = 0;
  let distance = HOME_DISTANCE;
  let reach = HOME_DISTANCE;
  let spinX = 0;
  let spinY = 0;
  let homing = false;
  const target: Vec3 = [0, 0, 0];
  const goal: Vec3 = [0, 0, 0];
  // View space: x right, y down, z towards the eye. view = m · (world − target).
  const m: Mat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  function refresh() {
    const [x, y, z, w] = mul(q, axis(0, 1, 0, turn));
    m[0] = 1 - 2 * (y * y + z * z);
    m[1] = 2 * (x * y - z * w);
    m[2] = 2 * (x * z + y * w);
    m[3] = 2 * (x * y + z * w);
    m[4] = 1 - 2 * (x * x + z * z);
    m[5] = 2 * (y * z - x * w);
    m[6] = 2 * (x * z - y * w);
    m[7] = 2 * (y * z + x * w);
    m[8] = 1 - 2 * (x * x + y * y);
  }
  refresh();

  return {
    m,
    target,
    get distance() {
      return distance;
    },
    /** Tumble about the screen axes. Positive yaw carries the near side to the right. */
    rotate(yaw: number, pitch: number) {
      q = unit(mul(mul(axis(0, 1, 0, yaw), axis(1, 0, 0, pitch)), q));
      homing = false;
      refresh();
    },
    /** Keep tumbling at this angular velocity (rad/s) and let it die away. */
    fling(yaw: number, pitch: number) {
      spinX = yaw;
      spinY = pitch;
    },
    /** Turn the network about its own vertical axis, under whatever angle the viewer chose. */
    drift(angle: number) {
      turn += angle;
    },
    /** Slide the point of interest by world units along the screen axes. */
    pan(dx: number, dy: number) {
      const next: Vec3 = [
        goal[0] - (m[0] * dx + m[3] * dy),
        goal[1] - (m[1] * dx + m[4] * dy),
        goal[2] - (m[2] * dx + m[5] * dy),
      ];
      // Never let the network leave the frame entirely.
      const far = Math.hypot(next[0], next[1], next[2]);
      const keep = far > 700 ? 700 / far : 1;
      for (const i of [0, 1, 2] as const) target[i] = goal[i] = next[i] * keep;
    },
    zoom(factor: number, direct = false) {
      reach = Math.max(CLOSEST, Math.min(FARTHEST, reach * factor));
      if (direct) distance = reach;
    },
    /** Glide to look at a point from a distance; the viewing angle is the viewer's to keep. */
    focus(point: Vec3, from: number) {
      goal[0] = point[0];
      goal[1] = point[1];
      goal[2] = point[2];
      reach = from;
    },
    home() {
      homing = true;
      spinX = spinY = 0;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      goal[0] = goal[1] = goal[2] = 0;
      reach = HOME_DISTANCE;
    },
    /** True once the viewer has left the opening view. The idle turntable does not count. */
    away() {
      const dot = Math.abs(q[0] * HOME[0] + q[1] * HOME[1] + q[2] * HOME[2] + q[3] * HOME[3]);
      return (
        dot < 0.9995 ||
        Math.abs(reach - HOME_DISTANCE) > 12 ||
        Math.hypot(goal[0], goal[1], goal[2]) > 6
      );
    },
    /** Advance every eased value. Returns whether the camera is still moving. */
    step(dt: number, instant: boolean) {
      const k = instant ? 1 : 1 - Math.exp(-dt * 5.2);
      let moving = false;
      for (const i of [0, 1, 2] as const) {
        const gap = goal[i] - target[i];
        if (Math.abs(gap) > 0.05) {
          target[i] += gap * k;
          moving = true;
        } else target[i] = goal[i];
      }
      const gap = reach - distance;
      if (Math.abs(gap) > 0.3) {
        distance += gap * (instant ? 1 : 1 - Math.exp(-dt * 6.5));
        moving = true;
      } else distance = reach;
      if (spinX || spinY) {
        if (instant) spinX = spinY = 0;
        else {
          q = unit(mul(mul(axis(0, 1, 0, spinX * dt), axis(1, 0, 0, spinY * dt)), q));
          const fade = Math.exp(-dt * 2.6);
          spinX *= fade;
          spinY *= fade;
          if (Math.hypot(spinX, spinY) < 0.01) spinX = spinY = 0;
          moving = true;
        }
      }
      if (homing) {
        const dot = q[0] * HOME[0] + q[1] * HOME[1] + q[2] * HOME[2] + q[3] * HOME[3];
        const side = dot < 0 ? -1 : 1;
        q = unit([
          q[0] + (HOME[0] * side - q[0]) * k,
          q[1] + (HOME[1] * side - q[1]) * k,
          q[2] + (HOME[2] * side - q[2]) * k,
          q[3] + (HOME[3] * side - q[3]) * k,
        ]);
        turn -= turn * k;
        if (instant || (1 - Math.abs(dot) < 1e-6 && Math.abs(turn) < 0.002)) {
          q = HOME;
          turn = 0;
          homing = false;
        }
        moving = true;
      }
      refresh();
      return moving;
    },
  };
}

type Input = {
  /** Something changed: draw a frame. */
  wake(): void;
  /** Screen pixels per world unit at the point of interest. */
  scale(): number;
  /** True when the viewer asked for reduced motion: no inertia. */
  calm(): boolean;
  point(x: number, y: number): void;
  leave(): void;
  drag(active: boolean): void;
  tap(x: number, y: number, touch: boolean): void;
  home(x: number, y: number): void;
  escape(): void;
};

/** Drag to orbit, shift- or middle-drag to pan, wheel or pinch to zoom, arrows and +/− keys. */
export function bindOrbit(el: HTMLElement, cam: Camera, on: Input) {
  const touches = new Map<number, { x: number; y: number }>();
  let dragging = false;
  let panning = false;
  let travel = 0;
  let spread = 0;
  let stamp = 0;
  let vx = 0;
  let vy = 0;
  const at = (e: MouseEvent) => {
    const box = el.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  // Radians per pixel: a drag across the short side of the canvas is a little over half a turn.
  const gain = () => 3.4 / Math.max(240, Math.min(el.clientWidth, el.clientHeight));

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
    if (e.button === 1) e.preventDefault();
    el.setPointerCapture(e.pointerId);
    touches.set(e.pointerId, at(e));
    if (touches.size === 1) {
      dragging = false;
      travel = 0;
      panning = e.shiftKey || e.button === 1;
    } else if (!dragging) {
      dragging = true;
      on.drag(true);
    }
    spread = 0;
    stamp = 0;
    vx = vy = 0;
    cam.fling(0, 0);
    on.wake();
  }
  function move(e: PointerEvent) {
    const p = at(e);
    const from = touches.get(e.pointerId);
    // Fingers do not hover; a mouse or pen keeps reporting where it is, even mid-drag.
    if (e.pointerType !== 'touch') on.point(p.x, p.y);
    if (!from) return;
    const dx = p.x - from.x;
    const dy = p.y - from.y;
    touches.set(e.pointerId, p);
    if (touches.size > 1) {
      // Two fingers: pinch to zoom, move together to pan.
      const [a, b] = [...touches.values()];
      if (a && b) {
        const gap = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
        if (spread) cam.zoom(spread / gap, true);
        spread = gap;
      }
      cam.pan(dx / 2 / on.scale(), dy / 2 / on.scale());
    } else {
      if (!dragging) {
        travel += Math.hypot(dx, dy);
        if (travel < (e.pointerType === 'mouse' ? 4 : 9)) return;
        dragging = true;
        on.drag(true);
      }
      if (panning) cam.pan(dx / on.scale(), dy / on.scale());
      else {
        const k = gain();
        cam.rotate(dx * k, -dy * k);
        const now = performance.now();
        if (stamp) {
          const dt = Math.max(8, now - stamp) / 1000;
          vx = vx * 0.5 + ((dx * k) / dt) * 0.5;
          vy = vy * 0.5 + ((-dy * k) / dt) * 0.5;
        }
        stamp = now;
      }
    }
    on.wake();
  }
  function up(e: PointerEvent) {
    const p = touches.get(e.pointerId);
    if (!p) return;
    touches.delete(e.pointerId);
    if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    spread = 0;
    if (touches.size) return;
    if (dragging) {
      const speed = Math.hypot(vx, vy);
      const released = e.type === 'pointerup' && performance.now() - stamp < 90;
      if (released && !panning && !on.calm() && speed > 0.35) {
        const cap = Math.min(1, 7 / speed);
        cam.fling(vx * cap, vy * cap);
      }
      on.drag(false);
    } else if (e.type === 'pointerup') on.tap(p.x, p.y, e.pointerType !== 'mouse');
    dragging = false;
    on.wake();
  }
  function out() {
    if (!touches.size) on.leave();
  }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const delta = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 16 : 1)));
    // Trackpad pinches arrive as small ctrl-wheel deltas.
    cam.zoom(Math.exp(delta * (e.ctrlKey ? 0.01 : 0.0022)));
    on.wake();
  }
  function twice(e: MouseEvent) {
    const p = at(e);
    on.home(p.x, p.y);
  }
  function key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const turn = (
      {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, 1],
        ArrowDown: [0, -1],
      } as Record<string, [number, number]>
    )[e.key];
    if (turn) {
      if (on.calm()) cam.rotate(turn[0] * 0.2, turn[1] * 0.2);
      else cam.fling(turn[0] * 1.1, turn[1] * 1.1);
    } else if (e.key === '+' || e.key === '=') cam.zoom(0.8);
    else if (e.key === '-' || e.key === '_') cam.zoom(1.25);
    else if (e.key === '0' || e.key === 'Home') on.home(-1, -1);
    else if (e.key === 'Escape') on.escape();
    else return;
    e.preventDefault();
    on.wake();
  }
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('pointerleave', out);
  el.addEventListener('wheel', wheel, { passive: false });
  el.addEventListener('dblclick', twice);
  el.addEventListener('keydown', key);
  return () => {
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    el.removeEventListener('pointerleave', out);
    el.removeEventListener('wheel', wheel);
    el.removeEventListener('dblclick', twice);
    el.removeEventListener('keydown', key);
  };
}
