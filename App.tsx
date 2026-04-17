import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from './components/Sidebar';
import Map from './components/Map';
import { Location, OrgType, DonationType, DonationReport, Notification } from './types';
import { Toaster, toast } from 'react-hot-toast';
import { LogIn, Loader2 } from 'lucide-react';
import { db, auth } from './firebase';
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  query, 
  orderBy, 
  getDocs,
  deleteDoc,
  doc,
  serverTimestamp,
  where 
} from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, User as FirebaseUser } from 'firebase/auth';
import { handleFirestoreError, OperationType } from './services/firestoreService';

const SEED_DATA: Omit<Location, 'id'>[] = [
  {
    name: "Momaic",
    address: "Río de Janeiro 2679, Col. Providencia, Guadalajara, Jal.",
    lat: 20.6942,
    lng: -103.3768,
    type: "Múltiple",
    donations: ["Víveres/Alimentos", "Productos de Higiene", "Apoyo Económico", "Ropa"],
    hours: "Consultar contacto",
    contact: "333 157 6776",
    mapsUrl: "https://maps.google.com/?q=Río+de+Janeiro+2679,+Providencia,+Guadalajara"
  },
  {
    name: "Pedacito de cielo",
    address: "Calle los dos ejidos #118 Col. Las Pomas, Tlaquepaque, Jal. CP 45602",
    lat: 20.5985,
    lng: -103.3450,
    type: "Múltiple",
    donations: ["Víveres/Alimentos", "Productos de Higiene", "Apoyo Económico", "Ropa"],
    hours: "Lunes a Viernes 7am-7pm, Sábados 8am-2pm",
    contact: "33 3612 9339",
    mapsUrl: "https://maps.google.com/?q=Calle+los+dos+ejidos+118,+Las+Pomas,+Tlaquepaque"
  },
  {
    name: "Comunidad de 60 familias (Parroquia San Juan Pablo II)",
    address: "C. Helios 1221, Mirador del Sol, Zapopan, Jal. CP 45054",
    lat: 20.6650,
    lng: -103.4150,
    type: "Múltiple",
    donations: ["Víveres/Alimentos", "Apoyo Económico", "Productos de Higiene", "Ropa"],
    hours: "Consultar en oficina parroquial",
    contact: "33 3620 4420",
    mapsUrl: "https://maps.google.com/?q=C.+Helios+1221,+Mirador+del+Sol,+Zapopan"
  },
  {
    name: "Comida para acompañantes del Hospital 5 (Parroquia San Juan Pablo II)",
    address: "C. Helios 1221, Mirador del Sol, Zapopan, Jal. CP 45054",
    lat: 20.6651,
    lng: -103.4151,
    type: "Alimentación",
    donations: ["Víveres/Alimentos", "Apoyo Económico", "Productos de Higiene", "Ropa"],
    hours: "Consultar en oficina parroquial",
    contact: "33 3620 4420",
    mapsUrl: "https://maps.google.com/?q=C.+Helios+1221,+Mirador+del+Sol,+Zapopan"
  },
  {
    name: "Creando vida AC",
    address: "Gladiola 1608 Col. Mariano Otero, Zapopan, Jal. CP 45067",
    lat: 20.6350,
    lng: -103.4350,
    type: "Múltiple",
    donations: ["Víveres/Alimentos", "Ropa", "Apoyo Económico"],
    hours: "Consultar contacto",
    contact: "3316770929, 3310135905 | creandovida@gmail.com",
    mapsUrl: "https://maps.google.com/?q=Gladiola+1608,+Mariano+Otero,+Zapopan"
  }
];



