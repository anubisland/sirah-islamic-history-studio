# السيرة النبوية والشمائل والتاريخ الإسلامي (`sirah-islamic-history-studio`)

تطبيق ويب تقدمي (PWA) تفاعلي هادئ باللغة العربية (`dir="rtl"`) لدراسة **السيرة النبوية والمغازي، والشمائل المحمدية ﷺ، والتاريخ الإسلامي ومراحل الأمة، والدروس والعبر التطبيقية** على منهج أهل السنة والجماعة — ضمن منظومة **Anubisland**.

## المزايا الرئيسة
- **تصميم هادئ متناسق:** ترويسة إسلامية مقوسة بزخارف هندسية وتدرجات زمردية وذهبية، وقائمة تنقل سفلية ثابتة، وبطاقات ملونة بألوان باستيل مريحة للعين (مع الوضعين النهاري والليلي وتكبير الخط).
- **الأركان الأربعة والدروس التأصيلية:** 16 درساً موثقاً بالآيات والأحاديث وكلام أهل العلم والخطوات التطبيقية.
- **الخط الزمني التفاعلي ومستكشف العصور:** 18 محطة تاريخية قابلة للتصفية والبحث من المولد والبعثة والهجرة والغزوات حتى الخلافة الراشدة والأمويين والعباسيين.
- **بطاقات الشمائل المحمدية ﷺ:** 10 بطاقات موثقة من «الشمائل المحمدية» للترمذي والصحيحين مع متابعة الاقتداء اليومي.
- **الاختبارات والمواقف التفاعلية:** 12 سؤالاً معرفياً وموقفياً مع تصحيح فوري وشرح علمي وتوثيق المصادر.
- **العمل دون إنترنت (PWA):** جاهز للنشر على GitHub Pages وتثبيته كتطبيق على الهاتف وسطح المكتب.

## هيكل المشروع
```
sirah-islamic-history-studio/
├── index.html
├── manifest.json
├── sw.js
├── .nojekyll
├── assets/
│   ├── pattern-header.svg
│   ├── pattern-nav.svg
│   └── pattern-page.svg
├── css/
│   └── styles.css
├── data/
│   └── sirah-history.json
├── icons/
│   ├── header-logo.png
│   ├── icon-152.png
│   ├── icon-192.png
│   └── icon-512.png
└── js/
    └── app.js
```

## Run locally

Static site, no build step or dependencies. Serve the folder over HTTP (the data JSON and service worker need it):

```bash
python3 -m http.server 8000   # then open http://localhost:8000/
```

`scripts/generate-audio.py` regenerates the lesson narration in `audio/` (optional; the MP3s are committed).

## Hosting

Live at https://sirah.elwazir.org (self-hosted static site). Deploy with `scripts/deploy_elwazir.sh` (needs SSH access to the host). GitHub Pages keeps working since all paths are relative.

When changing cached files, bump `CACHE_NAME` in `sw.js` (and the `?v=` query strings in `index.html`/`sw.js` for CSS/JS) so installed clients pick up the update.
