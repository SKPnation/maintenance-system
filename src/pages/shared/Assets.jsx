import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import Icon from '../../components/Icon.jsx';
import {
  Button, EmptyState, Input, KebabButton, Pagination, Pill, Select, StatCard, StatusPill, Tabs,
} from '../../components/ui.jsx';
import { useStore } from '../../context/StoreContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import AssetForm, { ASSET_STATUSES } from '../../components/AssetForm.jsx';
import { configured } from '../../firebase.js';
import { useToast } from '../../context/ToastContext.jsx';
import { fmtDate, fmtServiceWindow } from '../../data/format.js';
import { assetScanUrl } from '../../data/assetLinks.js';
import PlanForm from '../../components/PlanForm.jsx';
import { describeInterval, fmtDay, planDue } from '../../data/plans.js';
import { printAssetLabel } from '../../data/printLabel.js';

const PAGE_SIZE = 10;

export default function Assets() {
  const { assets } = useStore();
  const { user } = useAuth();
  const toast = useToast();
  // PB-20: only administrators create and edit asset records.
  const canEdit = configured && user?.role === 'admin';
  const [form, setForm] = useState(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedId = searchParams.get('asset');
  const [selectedId, setSelectedId] = useState(linkedId || assets[0]?.id);
  const [checked, setChecked] = useState([]);

  const categories = [...new Set(assets.map((a) => a.category))];
  const filtered = useMemo(() => assets.filter((a) =>
    (!category || a.category === category) &&
    (!status || a.status === status) &&
    `${a.tag} ${a.name} ${a.location}`.toLowerCase().includes(q.toLowerCase())), [assets, q, category, status]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => { if (page > pageCount) setPage(1); }, [page, pageCount]);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const selected = assets.find((a) => a.id === selectedId);
  // Opened from a scanned label: select that asset once the list has loaded.
  useEffect(() => {
    if (!linkedId || !assets.length) return;
    if (assets.some((a) => a.id === linkedId)) {
      setSelectedId(linkedId);
      setQ(''); setCategory(''); setStatus('');
    } else {
      toast(`Asset ${linkedId} wasn't found.`, 'error');
    }
    setSearchParams({}, { replace: true });
  }, [linkedId, assets.length]);
  useEffect(() => { if (!selected && !linkedId && assets[0]) setSelectedId(assets[0].id); }, [assets.length, selected, linkedId]);

  return (
    <div className="page-inner">
      <div className="assets-layout">
        <section className="stack gap-20">
          <div>
            <h1 className="page-title">Assets</h1>
            <p className="page-subtitle">View and manage all equipment and assets.</p>
          </div>
          <div className="stats" style={{ gridTemplateColumns: '1fr 1fr 1.15fr', gap: 14 }}>
            <StatCard tone="blue" icon="box" value={assets.length} label="Total Assets" />
            <StatCard tone="green" icon="check" value={assets.filter((a) => a.status === 'Operational').length} label="Operational" />
            <StatCard tone="amber" icon="warnSolid" value={assets.filter((a) => a.status !== 'Operational').length} label="Needs Maintenance" />
          </div>

          <div className="filters">
            <Input className="grow" icon="search" placeholder="Search assets..." value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
            <Select style={{ width: 150 }} options={[{ value: '', label: 'All Categories' }, ...categories]} value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} aria-label="Category" />
            <Select style={{ width: 150 }} options={[{ value: '', label: 'All Statuses' }, ...ASSET_STATUSES]} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status" />
          </div>

          {rows.length === 0 ? (
            <div className="card"><EmptyState icon="box" title={assets.length ? 'No assets found' : 'No assets yet'} text={assets.length ? 'Try a different search or filter.' : canEdit ? 'Add the first asset record.' : 'An administrator can add asset records.'} /></div>
          ) : (
            <div className="table-wrap">
              <table className="table" style={{ fontSize: 13 }}>
                <thead>
                  <tr>
                    <th style={{ width: 36 }} />
                    <th style={{ width: 52, paddingLeft: 0 }} />
                    <th style={{ paddingLeft: 0 }}>Asset Tag</th><th>Name</th><th>Type</th><th>Location</th><th>Status</th><th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id} className={`clickable ${a.id === selectedId ? 'is-selected' : ''}`} onClick={() => setSelectedId(a.id)}>
                      <td style={{ paddingRight: 0 }} onClick={(e) => e.stopPropagation()}>
                        <label className="checkbox"><input type="checkbox" checked={checked.includes(a.id)} onChange={() => setChecked((c) => (c.includes(a.id) ? c.filter((x) => x !== a.id) : [...c, a.id]))} aria-label={`Select ${a.tag}`} /><span className="checkbox-box"><Icon name="check" size={14} strokeWidth={3.5} /></span></label>
                      </td>
                      <td style={{ paddingLeft: 0, paddingRight: 0 }}>{a.image ? <img className="thumb" src={a.image} alt="" /> : <div className="thumb" />}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{a.tag}</td>
                      <td>{a.name}</td>
                      <td>{a.type}</td>
                      <td style={{ whiteSpace: 'nowrap', lineHeight: '20px' }}>{a.building}<br />{a.room}</td>
                      <td><StatusPill status={a.status} size="sm" /></td>
                      <td><KebabButton active={a.id === selectedId} onClick={(e) => e.stopPropagation()} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pager">
            <div className="pager-text">Showing {filtered.length ? (page - 1) * PAGE_SIZE + 1 : 0} to {Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length} assets</div>
            <Pagination page={page} pageCount={pageCount} onChange={setPage} />
          </div>
        </section>

        <section className="stack gap-16">
          <div className="row" style={{ justifyContent: 'flex-end', minHeight: 40 }}>
            {canEdit && <Button icon="plus" onClick={() => setForm({ asset: null })}>Add Asset</Button>}
          </div>
          {selected ? <AssetDetail key={selected.id} asset={selected} onEdit={canEdit ? () => setForm({ asset: selected }) : null} /> : <div className="card"><EmptyState title="Select an asset" /></div>}
        </section>
      </div>

      {form && (
        <AssetForm
          asset={form.asset}
          onClose={() => setForm(null)}
          onSaved={(id) => {
            toast(form.asset ? `${form.asset.tag} saved` : `${id} created`);
            setForm(null);
            if (id) setSelectedId(id);
          }}
        />
      )}
    </div>
  );
}

// Google Maps search for the building's street address (PB-31).
const mapsUrl = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

// PB-19: work orders linked to this asset, from the server (or demo data).
function useAssetHistory(asset) {
  const { listAssetHistory } = useStore();
  const [rows, setRows] = useState(configured ? null : (asset.history || []).map((h) => ({ id: h.id, title: h.desc, status: h.status, createdAt: h.date, completedAt: h.status === 'Completed' ? h.date : null, parts: [] })));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!configured) return undefined;
    let live = true;
    setRows(null);
    setError('');
    listAssetHistory(asset.id).then((r) => { if (live) setRows(r); }).catch((e) => { if (live) { setRows([]); setError(e.message); } });
    return () => { live = false; };
  }, [asset.id]);

  return { rows, error };
}