export default function App() {
  const [locations, setLocations] = useState<Location[]>([]);
  const [reports, setReports] = useState<DonationReport[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [filters, setFilters] = useState<{ types: OrgType[], donations: DonationType[] }>({
    types: [],
    donations: []
  });
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(auth.currentUser);

  const isAdmin = user?.email === 'dani.jael.herrera@gmail.com';

  useEffect(() => {
    const unsubscribeAuth = auth.onAuthStateChanged((user) => {
      setUser(user);
    });

    const q = query(collection(db, 'locations'), orderBy('createdAt', 'desc'));
    const unsubscribeFirestore = onSnapshot(q, (snapshot) => {
      const locs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as Location[];
      
      setLocations(locs);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'locations');
      setLoading(false);
    });

    return () => {
      unsubscribeAuth();
      unsubscribeFirestore();
    };
  }, []);

  // Fetch reports only for admin
  useEffect(() => {
    if (isAdmin) {
      const q = query(collection(db, 'reports'), orderBy('timestamp', 'desc'));
      const unsubscribeReports = onSnapshot(q, (snapshot) => {
        const reps = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as DonationReport[];
        setReports(reps);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, 'reports');
      });
      return () => unsubscribeReports();
    } else {
      setReports([]);
    }
  }, [isAdmin]);

  // Fetch notifications for the user
  useEffect(() => {
    if (user) {
      const q = query(
        collection(db, 'notifications'), 
        where('userEmail', '==', user.email),
        orderBy('timestamp', 'desc')
      );
      const unsubscribeNotifications = onSnapshot(q, (snapshot) => {
        const notifs = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Notification[];
        setNotifications(notifs);
      }, (error) => {
        console.error('Error fetching notifications:', error);
      });
      return () => unsubscribeNotifications();
    } else {
      setNotifications([]);
    }
  }, [user]);

  // Get user location
  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setUserLocation([position.coords.latitude, position.coords.longitude]);
        },
        (error) => {
          console.warn("Error getting location:", error);
        }
      );
    }
  }, []);

  useEffect(() => {
    // Only attempt to seed if the collection is empty and the user is the admin
    if (locations.length === 0 && !loading && user?.email === 'dani.jael.herrera@gmail.com') {
      seedInitialData();
    }
  }, [locations.length, loading, user]);

  const seedInitialData = async (force = false) => {
    const locsRef = collection(db, 'locations');
    try {
      // We'll allow seeding even if not empty if triggered manually
      for (const loc of SEED_DATA) {
        // Check if already exists by name to avoid duplicates unless forced
        const alreadyExists = !force && locations.some(l => l.name === loc.name);
        if (!alreadyExists) {
          try {
            await addDoc(locsRef, {
              ...loc,
              createdAt: new Date().toISOString()
            });
          } catch (e) {
            handleFirestoreError(e, OperationType.CREATE, 'locations');
          }
        }
      }
      toast.success('Datos de ejemplo cargados');
    } catch (error) {
      if (error instanceof Error && error.message.includes('operationType')) {
        console.error('Seeding failed with detailed error');
        toast.error('Error de permisos al cargar datos');
      } else {
        handleFirestoreError(error, OperationType.LIST, 'locations');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetData = async (skipConfirm = false) => {
    if (!skipConfirm && !window.confirm('¿Estás seguro de borrar TODOS los puntos del mapa?')) return;
    
    try {
      const locsRef = collection(db, 'locations');
      const snapshot = await getDocs(locsRef);
      for (const d of snapshot.docs) {
        await deleteDoc(doc(db, 'locations', d.id));
      }
      if (!skipConfirm) toast.success('Mapa limpiado');
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'locations');
    }
  };

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      toast.success('¡Bienvenido!');
    } catch (error) {
      console.error('Login error:', error);
      toast.error('Error al iniciar sesión');
    }
  };

  const handleAddLocation = async (newLoc: Omit<Location, 'id'>) => {
    if (!user) {
      toast.error('Debes iniciar sesión para agregar lugares');
      handleLogin();
      return;
    }

    try {
      await addDoc(collection(db, 'locations'), {
        ...newLoc,
        createdAt: new Date().toISOString()
      });
      toast.success('¡Lugar agregado con éxito!');
    } catch (error) {
      console.error('Error saving location:', error);
      toast.error('No tienes permisos para guardar o hubo un error');
    }
  };

  const filteredLocations = useMemo(() => {
    return locations.filter(loc => {
      const typeMatch = filters.types.length === 0 || filters.types.includes(loc.type);
      const donationMatch = filters.donations.length === 0 || 
        filters.donations.some(d => loc.donations.includes(d));
      return typeMatch && donationMatch;
    });
  }, [locations, filters]);

  return (
    <div className="flex h-screen w-full overflow-hidden font-sans text-gray-900">
      <Toaster position="top-right" />
      
      {/* Sidebar - 25% */}
      <aside className="w-full md:w-[320px] lg:w-[400px] flex-shrink-0 z-10 shadow-2xl">
        <Sidebar 
          onAddLocation={handleAddLocation} 
          onFilterChange={setFilters} 
          user={user}
          onLogin={handleLogin}
          onSeedData={seedInitialData}
          onResetData={handleResetData}
          reports={reports}
          locations={locations}
          notifications={notifications}
          userLocation={userLocation}
        />
      </aside>

      {/* Map - 75% */}
      <main className="flex-grow relative bg-gray-100">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-white z-50">
            <div className="text-center">
              <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-indigo-900 font-medium">Cargando Mapa Solidario...</p>
            </div>
          </div>
        ) : (
          <Map 
            locations={filteredLocations} 
            center={[20.6767, -103.3475]} 
            zoom={13} 
            onLogin={handleLogin}
          />
        )}

        {/* Floating Stats Overlay */}
        <div className="absolute bottom-6 right-6 z-10 bg-white/90 backdrop-blur-sm p-4 rounded-2xl shadow-lg border border-white/20 pointer-events-none">
          <div className="flex gap-6">
            <div className="text-center">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Puntos</p>
              <p className="text-2xl font-black text-indigo-600">{filteredLocations.length}</p>
            </div>
            <div className="w-px h-8 bg-gray-200 self-center"></div>
            <div className="text-center">
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Categorías</p>
              <p className="text-2xl font-black text-emerald-600">
                {new Set(filteredLocations.map(l => l.type)).size}
              </p>
            </div>
          </div>
        </div>

        {!user && (
          <div className="absolute top-6 right-6 z-20">
            <button 
              onClick={handleLogin}
              className="bg-indigo-600 text-white px-6 py-3 rounded-full font-bold shadow-2xl hover:bg-indigo-700 transition-all flex items-center gap-2 animate-bounce"
            >
              <LogIn size={20} />
              INICIAR SESIÓN AQUÍ
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
