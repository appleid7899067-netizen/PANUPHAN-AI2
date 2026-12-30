import React from "react";
import { Search } from "lucide-react";
import { cn } from "#/utils/utils";

interface ModelPickerSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  testId?: string;
  focusOnMount?: boolean;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
  className?: string;
}

/**
 * The search box pinned to the top of every Arena-style model picker
 * (settings panel and chat composer menus share this exact field).
 */
export function ModelPickerSearchInput({
  value,
  onChange,
  placeholder,
  testId,
  focusOnMount,
  onKeyDown,
  className,
}: ModelPickerSearchInputProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Focus on mount when requested (picker panels): ref-based so it does not
  // trip the no-autofocus a11y rule and only runs once.
  React.useEffect(() => {
    if (focusOnMount) {
      inputRef.current?.focus();
    }
  }, [focusOnMount]);

  return (
    <div className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-text-dim"
        aria-hidden
      />
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={placeholder}
        data-testid={testId}
        className="w-full rounded-md border border-border bg-background py-1.5 pl-8 pr-2.5 text-sm text-foreground outline-none placeholder:text-text-dim focus:border-contrast/40"
      />
    </div>
  );
}

interface ModelMenuSearchItemProps extends Omit<
  ModelPickerSearchInputProps,
  "className"
> {}

/**
 * The same search field packaged as a presentation `<li>` for the composer
 * `ContextMenu` lists, which require `<li>` children.
 */
export function ModelMenuSearchItem(props: ModelMenuSearchItemProps) {
  return (
    <li role="presentation" className="px-2 pb-1 pt-2">
      <ModelPickerSearchInput {...props} />
    </li>
  );
}
