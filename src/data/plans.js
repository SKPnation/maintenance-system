// PB-37 helpers shared by the plan screens.
export const UNITS = ['days', 'weeks', 'months', 'years'];

export const describeInterval = (value, unit) => (Number(value) === 1 ? `Every ${String(unit).slice(0, -1)}` : `Every ${value} ${unit}`);

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

// Due state shown on plan lists.
export function planDue(plan) {
  if (plan.active === false) return { label: 'Paused', tone: 'gray' };
  const days = daysBetween(todayKey(), plan.nextDue);
  if (days < 0) return { label: `Overdue by ${-days} day${days === -1 ? '' : 's'}`, tone: 'red' };
  if (days === 0) return { label: 'Due today', tone: 'red' };
  if (days <= (plan.leadDays ?? 7)) return { label: `Due in ${days} day${days === 1 ? '' : 's'}`, tone: 'amber' };
  return { label: `Due in ${days} days`, tone: 'blue' };
}

export const fmtDay = (key) => (key ? new Date(`${key}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—');
