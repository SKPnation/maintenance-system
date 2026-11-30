import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { Button, Card, EmptyState, PageHeader, Select, StatCard } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import { useManagerScope } from '../../data/managerScope.js';
import { db, configured } from '../../firebase.js';
import { requestStatus, requestSubmittedAt, toDate } from '../../data/format.js';
import { isAwaitingReview } from '../../data/review.js';
import { downloadCsv } from '../../data/csv.js';

const RANGES = [['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last 12 months'], ['', 'All time']];
const OPEN = ['Unassigned', 'Assigned', 'In Progress'];
const HOUR = 3600000;

const ms = (v) => toDate(v)?.getTime() ?? null;
const avg = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const fmtDuration = (hours) => (hours == null ? '—' : hours < 48 ? `${hours.toFixed(1)} h` : `${(hours / 24).toFixed(1)} days`);

function countBy(rows, key) {
  const counts = new Map();
  rows.forEach((row) => { const k = key(row) || 'Not set'; counts.set(k, (counts.get(k) || 0) + 1); });
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

// Simple labelled bars; one hue, the value printed beside each bar.
function Bars({ title, data, empty = 'No data in this period.' }) {
  const max = Math.max(1, ...data.map(([, v]) => v));
  return (
    <Card title={title}>
      {data.length === 0 ? <p className="muted" style={{ fontSize: 14 }}>{empty}</p> : (
        <div className="stack gap-8">
          {data.map(([label, value]) => (
            <div key={label} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 160px) 1fr 40px', alignItems: 'center', gap: 10, fontSize: 13.5 }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={label}>{label}</span>
              <span style={{ height: 10, borderRadius: 4, background: 'var(--line, #e2e8f0)' }}>
                <span style={{ display: 'block', height: '100%', width: `${(value / max) * 100}%`, borderRadius: 4, background: 'var(--blue, #2563eb)' }} />
              </span>
              <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{value}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

// Admins load every request and work order once; managers use their live scope.
function useReportData(isAdmin) {
  const scope = useManagerScope();
  const [all, setAll] = useState({ requests: null, workOrders: null, error: '' });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!isAdmin || !configured) return;
    setAll((a) => ({ ...a, error: '' }));
    Promise.all([getDocs(collection(db, 'requests')), getDocs(collection(db, 'workOrders'))])
      .then(([r, w]) => setAll({ requests: r.docs.map((d) => ({ id: d.id, ...d.data() })), workOrders: w.docs.map((d) => ({ id: d.id, ...d.data() })), error: '' }))
      .catch((e) => setAll({ requests: [], workOrders: [], error: e.message }));
  }, [isAdmin, reloadKey]);

  if (!isAdmin) return { requests: scope.requests, workOrders: scope.workOrders, label: scope.label, loading: false, reload: null };
  return { requests: all.requests || [], workOrders: all.workOrders || [], label: 'all categories', loading: all.requests === null, error: all.error, reload: () => setReloadKey((k) => k + 1) };
}

// PB-32: workload and performance for administrators (everything) and
// category managers (their own categories only).
export default function Reports() {
  const { user } = useAuth();
  const { technicians = [] } = useStore();
  const isAdmin = user?.role === 'admin';
  const { requests, workOrders, label, loading, error, reload } = useReportData(isAdmin);
  const [days, setDays] = useState('90');
  const [category, setCategory] = useState('');

  const categories = useMemo(() => [...new Set([...requests.map((r) => r.routedCategory), ...workOrders.map((w) => w.category)].filter(Boolean))].sort(), [requests, workOrders]);

  const report = useMemo(() => {
    const since = days ? Date.now() - Number(days) * 86400000 : 0;
    const now = Date.now();
    const inRange = (v) => !since || (ms(v) ?? now) >= since;
    const reqs = requests.filter((r) => inRange(requestSubmittedAt(r)) && (!category || r.routedCategory === category));
    const wos = workOrders.filter((w) => inRange(w.createdAt) && (!category || w.category === category));
    const completed = wos.filter((w) => w.status === 'Completed');
    const techName = (id) => technicians.find((t) => t.id === id)?.name || (id ? 'Former technician' : 'Unassigned');

    const reviewHours = reqs.map((r) => (ms(r.reviewedAt) && ms(requestSubmittedAt(r)) ? (ms(r.reviewedAt) - ms(requestSubmittedAt(r))) / HOUR : null)).filter((h) => h != null && h >= 0);
    const completeHours = completed.map((w) => (ms(w.completedAt) && ms(w.createdAt) ? (ms(w.completedAt) - ms(w.createdAt)) / HOUR : null)).filter((h) => h != null && h >= 0);
    const overdue = wos.filter((w) => OPEN.includes(w.status) && w.scheduledAt && ms(w.scheduledAt) + Number(w.durationHours || 0) * HOUR < now);
    const late = completed.filter((w) => w.scheduledAt && ms(w.completedAt) && ms(w.completedAt) > ms(w.scheduledAt) + Number(w.durationHours || 0) * HOUR);
    const scheduledDone = completed.filter((w) => w.scheduledAt && ms(w.completedAt));

    const techRows = new Map();
    wos.filter((w) => w.technicianId).forEach((w) => {
      const row = techRows.get(w.technicianId) || { name: techName(w.technicianId), open: 0, completed: 0, hours: [] };
      if (w.status === 'Completed') {
        row.completed += 1;
        if (ms(w.completedAt) && ms(w.createdAt)) row.hours.push((ms(w.completedAt) - ms(w.createdAt)) / HOUR);
      } else if (OPEN.includes(w.status)) row.open += 1;
      techRows.set(w.technicianId, row);
    });

    return {
      reqs,
      wos,
      kpis: {
        received: reqs.length,
        pending: reqs.filter(isAwaitingReview).length,
        rejected: reqs.filter((r) => String(r.status).toLowerCase() === 'rejected').length,
        created: wos.length,
        completed: completed.length,
        open: wos.filter((w) => OPEN.includes(w.status)).length,
        overdue: overdue.length,
        safety: wos.filter((w) => w.safety).length,
        avgReview: avg(reviewHours),
        avgComplete: avg(completeHours),
        onTime: scheduledDone.length ? Math.round(((scheduledDone.length - late.length) / scheduledDone.length) * 100) : null,
      },
      byStatus: countBy(wos, (w) => w.status),
      byCategory: countBy(reqs, (r) => r.routedCategory),
      byPriority: countBy(wos, (w) => w.priority),
      byTrade: countBy(wos, (w) => w.trade),
      requestOutcomes: countBy(reqs, (r) => (isAwaitingReview(r) ? 'Pending review' : requestStatus(r.status))),
      technicians: [...techRows.values()].sort((a, b) => (b.completed + b.open) - (a.completed + a.open)),
    };
  }, [requests, workOrders, technicians, days, category]);

  const exportCsv = () => downloadCsv(`work-orders-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['Work order', 'Title', 'Category', 'Trade', 'Priority', 'Status', 'Technician', 'Asset', 'Created', 'Scheduled', 'Completed', 'Hours to complete', 'Safety'],
    ...report.wos.map((w) => [
      w.id, w.title, w.category, w.trade, w.priority, w.status,
      technicians.find((t) => t.id === w.technicianId)?.name || '', w.assetTag || '',
      toDate(w.createdAt)?.toISOString() || '', toDate(w.scheduledAt)?.toISOString() || '', toDate(w.completedAt)?.toISOString() || '',
      ms(w.completedAt) && ms(w.createdAt) ? ((ms(w.completedAt) - ms(w.createdAt)) / HOUR).toFixed(1) : '', w.safety ? 'Yes' : 'No',
    ]),
  ]);

  const k = report.kpis;

  return (
    <div className="page-inner">
      <PageHeader
        title="Reports"
        subtitle={`Workload and maintenance performance for ${label}.`}
        actions={<div className="row gap-8">{reload && <Button variant="secondary" onClick={reload}>Refresh</Button>}<Button variant="secondary" icon="download" onClick={exportCsv} disabled={!report.wos.length}>Export CSV</Button></div>}
      />

      <div className="row gap-8 wrap" style={{ marginBottom: 16 }}>
        <Select aria-label="Period" options={RANGES.map(([value, text]) => ({ value, label: text }))} value={days} onChange={(e) => setDays(e.target.value)} />
        {categories.length > 1 && <Select aria-label="Category" placeholder="All categories" options={categories} value={category} onChange={(e) => setCategory(e.target.value)} />}
      </div>

      {error && <div className="form-alert" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
      {loading ? <div className="card"><p className="muted">Loading…</p></div> : requests.length + workOrders.length === 0 ? (
        <div className="card"><EmptyState icon="barChart" title="Nothing to report yet" text="Reports fill in as requests are submitted and work orders are completed." /></div>
      ) : (
        <div className="stack gap-16">
          <div className="stats" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            <StatCard tone="blue" icon="clipboard" value={k.received} label="Requests received" sub={`${k.pending} awaiting review · ${k.rejected} rejected`} />
            <StatCard tone="amber" icon="fileText" value={k.created} label="Work orders created" sub={`${k.open} open · ${k.safety} safety-flagged`} />
            <StatCard tone="green" icon="check" value={k.completed} label="Completed" sub={k.onTime == null ? 'No scheduled jobs finished yet' : `${k.onTime}% finished within the booked time`} />
            <StatCard tone="red" icon="alertCircle" value={k.overdue} label="Overdue now" sub="Past the booked time and not completed" />
          </div>
          <div className="stats" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <StatCard tone="blue" icon="alarm" value={fmtDuration(k.avgReview)} label="Average time to review" sub="Request submitted → approved or rejected" />
            <StatCard tone="green" icon="calendar" value={fmtDuration(k.avgComplete)} label="Average time to complete" sub="Work order created → completed" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
            <Bars title="Work orders by status" data={report.byStatus} />
            <Bars title="Requests by outcome" data={report.requestOutcomes} />
            <Bars title="Requests by category" data={report.byCategory} />
            <Bars title="Work orders by priority" data={report.byPriority} />
            <Bars title="Work orders by trade" data={report.byTrade} />
          </div>

          <Card title="Technician workload">
            {report.technicians.length === 0 ? <p className="muted" style={{ fontSize: 14 }}>No assigned work orders in this period.</p> : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Technician</th><th style={{ textAlign: 'right' }}>Open</th><th style={{ textAlign: 'right' }}>Completed</th><th style={{ textAlign: 'right' }}>Avg. time to complete</th></tr></thead>
                  <tbody>{report.technicians.map((t) => <tr key={t.name}><td>{t.name}</td><td style={{ textAlign: 'right' }}>{t.open}</td><td style={{ textAlign: 'right' }}>{t.completed}</td><td style={{ textAlign: 'right' }}>{fmtDuration(avg(t.hours))}</td></tr>)}</tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
