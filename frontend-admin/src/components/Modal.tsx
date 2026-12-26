"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Modal({ open, onOpenChange, trigger, title, description, wide, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: React.ReactElement;
  title: string;
  description?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <Dialog.Trigger render={trigger} />}
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-deep/40" />
        <Dialog.Popup className={cn("fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100vw-2rem)] -translate-1/2 overflow-y-auto rounded-2xl border bg-card p-6 shadow-xl outline-none", wide ? "max-w-[640px]" : "max-w-[460px]")}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg leading-tight">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-1 text-[12.5px] text-muted-foreground">{description}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-muted"><X className="size-4" /></Dialog.Close>
          </div>
          {children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
