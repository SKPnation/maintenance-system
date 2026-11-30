import { useEffect, useMemo, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Button, Card, EmptyState, Input, PageHeader, Pill, Select } from '../../components/ui.jsx';
import { db, configured } from '../../firebase.js';
import { fmtDateTime, toDate } from '../../data/format.js';
import { downloadCsv } from '../../data/csv.js';

const LIMIT = 1000;
const ROLE_TONE = { admin: 'purple', manager: 'blue', technician: 'amber', requester: 'gray' };
const TYPE_LABEL = { workOrder: 'Work order', request: 'Request', user: 'User', asset: 'Asset', building: 'Building', room: 'Room', priority: 'Priority level', trade: 'Trade', category: 'Category', part: 'Part', settings: 'Settings' };
const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['', 'All loaded']];

const describe = (details = {}) => Object.entries(details).map(([k, v]) => `${k}: ${v}`).join(' · ');

// PB-25: who changed what, and when. Entries are written by the server for
// every successful change; nothing here can edit them.
export default function AuditLogs() {
  const [logs, setLogs] = useState(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [role, setRole] = useState('');
  const [type, setType] = useState('');
  const [days, setDays] = useState('30');

  useEffect(() => {
    if (!configured) return undefined;
    return onSnapshot(
      query(collection(db, 'auditLogs'), orderBy('at', 'desc'), limit(LIMIT)),
      (snapshot) => setLogs(snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => { setError(e.message); setLogs([]); },
    );
  }, []);

  const actions = useMemo(() => [...new Set((logs || []).map((l) => l.label || l.action))].sort(), [logs]);
  const types = useMemo(() => [...new Set((logs || []).map((l) => l.targetType).filter(Boolean))].sort(), [logs]);

  const rows = useMemo(() => {
    const since = days ? Date.now() - Number(days) * 86400000 : 0;
    const needle = q.trim().toLowerCase();
    return (logs || []).filter((l) =>
      (!action || (l.label || l.action) === action) &&
      (!role || l.actorRole === role) &&
      (!type || l.targetType === type) &&
      (!since || (toDate(l.at)?.getTime() || Date.now()) >= since) &&
      (!needle || `${l.actorName} ${l.label} ${l.action} ${l.targetId} ${describe(l.details)}`.toLowerCase().includes(needle)));
  }, [logs, q, action, role, type, days]);

  const exportCsv = () => downloadCsv(`audit-log-${new Date().toISOString().slice(0, 10)}.csv`, [
    ['When', 'Who', 'Role', 'Action', 'Record type', 'Record', 'Details'],
    ...rows.map((l) => [toDate(l.at)?.toISOString() || '', l.actorName, l.actorRole, l.label || l.action, TYPE_LABEL[l.targetType] || l.targetType, l.targetId, describe(l.details)]),
  ]);

  if (!configured) {
    return <div className="page-inner"><PageHeader title="Audit Logs" /><div className="card"><EmptyState icon="fileText" title="Connect Firebase" text="Audit logs are recorded by the server." /></div></div>;
  }

  return (
    <div className="page-inner">
      <PageHeader
        title="Audit Logs"
        subtitle={`Changes made through the system: who, what, which record and when. Showing the latest ${LIMIT.toLocaleString()} entries.`}
        actions={<Button variant="secondary" icon="download" onClick={exportCsv} disabled={!rows.length}>Export CSV</Button>}
      />
      <Card>
        <div className="row gap-8 wrap" style={{ marginBottom: 14 }}>
          <div style={{ flex: '1 1 240px' }}><Input icon="search" placeholder="Search person, record or details…" aria-label="Search audit log" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Select aria-label="Action" placeholder="All actions" options={actions} value={action} onChange={(e) => setAction(e.target.value)} />
          <Select aria-label="Role" placeholder="All roles" options={['admin', 'manager', 'technician', 'requester']} value={role} onChange={(e) => setRole(e.target.value)} />
          <Select aria-label="Record type" placeholder="All records" options={types.map((t) => ({ value: t, label: TYPE_LABEL[t] || t }))} value={type} onChange={(e) => setType(e.target.value)} />
          <Select aria-label="Date range" options={RANGES.map(([value, label]) => ({ value, label }))} value={days} onChange={(e) => setDays(e.target.value)} />
        </div>
        {error && <div className="form-alert" role="alert">{error}</div>}
        {logs === null ? <p className="muted">Loading…</p> : rows.length === 0 ? (
          <EmptyState icon="fileText" title={logs.length ? 'No matching entries' : 'No changes recorded yet'} text={logs.length ? 'Try different filters.' : 'Changes made after the latest backend deploy are recorded here.'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Details</th></tr></thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(l.at)}</td>
                    <td><div style={{ fontWeight: 600 }}>{l.actorName || 'Unknown user'}</div>{l.actorRole && <Pill tone={ROLE_TONE[l.actorRole] || 'gray'} size="sm">{l.actorRole}</Pill>}</td>
                    <td>{l.label || l.action}</td>
                    <td><div>{TYPE_LABEL[l.targetType] || l.targetType || '—'}</div><div className="sub" style={{ wordBreak: 'break-all' }}>{l.targetId}</div></td>
                    <td className="muted" style={{ fontSize: 13.5, maxWidth: 320 }}>{describe(l.details) || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
