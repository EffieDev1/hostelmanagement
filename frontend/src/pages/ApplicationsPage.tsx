import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

type Hostel = { id: number; name: string; code: string; gender_policy: 'male' | 'female' | 'mixed'; is_active: number };
type Application = {
  id: number; student_id: number; preferred_hostel_id: number | null; preferred_hostel: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'allocated'; notes: string | null;
  review_notes: string | null; reviewed_at: string | null; reviewer_name: string | null; created_at: string;
  student_name?: string; student_email?: string; student_phone?: string | null; admission_number?: string;
  course?: string | null; study_year?: number | null; gender?: 'male' | 'female' | 'unspecified';
};
const statuses = ['all', 'pending', 'approved', 'rejected', 'withdrawn', 'allocated'] as const;
function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function ApplicationsPage() {
  const { user } = useAuth();
  const isStudent = user?.role === 'student';
  const [applications, setApplications] = useState<Application[]>([]);
  const [hostels, setHostels] = useState<Hostel[]>([]);
  const [studentGender, setStudentGender] = useState<'male' | 'female' | 'unspecified'>('unspecified');
  const [preferredHostel, setPreferredHostel] = useState('');
  const [notes, setNotes] = useState('');
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [filter, setFilter] = useState<(typeof statuses)[number]>('all');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const eligibleHostels = useMemo(() => hostels.filter(hostel =>
    hostel.is_active && (hostel.gender_policy === 'mixed' || hostel.gender_policy === studentGender)
  ), [hostels, studentGender]);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const params = filter === 'all' ? {} : { status: filter };
      const requests = [api.get('/applications', { params })];
      if (isStudent) requests.push(api.get('/hostels'), api.get('/students/me'));
      const responses = await Promise.all(requests);
      setApplications(responses[0].data as Application[]);
      if (isStudent) {
        setHostels(responses[1].data as Hostel[]);
        setStudentGender(responses[2].data.gender as 'male' | 'female' | 'unspecified');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to load applications.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, [filter, isStudent]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true); setError(''); setNotice('');
    try {
      await api.post('/applications', { preferred_hostel_id: preferredHostel ? Number(preferredHostel) : null, notes: notes.trim() || null });
      setPreferredHostel(''); setNotes('');
      setNotice('Your hostel application has been submitted.');
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to submit your application.');
    } finally {
      setSaving(false);
    }
  }

  async function review(application: Application, status: 'approved' | 'rejected') {
    setSaving(true); setError(''); setNotice('');
    try {
      await api.patch('/applications/' + application.id + '/review', { status, review_notes: reviewNotes[application.id]?.trim() || null });
      setNotice('Application #' + application.id + ' has been ' + status + '.');
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to review application.');
    } finally {
      setSaving(false);
    }
  }

  async function withdraw(application: Application) {
    setSaving(true); setError(''); setNotice('');
    try {
      await api.patch('/applications/' + application.id + '/withdraw');
      setNotice('Your pending application has been withdrawn.');
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to withdraw application.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link>
          <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-blue-600">{isStudent ? 'Student self-service' : 'Accommodation administration'}</p>
          <h1 className="mt-2 text-3xl font-bold">Hostel applications</h1>
          <p className="mt-2 text-slate-500">{isStudent ? 'Submit one application and follow its review status.' : 'Review student requests and record a decision.'}</p>
        </div>
        <button onClick={() => void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16} />Refresh</button>
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      {isStudent && (
        <form onSubmit={submit} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold">New hostel application</h2>
          <p className="mt-1 text-sm text-slate-500">Only one pending application is allowed at a time. You can withdraw it while it is still pending.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium">Preferred hostel
              <select value={preferredHostel} onChange={e => setPreferredHostel(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3">
                <option value="">No preference</option>
                {eligibleHostels.map(hostel => <option key={hostel.id} value={hostel.id}>{hostel.name} · {hostel.gender_policy} accommodation</option>)}
              </select>
            </label>
            <label className="text-sm font-medium md:col-span-2">Additional information
              <textarea rows={3} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder="Share any relevant details for the accommodation office (optional)." />
            </label>
          </div>
          {eligibleHostels.length === 0 && <p className="mt-3 text-xs text-amber-700">No active hostels match your current profile. You can still submit an application without a preference.</p>}
          <button disabled={saving} className="mt-5 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Submitting…' : 'Submit application'}</button>
        </form>
      )}

      <section className="mt-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-bold">{isStudent ? 'My applications' : 'Applications received'}</h2><p className="mt-1 text-sm text-slate-500">{applications.length} record(s) in this view</p></div>
          <select value={filter} onChange={e => setFilter(e.target.value as (typeof statuses)[number])} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
            {statuses.map(status => <option key={status} value={status}>{status === 'all' ? 'All statuses' : status[0].toUpperCase() + status.slice(1)}</option>)}
          </select>
        </div>
        {loading ? <p className="mt-6 text-slate-500">Loading applications…</p> : applications.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <ClipboardList className="mx-auto text-slate-300" size={36} />
            <h3 className="mt-4 font-semibold">No applications found</h3>
            <p className="mt-2 text-sm text-slate-500">{isStudent ? 'Your submitted applications will appear here.' : 'Student applications will appear here when they are submitted.'}</p>
          </div>
        ) : (
          <div className="mt-5 grid gap-4">
            {applications.map(application => (
              <article key={application.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Application #{application.id}</p>
                    {!isStudent && <h3 className="mt-1 text-lg font-bold">{application.student_name}</h3>}
                    {!isStudent && <p className="mt-1 text-sm text-slate-500">{application.admission_number} · {application.student_email}</p>}
                    <p className="mt-2 text-sm text-slate-600">Preferred hostel: <span className="font-semibold">{application.preferred_hostel || 'No preference'}</span></p>
                  </div>
                  <span className={'rounded-full px-3 py-1 text-xs font-semibold capitalize ' + (application.status === 'approved' || application.status === 'allocated' ? 'bg-emerald-50 text-emerald-700' : application.status === 'rejected' ? 'bg-red-50 text-red-700' : application.status === 'pending' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600')}>{application.status}</span>
                </div>
                {!isStudent && <p className="mt-3 text-sm text-slate-600">Course: {application.course || '—'} · Year: {application.study_year || '—'} · Gender: {application.gender}</p>}
                {application.notes && <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><span className="font-semibold">Student notes:</span> {application.notes}</div>}
                <p className="mt-3 text-xs text-slate-400">Submitted {dateLabel(application.created_at)}</p>
                {application.reviewed_at && <p className="mt-1 text-xs text-slate-400">Reviewed {dateLabel(application.reviewed_at)}{application.reviewer_name ? ' by ' + application.reviewer_name : ''}</p>}
                {application.review_notes && <div className="mt-3 rounded-xl bg-blue-50 p-3 text-sm text-blue-900"><span className="font-semibold">Office feedback:</span> {application.review_notes}</div>}
                {!isStudent && application.status === 'pending' && (
                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <label className="block text-sm font-medium">Review note (optional)
                      <textarea rows={2} value={reviewNotes[application.id] || ''} onChange={e => setReviewNotes({ ...reviewNotes, [application.id]: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder="Add a short reason or instruction for the student." />
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button disabled={saving} onClick={() => void review(application, 'approved')} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">Approve</button>
                      <button disabled={saving} onClick={() => void review(application, 'rejected')} className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 disabled:opacity-60">Reject</button>
                    </div>
                  </div>
                )}
                {isStudent && application.status === 'pending' && <button disabled={saving} onClick={() => void withdraw(application)} className="mt-4 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60">Withdraw application</button>}
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
