import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, Plus, RefreshCw, Pencil, Power, Trash2, Users } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

type Hostel = { id:number; name:string; code:string; is_active:number };
type Room = {
  id:number; hostel_id:number; hostel_name:string; hostel_code:string;
  room_number:string; floor:string|null; capacity:number; price:number;
  occupied:number; available_beds:number; status:'available'|'maintenance';
};
type FormState = { hostel_id:string; room_number:string; floor:string; capacity:string; price:string };
const blank:FormState = { hostel_id:'', room_number:'', floor:'', capacity:'1', price:'' };
const MAX_PRICE = 9999999999.99;
const money = (value:number) => 'KES ' + Number(value || 0).toLocaleString('en-KE',{minimumFractionDigits:2,maximumFractionDigits:2});

export default function RoomsPage() {
  const { user } = useAuth();
  const canManage = user?.role === 'admin' || user?.role === 'superadmin';
  const [rooms,setRooms] = useState<Room[]>([]);
  const [hostels,setHostels] = useState<Hostel[]>([]);
  const [form,setForm] = useState<FormState>(blank);
  const [editing,setEditing] = useState<number|null>(null);
  const [showForm,setShowForm] = useState(false);
  const [filterHostel,setFilterHostel] = useState('');
  const [filterStatus,setFilterStatus] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [roomResponse,hostelResponse] = await Promise.all([
        api.get('/rooms',{params:{
          ...(filterHostel?{hostel_id:filterHostel}:{}),
          ...(filterStatus?{status:filterStatus}:{}),
          ...(!canManage?{available_only:true}:{})
        }}),
        api.get('/hostels')
      ]);
      setRooms(roomResponse.data as Room[]);
      setHostels(hostelResponse.data as Hostel[]);
    } catch (err:any) {
      setError(err.response?.data?.message || 'Unable to load rooms.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(()=>{ void load(); },[filterHostel,filterStatus,canManage]);

  const totals = useMemo(()=>rooms.reduce((sum,room)=>({
    capacity:sum.capacity+room.capacity,
    occupied:sum.occupied+room.occupied,
    available:sum.available+room.available_beds
  }),{capacity:0,occupied:0,available:0}),[rooms]);

  function create() {
    setEditing(null);
    setForm({...blank,hostel_id:hostels.find(h=>h.is_active)?.id.toString()||''});
    setShowForm(true);
    setError('');
    setNotice('');
  }

  function edit(room:Room) {
    setEditing(room.id);
    setForm({
      hostel_id:String(room.hostel_id), room_number:room.room_number,
      floor:room.floor||'', capacity:String(room.capacity), price:String(room.price)
    });
    setShowForm(true);
    setError('');
    setNotice('');
  }

  async function submit(event:FormEvent) {
    event.preventDefault();
    const priceText=form.price.trim();
    if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(priceText) ||
        !Number.isFinite(Number(priceText)) || Number(priceText)<0.01 || Number(priceText)>MAX_PRICE) {
      setError('Enter a room price greater than KES 0.00, with no more than two decimal places.');
      return;
    }
    const capacity=Number(form.capacity);
    if (!Number.isInteger(capacity)||capacity<1||capacity>255) {
      setError('Bed capacity must be a whole number between 1 and 255.');
      return;
    }
    if (!form.hostel_id||!form.room_number.trim()) {
      setError('Select a hostel and enter the room number.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload={
        hostel_id:Number(form.hostel_id),
        room_number:form.room_number.trim(),
        floor:form.floor.trim(),
        capacity,
        price:Number(priceText)
      };
      if(editing) await api.put('/rooms/'+editing,payload);
      else await api.post('/rooms',payload);
      setShowForm(false);
      setNotice(editing?'Room and price updated.':'Room added with its bed price.');
      await load();
    } catch(err:any) {
      setError(err.response?.data?.message||'Unable to save room.');
    } finally {
      setSaving(false);
    }
  }

  async function toggle(room:Room) {
    setError('');setNotice('');
    const next=room.status==='available'?'maintenance':'available';
    try {
      await api.patch('/rooms/'+room.id+'/status',{status:next});
      setNotice('Room status updated.');
      await load();
    } catch(err:any) {
      setError(err.response?.data?.message||'Unable to update room status.');
    }
  }

  async function remove(room:Room) {
    if(!window.confirm('Delete room '+room.room_number+'? Rooms with allocation history cannot be deleted.'))return;
    setError('');
    try {
      await api.delete('/rooms/'+room.id);
      setNotice('Room deleted.');
      await load();
    } catch(err:any) {
      setError(err.response?.data?.message||'Unable to delete room.');
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link>
          <p className="mt-5 text-sm font-semibold uppercase tracking-wider text-blue-600">Accommodation inventory</p>
          <h1 className="mt-2 text-3xl font-bold">Rooms and beds</h1>
          <p className="mt-2 text-slate-500">Each room has a bed capacity and its own price per student.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={()=>void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16}/>Refresh</button>
          {canManage&&<button onClick={create} disabled={!hostels.some(h=>h.is_active)} className="flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"><Plus size={17}/>Add room</button>}
        </div>
      </div>

      {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice&&<p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}

      <section className="mt-7 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Total beds in view</p><p className="mt-1 text-2xl font-bold">{totals.capacity}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Occupied beds</p><p className="mt-1 text-2xl font-bold">{totals.occupied}</p></div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm text-slate-500">Available beds</p><p className="mt-1 text-2xl font-bold text-emerald-700">{totals.available}</p></div>
      </section>

      <section className="mt-5 flex flex-wrap gap-3">
        <select value={filterHostel} onChange={e=>setFilterHostel(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
          <option value="">All hostels</option>{hostels.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}
        </select>
        {canManage&&<select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">
          <option value="">All room statuses</option><option value="available">Available</option><option value="maintenance">Maintenance</option>
        </select>}
      </section>

      {showForm&&canManage&&<form onSubmit={submit} className="mt-5 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between"><h2 className="text-lg font-bold">{editing?'Edit room':'Add room'}</h2><button type="button" onClick={()=>setShowForm(false)} className="text-sm text-slate-500">Cancel</button></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm font-medium">Hostel
            <select required disabled={Boolean(editing)} value={form.hostel_id} onChange={e=>setForm({...form,hostel_id:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3">
              <option value="">Select hostel</option>{hostels.filter(h=>h.is_active||String(h.id)===form.hostel_id).map(h=><option key={h.id} value={h.id}>{h.name}{h.is_active?'':' (inactive)'}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Room number
            <input required maxLength={30} value={form.room_number} onChange={e=>setForm({...form,room_number:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" placeholder="e.g. A-101"/>
          </label>
          <label className="text-sm font-medium">Floor
            <input maxLength={20} value={form.floor} onChange={e=>setForm({...form,floor:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" placeholder="e.g. 1"/>
          </label>
          <label className="text-sm font-medium">Bed capacity
            <input required min="1" max="255" step="1" type="number" value={form.capacity} onChange={e=>setForm({...form,capacity:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3"/>
            <span className="mt-1 block text-xs text-slate-500">Number of students this room can accommodate.</span>
          </label>
          <label className="text-sm font-medium">Price per bed / student (KES)
            <input required min="0.01" max="9999999999.99" step="0.01" inputMode="decimal" type="number" value={form.price} onChange={e=>setForm({...form,price:e.target.value})} className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3" placeholder="e.g. 8500.00"/>
            <span className="mt-1 block text-xs text-slate-500">This room's rate for each student allocated to one bed.</span>
          </label>
        </div>
        <button disabled={saving} className="mt-5 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving?'Saving…':editing?'Save changes':'Create room'}</button>
      </form>}

      {loading?<p className="mt-8 text-slate-500">Loading rooms…</p>:rooms.length===0?
        <div className="mt-7 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <BedDouble size={36} className="mx-auto text-slate-300"/><h2 className="mt-4 font-semibold">No rooms found</h2>
          <p className="mt-2 text-sm text-slate-500">{canManage?'Create rooms under an active hostel and set their bed prices.':'There are no priced rooms with available beds at the moment.'}</p>
        </div>:
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-100 text-slate-600"><tr><th className="p-4">Room</th><th className="p-4">Hostel</th><th className="p-4">Beds</th><th className="p-4">Price / bed</th><th className="p-4">Occupied</th><th className="p-4">Available</th><th className="p-4">Status</th>{canManage&&<th className="p-4">Actions</th>}</tr></thead>
            <tbody>{rooms.map(room=><tr key={room.id} className="border-t border-slate-100">
              <td className="p-4"><div className="font-semibold">{room.room_number}</div><div className="text-xs text-slate-500">{room.floor?'Floor '+room.floor:'Floor not specified'}</div></td>
              <td className="p-4">{room.hostel_name}<div className="text-xs text-slate-500">{room.hostel_code}</div></td>
              <td className="p-4">{room.capacity}</td>
              <td className="p-4 font-semibold">{Number(room.price)>0?money(room.price):<span className="text-amber-700">Not priced</span>}</td>
              <td className="p-4"><span className="inline-flex items-center gap-1"><Users size={14} className="text-slate-400"/>{room.occupied}</span></td>
              <td className="p-4 font-semibold text-emerald-700">{room.available_beds}</td>
              <td className="p-4"><span className={'rounded-full px-3 py-1 text-xs font-semibold '+(room.status==='available'?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-700')}>{room.status}</span></td>
              {canManage&&<td className="p-4"><div className="flex gap-3">
                <button title="Edit room and price" onClick={()=>edit(room)} className="text-blue-700"><Pencil size={16}/></button>
                <button title={room.status==='available'?'Mark maintenance':'Mark available'} onClick={()=>void toggle(room)} className="text-slate-600"><Power size={16}/></button>
                <button title="Delete room" onClick={()=>void remove(room)} className="text-red-600"><Trash2 size={16}/></button>
              </div></td>}
            </tr>)}</tbody>
          </table>
        </div>}
    </main>
  );
}