const woDate = (w) => w.completedAt || w.scheduledAt || w.createdAt;

function WorkOrderRow({ w, bordered }) {
  return (
    <div className="rwo" style={bordered ? { padding: '10px 0', borderTop: '1px solid var(--line)' } : undefined}>
      <div style={{ minWidth: 0 }}>
        <div><span className="rwo-id">{w.title}</span><span className="rwo-date">{fmtDate(woDate(w))}</span></div>
        <div className="rwo-desc">{[w.trade, w.technicianName && `Technician: ${w.technicianName}`].filter(Boolean).join(' · ') || w.description}</div>
      </div>
      <StatusPill status={w.status} size="sm" />
    </div>
  );
}

function AssetDetail({ asset: a, onEdit }) {
  const { buildings = [], maintenancePlans = [] } = useStore();
  const { user } = useAuth();
  const canPlan = configured && ['admin', 'manager'].includes(user?.role);
  const [planning, setPlanning] = useState(null);
  const assetPlans = maintenancePlans.filter((p) => p.assetId === a.id && p.active !== false);
  const [tab, setTab] = useState('overview');
  const qrRef = useRef(null);
  const { rows: history, error: historyError } = useAssetHistory(a);
  const loading = history === null;
  const all = history || [];
  const now = Date.now();
  const upcoming = all.filter((w) => !['Completed', 'Cancelled'].includes(w.status) && w.scheduledAt && new Date(w.scheduledAt).getTime() >= now)
    .sort((x, y) => new Date(x.scheduledAt) - new Date(y.scheduledAt));
  const completed = all.filter((w) => w.status === 'Completed');
  const partsUsed = all.flatMap((w) => (w.parts || []).map((p) => ({ ...p, workOrder: w.title, date: woDate(w) })));
  const documents = a.documents || [];
  const address = buildings.find((b) => b.id === a.buildingId)?.address || '';

  return (
    <div className="card" style={{ padding: '18px 16px 16px' }}>
      <div className="asset-head">
        {a.image ? <img className="photo asset-photo" src={a.image} alt={a.name} /> : <div className="photo asset-photo" aria-hidden="true" />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="row between">
            <div className="row gap-12"><span style={{ fontSize: 23, fontWeight: 700, letterSpacing: '-0.4px' }}>{a.tag}</span><StatusPill status={a.status} /></div>
            <div className="row gap-12">{onEdit && <Button variant="ghost" size="sm" icon="edit" onClick={onEdit}>Edit</Button>}</div>
          </div>
          <div className="muted" style={{ fontSize: 14.5, marginTop: 4 }}>{a.name}</div>
          <div className="asset-meta">
            <span className="inline-icon"><Icon name="calendar" size={18} />{a.category}</span>
            {(a.brand || a.model) && <span className="inline-icon"><Icon name="gear" size={18} />{a.brand} {a.model}</span>}
            {a.serial && <span className="inline-icon"><Icon name="barcode" size={18} />S/N: {a.serial}</span>}
          </div>
          <div className="row gap-12" style={{ marginTop: 14, alignItems: 'flex-start' }}>
            <Icon name="mapPin" size={18} strokeWidth={2} />
            <div><div style={{ fontSize: 14.5 }}>{a.location}</div><div className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>{a.locationDetail}</div></div>
          </div>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        <Tabs variant="underline" tabs={[
          { key: 'overview', label: 'Overview' }, { key: 'history', label: 'Maintenance History' }, { key: 'wo', label: 'Work Orders' }, { key: 'parts', label: 'Parts' }, { key: 'docs', label: 'Documents' },
        ]} active={tab} onChange={setTab} />
      </div>

      {tab === 'overview' && (
        <>
          <div className="asset-grid" style={{ marginTop: 16 }}>
            <div className="box">
              <div className="box-title"><Icon name="clipboard" size={20} />Asset Details</div>
              <dl className="kv" style={{ gridTemplateColumns: '130px 1fr', fontSize: 14, gap: '8px 8px', marginTop: 14 }}>
                <dt>Asset Tag</dt><dd>{a.tag}</dd>
                <dt>Type</dt><dd>{a.type || '—'}</dd>
                <dt>Category</dt><dd>{a.category}</dd>
                <dt>Brand</dt><dd>{a.brand || '—'}</dd>
                <dt>Model</dt><dd>{a.model || '—'}</dd>
                <dt>Serial Number</dt><dd>{a.serial || '—'}</dd>
                <dt>Install Date</dt><dd>{a.installDate ? fmtDate(`${a.installDate}T00:00:00`) : '—'}</dd>
                <dt>Warranty Expiry</dt><dd>{a.warrantyExpiry ? fmtDate(`${a.warrantyExpiry}T00:00:00`) : '—'}</dd>
                <dt>Location</dt><dd>{a.location}</dd>
                <dt>Status</dt><dd><StatusPill status={a.status} size="sm" /></dd>
              </dl>
            </div>
            <div className="box stack gap-12">
              <div className="box-title"><Icon name="shieldLoc" size={20} />Location</div>
              {a.locationImage ? <img className="photo loc-img" src={a.locationImage} alt={a.location} /> : <div className="photo loc-img" />}
              <div><div style={{ fontSize: 14.5 }}>{a.location}</div><div className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>{a.locationDetail}</div></div>
              {address
                ? <Button variant="ghost" icon="mapPin" onClick={() => window.open(mapsUrl(address), '_blank', 'noopener,noreferrer')}>View on Map</Button>
                : <Button variant="ghost" icon="mapPin" disabled title={onEdit ? "Add the building's street address on Locations" : 'No address is set for this building'}>View on Map</Button>}
              {address && <div className="muted" style={{ fontSize: 13, marginTop: -6 }}>{address}</div>}
              <div className="divider" />
              <div className="box-title" style={{ fontSize: 13.5 }}><Icon name="shieldLoc" size={18} />QR Code</div>
              <div className="qr-row">
                <span ref={qrRef}><QRCodeSVG value={assetScanUrl(a.tag || a.id)} size={72} level="M" title={`QR code for ${a.tag || a.id}`} /></span>
                <Button variant="ghost" icon="printer" onClick={() => printAssetLabel(a.tag || a.id, qrRef.current?.querySelector('svg'))}>Print Label</Button>
              </div>
            </div>
          </div>

          <div className="asset-grid" style={{ marginTop: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
            <div className="box">
              <div className="row between"><div className="box-title"><Icon name="calendar" size={20} />Upcoming Maintenance</div>{canPlan && <button type="button" className="link" style={{ fontSize: 13.5, background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setPlanning({})}>+ Plan</button>}</div>
              {assetPlans.map((p) => {
                const due = planDue(p);
                return (
                  <div key={p.id} className="row gap-12" style={{ alignItems: 'flex-start', marginTop: 16 }}>
                    <Icon name="history" size={16} style={{ color: 'var(--blue)', marginTop: 2 }} />
                    <div className="stack gap-8" style={{ fontSize: 13.5 }}>
                      <div className="row gap-8 wrap"><span style={{ fontWeight: 600 }}>{p.title}</span><Pill tone="purple" size="sm">Planned</Pill><Pill tone={due.tone} size="sm">{due.label}</Pill></div>
                      <div className="muted" style={{ marginTop: -4 }}>{fmtDay(p.nextDue)} · {describeInterval(p.intervalValue, p.intervalUnit).toLowerCase()}</div>
                      {canPlan && <button type="button" className="link" style={{ fontSize: 13, background: 'none', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left' }} onClick={() => setPlanning(p)}>Edit plan</button>}
                    </div>
                  </div>
                );
              })}
              {loading ? <p className="muted" style={{ fontSize: 13.5, marginTop: 14 }}>Loading…</p> : upcoming.length === 0 ? (assetPlans.length ? null : <p className="muted" style={{ fontSize: 13.5, marginTop: 14 }}>Nothing scheduled.</p>) : upcoming.slice(0, 3).map((u) => (
                <div key={u.id} className="row gap-12" style={{ alignItems: 'flex-start', marginTop: 16 }}>
                  <Icon name="infoCircle" size={16} style={{ color: 'var(--blue)', marginTop: 2 }} />
                  <div className="stack gap-8" style={{ fontSize: 13.5 }}>
                    <div className="row gap-8 wrap"><span style={{ fontWeight: 600 }}>{u.title}</span>{u.trade && <Pill tone="purple" size="sm">{u.trade}</Pill>}<Pill tone="blue" size="sm">{u.status}</Pill></div>
                    <div className="muted" style={{ marginTop: -4 }}>{fmtServiceWindow(u.scheduledAt, u.durationHours)}</div>
                    {u.technicianName && <div style={{ color: 'var(--text-3)' }}>{u.technicianName}</div>}
                  </div>
                </div>
              ))}
            </div>
            <div className="box">
              <div className="row between"><div className="box-title"><Icon name="fileText" size={20} />Recent Work Orders</div>{all.length > 4 && <button type="button" className="link" style={{ fontSize: 13.5, background: 'none', border: 0, cursor: 'pointer' }} onClick={() => setTab('wo')}>View All</button>}</div>
              <div style={{ marginTop: 14 }}>
                {loading ? <p className="muted" style={{ fontSize: 13.5 }}>Loading…</p> : all.length === 0 ? <p className="muted" style={{ fontSize: 13.5 }}>No work orders yet.</p> : all.slice(0, 4).map((w) => <WorkOrderRow key={w.id} w={w} />)}
              </div>
            </div>
          </div>
        </>
      )}

      {historyError && tab !== 'overview' && tab !== 'docs' && <div className="form-alert" role="alert" style={{ marginTop: 16 }}>{historyError}</div>}

      {tab === 'history' && (
        <div className="stack gap-8" style={{ marginTop: 16 }}>
          {loading ? <p className="muted">Loading…</p> : completed.length === 0
            ? <EmptyState icon="history" title="No maintenance history" text="Completed work orders linked to this asset appear here." />
            : completed.map((w) => (
              <div key={w.id} className="note-item">
                <div className="tl-meta">{fmtDate(w.completedAt || woDate(w))} · {w.title}{w.technicianName ? ` · ${w.technicianName}` : ''}</div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{w.completionNote || w.description || 'Completed.'}</div>
                {w.parts?.length > 0 && <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>Parts: {w.parts.map((p) => `${p.quantity} ${p.unit} ${p.name}`).join(', ')}</div>}
              </div>
            ))}
        </div>
      )}
      {tab === 'wo' && (
        <div style={{ marginTop: 16 }}>
          {loading ? <p className="muted">Loading…</p> : all.length === 0 ? <EmptyState icon="fileText" title="No work orders" text="Managers and technicians link work orders to this asset." /> : all.map((w) => <WorkOrderRow key={w.id} w={w} bordered />)}
        </div>
      )}
      {tab === 'parts' && (loading ? <p className="muted" style={{ marginTop: 16 }}>Loading…</p> : partsUsed.length === 0
        ? <EmptyState icon="inventory" title="No parts used yet" text="Parts technicians record on this asset's work orders appear here." />
        : (
          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table className="table">
              <thead><tr><th>Part</th><th>Qty</th><th>Work order</th><th>Date</th></tr></thead>
              <tbody>{partsUsed.map((p, i) => <tr key={i}><td><div style={{ fontWeight: 600 }}>{p.name}</div>{p.partNumber && <div className="sub">{p.partNumber}</div>}</td><td>{p.quantity} {p.unit}</td><td>{p.workOrder}</td><td>{fmtDate(p.date)}</td></tr>)}</tbody>
            </table>
          </div>
        ))}
      {tab === 'docs' && (documents.length === 0
        ? <EmptyState icon="fileText" title="No documents" text={onEdit ? 'Use Edit to link manuals, warranty certificates or service reports.' : 'Manuals and warranty documents will appear here.'} />
        : (
          <div className="stack gap-8" style={{ marginTop: 16 }}>
            {documents.map((d) => (
              <a key={d.url} className="note-item inline-icon" href={d.url} target="_blank" rel="noreferrer noopener" style={{ display: 'flex' }}>
                <Icon name="fileText" size={18} /><span className="link">{d.name}</span>
              </a>
            ))}
          </div>
        ))}
      {planning && <PlanForm plan={planning.id ? planning : null} assetId={a.id} onClose={() => setPlanning(null)} />}
    </div>
  );
}
