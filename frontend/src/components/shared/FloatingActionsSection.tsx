import React from 'react';

type Props = {
  children?: React.ReactNode;
};
export function FloatingActionsSection({ children }: Props) {
  const barRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const bar = barRef.current;
    if (!bar) {
      return;
    }
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--actions-height', `${bar.offsetHeight + 16}px`);
    });
    observer.observe(bar);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty('--actions-height');
    };
  }, []);

  if (!children) {
    return null;
  }

  return (
    <>
      <div
        ref={barRef}
        data-actions-section
        className="fixed bottom-4 left-1/2 z-40 m-0 flex w-fit max-w-full -translate-x-1/2 gap-4 overflow-auto rounded-2xl popup-surface px-6 py-4"
      >
        {children}
      </div>
      <div className="mt-8 h-(--actions-height)" />
    </>
  );
}
