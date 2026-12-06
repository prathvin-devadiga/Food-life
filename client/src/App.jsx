import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { Navbar } from './components/Navbar.jsx';
import { Landing } from './pages/Landing.jsx';
import { Marketplace } from './pages/Marketplace.jsx';
import { ItemDetail } from './pages/ItemDetail.jsx';
import { Auth } from './pages/Auth.jsx';
import { StoreDashboard } from './pages/StoreDashboard.jsx';
import { NgoBoard } from './pages/NgoBoard.jsx';
import { Impact } from './pages/Impact.jsx';
import { BuyerReservations } from './pages/BuyerReservations.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <div className="min-h-screen flex flex-col bg-stone-50 text-slate-900">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/market" element={<Marketplace />} />
                <Route path="/items/:id" element={<ItemDetail />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/store" element={<StoreDashboard />} />
                <Route path="/ngo" element={<NgoBoard />} />
                <Route path="/impact" element={<Impact />} />
                <Route path="/reservations" element={<BuyerReservations />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
            <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
              ShelfLife — Dynamic Food Rescue Pricing Engine • SDG 12, SDG 2, SDG 1
            </footer>
          </div>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
