// Asks which circle the visitor's SIM is from: prices differ between circles.
import { Dialog } from '@base-ui/react/dialog'
import { CheckIcon, XIcon } from '@phosphor-icons/react'
import { useRef } from 'react'
import { CIRCLES, type Circle } from '../plans/circles.ts'

export function CirclePicker({
  circle,
  open,
  onOpenChange,
  onPick,
}: {
  circle: Circle | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onPick: (circle: Circle) => void
}) {
  // Focus lands on the current circle (or the first), ready for arrow-free tabbing or a tap
  const focusRef = useRef<HTMLButtonElement | null>(null)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          initialFocus={focusRef}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-2xl bg-white text-zinc-900 shadow-xl outline-none transition-[translate,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-ending-style:translate-y-full data-starting-style:translate-y-full sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(40rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:data-ending-style:translate-y-[-48%] sm:data-ending-style:opacity-0 sm:data-starting-style:translate-y-[-48%] sm:data-starting-style:opacity-0 dark:bg-zinc-900 dark:text-zinc-100"
        >
          <div className="flex items-start justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
            <div>
              <Dialog.Title className="text-lg font-semibold">
                Which circle is your SIM from?
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-pretty text-zinc-600 dark:text-zinc-400">
                Airtel, Vi and BSNL prices differ by circle, usually the state where you got your
                SIM. You can change it any time.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close"
              className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full outline-offset-1 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-zinc-900 dark:hover:bg-zinc-800 dark:focus-visible:outline-white"
            >
              <XIcon size={20} aria-hidden />
            </Dialog.Close>
          </div>
          <ul className="grid min-h-0 grid-cols-1 gap-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:grid-cols-2 sm:px-6 sm:pb-6">
            {CIRCLES.map((c, i) => {
              const current = c.key === circle
              return (
                <li key={c.key}>
                  <button
                    ref={current || (!circle && i === 0) ? focusRef : undefined}
                    type="button"
                    aria-current={current ? 'true' : undefined}
                    onClick={() => onPick(c.key)}
                    className={`flex min-h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm outline-offset-1 focus-visible:outline-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-white ${current ? 'bg-zinc-900 font-semibold text-white dark:bg-white dark:text-zinc-900' : 'hover:bg-stone-100 dark:hover:bg-zinc-800'}`}
                  >
                    {c.name}
                    {current && <CheckIcon weight="bold" aria-hidden />}
                  </button>
                </li>
              )
            })}
          </ul>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
