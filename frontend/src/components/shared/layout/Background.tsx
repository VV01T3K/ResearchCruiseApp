import BackgroundImageUrl from '@/assets/background.avif';
import BackgroundFallbackUrl from '@/assets/background.webp';
import { useRouterState } from '@tanstack/react-router';

import { cn } from '@/lib/utils';

/** The sharp picture, shown on the home page only. The blurred one is always behind it, in index.html. */
export default function Background() {
  const isHomepage = useRouterState({ select: (state) => state.location.pathname === '/' });

  return (
    <picture
      className={cn(
        'fixed inset-0 -z-50 transition-opacity duration-150 ease-out',
        isHomepage ? 'opacity-100' : 'opacity-0'
      )}
    >
      <source srcSet={BackgroundImageUrl} type="image/avif" />
      <img
        src={BackgroundFallbackUrl}
        decoding="async"
        fetchPriority="low"
        className="h-full w-full object-cover"
        alt=""
      />
    </picture>
  );
}
