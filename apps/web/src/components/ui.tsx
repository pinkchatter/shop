import type { Item, Rarity } from '@stellz/shared';
import { useId, type ReactNode } from 'react';
import { fmt, tr } from '../lib/i18n';

export const rarityColor: Record<Rarity, string> = {
  common: '#8b93a7',
  rare: '#3b9eff',
  epic: '#a66bff',
  legendary: '#ff4d9d',
  mythic: '#ffc94d',
};

/** The Stellz currency mark. */
export function Star({ size = 16, className }: { size?: number; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={`shrink-0 ${className ?? ''}`} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFEEB0" />
          <stop offset="1" stopColor="#FFA61A" />
        </linearGradient>
      </defs>
      <path
        d="M12 3.2l2.66 5.4 5.96.87-4.31 4.2 1.02 5.93L12 16.8l-5.33 2.8 1.02-5.93-4.31-4.2 5.96-.87L12 3.2z"
        fill={`url(#${id})`}
        stroke={`url(#${id})`}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Amount({ value, size = 14, className }: { value: number; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-semibold tabular-nums ${className ?? ''}`}>
      <Star size={size} />
      {fmt(value)}
    </span>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2">
      <span className="grid h-8 w-8 place-items-center rounded-[11px] bg-gradient-to-br from-violet to-cyan shadow-[0_6px_18px_-4px_rgba(124,92,255,.8)]">
        <Star size={18} />
      </span>
      <span className="font-display text-[17px] font-bold tracking-tight">Stellz</span>
    </div>
  );
}

export function Avatar({ name, photoUrl, size = 40 }: { name: string; photoUrl: string | null; size?: number }) {
  if (photoUrl) {
    return <img src={photoUrl} alt="" width={size} height={size} className="shrink-0 rounded-full object-cover" />;
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet to-cyan font-display font-bold"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {[...name][0]?.toUpperCase() ?? '?'}
    </span>
  );
}

/** Prize card tinted by rarity. */
export function ItemTile({
  item,
  footer,
  onClick,
  className,
}: {
  item: Item;
  footer?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const color = rarityColor[item.rarity];
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={`relative flex flex-col items-center overflow-hidden rounded-2xl border border-white/8 px-2 pb-3 pt-3 text-center ${className ?? ''}`}
      style={{ background: `radial-gradient(120% 85% at 50% 105%, ${color}47 0%, transparent 70%), rgb(255 255 255 / 0.04)` }}
    >
      <img src={item.image} alt="" className="h-14 w-14 drop-shadow-[0_8px_10px_rgba(0,0,0,.45)]" loading="lazy" />
      <span className="mt-2 w-full truncate text-[11px] font-medium text-white/75">{tr(item.name)}</span>
      <span className="mt-1 text-[12px]">{footer ?? <Amount value={item.value} size={12} />}</span>
      <span
        className="absolute inset-x-4 bottom-0 h-[3px] rounded-t-full"
        style={{ background: color, boxShadow: `0 0 14px 1px ${color}` }}
      />
    </Tag>
  );
}

export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="font-display text-[19px] font-bold">{children}</h2>
      {aside}
    </div>
  );
}
