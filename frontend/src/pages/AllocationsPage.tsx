import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, RefreshCw, Home, ClipboardCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

type Room = {
  id: number; hostel_id: number; hostel_name: string; hostel_code: string;
  room_number: string; floor: string | null; capacity: number; price: number; occupied: number;
  available_beds: number; status: 'available' | 'maintenance';
};
type Application = {
  id: number; student_id: number; admission_number: string; student_name: string;
  preferred_hostel_id: number | null; preferred_hostel: string | null; status: string;
};
type Allocation = {
  id: number; student_id: number; room_id: number; student_name: string;
  admission_number: string; room_number: string; hostel_name: string;
  allocated_at: string; room_price: number; end_date: string | null; status: 'active' | 'completed' | 'cancelled';
};

function money(value: number) { return 'KES ' + Number(value || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function dateLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export default function AllocationsPage() {
  const { user } = useAuth();
  const isStudent = user?.role === 'student';
  const [rooms, setRooms] = useState<Room[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [selectedApplication, setSelectedApplication] = useState('');
  const [selectedRoom, setSelectedRoom] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const requestKeys = useRef<Record<number, string>>({});

  async function load() {
    setLoading(true);
    setError('');
    try {
      const requests = [
        api.get('/allocations'),
        api.get('/rooms', { params: isStudent ? { available_only: true } : {} }),
        api.get('/applications', { params: { status: 'approved' } })
      ];
      const [allocationResponse, roomResponse, applicationResponse] = await Promise.all(requests);
      setAllocations(allocationResponse.data as Allocation[]);
      setRooms(roomResponse.data as Room[]);
      setApplications(applicationResponse.data as Application[]);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to load allocation information.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [isStudent]);

  const activeAllocation = allocations.find(allocation => allocation.status === 'active');
  const approvedApplications = applications.filter(application => application.status === 'approved');

  async function book(room: Room) {
    setSaving(true);
    setError('');
    setNotice('');
    const key = requestKeys.current[room.id] || (requestKeys.current[room.id] = crypto.randomUUID());
    try {
      await api.post('/allocations/book', { room_id: room.id }, { headers: { 'Idempotency-Key': key } });
      delete requestKeys.current[room.id];
      setNotice('Room ' + room.room_number + ' has been allocated to you.');
      await load();
    } catch (err: any) {
      // Keep the key on network failures: the server may have committed before the response was lost.
      // A server response is final for this key, so a later attempt gets a fresh key.
      if (err.response) delete requestKeys.current[room.id];
      setError(err.response?.data?.message || 'The booking response was not received. Retry the same room to safely check the original result.');
    } finally {
      setSaving(false);
    }
  }

  async function assign(event: FormEvent) {
    event.preventDefault();
    const application = approvedApplications.find(item => String(item.id) === selectedApplication);
    if (!application || !selectedRoom) {
      setError('Select an approved application and an available room.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.post('/allocations', {
        student_id: application.student_id,
        application_id: application.id,
        room_id: Number(selectedRoom)
      });
      setSelectedApplication('');
      setSelectedRoom('');
      setNotice('The approved application has been allocated a room.');
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to complete this allocation.');
    } finally {
      setSaving(false);
    }
  }

  async function end(allocation: Allocation) {
    if (!window.confirm('End the active allocation for ' + allocation.student_name + ' in room ' + allocation.room_number + '?')) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api.patch('/allocations/' + allocation.id + '/end');
      setNotice('The allocation has been completed.');
      await load();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Unable to end this allocation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link>
          <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-blue-600">{isStudent ? 'Student accommodation' : 'Accommodation administration'}</p>
          <h1 className="mt-2 text-3xl font-bold">{isStudent ? 'My room allocation' : 'Room allocations'}</h1>
          <p className="mt-2 text-slate-500">{isStudent ? 'Book an available room after your hostel application has been approved.' : 'Allocate approved applications and manage current room occupancy.'}</p>
        </div>
        <button onClick={() => void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16} />Refresh</button>
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      {isStudent ? (
        <>
          {activeAllocation ? (
            <section className="mt-6 rounded-2xl border border-emerald-200 bg-white p-6">
              <div className="flex items-center gap-2 text-emerald-700"><Home size={20} /><span className="text-sm font-semibold">Your active room</span></div>
              <h2 className="mt-3 text-2xl font-bold">{activeAllocation.hostel_name} · Room {activeAllocation.room_number}</h2>
              <p className="mt-2 text-sm text-slate-500">Allocated {dateLabel(activeAllocation.allocated_at)}.</p><p className="mt-2 text-sm font-semibold text-slate-700">Room price per bed: {money(activeAllocation.room_price)}</p>
            </section>
          ) : (
            <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2"><ClipboardCheck size={19} className="text-blue-700" /><h2 className="text-lg font-bold">Booking eligibility</h2></div>
              {approvedApplications.length > 0 ? (
                <p className="mt-2 text-sm text-slate-600">You have an approved hostel application. You may select one of the available rooms below.</p>
              ) : (
                <p className="mt-2 text-sm text-slate-600">An approved hostel application is required before booking. <Link to="/applications" className="font-semibold text-blue-700 underline">View your applications</Link>.</p>
              )}
            </section>
          )}
          <section className="mt-7">
            <h2 className="text-xl font-bold">Available rooms</h2>
            {loading ? <p className="mt-5 text-slate-500">Loading available rooms…</p> : rooms.length === 0 ? (
              <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">There are no rooms with available beds at the moment.</p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {rooms.map(room => (
                  <article key={room.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-start justify-between"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><BedDouble size={20} /></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{room.available_beds} bed(s) available</span></div>
                    <h3 className="mt-4 text-lg font-bold">{room.hostel_name} · {room.room_number}</h3>
                    <p className="mt-1 text-sm text-slate-500">{room.hostel_code}{room.floor ? ' · Floor ' + room.floor : ''}</p>
                    <p className="mt-3 text-sm text-slate-600">Capacity: {room.capacity} beds · Occupied: {room.occupied}</p><p className="mt-2 text-sm font-bold text-blue-700">{money(room.price)} per student / bed</p>
                    <button disabled={saving || !approvedApplications.length || Boolean(activeAllocation)} onClick={() => void book(room)} className="mt-5 w-full rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{activeAllocation ? 'Already allocated' : !approvedApplications.length ? 'Approval required' : saving ? 'Booking…' : 'Book this room'}</button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="mt-7 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Total allocations</p><p className="mt-1 text-2xl font-bold">{allocations.length}</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Active allocations</p><p className="mt-1 text-2xl font-bold">{allocations.filter(item => item.status === 'active').length}</p></div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Approved applications</p><p className="mt-1 text-2xl font-bold">{approvedApplications.length}</p></div>
          </section>
          <form onSubmit={assign} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-bold">Allocate an approved application</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium">Approved application
                <select required value={selectedApplication} onChange={e => setSelectedApplication(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <option value="">Select an application</option>
                  {approvedApplications.map(application => <option key={application.id} value={application.id}>#{application.id} · {application.student_name} · {application.admission_number}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium">Available room
                <select required value={selectedRoom} onChange={e => setSelectedRoom(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3">
                  <option value="">Select a room</option>
                  {rooms.filter(room => room.status === 'available' && room.available_beds > 0).map(room => <option key={room.id} value={room.id}>{room.hostel_name} · {room.room_number} · {room.available_beds} bed(s) · {money(room.price)}</option>)}
                </select>
              </label>
            </div>
            <button disabled={saving || !approvedApplications.length || !rooms.some(room => room.status === 'available' && room.available_beds > 0)} className="mt-5 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving ? 'Allocating…' : 'Allocate room'}</button>
          </form>
        </>
      )}

      <section className="mt-8">
        <h2 className="text-xl font-bold">{isStudent ? 'Allocation history' : 'Allocation records'}</h2>
        {loading ? <p className="mt-4 text-slate-500">Loading allocation records…</p> : allocations.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-sm text-slate-500">No room allocations have been recorded.</p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-100 text-slate-600"><tr>{!isStudent && <th className="p-4">Student</th>}<th className="p-4">Hostel</th><th className="p-4">Room</th><th className="p-4">Price / bed</th><th className="p-4">Allocated</th><th className="p-4">Status</th>{!isStudent && <th className="p-4">Action</th>}</tr></thead>
              <tbody>{allocations.map(allocation => (
                <tr key={allocation.id} className="border-t border-slate-100">
                  {!isStudent && <td className="p-4"><div className="font-semibold">{allocation.student_name}</div><div className="text-xs text-slate-500">{allocation.admission_number}</div></td>}
                  <td className="p-4">{allocation.hostel_name}</td><td className="p-4">{allocation.room_number}</td><td className="p-4 font-semibold">{money(allocation.room_price)}</td>
                  <td className="p-4">{dateLabel(allocation.allocated_at)}</td>
                  <td className="p-4"><span className={'rounded-full px-3 py-1 text-xs font-semibold capitalize ' + (allocation.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600')}>{allocation.status}</span></td>
                  {!isStudent && <td className="p-4">{allocation.status === 'active' && <button disabled={saving} onClick={() => void end(allocation)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">End allocation</button>}</td>}
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
