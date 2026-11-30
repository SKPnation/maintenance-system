import { useMemo, useState } from 'react';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Pill, Select, Textarea } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { configured } from '../../firebase.js';

const BLANK = { name: '', partNumber: '', unit: 'each', description: '', active: true };

// PB-22: the parts technicians can record on work orders. Administrators
// maintain the list; technicians and managers can browse it. Stock levels
// aren't tracked yet.
export default function Parts() {
  const { parts = [], savePart } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  const canEdit = configured && user?.role === 'admin';
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const rows = useMemo(() => parts
    .filter((p) => canEdit || p.active !== false)
    .filter((p) => `${p.name} ${p.partNumber} ${p.description}`.toLowerCase().includes(q.toLowerCase())), [parts, q, canEdit]);

  const set = (key) => (e) => setEditing((p) => ({ ...p, [key]: key === 'active' ? e.target.value === 'Active' : e.target.value }));

  const save = async () => {
    if (!editing.name.trim()) { setError('Enter a part name.'); return; }
    setError('');
    setBusy(true);
    try {
      await savePart({ id: editing.id || undefined, name: editing.name, partNumber: editing.partNumber || '', unit: editing.unit || 'each', description: editing.description || '', active: editing.active !== false });
      toast(editing.id ? `${editing.name} saved` : `${editing.name} added`);
      setEditing(null);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  if (!configured) {
    return <div className="page-inner"><PageHeader title="Parts" /><div className="card"><EmptyState icon="inventory" title="Connect Firebase" text="Parts are saved in the database." /></div></div>;
  }

  return (
    <div className="page-inner">
      <PageHeader
        title={canEdit ? 'Parts' : 'Parts / Inventory'}
        subtitle={canEdit ? 'Parts and materials technicians can record on work orders.' : 'Parts you can record on your work orders. Ask an administrator to add a missing part.'}
        actions={canEdit ? <Button icon="plus" onClick={() => { setError(''); setEditing({ ...BLANK }); }}>Add Part</Button> : null}
      />
      <Card>
        <div style={{ maxWidth: 360, marginBottom: 14 }}><Input icon="search" placeholder="Search parts…" aria-label="Search parts" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {rows.length === 0 ? (
          <EmptyState icon="inventory" title={parts.length ? 'No matching parts' : 'No parts yet'} text={parts.length ? 'Try a different search.' : canEdit ? 'Add the parts and materials your technicians use.' : 'An administrator can add parts.'} />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Part</th><th>Part number</th><th>Unit</th>{canEdit && <th>Status</th>}{canEdit && <th />}</tr></thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td><div style={{ fontWeight: 600 }}>{p.name}</div>{p.description && <div className="sub">{p.description}</div>}</td>
                    <td>{p.partNumber || '—'}</td>
                    <td>{p.unit || 'each'}</td>
                    {canEdit && <td>{p.active !== false ? <Pill tone="green" size="sm">Active</Pill> : <Pill tone="gray" size="sm">Inactive</Pill>}</td>}
                    {canEdit && <td><Button size="sm" variant="secondary" onClick={() => { setError(''); setEditing({ ...BLANK, ...p }); }}>Edit</Button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <Modal
          title={editing.id ? `Edit ${editing.name || 'part'}` : 'Add part'}
          onClose={() => setEditing(null)}
          actions={<><Button variant="secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></>}
        >
          <div className="stack gap-12">
            <Field label="Name" required htmlFor="pt-name"><Input id="pt-name" maxLength={120} value={editing.name} onChange={set('name')} /></Field>
            <div className="form-grid-2">
              <Field label="Part number" htmlFor="pt-num"><Input id="pt-num" maxLength={60} value={editing.partNumber} onChange={set('partNumber')} /></Field>
              <Field label="Unit" htmlFor="pt-unit" hint='e.g. each, ft, box, gal'><Input id="pt-unit" maxLength={20} value={editing.unit} onChange={set('unit')} /></Field>
            </div>
            <Field label="Description" htmlFor="pt-desc"><Textarea id="pt-desc" rows={2} maxLength={300} value={editing.description} onChange={set('description')} /></Field>
            <Field label="Status" htmlFor="pt-status" hint="Inactive parts can't be added to new work orders."><Select id="pt-status" options={['Active', 'Inactive']} value={editing.active !== false ? 'Active' : 'Inactive'} onChange={set('active')} /></Field>
            {error && <div className="form-alert" role="alert">{error}</div>}
          </div>
        </Modal>
      )}
    </div>
  );
}
