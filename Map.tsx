import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import { Location, ORG_ICONS, DonationType, DonationReport } from '../types';
import { Package, MessageSquare, Send, X, Navigation, Camera, Image as ImageIcon } from 'lucide-react';
import { auth, db, storage } from '../firebase';
import { collection, addDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { toast } from 'react-hot-toast';

// Fix for default marker icons in Leaflet with React
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

const DefaultIcon = L.icon({
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

interface MapProps {
  locations: Location[];
  center: [number, number];
  zoom: number;
  onLogin: () => void;
}

function ChangeView({ center, zoom }: { center: [number, number]; zoom: number }) {
  const map = useMap();
  map.setView(center, zoom);
  return null;
}

const Map: React.FC<MapProps> = ({ locations, center, zoom, onLogin }) => {
  const [reportingLocation, setReportingLocation] = useState<Location | null>(null);
  const [reportData, setReportData] = useState({
    items: [] as DonationType[],
    comment: ''
  });
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('La imagen es demasiado grande (máximo 5MB)');
        return;
      }
      setEvidenceFile(file);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const createCustomIcon = (type: string) => {
    const emoji = ORG_ICONS[type as keyof typeof ORG_ICONS] || '📍';
    return L.divIcon({
      html: `<div class="flex items-center justify-center w-10 h-10 bg-white rounded-full border-2 border-indigo-600 shadow-lg text-2xl">${emoji}</div>`,
      className: 'custom-div-icon',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) {
      toast.error('Debes iniciar sesión para reportar una donación');
      onLogin();
      return;
    }

    if (reportData.items.length === 0) {
      toast.error('Selecciona al menos un artículo donado');
      return;
    }

    if (!evidenceFile) {
      toast.error('Debes adjuntar una foto como evidencia');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Upload Image to Storage
      const storageRef = ref(storage, `reports/photos/${Date.now()}_${evidenceFile.name}`);
      const uploadResult = await uploadBytes(storageRef, evidenceFile);
      const downloadUrl = await getDownloadURL(uploadResult.ref);

      // 2. Create Firestore Document
      const report: Omit<DonationReport, 'id'> = {
        locationId: reportingLocation!.id || 'unknown',
        locationName: reportingLocation!.name,
        userEmail: auth.currentUser.email || 'Anónimo',
        userName: auth.currentUser.displayName || 'Usuario',
        items: reportData.items,
        comment: reportData.comment,
        evidenceUrl: downloadUrl,
        status: 'pending',
        timestamp: new Date().toISOString()
      };

      await addDoc(collection(db, 'reports'), report);
      toast.success('¡Donación reportada con éxito! Espera la aprobación para tu boleto de rifa.');
      setReportingLocation(null);
      setReportData({ items: [], comment: '' });
      setEvidenceFile(null);
      setPreviewUrl(null);
    } catch (error) {
      console.error('Error reporting donation:', error);
      toast.error('Hubo un error al enviar el reporte');
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleItem = (item: DonationType) => {
    setReportData(prev => ({
      ...prev,
      items: prev.items.includes(item)
        ? prev.items.filter(i => i !== item)
        : [...prev.items, item]
    }));
  };

  return (
    <div className="w-full h-full relative">
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={true} className="z-0">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <ChangeView center={center} zoom={zoom} />
        {locations.map((loc, idx) => (
          <Marker 
            key={loc.id || idx} 
            position={[loc.lat, loc.lng]}
            icon={createCustomIcon(loc.type)}
          >
            <Popup>
              <div className="p-2 min-w-[200px]">
                <h3 className="font-bold text-lg text-indigo-900 mb-1">{loc.name}</h3>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-sm bg-indigo-100 text-indigo-700 px-2 py-0.5 rounded-full font-medium">
                    {loc.type}
                  </span>
                </div>
                <div className="space-y-2 text-sm text-gray-700 mb-4">
                  <p><strong>📍 Dirección:</strong> {loc.address}</p>
                  <p><strong>🎁 Acepta:</strong> {loc.donations.join(', ')}</p>
                  <p><strong>⏰ Horario:</strong> {loc.hours}</p>
                  <p><strong>📞 Contacto:</strong> {loc.contact}</p>
                </div>

                <div className="flex flex-col gap-2">
                  {loc.mapsUrl && (
                    <a 
                      href={loc.mapsUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 bg-indigo-600 text-white py-2 px-4 rounded-lg text-xs font-bold hover:bg-indigo-700 transition-all shadow-sm"
                    >
                      <Navigation size={14} />
                      CÓMO LLEGAR
                    </a>
                  )}
                  <button 
                    onClick={() => setReportingLocation(loc)}
                    className="flex items-center justify-center gap-2 bg-emerald-500 text-white py-2 px-4 rounded-lg text-xs font-bold hover:bg-emerald-600 transition-all shadow-sm"
                  >
                    <Package size={14} />
                    REPORTAR DONACIÓN
                  </button>
                </div>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>

      {/* Report Modal */}
      {reportingLocation && (
        <div className="absolute inset-0 z-[2000] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-emerald-500 p-4 text-white flex justify-between items-center">
              <div>
                <h3 className="font-bold text-lg">Reportar Donación</h3>
                <p className="text-xs opacity-90">{reportingLocation.name}</p>
              </div>
              <button onClick={() => setReportingLocation(null)} className="p-1 hover:bg-white/20 rounded-full transition-all">
                <X size={24} />
              </button>
            </div>
            
            <form onSubmit={handleReportSubmit} className="p-6 space-y-6">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">
                  ¿Qué artículos donaste?
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {reportingLocation.donations.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleItem(d)}
                      className={`flex items-center gap-2 p-3 rounded-xl border-2 text-xs font-bold transition-all text-left ${
                        reportData.items.includes(d)
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700'
                          : 'border-gray-100 bg-gray-50 text-gray-400 hover:border-gray-200'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        reportData.items.includes(d) ? 'border-emerald-500 bg-emerald-500' : 'border-gray-300'
                      }`}>
                        {reportData.items.includes(d) && <div className="w-1.5 h-1.5 bg-white rounded-full" />}
                      </div>
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Comentario (Opcional)
                </label>
                <div className="relative">
                  <MessageSquare className="absolute left-3 top-3 text-gray-400" size={18} />
                  <textarea
                    value={reportData.comment}
                    onChange={(e) => setReportData(prev => ({ ...prev, comment: e.target.value }))}
                    className="w-full bg-gray-50 border-2 border-gray-100 rounded-xl py-3 pl-10 pr-4 text-sm focus:border-emerald-500 focus:bg-white transition-all outline-none min-h-[80px] resize-none"
                    placeholder="Ej: Dejé 2 bolsas de arroz y ropa de niño..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                  Evidencia Fotográfica (Obligatorio)
                </label>
                <div 
                  className={`relative flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-4 transition-all ${
                    previewUrl ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 bg-gray-50 hover:border-gray-300'
                  }`}
                >
                  {previewUrl ? (
                    <div className="relative w-full aspect-video rounded-lg overflow-hidden group">
                      <img src={previewUrl} alt="Vista previa" className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                        <Camera className="text-white" size={32} />
                      </div>
                      <input 
                        type="file" 
                        accept="image/*" 
                        capture="environment"
                        onChange={handleFileChange}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2 py-4">
                      <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center text-gray-500">
                        <Camera size={24} />
                      </div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Toca para tomar foto o elegir archivo</p>
                      <input 
                        type="file" 
                        accept="image/*" 
                        capture="environment"
                        onChange={handleFileChange}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </div>
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-emerald-500 hover:bg-emerald-600 text-white py-4 rounded-xl font-bold shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmitting ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Send size={18} />
                )}
                ENVIAR REPORTE DE DONACIÓN
              </button>
              
              <p className="text-[10px] text-center text-gray-400 font-medium">
                Este reporte será validado para la Rifa Solidaria.
              </p>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Map;
