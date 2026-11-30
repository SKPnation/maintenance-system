import { useState } from 'react';
import { Button, Checkbox, EmptyState, Field, IconButton, Input, Select } from './ui.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { configured } from '../firebase.js';
import { fmtDateTime } from '../data/format.js';
import { fmtQty, isTracked } from '../data/stock.js';

// ---------------------------------------------------------------------------
// PB-19 / PB-31: choose the asset a work order is for. Assets in the same
// building are listed first.
// ---------------------------------------------------------------------------
export function AssetSelect({ value, onChange, buildingId, id, disabled }) {
  const { assets = [] } = useStore();
  const sorted = [...assets].sort((a, b) =>
    ((b.buildingId === buildingId) - (a.buildingId === buildingId)) || String(a.tag).localeCompare(String(b.tag)));
  const options = sorted.map((a) => ({ value: a.id, label: `${a.tag} · ${a.name}${a.buildingId === buildingId ? '' : a.location ? ` (${a.location})` : ''}` }));
  if (value && !options.some((o) => o.value === value)) options.unshift({ value, label: value });
  return <Select id={id} placeholder="No asset" options={options} value={value || ''} onChange={(e) => onChange(e.target.value)} disabled={disabled} />;
}

// ---------------------------------------------------------------------------
// PB-21: manager-side checklist editor (steps + required flag).
// ---------------------------------------------------------------------------
export function ChecklistEditor({ items, onChange }) {
  const update = (index, changes) => onChange(items.map((item, i) => (i === index ? { ...item, ...changes } : item)));
  return (
    <div className="stack gap-8">
      {items.length === 0 && <p className="muted" style={{ fontSize: 13.5 }}>No steps. Add the steps the technician must record.</p>}
      {items.map((item, i) => (
        <div key={item.id || `new-${i}`} className="row gap-8" style={{ alignItems: 'center' }}>
          <Input aria-label={`Step ${i + 1}`} maxLength={200} placeholder="e.g. Isolate power before opening the panel" value={item.text} onChange={(e) => update(i, { text: e.target.value })} style={{ flex: 1 }} />
          <Checkbox id={`req-${i}`} checked={item.required !== false} onChange={(v) => update(i, { required: v })} label="Required" />
          <IconButton icon="x" label={`Remove step ${i + 1}`} onClick={() => onChange(items.filter((_, j) => j !== i))} />
        </div>
      ))}
      {items.length < 30 && <Button variant="ghost" size="sm" icon="plus" onClick={() => onChange([...items, { text: '', required: true }])}>Add step</Button>}
    </div>
  );
}

export const cleanChecklist = (items) => items.filter((i) => i.text.trim()).map((i) => ({ ...(i.id ? { id: i.id } : {}), text: i.text.trim(), required: i.required !== false }));

