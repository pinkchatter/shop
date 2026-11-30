import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';

/** Bottom sheet; `full` makes it cover the whole screen. */
export function Sheet({
  open,
  onClose,
  title,
  full = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="backdrop"
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />
      )}
      {open && (
        <motion.div
          key="sheet"
          role="dialog"
          aria-modal
          className={`fixed inset-x-0 bottom-0 z-50 mx-auto flex max-w-md flex-col border-white/10 bg-sheet ${
            full ? 'top-0 sm:border-x' : 'max-h-[90dvh] rounded-t-[28px] border-t'
          }`}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 34, stiffness: 340 }}
        >
          <div className="flex shrink-0 items-center justify-between px-5 pb-3 pt-[calc(env(safe-area-inset-top)+16px)]">
            <h2 className="font-display text-[18px] font-bold">{title}</h2>
            <button
              onClick={onClose}
              aria-label="Close"
              className="grid h-9 w-9 place-items-center rounded-full bg-white/8 text-white/70"
            >
              <X size={18} />
            </button>
          </div>
          <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">
            {children}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
