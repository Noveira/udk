# Sugar Nova

Modern, bağımsız ve tamamen statik bir **match-3** web oyunu. Harici kütüphane, CDN veya sunucu gerektirmez.

## Özellikler

- 30 bölümlük dikey bölüm haritası
- Kilit açma + 1/2/3 yıldız ilerleme sistemi
- Skor, şeker toplama ve zincir reaksiyon hedefleri
- Yan yana sürükleme veya iki şekere dokunarak swap
- Cascade/combo sistemi
- 4'lü eşleşmede satır/sütun özel şekeri
- 5'li eşleşme ve kesişimlerde Color Bomb
- Parçacık, pop, drop, geçiş ve combo animasyonları
- Web Audio API ile harici dosyasız ses efektleri ve hafif müzik
- Mobil / masaüstü responsive arayüz
- localStorage ile ilerleme kaydı
- PWA manifest + service worker ile offline oynama
- Install butonu desteklenen tarayıcılarda otomatik görünür

## Lokal çalıştırma

Service Worker nedeniyle dosyayı doğrudan `file://` ile açmak yerine küçük bir lokal sunucu kullanın:

```bash
python -m http.server 8080
```

Sonra `http://localhost:8080` adresini açın.

## GitHub Pages

1. Bu klasörün içeriğini GitHub repo'nun kök dizinine yükleyin.
2. GitHub'da **Settings → Pages** bölümünü açın.
3. **Deploy from a branch** seçin.
4. Branch olarak `main`, klasör olarak `/ (root)` seçin.
5. Save.

Site ilk ziyaret sonrası gerekli dosyaları cache'ler ve sonraki açılışlarda offline çalışabilir.

## Telif / isimlendirme

Bu proje Candy Crush kaynak kodunu, tasarımını veya varlıklarını kopyalamaz. Match-3 türünden ilham alan özgün bir demo/oyundur.
