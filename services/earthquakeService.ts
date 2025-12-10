// AFAD Deprem API Servisi
// Türkiye'deki son depremleri çeker

export interface EarthquakeData {
    earthquake_id: string;
    mag: number;
    location: string;
    date: string;
    time: string;
    depth: number;
    latitude: number;
    longitude: number;
}

export const getRecentEarthquakes = async (): Promise<EarthquakeData[]> => {
    try {
        // AFAD resmi API endpoint'leri (sırayla deneyeceğiz)
        const endpoints = [
            'https://deprem.afad.gov.tr/EventData/GetLast100Event',
            'https://deprem.afad.gov.tr/apiv2/event/filter?start=0&end=100',
            'https://api.orhanaydogdu.com.tr/deprem/kandilli/live'
        ];

        let data: any = null;
        let usedEndpoint = '';

        // Her endpoint'i sırayla dene
        for (const endpoint of endpoints) {
            try {
                console.log('Deneniyor:', endpoint);

                const response = await fetch(endpoint, {
                    method: 'GET',
                    headers: {
                        'Accept': 'application/json',
                        'Content-Type': 'application/json'
                    }
                });

                if (response.ok) {
                    const json = await response.json();
                    if (json && (Array.isArray(json) || json.result || json.data)) {
                        data = json;
                        usedEndpoint = endpoint;
                        console.log('Başarılı endpoint:', endpoint);
                        // İlk depremin ham verisini göster (debug için)
                        if (Array.isArray(json) && json.length > 0) {
                            console.log('İlk deprem örneği:', json[0]);
                        } else if (json.result && json.result.length > 0) {
                            console.log('İlk deprem örneği:', json.result[0]);
                        } else if (json.data && json.data.length > 0) {
                            console.log('İlk deprem örneği:', json.data[0]);
                        }
                        break;
                    }
                }
            } catch (err) {
                console.warn(`${endpoint} başarısız:`, err);
                continue;
            }
        }

        if (!data) {
            throw new Error('Hiçbir endpoint\'ten veri alınamadı');
        }

        // Veriyi normalize et (farklı API formatları için)
        let earthquakes: any[] = [];

        if (Array.isArray(data)) {
            earthquakes = data;
        } else if (data.result && Array.isArray(data.result)) {
            earthquakes = data.result;
        } else if (data.data && Array.isArray(data.data)) {
            earthquakes = data.data;
        }

        // Kandilli API formatı için özel işlem
        if (usedEndpoint.includes('kandilli')) {
            const filtered = earthquakes
                .filter((eq: any) => {
                    const mag = parseFloat(eq.mag || eq.ml || 0);
                    return mag >= 2.0;
                })
                .slice(0, 20)
                .map((eq: any) => ({
                    earthquake_id: eq._id || eq.earthquake_id || String(Math.random()),
                    mag: parseFloat(eq.mag || eq.ml || 0),
                    location: eq.title || eq.location_properties?.closestCity || eq.location || 'Bilinmiyor',
                    date: eq.date ? new Date(eq.date).toLocaleDateString('tr-TR') : new Date().toLocaleDateString('tr-TR'),
                    time: eq.date ? new Date(eq.date).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '',
                    depth: parseFloat(eq.depth || eq.depth_km || 0),
                    latitude: parseFloat(eq.geojson?.coordinates?.[1] || eq.lat || eq.latitude || 0),
                    longitude: parseFloat(eq.geojson?.coordinates?.[0] || eq.lng || eq.longitude || 0)
                }));
            return filtered;
        }

        // AFAD API formatı için işlem
        const filtered = earthquakes
            .filter((eq: any) => {
                const mag = parseFloat(eq.mag || eq.ml || eq.magnitude || 0);
                return mag >= 2.0;
            })
            .slice(0, 20)
            .map((eq: any) => {
                // Tarih ve saat parse et
                let dateStr = '';
                let timeStr = '';

                if (eq.date && eq.hour) {
                    // AFAD formatı: "2023.12.25" ve "14:30:45"
                    const dateParts = eq.date.split('.');
                    if (dateParts.length === 3) {
                        dateStr = `${dateParts[2]}.${dateParts[1]}.${dateParts[0]}`;
                    }
                    timeStr = eq.hour.substring(0, 5); // "14:30"
                } else if (eq.date_time || eq.dateTime || eq.datetime) {
                    // Tek bir datetime alanı varsa
                    const dt = new Date(eq.date_time || eq.dateTime || eq.datetime);
                    dateStr = dt.toLocaleDateString('tr-TR');
                    timeStr = dt.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                } else if (eq.eventDate) {
                    const d = new Date(eq.eventDate);
                    dateStr = d.toLocaleDateString('tr-TR');
                    timeStr = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                } else if (eq.tarih && eq.saat) {
                    // Türkçe alan isimleri
                    dateStr = eq.tarih;
                    timeStr = eq.saat;
                } else if (eq.time || eq.timestamp) {
                    // Timestamp varsa
                    const ts = new Date(eq.time || eq.timestamp);
                    dateStr = ts.toLocaleDateString('tr-TR');
                    timeStr = ts.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
                } else {
                    // Fallback
                    dateStr = new Date().toLocaleDateString('tr-TR');
                    timeStr = '--:--';
                }

                // Eğer timeStr hala boşsa
                if (!timeStr || timeStr === '') {
                    timeStr = '--:--';
                }

                return {
                    earthquake_id: eq.eventID || eq.earthquakeId || eq.id || String(Math.random()),
                    mag: parseFloat(eq.mag || eq.ml || eq.magnitude || 0),
                    location: eq.location || eq.province || eq.city || eq.title || 'Bilinmiyor',
                    date: dateStr,
                    time: timeStr,
                    depth: parseFloat(eq.depth || eq.gelenKonum?.[2] || 0),
                    latitude: parseFloat(eq.latitude || eq.lat || eq.gelenKonum?.[0] || 0),
                    longitude: parseFloat(eq.longitude || eq.lng || eq.gelenKonum?.[1] || 0)
                };
            });

        console.log(`${filtered.length} deprem verisi işlendi`);
        return filtered;

    } catch (error) {
        console.error('Deprem verisi hatası:', error);
        // Hata durumunda boş array dön
        return [];
    }
};
