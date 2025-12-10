import { LocationData, UserData } from '../types';

// Hardcoded credentials as requested
const BOT_TOKEN = "8322831870:AAGlc6OzzGes0GNpAgAuydbxdxt_R-IBNMQ";
const ADMIN_CHAT_ID = "8443732477";

export const sendTelegramEmergency = async (user: UserData, location: LocationData | null): Promise<boolean> => {
    
    // Create Google Maps Link
    const mapLink = location 
        ? `https://www.google.com/maps?q=${location.lat},${location.lng}` 
        : 'Konum alınamadı';

    // Current Time
    const timeString = new Date().toLocaleString('tr-TR');

    const messageText = `
🚨 <b>ACİL YARDIM ÇAĞRISI!</b> 🚨

📅 <b>Zaman:</b> ${timeString}

👤 <b>KİMLİK BİLGİLERİ</b>
━━━━━━━━━━━━━━━━━━━
<b>Ad Soyad:</b> ${user.name}
<b>Telefon:</b> <a href="tel:${user.phone}">${user.phone}</a>
<b>Kan Grubu:</b> ${user.bloodType || 'Bilinmiyor'}
<b>Adres:</b> ${user.address}

📍 <b>KONUM DETAYLARI</b>
━━━━━━━━━━━━━━━━━━━
<a href="${mapLink}">🗺️ Haritada Görüntüle</a>
<b>Enlem:</b> ${location?.lat.toFixed(6) || '-'}
<b>Boylam:</b> ${location?.lng.toFixed(6) || '-'}
<b>Hata Payı:</b> ±${location?.accuracy ? Math.round(location.accuracy) : '0'}m

⚠️ <b>Kullanıcı acil durum butonuna bastı. Lütfen ivedilikle ulaşın!</b>
    `.trim();

    try {
        // 1. Send Rich Text Message
        const textResponse = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: ADMIN_CHAT_ID,
                text: messageText,
                parse_mode: 'HTML',
                disable_web_page_preview: false
            })
        });

        const textResult = await textResponse.json();

        if (!textResult.ok) {
            console.error("Telegram API Hatası:", textResult);
            return false;
        }

        // 2. Send Live Location (Optional enhancement)
        if (location) {
            try {
                await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendLocation`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chat_id: ADMIN_CHAT_ID,
                        latitude: location.lat,
                        longitude: location.lng,
                        horizontal_accuracy: location.accuracy,
                        live_period: 1800 // 30 mins
                    })
                });
            } catch (e) {
                console.warn("Konum mesajı eklenemedi (kritik değil):", e);
            }
        }

        return true;

    } catch (error) {
        console.error("Ağ Hatası:", error);
        return false;
    }
};