import { Navigate, Route, Routes, Link, useNavigate } from 'react-router-dom';
import { Building2, BedDouble, ClipboardList, CreditCard, LayoutDashboard, LogOut, ShieldCheck, Users, UserRoundCog, UserRound, DoorOpen } from 'lucide-react';
import { useAuth, type UserRole } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import UsersPage from './pages/UsersPage';
import AccountPage from './pages/AccountPage';
import HostelsPage from './pages/HostelsPage';
import RoomsPage from './pages/RoomsPage';
import StudentsPage from './pages/StudentsPage';
import StudentProfilePage from './pages/StudentProfilePage';
import ApplicationsPage from './pages/ApplicationsPage';
import AllocationsPage from './pages/AllocationsPage';
import PaymentsPage from './pages/PaymentsPage';

const items = [
  ['Dashboard', '/dashboard', LayoutDashboard], ['Hostels', '/hostels', Building2],
  ['Rooms', '/rooms', BedDouble], ['Allocations', '/allocations', DoorOpen],
  ['Students', '/students', Users], ['Applications', '/applications', ClipboardList],
  ['Payments', '/payments', CreditCard]
] as const;

function Dashboard() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const admin = user?.role === 'admin' || user?.role === 'superadmin';
  async function signOut() {
    await logout();
    navigate('/login', { replace: true });
  }
  return (
    <div className="min-h-screen md:flex">
      <aside className="w-full bg-white p-6 shadow-sm md:min-h-screen md:w-64">
        <div className="mb-8 flex items-center gap-3 text-xl font-bold text-blue-700"><Building2 />HostelSpace</div>
        <nav className="grid grid-cols-2 gap-2 md:grid-cols-1">
          {items.filter(([label]) => admin || label !== 'Students').map(([label, path, Icon]) => (
            <Link className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-600 hover:bg-blue-50 hover:text-blue-700" to={path} key={path}><Icon size={18} />{label}</Link>
          ))}
          {user?.role === 'student' && <Link className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-600 hover:bg-blue-50 hover:text-blue-700" to="/profile"><UserRound size={18} />My profile</Link>}
          {user?.role === 'superadmin' && <Link className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-600 hover:bg-blue-50 hover:text-blue-700" to="/admin/users"><ShieldCheck size={18} />User management</Link>}
          <Link className="flex items-center gap-3 rounded-xl px-4 py-3 text-slate-600 hover:bg-blue-50 hover:text-blue-700" to="/account"><UserRoundCog size={18} />Account security</Link>
        </nav>
      </aside>
      <main className="flex-1 p-6 md:p-10">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><p className="text-sm font-semibold uppercase tracking-wider text-blue-600">University accommodation</p><h1 className="mt-2 text-3xl font-bold">Welcome, {user?.fullName}</h1><p className="mt-2 text-slate-500">You are signed in as <span className="font-semibold capitalize text-slate-700">{user?.role}</span>.</p></div>
          <button onClick={() => void signOut()} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"><LogOut size={16} />Sign out</button>
        </div>
        {admin ? (
          <>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[['Hostels', 'Manage accommodation blocks', '/hostels'], ['Rooms', 'Monitor available beds', '/rooms'], ['Students', 'View registered student records', '/students'], ['Applications', 'Review student requests', '/applications'], ['Allocations', 'Assign rooms and manage occupancy', '/allocations'], ['Payments', 'Record and verify student payments', '/payments']].map(([title, desc, path]) => (
                <Link to={path} key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-blue-200"><h2 className="font-semibold">{title}</h2><p className="mt-2 text-sm text-slate-500">{desc}</p></Link>
              ))}
            </div>
            <p className="mt-8 rounded-2xl border border-blue-100 bg-blue-50 p-5 text-sm text-blue-900">Room allocation now checks live capacity and records each allocation transactionally.</p>
          </>
        ) : (
          <div className="mt-8 rounded-2xl border border-blue-100 bg-white p-6">
            <h2 className="text-lg font-semibold">Student portal</h2><p className="mt-2 text-slate-600">Keep your student profile updated, browse accommodation, submit a hostel application and book an available room after approval.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link to="/profile" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">Update my profile</Link>
              <Link to="/hostels" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">Browse hostels</Link>
              <Link to="/applications" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">My applications</Link>
              <Link to="/allocations" className="rounded-xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white">Book a room</Link>
              <Link to="/payments" className="rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">View payments</Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={user ? '/dashboard' : '/login'} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} /><Route path="/login" element={<LoginPage />} /><Route path="/register" element={<RegisterPage />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<Dashboard />} /><Route path="/account" element={<AccountPage />} />
        <Route path="/hostels" element={<HostelsPage />} /><Route path="/rooms" element={<RoomsPage />} />
        <Route path="/applications" element={<ApplicationsPage />} /><Route path="/allocations" element={<AllocationsPage />} />
        <Route element={<ProtectedRoute roles={['student'] as UserRole[]} />}><Route path="/profile" element={<StudentProfilePage />} /></Route>
        <Route element={<ProtectedRoute roles={['admin', 'superadmin'] as UserRole[]} />}><Route path="/students" element={<StudentsPage />} /></Route>
        <Route element={<ProtectedRoute roles={['superadmin'] as UserRole[]} />}><Route path="/admin/users" element={<UsersPage />} /></Route>
        <Route path="/payments" element={<PaymentsPage />} />
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
