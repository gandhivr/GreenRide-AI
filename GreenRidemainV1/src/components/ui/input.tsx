import * as React from "react";
import { useHydrated } from "@tanstack/react-router";

import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    const field = React.useRef<HTMLInputElement>(null);
    React.useImperativeHandle(ref, () => field.current as HTMLInputElement, []);

    // Text typed before the page's code has loaded is in the field but not in the page's state, and
    // the next render would clear it. Report it once, as if it was typed now.
    const hydrated = useHydrated();
    const reportEarlyText = React.useRef(hydrated ? undefined : props.onChange);
    React.useEffect(() => {
      const el = field.current;
      const report = reportEarlyText.current;
      reportEarlyText.current = undefined;
      if (report && el && el.value !== el.defaultValue)
        report({ target: el, currentTarget: el } as React.ChangeEvent<HTMLInputElement>);
    }, []);

    return (
      <input
        type={type}
        className={cn(
          "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className,
        )}
        ref={field}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
