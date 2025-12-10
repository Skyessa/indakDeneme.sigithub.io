import React, { useState, useEffect, useRef } from 'react';
import MapView from './components/MapView';
import OnboardingModal from './components/OnboardingModal';
import { UserData, LocationData, Tab, VideoContent, Earthquake } from './types';
import { sendTelegramEmergency } from './services/telegramService';
import { getRecentEarthquakes } from './services/earthquakeService';
import {
    requestNotificationPermission,
    sendEarthquakeNotification,
    isEarthquakeAlreadyNotified,
    markEarthquakeAsNotified,
    checkNotificationPermission
} from './services/notificationService';
import {
    Home, BookOpen, Settings,
    AlertCircle, MapPin,
    PhoneCall, ShieldAlert, ChevronRight, User as UserIcon, Activity, Bell, BellOff, Code
} from 'lucide-react';

const App: React.FC = () => {
    // --- State ---
    const [user, setUser] = useState<UserData | null>(null);
    const [location, setLocation] = useState<LocationData | null>(null);
    const [activeTab, setActiveTab] = useState<Tab>(Tab.HOME);
    const [showOnboarding, setShowOnboarding] = useState(true);
    const [isEmergencyLoading, setIsEmergencyLoading] = useState(false);

    // Video State
    const [videoCategory, setVideoCategory] = useState<'before' | 'during' | 'after'>('before');
    const [showVideoPopup, setShowVideoPopup] = useState(false);
    const [selectedVideo, setSelectedVideo] = useState<VideoContent | null>(null);

    // Earthquake State
    const [earthquakes, setEarthquakes] = useState<Earthquake[]>([]);
    const [isEarthquakeLoading, setIsEarthquakeLoading] = useState(false);
    const [showEarthquakes, setShowEarthquakes] = useState(false);
    const [notificationsEnabled, setNotificationsEnabled] = useState(false);

    // Developer Panel State
    const [isDeveloper, setIsDeveloper] = useState(false);
    const [showDevPanel, setShowDevPanel] = useState(false);
    const [devPassword, setDevPassword] = useState('');
    const [devSettings, setDevSettings] = useState({
        appTitle: 'Afet Yardım',
        openRouterKey: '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',
        telegramBot: '',
        telegramChat: '',
        apiEndpoint: 'https://openrouter.ai/api/v1/chat/completions'
    });

    // --- Effects ---

    // Load User
    useEffect(() => {
        const savedUser = localStorage.getItem('afet_user_data_v2');
        if (savedUser) {
            const userData = JSON.parse(savedUser);
            setUser(userData);
            setShowOnboarding(false);

            // Developer mode kontrolü - isim VE telefon kontrolü
            if (userData.name === 'AFAD123123AFAD' && userData.phone === '05074021675') {
                setIsDeveloper(true);
            } else {
                setIsDeveloper(false);
            }
        }
    }, []);

    // Track Location (iOS 16.6 WebView uyumlu)
    useEffect(() => {
        if (!navigator.geolocation) {
            console.warn('Konum servisi desteklenmiyor');
            return;
        }

        const success = (pos: GeolocationPosition) => {
            setLocation({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: pos.coords.accuracy
            });
            console.log('Konum alındı:', pos.coords.latitude, pos.coords.longitude);
        };

        const error = (err: GeolocationPositionError) => {
            console.warn("Konum hatası:", err.message, err.code);

            // iOS WebView için özel hata mesajları
            if (err.code === 1) { // PERMISSION_DENIED
                console.warn('⚠️ iOS Kullanıcıları: Ayarlar > Gizlilik > Konum Servisleri > Safari/WebView\'den konum iznini açın');
            }
        };

        // iOS için daha toleranslı ayarlar
        const options: PositionOptions = {
            enableHighAccuracy: true,
            timeout: 30000, // iOS için daha uzun timeout
            maximumAge: 30000 // iOS için cache kullanımı
        };

        // Initial quick fetch
        navigator.geolocation.getCurrentPosition(success, error, options);

        // Watch for updates (iOS için daha az sıklıkla)
        const watchId = navigator.geolocation.watchPosition(success, error, options);

        return () => navigator.geolocation.clearWatch(watchId);
    }, []);

    // Check notification permission on mount
    useEffect(() => {
        const permission = checkNotificationPermission();
        setNotificationsEnabled(permission.granted);
    }, []);

    // Load Earthquakes on mount and refresh every 2 minutes (deprem tespiti için daha sık kontrol)
    useEffect(() => {
        let previousEarthquakeId: string | null = null;

        const loadEarthquakes = async () => {
            setIsEarthquakeLoading(true);
            const newData = await getRecentEarthquakes();

            // Yeni deprem kontrolü ve bildirim gönderimi
            if (notificationsEnabled && newData.length > 0) {
                const latestEarthquake = newData[0];

                // 4.0 ve üzeri büyüklükte ve daha önce bildirim gönderilmemiş mi?
                if (
                    latestEarthquake.mag >= 4.0 &&
                    !isEarthquakeAlreadyNotified(latestEarthquake.earthquake_id) &&
                    previousEarthquakeId !== latestEarthquake.earthquake_id
                ) {
                    // Bildirim gönder
                    sendEarthquakeNotification(
                        latestEarthquake.mag,
                        latestEarthquake.location,
                        latestEarthquake.depth,
                        latestEarthquake.time
                    );

                    // Bildirimi işaretle
                    markEarthquakeAsNotified(latestEarthquake.earthquake_id);

                    console.log('🔔 Deprem bildirimi gönderildi:', latestEarthquake.location, latestEarthquake.mag);
                }

                // En son deprem ID'sini kaydet
                previousEarthquakeId = latestEarthquake.earthquake_id;
            }

            setEarthquakes(newData);
            setIsEarthquakeLoading(false);
        };

        loadEarthquakes();
        const interval = setInterval(loadEarthquakes, 2 * 60 * 1000); // 2 dakikada bir güncelle

        return () => clearInterval(interval);
    }, [notificationsEnabled]);

    // --- Handlers ---

    const handleSaveUser = (data: UserData) => {
        setUser(data);
        localStorage.setItem('afet_user_data_v2', JSON.stringify(data));
        setShowOnboarding(false);
    };

    const handleEmergency = async () => {
        if (!user) {
            setShowOnboarding(true);
            return;
        }
        
        if (!window.confirm("⚠️ DİKKAT: Konumunuz ve kimlik bilgileriniz yetkililerle paylaşılacak. Onaylıyor musunuz?")) return;

        setIsEmergencyLoading(true);
        
        // Send Telegram (Uses Hardcoded Admin Credentials)
        const success = await sendTelegramEmergency(user, location);
        
        // Clipboard Backup
        const mapLink = location ? `https://maps.google.com/?q=${location.lat},${location.lng}` : '';
        const textToCopy = `ACİL YARDIM!\nAd: ${user.name}\nTel: ${user.phone}\nKonum: ${mapLink}`;
        
        try {
            await navigator.clipboard.writeText(textToCopy);
        } catch (e) { /* Ignore clipboard errors */ }

        setIsEmergencyLoading(false);

        if (success) {
            alert('✅ YARDIM TALEBİNİZ İLETİLDİ!\n\nKonumunuz ve bilgileriniz merkeze gönderildi. Lütfen güvenli bir yerde bekleyin.');
        } else {
            alert('⚠️ İnternet bağlantısı sorunu!\n\nMesaj panoya kopyalandı. SMS uygulaması açılıyor...');
            if (location) {
                window.location.href = `sms:?body=${encodeURIComponent(textToCopy)}`;
            }
        }
    };

    const handleToggleNotifications = async () => {
        if (notificationsEnabled) {
            // Bildirimleri kapat
            setNotificationsEnabled(false);
        } else {
            // Bildirim izni iste
            const granted = await requestNotificationPermission();
            setNotificationsEnabled(granted);

            if (granted) {
                // Test bildirimi gönder
                new Notification('🔔 Deprem Bildirimleri Aktif', {
                    body: '4.0 ve üzeri büyüklükteki depremler için bildirim alacaksınız.',
                    icon: '/afet-icon.png'
                });
            } else {
                alert('Bildirim izni reddedildi. Tarayıcı ayarlarınızdan bildirimlere izin verebilirsiniz.');
            }
        }
    };

    const handleSaveDevSettings = () => {
        localStorage.setItem('dev_settings', JSON.stringify(devSettings));
        alert('✅ Ayarlar başarıyla kaydedildi!');
        setShowDevPanel(false);
        setDevPassword('');
    };

    // --- Components ---

    const VideoCard = ({ video }: { video: VideoContent }) => (
        <div
            onClick={() => {
                setSelectedVideo(video);
                setShowVideoPopup(true);
            }}
            className="bg-white p-3.5 rounded-xl border border-black/5 flex gap-3 cursor-pointer active:scale-[0.98] transition-all"
        >
            <div className="w-24 h-18 bg-[#F5F5F5] rounded-lg relative overflow-hidden shrink-0">
                <img
                    src={`https://img.youtube.com/vi/${video.url.split('v=')[1]?.split('&')[0] || ''}/0.jpg`}
                    onError={(e) => e.currentTarget.src = 'https://placehold.co/100x100?text=Video'}
                    alt="Video Thumbnail"
                    className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center pl-0.5 shadow-sm">
                        <div className="w-0 h-0 border-t-[5px] border-t-transparent border-l-[8px] border-l-[#DC0000] border-b-[5px] border-b-transparent" />
                    </div>
                </div>
            </div>
            <div className="flex-1 flex flex-col justify-center">
                <h4 className="font-semibold text-[#1A1A1A] text-sm leading-tight mb-1 line-clamp-2">{video.title}</h4>
                <p className="text-[#1A1A1A]/60 text-[11px] line-clamp-2 leading-relaxed">{video.description}</p>
            </div>
        </div>
    );

    // --- Render ---

    return (
        <div className="flex flex-col h-screen bg-[#FAFAFA] overflow-hidden max-w-md mx-auto relative font-sans">

            {/* Header - Apple Minimal */}
            <header className="bg-[#DC0000] px-5 py-3.5 flex justify-between items-center z-20 sticky top-0 border-b border-black/5">
                <div>
                    <h1 className="font-semibold text-lg text-white flex items-center gap-2.5 tracking-tight">
                        <ShieldAlert className="text-white w-5 h-5" strokeWidth={2.5} />
                        {devSettings.appTitle}
                    </h1>
                </div>
                <div className={`px-2.5 py-1 rounded-full text-[9px] font-semibold flex items-center gap-1.5 ${location ? 'bg-white/15 text-white' : 'bg-black/10 text-white/60'}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${location ? 'bg-white animate-pulse' : 'bg-white/40'}`} />
                    {location ? 'GPS' : '···'}
                </div>
            </header>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto relative scroll-smooth no-scrollbar">
                
                {/* --- HOME --- */}
                {activeTab === Tab.HOME && (
                    <div className="flex flex-col h-full">
                        {/* Map Area - Genişletilmiş */}
                        <div className="flex-1 relative mx-3 mt-3 mb-2 rounded-3xl overflow-hidden shadow-lg border border-slate-200 bg-slate-200 isolate transform-gpu">
                            <MapView location={location} />

                            {/* Location Overlay - Küçültülmüş */}
                            <div className="absolute top-3 right-3 z-[400]">
                                <button
                                    onClick={() => location && setLocation({...location})}
                                    className="bg-white/90 backdrop-blur-sm p-2 rounded-xl shadow-md text-slate-700 active:scale-95 transition-transform"
                                >
                                    <MapPin className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Earthquakes Panel - Bottom Right - Küçültülmüş */}
                            <div className="absolute bottom-3 right-3 z-[400] max-w-[260px]">
                                {!showEarthquakes ? (
                                    <button
                                        onClick={() => setShowEarthquakes(true)}
                                        className="bg-white/90 backdrop-blur-sm p-2 rounded-xl shadow-lg border border-orange-100 flex items-center gap-1.5 active:scale-95 transition-all hover:shadow-xl group"
                                    >
                                        <div className="w-7 h-7 bg-orange-100 rounded-full flex items-center justify-center">
                                            <Activity className="w-3.5 h-3.5 text-orange-600" />
                                        </div>
                                        <div className="text-left pr-1">
                                            <p className="text-[11px] font-bold text-slate-800 leading-tight">Depremler</p>
                                            <p className="text-[9px] text-slate-500">{earthquakes.length} kayıt</p>
                                        </div>
                                    </button>
                                ) : (
                                    <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-xl border border-orange-100 overflow-hidden max-h-[400px] flex flex-col">
                                        {/* Header */}
                                        <div className="bg-gradient-to-r from-orange-500 to-red-500 p-3 flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <Activity className="w-4 h-4 text-white" />
                                                <h3 className="text-sm font-bold text-white">Son Depremler</h3>
                                            </div>
                                            <button
                                                onClick={() => setShowEarthquakes(false)}
                                                className="text-white/80 hover:text-white text-xl leading-none"
                                            >
                                                ×
                                            </button>
                                        </div>

                                        {/* List */}
                                        <div className="overflow-y-auto max-h-[340px] p-2">
                                            {isEarthquakeLoading ? (
                                                <div className="flex items-center justify-center py-8">
                                                    <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
                                                </div>
                                            ) : earthquakes.length === 0 ? (
                                                <div className="text-center py-8 text-slate-500 text-xs">
                                                    Veri bulunamadı
                                                </div>
                                            ) : (
                                                <div className="space-y-1.5">
                                                    {earthquakes.map((eq) => (
                                                        <div
                                                            key={eq.earthquake_id}
                                                            className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 hover:bg-slate-100 transition-colors"
                                                        >
                                                            <div className="flex items-start justify-between gap-2 mb-1.5">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className={`text-xs font-black px-2 py-0.5 rounded-md ${
                                                                        eq.mag >= 5 ? 'bg-red-100 text-red-700' :
                                                                        eq.mag >= 4 ? 'bg-orange-100 text-orange-700' :
                                                                        eq.mag >= 3 ? 'bg-yellow-100 text-yellow-700' :
                                                                        'bg-green-100 text-green-700'
                                                                    }`}>
                                                                        {eq.mag.toFixed(1)}
                                                                    </span>
                                                                    {eq.time && eq.time !== '--:--' && (
                                                                        <span className="text-[10px] font-bold text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded">
                                                                            🕐 {eq.time}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                            <p className="text-xs font-semibold text-slate-700 leading-tight mb-1 line-clamp-2">
                                                                {eq.location}
                                                            </p>
                                                            <div className="flex items-center justify-between text-[9px] text-slate-400">
                                                                <span>📍 Derinlik: {eq.depth.toFixed(1)} km</span>
                                                                <span>📅 {eq.date}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Action Area - Kompakt */}
                        <div className="px-3 pb-4">
                            <button
                                onClick={handleEmergency}
                                disabled={isEmergencyLoading}
                                className={`w-full relative rounded-2xl p-5 transition-all active:scale-[0.98] ${isEmergencyLoading ? 'bg-[#1A1A1A] cursor-wait' : 'bg-[#DC0000]'}`}
                            >
                                <div className="flex items-center justify-center text-white gap-3">
                                    {isEmergencyLoading ? (
                                        <>
                                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            <span className="font-semibold text-sm">Gönderiliyor</span>
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle className="w-6 h-6" strokeWidth={2.5} />
                                            <div className="text-left">
                                                <h2 className="text-lg font-semibold tracking-tight">ACİL YARDIM</h2>
                                                <p className="text-white/70 text-[10px] font-medium">Konum Paylaş</p>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </button>

                            <button
                                className="w-full mt-2 bg-white p-3.5 rounded-xl border border-black/5 flex items-center justify-center gap-2 active:scale-[0.98] transition-all"
                                onClick={() => window.location.href = 'tel:112'}
                            >
                                <PhoneCall className="w-4 h-4 text-[#1A1A1A]" strokeWidth={2.5} />
                                <span className="font-semibold text-[#1A1A1A] text-xs">112 Acil Yardım</span>
                            </button>
                        </div>
                    </div>
                )}

                {/* --- EARTHQUAKES --- */}
                {activeTab === Tab.EARTHQUAKES && (
                    <div className="p-5 pb-24 min-h-full">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2">
                                <span className="text-3xl">🌍</span>
                                Son Depremler
                            </h2>
                            <span className="text-xs font-bold text-orange-600 bg-orange-50 px-3 py-1.5 rounded-full shadow-sm">{earthquakes.length} Kayıt</span>
                        </div>

                        {isEarthquakeLoading ? (
                            <div className="flex items-center justify-center py-20">
                                <div className="w-10 h-10 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
                            </div>
                        ) : earthquakes.length === 0 ? (
                            <div className="text-center py-20 text-slate-500 text-sm">
                                <Activity className="w-16 h-16 mx-auto mb-4 opacity-20" />
                                <p>Veri bulunamadı</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {earthquakes.map((eq) => (
                                    <div
                                        key={eq.earthquake_id}
                                        className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm hover:shadow-md transition-all"
                                    >
                                        <div className="flex items-start justify-between gap-3 mb-2">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className={`text-sm font-black px-2.5 py-1 rounded-lg ${
                                                    eq.mag >= 5 ? 'bg-red-100 text-red-700' :
                                                    eq.mag >= 4 ? 'bg-orange-100 text-orange-700' :
                                                    eq.mag >= 3 ? 'bg-yellow-100 text-yellow-700' :
                                                    'bg-green-100 text-green-700'
                                                }`}>
                                                    {eq.mag.toFixed(1)}
                                                </span>
                                                {eq.time && eq.time !== '--:--' && (
                                                    <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded-lg flex items-center gap-1">
                                                        🕐 {eq.time}
                                                    </span>
                                                )}
                                            </div>
                                            <span className="text-xs text-slate-400 font-medium whitespace-nowrap">
                                                📅 {eq.date}
                                            </span>
                                        </div>
                                        <p className="text-sm font-bold text-slate-800 leading-tight mb-2">
                                            {eq.location}
                                        </p>
                                        <div className="flex items-center gap-4 text-xs text-slate-500">
                                            <span className="flex items-center gap-1">
                                                📍 Derinlik: <span className="font-semibold text-slate-700">{eq.depth.toFixed(1)} km</span>
                                            </span>
                                            <span className="flex items-center gap-1">
                                                🌍 {eq.latitude.toFixed(3)}°, {eq.longitude.toFixed(3)}°
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* --- VIDEOS --- */}
                {activeTab === Tab.VIDEOS && (
                    <div className="p-5 pb-24 min-h-full">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-2xl font-black text-slate-800 flex items-center gap-2">
                                <span className="text-3xl">🎬</span>
                                Video Rehberi
                            </h2>
                            <span className="text-xs font-bold text-red-600 bg-red-50 px-3 py-1.5 rounded-full shadow-sm">6 Video</span>
                        </div>

                        <div className="flex p-1 bg-white border-2 border-slate-200 rounded-2xl mb-6 shadow-md">
                            {(['before', 'during', 'after'] as const).map(cat => (
                                <button
                                    key={cat}
                                    onClick={() => setVideoCategory(cat)}
                                    className={`flex-1 py-2.5 text-xs font-bold rounded-lg transition-all ${videoCategory === cat ? 'bg-red-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                                >
                                    {cat === 'before' ? 'Afet Öncesi' : cat === 'during' ? 'Afet Anı' : 'Afet Sonrası'}
                                </button>
                            ))}
                        </div>

                        <div className="space-y-3 animate-in slide-in-from-bottom-4 duration-500">
                            {videoCategory === 'before' && (
                                <>
                                    <VideoCard video={{ id: '1', title: 'Deprem Çantası Hazırlığı', description: 'Hayatta kalma çantası nasıl hazırlanır? İçine neler konulmalı?', duration: '', category: 'before', url: 'https://www.youtube.com/watch?v=K0keerAalYE' }} />
                                    <VideoCard video={{ id: '2', title: 'Evde Tehlike Avı', description: 'Eşyaların sabitlenmesi ve güvenli yaşam alanı oluşturma.', duration: '', category: 'before', url: 'https://www.youtube.com/watch?v=GOdT7qIQ_6k' }} />
                                    <VideoCard video={{ id: '3', title: 'Aile Farkındalık Eğitimi', description: 'Ailenizle toplanma ve iletişim planı yapın.', duration: '', category: 'before', url: 'https://www.youtube.com/watch?v=IPkQdDeW6Xg' }} />
                                </>
                            )}
                            {videoCategory === 'during' && (
                                <>
                                    <VideoCard video={{ id: '4', title: 'Çök - Kapan - Tutun', description: 'Deprem anında hayat kurtaran en önemli hareket.', duration: '', category: 'during', url: 'https://www.youtube.com/watch?v=oZeI0X40EEY&t=23s' }} />
                                </>
                            )}
                            {videoCategory === 'after' && (
                                <>
                                    <VideoCard video={{ id: '6', title: 'Toplanma Alanı', description: 'E-Devlet üzerinden size en yakın alanı bulun.', duration: '', category: 'after', url: 'https://www.youtube.com/watch?v=Zrq0DfB1ejQ' }} />
                                    <VideoCard video={{ id: '7', title: 'İlk 72 Saat', description: 'Afet sonrası kritik saatlerde yapılması gerekenler.', duration: '', category: 'after', url: 'https://www.youtube.com/watch?v=-bct5iAmZz0&t=23s' }} />
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* --- TRAINING (Eğitim Sekmesi - Şimdilik boş) --- */}
                {activeTab === Tab.TRAINING && (
                    <div className="p-5 pb-24 min-h-full flex flex-col items-center justify-center">
                        <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-10 rounded-3xl shadow-xl border-2 border-indigo-100 text-center max-w-sm">
                            <div className="w-24 h-24 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-3xl flex items-center justify-center mx-auto mb-5 shadow-lg">
                                <BookOpen className="w-12 h-12 text-white" />
                            </div>
                            <h3 className="text-2xl font-black text-slate-800 mb-3">Eğitim İçerikleri</h3>
                            <p className="text-sm text-slate-600 leading-relaxed mb-4">
                                Eğitim videoları çok yakında eklenecek. Bu bölümde afet eğitim içeriklerini bulabileceksiniz.
                            </p>
                            <div className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-100 rounded-full text-xs font-bold text-indigo-700">
                                <span className="animate-pulse">⏳</span>
                                Yakında...
                            </div>
                        </div>
                    </div>
                )}

                {/* --- SETTINGS --- */}
                {activeTab === Tab.SETTINGS && (
                    <div className="p-5 pb-24">
                        <h2 className="text-2xl font-black text-slate-800 mb-6 flex items-center gap-2">
                            <span className="text-3xl">⚙️</span>
                            Ayarlar
                        </h2>

                        {user && (
                            <div className="bg-gradient-to-br from-slate-50 to-white p-6 rounded-3xl shadow-lg border-2 border-slate-200 mb-6 relative overflow-hidden">
                                <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-red-100 to-orange-100 rounded-full -mr-16 -mt-16 opacity-50"></div>
                                <div className="flex items-center gap-4 relative z-10">
                                    <div className="w-16 h-16 bg-gradient-to-br from-red-500 to-orange-500 rounded-2xl flex items-center justify-center text-2xl font-black text-white shadow-lg">
                                        {user.name.charAt(0)}
                                    </div>
                                    <div>
                                        <h3 className="font-black text-slate-800 text-lg">{user.name}</h3>
                                        <p className="text-slate-500 text-xs font-semibold">{user.phone}</p>
                                    </div>
                                </div>
                                <div className="mt-5 pt-4 border-t-2 border-slate-200 grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-[10px] uppercase font-black text-slate-400">Kan Grubu</p>
                                        <p className="text-sm font-semibold text-slate-700">{user.bloodType || '-'}</p>
                                    </div>
                                    <div>
                                        <p className="text-[10px] uppercase font-bold text-slate-400">Adres</p>
                                        <p className="text-sm font-semibold text-slate-700 truncate">{user.address}</p>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="space-y-3">
                            <button
                                onClick={() => setShowOnboarding(true)}
                                className="w-full bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex items-center justify-between group active:scale-[0.98] transition-all"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center text-blue-600 group-hover:bg-blue-100 transition-colors">
                                        <UserIcon size={18} />
                                    </div>
                                    <span className="font-semibold text-slate-700 text-sm">Bilgilerimi Düzenle</span>
                                </div>
                                <ChevronRight size={18} className="text-slate-300" />
                            </button>

                            <button
                                onClick={handleToggleNotifications}
                                className="w-full bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex items-center justify-between group active:scale-[0.98] transition-all"
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                                        notificationsEnabled
                                            ? 'bg-orange-50 text-orange-600 group-hover:bg-orange-100'
                                            : 'bg-slate-50 text-slate-400 group-hover:bg-slate-100'
                                    }`}>
                                        {notificationsEnabled ? <Bell size={18} /> : <BellOff size={18} />}
                                    </div>
                                    <div className="text-left">
                                        <span className="font-semibold text-slate-700 text-sm block">Deprem Bildirimleri</span>
                                        <span className="text-[10px] text-slate-400">4.0+ büyüklükteki depremler</span>
                                    </div>
                                </div>
                                <div className={`w-11 h-6 rounded-full relative transition-all ${
                                    notificationsEnabled ? 'bg-orange-500' : 'bg-slate-200'
                                }`}>
                                    <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform ${
                                        notificationsEnabled ? 'translate-x-5' : 'translate-x-0.5'
                                    }`} />
                                </div>
                            </button>

                            {isDeveloper && (
                                <button
                                    onClick={() => setShowDevPanel(true)}
                                    className="w-full bg-gradient-to-r from-purple-500 to-indigo-600 p-4 rounded-xl shadow-md border border-purple-200 flex items-center justify-between group active:scale-[0.98] transition-all"
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/20 backdrop-blur-sm">
                                            <Code size={18} className="text-white" />
                                        </div>
                                        <div className="text-left">
                                            <span className="font-semibold text-white text-sm block">Developer Panel</span>
                                            <span className="text-[10px] text-purple-100">Sistem ayarları ve yapılandırma</span>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} className="text-white/80" />
                                </button>
                            )}
                        </div>
                        
                        <div className="mt-12 text-center">
                            <p className="text-xs text-slate-300 font-medium">Afet Yardım Pro v2.1</p>
                        </div>
                    </div>
                )}

            </main>

            {/* Navigation */}
            <nav className="bg-white border-t border-black/5 px-2 py-1 flex justify-between items-center safe-area-bottom z-30">
                <NavButton
                    active={activeTab === Tab.HOME}
                    onClick={() => setActiveTab(Tab.HOME)}
                    icon={<Home size={18} />}
                    label="Ana Sayfa"
                />
                <NavButton
                    active={activeTab === Tab.EARTHQUAKES}
                    onClick={() => setActiveTab(Tab.EARTHQUAKES)}
                    icon={<Activity size={18} />}
                    label="Depremler"
                />
                <NavButton
                    active={activeTab === Tab.VIDEOS}
                    onClick={() => setActiveTab(Tab.VIDEOS)}
                    icon={<BookOpen size={18} />}
                    label="Videolar"
                />
                <NavButton
                    active={activeTab === Tab.TRAINING}
                    onClick={() => setActiveTab(Tab.TRAINING)}
                    icon={<BookOpen size={18} />}
                    label="Eğitim"
                />
                <NavButton
                    active={activeTab === Tab.SETTINGS}
                    onClick={() => setActiveTab(Tab.SETTINGS)}
                    icon={<Settings size={18} />}
                    label="Ayarlar"
                />
            </nav>

            {/* Modals */}
            {showOnboarding && (
                <OnboardingModal
                    onSave={handleSaveUser}
                    initialData={user}
                />
            )}

            {/* Video Popup Modal */}
            {showVideoPopup && selectedVideo && (
                <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setShowVideoPopup(false)}>
                    <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
                        {/* Header */}
                        <div className="bg-gradient-to-r from-red-600 to-orange-600 p-4 text-white flex items-center justify-between">
                            <h3 className="font-bold text-lg">{selectedVideo.title}</h3>
                            <button
                                onClick={() => setShowVideoPopup(false)}
                                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                            >
                                <span className="text-xl">×</span>
                            </button>
                        </div>

                        {/* Video iframe */}
                        <div className="aspect-video bg-black">
                            <iframe
                                width="100%"
                                height="100%"
                                src={`https://www.youtube.com/embed/${selectedVideo.url.split('v=')[1]?.split('&')[0] || ''}`}
                                title={selectedVideo.title}
                                frameBorder="0"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                allowFullScreen
                                className="w-full h-full"
                            />
                        </div>

                        {/* Description */}
                        <div className="p-4 bg-slate-50">
                            <p className="text-sm text-slate-600">{selectedVideo.description}</p>
                            <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
                                <span className="flex items-center gap-1">
                                    📁 {selectedVideo.category === 'before' ? 'Afet Öncesi' : selectedVideo.category === 'during' ? 'Afet Anı' : 'Afet Sonrası'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Developer Panel Modal */}
            {showDevPanel && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-md w-full max-h-[80vh] overflow-hidden shadow-2xl animate-in slide-in-from-bottom-4 duration-300">
                        {/* Header */}
                        <div className="bg-gradient-to-r from-purple-600 to-indigo-600 p-6 text-white">
                            <div className="flex items-center justify-between mb-2">
                                <h2 className="text-2xl font-black">Developer Panel</h2>
                                <button
                                    onClick={() => {
                                        setShowDevPanel(false);
                                        setDevPassword('');
                                    }}
                                    className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors"
                                >
                                    <span className="text-xl">×</span>
                                </button>
                            </div>
                            <p className="text-purple-100 text-sm">Sistem ayarlarına erişim</p>
                        </div>

                        {/* Password Check */}
                        {devPassword !== '2023' ? (
                            <div className="p-6">
                                <label className="block text-sm font-bold text-slate-700 mb-2">
                                    🔐 Şifre Giriniz
                                </label>
                                <input
                                    type="password"
                                    value={devPassword}
                                    onChange={(e) => setDevPassword(e.target.value)}
                                    placeholder="Developer şifresi..."
                                    className="w-full px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-purple-500 focus:ring-4 focus:ring-purple-100 transition-all outline-none text-sm"
                                    onKeyPress={(e) => {
                                        if (e.key === 'Enter' && devPassword === '2023') {
                                            // Şifre doğru
                                        }
                                    }}
                                />
                                {devPassword && devPassword !== '2023' && (
                                    <p className="text-red-500 text-xs mt-2">❌ Hatalı şifre!</p>
                                )}
                            </div>
                        ) : (
                            <div className="p-6 overflow-y-auto max-h-[500px]">
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-2">APP TITLE</label>
                                        <input
                                            type="text"
                                            value={devSettings.appTitle}
                                            onChange={(e) => setDevSettings({...devSettings, appTitle: e.target.value})}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-2">OPENROUTER API KEY</label>
                                        <input
                                            type="text"
                                            value={devSettings.openRouterKey}
                                            onChange={(e) => setDevSettings({...devSettings, openRouterKey: e.target.value})}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                                        />
                                        <p className="text-[10px] text-slate-400 mt-1">Model: TNG R1T Chimera (free)</p>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-2">TELEGRAM BOT TOKEN</label>
                                        <input
                                            type="text"
                                            value={devSettings.telegramBot}
                                            onChange={(e) => setDevSettings({...devSettings, telegramBot: e.target.value})}
                                            placeholder="Telegram Bot Token"
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-2">API ENDPOINT</label>
                                        <input
                                            type="text"
                                            value={devSettings.apiEndpoint}
                                            onChange={(e) => setDevSettings({...devSettings, apiEndpoint: e.target.value})}
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm font-mono"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-2">DEPREM BÜYÜKLÜK FİLTRESİ</label>
                                        <input
                                            type="number"
                                            defaultValue="2.0"
                                            step="0.1"
                                            min="0"
                                            max="10"
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 mb-2">BİLDİRİM BÜYÜKLÜK SINIRI</label>
                                        <input
                                            type="number"
                                            defaultValue="4.0"
                                            step="0.1"
                                            min="0"
                                            max="10"
                                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm"
                                        />
                                    </div>

                                    <div className="pt-4">
                                        <button
                                            onClick={handleSaveDevSettings}
                                            className="w-full bg-gradient-to-r from-purple-600 to-indigo-600 text-white py-3 rounded-xl font-bold hover:shadow-lg transition-all active:scale-95"
                                        >
                                            💾 Değişiklikleri Kaydet
                                        </button>
                                    </div>

                                    <div className="pt-2">
                                        <button
                                            onClick={() => {
                                                localStorage.clear();
                                                window.location.reload();
                                            }}
                                            className="w-full bg-red-50 text-red-600 py-3 rounded-xl font-bold border-2 border-red-200 hover:bg-red-100 transition-all"
                                        >
                                            🗑️ Tüm Verileri Temizle
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

const NavButton = ({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: React.ReactNode, label: string }) => (
    <button
        onClick={onClick}
        className={`flex flex-col items-center gap-1 transition-all flex-1 py-2 ${active ? 'text-[#DC0000]' : 'text-[#1A1A1A]/40'}`}
    >
        {React.cloneElement(icon as React.ReactElement, { strokeWidth: active ? 2.5 : 2 })}
        <span className={`text-[9px] font-medium transition-all ${active ? 'opacity-100' : 'opacity-0'}`}>
            {label}
        </span>
    </button>
);

export default App;