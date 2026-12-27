import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useReactToPrint } from 'react-to-print';

export function usePrintSnapshot<Values>(form: { state: { values: Values } }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [printValues, setPrintValues] = useState<Values | null>(null);

  useEffect(() => {
    const show = () => flushSync(() => setPrintValues(form.state.values));
    const hide = () => setPrintValues(null);
    window.addEventListener('beforeprint', show);
    window.addEventListener('afterprint', hide);
    return () => {
      window.removeEventListener('beforeprint', show);
      window.removeEventListener('afterprint', hide);
    };
  }, [form]);

  const handlePrint = useReactToPrint({
    contentRef,
    onBeforePrint: () => {
      flushSync(() => setPrintValues(form.state.values));
      return Promise.resolve();
    },
    onAfterPrint: () => setPrintValues(null),
    onPrintError: () => setPrintValues(null),
  });

  return { contentRef, printValues, handlePrint };
}
