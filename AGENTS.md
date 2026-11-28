Project layout: index.html, admin.html, css/style.css, js/app.js, js/cars.js, js/plates.js, js/careers.js, js/faqs.js, firebase.json, firestore.rules, and assets/.

Architecture & hosting: Static Vanilla HTML/CSS/JS deployed on Cloudflare Pages with zero build step; Cloud Firestore (cars, plates, careers, settings) via Firebase v9 compat SDKs with local .js fallbacks.

Auth & security rules: Admin writes in firestore.rules use request.auth != null for authenticated email/password admin accounts; preserve HTML escaping (escapeHTML, escapeAdminHTML, escapeCareerHTML) and URL validation (getSafeMediaURL, getSafeAdminImageURL) on dynamic content.

Conventions: Keep changes minimal, scoped to the task, and consistent with existing styling and vanilla JS patterns.

Strictly exclude sold items publicly: Never display sold cars or VIP plates on index.html or include them in public counters/filters.

Binary inventory status: Vehicle status uses strictly Available and Sold only—never introduce a Booked status.

Zero-cost static hosting: All new features and media workflows must run on static Cloudflare Pages and Firebase free-tier limits without paid cloud storage.