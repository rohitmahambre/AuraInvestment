export type FdMaturityLevel = 'matured' | 'critical' | 'soon' | 'normal';

export interface FdMaturityInfo {
  level: FdMaturityLevel;
  daysLeft: number;
  label: string;
  shortLabel: string;
  badgeClass: string;
  cardHighlightClass: string;
  rowHighlightClass: string;
}

/**
 * Computes whole calendar days from today (local midnight) to a YYYY-MM-DD date string.
 * Returns null if the string is empty or invalid.
 */
export const getDaysUntilDateStr = (dateStr?: string): number | null => {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(year, month - 1, day);
  if (isNaN(target.getTime())) return null;

  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

/**
 * Classifies an FD's maturity urgency and provides consistent badge/highlight styles.
 */
export const getFdMaturityInfo = (maturityDate?: string): FdMaturityInfo | null => {
  const daysLeft = getDaysUntilDateStr(maturityDate);
  if (daysLeft === null) return null;

  if (daysLeft < 0) {
    const daysAgo = Math.abs(daysLeft);
    return {
      level: 'matured',
      daysLeft,
      label: `Matured ${daysAgo}d ago`,
      shortLabel: 'Matured',
      badgeClass: 'bg-rose-500/20 border border-rose-500/35 text-rose-300',
      cardHighlightClass: 'border-rose-500/35 bg-rose-950/10 hover:border-rose-400/50',
      rowHighlightClass: 'bg-rose-950/15 hover:bg-rose-950/25'
    };
  }

  if (daysLeft === 0) {
    return {
      level: 'critical',
      daysLeft,
      label: 'Matures Today',
      shortLabel: 'Today',
      badgeClass: 'bg-red-500/20 border border-red-500/40 text-red-300 animate-pulse',
      cardHighlightClass: 'border-red-500/40 bg-red-950/10 hover:border-red-400/60',
      rowHighlightClass: 'bg-red-950/15 hover:bg-red-950/25'
    };
  }

  if (daysLeft <= 30) {
    return {
      level: 'critical',
      daysLeft,
      label: daysLeft === 1 ? 'Matures Tomorrow' : `Matures in ${daysLeft}d`,
      shortLabel: `${daysLeft}d left`,
      badgeClass: 'bg-amber-500/20 border border-amber-500/40 text-amber-300',
      cardHighlightClass: 'border-amber-500/40 bg-amber-950/10 hover:border-amber-400/60',
      rowHighlightClass: 'bg-amber-950/10 hover:bg-amber-950/20'
    };
  }

  if (daysLeft <= 90) {
    return {
      level: 'soon',
      daysLeft,
      label: `Matures in ${daysLeft}d`,
      shortLabel: `${daysLeft}d left`,
      badgeClass: 'bg-yellow-500/15 border border-yellow-500/30 text-yellow-300',
      cardHighlightClass: 'border-yellow-500/30 bg-yellow-950/5 hover:border-yellow-400/50',
      rowHighlightClass: 'bg-yellow-950/5 hover:bg-yellow-950/15'
    };
  }

  return {
    level: 'normal',
    daysLeft,
    label: `Matures in ${daysLeft}d`,
    shortLabel: `${daysLeft}d left`,
    badgeClass: 'bg-teal-500/10 border border-teal-500/25 text-teal-400',
    cardHighlightClass: '',
    rowHighlightClass: ''
  };
};
