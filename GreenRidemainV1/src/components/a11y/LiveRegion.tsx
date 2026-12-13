import { motion } from "framer-motion";
import type { ReactNode } from "react";

/**
 * C10: screen-reader live regions for form feedback.
 *
 * `FormAlert` announces its contents assertively (it interrupts the screen reader),
 * which is what we want for validation and submit errors. `LiveStatus` announces
 * politely (it waits for a pause), which is right for success and progress messages.
 *
 * Both forward `className` so each page keeps its own styling, and both fade in so
 * they can drop straight in where a plain `<div>` or `motion.div` was used before.
 * Render them conditionally (e.g. `{error && <FormAlert>…</FormAlert>}`) so the region
 * is announced when it appears.
 */
const enter = {
  initial: { opacity: 0, y: -6 },
  animate: { opacity: 1, y: 0 },
};

export function FormAlert({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      initial={enter.initial}
      animate={enter.animate}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function LiveStatus({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      initial={enter.initial}
      animate={enter.animate}
      className={className}
    >
      {children}
    </motion.div>
  );
}
