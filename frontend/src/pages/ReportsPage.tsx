import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, Download, RefreshCw } from 'lucide-react';
import { api } from '../services/api';

type ActivityReport={
 from:string;to:string;
 payments:{total:number;pending:number;verified:number;rejected:number;verifiedAmount:number;pendingAmount:number};
 applications:{total:number;pending:number;approved:number;rejected:number;allocated:number};
 paymentMethods:Array<{payment_method:string;source:string;status:string;count:number;amount:number}>;
 dailyPayments:Array<{day:string;count:number;verified_amount:number;pending_amount:number}>;
};
type OccupancyRow={id:number;hostel_name:string;code:string;room_count:number;total_beds:number;occupied_beds:number;available_beds:number;average_bed_price:number;full_capacity_value:number;allocated_bed_value:number;occupancy_rate:number};
const money=(value:number)=>Number(value||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
function localDate(date:Date){const year=date.getFullYear();const month=String(date.getMonth()+1).padStart(2,'0');const day=String(date.getDate()).padStart(2,'0');return year+'-'+month+'-'+day;}
function firstOfMonth(){const now=new Date();return localDate(new Date(now.getFullYear(),now.getMonth(),1));}

export default function ReportsPage(){
 const [from,setFrom]=useState(firstOfMonth());const [to,setTo]=useState(localDate(new Date()));
 const [activity,setActivity]=useState<ActivityReport|null>(null);const [occupancy,setOccupancy]=useState<OccupancyRow[]>([]);
 const [loading,setLoading]=useState(false);const [error,setError]=useState('');
 async function load(){
  setLoading(true);setError('');
  try{
   const [activityResponse,occupancyResponse]=await Promise.all([
    api.get('/dashboard/reports',{params:{from,to}}),api.get('/dashboard/reports/occupancy')
   ]);
   setActivity(activityResponse.data as ActivityReport);setOccupancy(occupancyResponse.data as OccupancyRow[]);
  }catch(err:any){setError(err.response?.data?.message||'Unable to load reports.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 const maxDaily=Math.max(1,...(activity?.dailyPayments||[]).map(item=>Math.max(item.verified_amount,item.pending_amount)));
 function exportCsv(){
  if(!activity)return;
  const rows=[
   ['Report','University hostel management'],
   ['Period',activity.from+' to '+activity.to],
   [],
   ['Payment summary'],
   ['Total records',String(activity.payments.total)],
   ['Pending records',String(activity.payments.pending)],
   ['Verified records',String(activity.payments.verified)],
   ['Rejected records',String(activity.payments.rejected)],
   ['Verified amount',String(activity.payments.verifiedAmount)],
   ['Pending amount',String(activity.payments.pendingAmount)],
   [],
   ['Application summary'],
   ['Total',String(activity.applications.total)],
   ['Pending',String(activity.applications.pending)],
   ['Approved',String(activity.applications.approved)],
   ['Rejected',String(activity.applications.rejected)],
   ['Allocated',String(activity.applications.allocated)],
   [],
   ['Date','Payment records','Verified amount','Pending amount'],
   ...activity.dailyPayments.map(item=>[String(item.day),String(item.count),String(item.verified_amount),String(item.pending_amount)]),
   [],
   ['Hostel','Code','Rooms','Beds','Occupied','Available','Occupancy %','Average price per bed (KES)','Full capacity value (KES)','Allocated bed value (KES)'],
   ...occupancy.map(item=>[item.hostel_name,item.code,String(item.room_count),String(item.total_beds),String(item.occupied_beds),String(item.available_beds),String(item.occupancy_rate),String(item.average_bed_price),String(item.full_capacity_value),String(item.allocated_bed_value)])
  ];
  const csv=rows.map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download='hostel-report-'+activity.from+'-to-'+activity.to+'.csv';anchor.click();URL.revokeObjectURL(url);
 }
 return <main className="min-h-screen bg-slate-50 p-6 md:p-10">
  <div className="flex flex-wrap items-start justify-between gap-4"><div><Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link><p className="mt-5 text-sm font-semibold uppercase tracking-wider text-blue-600">Management information</p><h1 className="mt-2 text-3xl font-bold">Reports and analytics</h1><p className="mt-2 text-slate-500">Review payment activity, hostel occupancy and application outcomes.</p></div><button onClick={()=>void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16}/>Refresh report</button></div>
  <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5"><div className="flex flex-wrap items-end gap-4"><label className="text-sm font-medium">From date<input type="date" value={from} max={to} onChange={e=>setFrom(e.target.value)} className="mt-2 block rounded-xl border border-slate-200 px-4 py-3"/></label><label className="text-sm font-medium">To date<input type="date" value={to} min={from} onChange={e=>setTo(e.target.value)} className="mt-2 block rounded-xl border border-slate-200 px-4 py-3"/></label><button disabled={loading||!from||!to} onClick={()=>void load()} className="rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{loading?'Loading…':'Apply date range'}</button><button disabled={!activity} onClick={exportCsv} className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold disabled:opacity-50"><Download size={16}/>Export CSV</button></div><p className="mt-3 text-xs text-slate-500">Financial and application activity uses the record creation date. Current occupancy is a live snapshot, not a historical snapshot.</p></section>
  {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {loading&&!activity?<p className="mt-6 rounded-2xl bg-white p-8 text-slate-500">Preparing reports…</p>:activity&&<>
   <section className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
    {[['Payments',activity.payments.total],['Verified payments',activity.payments.verified],['Pending applications',activity.applications.pending],['Allocated applications',activity.applications.allocated]].map(([label,value])=><article key={label} className="rounded-2xl border border-slate-200 bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></article>)}
   </section>
   <section className="mt-6 grid gap-5 lg:grid-cols-2">
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Payment summary</h2><div className="mt-4 grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Verified amount</p><p className="mt-1 text-xl font-bold">{money(activity.payments.verifiedAmount)}</p><p className="mt-1 text-xs text-slate-500">{activity.payments.verified} records</p></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Pending amount</p><p className="mt-1 text-xl font-bold">{money(activity.payments.pendingAmount)}</p><p className="mt-1 text-xs text-slate-500">{activity.payments.pending} records</p></div></div><div className="mt-5 space-y-3">{[['Pending',activity.payments.pending],['Verified',activity.payments.verified],['Rejected',activity.payments.rejected]].map(([label,value])=><div key={label} className="flex justify-between text-sm"><span>{label}</span><span className="font-semibold">{value}</span></div>)}</div></article>
    <article className="rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Application outcomes</h2><p className="mt-1 text-sm text-slate-500">Applications created during the selected period.</p><div className="mt-5 grid grid-cols-2 gap-3">{[['Pending',activity.applications.pending],['Approved',activity.applications.approved],['Rejected',activity.applications.rejected],['Allocated',activity.applications.allocated]].map(([label,value])=><div key={label} className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>)}</div></article>
   </section>
   <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6"><div className="flex items-center gap-2"><BarChart3 className="text-blue-700"/><h2 className="text-lg font-bold">Daily payment trend</h2></div><p className="mt-1 text-sm text-slate-500">Amounts are grouped by payment record creation date.</p>{activity.dailyPayments.length===0?<p className="mt-5 text-sm text-slate-500">No payment records in this date range.</p>:<div className="mt-5 space-y-3">{activity.dailyPayments.map(point=><div key={String(point.day)} className="grid grid-cols-[90px_1fr_150px] items-center gap-3 text-xs"><span className="text-slate-500">{String(point.day).slice(0,10)}</span><div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className="flex h-full"><div className="bg-blue-600" style={{width:(point.verified_amount/maxDaily*100)+'%'}}/><div className="bg-amber-400" style={{width:(point.pending_amount/maxDaily*100)+'%'}}/></div></div><span className="text-right text-slate-500">{money(point.verified_amount+point.pending_amount)}</span></div>)}</div>}<div className="mt-4 flex gap-4 text-xs text-slate-500"><span>Blue: verified</span><span>Amber: pending</span></div></section>
   <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Payment methods and sources</h2>{activity.paymentMethods.length===0?<p className="mt-4 text-sm text-slate-500">No payment records in this period.</p>:<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="bg-slate-100 text-slate-600"><tr><th className="p-3">Method</th><th className="p-3">Source</th><th className="p-3">Status</th><th className="p-3">Records</th><th className="p-3">Amount</th></tr></thead><tbody>{activity.paymentMethods.map((item,index)=><tr key={index} className="border-t border-slate-100"><td className="p-3 capitalize">{item.payment_method.replace('_',' ')}</td><td className="p-3 capitalize">{item.source}</td><td className="p-3 capitalize">{item.status}</td><td className="p-3">{item.count}</td><td className="p-3 font-semibold">{money(item.amount)}</td></tr>)}</tbody></table></div>}</section>
  </>}
  <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-6"><h2 className="text-lg font-bold">Current hostel occupancy</h2><p className="mt-1 text-sm text-slate-500">Live capacity, room bed prices and allocated bed values across active hostels. Pricing figures are rate estimates, not payments received.</p>{occupancy.length===0?<p className="mt-4 text-sm text-slate-500">No active hostels are available.</p>:<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-100 text-slate-600"><tr><th className="p-3">Hostel</th><th className="p-3">Rooms</th><th className="p-3">Total beds</th><th className="p-3">Occupied</th><th className="p-3">Available</th><th className="p-3">Occupancy</th><th className="p-3">Avg. bed price (KES)</th><th className="p-3">Full capacity value (KES)</th><th className="p-3">Allocated bed value (KES)</th></tr></thead><tbody>{occupancy.map(item=><tr key={item.id} className="border-t border-slate-100"><td className="p-3 font-semibold">{item.hostel_name}</td><td className="p-3">{item.room_count}</td><td className="p-3">{item.total_beds}</td><td className="p-3">{item.occupied_beds}</td><td className="p-3">{item.available_beds}</td><td className="p-3">{item.occupancy_rate}%</td><td className="p-3">{money(item.average_bed_price)}</td><td className="p-3">{money(item.full_capacity_value)}</td><td className="p-3">{money(item.allocated_bed_value)}</td></tr>)}</tbody></table></div>}</section>
 </main>;
}
