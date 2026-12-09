import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, BedDouble, Building2, ClipboardList, CreditCard, RefreshCw, Users } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

type Trend = { month:string; payments:number; verifiedAmount:number; pendingAmount:number };
type Hostel = { id:number; name:string; code:string; roomCount:number; totalBeds:number; occupiedBeds:number; availableBeds:number; averageBedPrice:number; fullCapacityValue:number; allocatedBedValue:number; occupancyRate:number };
type AdminSummary = {
 role:'admin'; students:number; hostels:number; rooms:number; totalBeds:number; occupiedBeds:number; availableBeds:number;
 occupancyRate:number; activeAllocations:number;
 applications:{total:number;pending:number;approved:number;rejected:number};
 payments:{total:number;pending:number;verified:number;rejected:number;verifiedAmount:number;pendingAmount:number};
 recentPayments:Array<{id:number;amount:number|string;status:string;source:string;created_at:string;student_name:string;admission_number:string}>;
 paymentTrend:Trend[]; occupancyByHostel:Hostel[];
};
type StudentSummary = {
 role:'student'; applications:{total:number;pending:number;approved:number;rejected:number};
 allocations:{total:number;active:number};
 payments:{total:number;pending:number;verified:number;rejected:number;verifiedAmount:number;pendingAmount:number};
 activeAllocation:{id:number;allocated_at:string;status:string;room_number:string;hostel_name:string;room_price:number}|null;
};
type Summary = AdminSummary|StudentSummary;

