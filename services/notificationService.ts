// Deprem Bildirim Servisi
// 4.0+ büyüklüğündeki depremler için push notification gönderir
// iOS 16.6 WebView uyumlu

export interface NotificationPermission {
    granted: boolean;
    denied: boolean;
    prompt: boolean;
}

// iOS WebView kontrolü
const isIOSWebView = (): boolean => {
    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua);
    const isWebView = !(/Safari/.test(ua)) || (/WebKit/.test(ua) && !(/Chrome|CriOS|OPiOS|FxiOS/.test(ua)));
    return isIOS && isWebView;
};

// iOS sürümünü al
const getIOSVersion = (): number => {
    const match = navigator.userAgent.match(/OS (\d+)_(\d+)_?(\d+)?/);
    if (match) {
        return parseInt(match[1], 10);
    }
    return 0;
};

// Bildirim iznini kontrol et
export const checkNotificationPermission = (): NotificationPermission => {
    // iOS WebView kontrolü
    if (isIOSWebView()) {
        console.log('iOS WebView tespit edildi - Bildirimler localStorage ile yönetiliyor');
        const enabled = localStorage.getItem('ios_notifications_enabled') === 'true';
        return { granted: enabled, denied: !enabled, prompt: !enabled };
    }

    if (!('Notification' in window)) {
        console.warn('Bu tarayıcı bildirimleri desteklemiyor');
        return { granted: false, denied: true, prompt: false };
    }

    return {
        granted: Notification.permission === 'granted',
        denied: Notification.permission === 'denied',
        prompt: Notification.permission === 'default'
    };
};

// Bildirim izni iste
export const requestNotificationPermission = async (): Promise<boolean> => {
    // iOS WebView için özel işlem
    if (isIOSWebView()) {
        console.log('iOS WebView: localStorage ile bildirimler aktif ediliyor');
        localStorage.setItem('ios_notifications_enabled', 'true');
        // iOS için yerel bildirim simülasyonu
        showIOSNotification(
            '🔔 Bildirimler Aktif',
            '4.0+ büyüklükteki depremler için uyarı alacaksınız'
        );
        return true;
    }

    if (!('Notification' in window)) {
        console.warn('Bu tarayıcı bildirimleri desteklemiyor');
        return false;
    }

    if (Notification.permission === 'granted') {
        return true;
    }

    if (Notification.permission === 'denied') {
        return false;
    }

    try {
        const permission = await Notification.requestPermission();
        return permission === 'granted';
    } catch (error) {
        console.error('Bildirim izni hatası:', error);
        return false;
    }
};

