import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, EmptyState, Input, PageHeader, Pill, Select } from '../../components/ui.jsx';
import PlanForm from '../../components/PlanForm.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { configured } from '../../firebase.js';
import { describeInterval, fmtDay, planDue } from '../../data/plans.js';

// PB-37: routine service planned ahead. Plans create work orders automatically
// a set number of days before they're due; managers can also create one now.
export default function MaintenancePlans() {
  const { user } = useAuth();
  const { maintenancePlans = [], managedCategories = [], generatePlanWorkOrder } = useStore();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const [editing, setEditing] = useState(null);
  const [q, setQ] = useState('');
  const [show, setShow] = useState('active');
  const [busy, setBusy] = useState('');

  const mine = useMemo(() => maintenancePlans.filter((p) => isAdmin || p.managerId === user?.id || managedCategories.includes(p.category)), [maintenancePlans, isAdmin, user?.id, managedCategories.join('|')]);
  const rows = mine
    .filter((p) => (show === 'all') || (show === 'active' ? p.active !== false : p.active === false))
    .filter((p) => `${p.title} ${p.assetTag} ${p.assetName} ${p.trade}`.toLowerCase().includes(q.toLowerCase()));

  const createNow = async (plan) => {
    setBusy(plan.id);
    try {
      const { dueDate } = await generatePlanWorkOrder(plan.id);
      toast(`Work order created for ${fmtDay(dueDate)}. Assign and schedule it from Work Orders.`);
    } catch (e) { toast(e.message, 'error'); } finally { setBusy(''); }
  };

  if (!configured) {
    return <div className="page-inner"><PageHeader title="Preventive Maintenance" /><div className="card"><EmptyState icon="calendar" title="Connect Firebase" text="Maintenance plans are saved in the database." /></div></div>;
  }

  const base = isAdmin ? '/admin' : '/manager';

  return (
    <div className="page-inner">
      <PageHeader
        title="Preventive Maintenance"
        subtitle="Routine service for equipment. Each plan creates a work order before it's due; assign and schedule it from Work Orders."
        actions={<Button icon="plus" onClick={() => setEditing({})}>Plan maintenance</Button>}
      />
      <Card>
        <div className="row gap-8 wrap" style={{ marginBottom: 14 }}>
          <div style={{ flex: '1 1 260px' }}><Input icon="search" placeholder="Search plans or assets…" aria-label="Search plans" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select aria-label="Show" options={[{ value: 'active', label: 'Active plans' }, { value: 'paused', label: 'Paused plans' }, { value: 'all', label: 'All plans' }]} value={show} onChange={(e) => setShow(e.target.value)} />
        </div>
        {rows.length === 0 ? (
          <EmptyState icon="calendar" title={mine.length ? 'No matching plans' : 'No maintenance plans yet'} text={mine.length ? 'Try a different search or filter.' : 'Plan routine service such as filter changes or annual inspections for your equipment.'} action={!mine.length ? <Button size="sm" icon="plus" onClick={() => setEditing({})}>Plan maintenance</Button> : null} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Plan</th><th>Asset</th><th>Repeats</th><th>Next due</th><th>Last work order</th><th /></tr></thead>
              <tbody>
                {rows.map((p) => {
                  const due = planDue(p);
                  return (
                    <tr key={p.id}>
                      <td style={{ maxWidth: 280 }}><div style={{ fontWeight: 600 }}>{p.title}</div><div className="sub">{[p.trade, p.priority, p.checklist?.length ? `${p.checklist.length}-step checklist` : ''].filter(Boolean).join(' · ')}</div></td>
                      <td><Link className="link" to={`${base}/assets?asset=${encodeURIComponent(p.assetId)}`}>{p.assetTag}</Link><div className="sub">{p.assetName}</div></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{describeInterval(p.intervalValue, p.intervalUnit)}<div className="sub">Work order {p.leadDays ?? 7} days early</div></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDay(p.nextDue)}<div><Pill tone={due.tone} size="sm">{due.label}</Pill></div></td>
                      <td>{p.lastDueDate ? <span>For {fmtDay(p.lastDueDate)}</span> : <span className="muted">None yet</span>}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(p)} style={{ marginRight: 6 }}>Edit</Button>
                        <Button size="sm" variant="secondary" disabled={busy === p.id || p.active === false} title={p.active === false ? 'Resume the plan first' : undefined} onClick={() => createNow(p)}>{busy === p.id ? 'Creating…' : 'Create work order now'}</Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {editing && <PlanForm plan={editing.id ? editing : null} onClose={() => setEditing(null)} />}
    </div>
  );
}
