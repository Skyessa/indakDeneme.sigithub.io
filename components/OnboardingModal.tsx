import React, { useState } from 'react';
import { UserData } from '../types';
import { Save, User, Phone, MapPin, Activity } from 'lucide-react';

interface Props {
    onSave: (data: UserData) => void;
    initialData?: UserData | null;
}

const OnboardingModal: React.FC<Props> = ({ onSave, initialData }) => {
    const [formData, setFormData] = useState<UserData>(initialData || {
        name: '',
        phone: '',
        address: '',
        bloodType: ''
    });

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (formData.name && formData.phone && formData.address) {
            onSave(formData);
        } else {
            // Browser validation will handle this mostly, but just in case
            const form = e.target as HTMLFormElement;
            form.reportValidity();
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-sm p-4 animate-in fade-in duration-500">
            <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                <div className="bg-gradient-to-r from-red-600 to-red-500 p-8 text-white text-center relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
                    <h2 className="text-3xl font-black tracking-tight relative z-10">Hoş Geldiniz</h2>
                    <p className="text-red-100 text-sm mt-2 relative z-10 font-medium">Acil durumda size ulaşabilmemiz için<br/>lütfen bilgilerinizi tamamlayın.</p>
                </div>

                <div className="p-6 overflow-y-auto">
                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-500 uppercase ml-1 flex items-center gap-1">
                                <User size={12} /> Ad Soyad
                            </label>
                            <input
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-red-500 focus:border-red-500 focus:outline-none transition-all font-medium text-slate-800 placeholder:text-slate-400"
                                placeholder="Örn: Ahmet Yılmaz"
                                required
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-500 uppercase ml-1 flex items-center gap-1">
                                <Phone size={12} /> Telefon Numarası
                            </label>
                            <input
                                name="phone"
                                type="tel"
                                value={formData.phone}
                                onChange={handleChange}
                                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-red-500 focus:border-red-500 focus:outline-none transition-all font-medium text-slate-800 placeholder:text-slate-400"
                                placeholder="05XX XXX XX XX"
                                required
                            />
                        </div>

                        <div className="flex gap-3">
                             <div className="space-y-1.5 flex-1">
                                <label className="text-xs font-bold text-slate-500 uppercase ml-1 flex items-center gap-1">
                                    <Activity size={12} /> Kan Grubu
                                </label>
                                <select
                                    name="bloodType"
                                    value={formData.bloodType}
                                    onChange={handleChange}
                                    className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-red-500 focus:border-red-500 focus:outline-none transition-all font-medium text-slate-800 appearance-none"
                                >
                                    <option value="">Seçiniz</option>
                                    <option value="A Rh+">A Rh+</option>
                                    <option value="A Rh-">A Rh-</option>
                                    <option value="B Rh+">B Rh+</option>
                                    <option value="B Rh-">B Rh-</option>
                                    <option value="AB Rh+">AB Rh+</option>
                                    <option value="AB Rh-">AB Rh-</option>
                                    <option value="0 Rh+">0 Rh+</option>
                                    <option value="0 Rh-">0 Rh-</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-500 uppercase ml-1 flex items-center gap-1">
                                <MapPin size={12} /> Adres / Konum
                            </label>
                            <input
                                name="address"
                                value={formData.address}
                                onChange={handleChange}
                                className="w-full px-4 py-3.5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-red-500 focus:border-red-500 focus:outline-none transition-all font-medium text-slate-800 placeholder:text-slate-400"
                                placeholder="İl, İlçe, Mahalle detayı..."
                                required
                            />
                        </div>

                        <button type="submit" className="w-full bg-gradient-to-r from-red-600 to-red-500 hover:from-red-700 hover:to-red-600 active:scale-[0.98] text-white font-bold py-4 rounded-2xl shadow-lg shadow-red-200 transition-all flex items-center justify-center gap-2 mt-6">
                            <Save className="w-5 h-5" />
                            Kaydet ve Başla
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default OnboardingModal;