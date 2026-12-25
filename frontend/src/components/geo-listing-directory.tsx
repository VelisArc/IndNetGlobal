'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { apiDelete, apiErrorMessage, apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { GeoSavedSearches, type GeoDirectoryFilters } from './geo-saved-searches';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type GeoPlace = { id: string; name: string; type: string };
type Listing = {
  id: string;
  title: string;
  description?: string;
  listing_type: string;
  purpose: string;
  price?: number | string | null;
  currency?: string;
  status: string;
  is_verified: boolean;
  listed_by_name?: string;
  listed_by_email?: string;
  listed_by_phone?: string;
  geo_entity?: GeoPlace;
  lead_count?: number;
};
type Lead = {
  id: string;
  name: string;
  email: string;
  phone?: string;
  message?: string;
  score: number;
  qualification_status?: string;
  qualification_notes?: string;
  assigned_to?: string;
};
type Member = { id: string; first_name: string; last_name: string };
const selectClass =
  'w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';
const types = ['land', 'building', 'warehouse', 'factory', 'farm'];
const purposes = ['sale', 'lease', 'rent', 'lease_to_own'];
const label = (value: string) => value.replaceAll('_', ' ');
function requestUuid() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}

function PlaceLevel({
  parent,
  onSelect,
}: {
  parent?: string;
  onSelect: (id: string) => void;
}) {
  const [places, setPlaces] = useState<GeoPlace[]>([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    apiGet<GeoPlace[]>('/geo/hierarchy', parent ? { parentId: parent } : {})
      .then((data) => {
        if (live) {
          setPlaces(data);
          setError('');
        }
      })
      .catch(() => {
        if (live) setError('Could not load locations.');
      });
    return () => {
      live = false;
    };
  }, [parent]);
  if (error)
    return (
      <p role="alert" className="text-sm text-red-700">
        {error}
      </p>
    );
  if (!places.length) return null;
  return (
    <div className="space-y-2">
      <label className="block text-xs font-semibold">
        Location level
        <select
          className={selectClass}
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value);
            onSelect(e.target.value || parent || '');
          }}
        >
          <option value="">Choose a location</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.type}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <PlaceLevel key={selected} parent={selected} onSelect={onSelect} />
      )}
    </div>
  );
}

