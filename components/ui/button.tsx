"use client"

// A client component because it handles the mouse press itself (see below), so a page rendered on the server
// can still use it. Without this, a server page that renders a Button fails to load.
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from "react"
import { cn } from "cn"

// An icon written after the words, such as an arrow on Next, is marked data-icon="inline-end" so the main button
// style puts its tile on the right with a proper gap, instead of treating it as a leading icon. An icon that
// already says where it sits is left alone.
function markTrailingIcon(children: ReactNode): ReactNode {
  const items = Children.toArray(children)
  if (items.length < 2) return children
  const last = items[items.length - 1]
  const before = items.slice(0, -1)
  if (!isValidElement(last) || (typeof last.type === "string" && last.type !== "svg")) return children
  const props = last.props as { "aria-hidden"?: unknown; "data-icon"?: string }
  if (!props["aria-hidden"] || props["data-icon"]) return children
  // Only a button with words first: one that starts with its own icon keeps that as its only tile.
  if (isValidElement(before[0]) || !before.some((c) => typeof c === "string" || typeof c === "number")) return children
  return [...before, cloneElement(last as ReactElement<Record<string, unknown>>, { "data-icon": "inline-end" })]
}

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        outline:
          "border-transparent bg-card text-foreground shadow-[0_1px_2px_rgb(20_19_17/0.06)] ring-1 ring-foreground/12 hover:ring-foreground/30 hover:bg-card aria-expanded:ring-foreground/30 dark:bg-card dark:ring-foreground/15",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-10 gap-2 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1.5 px-3.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-12 gap-2 px-7 text-[15px] has-data-[icon=inline-end]:pr-5 has-data-[icon=inline-start]:pl-5",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  onMouseDown,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
      // Pressing a submit button with the mouse would first blur the field being edited, which can show a
      // validation message, move the button and lose the click. Keeping focus in the field avoids that.
      // The form still validates every field when it submits. Keyboard and touch are unaffected.
      onMouseDown={(event) => {
        if (props.type === "submit") event.preventDefault()
        onMouseDown?.(event)
      }}
    >
      {markTrailingIcon(children as ReactNode)}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