// ---------------------------------------------------------------------------
// PB-21: technician ticks off steps.
// ---------------------------------------------------------------------------
export function ChecklistPanel({ wo }) {
  const { setChecklistItem } = useStore();
  const toast = useToast();
  const [saving, setSaving] = useState('');
  const items = Array.isArray(wo.checklist) ? wo.checklist : [];
  const closed = ['Completed', 'Cancelled'].includes(wo.status);
  const required = items.filter((i) => i.required);
  const doneRequired = required.filter((i) => i.done).length;

  const toggle = async (item, done) => {
    setSaving(item.id);
    try { await setChecklistItem(wo.id, item.id, done); } catch (e) { toast(e.message, 'error'); } finally { setSaving(''); }
  };

  if (items.length === 0) return <EmptyState icon="clipboard" title="No checklist" text="Your manager hasn't added checklist steps to this work order." />;

  return (
    <div className="stack gap-12">
      <div className="muted" style={{ fontSize: 13.5 }}>{doneRequired} of {required.length} required steps done{closed ? '' : '. Required steps must be done before you mark the work order complete.'}</div>
      {items.map((item) => (
        <div key={item.id} className="note-item" style={{ opacity: saving === item.id ? 0.6 : 1 }}>
          <label className="row gap-12" style={{ alignItems: 'flex-start', cursor: closed ? 'default' : 'pointer' }}>
            <input type="checkbox" checked={item.done === true} disabled={closed || saving === item.id || !configured} onChange={(e) => toggle(item, e.target.checked)} style={{ marginTop: 3, width: 18, height: 18 }} />
            <span style={{ flex: 1 }}>
              <span style={{ textDecoration: item.done ? 'line-through' : 'none' }}>{item.text}</span>
              {!item.required && <span className="muted" style={{ fontSize: 12.5 }}> (optional)</span>}
              {item.done && item.doneAt && <span className="tl-meta" style={{ display: 'block', marginTop: 2 }}>Done {item.doneByName ? `by ${item.doneByName} ` : ''}· {fmtDateTime(item.doneAt)}</span>}
            </span>
          </label>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PB-22: parts used on a work order. Technicians add and remove their entries;
// managers see the list read-only.
// ---------------------------------------------------------------------------
export function PartsPanel({ wo, canEdit }) {
  const { parts = [], addWorkOrderPart, removeWorkOrderPart } = useStore();
  const toast = useToast();
  const [partId, setPartId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const used = Array.isArray(wo.parts) ? wo.parts : [];
  const active = parts.filter((p) => p.active !== false);
  const selectedPart = active.find((p) => p.id === partId);
  const editable = canEdit && configured && wo.status !== 'Cancelled';
  const removable = canEdit && configured && !['Completed', 'Cancelled'].includes(wo.status);

  const add = async () => {
    setError('');
    if (!partId) { setError('Choose a part.'); return; }
    if (!(Number(quantity) > 0)) { setError('Enter a quantity greater than 0.'); return; }
    setBusy(true);
    try {
      await addWorkOrderPart(wo.id, partId, quantity, note.trim());
      setPartId(''); setQuantity('1'); setNote('');
      toast('Part recorded');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const remove = async (entry) => {
    setBusy(true);
    try { await removeWorkOrderPart(wo.id, entry.id); } catch (e) { toast(e.message, 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="stack gap-12">
      {used.length === 0 ? <p className="muted" style={{ fontSize: 14 }}>No parts recorded.</p> : (
        <div className="stack gap-8">
          {used.map((p) => (
            <div key={p.id} className="note-item row between" style={{ alignItems: 'center' }}>
              <div>
                <div><strong>{p.quantity} {p.unit}</strong> · {p.name}{p.partNumber ? <span className="muted"> ({p.partNumber})</span> : null}</div>
                <div className="tl-meta">{p.byName || 'Technician'} · {fmtDateTime(p.at)}{p.note ? ` · ${p.note}` : ''}</div>
              </div>
              {removable && <IconButton icon="x" label={`Remove ${p.name}`} onClick={() => remove(p)} />}
            </div>
          ))}
        </div>
      )}
      {editable && (
        active.length === 0
          ? <p className="muted" style={{ fontSize: 13.5 }}>No parts are set up yet. An administrator adds them on the Parts page.</p>
          : (
            <div className="stack gap-8">
              <div className="row gap-8" style={{ alignItems: 'flex-start' }}>
                <div style={{ flex: 2 }}><Select aria-label="Part" placeholder="Choose a part" options={active.map((p) => ({ value: p.id, label: `${p.name}${p.partNumber ? ` (${p.partNumber})` : ''}${isTracked(p) ? ` · ${fmtQty(p.quantityOnHand)} ${p.unit || 'each'} on hand` : ''}` }))} value={partId} onChange={(e) => setPartId(e.target.value)} /></div>
                <div style={{ width: 110 }}><Input aria-label="Quantity" type="number" min="0.01" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></div>
              </div>
              {selectedPart && isTracked(selectedPart) && Number(quantity) > selectedPart.quantityOnHand && (
                <p className="field-hint" style={{ color: 'var(--amber-700, #b45309)' }}>Only {fmtQty(selectedPart.quantityOnHand)} {selectedPart.unit || 'each'} in stock. You can still record what you used; an administrator will correct the count.</p>
              )}
              {selectedPart?.storageLocation && <p className="field-hint">Stored at {selectedPart.storageLocation}</p>}
              <Field error={error}><Input aria-label="Note (optional)" placeholder="Note (optional)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <Button size="sm" icon="plus" onClick={add} disabled={busy}>{busy ? 'Saving…' : 'Record part'}</Button>
            </div>
          )
      )}
    </div>
  );
}
