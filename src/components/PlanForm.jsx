import { useState } from 'react';
import { Button, Field, Input, Modal, Select, Textarea } from './ui.jsx';
import { AssetSelect, ChecklistEditor, cleanChecklist } from './WorkOrderExtras.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { UNITS } from '../data/plans.js';
import { withCurrent } from '../data/review.js';

const inDays = (n) => {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// PB-37: create or edit a preventive maintenance plan for one asset.
export default function PlanForm({ plan, assetId: fixedAsset, onClose }) {
  const { assets = [], priorityNames = [], tradeNames = [], saveMaintenancePlan } = useStore();
  const toast = useToast();
  const isNew = !plan?.id;
  const [form, setForm] = useState(() => ({
    assetId: plan?.assetId || fixedAsset || '',
    title: plan?.title || '',
    description: plan?.description || '',
    intervalValue: String(plan?.intervalValue || 3),
    intervalUnit: plan?.intervalUnit || 'months',
    nextDue: plan?.nextDue || inDays(30),
    leadDays: String(plan?.leadDays ?? 7),
    durationHours: plan?.durationHours ? String(plan.durationHours) : '',
    priority: plan?.priority || (priorityNames.includes('Medium') ? 'Medium' : priorityNames[0] || ''),
    trade: plan?.trade || '',
    checklist: (plan?.checklist || []).map((s) => ({ ...s })),
    active: plan?.active !== false,
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const asset = assets.find((a) => a.id === form.assetId);

  const save = async () => {
    setError('');
    if (!form.assetId) { setError('Choose an asset.'); return; }
    if (!form.title.trim()) { setError('Enter a plan title.'); return; }
    if (!form.trade) { setError('Choose a trade.'); return; }
    setBusy(true);
    try {
      await saveMaintenancePlan({
        ...(plan?.id ? { id: plan.id } : { assetId: form.assetId }),
        title: form.title.trim(),
        description: form.description.trim(),
        intervalValue: Number(form.intervalValue),
        intervalUnit: form.intervalUnit,
        nextDue: form.nextDue,
        leadDays: Number(form.leadDays),
        durationHours: form.durationHours === '' ? null : Number(form.durationHours),
        priority: form.priority,
        trade: form.trade,
        checklist: cleanChecklist(form.checklist),
        active: form.active,
      });
      toast(isNew ? 'Maintenance plan created' : 'Plan saved');
      onClose();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal
      title={isNew ? 'Plan maintenance' : `Edit plan: ${plan.title}`}
      onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button><Button icon="save" onClick={save} disabled={busy}>{busy ? 'Saving…' : isNew ? 'Create plan' : 'Save'}</Button></>}
    >
      <div className="stack gap-12" style={{ maxHeight: '70vh', overflowY: 'auto', paddingRight: 4 }}>
        <Field label="Asset" required htmlFor="pl-asset" hint={isNew ? undefined : "A plan stays with its asset. Create a new plan for other equipment."}>
          {isNew && !fixedAsset
            ? <AssetSelect id="pl-asset" value={form.assetId} onChange={(assetId) => setForm((f) => ({ ...f, assetId }))} />
            : <Input id="pl-asset" value={asset ? `${asset.tag} · ${asset.name}` : form.assetId} disabled />}
        </Field>
        <Field label="Title" required htmlFor="pl-title" hint='e.g. "Replace air filter", "Annual boiler inspection"'><Input id="pl-title" maxLength={120} value={form.title} onChange={set('title')} /></Field>
        <Field label="Instructions" htmlFor="pl-desc"><Textarea id="pl-desc" rows={2} maxLength={1000} value={form.description} onChange={set('description')} /></Field>
        <div className="form-grid-2">
          <Field label="Repeat every" required htmlFor="pl-every">
            <div className="row gap-8">
              <Input id="pl-every" type="number" min="1" max="365" value={form.intervalValue} onChange={set('intervalValue')} style={{ width: 90 }} />
              <div style={{ flex: 1 }}><Select aria-label="Repeat unit" options={UNITS} value={form.intervalUnit} onChange={set('intervalUnit')} /></div>
            </div>
          </Field>
          <Field label="Next due" required htmlFor="pl-due"><div className="input"><input id="pl-due" type="date" value={form.nextDue} onChange={set('nextDue')} /></div></Field>
          <Field label="Create the work order" htmlFor="pl-lead" hint="Days before it's due. The work order then needs a technician and a time.">
            <div className="row gap-8" style={{ alignItems: 'center' }}><Input id="pl-lead" type="number" min="0" max="90" value={form.leadDays} onChange={set('leadDays')} style={{ width: 90 }} /><span className="muted" style={{ fontSize: 14 }}>days early</span></div>
          </Field>
          <Field label="Estimated hours" htmlFor="pl-hours"><Input id="pl-hours" type="number" min="0.25" max="24" step="0.25" value={form.durationHours} onChange={set('durationHours')} /></Field>
          <Field label="Trade" required htmlFor="pl-trade"><Select id="pl-trade" placeholder="Select a trade" options={withCurrent(tradeNames, form.trade)} value={form.trade} onChange={set('trade')} /></Field>
          <Field label="Priority" required htmlFor="pl-pri"><Select id="pl-pri" options={withCurrent(priorityNames, form.priority)} value={form.priority} onChange={set('priority')} /></Field>
          <Field label="Status" htmlFor="pl-status"><Select id="pl-status" options={['Active', 'Paused']} value={form.active ? 'Active' : 'Paused'} onChange={(e) => setForm((f) => ({ ...f, active: e.target.value === 'Active' }))} /></Field>
        </div>
        <Field label="Checklist" hint="Copied onto every work order this plan creates.">
          <ChecklistEditor items={form.checklist} onChange={(checklist) => setForm((f) => ({ ...f, checklist }))} />
        </Field>
        {error && <div className="form-alert" role="alert">{error}</div>}
      </div>
    </Modal>
  );
}
