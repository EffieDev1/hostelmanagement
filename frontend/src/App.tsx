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
import DashboardPage from './pages/DashboardPage';
import ReportsPage from './pages/ReportsPage';

const items = [
  ['Dashboard', '/dashboard', LayoutDashboard], ['Hostels', '/hostels', Building2],
  ['Rooms', '/rooms', BedDouble], ['Allocations', '/allocations', DoorOpen],
  ['Students', '/students', Users], ['Applications', '/applications', ClipboardList],
  ['Payments', '/payments', CreditCard], ['Reports', '/reports', ClipboardList]
] as const;

function Dashboard() { return <DashboardPage />; }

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
        <Route element={<ProtectedRoute roles={['admin', 'superadmin'] as UserRole[]} />}><Route path="/reports" element={<ReportsPage />} /></Route>
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  );
}
