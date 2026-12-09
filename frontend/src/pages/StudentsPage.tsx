import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Users } from 'lucide-react';
import { api } from '../services/api';

type Student = {
  student_id: number; admission_number: string; course: string | null; study_year: number | null;
  gender: 'male' | 'female' | 'unspecified'; full_name: string; email: string;
  phone: string | null; is_active: number;
};

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/students');
      setStudents(response.data as Student[]);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to load student records.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void load(); }, []);

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link>
          <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-blue-600">Student administration</p>
          <h1 className="mt-2 text-3xl font-bold">Students</h1>
          <p className="mt-2 text-slate-500">View registered student accounts and their academic details.</p>
        </div>
        <button onClick={() => void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16} />Refresh</button>
      </div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="mt-8 text-slate-500">Loading students…</p> : students.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Users className="mx-auto text-slate-300" size={36} />
          <h2 className="mt-4 font-semibold">No student accounts found</h2>
          <p className="mt-2 text-sm text-slate-500">Student accounts appear here after registration.</p>
        </div>
      ) : (
        <div className="mt-7 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-slate-100 text-slate-600"><tr><th className="p-4">Student</th><th className="p-4">Admission number</th><th className="p-4">Course</th><th className="p-4">Study year</th><th className="p-4">Gender</th><th className="p-4">Contact</th><th className="p-4">Account</th></tr></thead>
            <tbody>{students.map(student => (
              <tr key={student.student_id} className="border-t border-slate-100">
                <td className="p-4"><div className="font-semibold">{student.full_name}</div><div className="text-xs text-slate-500">{student.email}</div></td>
                <td className="p-4">{student.admission_number}</td><td className="p-4">{student.course || '—'}</td>
                <td className="p-4">{student.study_year ? 'Year ' + student.study_year : '—'}</td>
                <td className="p-4 capitalize">{student.gender === 'unspecified' ? 'Not specified' : student.gender}</td>
                <td className="p-4">{student.phone || '—'}</td>
                <td className="p-4"><span className={'rounded-full px-3 py-1 text-xs font-semibold ' + (student.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>{student.is_active ? 'Active' : 'Disabled'}</span></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </main>
  );
}
