import React, { useState } from 'react';
import type { UserProfile } from '../types/itsm';

interface UserAvatarProps {
  user?: UserProfile | null;
  nameFallback?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function UserAvatar({
  user,
  nameFallback = 'Sistema',
  size = 'sm',
}: UserAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const displayName = user?.name ?? nameFallback;

  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const sizeClass =
    size === 'xs'
      ? 'w-5 h-5 text-[10px]'
      : size === 'sm'
        ? 'w-7 h-7 text-xs'
        : size === 'md'
          ? 'w-9 h-9 text-xs'
          : 'w-11 h-11 text-sm';

  if (user?.avatarUrl && !imgError) {
    return (
      <img
        src={user.avatarUrl}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-md object-cover shrink-0 border border-slate-200 dark:border-slate-700`}
      />
    );
  }

  return (
    <span
      aria-label={displayName}
      className={`${sizeClass} rounded-md shrink-0 inline-flex items-center justify-center font-semibold bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200 border border-slate-300/70 dark:border-slate-700`}
    >
      {initials || 'TI'}
    </span>
  );
}