const money=(value:number)=>Number(value||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const dateLabel=(value:string)=>{const d=new Date(value);return Number.isNaN(d.getTime())?value:d.toLocaleDateString();};

function Metric({label,value,description,icon:Icon}:{label:string;value:string|number;description:string;icon:typeof Users}){
 return <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold text-slate-900">{value}</p></div><span className="rounded-xl bg-blue-50 p-3 text-blue-700"><Icon size={21}/></span></div><p className="mt-2 text-xs text-slate-500">{description}</p></article>;
}

export default function DashboardPage(){
 const {user}=useAuth();const isStudent=user?.role==='student';
 const [summary,setSummary]=useState<Summary|null>(null);const [loading,setLoading]=useState(true);const [error,setError]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{const response=await api.get('/dashboard/summary');setSummary(response.data as Summary);}
  catch(err:any){setError(err.response?.data?.message||'Unable to load dashboard information.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 return <main className="min-h-screen bg-slate-50 p-6 md:p-10">
  <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-wider text-blue-600">University accommodation</p><h1 className="mt-2 text-3xl font-bold">Welcome, {user?.fullName}</h1><p className="mt-2 text-slate-500">Live overview of {isStudent?'your accommodation and payments':'hostel operations'}.</p></div><button onClick={()=>void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16}/>Refresh</button></div>
  {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {loading?<div className="mt-8 rounded-2xl border border-slate-200 bg-white p-8 text-slate-500">Loading live dashboard data…</div>:!summary?<p className="mt-8 rounded-2xl bg-white p-8 text-slate-500">No dashboard information is available.</p>:summary.role==='student'?<>
   <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <Metric label="Applications" value={summary.applications.total} description={summary.applications.pending+' pending review'} icon={ClipboardList}/>
    <Metric label="Active allocations" value={summary.allocations.active} description={summary.allocations.total+' total allocation records'} icon={BedDouble}/>
    <Metric label="Verified payments" value={summary.payments.verified} description={money(summary.payments.verifiedAmount)+' verified amount'} icon={CreditCard}/>
    <Metric label="Pending payments" value={summary.payments.pending} description={money(summary.payments.pendingAmount)+' awaiting verification'} icon={Activity}/>
   </section>
   <section className="mt-6 grid gap-5 lg:grid-cols-2">
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">My room</h2>{summary.activeAllocation?<><p className="mt-3 text-2xl font-bold">{summary.activeAllocation.hostel_name}</p><p className="mt-1 text-slate-600">Room {summary.activeAllocation.room_number}</p><p className="mt-3 text-sm font-semibold text-slate-700">Room price per bed: KES {money(summary.activeAllocation.room_price)}</p><p className="mt-3 text-xs text-slate-400">Allocated {dateLabel(summary.activeAllocation.allocated_at)}</p></>:<p className="mt-3 text-sm text-slate-500">You do not have an active room allocation yet.</p>}<Link to="/allocations" className="mt-5 inline-flex rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white">View room allocation</Link></article>
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Application and payment status</h2><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Approved applications</p><p className="mt-1 text-xl font-bold">{summary.applications.approved}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Rejected applications</p><p className="mt-1 text-xl font-bold">{summary.applications.rejected}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Verified payment total</p><p className="mt-1 text-lg font-bold">{money(summary.payments.verifiedAmount)}</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Pending payment amount</p><p className="mt-1 text-lg font-bold">{money(summary.payments.pendingAmount)}</p></div></div><div className="mt-5 flex flex-wrap gap-2"><Link to="/applications" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">My applications</Link><Link to="/payments" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">My payments</Link></div></article>
   </section>
  </>:<>
   <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    <Metric label="Registered students" value={summary.students} description="Student accounts with profiles" icon={Users}/>
    <Metric label="Active hostels" value={summary.hostels} description={summary.rooms+' rooms in active hostels'} icon={Building2}/>
    <Metric label="Available beds" value={summary.availableBeds} description={summary.occupiedBeds+' of '+summary.totalBeds+' beds occupied'} icon={BedDouble}/>
    <Metric label="Pending payments" value={summary.payments.pending} description={money(summary.payments.pendingAmount)+' awaiting verification'} icon={CreditCard}/>
   </section>
   <section className="mt-6 grid gap-5 lg:grid-cols-3">
    <article className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-2"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Hostel occupancy</h2><p className="mt-1 text-sm text-slate-500">Current allocation against configured bed capacity.</p></div><p className="text-2xl font-bold">{summary.occupancyRate}%</p></div><div className="mt-5 h-3 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-600" style={{width:Math.min(100,summary.occupancyRate)+'%'}}/></div><div className="mt-3 flex justify-between text-xs text-slate-500"><span>{summary.occupiedBeds} occupied</span><span>{summary.availableBeds} available</span><span>{summary.totalBeds} total</span></div><div className="mt-6 space-y-4">{summary.occupancyByHostel.map(hostel=><div key={hostel.id}><div className="flex justify-between gap-3 text-sm"><span className="font-semibold">{hostel.name}</span><span className="text-slate-500">{hostel.occupiedBeds}/{hostel.totalBeds} beds · {hostel.occupancyRate}%</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-blue-500" style={{width:Math.min(100,hostel.occupancyRate)+'%'}}/></div></div>)}</div></article>
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Application queue</h2><p className="mt-1 text-sm text-slate-500">Applications by current status.</p><div className="mt-5 space-y-4">{[['Pending',summary.applications.pending],['Approved',summary.applications.approved],['Rejected',summary.applications.rejected]].map(([label,value])=><div key={label}><div className="flex justify-between text-sm"><span>{label}</span><span className="font-bold">{value}</span></div><div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-blue-500" style={{width:(summary.applications.total?Number(value)/summary.applications.total*100:0)+'%'}}/></div></div>)}</div><Link to="/applications" className="mt-6 inline-flex rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Review applications</Link></article>
   </section>
   <section className="mt-6 grid gap-5 lg:grid-cols-2">
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Payment overview</h2><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Verified amount</p><p className="mt-1 text-xl font-bold">{money(summary.payments.verifiedAmount)}</p><p className="text-xs text-slate-500">{summary.payments.verified} records</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Pending amount</p><p className="mt-1 text-xl font-bold">{money(summary.payments.pendingAmount)}</p><p className="text-xs text-slate-500">{summary.payments.pending} records</p></div></div><div className="mt-5 flex flex-wrap gap-2"><Link to="/payments" className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white">Manage payments</Link><Link to="/reports" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold">Open reports</Link></div></article>
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><div className="flex items-center justify-between"><h2 className="text-lg font-bold">Recent payments</h2><Link to="/payments" className="text-sm font-semibold text-blue-700">View all</Link></div>{summary.recentPayments.length===0?<p className="mt-4 text-sm text-slate-500">No payments recorded yet.</p>:<div className="mt-4 divide-y divide-slate-100">{summary.recentPayments.slice(0,5).map(payment=><div key={payment.id} className="flex items-center justify-between gap-3 py-3"><div><p className="text-sm font-semibold">{payment.student_name}</p><p className="text-xs text-slate-500">{payment.admission_number} · {dateLabel(payment.created_at)}</p></div><div className="text-right"><p className="text-sm font-semibold">{money(Number(payment.amount))}</p><p className="text-xs capitalize text-slate-500">{payment.status}</p></div></div>)}</div>}</article>
   </section>
   <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6"><div className="flex flex-wrap justify-between gap-3"><div><h2 className="text-lg font-bold">Payment activity</h2><p className="mt-1 text-sm text-slate-500">Verified and pending amounts for recent months.</p></div><Link to="/reports" className="text-sm font-semibold text-blue-700">Detailed reports</Link></div><div className="mt-5 grid grid-cols-6 items-end gap-3">{summary.paymentTrend.map(point=><div key={point.month} className="text-center"><div className="flex h-28 items-end justify-center gap-1">{(()=>{const maximum=Math.max(1,...summary.paymentTrend.map(p=>Math.max(Number(p.verifiedAmount),Number(p.pendingAmount))));return <><div className="w-4 rounded-t bg-blue-600" title={'Verified '+money(Number(point.verifiedAmount))} style={{height:Math.max(2,Number(point.verifiedAmount)/maximum*100)+'%'}}/><div className="w-4 rounded-t bg-amber-400" title={'Pending '+money(Number(point.pendingAmount))} style={{height:Math.max(2,Number(point.pendingAmount)/maximum*100)+'%'}}/></>;})()}</div><p className="mt-2 text-[10px] text-slate-500">{point.month.slice(5)}</p></div>)}</div><div className="mt-4 flex gap-4 text-xs text-slate-500"><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-blue-600"/>Verified</span><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-amber-400"/>Pending</span></div></section>
  </>}
 </main>;
}
