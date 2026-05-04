"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position="bottom-right"
      offset={20}
      mobileOffset={16}
      swipeDirections={["right", "bottom"]}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "1rem",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "!p-4 !gap-3 sm:!p-5 sm:!gap-3.5 !select-none !cursor-grab active:!cursor-grabbing [&_*]:!select-none [&_button]:!cursor-pointer",
          title: "!font-heading !text-[15px] sm:!text-base !font-bold !leading-tight !tracking-tight",
          description: "!text-[13px] sm:!text-sm !leading-snug !text-foreground !opacity-100 !mt-1",
          actionButton:
            "!rounded-full !bg-foreground !text-background !shadow-none hover:!bg-foreground/85 !transition-colors !text-[11px] sm:!text-xs !font-semibold !px-3 !py-2 sm:!px-5 sm:!py-3.5 !shrink-0",
          cancelButton:
            "!rounded-full !bg-transparent !text-foreground/70 hover:!text-foreground hover:!bg-muted !transition-colors !text-[11px] sm:!text-xs !font-medium !px-3 !py-2 sm:!px-4 sm:!py-3.5 !shrink-0",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
