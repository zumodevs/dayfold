import { useEffect, useState } from "react";
import {
  motion,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { desktop } from "./model";
import { useStill, useText } from "./ui";

/** Window buttons drawn by the app. The native title bar is disabled. */
export function WindowControls() {
  const { t } = useText(),
    [full, set] = useState(false);
  useEffect(() => {
    if (!desktop) return;
    const w = getCurrentWindow();
    const sync = () => w.isMaximized().then(set);
    sync();
    const un = w.onResized(sync);
    return () => {
      un.then((fn) => fn());
    };
  }, []);
  if (!desktop) return null;
  const w = getCurrentWindow();
  return (
    <div className="controls">
      <button
        aria-label={t("Minimize", "Réduire")}
        onClick={() => w.minimize()}
      >
        <svg viewBox="0 0 10 10">
          <path d="M0 5.5h10" />
        </svg>
      </button>
      <button
        aria-label={
          full ? t("Restore", "Restaurer") : t("Maximize", "Agrandir")
        }
        onClick={() => w.toggleMaximize()}
      >
        <svg viewBox="0 0 10 10">
          {full ? (
            <path d="M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2" />
          ) : (
            <path d="M.5.5h9v9h-9z" />
          )}
        </svg>
      </button>
      <button
        className="shut"
        aria-label={t("Close window", "Fermer la fenêtre")}
        onClick={() => w.close()}
      >
        <svg viewBox="0 0 10 10">
          <path d="m.5.5 9 9m0-9-9 9" />
        </svg>
      </button>
    </div>
  );
}

/** The three sheets of the logo, from back to front. */
export const sheets = [
  "M6 11a6 6 0 0 1 6-6h20a27 27 0 0 1 0 54H12a6 6 0 0 1-6-6z",
  "M6 22a6 6 0 0 1 6-6h20a21.500 21.500 0 0 1 0 43H12a6 6 0 0 1-6-6z",
  "M6 33a6 6 0 0 1 6-6h20a16 16 0 0 1 0 32H12a6 6 0 0 1-6-6z",
];
/**
 * The logo as sheets of glass standing in the window itself.
 * They rise one after the other, then close as `open` reaches zero.
 */
export function Fold({ open, busy }: { open: number; busy?: boolean }) {
  const still = useStill(),
    x = useSpring(0, { stiffness: 60, damping: 16 }),
    y = useSpring(0, { stiffness: 60, damping: 16 });
  useEffect(() => {
    if (still) return;
    const move = (e: PointerEvent) => {
      x.set((e.clientX / innerWidth - 0.5) * 2);
      y.set((e.clientY / innerHeight - 0.5) * 2);
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [still]);
  return (
    <div className={"fold" + (busy ? " work" : "")} aria-hidden>
      <motion.div layoutId="mark">
        <svg viewBox="0 0 64 64">
          <defs>
            <linearGradient id="glass" x2="1" y2="1">
              <stop stopColor="#fff" stopOpacity=".85" />
              <stop offset=".45" stopColor="#fff" stopOpacity=".08" />
              <stop offset="1" stopColor="#fff" stopOpacity=".4" />
            </linearGradient>
            {["#ffb48a #ff8d52", "#ff9a5e #ff6f2c", "#ff7636 #e23d06"].map(
              (c, i) => (
                <linearGradient key={c} id={"sheet" + i} x2="0" y2="1">
                  <stop stopColor={c.split(" ")[0]} />
                  <stop offset="1" stopColor={c.split(" ")[1]} />
                </linearGradient>
              ),
            )}
          </defs>
          {sheets.map((d, i) => (
            <Leaf key={d} d={d} i={i} open={open} x={x} y={y} />
          ))}
        </svg>
      </motion.div>
    </div>
  );
}
function Leaf({
  d,
  i,
  open,
  x,
  y,
}: {
  d: string;
  i: number;
  open: number;
  x: MotionValue<number>;
  y: MotionValue<number>;
}) {
  const depth = 2 - i,
    px = useTransform(x, (v) => v * (0.5 + depth * 0.9)),
    py = useTransform(y, (v) => v * (0.4 + depth * 0.6));
  return (
    <motion.g style={{ x: px, y: py }}>
      <motion.g
        initial={{ y: 34 - i * 6, opacity: 0 }}
        animate={{ x: depth * open * 2.6, y: -depth * open * 3.2, opacity: 1 }}
        transition={{
          type: "spring",
          stiffness: 55,
          damping: 13,
          delay: 0.1 + depth * 0.09,
          opacity: { duration: 0.5, delay: 0.1 + depth * 0.09 },
        }}
      >
        <path
          d={d}
          fill={`url(#sheet${i})`}
          fillOpacity={[0.42, 0.66, 0.96][i]}
        />
        <path d={d} fill="none" stroke="url(#glass)" strokeWidth=".35" />
      </motion.g>
    </motion.g>
  );
}
