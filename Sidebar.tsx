import React, { useState } from 'react';
import { Plus, Filter, Info, Phone, Clock, MapPin, Gift, Ticket, Loader2, LogIn, User, Package, MessageSquare, Check, X as XIcon, ExternalLink, Bell, Search, Sparkles, Navigation } from 'lucide-react';
import { OrgType, DonationType, ORG_TYPES, DONATION_TYPES, Location, DonationReport, Notification } from '../types';
import { groundAddress } from '../services/geminiService';
import { toast } from 'react-hot-toast';
import { User as FirebaseUser } from 'firebase/auth';
import { auth, db } from '../firebase';
import { doc, updateDoc, addDoc, collection } from 'firebase/firestore';

interface SidebarProps {
  onAddLocation: (location: Omit<Location, 'id'>) => void;
  onFilterChange: (filters: { types: OrgType[], donations: DonationType[] }) => void;
  user: FirebaseUser | null;
  onLogin: () => void;
  onSeedData: (force?: boolean) => void;
  onResetData?: (skipConfirm?: boolean) => void;
  reports?: DonationReport[];
  locations: Location[];
  notifications: Notification[];
  userLocation: [number, number] | null;
}

const Sidebar: React.FC<SidebarProps> = ({ 
  onAddLocation, 
  onFilterChange, 
  user, 
  onLogin, 
  onSeedData, 
  onResetData, 
  reports = [],
  locations,
  notifications = [],
  userLocation
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [isGrounding, setIsGrounding] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);
  const [updatingReportId, setUpdatingReportId] = useState<string | null>(null);
  const [showNotifications, setShowNotifications] = useState(false);
  
  // Suggestion system state
  const [searchItem, setSearchItem] = useState('');
  const [suggestions, setSuggestions] = useState<Location[]>([]);

  const isAdmin = user?.email === 'dani.jael.herrera@gmail.com';

  const handleUpdateStatus = async (reportId: string, userEmail: string, newStatus: 'approved' | 'rejected') => {
    setUpdatingReportId(reportId);
    try {
      const reportRef = doc(db, 'reports', reportId);
      await updateDoc(reportRef, { status: newStatus });
      
      // Create notification
      await addDoc(collection(db, 'notifications'), {
        userEmail,
        title: newStatus === 'approved' ? '¡Donación Aprobada! 🎉' : 'Reporte de Donación Actualizado',
        message: newStatus === 'approved' 
          ? 'Tu reporte ha sido validado con éxito. ¡Ya tienes tu boleto para la Rifa Solidaria!' 
          : 'Tu reporte de donación fue rechazado. Por favor, asegúrate de que la foto de evidencia sea clara.',
        type: newStatus === 'approved' ? 'success' : 'warning',
        read: false,
        timestamp: new Date().toISOString()
      });

      toast.success(newStatus === 'approved' ? '¡Donación aprobada! Notificación enviada.' : 'Reporte rechazado. Notificación enviada.');
    } catch (error) {
      console.error('Error updating status:', error);
      toast.error('Error al actualizar el estado');
    } finally {
      setUpdatingReportId(null);
    }
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (error) {
      console.error('Error marking as read:', error);
    }
  };

  const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371; // Earth's radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  };

  const findSuggestions = (query: string) => {
    setSearchItem(query);
    if (!query.trim()) {
      setSuggestions([]);
      return;
    }

    const matched = locations.filter(loc => {
      const q = query.toLowerCase();
      // Match by donations accepted keywords
      const matchesDonation = loc.donations.some(d => {
        const dLower = d.toLowerCase();
        // Custom simple mapping
        if (q.includes('ropa') || q.includes('calzado') || q.includes('zapatos') || q.includes('vestido') || q.includes('pantal')) {
          return dLower.includes('ropa');
        }
        if (q.includes('comida') || q.includes('alimento') || q.includes('despensa') || q.includes('arroz') || q.includes('frijol')) {
          return dLower.includes('víveres');
        }
        if (q.includes('medicina') || q.includes('pastilla') || q.includes('jarabe')) {
          return dLower.includes('medicina');
        }
        if (q.includes('jabon') || q.includes('papel') || q.includes('higiene') || q.includes('shampoo')) {
          return dLower.includes('higiene');
        }
        if (q.includes('dinero') || q.includes('monetario') || q.includes('peso') || q.includes('efectivo')) {
          return dLower.includes('económico');
        }
        return dLower.includes(q);
      });

      return matchesDonation || loc.name.toLowerCase().includes(q) || loc.type.toLowerCase().includes(q);
    });

    // Sort by distance if userLocation is available
    if (userLocation) {
      matched.sort((a, b) => {
        const distA = calculateDistance(userLocation[0], userLocation[1], a.lat, a.lng);
        const distB = calculateDistance(userLocation[0], userLocation[1], b.lat, b.lng);
        return distA - distB;
      });
    }

    setSuggestions(matched.slice(0, 3));
  };
  
  // Form state
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    type: 'Múltiple' as OrgType,
    donations: [] as DonationType[],
    hours: '',
    contact: ''
  });

  // Filter state
  const [activeFilters, setActiveFilters] = useState({
    types: [] as OrgType[],
    donations: [] as DonationType[]
  });

  const handleTypeToggle = (type: OrgType) => {
    const newTypes = activeFilters.types.includes(type)
      ? activeFilters.types.filter(t => t !== type)
      : [...activeFilters.types, type];
    
    const newFilters = { ...activeFilters, types: newTypes };
    setActiveFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleDonationToggle = (donation: DonationType) => {
    const newDonations = activeFilters.donations.includes(donation)
      ? activeFilters.donations.filter(d => d !== donation)
      : [...activeFilters.donations, donation];
    
    const newFilters = { ...activeFilters, donations: newDonations };
    setActiveFilters(newFilters);
    onFilterChange(newFilters);
  };

  const handleFormDonationToggle = (donation: DonationType) => {
    setFormData(prev => ({
      ...prev,
      donations: prev.donations.includes(donation)
        ? prev.donations.filter(d => d !== donation)
        : [...prev.donations, donation]
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.address) {
      toast.error('Nombre y dirección son obligatorios');
      return;
    }

    setIsGrounding(true);
    const grounding = await groundAddress(formData.address);
    setIsGrounding(false);

    if (!grounding) {
      toast.error('No pudimos validar la dirección. Por favor intenta con una más específica.');
      return;
    }

    onAddLocation({
      ...formData,
      address: grounding.address,
      lat: grounding.lat,
      lng: grounding.lng,
      mapsUrl: grounding.mapsUrl
    });

    setFormData({
      name: '',
      address: '',
      type: 'Múltiple',
      donations: [],
      hours: '',
      contact: ''
    });
    setIsAdding(false);
    toast.success('¡Lugar agregado con éxito!');
  };

  return (
    <div className="h-full flex flex-col bg-white border-r border-gray-200 overflow-y-auto custom-scrollbar">
      {!user && (
        <div className="bg-indigo-600 p-4 text-white text-center">
          <p className="text-xs font-bold uppercase tracking-widest mb-2">Acceso Administrador</p>
          <button 
            onClick={onLogin}
            className="w-full bg-white text-indigo-600 py-2 rounded-lg font-bold shadow-lg hover:bg-indigo-50 transition-all flex items-center justify-center gap-2"
          >
            <LogIn size={18} />
            INICIAR SESIÓN CON GOOGLE
          </button>
        </div>
      )}
      <div className="p-6 border-b border-gray-100 bg-indigo-50">
        <div className="flex justify-between items-start mb-4">
          <h1 className="text-2xl font-bold text-indigo-900 leading-tight">
            Mapa Solidario GDL
          </h1>
          {user && (
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <button 
                    onClick={() => setShowNotifications(!showNotifications)}
                    className={`p-2 rounded-xl border transition-all relative ${
                      notifications.some(n => !n.read) 
                        ? 'bg-amber-50 border-amber-200 text-amber-600' 
                        : 'bg-white border-indigo-100 text-indigo-600'
                    }`}
                  >
                    <Bell size={20} />
                    {notifications.some(n => !n.read) && (
                      <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white animate-pulse" />
                    )}
                  </button>

                  {showNotifications && (
                    <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-2xl border border-gray-100 z-[3000] overflow-hidden animate-in fade-in slide-in-from-top-2">
                      <div className="bg-indigo-600 p-3 text-white flex justify-between items-center">
                        <p className="text-xs font-bold uppercase tracking-wider">Notificaciones</p>
                        <button onClick={() => setShowNotifications(false)} className="hover:bg-white/20 p-1 rounded-full"><XIcon size={14} /></button>
                      </div>
                      <div className="max-h-60 overflow-y-auto custom-scrollbar">
                        {notifications.length === 0 ? (
                          <p className="p-4 text-[10px] text-gray-400 text-center italic">No tienes notificaciones aún.</p>
                        ) : (
                          notifications.map(n => (
                            <div 
                              key={n.id} 
                              onClick={() => handleMarkAsRead(n.id!)}
                              className={`p-3 border-b border-gray-50 cursor-pointer hover:bg-gray-50 transition-colors ${!n.read ? 'bg-indigo-50/50' : ''}`}
                            >
                              <p className="text-[11px] font-bold text-gray-800">{n.title}</p>
                              <p className="text-[10px] text-gray-500 leading-tight mt-1">{n.message}</p>
                              <p className="text-[8px] text-gray-400 mt-2">{new Date(n.timestamp).toLocaleString()}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 bg-white/80 backdrop-blur-sm p-2 rounded-xl border border-indigo-100 shadow-sm">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt={user.displayName || ''} className="w-8 h-8 rounded-full border-2 border-indigo-200" referrerPolicy="no-referrer" />
                  ) : (
                    <User size={20} className="text-indigo-600" />
                  )}
                  <div className="hidden lg:block">
                    <p className="text-[10px] font-bold text-indigo-900 truncate max-w-[80px]">{user.displayName?.split(' ')[0]}</p>
                  </div>
                </div>
              </div>
              <button 
                onClick={() => auth.signOut()}
                className="text-[10px] font-bold text-red-500 uppercase tracking-wider hover:underline"
              >
                Cerrar Sesión
              </button>
            </div>
          )}
        </div>
        <p className="text-indigo-700 text-sm mt-1 font-medium italic">
          Conectando Donantes con Causas
        </p>
        <p className="text-gray-600 text-xs mt-3 leading-relaxed">
          Encuentra dónde y cómo donar en Guadalajara. Apoyamos a organizaciones que ayudan a personas en situación vulnerable.
        </p>
      </div>

      <div className="p-6 space-y-8">
        {/* Add Section */}
        <section>
          <button 
            onClick={() => setIsAdding(!isAdding)}
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white py-3 px-4 rounded-xl font-semibold transition-all shadow-md active:scale-95"
          >
            {isAdding ? <Filter size={18} /> : <Plus size={18} />}
            {isAdding ? 'Ver Filtros' : 'Agregar Nuevo Lugar'}
          </button>

          {isAdmin && !isAdding && (
            <div className="mt-4 space-y-2">
              <button 
                onClick={async () => {
                  if (!window.confirm('¿Quieres borrar los puntos actuales y cargar los nuevos que me pediste?')) return;
                  setIsSeeding(true);
                  try {
                    if (onResetData) await onResetData(true);
                    await onSeedData(true);
                  } finally {
                    setIsSeeding(false);
                  }
                }}
                disabled={isSeeding}
                className="w-full flex items-center justify-center gap-2 bg-indigo-900 hover:bg-black text-white py-3 px-4 rounded-xl font-bold transition-all shadow-lg active:scale-95 disabled:opacity-50"
              >
                {isSeeding ? <Loader2 className="animate-spin" size={18} /> : <Ticket size={18} />}
                LIMPIAR Y CARGAR NUEVOS DATOS
              </button>
              
              <div className="flex gap-2">
                <button 
                  onClick={async () => {
                    setIsSeeding(true);
                    await onSeedData(true);
                    setIsSeeding(false);
                  }}
                  disabled={isSeeding}
                  className="flex-grow flex items-center justify-center gap-2 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 py-2 px-3 rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                >
                  {isSeeding ? <Loader2 className="animate-spin" size={14} /> : <Plus size={14} />}
                  Solo Cargar (Sin borrar)
                </button>
                {onResetData && (
                  <button 
                    onClick={onResetData}
                    className="flex items-center justify-center bg-red-100 hover:bg-red-200 text-red-700 p-2 rounded-lg transition-all"
                    title="Borrar todo"
                  >
                    <Ticket size={14} className="rotate-45" />
                  </button>
                )}
              </div>
            </div>
          )}

          {user && !isAdmin && !isAdding && (
            <div className="mt-4 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <p className="text-[10px] text-gray-500 italic">
                Sesión iniciada como: <span className="font-bold">{user.email}</span>. 
                Solo el administrador puede cargar datos iniciales.
              </p>
            </div>
          )}

          {isAdding && (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4 bg-gray-50 p-4 rounded-xl border border-gray-200 animate-in fade-in slide-in-from-top-4 duration-300">
              {!user && (
                <div className="bg-indigo-50 border border-indigo-100 p-3 rounded-lg mb-4">
                  <p className="text-xs text-indigo-800 font-medium">
                    Debes iniciar sesión para agregar nuevos puntos al mapa.
                  </p>
                  <button 
                    type="button"
                    onClick={onLogin}
                    className="mt-2 text-[10px] font-bold text-indigo-600 uppercase tracking-wider underline"
                  >
                    Iniciar Sesión con Google
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Nombre del Lugar</label>
                <input 
                  type="text" 
                  value={formData.name}
                  onChange={e => setFormData({...formData, name: e.target.value})}
                  className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="Ej. Cáritas, Banco de Alimentos"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Dirección</label>
                <div className="relative">
                  <input 
                    type="text" 
                    value={formData.address}
                    onChange={e => setFormData({...formData, address: e.target.value})}
                    className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none pr-10"
                    placeholder="Calle, Número, Colonia, GDL"
                  />
                  <MapPin size={16} className="absolute right-3 top-3 text-gray-400" />
                </div>
                <p className="text-[10px] text-gray-400 mt-1">Validado con Google Maps Grounding</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Tipo de Organización</label>
                <select 
                  value={formData.type}
                  onChange={e => setFormData({...formData, type: e.target.value as OrgType})}
                  className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                >
                  {ORG_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Donaciones Aceptadas</label>
                <div className="grid grid-cols-1 gap-2 mt-1">
                  {DONATION_TYPES.map(d => (
                    <label key={d} className="flex items-center gap-2 text-sm cursor-pointer hover:bg-white p-1 rounded transition-colors">
                      <input 
                        type="checkbox" 
                        checked={formData.donations.includes(d)}
                        onChange={() => handleFormDonationToggle(d)}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="text-gray-700">{d}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Horario</label>
                <input 
                  type="text" 
                  value={formData.hours}
                  onChange={e => setFormData({...formData, hours: e.target.value})}
                  className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="Ej. Lun-Vie 9am-4pm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Contacto</label>
                <input 
                  type="text" 
                  value={formData.contact}
                  onChange={e => setFormData({...formData, contact: e.target.value})}
                  className="w-full p-2.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  placeholder="Teléfono o Email"
                />
              </div>
              <button 
                type="submit"
                disabled={isGrounding}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isGrounding ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}
                {isGrounding ? 'Validando...' : 'Agregar al Mapa'}
              </button>
            </form>
          )}
        </section>

        {/* Filters Section */}
        {!isAdding && (
          <section className="animate-in fade-in duration-500">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-800 mb-4">
              <Filter size={16} className="text-indigo-600" />
              Filtros Rápidos
            </h3>
            
            <div className="space-y-6">
              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Por Organización</p>
                <div className="flex flex-wrap gap-2">
                  {ORG_TYPES.map(t => (
                    <button
                      key={t}
                      onClick={() => handleTypeToggle(t)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        activeFilters.types.includes(t)
                          ? 'bg-indigo-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-3">Por Donación</p>
                <div className="flex flex-wrap gap-2">
                  {DONATION_TYPES.map(d => (
                    <button
                      key={d}
                      onClick={() => handleDonationToggle(d)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        activeFilters.donations.includes(d)
                          ? 'bg-emerald-600 text-white shadow-md'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Marketplace Section */}
        <section className="bg-indigo-50 border border-indigo-100 p-5 rounded-2xl animate-in slide-in-from-left-4 duration-500">
          <h3 className="flex items-center gap-2 text-indigo-900 font-bold text-sm mb-3">
            <Sparkles size={18} className="text-indigo-600" />
            Donación de Objetos Personales
          </h3>
          <p className="text-indigo-800 text-[11px] leading-relaxed mb-4">
            “Las cosas que ya no utilizas pueden tener un segundo uso. En el siguiente apartado, ingresa los víveres o materiales que deseas donar y descubre en qué organizaciones puedes entregarlos.”
          </p>
          
          <div className="space-y-3">
            <div className="relative">
              <input 
                type="text"
                value={searchItem}
                onChange={(e) => findSuggestions(e.target.value)}
                placeholder="¿Qué quieres donar? (ej. ropa, arroz...)"
                className="w-full bg-white border border-indigo-200 rounded-xl py-2.5 pl-9 pr-4 text-xs font-medium focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
              />
              <Search className="absolute left-3 top-2.5 text-indigo-300" size={16} />
            </div>

            {suggestions.length > 0 && (
              <div className="space-y-2 animate-in fade-in duration-300">
                <p className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest pl-1">Sugerencias cercanas:</p>
                {suggestions.map((loc) => (
                  <div key={loc.id} className="bg-white p-3 rounded-xl border border-indigo-100 shadow-sm hover:shadow-md transition-all">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-[11px] font-bold text-indigo-900 leading-tight">{loc.name}</p>
                        <p className="text-[9px] text-gray-400 mt-1 line-clamp-1">{loc.address}</p>
                      </div>
                      {loc.mapsUrl && (
                        <a href={loc.mapsUrl} target="_blank" rel="noopener noreferrer" className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 transition-colors">
                          <Navigation size={12} />
                        </a>
                      )}
                    </div>
                    {userLocation && (
                      <p className="text-[9px] font-bold text-emerald-600 mt-1">
                        📍 A {calculateDistance(userLocation[0], userLocation[1], loc.lat, loc.lng).toFixed(1)} km de ti
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Rifa Section */}
        <section className="bg-amber-50 border border-amber-200 p-5 rounded-2xl">
          <h3 className="flex items-center gap-2 text-amber-900 font-bold text-sm mb-2">
            <Ticket size={18} className="text-amber-600" />
            🎟️ Rifa Solidaria
          </h3>
          <p className="text-amber-800 text-xs leading-relaxed">
            Por cada donación que reportes, recibirás un boleto para participar por premios de comercios locales. 
            <span className="block mt-2 font-semibold">Reporta tu donación en el mapa para participar.</span>
          </p>
        </section>

        {/* Admin Reports Section */}
        {isAdmin && reports.length > 0 && (
          <section className="animate-in slide-in-from-bottom-4 duration-500">
            <h3 className="flex items-center gap-2 text-sm font-bold text-gray-800 mb-4">
              <Package size={16} className="text-emerald-600" />
              Reportes de Donaciones ({reports.length})
            </h3>
            <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
              {reports.map((report) => (
                <div 
                  key={report.id} 
                  className={`bg-white border p-4 rounded-xl shadow-sm transition-all ${
                    report.status === 'approved' ? 'border-emerald-200 bg-emerald-50/30' : 
                    report.status === 'rejected' ? 'border-red-200 bg-red-50/30' : 'border-gray-100'
                  }`}
                >
                  <div className="flex justify-between items-start mb-2">
                    <p className="text-xs font-black text-indigo-900 uppercase tracking-tight">{report.locationName}</p>
                    <div className="flex flex-col items-end">
                      <span className="text-[9px] font-bold text-gray-400">{new Date(report.timestamp).toLocaleDateString()}</span>
                      <span className={`text-[8px] font-black uppercase mt-1 px-1.5 py-0.5 rounded ${
                        report.status === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                        report.status === 'rejected' ? 'bg-red-100 text-red-700' :
                        'bg-amber-100 text-amber-700'
                      }`}>
                        {report.status === 'approved' ? '✓ Aprobado' : 
                         report.status === 'rejected' ? '✕ Rechazado' : '⚡ Pendiente'}
                      </span>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-6 h-6 bg-indigo-100 rounded-full flex items-center justify-center text-[10px] font-bold text-indigo-700">
                      {report.userName[0]}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-700 leading-none">{report.userName}</p>
                      <p className="text-[9px] text-gray-400 leading-none mt-0.5">{report.userEmail}</p>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1">
                      {report.items.map((item, i) => (
                        <span key={i} className="bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full text-[9px] font-bold border border-indigo-100">
                          {item}
                        </span>
                      ))}
                    </div>
                    
                    {report.comment && (
                      <div className="bg-white/50 p-2 rounded-lg border border-gray-100 italic text-[10px] text-gray-600">
                        "{report.comment}"
                      </div>
                    )}

                    {report.evidenceUrl && (
                      <a 
                        href={report.evidenceUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 text-[10px] font-bold text-indigo-600 hover:text-indigo-800 transition-colors bg-white p-2 rounded-lg border border-indigo-50"
                      >
                        <ExternalLink size={12} />
                        VER EVIDENCIA FOTOGRÁFICA
                      </a>
                    )}

                    {isAdmin && report.status === 'pending' && (
                      <div className="flex gap-2 pt-2 border-t border-gray-100">
                        <button
                          disabled={updatingReportId === report.id}
                          onClick={() => handleUpdateStatus(report.id!, report.userEmail, 'approved')}
                          className="flex-grow flex items-center justify-center gap-1.5 bg-emerald-500 hover:bg-emerald-600 text-white py-2 rounded-lg text-[10px] font-black tracking-tight transition-all disabled:opacity-50"
                        >
                          <Check size={14} />
                          APROBAR
                        </button>
                        <button
                          disabled={updatingReportId === report.id}
                          onClick={() => handleUpdateStatus(report.id!, report.userEmail, 'rejected')}
                          className="flex items-center justify-center bg-red-100 hover:bg-red-200 text-red-600 px-3 rounded-lg transition-all disabled:opacity-50"
                        >
                          <XIcon size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="mt-auto p-6 border-t border-gray-100 text-center">
        <p className="text-[10px] text-gray-400 font-medium tracking-tight">
          © 2026 Mapa Solidario GDL • Hecho con ❤️ para la comunidad
        </p>
      </div>
    </div>
  );
};

export default Sidebar;
