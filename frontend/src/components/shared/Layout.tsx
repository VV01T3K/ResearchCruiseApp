import { PreviousPageButton } from '@/components/shared/PreviousPageButton';
import { cn } from '@/lib/utils';

type Props = {
  title: string;
  children: React.ReactNode;

  description?: string;
  /** Controls beside the title. The title moves to the left and the page fills the window. */
  toolbar?: React.ReactNode;
  variant?: keyof typeof variants;
  disableBackButton?: boolean;
};

export function Layout({
  title,
  children,
  description,
  toolbar,
  variant = 'default',
  disableBackButton = false,
}: Props) {
  const useWidePadding = variant === 'wide';
  return (
    <div
      className={cn(
        'relative min-h-[calc(100vh-var(--header-height))] w-full has-data-actions-section:pb-0',
        useWidePadding ? outerPaddingVariants[variant] : 'md:p-8',
        toolbar && 'flex flex-col'
      )}
    >
      <div
        className={cn(
          'mx-auto rounded-xl bg-surface-muted has-data-actions-section:pb-0',
          useWidePadding ? innerPaddingVariants[variant] : 'pb-4 md:p-8',
          variants[variant],
          toolbar && 'flex w-full grow flex-col md:pt-6'
        )}
      >
        {toolbar ? (
          <header className="flex flex-wrap items-center gap-x-8 gap-y-4 border-b border-border-muted p-4 md:px-0 md:pt-0 md:pb-5">
            <div className="flex items-center gap-4">
              <PreviousPageButton />
              <h1 className="text-3xl font-bold">{title}</h1>
            </div>
            {toolbar}
          </header>
        ) : (
          <header className="mb-8">
            {!disableBackButton && (
              <div className="p-4 md:p-0">
                <PreviousPageButton />
              </div>
            )}
            <h1 className="mb-2 pt-8 text-center text-3xl font-bold md:pt-0">{title}</h1>
            {description ? <p className="text-center font-semibold text-muted-foreground">{description}</p> : null}
          </header>
        )}
        {children}
      </div>
    </div>
  );
}

const variants = {
  default: 'max-w-screen-2xl',
  narrow: 'max-w-2xl mt-[10vh]',
  defaultWithCentering: 'max-w-screen-2xl mt-[10vh] md:mt-[20vh]',
  wide: 'max-w-full',
};

const outerPaddingVariants = {
  default: '',
  narrow: '',
  defaultWithCentering: '',
  wide: 'px-2 py-4 md:px-4 md:py-8 2xl:px-16',
};

const innerPaddingVariants = {
  default: '',
  narrow: '',
  defaultWithCentering: '',
  wide: 'px-2 py-4 md:px-4 md:py-8 2xl:px-16',
};
