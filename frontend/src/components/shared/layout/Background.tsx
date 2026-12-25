import BackgroundImageUrl from '@/assets/background.avif';
import BackgroundFallbackUrl from '@/assets/background.webp';
import { useRouterState } from '@tanstack/react-router';

import { cn } from '@/lib/utils';

export default function Background() {
  const isHomepage = useRouterState({ select: (state) => state.location.pathname === '/' });

  return (
    <div className="fixed -z-50 h-screen w-full overflow-hidden">
      <picture className="block h-full w-full">
        <source srcSet={BackgroundImageUrl} type="image/avif" />
        <img
          src={BackgroundFallbackUrl}
          decoding="async"
          fetchPriority="low"
          onLoad={() => document.getElementById('background-placeholder')?.remove()}
          className={cn(
            'h-full w-full object-cover transition-[filter,transform] duration-150 ease-out',
            isHomepage ? 'scale-100 blur-none' : 'scale-105 blur-md'
          )}
          alt=""
        />
      </picture>
    </div>
  );
}
