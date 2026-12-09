import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';

type Profile = {
  student_id: number;
  admission_number: string;
  course: string | null;
  study_year: number | null;
  gender: 'male' | 'female' | 'unspecified';
  full_name: string;
  email: string;
  phone: string | null;
};
type FormState = { fullName: string; phone: string; course: string; studyYear: string; gender: Profile['gender'] };

export default function StudentProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState<FormState>({ fullName: '', phone: '', course: '', studyYear: '', gender: 'unspecified' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/students/me');
      const data = response.data as Profile;
      setProfile(data);
      setForm({ fullName: data.full_name, phone: data.phone || '', course: data.course || '', studyYear: data.study_year ? String(data.study_year) : '', gender: data.gender });
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to load your student profile.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.patch('/students/me', {
        fullName: form.fullName,
        phone: form.phone || null,
        course: form.course || null,
        studyYear: form.studyYear ? Number(form.studyYear) : null,
        gender: form.gender
      });
      setProfile(response.data as Profile);
      setNotice('Your student profile has been updated.');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link>
      <div className="mt-5 max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600">Student account</p>
        <h1 className="mt-2 text-3xl font-bold">My profile</h1>
        <p className="mt-2 text-slate-500">Keep your personal and course information accurate for hostel applications.</p>
      </div>
      {error && <p role="alert" className="mt-6 max-w-3xl rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="mt-6 max-w-3xl rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
      {loading ? <p className="mt-8 text-slate-500">Loading profile…</p> : profile && (
        <form onSubmit={submit} className="mt-6 max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-medium">Full name
              <input required maxLength={160} value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" />
            </label>
            <label className="text-sm font-medium">Admission number
              <input disabled value={profile.admission_number} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-500" />
            </label>
            <label className="text-sm font-medium">Email address
              <input disabled value={profile.email} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-500" />
            </label>
            <label className="text-sm font-medium">Phone number
              <input maxLength={30} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder="Optional" />
            </label>
            <label className="text-sm font-medium">Course
              <input maxLength={120} value={form.course} onChange={e => setForm({ ...form, course: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder="Your course or programme" />
            </label>
            <label className="text-sm font-medium">Study year
              <select value={form.studyYear} onChange={e => setForm({ ...form, studyYear: e.target.value })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3">
                <option value="">Not specified</option>
                {Array.from({ length: 12 }, (_, index) => index + 1).map(year => <option key={year} value={year}>Year {year}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium md:col-span-2">Gender information for accommodation policy
              <select value={form.gender} onChange={e => setForm({ ...form, gender: e.target.value as FormState['gender'] })} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3">
                <option value="unspecified">Prefer not to specify</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
              </select>
            </label>
          </div>
          <p className="mt-4 text-xs text-slate-500">Your admission number and email are read-only here. Contact the university office if either needs correction.</p>
          <button disabled={saving} className="mt-6 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save profile'}</button>
        </form>
      )}
    </main>
  );
}
