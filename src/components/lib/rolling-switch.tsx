"use client";

import { play as cue } from "cuelume";
import { motion, MotionConfig, Transition } from "framer-motion";
import { useState } from "react";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";

const TRACK_W = 112;
const TRACK_H = 56;
const BORDER = 4;
/** Knob fills the track's inner height, so both ends land square. */
const KNOB = TRACK_H - BORDER * 2;
const TRAVEL = TRACK_W - BORDER * 2 - KNOB;

const TRANSITION: Transition = {
  type: "spring",
  duration: 0.8,
  bounce: 0,
};

export type RollingSwitchSize = "sm" | "md" | "lg";

/* The switch is drawn at one size and scaled as a whole, so the neumorphic
   shadows and the knob highlight stay proportional at every size. */
const SIZE_SCALE: Record<RollingSwitchSize, number> = {
  sm: 0.75,
  md: 1,
  lg: 1.25,
};

export type RollingSwitchProps = {
  size?: RollingSwitchSize;
};

export default function RollingSwitch({ size = "md" }: RollingSwitchProps) {
  const [toggled, setToggled] = useState(true);
  const scale = SIZE_SCALE[size];

  return (
    <div className="flex items-center justify-center p-8 font-sans">
      <div
        className="flex items-center justify-center"
        style={{ width: TRACK_W * scale, height: TRACK_H * scale }}
      >
        <MotionConfig transition={TRANSITION}>
          <Switch
            checked={toggled}
            onCheckedChange={(on) => {
              cue("toggle", { direction: on ? "forward" : "back" });
              setToggled(on);
            }}
            aria-label="Notifications"
            className="relative flex shrink-0 cursor-pointer items-center overflow-hidden rounded-full border-4 border-stone-100 bg-stone-100 dark:border-stone-800 dark:bg-stone-800"
            style={{
              width: TRACK_W,
              height: TRACK_H,
              transform: scale === 1 ? undefined : `scale(${scale})`,
            }}
          >
            <motion.span
              aria-hidden
              className="absolute inset-0 rounded-full bg-blue-500 dark:bg-blue-400"
              animate={{
                clipPath: toggled
                  ? "inset(0% 25% 0% 0%)"
                  : "inset(0% 75% 0% 0%)",
              }}
            />

            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full shadow-[inset_10px_10px_16px_rgba(0,0,0,0.45),inset_2px_2px_2px_rgba(0,0,0,0.25),inset_-1px_0px_1px_rgba(255,255,255,1),inset_-2px_0px_10px_rgba(255,255,255,0.1)] dark:shadow-[inset_10px_10px_16px_rgba(0,0,0,0.7),inset_2px_2px_2px_rgba(0,0,0,0.55),inset_-1px_0px_1px_rgba(255,255,255,0.16),inset_-2px_0px_10px_rgba(255,255,255,0.05)]"
            />

            <SwitchThumb
              render={
                <motion.span
                  className="relative block rounded-full"
                  style={{ width: KNOB, height: KNOB }}
                  animate={{ x: toggled ? TRAVEL : 0 }}
                />
              }
            >
              <span className="absolute inset-0 rounded-full bg-stone-100 dark:bg-stone-900" />

              <motion.span
                className="absolute inset-0 rounded-full bg-blue-500 dark:bg-blue-400"
                animate={{
                  clipPath: toggled
                    ? "inset(0% 0% 0% 0%)"
                    : "inset(0% 100% 0% 0%)",
                }}
              />

              <span className="pointer-events-none absolute inset-0 z-20 rounded-full shadow-[inset_-5px_-5px_14px_rgba(0,0,0,0.25),inset_-5px_-4px_10px_rgba(0,0,0,0.15),inset_1px_1px_4px_1px_rgba(255,255,255,0.1),inset_1px_1px_2px_1px_rgba(255,255,255,0.1),6px_5px_8px_rgba(0,0,0,0.4),2px_2px_2px_rgba(0,0,0,0.25)] before:absolute before:top-[8px] before:left-[9px] before:h-[3px] before:w-[6px] before:rotate-[-40deg] before:rounded-full before:bg-white/20 dark:shadow-[inset_-5px_-5px_14px_rgba(0,0,0,0.5),inset_-5px_-4px_10px_rgba(0,0,0,0.35),inset_1px_1px_4px_rgba(255,255,255,0.09),inset_1px_1px_2px_rgba(255,255,255,0.07),6px_5px_8px_rgba(0,0,0,0.6),2px_2px_2px_rgba(0,0,0,0.45)] dark:before:bg-white/10" />
            </SwitchThumb>
          </Switch>
        </MotionConfig>
      </div>
    </div>
  );
}