function InquiryForm({
  listing,
  onDone,
}: {
  listing: Listing;
  onDone: (submitted: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const requestId = useRef<string | null>(null);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    try {
      requestId.current ||= requestUuid();
      await apiPost('/geo/listings/' + listing.id + '/leads', {
        client_request_id: requestId.current,
        name: data.get('name'),
        email: data.get('email'),
        phone: data.get('phone'),
        message: data.get('message'),
        source: 'geo_directory',
      });
      setMessage('Your enquiry was submitted.');
      onDone(true);
    } catch (error) {
      setMessage(apiErrorMessage(error, 'Could not submit enquiry'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={submit}
      className="space-y-3 rounded-lg border border-border p-4"
    >
      <h3 className="font-semibold">Enquire about {listing.title}</h3>
      <Input name="name" label="Name" required minLength={2} maxLength={200} />
      <Input name="email" label="Email" type="email" required maxLength={255} />
      <Input name="phone" label="Phone" type="tel" maxLength={30} />
      <label className="block text-sm">
        Message
        <textarea name="message" maxLength={5000} className={selectClass} />
      </label>
      <div className="flex gap-2">
        <Button type="submit" isLoading={busy}>
          Send enquiry
        </Button>
        <Button variant="outline" onClick={() => onDone(false)}>
          Cancel
        </Button>
      </div>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </form>
  );
}

export function PublicGeoDirectory() {
  const [draft, setDraft] = useState<GeoDirectoryFilters>({ q: '', listingType: '', purpose: '', minPrice: '', maxPrice: '' });
  const [filters, setFilters] = useState(draft);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<Listing | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    apiGet<{ listings: Listing[]; total: number }>('/geo/listings', {
      q: filters.q || undefined, listingType: filters.listingType || undefined,
      purpose: filters.purpose || undefined, minPrice: filters.minPrice || undefined,
      maxPrice: filters.maxPrice || undefined, page,
      limit: 12,
    })
      .then((data) => {
        if (live) {
          setRows(data.listings);
          setTotal(data.total);
        }
      })
      .catch((error) => {
        if (live) setError(apiErrorMessage(error, 'Could not load listings'));
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [filters, page]);
  return (
    <section className="mx-auto max-w-6xl space-y-4 px-4 py-10">
      <h2 className="text-2xl font-bold">Explore live location listings</h2>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_12rem_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...draft });
          setPage(1);
          setSelected(null);
        }}
      >
        <Input
          aria-label="Search listings"
          placeholder="Search title or description"
          value={draft.q}
          onChange={(e) => setDraft({ ...draft, q: e.target.value })}
          maxLength={200}
        />
        <select
          aria-label="Listing type"
          className={selectClass}
          value={draft.listingType}
          onChange={(e) => setDraft({ ...draft, listingType: e.target.value })}
        >
          <option value="">All types</option>
          {types.map((t) => (
            <option key={t} value={t}>
              {label(t)}
            </option>
          ))}
        </select>
        <Button type="submit">Search</Button>
      </form>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Purpose<select className={selectClass} value={draft.purpose} onChange={e => setDraft({ ...draft, purpose: e.target.value })}>
          <option value="">All purposes</option>{purposes.map(p => <option key={p} value={p}>{label(p)}</option>)}
        </select></label>
        <Input label="Minimum price" type="number" min={0} value={draft.minPrice} onChange={e => setDraft({ ...draft, minPrice: e.target.value })} />
        <Input label="Maximum price" type="number" min={0} value={draft.maxPrice} onChange={e => setDraft({ ...draft, maxPrice: e.target.value })} />
        <Button variant="outline" onClick={() => { setFilters({ ...draft }); setPage(1); setSelected(null); }}>Apply price and purpose</Button>
      </div>
      <GeoSavedSearches filters={filters} onApply={next => { setDraft(next); setFilters(next); setPage(1); setSelected(null); }} />
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {loading ? (
        <p>Loading listings…</p>
      ) : !error && rows.length === 0 ? (
        <p>No matching listings.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {rows.map((row) => (
            <article
              key={row.id}
              className="space-y-2 rounded-xl border border-border bg-white p-4"
            >
              <h3 className="font-semibold">{row.title}</h3>
              <p className="text-sm text-text-muted">
                {row.geo_entity?.name} · {row.listing_type} ·{' '}
                {label(row.purpose)}
              </p>
              {row.is_verified && (
                <p className="text-xs text-emerald-700">Verified listing</p>
              )}
              <p className="text-sm">{row.description}</p>
              {row.price != null && (
                <p className="font-medium">
                  {row.currency || 'INR'} {row.price}
                </p>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelected(row);
                  setNotice('');
                }}
              >
                Enquire
              </Button>
            </article>
          ))}
        </div>
      )}
      {selected && (
        <InquiryForm
          key={selected.id}
          listing={selected}
          onDone={(submitted) => {
            setSelected(null);
            if (submitted) setNotice('Your enquiry was submitted.');
          }}
        />
      )}
      <div className="flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="text-sm">
          Page {page} of {Math.max(1, Math.ceil(total / 12))}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page * 12 >= total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </section>
  );
}

function LeadReview({
  lead,
  members,
  onChange,
}: {
  lead: Lead;
  members: Member[];
  onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function action(path: string, body: unknown) {
    setBusy(true);
    setError('');
    try {
      await apiPost('/geo/leads/' + lead.id + '/' + path, body);
      onChange();
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not update enquiry'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article id={'geo-lead-' + lead.id} className="space-y-2 rounded-lg border border-border p-3">
      <h4 className="font-semibold">
        {lead.name} · {lead.email}
      </h4>
      <p className="text-sm">
        {lead.phone} {lead.message}
      </p>
      <form
        className="grid gap-2 sm:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void action('qualify', {
            status: form.get('status'),
            score: Number(form.get('score')),
            notes: form.get('notes'),
          });
        }}
      >
        <label className="text-xs">
          Qualification
          <select
            name="status"
            className={selectClass}
            defaultValue={lead.qualification_status || 'follow_up'}
          >
            {['follow_up', 'qualified', 'unqualified'].map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        </label>
        <Input
          name="score"
          label="Score (0–100)"
          type="number"
          min={0}
          max={100}
          required
          defaultValue={lead.score || 0}
        />
        <Input
          name="notes"
          label="Review notes"
          maxLength={2000}
          defaultValue={lead.qualification_notes || ''}
        />
        <Button type="submit" size="sm" disabled={busy}>
          Save review
        </Button>
      </form>
      <label className="block text-xs">
        Assign to
        <select
          className={selectClass}
          value={lead.assigned_to || ''}
          disabled={busy}
          onChange={(e) => {
            if (e.target.value)
              void action('assign', { assignee_user_id: e.target.value });
          }}
        >
          <option value="">Select member</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.first_name} {m.last_name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </article>
  );
}