// iOS için görsel bildirim (Modal benzeri)
const showIOSNotification = (title: string, body: string, duration: number = 5000): void => {
    const notifDiv = document.createElement('div');
    notifDiv.style.cssText = `
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
        padding: 16px 20px;
        border-radius: 16px;
        box-shadow: 0 10px 40px rgba(0,0,0,0.3);
        z-index: 9999;
        max-width: 90%;
        animation: slideDown 0.3s ease-out;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    `;

    notifDiv.innerHTML = `
        <div style="font-weight: bold; font-size: 14px; margin-bottom: 4px;">${title}</div>
        <div style="font-size: 12px; opacity: 0.9;">${body}</div>
    `;

    // Animasyon ekle
    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideDown {
            from {
                transform: translateX(-50%) translateY(-100%);
                opacity: 0;
            }
            to {
                transform: translateX(-50%) translateY(0);
                opacity: 1;
            }
        }
    `;
    document.head.appendChild(style);

    document.body.appendChild(notifDiv);

    // Titreşim (iOS destekliyorsa)
    if ('vibrate' in navigator) {
        navigator.vibrate([200, 100, 200]);
    }

    // Ses çal
    playAlertSound();

    setTimeout(() => {
        notifDiv.style.animation = 'slideDown 0.3s ease-out reverse';
        setTimeout(() => {
            document.body.removeChild(notifDiv);
        }, 300);
    }, duration);
};

// Deprem bildirimi gönder
export const sendEarthquakeNotification = (
    magnitude: number,
    location: string,
    depth: number,
    time: string
): void => {
    // Büyüklüğe göre emoji ve öncelik
    let icon = '🟡';
    let urgency: string = 'medium';

    if (magnitude >= 5.0) {
        icon = '🔴';
        urgency = 'high';
    } else if (magnitude >= 4.5) {
        icon = '🟠';
        urgency = 'medium-high';
    }

    const title = `${icon} ${magnitude.toFixed(1)} Büyüklüğünde Deprem!`;
    const body = `${location}\nDerinlik: ${depth.toFixed(1)} km\nSaat: ${time}`;

    // iOS WebView için özel bildirim
    if (isIOSWebView()) {
        const enabled = localStorage.getItem('ios_notifications_enabled') === 'true';
        if (!enabled) {
            console.warn('iOS Bildirimleri kapalı');
            return;
        }

        showIOSNotification(title, body, magnitude >= 5.0 ? 8000 : 5000);
        return;
    }

    // Standart tarayıcı bildirimi
    if (!('Notification' in window) || Notification.permission !== 'granted') {
        console.warn('Bildirim gönderilemedi: İzin verilmemiş');
        return;
    }

    try {
        const notification = new Notification(title, {
            body: body,
            icon: '/afet-icon.png',
            badge: '/afet-badge.png',
            tag: urgency,
            requireInteraction: magnitude >= 5.0,
            vibrate: magnitude >= 5.0 ? [200, 100, 200, 100, 200] : [200, 100, 200],
            silent: false,
            timestamp: Date.now(),
            data: {
                magnitude,
                location,
                depth,
                time
            }
        });

        notification.onclick = () => {
            window.focus();
            notification.close();
        };

        if (magnitude >= 5.0) {
            playAlertSound();
        }

    } catch (error) {
        console.error('Bildirim gönderme hatası:', error);
    }
};

// Uyarı sesi çal (isteğe bağlı)
const playAlertSound = () => {
    try {
        // Web Audio API ile basit bir uyarı tonu
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.value = 800; // Hz
        oscillator.type = 'sine';

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.5);
    } catch (error) {
        console.warn('Ses çalınamadı:', error);
    }
};

// Son bildirilen depremleri takip et (tekrar bildirim göndermemek için)
const NOTIFIED_EARTHQUAKES_KEY = 'notified_earthquakes';
const MAX_STORED_NOTIFICATIONS = 50;

export const isEarthquakeAlreadyNotified = (earthquakeId: string): boolean => {
    try {
        const stored = localStorage.getItem(NOTIFIED_EARTHQUAKES_KEY);
        if (!stored) return false;

        const notifiedIds: string[] = JSON.parse(stored);
        return notifiedIds.includes(earthquakeId);
    } catch (error) {
        console.error('Bildirim kontrolü hatası:', error);
        return false;
    }
};

export const markEarthquakeAsNotified = (earthquakeId: string): void => {
    try {
        const stored = localStorage.getItem(NOTIFIED_EARTHQUAKES_KEY);
        let notifiedIds: string[] = stored ? JSON.parse(stored) : [];

        if (!notifiedIds.includes(earthquakeId)) {
            notifiedIds.unshift(earthquakeId);

            // Maksimum 50 kayıt tut
            if (notifiedIds.length > MAX_STORED_NOTIFICATIONS) {
                notifiedIds = notifiedIds.slice(0, MAX_STORED_NOTIFICATIONS);
            }

            localStorage.setItem(NOTIFIED_EARTHQUAKES_KEY, JSON.stringify(notifiedIds));
        }
    } catch (error) {
        console.error('Bildirim kaydetme hatası:', error);
    }
};

// Tüm bildirim geçmişini temizle
export const clearNotificationHistory = (): void => {
    try {
        localStorage.removeItem(NOTIFIED_EARTHQUAKES_KEY);
    } catch (error) {
        console.error('Bildirim geçmişi temizleme hatası:', error);
    }
};
