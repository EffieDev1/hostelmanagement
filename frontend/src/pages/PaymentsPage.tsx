import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';

type Payment = {
  id:number; student_id:number; allocation_id:number|null; amount:number|string;
  payment_method:'bank'|'mobile_money'|'cash'|'other'; reference_number:string;
  paid_on:string|null; status:'pending'|'verified'|'rejected'; source:'manual'|'demo';
  review_notes:string|null; created_at:string; student_name?:string;
  admission_number?:string; hostel_name?:string|null; room_number?:string|null;
};
type Student = {id:number;full_name:string;admission_number:string};
type Allocation = {id:number;student_id:number;status:'active'|'completed'|'cancelled';room_number:string;hostel_name:string};
const methods=[{value:'bank',label:'Bank transfer'},{value:'mobile_money',label:'Mobile money'},{value:'cash',label:'Cash'},{value:'other',label:'Other'}] as const;
const wait=(ms:number)=>new Promise(resolve=>window.setTimeout(resolve,ms));
const dateLabel=(value:string|null)=>{if(!value)return '—';const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toLocaleString();};
const amountLabel=(value:number|string)=>Number(value).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});

export default function PaymentsPage(){
 const {user}=useAuth();const isStudent=user?.role==='student';
 const [payments,setPayments]=useState<Payment[]>([]);const [students,setStudents]=useState<Student[]>([]);
 const [allocations,setAllocations]=useState<Allocation[]>([]);const [studentId,setStudentId]=useState('');
 const [allocationId,setAllocationId]=useState('');const [amount,setAmount]=useState('');
 const [paymentMethod,setPaymentMethod]=useState<(typeof methods)[number]['value']>('bank');
 const [referenceNumber,setReferenceNumber]=useState('');const [paidOn,setPaidOn]=useState(new Date().toISOString().slice(0,10));
 const [filter,setFilter]=useState<'all'|'pending'|'verified'|'rejected'>('all');
 const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);
 const [polling,setPolling]=useState(false);const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const activeAllocation=useMemo(()=>allocations.find(item=>item.status==='active'),[allocations]);
 const studentAllocations=useMemo(()=>allocations.filter(item=>String(item.student_id)===studentId),[allocations,studentId]);

 async function load(){
  setLoading(true);setError('');
  try{
   const params=filter==='all'?{}:{status:filter};
   const requests=[api.get('/payments',{params}),api.get('/allocations')];
   if(!isStudent)requests.push(api.get('/students'));
   const responses=await Promise.all(requests);
   setPayments(responses[0].data as Payment[]);setAllocations(responses[1].data as Allocation[]);
   if(!isStudent)setStudents(responses[2].data as Student[]);
  }catch(err:any){setError(err.response?.data?.message||'Unable to load payment records.');}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[filter,isStudent]);

 async function recordManual(event:FormEvent){
  event.preventDefault();setSaving(true);setError('');setNotice('');
  try{
   await api.post('/payments/manual',{student_id:Number(studentId),allocation_id:allocationId?Number(allocationId):null,amount:Number(amount),payment_method:paymentMethod,reference_number:referenceNumber.trim(),paid_on:paidOn||null});
   setAmount('');setReferenceNumber('');setNotice('Payment recorded as pending. Verify the receipt or other supporting evidence before approving it.');await load();
  }catch(err:any){setError(err.response?.data?.message||'Unable to record this payment.');}
  finally{setSaving(false);}
 }
 async function review(payment:Payment,status:'verified'|'rejected'){
  setSaving(true);setError('');setNotice('');
  try{await api.patch('/payments/'+payment.id+'/status',{status});setNotice('Payment #'+payment.id+' has been '+status+'.');await load();}
  catch(err:any){setError(err.response?.data?.message||'Unable to update this payment.');}
  finally{setSaving(false);}
 }
 async function runDemo(){
  if(!activeAllocation)return;setSaving(true);setPolling(false);setError('');setNotice('');
  try{
   const started=await api.post('/payments/demo',{allocation_id:activeAllocation.id});const paymentId=Number(started.data.id);
   setPolling(true);setNotice('Demo payment started. Waiting for the simulated callback and checking its status…');
   let finalStatus='pending';
   for(let attempt=0;attempt<15;attempt++){await wait(1000);const response=await api.get('/payments/'+paymentId+'/status');finalStatus=response.data.status;if(finalStatus!=='pending')break;}
   setNotice(finalStatus==='verified'?'Dummy callback received. Payment #'+paymentId+' is verified in this development environment.':finalStatus==='rejected'?'Payment rejected.':'Payment is still pending. Refresh to check again.');
   await load();
  }catch(err:any){setError(err.response?.data?.message||'Unable to complete the demo payment flow.');}
  finally{setSaving(false);setPolling(false);}
 }

 return <main className="min-h-screen bg-slate-50 p-6 md:p-10">
  <div className="flex flex-wrap items-start justify-between gap-4"><div><Link to="/dashboard" className="text-sm font-semibold text-blue-700">← Dashboard</Link><p className="mt-5 text-sm font-semibold uppercase tracking-wider text-blue-600">{isStudent?'Student self-service':'Finance administration'}</p><h1 className="mt-2 text-3xl font-bold">Payment management</h1><p className="mt-2 text-slate-500">{isStudent?'View your payment history and run the development payment simulation.':'Record payments received by the office and verify them after checking evidence.'}</p></div><button onClick={()=>void load()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"><RefreshCw size={16}/>Refresh</button></div>
  {error&&<p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
  {notice&&<p role="status" className="mt-5 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
  {isStudent?<section className="mt-6 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm"><div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-700"><Wallet size={22}/></div><div><h2 className="font-bold">Online booking payment simulation</h2><p className="text-sm text-slate-500">No payment provider, bank connection or real money transfer is used.</p></div></div>
   {activeAllocation?<><p className="mt-4 text-sm text-slate-600">Active allocation: <span className="font-semibold">{activeAllocation.hostel_name} · Room {activeAllocation.room_number}</span>.</p><button disabled={saving||polling} onClick={()=>void runDemo()} className="mt-4 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{polling?'Checking payment status…':saving?'Starting simulation…':'Run demo payment'}</button><p className="mt-3 text-xs text-amber-700">Development/testing only. The dummy callback is forcibly disabled in production.</p></>:<p className="mt-4 text-sm text-slate-600">An active room allocation is required before a booking payment can be simulated. <Link to="/allocations" className="font-semibold text-blue-700 underline">View your allocation</Link>.</p>}
  </section>:<form onSubmit={recordManual} className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><ShieldCheck className="text-blue-700" size={20}/><h2 className="text-lg font-bold">Record a payment manually</h2></div><p className="mt-1 text-sm text-slate-500">Staff-entered payments remain pending until an administrator verifies or rejects them.</p><div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
   <label className="text-sm font-medium">Student<select required value={studentId} onChange={e=>{setStudentId(e.target.value);setAllocationId('');}} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3"><option value="">Select a student</option>{students.map(item=><option key={item.id} value={item.id}>{item.full_name} · {item.admission_number}</option>)}</select></label>
   <label className="text-sm font-medium">Related allocation (optional)<select value={allocationId} onChange={e=>setAllocationId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3"><option value="">No allocation selected</option>{studentAllocations.map(item=><option key={item.id} value={item.id}>#{item.id} · {item.hostel_name} · {item.room_number} · {item.status}</option>)}</select></label>
   <label className="text-sm font-medium">Amount<input required min="0.01" step="0.01" type="number" value={amount} onChange={e=>setAmount(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder="Enter amount"/></label>
   <label className="text-sm font-medium">Payment method<select value={paymentMethod} onChange={e=>setPaymentMethod(e.target.value as typeof paymentMethod)} className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3">{methods.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
   <label className="text-sm font-medium">Reference number<input required minLength={3} maxLength={100} value={referenceNumber} onChange={e=>setReferenceNumber(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3" placeholder="Receipt / transaction reference"/></label>
   <label className="text-sm font-medium">Payment date<input type="date" value={paidOn} onChange={e=>setPaidOn(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 px-4 py-3"/></label>
  </div><button disabled={saving} className="mt-5 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{saving?'Saving…':'Record payment'}</button></form>}
  <section className="mt-8"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-bold">{isStudent?'My payments':'Payment records'}</h2><p className="mt-1 text-sm text-slate-500">{payments.length} record(s) in this view</p></div><select value={filter} onChange={e=>setFilter(e.target.value as typeof filter)} className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm"><option value="all">All statuses</option><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></div>
   {loading?<p className="mt-5 text-slate-500">Loading payment records…</p>:payments.length===0?<div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center"><CreditCard className="mx-auto text-slate-300" size={34}/><h3 className="mt-3 font-semibold">No payment records found</h3><p className="mt-2 text-sm text-slate-500">Payment records will appear here when created.</p></div>:<div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-100 text-slate-600"><tr>{!isStudent&&<th className="p-4">Student</th>}<th className="p-4">Amount</th><th className="p-4">Method</th><th className="p-4">Reference</th><th className="p-4">Allocation</th><th className="p-4">Source</th><th className="p-4">Status</th><th className="p-4">Recorded</th>{!isStudent&&<th className="p-4">Actions</th>}</tr></thead><tbody>{payments.map(payment=><tr key={payment.id} className="border-t border-slate-100">{!isStudent&&<td className="p-4"><div className="font-semibold">{payment.student_name}</div><div className="text-xs text-slate-500">{payment.admission_number}</div></td>}<td className="p-4 font-semibold">{amountLabel(payment.amount)}</td><td className="p-4 capitalize">{payment.source==='demo'?'Demo callback':methods.find(m=>m.value===payment.payment_method)?.label||payment.payment_method}</td><td className="p-4 font-mono text-xs">{payment.reference_number}</td><td className="p-4">{payment.hostel_name?payment.hostel_name+' · '+(payment.room_number||''):'—'}</td><td className="p-4 capitalize">{payment.source}</td><td className="p-4"><span className={'rounded-full px-3 py-1 text-xs font-semibold capitalize '+(payment.status==='verified'?'bg-emerald-50 text-emerald-700':payment.status==='rejected'?'bg-red-50 text-red-700':'bg-amber-50 text-amber-700')}>{payment.status}</span>{payment.review_notes&&<p className="mt-1 max-w-48 text-xs text-slate-500">{payment.review_notes}</p>}</td><td className="p-4">{dateLabel(payment.created_at)}</td>{!isStudent&&<td className="p-4">{payment.status==='pending'&&payment.source==='manual'?<div className="flex gap-2"><button disabled={saving} onClick={()=>void review(payment,'verified')} className="rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Verify</button><button disabled={saving} onClick={()=>void review(payment,'rejected')} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50">Reject</button></div>:'—'}</td>}</tr>)}</tbody></table></div>}
  </section>
 </main>;
}