export function WorkspaceGeoListings() {
  const { user } = useAuthStore();
  const allowed = [
    'owner',
    'workspace_owner',
    'org_admin',
    'procurement_manager',
    'platform_admin',
    'super_admin',
  ];
  const canManage = Boolean(user && allowed.includes(user.role));
  const [rows, setRows] = useState<Listing[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [editing, setEditing] = useState<Listing | 'new' | null>(null);
  const [place, setPlace] = useState('');
  const [selected, setSelected] = useState<Pick<Listing, 'id' | 'title'> | null>(null);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((n) => n + 1), []);
  useEffect(() => {
    if (!canManage) return;
    const id = new URLSearchParams(window.location.search).get('listing');
    if (id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      setSelected({ id, title: 'selected listing' });
    }
  }, [canManage]);
  useEffect(() => {
    if (!leads.length) return;
    const id = new URLSearchParams(window.location.search).get('lead');
    if (id && leads.some((lead) => lead.id === id)) {
      document.getElementById('geo-lead-' + id)?.scrollIntoView({ block: 'center' });
    }
  }, [leads]);
  useEffect(() => {
    if (!canManage) return;
    let live = true;
    apiGet<{ listings: Listing[]; total: number }>('/geo/my/listings', {
      page,
      limit: 20,
    })
      .then((data) => {
        if (live) {
          setRows(data.listings);
          setTotal(data.total);
          setError('');
        }
      })
      .catch((e) => {
        if (live)
          setError(apiErrorMessage(e, 'Could not load workspace listings'));
      });
    return () => {
      live = false;
    };
  }, [canManage, page, revision]);
  useEffect(() => {
    if (!canManage || !selected) return;
    let live = true;
    setLeads([]);
    apiGet<Lead[]>('/geo/listings/' + selected.id + '/leads')
      .then((data) => {
        if (live) setLeads(data);
      })
      .catch((e) => {
        if (live) setError(apiErrorMessage(e, 'Could not load enquiries'));
      });
    return () => {
      live = false;
    };
  }, [canManage, selected, revision]);
  useEffect(() => {
    if (!canManage) return;
    let live = true;
    apiGet<Member[]>('/geo/my/members')
      .then((data) => {
        if (live) setMembers(data);
      })
      .catch(() => {
        if (live) setMembers([]);
      });
    return () => {
      live = false;
    };
  }, [canManage]);
  if (!canManage) return null;
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setNotice('');
    const form = new FormData(e.currentTarget);
    const price = String(form.get('price') || '').trim();
    const payload = {
      title: String(form.get('title') || '').trim(),
      description: form.get('description'),
      listing_type: form.get('listing_type'),
      purpose: form.get('purpose'),
      price: price ? Number(price) : null,
      currency: form.get('currency'),
      status: form.get('status'),
      listed_by_name: form.get('listed_by_name'),
      listed_by_email: form.get('listed_by_email'),
      listed_by_phone: form.get('listed_by_phone'),
    };
    if (editing === 'new' && !place) {
      setError('Choose a location.');
      return;
    }
    setBusy(true);
    try {
      if (editing === 'new')
        await apiPost('/geo/listings', { ...payload, geo_entity_id: place });
      else if (editing) await apiPut('/geo/listings/' + editing.id, payload);
      setEditing(null);
      setPlace('');
      setNotice('Listing saved.');
      reload();
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not save listing'));
    } finally {
      setBusy(false);
    }
  }
  async function remove(row: Listing) {
    if (!window.confirm('Remove this listing from public discovery?')) return;
    setBusy(true);
    setError('');
    try {
      await apiDelete('/geo/listings/' + row.id);
      if (selected?.id === row.id) setSelected(null);
      setNotice('Listing removed.');
      reload();
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not remove listing'));
    } finally {
      setBusy(false);
    }
  }
  const current = editing && editing !== 'new' ? editing : undefined;
  return (
    <section className="space-y-4 rounded-xl border border-border bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Workspace location listings</h2>
          <p className="text-sm text-text-muted">
            Manage published locations and incoming enquiries.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing('new');
            setPlace('');
            setError('');
          }}
        >
          New listing
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm text-emerald-700">
          {notice}
        </p>
      )}
      {editing && (
        <form
          key={current?.id || 'new'}
          onSubmit={save}
          className="space-y-3 rounded-lg border border-border p-4"
        >
          <Input
            name="title"
            label="Listing title"
            required
            maxLength={200}
            defaultValue={current?.title}
          />
          {editing === 'new' && (
            <div>
              <p className="mb-2 text-xs font-semibold">
                Choose the most specific location
              </p>
              <PlaceLevel onSelect={setPlace} />
            </div>
          )}
          <label className="block text-sm">
            Description
            <textarea
              name="description"
              className={selectClass}
              maxLength={5000}
              defaultValue={current?.description}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs">
              Type
              <select
                name="listing_type"
                className={selectClass}
                defaultValue={current?.listing_type || 'land'}
              >
                {types.map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Purpose
              <select
                name="purpose"
                className={selectClass}
                defaultValue={current?.purpose || 'sale'}
              >
                {purposes.map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs">
              Status
              <select
                name="status"
                className={selectClass}
                defaultValue={current?.status || 'draft'}
              >
                {['draft', 'active', 'paused', 'archived'].map((t) => (
                  <option key={t} value={t}>
                    {label(t)}
                  </option>
                ))}
              </select>
            </label>
            <Input
              name="price"
              label="Price"
              type="number"
              min={0}
              step="0.01"
              defaultValue={current?.price ?? ''}
            />
            <Input
              name="currency"
              label="Currency"
              maxLength={3}
              defaultValue={current?.currency || 'INR'}
            />
          </div>
          <p className="text-xs text-text-muted">
            Contact details entered here are displayed with the public listing.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              name="listed_by_name"
              label="Contact name"
              maxLength={50}
              defaultValue={current?.listed_by_name}
            />
            <Input
              name="listed_by_email"
              label="Contact email"
              type="email"
              maxLength={255}
              defaultValue={current?.listed_by_email}
            />
            <Input
              name="listed_by_phone"
              label="Contact phone"
              type="tel"
              maxLength={30}
              defaultValue={current?.listed_by_phone}
            />
          </div>
          <div className="flex gap-2">
            <Button type="submit" isLoading={busy}>
              Save listing
            </Button>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      <div className="space-y-2">
        {rows
          .filter((r) => r.status !== 'deleted')
          .map((row) => (
            <article
              key={row.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
            >
              <div>
                <h3 className="font-semibold">{row.title}</h3>
                <p className="text-xs text-text-muted">
                  {row.geo_entity?.name} · {row.status} · {row.lead_count || 0}{' '}
                  enquiries
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditing(row);
                    setError('');
                  }}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelected(row);
                    setError('');
                  }}
                >
                  Enquiries
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void remove(row)}
                >
                  Remove
                </Button>
              </div>
            </article>
          ))}
      </div>
      <div className="flex items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span className="text-sm">
          Page {page} of {Math.max(1, Math.ceil(total / 20))}
        </span>
        <Button
          size="sm"
          variant="outline"
          disabled={page * 20 >= total}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
      {selected && (
        <section className="space-y-3">
          <h3 className="font-semibold">Enquiries for {selected.title}</h3>
          {!leads.length && (
            <p className="text-sm text-text-muted">No enquiries loaded.</p>
          )}
          {leads.map((lead) => (
            <LeadReview
              key={lead.id + ':' + revision}
              lead={lead}
              members={members}
              onChange={reload}
            />
          ))}
        </section>
      )}
    </section>
  );
}
